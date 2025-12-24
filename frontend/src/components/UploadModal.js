import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { toast } from 'sonner';
import axios from 'axios';
import { Upload, FileVideo, X, CheckCircle, Loader2 } from 'lucide-react';
import io from 'socket.io-client';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;
const WS_URL = BACKEND_URL.replace('https', 'wss').replace('http', 'ws');

export const UploadModal = ({ open, onClose, onUploadComplete, token }) => {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [processProgress, setProcessProgress] = useState(0);
  const [processMessage, setProcessMessage] = useState('');
  const [videoId, setVideoId] = useState(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    if (videoId && processing) {
      const socket = io(WS_URL, {
        path: '/api/ws',
        transports: ['websocket', 'polling']
      });

      socket.on('connect', () => {
        socket.emit('subscribe', videoId);
      });

      socket.on('progress', (data) => {
        if (data.video_id === videoId) {
          setProcessProgress(data.progress || 0);
          setProcessMessage(data.message || '');
          
          if (data.status === 'completed') {
            setProcessing(false);
            toast.success('Video processed successfully!');
            setTimeout(() => {
              onUploadComplete();
              resetForm();
            }, 1000);
          } else if (data.status === 'failed') {
            setProcessing(false);
            toast.error('Video processing failed');
          }
        }
      });

      return () => {
        socket.disconnect();
      };
    }
  }, [videoId, processing]);

  const resetForm = () => {
    setFile(null);
    setTitle('');
    setUploading(false);
    setUploadProgress(0);
    setProcessing(false);
    setProcessProgress(0);
    setProcessMessage('');
    setVideoId(null);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile && droppedFile.type.startsWith('video/')) {
      setFile(droppedFile);
      if (!title) {
        setTitle(droppedFile.name.replace(/\.[^/.]+$/, ''));
      }
    } else {
      toast.error('Please select a valid video file');
    }
  };

  const handleFileSelect = (e) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      if (!title) {
        setTitle(selectedFile.name.replace(/\.[^/.]+$/, ''));
      }
    }
  };

  const handleUpload = async () => {
    if (!file || !title.trim()) {
      toast.error('Please provide a title and select a file');
      return;
    }

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await axios.post(`${API}/videos/upload?title=${encodeURIComponent(title)}`, formData, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        },
        onUploadProgress: (progressEvent) => {
          const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setUploadProgress(progress);
        }
      });

      setVideoId(response.data.id);
      setUploading(false);
      setProcessing(true);
      toast.success('Upload complete! Processing video...');
    } catch (error) {
      setUploading(false);
      toast.error(error.response?.data?.detail || 'Upload failed');
    }
  };

  const handleClose = () => {
    if (!uploading && !processing) {
      resetForm();
      onClose();
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="bg-zinc-900 border-zinc-800 text-white max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold" style={{ fontFamily: 'Manrope, sans-serif' }}>
            Upload Video
          </DialogTitle>
          <DialogDescription className="text-zinc-400">
            Upload and process your video files with AI-powered content analysis
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 mt-4">
          {!file ? (
            <div
              data-testid="upload-dropzone"
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-xl p-12 text-center transition-all ${
                dragOver ? 'border-zinc-500 bg-zinc-800/50' : 'border-zinc-700 bg-zinc-800/20'
              }`}
            >
              <FileVideo className="w-16 h-16 text-zinc-600 mx-auto mb-4" />
              <p className="text-zinc-300 mb-2 font-medium">Drag and drop your video here</p>
              <p className="text-zinc-500 text-sm mb-4">or</p>
              <label htmlFor="file-upload">
                <Button
                  type="button"
                  onClick={() => document.getElementById('file-upload').click()}
                  className="bg-zinc-700 hover:bg-zinc-600"
                >
                  <Upload className="w-4 h-4 mr-2" />
                  Browse Files
                </Button>
              </label>
              <input
                id="file-upload"
                type="file"
                accept="video/*"
                onChange={handleFileSelect}
                className="hidden"
              />
              <p className="text-zinc-600 text-xs mt-4">Supports MP4, MOV, AVI and other video formats</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="glass rounded-xl p-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3 flex-1">
                    <div className="w-12 h-12 rounded-lg bg-zinc-800 flex items-center justify-center">
                      <FileVideo className="w-6 h-6 text-zinc-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">{file.name}</p>
                      <p className="text-xs text-zinc-500 mono" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
                        {(file.size / (1024 * 1024)).toFixed(2)} MB
                      </p>
                    </div>
                  </div>
                  {!uploading && !processing && (
                    <button
                      onClick={() => setFile(null)}
                      className="text-zinc-500 hover:text-white p-1"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="title" className="text-zinc-300">Video Title</Label>
                <Input
                  id="title"
                  data-testid="video-title-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter video title"
                  disabled={uploading || processing}
                  className="bg-zinc-800 border-zinc-700 text-white placeholder:text-zinc-500"
                />
              </div>

              {uploading && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-zinc-400">Uploading...</span>
                    <span className="text-zinc-300 font-medium">{uploadProgress}%</span>
                  </div>
                  <Progress value={uploadProgress} className="h-2" />
                </div>
              )}

              {processing && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-zinc-400 flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {processMessage}
                    </span>
                    <span className="text-zinc-300 font-medium">{processProgress}%</span>
                  </div>
                  <Progress value={processProgress} className="h-2" />
                </div>
              )}

              {!uploading && !processing && (
                <Button
                  data-testid="upload-submit-button"
                  onClick={handleUpload}
                  className="w-full bg-zinc-700 hover:bg-zinc-600 text-white font-semibold py-6"
                >
                  <Upload className="w-5 h-5 mr-2" />
                  Upload and Process
                </Button>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default UploadModal;