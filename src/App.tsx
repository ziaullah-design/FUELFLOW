import { useState } from 'react';
import { useFuelFlowApiStore } from './hooks/useFuelFlowApiStore';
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
import { ProfileView } from './components/ProfileView';
import { PosView } from './components/PosView';

export function App() {
  const [currentTab, setCurrentTab] = useState('dashboard');
  const store = useFuelFlowApiStore();

  if (store.authChecking) {
    return (
      <div className="min-h-screen bg-[#0B132B] flex items-center justify-center text-white text-sm font-semibold">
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
    <div className="flex min-h-screen bg-gray-50 text-gray-900 font-sans">
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        currentUser={store.currentUser}
        onLogout={store.logout}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          currentUser={store.currentUser}
          station={store.station}
          tanks={store.tanks}
        />

        <main className="flex-1 p-8 overflow-y-auto space-y-6">
          {showExpiryWarning && sub && (
            <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-xl px-4 py-3 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 shadow-xs">
              <span>
                <strong>Subscription Notice ({sub.planName}):</strong>{' '}
                {sub.status === 'PAST_DUE'
                  ? 'Your monthly subscription is past due. Please submit renewal payment under Settings to avoid suspension.'
                  : `Your plan expires in ${sub.daysRemaining} day(s) (${sub.currentPeriodEnd?.slice(0, 10)}).`}
              </span>
              <button
                type="button"
                onClick={() => setCurrentTab('settings')}
                className="px-3 py-1 rounded-lg bg-amber-600 text-white text-xs font-bold cursor-pointer"
              >
                View Invoices & Renew
              </button>
            </div>
          )}

          {store.isDemo && (
            <div className="bg-gradient-to-r from-amber-50 via-white to-emerald-50 border border-amber-200/80 text-[#052E23] rounded-xl px-4 py-3 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 shadow-xs">
              <span>
                <strong className="text-amber-700">Interactive Client Demo Mode:</strong> Exploring FUELFLOW with sample PKR station data in browser memory (changes are not saved to PostgreSQL).
              </span>
              <button
                type="button"
                onClick={() => void store.logout()}
                className="text-xs font-bold text-emerald-800 hover:text-emerald-950 underline cursor-pointer"
              >
                Exit Demo
              </button>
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
