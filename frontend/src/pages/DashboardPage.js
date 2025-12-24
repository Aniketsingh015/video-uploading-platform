import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import axios from 'axios';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { Video, Upload, LogOut, Shield, Filter, Play, Clock, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import UploadModal from '@/components/UploadModal';
import VideoCard from '@/components/VideoCard';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export const DashboardPage = () => {
  const { user, logout, token } = useAuth();
  const navigate = useNavigate();
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    fetchVideos();
  }, [filter]);

  const fetchVideos = async () => {
    try {
      const params = filter !== 'all' ? { status: filter } : {};
      const response = await axios.get(`${API}/videos`, {
        headers: { Authorization: `Bearer ${token}` },
        params
      });
      setVideos(response.data);
    } catch (error) {
      console.error('Failed to fetch videos:', error);
      toast.error('Failed to load videos');
    } finally {
      setLoading(false);
    }
  };

  const handleUploadComplete = () => {
    fetchVideos();
    setShowUploadModal(false);
  };

  const handleVideoUpdate = (videoId, updates) => {
    setVideos(prev => prev.map(v => v.id === videoId ? { ...v, ...updates } : v));
  };

  const handleVideoDelete = async (videoId) => {
    try {
      await axios.delete(`${API}/videos/${videoId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setVideos(prev => prev.filter(v => v.id !== videoId));
      toast.success('Video deleted successfully');
    } catch (error) {
      toast.error('Failed to delete video');
    }
  };

  const getStatusCount = (status) => {
    return videos.filter(v => v.status === status).length;
  };

  return (
    <div className="min-h-screen bg-[#09090b]">
      {/* Header */}
      <header className="border-b border-zinc-800 bg-zinc-900/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-zinc-800 flex items-center justify-center">
                  <Video className="w-6 h-6 text-zinc-400" />
                </div>
                <div>
                  <h1 className="text-xl font-bold" style={{ fontFamily: 'Manrope, sans-serif' }}>VideoVault</h1>
                  <p className="text-xs text-zinc-500 mono" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
                    {user?.email}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="px-3 py-1.5 bg-zinc-800 rounded-lg border border-zinc-700">
                <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                  {user?.role}
                </span>
              </div>
              {user?.role === 'admin' && (
                <Button
                  data-testid="admin-panel-button"
                  onClick={() => navigate('/admin')}
                  variant="outline"
                  className="border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:text-white"
                >
                  <Shield className="w-4 h-4 mr-2" />
                  Admin Panel
                </Button>
              )}
              <Button
                data-testid="logout-button"
                onClick={logout}
                variant="ghost"
                className="text-zinc-400 hover:text-white hover:bg-zinc-800"
              >
                <LogOut className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <div className="glass rounded-xl p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-zinc-400 text-sm mb-1">Total Videos</p>
                <p className="text-3xl font-bold" style={{ fontFamily: 'Manrope, sans-serif' }}>{videos.length}</p>
              </div>
              <Video className="w-8 h-8 text-zinc-600" />
            </div>
          </div>
          <div className="glass rounded-xl p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-zinc-400 text-sm mb-1">Processing</p>
                <p className="text-3xl font-bold text-blue-400" style={{ fontFamily: 'Manrope, sans-serif' }}>{getStatusCount('processing')}</p>
              </div>
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            </div>
          </div>
          <div className="glass rounded-xl p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-zinc-400 text-sm mb-1">Completed</p>
                <p className="text-3xl font-bold text-green-400" style={{ fontFamily: 'Manrope, sans-serif' }}>{getStatusCount('completed')}</p>
              </div>
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
          </div>
          <div className="glass rounded-xl p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-zinc-400 text-sm mb-1">Failed</p>
                <p className="text-3xl font-bold text-red-400" style={{ fontFamily: 'Manrope, sans-serif' }}>{getStatusCount('failed')}</p>
              </div>
              <AlertCircle className="w-8 h-8 text-red-600" />
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-2">
            <Filter className="w-5 h-5 text-zinc-500" />
            <div className="flex gap-2">
              {['all', 'processing', 'completed', 'failed'].map((f) => (
                <button
                  key={f}
                  data-testid={`filter-${f}-button`}
                  onClick={() => setFilter(f)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    filter === f
                      ? 'bg-zinc-700 text-white border border-zinc-600'
                      : 'bg-zinc-800/50 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-800'
                  }`}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {(user?.role === 'editor' || user?.role === 'admin') && (
            <Button
              data-testid="upload-video-button"
              onClick={() => setShowUploadModal(true)}
              className="bg-zinc-700 hover:bg-zinc-600 text-white font-semibold px-6 py-6 rounded-lg"
            >
              <Upload className="w-5 h-5 mr-2" />
              Upload Video
            </Button>
          )}
        </div>

        {/* Videos Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-12 h-12 text-zinc-600 animate-spin" />
          </div>
        ) : videos.length === 0 ? (
          <div className="glass rounded-2xl p-12 text-center">
            <Video className="w-16 h-16 text-zinc-700 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-zinc-300 mb-2" style={{ fontFamily: 'Manrope, sans-serif' }}>
              No videos yet
            </h3>
            <p className="text-zinc-500 mb-6">
              {user?.role === 'viewer'
                ? 'No videos have been shared with you yet'
                : 'Upload your first video to get started'}
            </p>
            {(user?.role === 'editor' || user?.role === 'admin') && (
              <Button
                onClick={() => setShowUploadModal(true)}
                className="bg-zinc-700 hover:bg-zinc-600 text-white"
              >
                <Upload className="w-4 h-4 mr-2" />
                Upload Video
              </Button>
            )}
          </div>
        ) : (
          <div className="video-grid">
            {videos.map((video) => (
              <VideoCard
                key={video.id}
                video={video}
                token={token}
                onUpdate={handleVideoUpdate}
                onDelete={handleVideoDelete}
                userRole={user?.role}
              />
            ))}
          </div>
        )}
      </main>

      <UploadModal
        open={showUploadModal}
        onClose={() => setShowUploadModal(false)}
        onUploadComplete={handleUploadComplete}
        token={token}
      />
    </div>
  );
};

export default DashboardPage;