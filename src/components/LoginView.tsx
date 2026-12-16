import React, { useState } from 'react';
import { Lock, AlertCircle, Sparkles, ArrowRight } from 'lucide-react';
import { isStaticPreviewWithoutBackend } from '../api/client';
import { BrandLogo } from './BrandLogo';

interface LoginViewProps {
  onLogin: (username: string, password: string) => Promise<void>;
  onEnterDemo?: () => Promise<void>;
  sessionNotice?: string | null;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLogin, onEnterDemo, sessionNotice }) => {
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
    <div className="min-h-screen bg-gradient-to-br from-[#031D16] via-[#052E23] to-[#083D2E] flex items-center justify-center p-4 relative overflow-hidden">
      {/* Subtle ambient petroleum/gold radial accents */}
      <div className="pointer-events-none absolute -top-28 -left-28 w-96 h-96 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 -right-28 w-96 h-96 rounded-full bg-amber-400/10 blur-3xl" />

      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-emerald-900/10 overflow-hidden animate-fadeIn">
        {/* Top golden-emerald stripe matching station canopy */}
        <div className="h-1.5 bg-gradient-to-r from-emerald-700 via-amber-400 to-emerald-600" />

        <div className="p-8 space-y-6">
          <div className="flex items-center space-x-3.5">
            <div className="bg-emerald-50 p-2 rounded-2xl border border-emerald-100 shadow-sm">
              <BrandLogo className="w-10 h-10" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-wider text-[#052E23]">FUELFLOW</h1>
              <p className="text-xs text-emerald-700 font-semibold">
                Fueling Your Journey • PKR Station Suite
              </p>
            </div>
          </div>

          {isStaticPreview && onEnterDemo && (
            <div className="bg-gradient-to-br from-emerald-50 to-amber-50/70 border border-emerald-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-start space-x-2.5 text-xs text-emerald-950">
                <Sparkles className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-500" />
                <span>
                  <strong>Interactive Client Demo Ready:</strong> GitHub Pages hosts the frontend only (no PostgreSQL server). Launch the interactive demo below to explore all FUELFLOW screens with sample PKR station data.
                </span>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setError(null);
                  setSubmitting(true);
                  void onEnterDemo()
                    .catch((err) =>
                      setError(err instanceof Error ? err.message : 'Unable to start demo mode.')
                    )
                    .finally(() => setSubmitting(false));
                }}
                className="w-full bg-gradient-to-r from-[#052E23] to-[#047857] hover:from-[#04241B] hover:to-[#059669] disabled:opacity-60 text-white py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center space-x-2 shadow-md shadow-emerald-900/20 transition-all duration-200 cursor-pointer"
              >
                <span>Open Interactive Client Demo</span>
                <ArrowRight className="w-4 h-4 text-amber-300" />
              </button>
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
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700 transition"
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
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700 transition"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-gradient-to-r from-[#052E23] to-[#047857] hover:from-[#04241B] hover:to-[#059669] disabled:opacity-60 text-white py-3 rounded-xl text-sm font-semibold transition-all duration-200 shadow-lg shadow-emerald-900/25 flex items-center justify-center space-x-2 cursor-pointer"
            >
              <Lock className="w-4 h-4 text-amber-300" />
              <span>{submitting ? 'Signing in...' : 'Sign In to Station'}</span>
            </button>
          </form>

          <p className="text-[11px] text-center text-gray-400">
            Authenticated PostgreSQL Session • Role-Based Access Control
          </p>
        </div>
      </div>
    </div>
  );
};
