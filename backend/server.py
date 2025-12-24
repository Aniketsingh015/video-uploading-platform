from fastapi import FastAPI, APIRouter, HTTPException, Depends, File, UploadFile, Header, WebSocket, WebSocketDisconnect, Query
from fastapi.responses import StreamingResponse, FileResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import Optional, List
from datetime import datetime, timezone, timedelta
from pathlib import Path
from dotenv import load_dotenv
import os
import logging
import uuid
import aiofiles
import asyncio
import random
from passlib.context import CryptContext
from jose import JWTError, jwt

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Configuration
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

SECRET_KEY = os.environ.get('SECRET_KEY', 'your-secret-key-change-in-production-12345')
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7 days

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Create uploads directory
UPLOADS_DIR = ROOT_DIR / "uploads"
UPLOADS_DIR.mkdir(exist_ok=True)

app = FastAPI()
api_router = APIRouter(prefix="/api")

# WebSocket connection manager
class ConnectionManager:
    def __init__(self):
        self.active_connections: dict[str, List[WebSocket]] = {}
    
    async def connect(self, websocket: WebSocket, video_id: str):
        await websocket.accept()
        if video_id not in self.active_connections:
            self.active_connections[video_id] = []
        self.active_connections[video_id].append(websocket)
    
    def disconnect(self, websocket: WebSocket, video_id: str):
        if video_id in self.active_connections:
            self.active_connections[video_id].remove(websocket)
            if not self.active_connections[video_id]:
                del self.active_connections[video_id]
    
    async def send_progress(self, video_id: str, data: dict):
        if video_id in self.active_connections:
            for connection in self.active_connections[video_id]:
                try:
                    await connection.send_json(data)
                except:
                    pass

manager = ConnectionManager()

# Models
class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: EmailStr
    role: str = "viewer"  # viewer, editor, admin
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class UserCreate(BaseModel):
    email: EmailStr
    password: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str
    user: User

class Video(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str
    filename: str
    file_path: str
    file_size: int
    status: str = "uploading"  # uploading, processing, completed, failed
    sensitivity: Optional[str] = None  # safe, flagged
    user_id: str
    uploaded_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    processed_at: Optional[datetime] = None
    duration: Optional[int] = None

class VideoCreate(BaseModel):
    title: str
    filename: str

class UserUpdate(BaseModel):
    role: str

# Auth utilities
def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password):
    return pwd_context.hash(password)

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

