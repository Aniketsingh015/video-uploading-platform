import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Clock, AlertTriangle, CheckCircle, Loader2, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import io from 'socket.io-client';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const WS_URL = BACKEND_URL.replace('https', 'wss').replace('http', 'ws');

export const VideoCard = ({ video, token, onUpdate, onDelete, userRole }) => {
  const navigate = useNavigate();
  const [localVideo, setLocalVideo] = useState(video);

  useEffect(() => {
    if (localVideo.status === 'processing') {
      const socket = io(WS_URL, {
        path: '/api/ws',
        transports: ['websocket', 'polling']
      });

      socket.on('connect', () => {
        socket.emit('subscribe', localVideo.id);
      });

      socket.on('progress', (data) => {
        if (data.video_id === localVideo.id) {
          const updates = {
            status: data.status,
            sensitivity: data.sensitivity
          };
          setLocalVideo(prev => ({ ...prev, ...updates }));
          onUpdate(localVideo.id, updates);
        }
      });

      return () => {
        socket.disconnect();
      };
    }
  }, [localVideo.status, localVideo.id]);

  const getStatusIcon = () => {
    switch (localVideo.status) {
      case 'processing':
        return <Loader2 className="w-4 h-4 animate-spin" />;
      case 'completed':
        return <CheckCircle className="w-4 h-4" />;
      case 'failed':
        return <AlertTriangle className="w-4 h-4" />;
      default:
        return <Clock className="w-4 h-4" />;
    }
  };

  const getStatusClass = () => {
    switch (localVideo.status) {
      case 'processing':
        return 'status-processing';
      case 'completed':
        return 'status-completed';
      case 'failed':
        return 'status-failed';
      default:
        return 'status-uploading';
    }
  };

  const getSensitivityBadge = () => {
    if (!localVideo.sensitivity) return null;
    
    return (
      <div className={`status-badge ${localVideo.sensitivity === 'safe' ? 'sensitivity-safe' : 'sensitivity-flagged'}`}>
        {localVideo.sensitivity === 'safe' ? (
          <CheckCircle className="w-3 h-3" />
        ) : (
          <AlertTriangle className="w-3 h-3" />
        )}
        {localVideo.sensitivity}
      </div>
    );
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatFileSize = (bytes) => {
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  return (
    <div data-testid={`video-card-${localVideo.id}`} className="glass rounded-xl overflow-hidden hover:border-zinc-600 transition-all fade-in">
      <div className="aspect-video bg-zinc-800 relative flex items-center justify-center">
        <div className="absolute inset-0 bg-gradient-to-br from-zinc-800 to-zinc-900" />
        <Play className="w-16 h-16 text-zinc-700 relative z-10" />
        
        {localVideo.status === 'completed' && (
          <button
            data-testid={`play-video-${localVideo.id}`}
            onClick={() => navigate(`/video/${localVideo.id}`)}
            className="absolute inset-0 bg-black/50 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center group z-20"
          >
            <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center group-hover:scale-110 transition-transform">
              <Play className="w-8 h-8 text-white ml-1" />
            </div>
          </button>
        )}

        <div className="absolute top-3 right-3 z-20">
          {getSensitivityBadge()}
        </div>
      </div>

      <div className="p-5 space-y-3">
        <div>
          <h3 className="text-lg font-semibold text-white mb-1 truncate" style={{ fontFamily: 'Manrope, sans-serif' }}>
            {localVideo.title}
          </h3>
          <p className="text-xs text-zinc-500 truncate">{localVideo.filename}</p>
        </div>

        <div className="flex items-center gap-2">
          <div className={`status-badge ${getStatusClass()}`}>
            {getStatusIcon()}
            {localVideo.status}
          </div>
        </div>

        <div className="space-y-1.5 pt-2 border-t border-zinc-800">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-500">Size</span>
            <span className="text-zinc-400 mono" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
              {formatFileSize(localVideo.file_size)}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-500">Uploaded</span>
            <span className="text-zinc-400 mono" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
              {formatDate(localVideo.uploaded_at)}
            </span>
          </div>
        </div>

        {(userRole === 'editor' || userRole === 'admin') && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                data-testid={`delete-video-${localVideo.id}`}
                variant="outline"
                size="sm"
                className="w-full border-red-900/30 text-red-400 hover:bg-red-950/30 hover:text-red-300"
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="bg-zinc-900 border-zinc-800">
              <AlertDialogHeader>
                <AlertDialogTitle className="text-white">Delete Video?</AlertDialogTitle>
                <AlertDialogDescription className="text-zinc-400">
                  This action cannot be undone. This will permanently delete the video file and all associated data.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="bg-zinc-800 text-white border-zinc-700 hover:bg-zinc-700">
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => onDelete(localVideo.id)}
                  className="bg-red-600 hover:bg-red-700 text-white"
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </div>
  );
};

export default VideoCard;