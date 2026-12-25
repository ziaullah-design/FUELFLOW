import React from 'react';
import {
  LayoutDashboard,
  Fuel,
  Droplet,
  CalendarDays,
  Receipt,
  WalletCards,
  Users,
  Truck,
  BarChart3,
  Settings as SettingsIcon,
  ShieldCheck,
  UserCog,
  UsersRound,
  ShieldAlert,
  LogOut,
  UserCircle,
  ShoppingBag,
} from 'lucide-react';
import type { AuthUser } from '../api/types';
import { BrandLogo } from './BrandLogo';

interface SidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  currentUser: AuthUser;
  onLogout: () => Promise<void>;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  setCurrentTab,
  currentUser,
  onLogout,
}) => {
  const perms = new Set(currentUser.permissions);
  const sub = currentUser.subscription;
  const planFeatures = sub?.hasSubscription ? new Set(sub.includedFeatures) : null;

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard:view', feature: '' },
    { id: 'nozzles', label: 'Nozzles & Meters', icon: Fuel, perm: 'nozzle:view', feature: 'nozzles' },
    { id: 'inventory', label: 'Fuel Inventory', icon: Droplet, perm: 'inventory:view', feature: 'inventory' },
    { id: 'shifts', label: 'Shift Management', icon: CalendarDays, perm: 'shift:view', feature: 'shifts' },
    { id: 'sales', label: 'Daily Sales', icon: Receipt, perm: 'sales:view', feature: 'sales' },
    { id: 'pos', label: 'POS & Lubricants', icon: ShoppingBag, perm: 'sales:view', feature: 'pos' },
    { id: 'expenses', label: 'Expense Management', icon: WalletCards, perm: 'expense:view', feature: 'expenses' },
    { id: 'credit', label: 'Customer Credit', icon: Users, perm: 'credit:view', feature: 'credit' },
    { id: 'suppliers', label: 'Supplier & Delivery', icon: Truck, perm: 'supplier:view', feature: 'suppliers' },
    { id: 'reports', label: 'Reports & CSV', icon: BarChart3, perm: 'reports:view', feature: 'reports' },
    { id: 'employees', label: 'Employees', icon: UsersRound, perm: 'employee:view', feature: 'employees' },
    { id: 'audit', label: 'Audit Trail', icon: ShieldAlert, perm: 'audit:view', feature: 'audit' },
    { id: 'users', label: 'User Management', icon: UserCog, perm: 'user:view', feature: 'users' },
    { id: 'settings', label: 'Settings', icon: SettingsIcon, perm: 'settings:view', feature: '' },
    { id: 'profile', label: 'My Profile', icon: UserCircle, perm: '', feature: '' },
  ].filter(
    (item) =>
      (!item.perm || perms.has(item.perm)) &&
      (!item.feature || !planFeatures || planFeatures.has(item.feature))
  );

  return (
    <aside className="w-64 bg-[#052E23] text-emerald-100/80 flex flex-col h-screen sticky top-0 shadow-2xl border-r border-emerald-950">
      {/* Golden-emerald top accent bar */}
      <div className="h-1 bg-gradient-to-r from-emerald-500 via-amber-400 to-emerald-500" />

      <div className="p-5 border-b border-emerald-900/70 flex items-center space-x-3">
        <div className="bg-white/10 backdrop-blur-sm p-2 rounded-xl border border-amber-400/25 shadow-inner flex items-center justify-center">
          <BrandLogo className="w-8 h-8" />
        </div>
        <div>
          <h1 className="text-xl font-black tracking-wider text-white">FUELFLOW</h1>
          <p className="text-[11px] text-amber-300 font-semibold tracking-wide">
            {currentUser.stationCode} • PETROLEUM
          </p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setCurrentTab(item.id)}
              className={`group w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-medium text-sm transition-all duration-200 cursor-pointer ${
                isActive
                  ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-lg shadow-black/25'
                  : 'hover:bg-emerald-900/50 text-emerald-100/70 hover:text-white hover:translate-x-0.5'
              }`}
            >
              <span className="flex items-center space-x-3">
                <Icon
                  className={`w-4 h-4 transition-colors ${
                    isActive ? 'text-amber-300' : 'text-emerald-300/70 group-hover:text-amber-300'
                  }`}
                />
                <span>{item.label}</span>
              </span>
              {isActive && <span className="w-1.5 h-1.5 rounded-full bg-amber-300" />}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-emerald-900/70 bg-[#032018] space-y-3">
        <button
          type="button"
          onClick={() => setCurrentTab('profile')}
          className="w-full flex items-center justify-between hover:bg-white/5 rounded-lg p-1.5 -mx-1.5 transition cursor-pointer"
          title="Open My Profile & Credentials"
        >
          <div className="flex items-center space-x-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span className="text-xs text-white font-semibold truncate">{currentUser.fullName}</span>
          </div>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-300 uppercase font-bold border border-amber-400/30">
            {currentUser.role}
          </span>
        </button>

        <button
          onClick={() => void onLogout()}
          className="w-full bg-emerald-950/80 hover:bg-emerald-900 text-emerald-100 text-xs font-semibold rounded-xl px-3 py-2 border border-emerald-800/70 flex items-center justify-center space-x-2 transition cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 text-amber-300" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
};
