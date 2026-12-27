import { useCallback, useState } from 'react';
import { isStagingEnvironment } from './api/client';
import { useFuelFlowApiStore } from './hooks/useFuelFlowApiStore';
import { SplashScreen } from './components/SplashScreen';
import { LoginView } from './components/LoginView';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { NozzlesView } from './components/NozzlesView';
import { InventoryView } from './components/InventoryView';
import { ShiftsView } from './components/ShiftsView';
import { SalesView } from './components/SalesView';
import { ExpensesView } from './components/ExpensesView';
import { CreditView } from './components/CreditView';
import { SuppliersView } from './components/SuppliersView';
import { ReportsView } from './components/ReportsView';
import { EmployeesView } from './components/EmployeesView';
import { AuditLogsView } from './components/AuditLogsView';
import { UsersView } from './components/UsersView';
import { SettingsView } from './components/SettingsView';
import { BillingView } from './components/BillingView';
import { ProfileView } from './components/ProfileView';
import { PosView } from './components/PosView';

export function App() {
  const [currentTab, setCurrentTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const handleSplashFinish = useCallback(() => setShowSplash(false), []);
  const store = useFuelFlowApiStore();

  if (showSplash) {
    return <SplashScreen onFinish={handleSplashFinish} />;
  }

  if (store.authChecking) {
    return (
      <div className="min-h-screen bg-[#071D3B] flex items-center justify-center text-white text-sm font-semibold">
        Restoring authenticated FUELFLOW session...
      </div>
    );
  }

  if (!store.currentUser) {
    return (
      <LoginView
        onLogin={store.login}
        onEnterDemo={store.enterDemoMode}
        sessionNotice={store.sessionNotice}
      />
    );
  }

  const perms = new Set(store.currentUser.permissions);
  const can = (perm: string) => perms.has(perm);
  const isAdmin = store.currentUser.role === 'admin';
  const sub = store.currentUser.subscription;
  const showExpiryWarning =
    sub?.hasSubscription &&
    (sub.status === 'PAST_DUE' || (sub.daysRemaining !== null && sub.daysRemaining <= 5));

  return (
    <div className="flex min-h-screen bg-[#F4F7FC] text-[#334155] font-sans">
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={(tab) => {
          setCurrentTab(tab);
          setMobileMenuOpen(false);
        }}
        currentUser={store.currentUser}
        onLogout={store.logout}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          currentUser={store.currentUser}
          station={store.station}
          tanks={store.tanks}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onToggleDesktopSidebar={() => setSidebarCollapsed((v) => !v)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-7 overflow-y-auto space-y-6">
          {isStagingEnvironment() && (
            <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-xl px-4 py-2.5 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>STAGING ENVIRONMENT (TEST ONLY):</strong> Connected to the isolated staging API &amp; test database. Do not enter real live client business records here.
              </span>
            </div>
          )}

          {showExpiryWarning && sub && (
            <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-lg px-4 py-3 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Subscription Notice ({sub.planName}):</strong>{' '}
                {sub.status === 'PAST_DUE'
                  ? 'Your monthly subscription is past due. Please submit renewal payment under Settings to avoid suspension.'
                  : `Your plan expires in ${sub.daysRemaining} day(s) (${sub.currentPeriodEnd?.slice(0, 10)}).`}
              </span>
              <button
                type="button"
                onClick={() => setCurrentTab('billing')}
                className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer transition"
              >
                View Invoices &amp; Renew
              </button>
            </div>
          )}

          {store.isDemo && (
            <div className="bg-blue-50 border border-blue-200 text-[#0B1F3A] rounded-xl px-4 py-3 text-xs font-medium flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong className="font-semibold text-[#1677F2]">Interactive Client Demo Mode:</strong> Exploring FUELFLOW in browser memory (changes are not saved to PostgreSQL).
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void store.enterDemoMode(true)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-xs font-semibold text-[#0B1F3A] hover:border-[#1677F2] cursor-pointer transition"
                >
                  Reset to Empty
                </button>
                <button
                  type="button"
                  onClick={() => void store.enterDemoMode(false)}
                  className="px-2.5 py-1 rounded-lg bg-[#1677F2] text-xs font-semibold text-white hover:bg-[#0F62D1] cursor-pointer transition"
                >
                  Load Sample Data
                </button>
                <button
                  type="button"
                  onClick={() => void store.logout()}
                  className="text-xs font-semibold text-[#1677F2] hover:text-[#0B1F3A] underline cursor-pointer"
                >
                  Exit Demo
                </button>
              </div>
            </div>
          )}

          {store.dataError && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-4 text-xs font-semibold flex justify-between items-center">
              <span>{store.dataError}</span>
              <button
                onClick={() => void store.refreshAll()}
                className="underline font-bold ml-4"
              >
                Retry
              </button>
            </div>
          )}

          {store.loadingData && (
            <div className="text-xs text-gray-500 font-medium">
              Syncing station data from PostgreSQL...
            </div>
          )}

          {currentTab === 'dashboard' && can('dashboard:view') && (
            <Dashboard
              currentUserName={store.currentUser.fullName}
              tanks={store.tanks}
              nozzles={store.nozzles}
              sales={store.sales}
              customers={store.customers}
              summary={store.summary}
              setCurrentTab={setCurrentTab}
              canCreateSale={can('sales:create')}
              canOpenShift={can('shift:open')}
              canRecordDelivery={can('inventory:record_delivery')}
              canRecordCredit={can('credit:record_payment')}
            />
          )}

          {currentTab === 'nozzles' && can('nozzle:view') && (
            <NozzlesView
              nozzles={store.nozzles}
              tanks={store.tanks}
              canManage={can('nozzle:manage')}
              canUpdatePrice={can('nozzle:update_price')}
              onRefresh={store.refreshAll}
            />
          )}

          {currentTab === 'inventory' && can('inventory:view') && (
            <InventoryView
              tanks={store.tanks}
              products={store.products}
              deliveries={store.deliveries}
              suppliers={store.suppliers}
              canRecordDelivery={can('inventory:record_delivery')}
              canAdjustStock={can('inventory:adjust_stock')}
              onRefresh={store.refreshAll}
            />
          )}

          {currentTab === 'shifts' && can('shift:view') && (
            <ShiftsView
              shifts={store.shifts}
              stationName={store.station?.name}
              isAdmin={isAdmin}
              canOpen={can('shift:open')}
              canClose={can('shift:close')}
              onRefresh={store.refreshAll}
            />
          )}

          {currentTab === 'sales' && can('sales:view') && (
            <SalesView
              nozzles={store.nozzles}
              sales={store.sales}
              shifts={store.shifts}
              customers={store.customers}
              isAdmin={isAdmin}
              canCreate={can('sales:create')}
              onRefresh={store.refreshAll}
            />
          )}

          {currentTab === 'pos' && can('sales:view') && (
            <PosView
              station={store.station}
              customers={store.customers}
              isAdmin={isAdmin}
              canSell={can('sales:create')}
              canManageStock={can('inventory:adjust_stock')}
              onRefresh={store.refreshAll}
            />
          )}

          {currentTab === 'expenses' && can('expense:view') && (
            <ExpensesView
              expenses={store.expenses}
              isAdmin={isAdmin}
              canCreate={can('expense:create')}
              onRefresh={store.refreshAll}
            />
          )}

          {currentTab === 'credit' && can('credit:view') && (
            <CreditView
              customers={store.customers}
              creditTxs={store.creditTxs}
              stationName={store.station?.name}
              isAdmin={isAdmin}
              canManageCustomers={can('credit:manage_customers')}
              canRecordPayment={can('credit:record_payment')}
              onRefresh={store.refreshAll}
            />
          )}

          {currentTab === 'suppliers' && can('supplier:view') && (
            <SuppliersView
              suppliers={store.suppliers}
              products={store.products}
              canManage={can('supplier:manage')}
              onRefresh={store.refreshAll}
            />
          )}

          {currentTab === 'reports' && can('reports:view') && (
            <ReportsView
              stationName={store.station?.name}
              summary={store.summary}
              sales={store.sales}
              shifts={store.shifts}
              tanks={store.tanks}
              nozzles={store.nozzles}
              deliveries={store.deliveries}
              expenses={store.expenses}
              customers={store.customers}
              creditTxs={store.creditTxs}
              suppliers={store.suppliers}
              canExport={can('reports:export')}
            />
          )}

          {currentTab === 'employees' && can('employee:view') && (
            <EmployeesView
              canManage={can('employee:manage')}
              onRefreshStation={store.refreshAll}
            />
          )}

          {currentTab === 'audit' && can('audit:view') && <AuditLogsView />}

          {currentTab === 'users' && can('user:view') && (
            <UsersView
              currentUserId={store.currentUser.id}
              isAdmin={isAdmin}
              canManage={can('user:manage')}
            />
          )}

          {currentTab === 'profile' && (
            <ProfileView
              currentUser={store.currentUser}
              onRefresh={store.refreshAll}
            />
          )}

          {currentTab === 'billing' && can('settings:view') && (
            <BillingView
              canManageBilling={can('settings:manage')}
              onRefresh={store.refreshAll}
            />
          )}

          {currentTab === 'settings' && can('settings:view') && (
            <SettingsView
              station={store.station}
              currentUser={store.currentUser}
              canManageBusiness={can('settings:manage')}
              onRefresh={store.refreshAll}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
