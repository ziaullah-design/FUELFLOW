import React, { useState } from 'react';
import { Fuel, Lock, AlertCircle, Info } from 'lucide-react';
import { isStaticPreviewWithoutBackend } from '../api/client';

interface LoginViewProps {
  onLogin: (username: string, password: string) => Promise<void>;
  sessionNotice?: string | null;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLogin, sessionNotice }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isStaticPreview = isStaticPreviewWithoutBackend();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('Please enter your username and password.');
      return;
    }

    setSubmitting(true);
    try {
      await onLogin(username.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B132B] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-8 space-y-6">
        <div className="flex items-center space-x-3">
          <div className="bg-blue-600 text-white p-3 rounded-xl shadow-lg">
            <Fuel className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-wider text-gray-900">FUELFLOW</h1>
            <p className="text-xs text-gray-500 font-medium">Petrol Pump Management System • PKR</p>
          </div>
        </div>

        {isStaticPreview && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-3.5 text-xs font-medium flex items-start space-x-2.5">
            <Info className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-600" />
            <span>
              <strong>Static GitHub Pages Preview:</strong> This hosted preview runs the FUELFLOW frontend only. The Express backend and PostgreSQL database are unavailable on GitHub Pages, so sign-in and live station transactions are disabled here.
            </span>
          </div>
        )}

        {(sessionNotice || error) && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3.5 text-xs font-medium flex items-start space-x-2.5">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{error || sessionNotice}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Username</label>
            <input
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter station username"
              className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Password</label>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 focus:outline-none focus:border-blue-600"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white py-3 rounded-xl text-sm font-semibold transition shadow-lg shadow-blue-600/30 flex items-center justify-center space-x-2"
          >
            <Lock className="w-4 h-4" />
            <span>{submitting ? 'Signing in...' : 'Sign In to Station'}</span>
          </button>
        </form>

        <p className="text-[11px] text-center text-gray-400">
          Authenticated PostgreSQL Session • Role-Based Access Control
        </p>
      </div>
    </div>
  );
};
