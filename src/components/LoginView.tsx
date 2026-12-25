import React, { useState } from 'react';
import { Lock, AlertCircle, Sparkles, ArrowRight } from 'lucide-react';
import { isStaticPreviewWithoutBackend } from '../api/client';
import { BrandLogo } from './BrandLogo';

interface LoginViewProps {
  onLogin: (username: string, password: string) => Promise<void>;
  onEnterDemo?: (empty?: boolean) => Promise<void>;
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
    <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-xl shadow-sm border border-[#E2E8F0] overflow-hidden">
        <div className="h-1.5 bg-[#142B45]" />

        <div className="p-8 space-y-6">
          <div className="flex items-center space-x-3.5">
            <div className="bg-white p-1.5 rounded-lg border border-[#E2E8F0]">
              <BrandLogo className="w-14 h-12" />
            </div>
            <div>
              <h1 className="text-[22px] font-bold tracking-tight text-[#142B45]">FUELFLOW</h1>
              <p className="text-xs text-[#64748B] font-medium">
                Petrol Pump Management System
              </p>
            </div>
          </div>

          {isStaticPreview && onEnterDemo && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 space-y-3">
              <div className="flex items-start space-x-2.5 text-xs text-[#142B45]">
                <Sparkles className="w-4 h-4 flex-shrink-0 mt-0.5 text-[#2878D0]" />
                <span>
                  <strong>Interactive Client Demo Ready:</strong> GitHub Pages hosts the frontend only (no PostgreSQL server). Launch the interactive demo below to explore all FUELFLOW screens with sample PKR station data.
                </span>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setError(null);
                    setSubmitting(true);
                    void onEnterDemo(false)
                      .catch((err) =>
                        setError(err instanceof Error ? err.message : 'Unable to start demo mode.')
                      )
                      .finally(() => setSubmitting(false));
                  }}
                  className="w-full ff-btn-primary text-xs"
                >
                  <span>Open Sample Demo (Pre-filled)</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setError(null);
                    setSubmitting(true);
                    void onEnterDemo(true)
                      .catch((err) =>
                        setError(err instanceof Error ? err.message : 'Unable to start empty demo.')
                      )
                      .finally(() => setSubmitting(false));
                  }}
                  className="w-full ff-btn-secondary text-xs"
                >
                  <span>Open Empty Demo (Start Fresh)</span>
                </button>
              </div>
            </div>
          )}

          {(sessionNotice || error) && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3.5 text-xs font-medium flex items-start space-x-2.5">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{error || sessionNotice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#334155] uppercase tracking-wide mb-1.5">
                Username
              </label>
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter station username"
                className="ff-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] uppercase tracking-wide mb-1.5">
                Password
              </label>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="ff-input"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full ff-btn-primary py-2.5"
            >
              <Lock className="w-4 h-4" />
              <span>{submitting ? 'Signing in...' : 'Sign In to Station'}</span>
            </button>
          </form>

          <p className="text-[11px] text-center text-[#64748B]">
            Authenticated PostgreSQL Session • Role-Based Access Control
          </p>
        </div>
      </div>
    </div>
  );
};
