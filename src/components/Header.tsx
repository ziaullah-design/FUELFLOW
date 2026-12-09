import React from 'react';
import { Bell } from 'lucide-react';
import type { AuthUser, StationInfo, TankApi } from '../api/types';

interface HeaderProps {
  currentUser: AuthUser;
  station: StationInfo | null;
  tanks: TankApi[];
}

export const Header: React.FC<HeaderProps> = ({ currentUser, station, tanks }) => {
  const lowTanks = tanks.filter((t) => Number(t.currentStock) <= Number(t.lowStockThreshold));

  return (
    <header className="bg-white border-b border-gray-200 px-8 py-4 flex items-center justify-between sticky top-0 z-10 shadow-sm">
      <div className="flex items-center space-x-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">
            {station?.name || 'Station Dashboard'}
          </h2>
          <p className="text-xs text-gray-500">
            Signed in as <span className="font-semibold text-blue-600">{currentUser.fullName}</span> ({currentUser.role})
          </p>
        </div>
      </div>

      <div className="flex items-center space-x-6">
        <div className="relative cursor-pointer" title="Low Stock Alerts">
          <Bell className="w-5 h-5 text-gray-500 hover:text-gray-800 transition" />
          {lowTanks.length > 0 && (
            <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center animate-pulse">
              {lowTanks.length}
            </span>
          )}
        </div>

        <div className="hidden sm:flex items-center space-x-2 bg-blue-50 px-3 py-1.5 rounded-full border border-blue-200">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></div>
          <span className="text-xs font-semibold text-blue-900">
            {station?.currency || 'PKR'} • PostgreSQL Live
          </span>
        </div>
      </div>
    </header>
  );
};
