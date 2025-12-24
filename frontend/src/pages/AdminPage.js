import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import axios from 'axios';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Users, ShieldCheck, Loader2 } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export const AdminPage = () => {
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const response = await axios.get(`${API}/admin/users`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setUsers(response.data);
    } catch (error) {
      console.error('Failed to fetch users:', error);
      toast.error('Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  const handleRoleUpdate = async (userId, newRole) => {
    try {
      await axios.put(
        `${API}/admin/users/${userId}/role`,
        { role: newRole },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole } : u));
      toast.success('User role updated successfully');
    } catch (error) {
      console.error('Failed to update role:', error);
      toast.error('Failed to update user role');
    }
  };

  const getRoleBadgeClass = (role) => {
    switch (role) {
      case 'admin':
        return 'bg-purple-500/20 text-purple-400 border-purple-500/40';
      case 'editor':
        return 'bg-blue-500/20 text-blue-400 border-blue-500/40';
      case 'viewer':
        return 'bg-zinc-600/20 text-zinc-400 border-zinc-600/40';
      default:
        return 'bg-zinc-600/20 text-zinc-400 border-zinc-600/40';
    }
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

        <div className="glass rounded-2xl p-8">
          <div className="flex items-center gap-4 mb-8">
            <div className="w-12 h-12 rounded-xl bg-purple-500/20 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-purple-400" />
            </div>
            <div>
              <h1 className="text-3xl font-bold" style={{ fontFamily: 'Manrope, sans-serif' }}>Admin Panel</h1>
              <p className="text-zinc-400">Manage users and their permissions</p>
            </div>
          </div>

          <div className="mb-6 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="glass rounded-xl p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-zinc-400 text-sm mb-1">Total Users</p>
                  <p className="text-3xl font-bold" style={{ fontFamily: 'Manrope, sans-serif' }}>{users.length}</p>
                </div>
                <Users className="w-8 h-8 text-zinc-600" />
              </div>
            </div>
            <div className="glass rounded-xl p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-zinc-400 text-sm mb-1">Admins</p>
                  <p className="text-3xl font-bold text-purple-400" style={{ fontFamily: 'Manrope, sans-serif' }}>
                    {users.filter(u => u.role === 'admin').length}
                  </p>
                </div>
                <ShieldCheck className="w-8 h-8 text-purple-600" />
              </div>
            </div>
            <div className="glass rounded-xl p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-zinc-400 text-sm mb-1">Editors</p>
                  <p className="text-3xl font-bold text-blue-400" style={{ fontFamily: 'Manrope, sans-serif' }}>
                    {users.filter(u => u.role === 'editor').length}
                  </p>
                </div>
                <Users className="w-8 h-8 text-blue-600" />
              </div>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-12 h-12 text-zinc-600 animate-spin" />
            </div>
          ) : (
            <div className="space-y-3">
              {users.map((u) => (
                <div
                  key={u.id}
                  data-testid={`user-row-${u.id}`}
                  className="glass rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-lg font-semibold text-white" style={{ fontFamily: 'Manrope, sans-serif' }}>
                        {u.email}
                      </h3>
                      {u.id === user?.id && (
                        <span className="text-xs px-2 py-1 bg-zinc-700 text-zinc-300 rounded">You</span>
                      )}
                    </div>
                    <p className="text-sm text-zinc-500 mono" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
                      Joined {formatDate(u.created_at)}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className={`status-badge ${getRoleBadgeClass(u.role)}`}>
                      {u.role}
                    </div>
                    {u.id !== user?.id && (
                      <Select
                        value={u.role}
                        onValueChange={(value) => handleRoleUpdate(u.id, value)}
                      >
                        <SelectTrigger
                          data-testid={`role-select-${u.id}`}
                          className="w-32 bg-zinc-800 border-zinc-700 text-white"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-zinc-800 border-zinc-700">
                          <SelectItem value="viewer" className="text-white hover:bg-zinc-700">
                            Viewer
                          </SelectItem>
                          <SelectItem value="editor" className="text-white hover:bg-zinc-700">
                            Editor
                          </SelectItem>
                          <SelectItem value="admin" className="text-white hover:bg-zinc-700">
                            Admin
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminPage;