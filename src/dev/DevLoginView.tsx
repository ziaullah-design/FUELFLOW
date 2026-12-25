import React, { useState } from 'react';
import { Lock, AlertCircle } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';

interface DevLoginViewProps {
  onLogin: (username: string, password: string) => Promise<void>;
  sessionNotice?: string | null;
}

export const DevLoginView: React.FC<DevLoginViewProps> = ({ onLogin, sessionNotice }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('Enter your developer username and password.');
      return;
    }
    setSubmitting(true);
    try {
      await onLogin(username.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Developer sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="theme-dev min-h-screen bg-[#0B1F35] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#1C3550] border border-[#334B63] rounded-xl shadow-md overflow-hidden">
        <div className="h-1.5 bg-[#2878D0]" />
        <div className="p-8 space-y-6">
          <div className="flex items-center space-x-3.5">
            <div className="bg-white p-1.5 rounded-lg border border-[#334B63]">
              <BrandLogo className="w-14 h-12" />
            </div>
            <div>
              <h1 className="text-[20px] font-bold tracking-tight text-[#F8FAFC]">
                FUELFLOW DEV PANEL
              </h1>
              <p className="text-xs text-[#CBD5E1] font-medium">
                Private Developer Operations Portal
              </p>
            </div>
          </div>

          {(sessionNotice || error) && (
            <div className="bg-red-950/60 border border-red-700/70 text-red-200 rounded-lg p-3.5 text-xs font-medium flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-400" />
              <span>{error || sessionNotice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#CBD5E1] uppercase tracking-wide mb-1.5">
                Developer Username
              </label>
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3.5 py-2.5 text-sm font-medium text-[#F8FAFC] placeholder-slate-400 focus:outline-none focus:border-[#2878D0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#CBD5E1] uppercase tracking-wide mb-1.5">
                Password
              </label>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3.5 py-2.5 text-sm font-medium text-[#F8FAFC] placeholder-slate-400 focus:outline-none focus:border-[#2878D0]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full ff-btn-primary py-2.5"
            >
              <Lock className="w-4 h-4" />
              <span>{submitting ? 'Authenticating...' : 'Sign In to Developer Portal'}</span>
            </button>
          </form>

          <p className="text-[11px] text-center text-[#CBD5E1]/70">
            Isolated Developer Auth • Inaccessible to Petrol Pump Clients
          </p>
        </div>
      </div>
    </div>
  );
};
