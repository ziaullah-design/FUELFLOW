import React from 'react';
import {
  LayoutDashboard,
  Fuel,
  Droplet,
  CalendarDays,
  Receipt,
  ReceiptText,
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
  X,
} from 'lucide-react';
import type { AuthUser } from '../api/types';
import { BrandLogo } from './BrandLogo';

interface SidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  currentUser: AuthUser;
  onLogout: () => Promise<void>;
  collapsed?: boolean;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  setCurrentTab,
  currentUser,
  onLogout,
  collapsed = false,
  mobileOpen = false,
  onCloseMobile,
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
    { id: 'billing', label: 'Billing & Invoices', icon: ReceiptText, perm: 'settings:view', feature: '' },
    { id: 'settings', label: 'Settings', icon: SettingsIcon, perm: 'settings:view', feature: '' },
    { id: 'profile', label: 'My Profile', icon: UserCircle, perm: '', feature: '' },
  ].filter(
    (item) =>
      (!item.perm || perms.has(item.perm)) &&
      (!item.feature || !planFeatures || planFeatures.has(item.feature))
  );

  const renderSidebar = (isMobile = false) => {
    const isCompact = !isMobile && collapsed;
    return (
      <aside
        className={`${
          isCompact ? 'w-20' : 'w-64'
        } bg-[#071D3B] text-[#CBD5E1] flex flex-col h-screen sticky top-0 border-r border-[#122E54] select-none transition-all duration-200`}
      >
        <div
          className={`px-4 py-4 border-b border-[#122E54] flex items-center ${
            isCompact ? 'justify-center' : 'justify-between'
          }`}
        >
          <div className={`flex items-center ${isCompact ? 'justify-center' : 'space-x-3'}`}>
            <div className="bg-[#0B1F3A] p-1.5 rounded-xl border border-[#1E3F6B] shadow-xs flex items-center justify-center flex-shrink-0">
              <BrandLogo className={isCompact ? 'w-8 h-8' : 'w-9 h-9'} />
            </div>
            {!isCompact && (
              <div>
                <h1 className="text-base font-bold tracking-wide text-white leading-tight">
                  FUELFLOW
                </h1>
                <p className="text-[11px] text-slate-300 font-medium tracking-wide">
                  Station Management
                </p>
              </div>
            )}
          </div>
          {isMobile && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-[#1677F2]/20 transition-colors"
              aria-label="Close navigation menu"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1" aria-label="Main navigation">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={isCompact ? item.label : undefined}
                onClick={() => setCurrentTab(item.id)}
                className={`group w-full flex items-center ${
                  isCompact ? 'justify-center px-2' : 'justify-between px-3'
                } py-2.5 rounded-xl text-[13px] font-medium transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1677F2] ${
                  isActive
                    ? 'bg-[#1677F2] text-white font-semibold shadow-sm'
                    : 'text-[#CBD5E1] hover:bg-[#1677F2]/15 hover:text-white'
                }`}
              >
                <span className={`flex items-center ${isCompact ? '' : 'space-x-3'}`}>
                  <Icon
                    className={`w-4 h-4 transition-transform duration-150 ${
                      isActive
                        ? 'text-white'
                        : 'text-slate-400 group-hover:text-[#60A5FA] group-hover:translate-x-0.5'
                    }`}
                  />
                  {!isCompact && <span>{item.label}</span>}
                </span>
                {!isCompact && isActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-white/90" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3.5 border-t border-[#122E54] bg-[#05162E] space-y-2.5">
          <button
            type="button"
            onClick={() => setCurrentTab('profile')}
            className={`w-full flex items-center ${
              isCompact ? 'justify-center' : 'justify-between'
            } hover:bg-[#1677F2]/15 rounded-xl p-2 transition-colors cursor-pointer`}
            title="Open My Profile & Credentials"
          >
            <div className={`flex items-center min-w-0 ${isCompact ? '' : 'space-x-2.5'}`}>
              <div className="w-7 h-7 rounded-full bg-[#1677F2]/25 border border-[#1677F2]/40 flex items-center justify-center flex-shrink-0">
                <ShieldCheck className="w-4 h-4 text-[#60A5FA]" />
              </div>
              {!isCompact && (
                <div className="text-left min-w-0">
                  <p className="text-xs text-white font-semibold truncate">
                    {currentUser.fullName}
                  </p>
                  <p className="text-[10px] text-slate-400 uppercase font-medium">
                    {currentUser.role}
                  </p>
                </div>
              )}
            </div>
          </button>

          <button
            type="button"
            title={isCompact ? 'Sign Out' : undefined}
            onClick={() => void onLogout()}
            className="w-full bg-[#0B1F3A] hover:bg-[#1677F2]/20 text-slate-100 text-xs font-semibold rounded-xl px-3 py-2 border border-[#122E54] flex items-center justify-center space-x-2 transition-colors cursor-pointer active:scale-[0.98]"
          >
            <LogOut className="w-3.5 h-3.5 text-slate-300" />
            {!isCompact && <span>Sign Out</span>}
          </button>
        </div>
      </aside>
    );
  };

  return (
    <>
      <div className="hidden lg:block">{renderSidebar(false)}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50">{renderSidebar(true)}</div>
        </div>
      )}
    </>
  );
};
