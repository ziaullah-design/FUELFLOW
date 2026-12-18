import React, { useEffect, useState } from 'react';
import { UserPlus, Shield, RefreshCw, KeyRound, Sliders } from 'lucide-react';
import { usersApi } from '../api/fuelflowApi';
import type { PermissionOptionApi, RoleName, UserAccountApi } from '../api/types';

interface UsersViewProps {
  currentUserId: string;
  isAdmin: boolean;
  canManage: boolean;
}

export const UsersView: React.FC<UsersViewProps> = ({ currentUserId, isAdmin, canManage }) => {
  const [users, setUsers] = useState<UserAccountApi[]>([]);
  const [allPerms, setAllPerms] = useState<PermissionOptionApi[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [roleName, setRoleName] = useState<RoleName>('cashier');
  const [submitting, setSubmitting] = useState(false);

  const [resetTarget, setResetTarget] = useState<UserAccountApi | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [resetMsg, setResetMsg] = useState<string | null>(null);

  const [permTarget, setPermTarget] = useState<UserAccountApi | null>(null);
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);

  const loadUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, perms] = await Promise.all([
        usersApi.list(),
        usersApi.listPermissions().catch(() => [] as PermissionOptionApi[]),
      ]);
      setUsers(data);
      setAllPerms(perms);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load station users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await usersApi.create({ username: username.trim(), fullName: fullName.trim(), password, roleName });
      setUsername('');
      setFullName('');
      setPassword('');
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create user.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (user: UserAccountApi) => {
    setError(null);
    try {
      await usersApi.updateStatus(user.id, !user.isActive);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user status.');
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold text-gray-900">User Accounts & Role Access</h2>
          <p className="text-xs text-gray-500 mt-0.5">Manage station Admin, Manager, and Cashier accounts with server-enforced RBAC.</p>
        </div>
        <button
          onClick={() => void loadUsers()}
          className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-xs font-semibold">
          {error}
        </div>
      )}

      {canManage && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
            <UserPlus className="w-5 h-5 mr-2 text-blue-600" /> Create Station User
          </h3>
          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <input
              type="text"
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
            />
            <input
              type="text"
              placeholder="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
            />
            <input
              type="password"
              placeholder="Password (min 8 chars)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
            />
            <select
              value={roleName}
              onChange={(e) => setRoleName(e.target.value as RoleName)}
              className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
            >
              <option value="cashier">Cashier</option>
              <option value="manager">Manager</option>
              <option value="admin">Admin</option>
            </select>
            <button
              type="submit"
              disabled={submitting}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-semibold transition"
            >
              {submitting ? 'Creating...' : 'Create User'}
            </button>
          </form>
        </div>
      )}

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
        {loading ? (
          <p className="text-sm text-gray-500 py-8 text-center">Loading station users...</p>
        ) : users.length === 0 ? (
          <p className="text-sm text-gray-500 py-8 text-center">No users found for this station.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Full Name</th>
                  <th className="py-3 px-4">Username</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  {canManage && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-gray-50">
                    <td className="py-3 px-4 font-bold text-gray-900">{u.fullName}</td>
                    <td className="py-3 px-4 font-mono text-xs">{u.username}</td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center space-x-1 text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700">
                        <Shield className="w-3 h-3" />
                        <span>{u.role}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                          u.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-600'
                        }`}
                      >
                        {u.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    {canManage && (
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setPermTarget(u);
                                setSelectedPerms(u.permissions ?? []);
                                setError(null);
                                setResetMsg(null);
                              }}
                              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 inline-flex items-center space-x-1 transition cursor-pointer"
                            >
                              <Sliders className="w-3 h-3" />
                              <span>{u.hasCustomPermissions ? 'Custom Access ✓' : 'Custom Access'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setResetTarget(u);
                              setResetPasswordInput('');
                              setError(null);
                              setResetMsg(null);
                            }}
                            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 inline-flex items-center space-x-1 transition cursor-pointer"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>Reset Password</span>
                          </button>
                          {u.id !== currentUserId ? (
                            <button
                              onClick={() => void handleToggleStatus(u)}
                              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 transition cursor-pointer"
                            >
                              {u.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          ) : (
                            <span className="text-xs text-gray-400">Current User</span>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {resetMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-4 text-xs font-semibold">
          {resetMsg}
        </div>
      )}

      {resetTarget && (
        <div className="fixed inset-0 bg-[#052E23]/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-emerald-900/10 space-y-4">
            <h3 className="text-lg font-extrabold text-[#052E23]">
              Reset Password for {resetTarget.fullName}
            </h3>
            <p className="text-xs text-slate-500">
              Username: <strong>{resetTarget.username}</strong>. Enter a new password (min 8 characters).
            </p>
            <input
              type="password"
              placeholder="New Password (min 8 chars)"
              value={resetPasswordInput}
              onChange={(e) => setResetPasswordInput(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#052E23]"
            />
            <div className="flex justify-end space-x-3">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetPasswordInput.length < 8}
                onClick={() => {
                  void (async () => {
                    try {
                      const res = await usersApi.resetPassword(resetTarget.id, resetPasswordInput);
                      setResetMsg(res.message);
                      setResetTarget(null);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Failed to reset password.');
                    }
                  })();
                }}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#052E23] hover:bg-emerald-900 disabled:opacity-50 text-white cursor-pointer"
              >
                Save New Password
              </button>
            </div>
          </div>
        </div>
      )}

      {permTarget && (
        <div className="fixed inset-0 bg-[#052E23]/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-emerald-900/10 space-y-4 max-h-[85vh] flex flex-col">
            <div>
              <h3 className="text-lg font-extrabold text-[#052E23]">
                Customize Access for {permTarget.fullName}
              </h3>
              <p className="text-xs text-slate-500">
                Choose exactly which screens and actions <strong>{permTarget.username}</strong> ({permTarget.role}) can use.
              </p>
            </div>

            <div className="overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5 pr-1">
              {allPerms.map((p) => {
                const checked = selectedPerms.includes(p.key);
                return (
                  <label
                    key={p.key}
                    className={`flex items-start space-x-2.5 p-3 rounded-xl border text-xs cursor-pointer transition ${
                      checked
                        ? 'bg-emerald-50 border-emerald-300 text-[#052E23]'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedPerms((prev) =>
                          prev.includes(p.key) ? prev.filter((x) => x !== p.key) : [...prev, p.key]
                        )
                      }
                      className="mt-0.5"
                    />
                    <div>
                      <p className="font-bold">{p.key}</p>
                      {p.description && <p className="text-[11px] text-slate-500">{p.description}</p>}
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  void (async () => {
                    try {
                      await usersApi.updatePermissions(permTarget.id, null);
                      setResetMsg(`Reset ${permTarget.username} back to default ${permTarget.role} permissions.`);
                      setPermTarget(null);
                      await loadUsers();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Failed to reset permissions.');
                    }
                  })();
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              >
                Reset to Role Default
              </button>
              <div className="flex space-x-2">
                <button
                  type="button"
                  onClick={() => setPermTarget(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void (async () => {
                      try {
                        await usersApi.updatePermissions(permTarget.id, selectedPerms);
                        setResetMsg(`Saved custom permissions for ${permTarget.username}.`);
                        setPermTarget(null);
                        await loadUsers();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Failed to save permissions.');
                      }
                    })();
                  }}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#052E23] to-[#047857] text-white cursor-pointer"
                >
                  Save Custom Access
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
