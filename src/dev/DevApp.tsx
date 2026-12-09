import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  Database,
  GitBranch,
  HardDrive,
  LogOut,
  ShieldAlert,
  Sliders,
  Terminal,
} from 'lucide-react';
import {
  devApi,
  restoreDevSession,
  setDevAccessToken,
  setDevSessionExpiredHandler,
  type DevDashboardData,
  type DevProfile,
} from './devApi';
import { DevLoginView } from './DevLoginView';

const FEATURE_KEYS = ['employees', 'reports', 'credit', 'suppliers'] as const;

export const DevApp: React.FC = () => {
  const [checking, setChecking] = useState(true);
  const [devUser, setDevUser] = useState<DevProfile | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<'overview' | 'clients' | 'versions' | 'features' | 'health' | 'audit'>('overview');

  const [dashboard, setDashboard] = useState<DevDashboardData | null>(null);
  const [clients, setClients] = useState<Awaited<ReturnType<typeof devApi.clients>>>([]);
  const [installations, setInstallations] = useState<Awaited<ReturnType<typeof devApi.installations>>>([]);
  const [stations, setStations] = useState<Awaited<ReturnType<typeof devApi.stations>>>([]);
  const [releases, setReleases] = useState<Awaited<ReturnType<typeof devApi.releases>>>([]);
  const [errors, setErrors] = useState<Awaited<ReturnType<typeof devApi.errors>>>([]);
  const [backups, setBackups] = useState<Awaited<ReturnType<typeof devApi.backups>>>([]);
  const [maintenance, setMaintenance] = useState<Awaited<ReturnType<typeof devApi.maintenance>>>([]);
  const [auditLogs, setAuditLogs] = useState<Awaited<ReturnType<typeof devApi.auditLogs>>>([]);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Forms
  const [clientName, setClientName] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [city, setCity] = useState('');

  const [instClientId, setInstClientId] = useState('');
  const [instStationId, setInstStationId] = useState('');
  const [instCode, setInstCode] = useState('');
  const [instName, setInstName] = useState('');
  const [instVersion, setInstVersion] = useState('1.0.0');

  const [relVersion, setRelVersion] = useState('');
  const [relNotes, setRelNotes] = useState('');
  const [relCurrent, setRelCurrent] = useState(true);

  const [backupLocation, setBackupLocation] = useState('');
  const [backupStatus, setBackupStatus] = useState<'VERIFIED' | 'FAILED' | 'PENDING'>('PENDING');
  const [backupNotes, setBackupNotes] = useState('');

  const [maintTitle, setMaintTitle] = useState('');
  const [maintNotes, setMaintNotes] = useState('');

  const loadAll = useCallback(async () => {
    const [d, c, i, s, r, e, b, m, a] = await Promise.all([
      devApi.dashboard(),
      devApi.clients(),
      devApi.installations(),
      devApi.stations(),
      devApi.releases(),
      devApi.errors(),
      devApi.backups(),
      devApi.maintenance(),
      devApi.auditLogs(),
    ]);
    setDashboard(d);
    setClients(c);
    setInstallations(i);
    setStations(s);
    setReleases(r);
    setErrors(e);
    setBackups(b);
    setMaintenance(m);
    setAuditLogs(a);
    if (!instClientId && c[0]) setInstClientId(c[0].id);
  }, [instClientId]);

  useEffect(() => {
    setDevSessionExpiredHandler(() => {
      setDevAccessToken(null);
      setDevUser(null);
      setSessionNotice('Developer session expired. Please sign in again.');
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

  const runAction = async (fn: () => Promise<void>, successMsg: string) => {
    setActionError(null);
    setActionNotice(null);
    try {
      await fn();
      await loadAll();
      setActionNotice(successMsg);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Operation failed.');
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-[#0B132B] flex items-center justify-center text-white text-sm font-semibold">
        Restoring Developer Control Panel session...
      </div>
    );
  }

  if (!devUser) {
    return <DevLoginView onLogin={handleLogin} sessionNotice={sessionNotice} />;
  }

  const nav = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'clients', label: 'Clients & Stations', icon: Building2 },
    { id: 'versions', label: 'Software Versions', icon: GitBranch },
    { id: 'features', label: 'Feature Flags', icon: Sliders },
    { id: 'health', label: 'Health & Backups', icon: HardDrive },
    { id: 'audit', label: 'Dev Audit Logs', icon: ShieldAlert },
  ] as const;

  return (
    <div className="flex min-h-screen bg-gray-50 text-gray-900 font-sans">
      <aside className="w-64 bg-[#0B132B] text-slate-300 flex flex-col h-screen sticky top-0">
        <div className="p-6 border-b border-slate-800 flex items-center space-x-3">
          <div className="bg-blue-600 text-white p-2.5 rounded-xl">
            <Terminal className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black tracking-wider text-white">FUELFLOW</h1>
            <p className="text-[11px] text-blue-400 font-semibold">Developer Control Panel</p>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {nav.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl text-sm font-medium transition ${
                  active ? 'bg-blue-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 bg-[#070d1f] space-y-3">
          <div className="text-xs">
            <p className="font-bold text-white">{devUser.fullName}</p>
            <p className="text-slate-400 font-mono">{devUser.email}</p>
          </div>
          <button
            onClick={() => void handleLogout()}
            className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg px-3 py-2 flex items-center justify-center space-x-2 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-gray-200 px-8 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Private Developer Operations</h2>
            <p className="text-xs text-gray-500">Isolated from petrol pump client accounts and sessions</p>
          </div>
          <div className="flex items-center space-x-2 bg-blue-50 px-3 py-1.5 rounded-full border border-blue-200 text-xs font-semibold text-blue-900">
            <Database className="w-3.5 h-3.5 text-blue-600" />
            <span>DB: {dashboard?.systemHealth.databaseConnected ? 'Connected' : 'Check'}</span>
          </div>
        </header>

        <main className="flex-1 p-8 space-y-6 overflow-y-auto">
          {actionError && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-xs font-semibold">
              {actionError}
            </div>
          )}
          {actionNotice && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl p-4 text-xs font-semibold">
              {actionNotice}
            </div>
          )}

          {tab === 'overview' && dashboard && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <div className="bg-white p-6 rounded-2xl border border-gray-100">
                  <p className="text-xs font-semibold text-gray-400 uppercase">Registered Clients</p>
                  <p className="text-2xl font-black text-gray-900 mt-1">{dashboard.totalClients}</p>
                </div>
                <div className="bg-white p-6 rounded-2xl border border-gray-100">
                  <p className="text-xs font-semibold text-gray-400 uppercase">Petrol Stations</p>
                  <p className="text-2xl font-black text-gray-900 mt-1">{dashboard.totalStations}</p>
                </div>
                <div className="bg-white p-6 rounded-2xl border border-gray-100">
                  <p className="text-xs font-semibold text-gray-400 uppercase">Installations (Active / Inactive)</p>
                  <p className="text-2xl font-black text-blue-600 mt-1">
                    {dashboard.activeInstallations} / {dashboard.inactiveInstallations}
                  </p>
                </div>
                <div className="bg-white p-6 rounded-2xl border border-gray-100">
                  <p className="text-xs font-semibold text-gray-400 uppercase">Current Version</p>
                  <p className="text-2xl font-black text-gray-900 mt-1">v{dashboard.currentSoftwareVersion}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white p-6 rounded-2xl border border-gray-100 space-y-3">
                  <h3 className="text-base font-bold text-gray-900">System Health Overview</h3>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="p-3 bg-gray-50 rounded-xl">
                      <p className="text-xs text-gray-400 uppercase">PostgreSQL</p>
                      <p className="font-bold text-emerald-600 mt-0.5">
                        {dashboard.systemHealth.databaseConnected ? 'Connected' : 'Unreachable'} ({dashboard.systemHealth.databaseLatencyMs} ms)
                      </p>
                    </div>
                    <div className="p-3 bg-gray-50 rounded-xl">
                      <p className="text-xs text-gray-400 uppercase">API Uptime / RSS</p>
                      <p className="font-bold text-gray-900 mt-0.5">
                        {dashboard.systemHealth.uptimeSeconds}s • {dashboard.systemHealth.memoryRssMb} MB
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-2xl border border-gray-100 space-y-3">
                  <h3 className="text-base font-bold text-gray-900">Recent Maintenance Activity</h3>
                  {dashboard.recentMaintenance.length === 0 ? (
                    <p className="text-sm text-gray-500">No maintenance records logged yet.</p>
                  ) : (
                    <ul className="space-y-2 text-xs">
                      {dashboard.recentMaintenance.map((m) => (
                        <li key={m.id} className="p-2.5 bg-gray-50 rounded-xl flex justify-between">
                          <span className="font-semibold text-gray-900">{m.title}</span>
                          <span className="text-gray-500">{new Date(m.performedAt).toLocaleDateString()}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'clients' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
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
                    }, 'Client organization registered.');
                  }}
                  className="bg-white p-6 rounded-2xl border border-gray-100 space-y-3"
                >
                  <h3 className="text-base font-bold text-gray-900">Register Client Organization</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Client Name"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      placeholder="City"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Contact Person"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      className="bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Phone"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      className="bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm"
                    />
                  </div>
                  <button className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-semibold">
                    Register Client
                  </button>
                </form>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction(async () => {
                      await devApi.createInstallation({
                        clientId: instClientId || clients[0]?.id || '',
                        stationId: instStationId || undefined,
                        installationCode: instCode.trim(),
                        name: instName.trim(),
                        currentVersion: instVersion.trim(),
                        subscriptionStatus: 'ACTIVE',
                      });
                      setInstCode('');
                      setInstName('');
                    }, 'Station installation created.');
                  }}
                  className="bg-white p-6 rounded-2xl border border-gray-100 space-y-3"
                >
                  <h3 className="text-base font-bold text-gray-900">Create Station Installation</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={instClientId || clients[0]?.id || ''}
                      onChange={(e) => setInstClientId(e.target.value)}
                      className="bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm"
                    >
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <select
                      value={instStationId}
                      onChange={(e) => setInstStationId(e.target.value)}
                      className="bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm"
                    >
                      <option value="">Link to Station (Optional)</option>
                      {stations.map((s) => (
                        <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Installation Code (e.g. INST-01)"
                      value={instCode}
                      onChange={(e) => setInstCode(e.target.value)}
                      className="bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Installation Name"
                      value={instName}
                      onChange={(e) => setInstName(e.target.value)}
                      className="bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm"
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Installed Version (e.g. 1.0.0)"
                    value={instVersion}
                    onChange={(e) => setInstVersion(e.target.value)}
                    className="bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm w-48"
                  />
                  <button className="ml-3 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-semibold">
                    Create Installation
                  </button>
                </form>
              </div>

              <div className="bg-white p-6 rounded-2xl border border-gray-100">
                <h3 className="text-base font-bold text-gray-900 mb-4">Station Installations</h3>
                {installations.length === 0 ? (
                  <p className="text-sm text-gray-500">No installations registered yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-gray-50 text-xs uppercase text-gray-500 border-b">
                        <tr>
                          <th className="py-2.5 px-3">Code & Name</th>
                          <th className="py-2.5 px-3">Client</th>
                          <th className="py-2.5 px-3">Version</th>
                          <th className="py-2.5 px-3">Subscription</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {installations.map((inst) => (
                          <tr key={inst.id}>
                            <td className="py-3 px-3">
                              <p className="font-bold">{inst.name}</p>
                              <p className="text-xs text-gray-400 font-mono">{inst.installationCode}</p>
                            </td>
                            <td className="py-3 px-3">{inst.client.name}</td>
                            <td className="py-3 px-3 font-mono text-xs">
                              v{inst.currentVersion}
                              {inst.targetVersion ? ` → v${inst.targetVersion}` : ''}
                            </td>
                            <td className="py-3 px-3">
                              <select
                                value={inst.subscriptionStatus}
                                onChange={(e) =>
                                  void runAction(
                                    () =>
                                      devApi.updateInstallation(inst.id, {
                                        subscriptionStatus: e.target.value as typeof inst.subscriptionStatus,
                                      }).then(() => undefined),
                                    'Subscription status updated.'
                                  )
                                }
                                className="bg-gray-50 border rounded-lg px-2 py-1 text-xs font-semibold"
                              >
                                <option value="ACTIVE">ACTIVE</option>
                                <option value="TRIAL">TRIAL</option>
                                <option value="PAST_DUE">PAST_DUE</option>
                                <option value="SUSPENDED">SUSPENDED</option>
                              </select>
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                                  inst.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                                }`}
                              >
                                {inst.isActive ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right">
                              <button
                                onClick={() =>
                                  void runAction(
                                    () =>
                                      devApi.updateInstallation(inst.id, { isActive: !inst.isActive }).then(() => undefined),
                                    `Installation ${inst.isActive ? 'deactivated' : 'activated'}.`
                                  )
                                }
                                className="text-xs font-semibold px-3 py-1 rounded-lg bg-gray-100 hover:bg-gray-200"
                              >
                                {inst.isActive ? 'Deactivate' : 'Activate'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'versions' && (
            <div className="space-y-6">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await devApi.createRelease({
                      version: relVersion.trim(),
                      releaseNotes: relNotes.trim(),
                      isCurrent: relCurrent,
                    });
                    setRelVersion('');
                    setRelNotes('');
                  }, 'Software release recorded.');
                }}
                className="bg-white p-6 rounded-2xl border border-gray-100 space-y-3"
              >
                <h3 className="text-base font-bold text-gray-900">Publish Software Version Metadata (Tracking Only)</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    type="text"
                    placeholder="Version (e.g. 1.1.0)"
                    value={relVersion}
                    onChange={(e) => setRelVersion(e.target.value)}
                    className="bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Release Notes"
                    value={relNotes}
                    onChange={(e) => setRelNotes(e.target.value)}
                    className="bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm md:col-span-2"
                  />
                </div>
                <label className="flex items-center space-x-2 text-xs font-semibold text-gray-700">
                  <input
                    type="checkbox"
                    checked={relCurrent}
                    onChange={(e) => setRelCurrent(e.target.checked)}
                  />
                  <span>Mark as latest available release</span>
                </label>
                <button className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-semibold">
                  Record Release
                </button>
              </form>

              <div className="bg-white p-6 rounded-2xl border border-gray-100 space-y-3">
                <h3 className="text-base font-bold text-gray-900">Release History</h3>
                {releases.length === 0 ? (
                  <p className="text-sm text-gray-500">No software releases recorded yet.</p>
                ) : (
                  releases.map((r) => (
                    <div key={r.id} className="p-4 bg-gray-50 rounded-xl flex justify-between items-start">
                      <div>
                        <p className="font-bold text-gray-900">
                          v{r.version}{' '}
                          {r.isCurrent && (
                            <span className="ml-2 text-[10px] bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                              CURRENT
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-gray-600 mt-1">{r.releaseNotes}</p>
                      </div>
                      <span className="text-xs text-gray-400">{new Date(r.publishedAt).toLocaleDateString()}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'features' && (
            <div className="bg-white p-6 rounded-2xl border border-gray-100 space-y-4">
              <h3 className="text-base font-bold text-gray-900">Per-Installation Feature Flags (Server-Enforced)</h3>
              {installations.length === 0 ? (
                <p className="text-sm text-gray-500">Create an installation first to manage feature flags.</p>
              ) : (
                <div className="space-y-4">
                  {installations.map((inst) => (
                    <div key={inst.id} className="p-4 border rounded-xl space-y-3">
                      <p className="font-bold text-gray-900">
                        {inst.name} <span className="text-xs font-mono text-gray-400">({inst.installationCode})</span>
                      </p>
                      <div className="flex flex-wrap gap-3">
                        {FEATURE_KEYS.map((key) => {
                          const existing = inst.featureFlags.find((f) => f.featureKey === key);
                          const enabled = existing ? existing.isEnabled : true;
                          return (
                            <button
                              key={key}
                              onClick={() =>
                                void runAction(
                                  () => devApi.setFeatureFlag(inst.id, key, !enabled).then(() => undefined),
                                  `Feature '${key}' ${!enabled ? 'enabled' : 'disabled'}.`
                                )
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                                enabled
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                  : 'bg-gray-100 border-gray-300 text-gray-600'
                              }`}
                            >
                              {key}: {enabled ? 'ENABLED' : 'DISABLED'}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'health' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction(async () => {
                      await devApi.createBackup({
                        status: backupStatus,
                        locationLabel: backupLocation.trim(),
                        notes: backupNotes.trim() || undefined,
                      });
                      setBackupLocation('');
                      setBackupNotes('');
                    }, 'Backup record logged.');
                  }}
                  className="bg-white p-6 rounded-2xl border border-gray-100 space-y-3"
                >
                  <h3 className="text-base font-bold text-gray-900">Log Manual Backup Verification</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Backup Location Label"
                      value={backupLocation}
                      onChange={(e) => setBackupLocation(e.target.value)}
                      className="bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm"
                    />
                    <select
                      value={backupStatus}
                      onChange={(e) => setBackupStatus(e.target.value as typeof backupStatus)}
                      className="bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm"
                    >
                      <option value="PENDING">PENDING</option>
                      <option value="VERIFIED">VERIFIED</option>
                      <option value="FAILED">FAILED</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    placeholder="Notes (e.g. pg_dump restore test)"
                    value={backupNotes}
                    onChange={(e) => setBackupNotes(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm"
                  />
                  <button className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-semibold">
                    Log Backup Record
                  </button>
                </form>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction(async () => {
                      await devApi.createMaintenance({
                        title: maintTitle.trim(),
                        notes: maintNotes.trim(),
                      });
                      setMaintTitle('');
                      setMaintNotes('');
                    }, 'Maintenance activity logged.');
                  }}
                  className="bg-white p-6 rounded-2xl border border-gray-100 space-y-3"
                >
                  <h3 className="text-base font-bold text-gray-900">Log Maintenance Activity</h3>
                  <input
                    type="text"
                    placeholder="Title"
                    value={maintTitle}
                    onChange={(e) => setMaintTitle(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Notes"
                    value={maintNotes}
                    onChange={(e) => setMaintNotes(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-3 py-2 text-sm"
                  />
                  <button className="bg-slate-800 hover:bg-slate-700 text-white px-4 py-2 rounded-xl text-xs font-semibold">
                    Save Maintenance Log
                  </button>
                </form>
              </div>

              <div className="bg-white p-6 rounded-2xl border border-gray-100">
                <h3 className="text-base font-bold text-gray-900 mb-3">Backup History</h3>
                {backups.length === 0 ? (
                  <p className="text-sm text-gray-500">No backup records logged yet.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {backups.map((b) => (
                      <li key={b.id} className="p-3 bg-gray-50 rounded-xl flex justify-between">
                        <span>
                          <strong>{b.status}</strong> — {b.locationLabel} {b.notes ? `(${b.notes})` : ''}
                        </span>
                        <span className="text-gray-400">{new Date(b.createdAt).toLocaleString()}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="bg-white p-6 rounded-2xl border border-gray-100">
                <h3 className="text-base font-bold text-gray-900 mb-3">System Error Logs (Sanitized)</h3>
                {errors.length === 0 ? (
                  <p className="text-sm text-gray-500">No system errors recorded.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {errors.map((err) => (
                      <li key={err.id} className="p-3 bg-red-50 rounded-xl flex justify-between text-red-800">
                        <span>
                          <strong>[{err.severity}]</strong> {err.source}: {err.message}
                        </span>
                        <span>{new Date(err.createdAt).toLocaleString()}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="bg-white p-6 rounded-2xl border border-gray-100">
                <h3 className="text-base font-bold text-gray-900 mb-3">Maintenance Logs</h3>
                {maintenance.length === 0 ? (
                  <p className="text-sm text-gray-500">No maintenance logs recorded yet.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {maintenance.map((m) => (
                      <li key={m.id} className="p-3 bg-gray-50 rounded-xl flex justify-between">
                        <span>
                          <strong>{m.title}</strong> — {m.notes} ({m.developer.fullName})
                        </span>
                        <span className="text-gray-400">{new Date(m.performedAt).toLocaleString()}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {tab === 'audit' && (
            <div className="bg-white p-6 rounded-2xl border border-gray-100">
              <h3 className="text-base font-bold text-gray-900 mb-4">Developer Audit Logs</h3>
              {auditLogs.length === 0 ? (
                <p className="text-sm text-gray-500">No developer audit events yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 uppercase text-gray-500 border-b">
                      <tr>
                        <th className="py-2.5 px-3">Time</th>
                        <th className="py-2.5 px-3">Developer</th>
                        <th className="py-2.5 px-3">Action</th>
                        <th className="py-2.5 px-3">Entity</th>
                        <th className="py-2.5 px-3">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {auditLogs.map((a) => (
                        <tr key={a.id}>
                          <td className="py-2.5 px-3 font-mono text-gray-500">
                            {new Date(a.createdAt).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 font-bold">{a.developer.fullName}</td>
                          <td className="py-2.5 px-3 font-semibold text-blue-700">{a.action}</td>
                          <td className="py-2.5 px-3 font-mono">{a.entityType}</td>
                          <td className="py-2.5 px-3 font-mono text-gray-600">
                            {a.details ? JSON.stringify(a.details) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
