import React, { useState } from 'react';
import { Bell, CheckCircle2, AlertTriangle } from 'lucide-react';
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
    <header className="bg-white/95 backdrop-blur-md border-b border-emerald-900/10 px-8 py-4 flex items-center justify-between sticky top-0 z-20 shadow-xs">
      <div className="flex items-center space-x-4">
        <div className="w-1 h-8 rounded-full bg-gradient-to-b from-emerald-600 to-amber-400 hidden sm:block" />
        <div>
          <h2 className="text-xl font-extrabold text-[#052E23] tracking-tight">
            {station?.name || 'Station Dashboard'}
          </h2>
          <p className="text-xs text-gray-500">
            Signed in as{' '}
            <span className="font-semibold text-emerald-700">{currentUser.fullName}</span>{' '}
            <span className="text-gray-400">({currentUser.role})</span>
          </p>
        </div>
      </div>

      <div className="flex items-center space-x-4">
        <div className="relative">
          <button
            type="button"
            onClick={() => setAlertsOpen((v) => !v)}
            className="relative p-2 rounded-xl bg-gray-50 hover:bg-emerald-50 border border-gray-200/80 transition cursor-pointer"
            title="Tank Stock Alerts"
          >
            <Bell className="w-5 h-5 text-gray-600 hover:text-emerald-700 transition" />
            {lowTanks.length > 0 && (
              <span className="absolute -top-1 -right-1 bg-amber-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center animate-pulse">
                {lowTanks.length}
              </span>
            )}
          </button>

          {alertsOpen && (
            <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl shadow-xl border border-gray-100 p-4 z-30 animate-fadeIn">
              <p className="text-xs font-bold uppercase text-gray-400 mb-2">Tank Stock Alerts</p>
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

        <div className="hidden sm:flex items-center space-x-2 bg-emerald-50 px-3.5 py-1.5 rounded-full border border-emerald-200">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span className="text-xs font-bold text-emerald-900">
            {station?.currency || 'PKR'} • PostgreSQL Live
          </span>
        </div>
      </div>
    </header>
  );
};
