import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import axios from 'axios';
import { Button } from '@/components/ui/button';
import { ArrowLeft, CheckCircle, AlertTriangle, Clock, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export const VideoPlayerPage = () => {
  const { videoId } = useParams();
  const { token } = useAuth();
  const navigate = useNavigate();
  const videoRef = useRef(null);
  const [video, setVideo] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchVideo();
  }, [videoId]);

  const fetchVideo = async () => {
    try {
      const response = await axios.get(`${API}/videos/${videoId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setVideo(response.data);
    } catch (error) {
      console.error('Failed to fetch video:', error);
      toast.error('Failed to load video');
      navigate('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  const getStreamUrl = () => {
    return `${API}/videos/${videoId}/stream`;
  };

  const getSensitivityBadge = () => {
    if (!video?.sensitivity) return null;
    
    return (
      <div className={`status-badge ${video.sensitivity === 'safe' ? 'sensitivity-safe' : 'sensitivity-flagged'}`}>
        {video.sensitivity === 'safe' ? (
          <CheckCircle className="w-4 h-4" />
        ) : (
          <AlertTriangle className="w-4 h-4" />
        )}
        {video.sensitivity}
      </div>
    );
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatFileSize = (bytes) => {
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090b] flex items-center justify-center">
        <Loader2 className="w-12 h-12 text-zinc-600 animate-spin" />
      </div>
    );
  }

  if (!video) {
    return null;
  }

  return (
    <div className="min-h-screen bg-[#09090b]">
      <div className="max-w-6xl mx-auto px-6 py-8">
        <Button
          data-testid="back-to-dashboard-button"
          onClick={() => navigate('/dashboard')}
          variant="ghost"
          className="mb-6 text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Dashboard
        </Button>

        <div className="glass rounded-2xl overflow-hidden">
          {video.status === 'completed' ? (
            <div className="relative bg-black aspect-video">
              <video
                ref={videoRef}
                data-testid="video-player"
                controls
                className="w-full h-full"
                src={getStreamUrl()}
                onError={(e) => {
                  console.error('Video playback error:', e);
                  toast.error('Failed to load video');
                }}
              >
                Your browser does not support the video tag.
              </video>
            </div>
          ) : (
            <div className="aspect-video bg-zinc-800 flex items-center justify-center">
              <div className="text-center">
                {video.status === 'processing' ? (
                  <>
                    <Loader2 className="w-16 h-16 text-zinc-600 mx-auto mb-4 animate-spin" />
                    <p className="text-zinc-400 text-lg">Processing video...</p>
                  </>
                ) : video.status === 'failed' ? (
                  <>
                    <AlertTriangle className="w-16 h-16 text-red-600 mx-auto mb-4" />
                    <p className="text-zinc-400 text-lg">Video processing failed</p>
                  </>
                ) : (
                  <>
                    <Clock className="w-16 h-16 text-zinc-600 mx-auto mb-4" />
                    <p className="text-zinc-400 text-lg">Video is being uploaded...</p>
                  </>
                )}
              </div>
            </div>
          )}

          <div className="p-8 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <h1 className="text-3xl font-bold text-white mb-2" style={{ fontFamily: 'Manrope, sans-serif' }}>
                  {video.title}
                </h1>
                <p className="text-zinc-500 text-sm">{video.filename}</p>
              </div>
              {getSensitivityBadge()}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-zinc-800">
              <div className="glass rounded-lg p-4">
                <p className="text-zinc-500 text-sm mb-1">Status</p>
                <div className={`status-badge ${video.status === 'completed' ? 'status-completed' : video.status === 'processing' ? 'status-processing' : 'status-failed'}`}>
                  {video.status === 'completed' && <CheckCircle className="w-4 h-4" />}
                  {video.status === 'processing' && <Loader2 className="w-4 h-4 animate-spin" />}
                  {video.status === 'failed' && <AlertTriangle className="w-4 h-4" />}
                  {video.status}
                </div>
              </div>

              <div className="glass rounded-lg p-4">
                <p className="text-zinc-500 text-sm mb-1">File Size</p>
                <p className="text-white font-semibold mono" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
                  {formatFileSize(video.file_size)}
                </p>
              </div>

              <div className="glass rounded-lg p-4">
                <p className="text-zinc-500 text-sm mb-1">Uploaded</p>
                <p className="text-white font-semibold mono text-sm" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
                  {formatDate(video.uploaded_at)}
                </p>
              </div>
            </div>

            {video.processed_at && (
              <div className="glass rounded-lg p-4">
                <p className="text-zinc-500 text-sm mb-1">Processed At</p>
                <p className="text-white font-semibold mono text-sm" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
                  {formatDate(video.processed_at)}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default VideoPlayerPage;