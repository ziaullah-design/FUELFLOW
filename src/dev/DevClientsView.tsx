import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Edit3,
  Eye,
  Plus,
  Power,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { devApi } from './devApi';

type ClientRow = Awaited<ReturnType<typeof devApi.clients>>[number];
type ClientDetail = Awaited<ReturnType<typeof devApi.clientDetails>>;
type StationRow = Awaited<ReturnType<typeof devApi.stations>>[number];
type ErrorRow = Awaited<ReturnType<typeof devApi.errors>>[number];
type AuditRow = Awaited<ReturnType<typeof devApi.auditLogs>>[number];

interface DevClientsViewProps {
  clients: ClientRow[];
  stations: StationRow[];
  errors: ErrorRow[];
  auditLogs: AuditRow[];
  currentSoftwareVersion: string;
  busy: boolean;
  runAction: (fn: () => Promise<string | void>, fallbackMsg: string) => Promise<void>;
}

export const DevClientsView: React.FC<DevClientsViewProps> = ({
  clients,
  stations,
  errors,
  auditLogs,
  currentSoftwareVersion,
  busy,
  runAction,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'DEACTIVATED'>('ALL');
  const [showOnboarding, setShowOnboarding] = useState(false);

  // Registration & onboarding forms
  const [clientName, setClientName] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [city, setCity] = useState('');
  const [instClientId, setInstClientId] = useState(clients[0]?.id || '');
  const [instStationId, setInstStationId] = useState('');
  const [instCode, setInstCode] = useState('');
  const [instName, setInstName] = useState('');
  const [onboardClientId, setOnboardClientId] = useState(clients[0]?.id || '');
  const [onboardStationCode, setOnboardStationCode] = useState('');
  const [onboardStationName, setOnboardStationName] = useState('');
  const [onboardCity, setOnboardCity] = useState('');
  const [onboardUsername, setOnboardUsername] = useState('');
  const [onboardFullName, setOnboardFullName] = useState('');
  const [onboardPassword, setOnboardPassword] = useState('');

  // Modals
  const [viewDetail, setViewDetail] = useState<ClientDetail | null>(null);
  const [editTarget, setEditTarget] = useState<ClientRow | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    contactName: '',
    contactPhone: '',
    contactEmail: '',
    city: '',
    notes: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<{
    client: ClientRow;
    stationLabel: string;
  } | null>(null);
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [deleteConfirmChecked, setDeleteConfirmChecked] = useState(false);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      const primaryInst = c.installations[0];
      const isDeactivated =
        c.status !== 'ACTIVE' || (primaryInst ? !primaryInst.isActive || primaryInst.subscriptionStatus === 'SUSPENDED' : false);
      if (statusFilter === 'ACTIVE' && isDeactivated) return false;
      if (statusFilter === 'DEACTIVATED' && !isDeactivated) return false;

      if (!q) return true;
      const stationName = primaryInst?.station?.name || primaryInst?.name || '';
      return (
        c.name.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q) ||
        c.contactPhone.toLowerCase().includes(q) ||
        (c.contactEmail || '').toLowerCase().includes(q) ||
        stationName.toLowerCase().includes(q)
      );
    });
  }, [clients, search, statusFilter]);

  const openViewModal = async (clientId: string) => {
    try {
      const detail = await devApi.clientDetails(clientId);
      setViewDetail(detail);
    } catch (err) {
      await runAction(async () => {
        throw err;
      }, 'Could not load client details.');
    }
  };

  const openEditModal = (c: ClientRow) => {
    setEditTarget(c);
    setEditForm({
      name: c.name,
      contactName: c.contactName,
      contactPhone: c.contactPhone,
      contactEmail: c.contactEmail || '',
      city: c.city || '',
      notes: c.notes || '',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header + Search / Filters */}
      <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#F8FAFC]">Client Management</h2>
            <p className="text-sm text-[#CBD5E1] mt-0.5">
              Manage all registered petrol station clients, account access, and onboarding.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowOnboarding((v) => !v)}
            className="bg-[#2878D0] hover:bg-[#1E63B0] text-white px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center space-x-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{showOnboarding ? 'Hide Onboarding Forms' : 'Add Client / Station'}</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#CBD5E1] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by station name, client name, phone, or email..."
              className="w-full bg-[#142B45] border border-[#334B63] rounded-lg pl-10 pr-4 py-2 text-sm text-[#F8FAFC]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'DEACTIVATED')}
            className="bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm text-[#F8FAFC] font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active Only</option>
            <option value="DEACTIVATED">Deactivated / Suspended</option>
          </select>
        </div>
      </div>

      {/* Collapsible Registration & Station Onboarding */}
      {showOnboarding && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-3">
              <h3 className="text-base font-bold text-[#F8FAFC] flex items-center space-x-2">
                <Building2 className="w-4 h-4 text-[#60A5FA]" />
                <span>Register New Client Business</span>
              </h3>
              <input
                type="text"
                placeholder="Business Name (e.g. Ibn e Nasib Petroleum)"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Owner / Contact Name"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="Phone Number"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="email"
                  placeholder="Billing Email (optional)"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="City"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm"
                />
              </div>
              <button
                type="button"
                disabled={busy || !clientName.trim() || !contactName.trim() || !contactPhone.trim()}
                onClick={() =>
                  void runAction(async () => {
                    await devApi.createClient({
                      name: clientName.trim(),
                      contactName: contactName.trim(),
                      contactPhone: contactPhone.trim(),
                      contactEmail: contactEmail.trim() || undefined,
                      city: city.trim() || undefined,
                    });
                    setClientName('');
                    setContactName('');
                    setContactPhone('');
                    setContactEmail('');
                    setCity('');
                    return 'New client business registered.';
                  }, 'Client created.')
                }
                className="w-full bg-[#2878D0] hover:bg-[#1E63B0] disabled:opacity-50 text-white py-2.5 rounded-lg text-sm font-semibold cursor-pointer"
              >
                Register Client
              </button>
            </div>

            <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-3">
              <h3 className="text-base font-bold text-[#F8FAFC]">Link Station Installation</h3>
              <select
                value={instClientId || clients[0]?.id || ''}
                onChange={(e) => setInstClientId(e.target.value)}
                className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm"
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
                className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm"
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
                  className="bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="Station Label"
                  value={instName}
                  onChange={(e) => setInstName(e.target.value)}
                  className="bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm"
                />
              </div>
              <button
                type="button"
                disabled={busy || !(instClientId || clients[0]?.id) || !instCode.trim() || !instName.trim()}
                onClick={() =>
                  void runAction(async () => {
                    await devApi.createInstallation({
                      clientId: instClientId || clients[0]!.id,
                      stationId: instStationId || undefined,
                      installationCode: instCode.trim(),
                      name: instName.trim(),
                      currentVersion: currentSoftwareVersion || '1.0.0',
                      subscriptionStatus: 'ACTIVE',
                    });
                    setInstCode('');
                    setInstName('');
                    return 'Station installation linked.';
                  }, 'Installation created.')
                }
                className="w-full bg-[#2878D0] hover:bg-[#1E63B0] disabled:opacity-50 text-white py-2.5 rounded-lg text-sm font-semibold cursor-pointer"
              >
                Add Installation
              </button>
            </div>
          </div>

          <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#F8FAFC] flex items-center space-x-2">
                <UserPlus className="w-4 h-4 text-[#60A5FA]" />
                <span>Create Station &amp; First Admin Login</span>
              </h3>
              <p className="text-xs text-[#CBD5E1] mt-0.5">
                Creates a petrol station, links it to the selected client, and sets up their login credentials.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                value={onboardClientId || clients[0]?.id || ''}
                onChange={(e) => setOnboardClientId(e.target.value)}
                className="bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm"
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
                className="bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Station Name"
                value={onboardStationName}
                onChange={(e) => setOnboardStationName(e.target.value)}
                className="bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="City (optional)"
                value={onboardCity}
                onChange={(e) => setOnboardCity(e.target.value)}
                className="bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Admin Username"
                value={onboardUsername}
                onChange={(e) => setOnboardUsername(e.target.value)}
                className="bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Admin Full Name"
                value={onboardFullName}
                onChange={(e) => setOnboardFullName(e.target.value)}
                className="bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm"
              />
              <input
                type="password"
                placeholder="Admin Password (min 8 chars)"
                value={onboardPassword}
                onChange={(e) => setOnboardPassword(e.target.value)}
                className="md:col-span-2 bg-[#142B45] border border-[#334B63] rounded-lg px-4 py-2 text-sm"
              />
              <button
                type="button"
                disabled={
                  busy ||
                  !(onboardClientId || clients[0]?.id) ||
                  !onboardStationCode.trim() ||
                  !onboardStationName.trim() ||
                  !onboardUsername.trim() ||
                  !onboardFullName.trim() ||
                  onboardPassword.length < 8
                }
                onClick={() =>
                  void runAction(async () => {
                    const res = await devApi.onboardStation({
                      clientId: onboardClientId || clients[0]!.id,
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
                    return `Station "${res.station.name}" created with admin "${res.adminUser.username}".`;
                  }, 'Station onboarded.')
                }
                className="bg-[#2878D0] hover:bg-[#1E63B0] disabled:opacity-50 text-white py-2 px-4 rounded-lg text-sm font-semibold cursor-pointer"
              >
                Create Station &amp; Login
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Client Management Table */}
      <div className="bg-[#1C3550] rounded-lg border border-[#334B63] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#142B45] text-[#CBD5E1] uppercase border-b border-[#334B63]">
              <tr>
                <th className="py-3 px-4">Station / Business</th>
                <th className="py-3 px-4">Client Name</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Plan</th>
                <th className="py-3 px-4">Billing Status</th>
                <th className="py-3 px-4">Account Status</th>
                <th className="py-3 px-4">Registered</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#334B63]/60">
              {filteredClients.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-[#CBD5E1]">
                    No clients match your search or filter.
                  </td>
                </tr>
              ) : (
                filteredClients.map((c) => {
                  const inst = c.installations[0];
                  const stationLabel = inst?.station?.name || inst?.name || c.name;
                  const sub = inst?.subscription;
                  const latestInv = inst?.invoices?.[0];
                  const isDeactivated =
                    c.status !== 'ACTIVE' || (inst ? !inst.isActive || inst.subscriptionStatus === 'SUSPENDED' : false);
                  const billingStatus: string = latestInv?.status || sub?.status || 'NONE';

                  return (
                    <tr key={c.id} className="hover:bg-[#142B45]/50 transition-colors">
                      <td className="py-3 px-4">
                        <p className="font-bold text-[#F8FAFC]">{stationLabel}</p>
                        <p className="text-[11px] text-[#CBD5E1]">{c.name}</p>
                      </td>
                      <td className="py-3 px-4 font-medium text-[#F8FAFC]">{c.contactName}</td>
                      <td className="py-3 px-4 text-[#CBD5E1]">{c.contactPhone}</td>
                      <td className="py-3 px-4 text-[#CBD5E1]">{c.contactEmail || '—'}</td>
                      <td className="py-3 px-4 font-semibold text-[#F8FAFC]">
                        {sub ? sub.plan.name : 'Unassigned'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            billingStatus === 'PAID' || billingStatus === 'ACTIVE'
                              ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-700/50'
                              : billingStatus === 'OVERDUE' || billingStatus === 'PAST_DUE'
                                ? 'bg-red-950/70 text-red-200 border border-red-700/50'
                                : 'bg-amber-950/70 text-amber-300 border border-amber-700/50'
                          }`}
                        >
                          {billingStatus.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isDeactivated
                              ? 'bg-red-950/70 text-red-200 border border-red-700/50'
                              : 'bg-blue-950/70 text-[#93C5FD] border border-blue-700/50'
                          }`}
                        >
                          {isDeactivated ? 'DEACTIVATED' : 'ACTIVE'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[#CBD5E1]">
                        {new Date(c.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            title="View Client Details"
                            onClick={() => void openViewModal(c.id)}
                            className="p-1.5 rounded-lg bg-[#142B45] hover:bg-[#2878D0]/30 border border-[#334B63] text-[#CBD5E1] hover:text-white cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Edit Client"
                            onClick={() => openEditModal(c)}
                            className="p-1.5 rounded-lg bg-[#142B45] hover:bg-[#2878D0]/30 border border-[#334B63] text-[#CBD5E1] hover:text-white cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            title={isDeactivated ? 'Reactivate Client' : 'Deactivate Client'}
                            onClick={() =>
                              void runAction(async () => {
                                if (isDeactivated) {
                                  await devApi.reactivateClient(c.id);
                                  return `Client "${c.name}" reactivated.`;
                                }
                                await devApi.deactivateClient(c.id, 'Deactivated from Developer Client Management');
                                return `Client "${c.name}" deactivated (all data preserved).`;
                              }, 'Client status updated.')
                            }
                            className={`p-1.5 rounded-lg border cursor-pointer ${
                              isDeactivated
                                ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300 hover:bg-emerald-900/60'
                                : 'bg-amber-950/50 border-amber-700/60 text-amber-300 hover:bg-amber-900/60'
                            }`}
                          >
                            {isDeactivated ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Power className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            title="Permanently Delete Client"
                            onClick={() => {
                              setDeleteTarget({ client: c, stationLabel });
                              setDeleteConfirmName('');
                              setDeleteConfirmChecked(false);
                            }}
                            className="p-1.5 rounded-lg bg-red-950/50 hover:bg-red-900/70 border border-red-700/60 text-red-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* System Errors & Audit Trail */}
      <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs space-y-3">
        <h3 className="text-base font-bold text-[#F8FAFC]">Recent System Errors &amp; Developer Audit Log</h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase text-[#CBD5E1]">System Errors ({errors.length})</p>
            {errors.length === 0 ? (
              <p className="text-xs text-[#60A5FA] font-semibold">No system errors recorded.</p>
            ) : (
              errors.slice(0, 6).map((err) => (
                <div key={err.id} className="p-3 rounded-lg bg-red-950/50 border border-red-700/60 text-xs">
                  <p className="font-bold text-red-200">{err.source} • {err.severity}</p>
                  <p className="text-red-300 mt-0.5">{err.message}</p>
                </div>
              ))
            )}
          </div>
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase text-[#CBD5E1]">Developer Audit Log</p>
            {auditLogs.slice(0, 6).map((log) => (
              <div key={log.id} className="p-3 rounded-lg bg-[#142B45] border border-[#334B63] text-xs flex justify-between gap-2">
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

      {/* VIEW CLIENT MODAL */}
      {viewDetail && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#1C3550] rounded-lg max-w-2xl w-full p-6 border border-[#334B63] space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#334B63] pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#F8FAFC]">{viewDetail.name}</h3>
                <p className="text-xs text-[#CBD5E1]">
                  {viewDetail.contactName} • {viewDetail.contactPhone} • {viewDetail.contactEmail || 'No email'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewDetail(null)}
                className="p-1.5 rounded-lg text-[#CBD5E1] hover:bg-[#142B45] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {viewDetail.installations.map((inst) => (
              <div key={inst.id} className="p-4 rounded-lg bg-[#142B45] border border-[#334B63] space-y-3">
                <div className="flex justify-between items-center">
                  <div>
                    <p className="font-bold text-sm text-[#F8FAFC]">
                      {inst.station?.name || inst.name} ({inst.station?.code || inst.installationCode})
                    </p>
                    <p className="text-xs text-[#CBD5E1]">
                      Plan: {inst.subscription?.plan.name || 'None'} • Cycle: {inst.subscription?.billingCycle || 'MONTHLY'}
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-950/70 text-[#93C5FD]">
                    {inst.isActive ? inst.subscriptionStatus : 'DEACTIVATED'}
                  </span>
                </div>

                {inst.station && (
                  <div className="grid grid-cols-4 gap-2 text-center text-xs">
                    <div className="bg-[#1C3550] p-2 rounded">
                      <p className="text-[#CBD5E1]">Users</p>
                      <p className="font-bold text-white">{inst.station._count.users}</p>
                    </div>
                    <div className="bg-[#1C3550] p-2 rounded">
                      <p className="text-[#CBD5E1]">Tanks</p>
                      <p className="font-bold text-white">{inst.station._count.tanks}</p>
                    </div>
                    <div className="bg-[#1C3550] p-2 rounded">
                      <p className="text-[#CBD5E1]">Sales</p>
                      <p className="font-bold text-white">{inst.station._count.sales}</p>
                    </div>
                    <div className="bg-[#1C3550] p-2 rounded">
                      <p className="text-[#CBD5E1]">Invoices</p>
                      <p className="font-bold text-white">{inst.invoices.length}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* EDIT CLIENT MODAL */}
      {editTarget && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#1C3550] rounded-lg max-w-md w-full p-6 border border-[#334B63] space-y-4">
            <h3 className="text-lg font-bold text-[#F8FAFC]">Edit Client Details</h3>
            <div className="space-y-3">
              <input
                type="text"
                placeholder="Business Name"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3.5 py-2 text-sm text-[#F8FAFC]"
              />
              <input
                type="text"
                placeholder="Contact Name"
                value={editForm.contactName}
                onChange={(e) => setEditForm({ ...editForm, contactName: e.target.value })}
                className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3.5 py-2 text-sm text-[#F8FAFC]"
              />
              <input
                type="text"
                placeholder="Contact Phone"
                value={editForm.contactPhone}
                onChange={(e) => setEditForm({ ...editForm, contactPhone: e.target.value })}
                className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3.5 py-2 text-sm text-[#F8FAFC]"
              />
              <input
                type="email"
                placeholder="Contact Email"
                value={editForm.contactEmail}
                onChange={(e) => setEditForm({ ...editForm, contactEmail: e.target.value })}
                className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3.5 py-2 text-sm text-[#F8FAFC]"
              />
              <input
                type="text"
                placeholder="City"
                value={editForm.city}
                onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3.5 py-2 text-sm text-[#F8FAFC]"
              />
              <textarea
                placeholder="Internal Notes"
                rows={2}
                value={editForm.notes}
                onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3.5 py-2 text-sm text-[#F8FAFC]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-[#CBD5E1] hover:bg-[#142B45] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const id = editTarget.id;
                  setEditTarget(null);
                  void runAction(async () => {
                    await devApi.updateClient(id, {
                      name: editForm.name.trim(),
                      contactName: editForm.contactName.trim(),
                      contactPhone: editForm.contactPhone.trim(),
                      contactEmail: editForm.contactEmail.trim() || null,
                      city: editForm.city.trim() || null,
                      notes: editForm.notes.trim() || null,
                    });
                    return 'Client details updated.';
                  }, 'Client updated.');
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#2878D0] hover:bg-[#1E63B0] text-white cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PERMANENT DELETE SAFETY MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#1C3550] rounded-lg max-w-md w-full p-6 border border-red-700/70 space-y-4">
            <div className="flex items-center space-x-3 text-red-300">
              <AlertTriangle className="w-6 h-6 text-red-500 flex-shrink-0" />
              <h3 className="text-lg font-bold text-[#F8FAFC]">Permanently Delete Client</h3>
            </div>
            <div className="bg-red-950/40 border border-red-800/60 rounded-lg p-3 text-xs text-red-200 space-y-1.5">
              <p className="font-bold">Warning: This action cannot be undone.</p>
              <p>
                All station users, tanks, nozzles, shifts, sales, and operational records for{' '}
                <strong>{deleteTarget.stationLabel}</strong> will be permanently deleted.
              </p>
              <p className="text-amber-200">
                Financial subscription invoices &amp; payment records are preserved in the archive for accounting compliance.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#F8FAFC] mb-1">
                Type <strong>{deleteTarget.stationLabel}</strong> to confirm:
              </label>
              <input
                type="text"
                value={deleteConfirmName}
                onChange={(e) => setDeleteConfirmName(e.target.value)}
                placeholder={deleteTarget.stationLabel}
                className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3.5 py-2 text-sm text-[#F8FAFC]"
              />
            </div>

            <label className="flex items-start space-x-2 text-xs text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={deleteConfirmChecked}
                onChange={(e) => setDeleteConfirmChecked(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I understand that this permanently deletes the client&apos;s software access and operational data.
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-[#CBD5E1] hover:bg-[#142B45] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  busy ||
                  !deleteConfirmChecked ||
                  (deleteConfirmName.trim().toLowerCase() !== deleteTarget.stationLabel.trim().toLowerCase() &&
                    deleteConfirmName.trim().toLowerCase() !== deleteTarget.client.name.trim().toLowerCase())
                }
                onClick={() => {
                  const target = deleteTarget;
                  setDeleteTarget(null);
                  void runAction(async () => {
                    await devApi.deleteClient(
                      target.client.id,
                      deleteConfirmName.trim(),
                      true
                    );
                    return `Client "${target.client.name}" permanently deleted (financial invoices archived).`;
                  }, 'Client deleted.');
                }}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white cursor-pointer"
              >
                Permanently Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
