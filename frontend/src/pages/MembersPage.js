import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Users, Shield, Star, Phone } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const MembersPage = () => {
  const { user } = useAuth();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMembers();
  }, []);

  const fetchMembers = async () => {
    try {
      const res = await axios.get(`${API}/members/list`);
      setMembers(res.data);
    } catch (error) {
      toast.error('Failed to load members');
    } finally {
      setLoading(false);
    }
  };

  const updateRole = async (userId, newRole) => {
    try {
      await axios.put(`${API}/members/${userId}/role`, { role: newRole });
      toast.success('Role updated successfully');
      fetchMembers();
    } catch (error) {
      toast.error('Failed to update role');
    }
  };

  if (user?.role !== 'admin') {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <Shield className="w-16 h-16 mx-auto mb-4 text-red-500" />
          <p className="text-xl font-bold">Admin Access Required</p>
          <p className="text-gray-600 dark:text-gray-400 mt-2">Only admins can view member management</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-lg">Loading members...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="members-page">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Users className="w-8 h-8 text-purple-600" />
            Family Members
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            Manage family member access and roles
          </p>
        </div>
        <div className="text-sm text-gray-600 dark:text-gray-400">
          Total Members: {members.length}
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-4 bg-gradient-to-br from-purple-50 to-pink-50 dark:from-purple-900 dark:to-pink-900">
          <div className="flex items-center gap-3">
            <Shield className="w-8 h-8 text-purple-600" />
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Admins</p>
              <p className="text-2xl font-bold">{members.filter(m => m.role === 'admin').length}</p>
            </div>
          </div>
        </Card>

        <Card className="p-4 bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-900 dark:to-indigo-900">
          <div className="flex items-center gap-3">
            <Users className="w-8 h-8 text-blue-600" />
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Members</p>
              <p className="text-2xl font-bold">{members.filter(m => m.role === 'member').length}</p>
            </div>
          </div>
        </Card>

        <Card className="p-4 bg-gradient-to-br from-yellow-50 to-orange-50 dark:from-yellow-900 dark:to-orange-900">
          <div className="flex items-center gap-3">
            <Star className="w-8 h-8 text-yellow-600" />
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Special Members</p>
              <p className="text-2xl font-bold">{members.filter(m => m.is_zaheer_bhai).length}</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Members List */}
      <Card className="p-6">
        <h3 className="text-xl font-bold mb-4">All Family Members</h3>
        <div className="space-y-3">
          {members.map((member) => (
            <div
              key={member.id}
              className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              style={{ borderColor: 'var(--border)' }}
              data-testid={`member-${member.id}`}
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-purple-400 to-pink-400 flex items-center justify-center text-white font-bold text-xl">
                  {member.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-lg">{member.name}</p>
                    {member.is_zaheer_bhai && (
                      <span className="px-2 py-1 bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-200 text-xs font-medium rounded-full flex items-center gap-1">
                        <Star className="w-3 h-3" />
                        Zaheer Bhai
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-sm text-gray-600 dark:text-gray-400">
                    <Phone className="w-4 h-4" />
                    {member.phone}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="text-xs text-gray-500 dark:text-gray-400">Family Group</p>
                  <p className="font-medium">{member.family_group || 'family_1'}</p>
                </div>

                <div className="text-right">
                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Role</p>
                  {member.role === 'admin' ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1 bg-purple-100 dark:bg-purple-900 text-purple-800 dark:text-purple-200 rounded-full font-medium">
                      <Shield className="w-4 h-4" />
                      Admin
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-3 py-1 bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 rounded-full font-medium">
                      <Users className="w-4 h-4" />
                      Member
                    </span>
                  )}
                </div>

                {member.id !== user.id && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => updateRole(member.id, member.role === 'admin' ? 'member' : 'admin')}
                    data-testid={`toggle-role-${member.id}`}
                  >
                    {member.role === 'admin' ? 'Demote' : 'Promote'}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Access Rights Legend */}
      <Card className="p-6 bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-900">
        <h3 className="text-lg font-bold mb-4">Access Rights & Permissions</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Shield className="w-5 h-5 text-purple-600" />
              <h4 className="font-bold text-purple-600">Admin Rights</h4>
            </div>
            <ul className="space-y-1 text-sm text-gray-700 dark:text-gray-300 ml-7">
              <li>✓ View all family transactions</li>
              <li>✓ Access settlements calculator</li>
              <li>✓ Manage member roles</li>
              <li>✓ Export all reports</li>
              <li>✓ View all family data</li>
            </ul>
          </div>
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Users className="w-5 h-5 text-blue-600" />
              <h4 className="font-bold text-blue-600">Member Rights</h4>
            </div>
            <ul className="space-y-1 text-sm text-gray-700 dark:text-gray-300 ml-7">
              <li>✓ View own transactions only</li>
              <li>✓ Add/edit/delete own expenses</li>
              <li>✓ Generate personal reports</li>
              <li>✓ Chat with AI Guardian</li>
              <li>✓ Dark mode & search</li>
            </ul>
          </div>
        </div>

        <div className="mt-4 p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
          <div className="flex items-center gap-2 mb-1">
            <Star className="w-4 h-4 text-yellow-600" />
            <h4 className="font-bold text-yellow-800 dark:text-yellow-200">Special: Zaheer Bhai Mode</h4>
          </div>
          <p className="text-sm text-yellow-700 dark:text-yellow-300 ml-6">
            Members marked as "Zaheer Bhai" receive special caring greetings and health check-ins from AI Guardian
          </p>
        </div>
      </Card>
    </div>
  );
};

export default MembersPage;