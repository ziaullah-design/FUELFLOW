import React, { useEffect, useState } from 'react';
import { Bell, CheckCircle2, AlertTriangle, Menu, Calendar, Fuel } from 'lucide-react';
import { isDemoMode } from '../api/client';
import type { AuthUser, StationInfo, TankApi } from '../api/types';

interface HeaderProps {
  currentUser: AuthUser;
  station: StationInfo | null;
  tanks: TankApi[];
  onOpenMobileMenu?: () => void;
  onToggleDesktopSidebar?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  station,
  tanks,
  onOpenMobileMenu,
  onToggleDesktopSidebar,
}) => {
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const lowTanks = tanks.filter((t) => Number(t.currentStock) <= Number(t.lowStockThreshold));
  const formattedDate = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const formattedTime = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <header className="bg-white border-b border-[#E3EAF2] px-4 sm:px-6 lg:px-7 py-3 flex items-center justify-between sticky top-0 z-20">
      <div className="flex items-center space-x-3 min-w-0">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-xl border border-[#E3EAF2] text-[#0B1F3A] hover:bg-[#F4F7FC] transition-colors cursor-pointer"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        {onToggleDesktopSidebar && (
          <button
            type="button"
            onClick={onToggleDesktopSidebar}
            className="hidden lg:inline-flex p-2 rounded-xl border border-[#E3EAF2] text-[#0B1F3A] hover:bg-[#F4F7FC] transition-colors cursor-pointer"
            aria-label="Toggle sidebar"
            title="Collapse / Expand Sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        <div className="hidden sm:flex items-center justify-center w-9 h-9 rounded-xl bg-[#1677F2]/10 text-[#1677F2] flex-shrink-0">
          <Fuel className="w-5 h-5" />
        </div>

        <div className="min-w-0">
          <div className="flex items-center space-x-2.5">
            <h2 className="text-[16px] sm:text-[18px] font-bold text-[#0B1F3A] tracking-tight truncate">
              FUELFLOW
            </h2>
            <span className="hidden md:inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-[#16A36A] border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-[#16A36A]" />
              <span>{isDemoMode() ? 'Demo Active' : 'Station Active'}</span>
            </span>
          </div>
          <p className="text-xs text-[#64748B] truncate">
            {station?.name || 'Station Dashboard'}
          </p>
        </div>
      </div>

      <div className="flex items-center space-x-2.5 sm:space-x-3">
        <div className="relative">
          <button
            type="button"
            onClick={() => setAlertsOpen((v) => !v)}
            className="relative p-2 rounded-xl bg-white hover:bg-[#F4F7FC] border border-[#E3EAF2] transition-colors cursor-pointer"
            title="Tank Stock Alerts"
            aria-label="Tank Stock Alerts"
          >
            <Bell className="w-5 h-5 text-[#334155]" />
            {lowTanks.length > 0 && (
              <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                {lowTanks.length}
              </span>
            )}
          </button>

          {alertsOpen && (
            <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-lg border border-[#E3EAF2] p-4 z-30">
              <p className="text-xs font-semibold uppercase text-[#64748B] mb-2">
                Tank Stock Alerts
              </p>
              {lowTanks.length === 0 ? (
                <div className="flex items-center space-x-2 text-xs text-[#16A36A] font-medium py-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>All underground tanks are at safe levels.</span>
                </div>
              ) : (
                <ul className="space-y-2">
                  {lowTanks.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-start space-x-2 text-xs bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-amber-900"
                    >
                      <AlertTriangle className="w-4 h-4 text-[#F2A900] flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">{t.name}</p>
                        <p className="tabular-nums">
                          {Number(t.currentStock).toLocaleString()} L remaining
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="hidden md:flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-[#F4F7FC] border border-[#E3EAF2] text-xs text-[#334155]">
          <Calendar className="w-4 h-4 text-[#64748B]" />
          <div className="leading-tight">
            <p className="font-semibold text-[#0B1F3A]">{formattedDate}</p>
            <p className="text-[11px] text-[#64748B] tabular-nums">{formattedTime}</p>
          </div>
        </div>

        <div className="hidden sm:flex items-center space-x-2 bg-[#0B1F3A] px-3.5 py-2 rounded-xl border border-[#122E54]">
          <span className="w-2 h-2 rounded-full bg-[#16A36A]" />
          <span className="text-xs font-semibold text-white tracking-wide">
            {station?.currency || 'PKR'}
          </span>
        </div>
      </div>
    </header>
  );
};
