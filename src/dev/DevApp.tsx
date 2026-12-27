import React, { useCallback, useEffect, useState } from 'react';
import { BrandLogo } from '../components/BrandLogo';
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  HardDrive,
  History,
  LogOut,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import {
  devApi,
  downloadDevBackup,
  restoreDevSession,
  setDevAccessToken,
  setDevSessionExpiredHandler,
  type DevDashboardData,
  type DevProfile,
} from './devApi';
import { DevLoginView } from './DevLoginView';

type DevTab = 'overview' | 'subscriptions' | 'backups' | 'updates' | 'features' | 'requests' | 'clients';

const IMPLEMENTED_MODULES = [
  { key: 'employees', label: 'Employees & Payroll', desc: 'Staff profiles, salaries, and advances' },
  { key: 'reports', label: 'Reports & CSV Export', desc: 'Financial summaries and CSV downloads' },
  { key: 'credit', label: 'Customer Credit Ledger', desc: 'Fleet accounts, credit limits, and collections' },
  { key: 'suppliers', label: 'Suppliers & Deliveries', desc: 'Fuel suppliers, tanker deliveries, and payables' },
] as const;

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : 'Something went wrong.';
  if (msg.includes('Failed to fetch')) {
    return 'Could not reach the FUELFLOW server. Please check that the backend is running.';
  }
  return msg;
}

