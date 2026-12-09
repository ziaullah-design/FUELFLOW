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
} from 'lucide-react';
import type { AuthUser } from '../api/types';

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

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard:view' },
    { id: 'nozzles', label: 'Nozzles & Meters', icon: Fuel, perm: 'nozzle:view' },
    { id: 'inventory', label: 'Fuel Inventory', icon: Droplet, perm: 'inventory:view' },
    { id: 'shifts', label: 'Shift Management', icon: CalendarDays, perm: 'shift:view' },
    { id: 'sales', label: 'Daily Sales', icon: Receipt, perm: 'sales:view' },
    { id: 'expenses', label: 'Expense Management', icon: WalletCards, perm: 'expense:view' },
    { id: 'credit', label: 'Customer Credit', icon: Users, perm: 'credit:view' },
    { id: 'suppliers', label: 'Supplier & Delivery', icon: Truck, perm: 'supplier:view' },
    { id: 'reports', label: 'Reports & CSV', icon: BarChart3, perm: 'reports:view' },
    { id: 'employees', label: 'Employees', icon: UsersRound, perm: 'employee:view' },
    { id: 'audit', label: 'Audit Trail', icon: ShieldAlert, perm: 'audit:view' },
    { id: 'users', label: 'User Management', icon: UserCog, perm: 'user:view' },
    { id: 'settings', label: 'Settings', icon: SettingsIcon, perm: 'settings:view' },
  ].filter((item) => perms.has(item.perm));

  return (
    <aside className="w-64 bg-[#0B132B] text-slate-300 flex flex-col h-screen sticky top-0 shadow-xl">
      <div className="p-6 border-b border-slate-800 flex items-center space-x-3">
        <div className="bg-blue-600 text-white p-2.5 rounded-xl shadow-lg flex items-center justify-center">
          <Fuel className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-xl font-black tracking-wider text-white">FUELFLOW</h1>
          <p className="text-xs text-blue-400 font-medium">{currentUser.stationCode}</p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-4 py-4 space-y-1">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setCurrentTab(item.id)}
              className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl font-medium text-sm transition-all duration-200 ${
                isActive
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'hover:bg-slate-800/60 text-slate-400 hover:text-white'
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800 bg-[#070d1f] space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-blue-400 flex-shrink-0" />
            <span className="text-xs text-white font-semibold truncate">{currentUser.fullName}</span>
          </div>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-900/60 text-blue-300 uppercase font-bold border border-blue-700/50">
            {currentUser.role}
          </span>
        </div>

        <button
          onClick={() => void onLogout()}
          className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg px-3 py-2 border border-slate-700 flex items-center justify-center space-x-2 transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
};
