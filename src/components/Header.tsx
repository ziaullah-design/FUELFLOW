import React, { useState } from 'react';
import { Bell, CheckCircle2, AlertTriangle } from 'lucide-react';
import { isDemoMode } from '../api/client';
import type { AuthUser, StationInfo, TankApi } from '../api/types';

interface HeaderProps {
  currentUser: AuthUser;
  station: StationInfo | null;
  tanks: TankApi[];
}

export const Header: React.FC<HeaderProps> = ({ currentUser, station, tanks }) => {
  const [alertsOpen, setAlertsOpen] = useState(false);
  const lowTanks = tanks.filter((t) => Number(t.currentStock) <= Number(t.lowStockThreshold));

  return (
    <header className="relative bg-gradient-to-r from-emerald-950/[0.04] via-white/95 to-amber-50/40 backdrop-blur-md border-b border-emerald-900/10 px-8 py-4 flex items-center justify-between sticky top-0 z-20 shadow-xs">
      <div className="flex items-center space-x-4">
        <div className="w-1.5 h-9 rounded-full bg-gradient-to-b from-[#052E23] via-emerald-600 to-amber-400 shadow-xs hidden sm:block" />
        <div>
          <div className="flex items-center space-x-2.5">
            <h2 className="text-xl font-extrabold text-[#052E23] tracking-tight">
              {station?.name || 'Station Dashboard'}
            </h2>
            <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-400/15 text-amber-800 border border-amber-400/30">
              Live Operations
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Signed in as{' '}
            <span className="font-semibold text-emerald-800">{currentUser.fullName}</span>{' '}
            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-900/5 text-[10px] font-bold uppercase tracking-wide text-[#052E23] ml-1">
              {currentUser.role}
            </span>
          </p>
        </div>
      </div>

      <div className="flex items-center space-x-3">
        <div className="relative">
          <button
            type="button"
            onClick={() => setAlertsOpen((v) => !v)}
            className="relative p-2.5 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-900/10 shadow-xs hover:shadow-sm transition-all duration-200 cursor-pointer"
            title="Tank Stock Alerts"
          >
            <Bell className="w-5 h-5 text-[#052E23] hover:text-emerald-700 transition" />
            {lowTanks.length > 0 && (
              <span className="absolute -top-1 -right-1 bg-amber-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center animate-pulse shadow-xs">
                {lowTanks.length}
              </span>
            )}
          </button>

          {alertsOpen && (
            <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl shadow-xl border border-emerald-900/10 p-4 z-30 animate-fadeIn">
              <p className="text-xs font-bold uppercase text-slate-400 mb-2">Tank Stock Alerts</p>
              {lowTanks.length === 0 ? (
                <div className="flex items-center space-x-2 text-xs text-emerald-700 font-semibold py-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>All underground tanks are at safe levels.</span>
                </div>
              ) : (
                <ul className="space-y-2">
                  {lowTanks.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-start space-x-2 text-xs bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-amber-900"
                    >
                      <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">{t.name}</p>
                        <p>{Number(t.currentStock).toLocaleString()} L remaining</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="hidden sm:flex items-center space-x-2.5 bg-gradient-to-r from-[#052E23] to-[#064E3B] px-4 py-2 rounded-full border border-emerald-700/60 shadow-sm shadow-emerald-950/15">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-xs shadow-emerald-400/60"></span>
          <span className="text-xs font-bold text-white tracking-wide">
            <span className="text-amber-300">{station?.currency || 'PKR'}</span>
            <span className="mx-1.5 text-emerald-300/60">•</span>
            {isDemoMode() ? 'Interactive Demo' : 'PostgreSQL Live'}
          </span>
        </div>
      </div>
    </header>
  );
};