export const DevApp: React.FC = () => {
  const [checking, setChecking] = useState(true);
  const [devUser, setDevUser] = useState<DevProfile | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<DevTab>('overview');
  const [busy, setBusy] = useState(false);

  const [dashboard, setDashboard] = useState<DevDashboardData | null>(null);
  const [clients, setClients] = useState<Awaited<ReturnType<typeof devApi.clients>>>([]);
  const [installations, setInstallations] = useState<Awaited<ReturnType<typeof devApi.installations>>>([]);
  const [stations, setStations] = useState<Awaited<ReturnType<typeof devApi.stations>>>([]);
  const [backups, setBackups] = useState<Awaited<ReturnType<typeof devApi.backups>>>([]);
  const [backupConfig, setBackupConfig] = useState<Awaited<ReturnType<typeof devApi.backupConfig>> | null>(null);
  const [updatesInfo, setUpdatesInfo] = useState<Awaited<ReturnType<typeof devApi.updates>> | null>(null);
  const [requests, setRequests] = useState<Awaited<ReturnType<typeof devApi.requests>>>([]);
  const [errors, setErrors] = useState<Awaited<ReturnType<typeof devApi.errors>>>([]);
  const [auditLogs, setAuditLogs] = useState<Awaited<ReturnType<typeof devApi.auditLogs>>>([]);
  const [plans, setPlans] = useState<Awaited<ReturnType<typeof devApi.plans>>>([]);
  const [subscriptions, setSubscriptions] = useState<Awaited<ReturnType<typeof devApi.subscriptions>>>([]);
  const [invoices, setInvoices] = useState<Awaited<ReturnType<typeof devApi.invoices>>>([]);
  const [revenue, setRevenue] = useState<Awaited<ReturnType<typeof devApi.revenueReport>> | null>(null);

  // Subscription assignment & invoice forms
  const [subInstId, setSubInstId] = useState('');
  const [subPlanCode, setSubPlanCode] = useState<'BASIC' | 'STANDARD' | 'PREMIUM'>('STANDARD');
  const [subStatus, setSubStatus] = useState<'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'SUSPENDED'>('ACTIVE');
  const [invInstId, setInvInstId] = useState('');
  const [invMonth, setInvMonth] = useState(new Date().toISOString().slice(0, 7));

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Backup restore confirmation modal
  const [restoreTarget, setRestoreTarget] = useState<{ id: string; fileName: string } | null>(null);
  const [restorePhrase, setRestorePhrase] = useState('');

  // Feature Manager state
  const [selectedInstId, setSelectedInstId] = useState('');
  const [expenseCatsText, setExpenseCatsText] = useState('Generator Fuel, Canopy Cleaning, Staff Tea');
  const [showCnic, setShowCnic] = useState(true);
  const [requireCnic, setRequireCnic] = useState(false);
  const [showShiftPref, setShowShiftPref] = useState(true);
  const [allowCsv, setAllowCsv] = useState(true);
  const [includeAuditSummary, setIncludeAuditSummary] = useState(true);
  const [currencyLabel, setCurrencyLabel] = useState('PKR');
  const [stationNameInput, setStationNameInput] = useState('');
  const [stationCityInput, setStationCityInput] = useState('');
  const [lowStockDefault, setLowStockDefault] = useState(3000);
  const [receiptFooter, setReceiptFooter] = useState('Thank you for fueling with FUELFLOW');

  // Update release form
  const [newRelVersion, setNewRelVersion] = useState('');
  const [newRelNotes, setNewRelNotes] = useState('');

  // Client & installation forms
  const [clientName, setClientName] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [city, setCity] = useState('');
  const [instClientId, setInstClientId] = useState('');
  const [instStationId, setInstStationId] = useState('');
  const [instCode, setInstCode] = useState('');
  const [instName, setInstName] = useState('');

  // New Station & Admin Login onboarding form
  const [onboardClientId, setOnboardClientId] = useState('');
  const [onboardStationCode, setOnboardStationCode] = useState('');
  const [onboardStationName, setOnboardStationName] = useState('');
  const [onboardCity, setOnboardCity] = useState('');
  const [onboardUsername, setOnboardUsername] = useState('');
  const [onboardFullName, setOnboardFullName] = useState('');
  const [onboardPassword, setOnboardPassword] = useState('');

  // Request editor state
  const [reqNotes, setReqNotes] = useState<Record<string, string>>({});
  const [reqVersion, setReqVersion] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    const [d, c, i, s, b, bc, u, r, e, a, pl, subs, invs, rev] = await Promise.all([
      devApi.dashboard(),
      devApi.clients(),
      devApi.installations(),
      devApi.stations(),
      devApi.backups(),
      devApi.backupConfig(),
      devApi.updates(),
      devApi.requests(),
      devApi.errors(),
      devApi.auditLogs(),
      devApi.plans(),
      devApi.subscriptions(),
      devApi.invoices(),
      devApi.revenueReport(),
    ]);
    setDashboard(d);
    setClients(c);
    setInstallations(i);
    setStations(s);
    setBackups(b);
    setBackupConfig(bc);
    setUpdatesInfo(u);
    setRequests(r);
    setErrors(e);
    setAuditLogs(a);
    setPlans(pl);
    setSubscriptions(subs);
    setInvoices(invs);
    setRevenue(rev);
    if (!instClientId && c[0]) setInstClientId(c[0].id);
    if (!onboardClientId && c[0]) setOnboardClientId(c[0].id);
    if (!subInstId && i[0]) setSubInstId(i[0].id);
    if (!invInstId && i[0]) setInvInstId(i[0].id);
    if (!selectedInstId && i[0]) {
      setSelectedInstId(i[0].id);
      setStationNameInput(i[0].station?.name || i[0].name);
    }
  }, [instClientId, invInstId, onboardClientId, selectedInstId, subInstId]);

  useEffect(() => {
    setDevSessionExpiredHandler(() => {
      setDevAccessToken(null);
      setDevUser(null);
      setSessionNotice('Your developer session expired. Please sign in again.');
    });

    let active = true;
    (async () => {
      try {
        const restored = await restoreDevSession();
        if (restored && active) {
          const profile = await devApi.me();
          if (active) {
            setDevUser(profile);
            await loadAll();
          }
        }
      } catch {
        setDevAccessToken(null);
      } finally {
        if (active) setChecking(false);
      }
    })();

    return () => {
      active = false;
      setDevSessionExpiredHandler(null);
    };
  }, [loadAll]);

  const handleLogin = async (username: string, password: string) => {
    setSessionNotice(null);
    const res = await devApi.login(username, password);
    setDevAccessToken(res.accessToken);
    setDevUser(res.developer);
    await loadAll();
  };

  const handleLogout = async () => {
    try {
      await devApi.logout();
    } finally {
      setDevAccessToken(null);
      setDevUser(null);
    }
  };

  const runAction = async (fn: () => Promise<string | void>, fallbackMsg: string) => {
    setActionError(null);
    setActionNotice(null);
    setBusy(true);
    try {
      const customMsg = await fn();
      await loadAll();
      setActionNotice(typeof customMsg === 'string' && customMsg ? customMsg : fallbackMsg);
    } catch (err) {
      setActionError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen theme-dev bg-[#0B1F35] flex items-center justify-center text-[#F8FAFC] text-sm font-semibold">
        Loading Private Developer Control Panel...
      </div>
    );
  }

  if (!devUser) {
    return <DevLoginView onLogin={handleLogin} sessionNotice={sessionNotice} />;
  }

  const selectedInst = installations.find((i) => i.id === selectedInstId) ?? installations[0] ?? null;

  const navItems: Array<{ id: DevTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: 'Dashboard', icon: <Activity className="w-4 h-4" /> },
    {
      id: 'subscriptions',
      label: 'Subscriptions & Billing',
      icon: <CreditCard className="w-4 h-4" />,
      badge: revenue?.pendingVerifications || undefined,
    },
    { id: 'backups', label: 'Backup & Restore', icon: <HardDrive className="w-4 h-4" /> },
    { id: 'updates', label: 'Software Updates', icon: <UploadCloud className="w-4 h-4" /> },
    { id: 'features', label: 'Feature Manager', icon: <Sliders className="w-4 h-4" /> },
    {
      id: 'requests',
      label: 'Client Requests',
      icon: <MessageSquare className="w-4 h-4" />,
      badge: dashboard?.pendingClientRequests || undefined,
    },
    { id: 'clients', label: 'Clients & Logs', icon: <Building2 className="w-4 h-4" /> },
  ];

  return (
    <div className="theme-dev min-h-screen bg-[#0B1F35] text-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Dark Navy Sidebar */}
      <aside className="w-full lg:w-72 bg-[#142B45] text-[#CBD5E1] flex flex-col justify-between p-5 border-r border-[#334B63]">
        <div>
          <div className="flex items-center space-x-3 pb-5 border-b border-[#334B63]">
            <div className="bg-white p-1.5 rounded-lg flex items-center justify-center">
              <BrandLogo className="w-10 h-10" />
            </div>
            <div>
              <h1 className="font-bold text-base tracking-wide text-white">FUELFLOW OWNER</h1>
              <p className="text-[11px] text-[#CBD5E1] font-medium">Private Management Panel</p>
            </div>
          </div>

          <nav className="mt-5 space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-[#2878D0] text-white font-semibold'
                    : 'text-[#CBD5E1] hover:bg-[#1C3550] hover:text-white'
                }`}
              >
                <span className="flex items-center space-x-3">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge ? (
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-400 text-[#142B45]">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            ))}
          </nav>
        </div>

        <div className="pt-5 border-t border-[#334B63] space-y-3">
          <div className="bg-[#1C3550]/5 rounded-xl p-3 text-xs">
            <p className="font-bold text-white">{devUser.fullName}</p>
            <p className="text-emerald-300/80">Owner / Developer</p>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center justify-center space-x-2 px-4 py-2.5 rounded-xl bg-[#1C3550]/10 hover:bg-rose-600/80 text-white text-xs font-bold transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out Safely</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 p-6 lg:p-8 space-y-6 overflow-y-auto">
        {actionNotice && (
          <div className="bg-green-950/60 border border-green-700/60 text-green-200 rounded-lg p-4 text-sm font-semibold flex items-center space-x-2.5 shadow-xs">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <span>{actionNotice}</span>
          </div>
        )}
        {actionError && (
          <div className="bg-red-950/50 border border-red-700/60 text-red-200 rounded-lg p-4 text-sm font-semibold flex items-center space-x-2.5 shadow-xs">
            <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* 1. SIMPLIFIED DEVELOPER DASHBOARD */}
        {tab === 'overview' && dashboard && (
          <div className="space-y-6">
            <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-[#F8FAFC]">Owner Control Dashboard</h2>
                <p className="text-sm text-[#CBD5E1] mt-0.5">
                  Simple overview of your FUELFLOW businesses, backups, updates, and client requests.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      const res = await devApi.runBackup();
                      return `Backup created and verified (${res.fileName}).`;
                    }, 'Backup created.')
                  }
                  className="bg-[#2878D0] hover:bg-[#1E63B0] disabled:opacity-60 text-white px-5 py-3 rounded-xl text-sm font-bold flex items-center space-x-2 shadow-md cursor-pointer"
                >
                  <HardDrive className="w-4 h-4 text-[#CBD5E1]" />
                  <span>{busy ? 'Working...' : 'Create Backup Now'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('updates')}
                  className="bg-amber-950/50 hover:bg-amber-950/70 text-amber-200 border border-amber-700/60 px-5 py-3 rounded-xl text-sm font-bold flex items-center space-x-2 cursor-pointer"
                >
                  <UploadCloud className="w-4 h-4 text-amber-600" />
                  <span>Manage Updates</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              <div className="bg-[#1C3550] border border-[#334B63] text-white rounded-lg p-6 shadow-md">
                <p className="text-xs font-bold uppercase text-emerald-200">Total Client Businesses</p>
                <p className="text-3xl font-bold mt-2">{dashboard.totalClients}</p>
                <p className="text-xs text-emerald-100 mt-1">
                  {dashboard.activeInstallations} active station(s)
                </p>
              </div>

              <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs">
                <p className="text-xs font-bold uppercase text-[#CBD5E1]">Total Registered Users</p>
                <p className="text-3xl font-bold text-[#F8FAFC] mt-2">{dashboard.totalRegisteredUsers}</p>
                <p className="text-xs text-[#CBD5E1] mt-1">Admins, managers & cashiers</p>
              </div>

              <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs">
                <p className="text-xs font-bold uppercase text-[#CBD5E1]">System Health</p>
                <p className="text-2xl font-bold text-[#60A5FA] mt-2">
                  {dashboard.systemHealth.databaseConnected ? 'Healthy & Online' : 'Database Offline'}
                </p>
                <p className="text-xs text-[#CBD5E1] mt-1">
                  Response time: {dashboard.systemHealth.databaseLatencyMs} ms
                </p>
              </div>

              <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs">
                <p className="text-xs font-bold uppercase text-[#CBD5E1]">Latest Backup Status</p>
                <p className="text-xl font-bold text-[#F8FAFC] mt-2">
                  {dashboard.latestBackup ? dashboard.latestBackup.status : 'No Backup Yet'}
                </p>
                <p className="text-xs text-[#CBD5E1] mt-1 truncate">
                  {dashboard.latestBackup
                    ? new Date(dashboard.latestBackup.createdAt).toLocaleString()
                    : 'Click Create Backup Now'}
                </p>
              </div>

              <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs">
                <p className="text-xs font-bold uppercase text-[#CBD5E1]">Current Software Version</p>
                <p className="text-3xl font-bold text-[#F8FAFC] mt-2">v{dashboard.currentSoftwareVersion}</p>
                <p className="text-xs text-[#CBD5E1] mt-1">FUELFLOW Station Suite</p>
              </div>

              <button
                type="button"
                onClick={() => setTab('requests')}
                className="text-left bg-[#1C3550] hover:border-amber-400 rounded-lg p-6 border border-[#334B63] shadow-xs transition cursor-pointer"
              >
                <p className="text-xs font-bold uppercase text-[#CBD5E1]">Pending Client Requests</p>
                <p className="text-3xl font-bold text-amber-600 mt-2">{dashboard.pendingClientRequests}</p>
                <p className="text-xs text-[#60A5FA] font-semibold mt-1">Click to review requests →</p>
              </button>
            </div>

            <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs">
              <h3 className="text-base font-extrabold text-[#F8FAFC] mb-4 flex items-center space-x-2">
                <History className="w-4 h-4 text-[#60A5FA]" />
                <span>Recent Maintenance Activity</span>
              </h3>
              {dashboard.recentMaintenance.length === 0 ? (
                <p className="text-sm text-[#CBD5E1]">No maintenance actions recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {dashboard.recentMaintenance.map((m) => (
                    <div key={m.id} className="p-3.5 rounded-xl bg-[#142B45] border border-[#334B63] flex flex-col sm:flex-row sm:justify-between gap-1">
                      <div>
                        <p className="text-sm font-bold text-[#F8FAFC]">{m.title}</p>
                        <p className="text-xs text-[#CBD5E1]">{m.notes}</p>
                      </div>
                      <span className="text-xs text-[#CBD5E1]">{new Date(m.performedAt).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2. BACKUP & RESTORE */}
        {tab === 'backups' && (
          <div className="space-y-6">
            <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-[#F8FAFC]">Backup & Restore Center</h2>
                <p className="text-sm text-[#CBD5E1] mt-0.5">
                  Safely save a copy of your database and business files, download copies, or restore an earlier backup.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      const res = await devApi.runBackup();
                      return `Database backup created and verified (${res.fileName}, ${formatBytes(res.sizeBytes)}).`;
                    }, 'Backup created.')
                  }
                  className="bg-[#2878D0] hover:bg-[#1E63B0] disabled:opacity-60 text-white px-5 py-3 rounded-xl text-sm font-bold flex items-center space-x-2 shadow-md cursor-pointer"
                >
                  <HardDrive className="w-4 h-4 text-[#CBD5E1]" />
                  <span>{busy ? 'Creating Backup...' : 'Create Backup Now'}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      await downloadDevBackup('latest', 'fuelflow_latest_backup.sql');
                      return 'Latest verified backup download started.';
                    }, 'Download started.')
                  }
                  className="bg-[#1C3550] hover:bg-green-950/50 text-[#F8FAFC] border border-[#334B63] px-5 py-3 rounded-xl text-sm font-bold flex items-center space-x-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#60A5FA]" />
                  <span>Download Latest Backup</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      const res = await devApi.runBackupRetentionCleanup();
                      return `Retention cleanup complete: ${res.removedFilesCount} expired file(s) removed.`;
                    }, 'Retention cleanup done.')
                  }
                  className="bg-[#142B45] hover:bg-[#1C3550] text-[#CBD5E1] border border-[#334B63] px-4 py-3 rounded-xl text-sm font-semibold cursor-pointer"
                >
                  Run Retention Cleanup
                </button>
              </div>
            </div>

            {backupConfig && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#1C3550] rounded-lg p-4 border border-[#334B63]">
                  <p className="text-[11px] font-bold uppercase text-[#CBD5E1]">Storage Provider</p>
                  <p className="text-base font-bold text-[#F8FAFC] mt-1">
                    {backupConfig.storageProvider}
                    {backupConfig.storageProvider === 'LOCAL' ? ' (Server Disk)' : ' (Off-Site Cloud)'}
                  </p>
                </div>
                <div className="bg-[#1C3550] rounded-lg p-4 border border-[#334B63]">
                  <p className="text-[11px] font-bold uppercase text-[#CBD5E1]">Encryption</p>
                  <p className="text-base font-bold text-[#F8FAFC] mt-1">
                    {backupConfig.encryptionEnabled ? 'AES-256-GCM Enabled' : 'Unencrypted'}
                  </p>
                </div>
                <div className="bg-[#1C3550] rounded-lg p-4 border border-[#334B63]">
                  <p className="text-[11px] font-bold uppercase text-[#CBD5E1]">Retention Policy</p>
                  <p className="text-base font-bold text-[#F8FAFC] mt-1">
                    {backupConfig.retentionDays} Days / {backupConfig.retentionCount} Backups
                  </p>
                </div>
                <div className="bg-[#1C3550] rounded-lg p-4 border border-[#334B63]">
                  <p className="text-[11px] font-bold uppercase text-[#CBD5E1]">Daily Auto-Backup</p>
                  <p className="text-base font-bold text-[#F8FAFC] mt-1">
                    {backupConfig.autoBackupEnabled
                      ? `Active (Every ${backupConfig.autoBackupIntervalHours}h)`
                      : 'Manual Only (Disabled)'}
                  </p>
                </div>
              </div>
            )}

            <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-4">
              <h3 className="text-base font-extrabold text-[#F8FAFC]">Previous Backups</h3>
              {backups.length === 0 ? (
                <p className="text-sm text-[#CBD5E1]">No backups found yet. Click "Create Backup Now" above.</p>
              ) : (
                <div className="space-y-3">
                  {backups.map((b) => (
                    <div
                      key={b.id}
                      className="p-4 rounded-xl border border-[#334B63] bg-[#142B45]/70 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-[#F8FAFC]">
                            {b.fileName || b.locationLabel}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              b.status === 'VERIFIED'
                                ? 'bg-green-950/70 text-[#93C5FD]'
                                : b.status === 'FAILED'
                                  ? 'bg-red-950/70 text-red-200'
                                  : 'bg-amber-950/70 text-amber-300'
                            }`}
                          >
                            {b.status}
                          </span>
                          {b.includesFiles && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-100 text-sky-800">
                              Includes Files
                            </span>
                          )}
                          {b.isEncrypted && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-950/70 text-blue-200 border border-blue-700/60">
                              Encrypted
                            </span>
                          )}
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              b.restoreTestStatus === 'PASSED'
                                ? 'bg-green-950/70 text-green-200 border border-green-700/60'
                                : b.restoreTestStatus === 'FAILED'
                                  ? 'bg-red-950/70 text-red-200 border border-red-700/60'
                                  : 'bg-[#1C3550] text-[#CBD5E1] border border-[#334B63]'
                            }`}
                          >
                            Restore Test: {b.restoreTestStatus}
                          </span>
                        </div>
                        <p className="text-xs text-[#CBD5E1] mt-1">
                          Created: {new Date(b.createdAt).toLocaleString()} • Size: {formatBytes(b.sizeBytes)} • Storage: {b.storageProvider}
                          {b.uploadsFileName ? ` • Uploads: ${b.uploadsFileName}` : ''}
                          {b.notes ? ` • ${b.notes}` : ''}
                        </p>
                        {b.restoreTestNotes && (
                          <p className="text-[11px] text-[#93C5FD] mt-1">
                            Last Restore Test ({b.restoreTestedAt ? new Date(b.restoreTestedAt).toLocaleString() : 'N/A'}): {b.restoreTestNotes}
                          </p>
                        )}
                      </div>

                      {b.fileName && (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(async () => {
                                await downloadDevBackup(b.id, b.fileName || 'backup.sql');
                                return `Downloading ${b.fileName}.`;
                              }, 'Download started.')
                            }
                            className="px-3.5 py-2 rounded-xl bg-[#1C3550] hover:bg-[#142B45] border border-[#334B63] text-xs font-bold text-[#F8FAFC] flex items-center space-x-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(async () => {
                                await devApi.verifyBackup(b.id);
                                return `Backup "${b.fileName}" passed integrity verification.`;
                              }, 'Verified.')
                            }
                            className="px-3.5 py-2 rounded-xl bg-green-950/50 hover:bg-green-950/70 border border-green-700/60 text-xs font-bold text-[#93C5FD] flex items-center space-x-1.5 cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Verify</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(async () => {
                                const res = await devApi.testRestoreBackup(b.id);
                                return `Isolated restore test ${res.restoreTestStatus}: ${res.restoreTestNotes || 'Verified.'}`;
                              }, 'Restore test complete.')
                            }
                            className="px-3.5 py-2 rounded-xl bg-[#2878D0]/20 hover:bg-[#2878D0]/35 border border-[#2878D0]/60 text-xs font-bold text-[#93C5FD] flex items-center space-x-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Test Restore (Isolated)</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setRestoreTarget({ id: b.id, fileName: b.fileName! });
                              setRestorePhrase('');
                            }}
                            className="px-3.5 py-2 rounded-xl bg-amber-950/50 hover:bg-amber-950/70 border border-amber-700/60 text-xs font-bold text-amber-200 flex items-center space-x-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restore</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 3. SOFTWARE UPDATE MANAGER */}
        {tab === 'updates' && updatesInfo && (
          <div className="space-y-6">
            <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-[#F8FAFC]">Software Update Manager</h2>
                <p className="text-sm text-[#CBD5E1] mt-0.5">
                  Installed Version: <strong className="text-[#F8FAFC]">v{updatesInfo.installedVersion}</strong>
                  {' • '}
                  {updatesInfo.githubDeploymentConfigured
                    ? 'GitHub Auto-Deployment Connected'
                    : 'Manual Cloud Deployment Mode (set GITHUB_DEPLOY_TOKEN on server for 1-click cloud deploy)'}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    const res = await devApi.checkUpdates();
                    return res.availableRelease
                      ? `Update available: v${res.availableRelease.version}`
                      : `You are up to date (v${res.installedVersion}).`;
                  }, 'Checked for updates.')
                }
                className="bg-gradient-to-r from-[#052E23] to-[#047857] text-white px-5 py-3 rounded-xl text-sm font-bold flex items-center space-x-2 shadow-md cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 text-[#CBD5E1]" />
                <span>Check for Available Updates</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-4">
                <h3 className="text-base font-extrabold text-[#F8FAFC]">Approved Software Versions</h3>
                <p className="text-xs text-[#CBD5E1]">
                  Installing an update automatically creates and verifies a database backup first. Updates stop safely if backup fails.
                </p>
                <div className="space-y-3">
                  {updatesInfo.releases.map((rel) => (
                    <div key={rel.id} className="p-4 rounded-xl border border-[#334B63] bg-[#142B45] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#F8FAFC]">v{rel.version}</span>
                        {rel.isCurrent ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-green-950/70 text-[#93C5FD]">
                            Current Version
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(async () => {
                                const res = await devApi.installUpdate({ targetVersion: rel.version });
                                return res.message;
                              }, 'Update applied.')
                            }
                            className="px-3.5 py-1.5 rounded-xl bg-[#2878D0] hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                          >
                            Backup & Install v{rel.version}
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-[#CBD5E1]">{rel.releaseNotes}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-4">
                <h3 className="text-base font-extrabold text-[#F8FAFC]">Register Approved Update Release</h3>
                <input
                  type="text"
                  placeholder="Version number (e.g. 1.1.0)"
                  value={newRelVersion}
                  onChange={(e) => setNewRelVersion(e.target.value)}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                />
                <textarea
                  rows={3}
                  placeholder="What changed in this update (plain English)..."
                  value={newRelNotes}
                  onChange={(e) => setNewRelNotes(e.target.value)}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                />
                <button
                  type="button"
                  disabled={busy || !newRelVersion.trim() || !newRelNotes.trim()}
                  onClick={() =>
                    void runAction(async () => {
                      await devApi.createRelease({
                        version: newRelVersion.trim(),
                        releaseNotes: newRelNotes.trim(),
                        isCurrent: false,
                      });
                      setNewRelVersion('');
                      setNewRelNotes('');
                      return 'Approved release added to Update Manager.';
                    }, 'Release added.')
                  }
                  className="w-full bg-[#2878D0] hover:bg-[#1E63B0] disabled:opacity-50 text-white py-3 rounded-xl text-sm font-bold cursor-pointer"
                >
                  Save Approved Release
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 4. FEATURE MANAGER */}
        {tab === 'features' && (
          <div className="space-y-6">
            <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-[#F8FAFC]">Feature & Station Settings Manager</h2>
                <p className="text-sm text-[#CBD5E1] mt-0.5">
                  Turn implemented modules on or off and customize station settings without writing code.
                </p>
              </div>
              {installations.length > 0 && (
                <select
                  value={selectedInst?.id || ''}
                  onChange={(e) => setSelectedInstId(e.target.value)}
                  className="bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm font-bold text-[#F8FAFC]"
                >
                  {installations.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name} ({inst.installationCode})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {selectedInst ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-4">
                  <h3 className="text-base font-extrabold text-[#F8FAFC]">Enable / Disable Modules</h3>
                  <div className="space-y-3">
                    {IMPLEMENTED_MODULES.map((mod) => {
                      const existing = selectedInst.featureFlags.find((f) => f.featureKey === mod.key);
                      const enabled = existing ? existing.isEnabled : true;
                      return (
                        <div key={mod.key} className="p-4 rounded-xl border border-[#334B63] bg-[#142B45] flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-bold text-[#F8FAFC]">{mod.label}</p>
                            <p className="text-xs text-[#CBD5E1]">{mod.desc}</p>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(async () => {
                                await devApi.setFeatureFlag(selectedInst.id, mod.key, !enabled);
                                return `${mod.label} is now ${!enabled ? 'Enabled' : 'Disabled'}.`;
                              }, 'Module updated.')
                            }
                            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                              enabled
                                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                : 'bg-slate-200 text-[#F8FAFC] hover:bg-slate-300'
                            }`}
                          >
                            {enabled ? 'Enabled' : 'Disabled'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-4">
                  <h3 className="text-base font-extrabold text-[#F8FAFC]">Business, Employee & Report Settings</h3>
                  <div>
                    <label className="block text-xs font-bold uppercase text-[#CBD5E1] mb-1">Station Name</label>
                    <input
                      type="text"
                      value={stationNameInput}
                      onChange={(e) => setStationNameInput(e.target.value)}
                      className="w-full bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase text-[#CBD5E1] mb-1">City</label>
                      <input
                        type="text"
                        value={stationCityInput}
                        onChange={(e) => setStationCityInput(e.target.value)}
                        placeholder="e.g. Islamabad"
                        className="w-full bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-[#CBD5E1] mb-1">Low-Stock Alert (L)</label>
                      <input
                        type="number"
                        value={lowStockDefault}
                        onChange={(e) => setLowStockDefault(Number(e.target.value))}
                        className="w-full bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-[#CBD5E1] mb-1">
                      Custom Expense Categories (comma separated)
                    </label>
                    <input
                      type="text"
                      value={expenseCatsText}
                      onChange={(e) => setExpenseCatsText(e.target.value)}
                      className="w-full bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs font-semibold text-[#F8FAFC]">
                    <label className="flex items-center space-x-2">
                      <input type="checkbox" checked={showCnic} onChange={(e) => setShowCnic(e.target.checked)} />
                      <span>Show Employee CNIC</span>
                    </label>
                    <label className="flex items-center space-x-2">
                      <input type="checkbox" checked={requireCnic} onChange={(e) => setRequireCnic(e.target.checked)} />
                      <span>Require Employee CNIC</span>
                    </label>
                    <label className="flex items-center space-x-2">
                      <input type="checkbox" checked={showShiftPref} onChange={(e) => setShowShiftPref(e.target.checked)} />
                      <span>Show Shift Preference</span>
                    </label>
                    <label className="flex items-center space-x-2">
                      <input type="checkbox" checked={allowCsv} onChange={(e) => setAllowCsv(e.target.checked)} />
                      <span>Allow CSV Reports</span>
                    </label>
                    <label className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        checked={includeAuditSummary}
                        onChange={(e) => setIncludeAuditSummary(e.target.checked)}
                      />
                      <span>Include Audit Summary in Reports</span>
                    </label>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-[#CBD5E1] mb-1">Report Currency Label</label>
                    <input
                      type="text"
                      value={currencyLabel}
                      onChange={(e) => setCurrencyLabel(e.target.value)}
                      className="w-full bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-[#CBD5E1] mb-1">Receipt / Report Footer Note</label>
                    <input
                      type="text"
                      value={receiptFooter}
                      onChange={(e) => setReceiptFooter(e.target.value)}
                      className="w-full bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => {
                        await devApi.updateInstallationConfig(selectedInst.id, {
                          customExpenseCategories: expenseCatsText
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                          employeeProfileFields: {
                            showCnic,
                            requireCnic,
                            showShiftPreference: showShiftPref,
                          },
                          reportOptions: {
                            allowCsvExport: allowCsv,
                            includeAuditSummary,
                            defaultCurrencyLabel: currencyLabel,
                          },
                          businessSettings: {
                            stationName: stationNameInput.trim() || undefined,
                            city: stationCityInput.trim(),
                            lowStockAlertDefault: lowStockDefault,
                            receiptFooter,
                          },
                        });
                        return 'Station feature & business settings saved.';
                      }, 'Settings saved.')
                    }
                    className="w-full bg-gradient-to-r from-[#052E23] to-[#047857] text-white py-3 rounded-xl text-sm font-bold cursor-pointer"
                  >
                    Save Feature & Business Settings
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-[#1C3550] rounded-lg p-6 text-sm text-[#CBD5E1] border border-[#334B63]">
                Create a client installation first under "Clients & Logs" to configure its features.
              </div>
            )}
          </div>
        )}

        {/* 5. CLIENT REQUESTS */}
        {tab === 'requests' && (
          <div className="space-y-6">
            <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs">
              <h2 className="text-xl font-bold text-[#F8FAFC]">Client Feature Requests & Support Issues</h2>
              <p className="text-sm text-[#CBD5E1] mt-0.5">
                Review requests sent by petrol pump clients, update their status, and record which version implemented them.
              </p>
            </div>

            {requests.length === 0 ? (
              <div className="bg-[#1C3550] rounded-lg p-8 text-center text-sm text-[#CBD5E1] border border-[#334B63]">
                No client requests submitted yet. Clients can submit requests from their Settings page.
              </div>
            ) : (
              <div className="space-y-4">
                {requests.map((req) => (
                  <div key={req.id} className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-extrabold text-[#F8FAFC]">{req.title}</span>
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#142B45] text-[#F8FAFC]">
                            {req.category}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-green-950/70 text-[#93C5FD]">
                            {req.status.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-xs text-[#CBD5E1] mt-1">
                          From: <strong>{req.station.name}</strong> ({req.submittedBy.fullName}) •{' '}
                          {new Date(req.createdAt).toLocaleString()}
                        </p>
                        <p className="text-sm text-[#F8FAFC] mt-2">{req.description}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-[#334B63]">
                      <input
                        type="text"
                        placeholder="Developer note for client or yourself..."
                        value={reqNotes[req.id] ?? req.developerNotes ?? ''}
                        onChange={(e) => setReqNotes((prev) => ({ ...prev, [req.id]: e.target.value }))}
                        className="md:col-span-2 bg-[#142B45] border border-[#334B63] rounded-xl px-3.5 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Implemented version (e.g. 1.1.0)"
                        value={reqVersion[req.id] ?? req.implementedVersion ?? ''}
                        onChange={(e) => setReqVersion((prev) => ({ ...prev, [req.id]: e.target.value }))}
                        className="bg-[#142B45] border border-[#334B63] rounded-xl px-3.5 py-2 text-xs"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {(['APPROVED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED'] as const).map((nextStatus) => (
                        <button
                          key={nextStatus}
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await devApi.updateRequest(req.id, {
                                status: nextStatus,
                                developerNotes: reqNotes[req.id] ?? req.developerNotes ?? null,
                                implementedVersion: reqVersion[req.id] ?? req.implementedVersion ?? null,
                              });
                              return `Request marked as ${nextStatus.replace('_', ' ')}.`;
                            }, 'Request updated.')
                          }
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                            nextStatus === 'COMPLETED'
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : nextStatus === 'REJECTED'
                                ? 'bg-red-950/50 text-red-300 border border-red-700/60 hover:bg-red-950/70'
                                : 'bg-[#142B45] text-[#F8FAFC] hover:bg-slate-200'
                          }`}
                        >
                          Mark {nextStatus.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 6. CLIENTS & LOGS */}
        {tab === 'clients' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-3">
                <h3 className="text-base font-extrabold text-[#F8FAFC]">Register New Client Business</h3>
                <input
                  type="text"
                  placeholder="Business Name (e.g. Ibn e Nasib Petroleum)"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Owner / Contact Name"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Phone Number"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                  />
                </div>
                <input
                  type="text"
                  placeholder="City"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                />
                <button
                  type="button"
                  disabled={busy || !clientName.trim() || !contactName.trim() || !contactPhone.trim()}
                  onClick={() =>
                    void runAction(async () => {
                      await devApi.createClient({
                        name: clientName.trim(),
                        contactName: contactName.trim(),
                        contactPhone: contactPhone.trim(),
                        city: city.trim() || undefined,
                      });
                      setClientName('');
                      setContactName('');
                      setContactPhone('');
                      setCity('');
                      return 'New client business registered.';
                    }, 'Client created.')
                  }
                  className="w-full bg-[#2878D0] hover:bg-emerald-900 disabled:opacity-50 text-white py-2.5 rounded-xl text-sm font-bold cursor-pointer"
                >
                  Register Client
                </button>
              </div>

              <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-3">
                <h3 className="text-base font-extrabold text-[#F8FAFC]">Link Station Installation</h3>
                <select
                  value={instClientId}
                  onChange={(e) => setInstClientId(e.target.value)}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={instStationId}
                  onChange={(e) => setInstStationId(e.target.value)}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                >
                  <option value="">-- Optional: Link Existing Station --</option>
                  {stations.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Code (e.g. INST-01)"
                    value={instCode}
                    onChange={(e) => setInstCode(e.target.value)}
                    className="bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Station Label"
                    value={instName}
                    onChange={(e) => setInstName(e.target.value)}
                    className="bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy || !instClientId || !instCode.trim() || !instName.trim()}
                  onClick={() =>
                    void runAction(async () => {
                      await devApi.createInstallation({
                        clientId: instClientId,
                        stationId: instStationId || undefined,
                        installationCode: instCode.trim(),
                        name: instName.trim(),
                        currentVersion: dashboard?.currentSoftwareVersion || '1.0.0',
                        subscriptionStatus: 'ACTIVE',
                      });
                      setInstCode('');
                      setInstName('');
                      return 'Station installation linked.';
                    }, 'Installation created.')
                  }
                  className="w-full bg-[#2878D0] hover:bg-[#1E63B0] disabled:opacity-50 text-white py-2.5 rounded-xl text-sm font-bold cursor-pointer"
                >
                  Add Installation
                </button>
              </div>
            </div>

            <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-4">
              <div>
                <h3 className="text-base font-extrabold text-[#F8FAFC]">
                  Create Station & First Admin Login
                </h3>
                <p className="text-xs text-[#CBD5E1] mt-0.5">
                  Creates a brand-new petrol station, links it to the selected client, and sets up their login username & password for the main FUELFLOW app.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select
                  value={onboardClientId}
                  onChange={(e) => setOnboardClientId(e.target.value)}
                  className="bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Station Code (e.g. STATION-02)"
                  value={onboardStationCode}
                  onChange={(e) => setOnboardStationCode(e.target.value)}
                  className="bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Station Name (e.g. Ibn e Nasib Petroleum)"
                  value={onboardStationName}
                  onChange={(e) => setOnboardStationName(e.target.value)}
                  className="bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="City (optional)"
                  value={onboardCity}
                  onChange={(e) => setOnboardCity(e.target.value)}
                  className="bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Admin Username (e.g. nasib.admin)"
                  value={onboardUsername}
                  onChange={(e) => setOnboardUsername(e.target.value)}
                  className="bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Admin Full Name"
                  value={onboardFullName}
                  onChange={(e) => setOnboardFullName(e.target.value)}
                  className="bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                />
                <input
                  type="password"
                  placeholder="Admin Password (min 8 chars)"
                  value={onboardPassword}
                  onChange={(e) => setOnboardPassword(e.target.value)}
                  className="md:col-span-2 bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                />
                <button
                  type="button"
                  disabled={
                    busy ||
                    !onboardClientId ||
                    !onboardStationCode.trim() ||
                    !onboardStationName.trim() ||
                    !onboardUsername.trim() ||
                    !onboardFullName.trim() ||
                    onboardPassword.length < 8
                  }
                  onClick={() =>
                    void runAction(async () => {
                      const res = await devApi.onboardStation({
                        clientId: onboardClientId,
                        stationCode: onboardStationCode.trim(),
                        stationName: onboardStationName.trim(),
                        city: onboardCity.trim() || undefined,
                        adminUsername: onboardUsername.trim(),
                        adminFullName: onboardFullName.trim(),
                        adminPassword: onboardPassword,
                      });
                      setOnboardStationCode('');
                      setOnboardStationName('');
                      setOnboardCity('');
                      setOnboardUsername('');
                      setOnboardFullName('');
                      setOnboardPassword('');
                      return `Station "${res.station.name}" created! Client can now sign in at http://localhost:5173/ with username "${res.adminUser.username}".`;
                    }, 'Station & Admin created.')
                  }
                  className="bg-[#2878D0] hover:bg-[#1E63B0] disabled:opacity-50 text-white py-2.5 px-4 rounded-xl text-sm font-bold cursor-pointer"
                >
                  Create Station & Login
                </button>
              </div>
            </div>

            <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-3">
              <h3 className="text-base font-extrabold text-[#F8FAFC]">Recent System Errors & Developer Audit Trail</h3>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase text-[#CBD5E1]">System Errors ({errors.length})</p>
                  {errors.length === 0 ? (
                    <p className="text-xs text-[#60A5FA] font-semibold">No system errors recorded.</p>
                  ) : (
                    errors.slice(0, 6).map((err) => (
                      <div key={err.id} className="p-3 rounded-xl bg-red-950/50 border border-red-700/60 text-xs">
                        <p className="font-bold text-red-200">{err.source} • {err.severity}</p>
                        <p className="text-red-300 mt-0.5">{err.message}</p>
                      </div>
                    ))
                  )}
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase text-[#CBD5E1]">Developer Audit Log</p>
                  {auditLogs.slice(0, 6).map((log) => (
                    <div key={log.id} className="p-3 rounded-xl bg-[#142B45] border border-[#334B63] text-xs flex justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#F8FAFC]">{log.action.replace(/_/g, ' ')}</p>
                        <p className="text-[#CBD5E1]">By {log.developer.fullName}</p>
                      </div>
                      <span className="text-[#CBD5E1]">{new Date(log.createdAt).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SAAS SUBSCRIPTIONS, BILLING & REVENUE */}
        {tab === 'subscriptions' && (
          <div className="space-y-6">
            <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-[#F8FAFC]">
                  SaaS Subscriptions, Billing & Revenue Control
                </h2>
                <p className="text-sm text-[#CBD5E1] mt-0.5">
                  Manage Basic, Standard & Premium packages, verify client payments, and automate expiry suspension.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    const res = await devApi.runExpirySweep();
                    return `Expiry check complete: ${res.checked} checked, ${res.markedPastDue} past due, ${res.suspendedCount} suspended.`;
                  }, 'Expiry check complete.')
                }
                className="bg-gradient-to-r from-[#052E23] to-[#047857] text-white px-5 py-3 rounded-xl text-sm font-bold flex items-center space-x-2 shadow-md cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 text-[#CBD5E1]" />
                <span>Run Expiry & Auto-Suspend Check</span>
              </button>
            </div>

            {revenue && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="bg-[#1C3550] border border-[#334B63] text-white rounded-lg p-5 shadow-md">
                  <p className="text-xs font-bold uppercase text-emerald-200">Monthly Recurring Revenue (MRR)</p>
                  <p className="text-2xl font-bold mt-1">PKR {revenue.mrrPkr.toLocaleString()}</p>
                  <p className="text-xs text-emerald-100 mt-1">
                    {revenue.counts.active} Active • {revenue.counts.trial} Trial
                  </p>
                </div>
                <div className="bg-[#1C3550] rounded-lg p-5 border border-[#334B63] shadow-xs">
                  <p className="text-xs font-bold uppercase text-[#CBD5E1]">Total Collected Revenue</p>
                  <p className="text-2xl font-bold text-[#60A5FA] mt-1">PKR {revenue.totalCollectedPkr.toLocaleString()}</p>
                  <p className="text-xs text-[#CBD5E1] mt-1">Paid subscription invoices</p>
                </div>
                <div className="bg-[#1C3550] rounded-lg p-5 border border-[#334B63] shadow-xs">
                  <p className="text-xs font-bold uppercase text-[#CBD5E1]">Unpaid / Pending Invoices</p>
                  <p className="text-2xl font-bold text-amber-600 mt-1">PKR {revenue.unpaidPkr.toLocaleString()}</p>
                  <p className="text-xs text-[#CBD5E1] mt-1">
                    {revenue.counts.pastDue} Past Due • {revenue.counts.suspended} Suspended
                  </p>
                </div>
                <div className="bg-[#1C3550] rounded-lg p-5 border border-[#334B63] shadow-xs">
                  <p className="text-xs font-bold uppercase text-[#CBD5E1]">Pending Payment Approvals</p>
                  <p className="text-2xl font-bold text-[#F8FAFC] mt-1">{revenue.pendingVerifications}</p>
                  <p className="text-xs text-[#CBD5E1] mt-1">Awaiting Super Admin review</p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-4">
                <h3 className="text-base font-extrabold text-[#F8FAFC]">Assign Subscription Package</h3>
                <select
                  value={subInstId}
                  onChange={(e) => setSubInstId(e.target.value)}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                >
                  {installations.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.installationCode})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={subPlanCode}
                    onChange={(e) => setSubPlanCode(e.target.value as 'BASIC' | 'STANDARD' | 'PREMIUM')}
                    className="bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm font-bold"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.code}>
                        {p.name} (PKR {Number(p.monthlyPricePkr).toLocaleString()})
                      </option>
                    ))}
                  </select>
                  <select
                    value={subStatus}
                    onChange={(e) =>
                      setSubStatus(e.target.value as 'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'SUSPENDED')
                    }
                    className="bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm font-bold"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="TRIAL">TRIAL</option>
                    <option value="PAST_DUE">PAST DUE</option>
                    <option value="SUSPENDED">SUSPENDED (Lockout)</option>
                  </select>
                </div>
                <button
                  type="button"
                  disabled={busy || !subInstId}
                  onClick={() =>
                    void runAction(async () => {
                      await devApi.assignPlan(subInstId, {
                        planCode: subPlanCode,
                        status: subStatus,
                        periodDays: 30,
                      });
                      return `Assigned ${subPlanCode} (${subStatus}) for 30 days.`;
                    }, 'Plan updated.')
                  }
                  className="w-full bg-[#2878D0] hover:bg-emerald-900 text-white py-2.5 rounded-xl text-sm font-bold cursor-pointer"
                >
                  Save Package & Status
                </button>
              </div>

              <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-4">
                <h3 className="text-base font-extrabold text-[#F8FAFC]">Generate Monthly Invoice</h3>
                <select
                  value={invInstId}
                  onChange={(e) => setInvInstId(e.target.value)}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm"
                >
                  {installations.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.installationCode})
                    </option>
                  ))}
                </select>
                <input
                  type="month"
                  value={invMonth}
                  onChange={(e) => setInvMonth(e.target.value)}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm font-bold"
                />
                <button
                  type="button"
                  disabled={busy || !invInstId || !invMonth}
                  onClick={() =>
                    void runAction(async () => {
                      await devApi.createInvoice({
                        installationId: invInstId,
                        billingMonth: invMonth,
                        dueDays: 7,
                      });
                      return `Monthly invoice generated for ${invMonth}.`;
                    }, 'Invoice generated.')
                  }
                  className="w-full bg-[#2878D0] hover:bg-[#1E63B0] text-white py-2.5 rounded-xl text-sm font-bold cursor-pointer"
                >
                  Create Monthly Invoice
                </button>
              </div>
            </div>

            {/* Active Tenant Subscriptions Table */}
            <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-3">
              <h3 className="text-base font-extrabold text-[#F8FAFC]">Tenant Subscriptions</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#142B45] text-[#CBD5E1] uppercase border-b border-[#334B63]">
                    <tr>
                      <th className="py-2.5 px-3">Station & Client</th>
                      <th className="py-2.5 px-3">Plan</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Expires</th>
                      <th className="py-2.5 px-3 text-right">Quick Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {subscriptions.map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 px-3">
                          <p className="font-bold text-[#F8FAFC]">{s.installation.name}</p>
                          <p className="text-[#CBD5E1]">{s.installation.client.name} • {s.installation.client.contactPhone}</p>
                        </td>
                        <td className="py-3 px-3 font-bold">
                          {s.plan.name} (PKR {Number(s.plan.monthlyPricePkr).toLocaleString()})
                        </td>
                        <td className="py-3 px-3">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            s.status === 'ACTIVE'
                              ? 'bg-green-950/70 text-[#93C5FD]'
                              : s.status === 'SUSPENDED'
                                ? 'bg-red-950/70 text-red-200'
                                : 'bg-amber-950/70 text-amber-300'
                          }`}>
                            {s.status}
                          </span>
                        </td>
                        <td className="py-3 px-3">{s.currentPeriodEnd.slice(0, 10)}</td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(async () => {
                                const next = s.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
                                await devApi.assignPlan(s.installationId, {
                                  planCode: s.plan.code,
                                  status: next,
                                  periodDays: 30,
                                });
                                return `Station ${next === 'ACTIVE' ? 'activated' : 'suspended'}.`;
                              }, 'Status updated.')
                            }
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                              s.status === 'SUSPENDED'
                                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                : 'bg-red-950/50 text-red-300 border border-red-700/60 hover:bg-red-950/70'
                            }`}
                          >
                            {s.status === 'SUSPENDED' ? 'Reactivate' : 'Suspend'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Invoices & Payment Verification */}
            <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-3">
              <h3 className="text-base font-extrabold text-[#F8FAFC]">Invoices & Payment Verification</h3>
              {invoices.length === 0 ? (
                <p className="text-xs text-[#CBD5E1]">No subscription invoices generated yet.</p>
              ) : (
                <div className="space-y-3">
                  {invoices.map((inv) => {
                    const pendingPay = inv.payments.find((p) => p.status === 'PENDING');
                    return (
                      <div key={inv.id} className="p-4 rounded-xl border border-[#334B63] bg-[#142B45] flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                        <div>
                          <p className="font-bold text-sm text-[#F8FAFC]">
                            {inv.invoiceNo} • {inv.installation.name} ({inv.billingMonth})
                          </p>
                          <p className="text-xs text-[#CBD5E1]">
                            PKR {Number(inv.amountPkr).toLocaleString()} • Status: <strong>{inv.status.replace('_', ' ')}</strong>
                            {pendingPay ? ` • Ref: ${pendingPay.referenceNo} (${pendingPay.paymentMethod})` : ''}
                          </p>
                        </div>
                        {pendingPay && (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runAction(async () => {
                                  await devApi.verifyPayment(pendingPay.id, 'VERIFIED');
                                  return `Payment verified! ${inv.installation.name} renewed for 30 days.`;
                                }, 'Payment verified.')
                              }
                              className="px-4 py-2 rounded-xl bg-[#2878D0] hover:bg-[#1E63B0] text-white text-xs font-bold cursor-pointer"
                            >
                              Verify & Renew 30 Days
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runAction(async () => {
                                  await devApi.verifyPayment(pendingPay.id, 'REJECTED', 'Reference not found');
                                  return 'Payment rejected.';
                                }, 'Payment rejected.')
                              }
                              className="px-4 py-2 rounded-xl bg-red-950/50 hover:bg-red-950/70 text-red-300 border border-red-700/60 text-xs font-bold cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Strong Confirmation Modal for Database Restore */}
      {restoreTarget && (
        <div className="fixed inset-0 bg-[#2878D0]/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#1C3550] rounded-lg max-w-md w-full p-6 shadow-md border border-amber-700/60 space-y-4">
            <div className="flex items-center space-x-3 text-amber-300">
              <Sparkles className="w-6 h-6 text-amber-500" />
              <h3 className="text-lg font-bold text-[#F8FAFC]">Confirm Database Restore</h3>
            </div>
            <p className="text-xs text-[#CBD5E1] leading-relaxed">
              You are about to restore the database from <strong>{restoreTarget.fileName}</strong>. A fresh safety backup will be created automatically before restoring, just in case.
            </p>
            <div>
              <label className="block text-xs font-bold text-[#F8FAFC] mb-1">
                Type <strong>RESTORE BACKUP</strong> to confirm:
              </label>
              <input
                type="text"
                value={restorePhrase}
                onChange={(e) => setRestorePhrase(e.target.value)}
                placeholder="RESTORE BACKUP"
                className="w-full bg-[#142B45] border border-[#334B63] rounded-xl px-4 py-2.5 text-sm font-bold text-[#F8FAFC]"
              />
            </div>
            <div className="flex justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-[#CBD5E1] hover:bg-[#142B45] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || restorePhrase !== 'RESTORE BACKUP'}
                onClick={() => {
                  const target = restoreTarget;
                  setRestoreTarget(null);
                  void runAction(async () => {
                    const res = await devApi.restoreBackup(target.id, restorePhrase);
                    return res.message;
                  }, 'Database restored.');
                }}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white cursor-pointer"
              >
                Confirm & Restore
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