async def get_current_user(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    token = authorization.replace("Bearer ", "")
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    user_doc = await db.users.find_one({"id": user_id}, {"_id": 0})
    if user_doc is None:
        raise HTTPException(status_code=401, detail="User not found")
    
    return User(**user_doc)

# Auth endpoints
@api_router.post("/auth/register", response_model=Token)
async def register(user_input: UserCreate):
    # Check if user exists
    existing = await db.users.find_one({"email": user_input.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Create user
    user = User(email=user_input.email, role="editor")  # Default to editor for new users
    user_dict = user.model_dump()
    user_dict['password_hash'] = get_password_hash(user_input.password)
    user_dict['created_at'] = user_dict['created_at'].isoformat()
    
    await db.users.insert_one(user_dict)
    
    # Create token
    access_token = create_access_token(data={"sub": user.id})
    return Token(access_token=access_token, token_type="bearer", user=user)

@api_router.post("/auth/login", response_model=Token)
async def login(user_input: UserLogin):
    user_doc = await db.users.find_one({"email": user_input.email}, {"_id": 0})
    if not user_doc:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not verify_password(user_input.password, user_doc['password_hash']):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    user = User(**user_doc)
    access_token = create_access_token(data={"sub": user.id})
    return Token(access_token=access_token, token_type="bearer", user=user)

@api_router.get("/auth/me", response_model=User)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user

# Video endpoints
@api_router.post("/videos/upload")
async def upload_video(
    file: UploadFile = File(...),
    title: str = Query(...),
    current_user: User = Depends(get_current_user)
):
    if current_user.role not in ["editor", "admin"]:
        raise HTTPException(status_code=403, detail="Permission denied")
    
    # Generate unique filename
    file_ext = Path(file.filename).suffix
    unique_filename = f"{uuid.uuid4()}{file_ext}"
    file_path = UPLOADS_DIR / unique_filename
    
    # Save file
    file_size = 0
    async with aiofiles.open(file_path, 'wb') as f:
        while chunk := await file.read(1024 * 1024):  # Read 1MB at a time
            await f.write(chunk)
            file_size += len(chunk)
    
    # Create video record
    video = Video(
        title=title,
        filename=file.filename,
        file_path=str(file_path),
        file_size=file_size,
        status="processing",
        user_id=current_user.id
    )
    
    video_dict = video.model_dump()
    video_dict['uploaded_at'] = video_dict['uploaded_at'].isoformat()
    await db.videos.insert_one(video_dict)
    
    # Start processing in background
    asyncio.create_task(process_video(video.id))
    
    return video

async def process_video(video_id: str):
    """Mock video processing with sensitivity analysis"""
    try:
        # Simulate processing steps
        steps = [
            ("Analyzing video content", 20),
            ("Checking for sensitive content", 40),
            ("Running content filters", 60),
            ("Generating metadata", 80),
            ("Finalizing analysis", 100)
        ]
        
        for step_name, progress in steps:
            await manager.send_progress(video_id, {
                "video_id": video_id,
                "status": "processing",
                "progress": progress,
                "message": step_name
            })
            await asyncio.sleep(1.5)  # Simulate processing time
        
        # Random sensitivity classification
        sensitivity = random.choice(["safe", "safe", "safe", "flagged"])  # 75% safe
        
        # Update video status
        await db.videos.update_one(
            {"id": video_id},
            {
                "$set": {
                    "status": "completed",
                    "sensitivity": sensitivity,
                    "processed_at": datetime.now(timezone.utc).isoformat()
                }
            }
        )
        
        await manager.send_progress(video_id, {
            "video_id": video_id,
            "status": "completed",
            "sensitivity": sensitivity,
            "progress": 100,
            "message": "Processing complete"
        })
    except Exception as e:
        logging.error(f"Error processing video {video_id}: {e}")
        await db.videos.update_one(
            {"id": video_id},
            {"$set": {"status": "failed"}}
        )
        await manager.send_progress(video_id, {
            "video_id": video_id,
            "status": "failed",
            "message": "Processing failed"
        })

@api_router.get("/videos", response_model=List[Video])
async def list_videos(
    status: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    query = {"user_id": current_user.id}
    if status:
        query["status"] = status
    
    videos = await db.videos.find(query, {"_id": 0}).sort("uploaded_at", -1).to_list(1000)
    
    for video in videos:
        if isinstance(video.get('uploaded_at'), str):
            video['uploaded_at'] = datetime.fromisoformat(video['uploaded_at'])
        if video.get('processed_at') and isinstance(video['processed_at'], str):
            video['processed_at'] = datetime.fromisoformat(video['processed_at'])
    
    return videos

@api_router.get("/videos/{video_id}", response_model=Video)
async def get_video(
    video_id: str,
    current_user: User = Depends(get_current_user)
):
    video = await db.videos.find_one({"id": video_id}, {"_id": 0})
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")
    
    if video['user_id'] != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if isinstance(video.get('uploaded_at'), str):
        video['uploaded_at'] = datetime.fromisoformat(video['uploaded_at'])
    if video.get('processed_at') and isinstance(video['processed_at'], str):
        video['processed_at'] = datetime.fromisoformat(video['processed_at'])
    
    return Video(**video)

@api_router.get("/videos/{video_id}/stream")
async def stream_video(
    video_id: str,
    range: Optional[str] = Header(None),
    current_user: User = Depends(get_current_user)
):
    video = await db.videos.find_one({"id": video_id}, {"_id": 0})
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")
    
    if video['user_id'] != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    file_path = Path(video['file_path'])
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Video file not found")
    
    file_size = file_path.stat().st_size
    
    # Handle range requests for video streaming
    if range:
        range_str = range.replace("bytes=", "")
        start, end = range_str.split("-")
        start = int(start)
        end = int(end) if end else file_size - 1
        length = end - start + 1
        
        async def file_iterator():
            async with aiofiles.open(file_path, 'rb') as f:
                await f.seek(start)
                remaining = length
                while remaining > 0:
                    chunk_size = min(1024 * 1024, remaining)
                    data = await f.read(chunk_size)
                    if not data:
                        break
                    remaining -= len(data)
                    yield data
        
        return StreamingResponse(
            file_iterator(),
            status_code=206,
            headers={
                "Content-Range": f"bytes {start}-{end}/{file_size}",
                "Accept-Ranges": "bytes",
                "Content-Length": str(length),
                "Content-Type": "video/mp4"
            }
        )
    else:
        return FileResponse(file_path, media_type="video/mp4")

@api_router.delete("/videos/{video_id}")
async def delete_video(
    video_id: str,
    current_user: User = Depends(get_current_user)
):
    if current_user.role not in ["editor", "admin"]:
        raise HTTPException(status_code=403, detail="Permission denied")
    
    video = await db.videos.find_one({"id": video_id}, {"_id": 0})
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")
    
    if video['user_id'] != current_user.id and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Delete file
    file_path = Path(video['file_path'])
    if file_path.exists():
        file_path.unlink()
    
    # Delete from database
    await db.videos.delete_one({"id": video_id})
    
    return {"message": "Video deleted successfully"}

# Admin endpoints
@api_router.get("/admin/users", response_model=List[User])
async def list_users(current_user: User = Depends(get_current_user)):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
    
    for user in users:
        if isinstance(user.get('created_at'), str):
            user['created_at'] = datetime.fromisoformat(user['created_at'])
    
    return users

@api_router.put("/admin/users/{user_id}/role", response_model=User)
async def update_user_role(
    user_id: str,
    user_update: UserUpdate,
    current_user: User = Depends(get_current_user)
):
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    if user_update.role not in ["viewer", "editor", "admin"]:
        raise HTTPException(status_code=400, detail="Invalid role")
    
    result = await db.users.update_one(
        {"id": user_id},
        {"$set": {"role": user_update.role}}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if isinstance(user.get('created_at'), str):
        user['created_at'] = datetime.fromisoformat(user['created_at'])
    
    return User(**user)

# WebSocket endpoint
@api_router.websocket("/ws/{video_id}")
async def websocket_endpoint(websocket: WebSocket, video_id: str):
    await manager.connect(websocket, video_id)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket, video_id)

# Include router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()