import React, { useEffect, useState } from 'react';
import { KeyRound, Save, Shield, UserCircle } from 'lucide-react';
import { authApi } from '../api/fuelflowApi';
import type { AuthUser } from '../api/types';

interface ProfileViewProps {
  currentUser: AuthUser;
  onRefresh?: () => Promise<void>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ currentUser, onRefresh }) => {
  const [fullName, setFullName] = useState(currentUser.fullName);
  const [username, setUsername] = useState(currentUser.username);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passSaving, setPassSaving] = useState(false);
  const [passMsg, setPassMsg] = useState<string | null>(null);
  const [passErr, setPassErr] = useState<string | null>(null);

  useEffect(() => {
    setFullName(currentUser.fullName);
    setUsername(currentUser.username);
  }, [currentUser.fullName, currentUser.username]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setProfileErr(null);
    if (fullName.trim().length < 2 || username.trim().length < 3) {
      setProfileErr('Please enter a valid full name and username (min 3 characters).');
      return;
    }
    setProfileSaving(true);
    try {
      await authApi.updateProfile({
        fullName: fullName.trim(),
        username: username.trim(),
      });
      await onRefresh?.();
      setProfileMsg('Your account profile has been updated.');
    } catch (error) {
      setProfileErr(error instanceof Error ? error.message : 'Could not update profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg(null);
    setPassErr(null);
    if (!currentPassword || newPassword.length < 8) {
      setPassErr('Enter your current password and a new password (at least 8 characters).');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassErr('New password and confirmation do not match.');
      return;
    }
    setPassSaving(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPassMsg('Your password has been changed successfully.');
    } catch (error) {
      setPassErr(error instanceof Error ? error.message : 'Could not change password.');
    } finally {
      setPassSaving(false);
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="bg-white p-6 rounded-lg shadow-sm border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-[#142B45]">My Profile & Login Credentials</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Update your personal display name, login username, and account password.
          </p>
        </div>
        <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold bg-blue-50 text-[#2878D0] border border-[#E2E8F0] capitalize self-start sm:self-center">
          <Shield className="w-3.5 h-3.5 mr-1.5 text-[#2878D0]" />
          {currentUser.role} • {currentUser.stationCode}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveProfile}
          className="bg-white rounded-lg p-6 shadow-sm border border-[#E2E8F0] space-y-4"
        >
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-blue-50 text-[#2878D0]">
              <UserCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#142B45]">Account Profile</h3>
              <p className="text-xs text-slate-500">Change your display name or sign-in username.</p>
            </div>
          </div>

          {profileMsg && (
            <div className="bg-green-50 border border-green-200 text-green-800 rounded-xl p-3 text-xs font-semibold">
              {profileMsg}
            </div>
          )}
          {profileErr && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-3 text-xs font-semibold">
              {profileErr}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#142B45]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Login Username</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#142B45]"
            />
          </div>

          <button
            type="submit"
            disabled={profileSaving}
            className="bg-[#2878D0] hover:bg-[#1E63B0] disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-2 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-white" />
            <span>{profileSaving ? 'Saving...' : 'Save Account Profile'}</span>
          </button>
        </form>

        <form
          onSubmit={handleChangePassword}
          className="bg-white rounded-lg p-6 shadow-sm border border-[#E2E8F0] space-y-4"
        >
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#142B45]">Change Password</h3>
              <p className="text-xs text-slate-500">Keep your station account secure with a strong password.</p>
            </div>
          </div>

          {passMsg && (
            <div className="bg-green-50 border border-green-200 text-green-800 rounded-xl p-3 text-xs font-semibold">
              {passMsg}
            </div>
          )}
          {passErr && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-3 text-xs font-semibold">
              {passErr}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Current Password</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm text-[#142B45]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">New Password</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm text-[#142B45]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Confirm Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat new password"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm text-[#142B45]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={passSaving}
            className="bg-[#142B45] hover:bg-[#1C3550] disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-2 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5 text-white" />
            <span>{passSaving ? 'Updating...' : 'Update Password'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
