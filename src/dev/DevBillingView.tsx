import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Download,
  Edit3,
  Mail,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import { devApi, downloadDevInvoicePdf } from './devApi';

type PlanRow = Awaited<ReturnType<typeof devApi.plans>>[number];
type SubRow = Awaited<ReturnType<typeof devApi.subscriptions>>[number];
type InvoiceRow = Awaited<ReturnType<typeof devApi.invoices>>[number];
type ClientRow = Awaited<ReturnType<typeof devApi.clients>>[number];
type InstRow = Awaited<ReturnType<typeof devApi.installations>>[number];
type RevenueData = Awaited<ReturnType<typeof devApi.revenueReport>>;
type BillingSettingsData = Awaited<ReturnType<typeof devApi.billingSettings>>;

interface DevBillingViewProps {
  clients: ClientRow[];
  installations: InstRow[];
  plans: PlanRow[];
  subscriptions: SubRow[];
  invoices: InvoiceRow[];
  revenue: RevenueData | null;
  billingSettings: BillingSettingsData | null;
  busy: boolean;
  runAction: (fn: () => Promise<string | void>, fallbackMsg: string) => Promise<void>;
}

export const DevBillingView: React.FC<DevBillingViewProps> = ({
  clients,
  installations,
  plans,
  subscriptions,
  invoices,
  revenue,
  billingSettings,
  busy,
  runAction,
}) => {
  // Filters
  const [filterClientId, setFilterClientId] = useState('');
  const [filterMonth, setFilterMonth] = useState('');
  const [filterYear, setFilterYear] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');

  // Assign plan & generate invoice
  const [subInstId, setSubInstId] = useState(installations[0]?.id || '');
  const [subPlanCode, setSubPlanCode] = useState<'BASIC' | 'STANDARD' | 'PREMIUM'>('STANDARD');
  const [subStatus, setSubStatus] = useState<'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'SUSPENDED'>('ACTIVE');
  const [customPriceInput, setCustomPriceInput] = useState('');
  const [billingCycleInput, setBillingCycleInput] = useState<'MONTHLY' | 'QUARTERLY' | 'YEARLY'>('MONTHLY');

  const [invInstId, setInvInstId] = useState(installations[0]?.id || '');
  const [invMonth, setInvMonth] = useState(new Date().toISOString().slice(0, 7));
  const [invAmountOverride, setInvAmountOverride] = useState('');
  const [invCreditAdj, setInvCreditAdj] = useState('0');
  const [invNotes, setInvNotes] = useState('');

  // Billing Config modal per installation
  const [configTarget, setConfigTarget] = useState<SubRow | null>(null);
  const [cfgForm, setCfgForm] = useState({
    customMonthlyPricePkr: '',
    billingCycle: 'MONTHLY' as 'MONTHLY' | 'QUARTERLY' | 'YEARLY',
    billingDay: 1,
    dueDays: 7,
    reminderDaysBefore: 3,
    reminderDaysAfter: 3,
    nextBillingDate: '',
    autoSuspend: true,
  });

  // Edit / Mark Paid Invoice modal
  const [editInv, setEditInv] = useState<InvoiceRow | null>(null);
  const [invForm, setInvForm] = useState({
    status: 'UNPAID' as 'UNPAID' | 'PAID' | 'OVERDUE' | 'VOID',
    amountPkr: '',
    creditAdjustmentPkr: '0',
    dueDate: '',
    paidAt: '',
    paymentMethod: 'BANK_TRANSFER',
    paymentReference: '',
    notes: '',
  });

  // Void Invoice modal
  const [voidInv, setVoidInv] = useState<InvoiceRow | null>(null);
  const [voidReason, setVoidReason] = useState('');

  // Global Billing Settings
  const [settingsForm, setSettingsForm] = useState({
    defaultDueDays: billingSettings?.defaultDueDays ?? 7,
    defaultReminderDaysBefore: billingSettings?.defaultReminderDaysBefore ?? 3,
    defaultReminderDaysAfter: billingSettings?.defaultReminderDaysAfter ?? 3,
    autoGenerateEnabled: billingSettings?.autoGenerateEnabled ?? true,
    paymentInstructions: billingSettings?.paymentInstructions ?? '',
    supportEmail: billingSettings?.supportEmail ?? '',
    supportPhone: billingSettings?.supportPhone ?? '',
  });

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (filterClientId && inv.installation?.client.id !== filterClientId) return false;
      if (filterStatus !== 'ALL' && inv.status !== filterStatus) return false;
      if (filterYear && !inv.billingMonth.startsWith(filterYear)) return false;
      if (filterMonth && inv.billingMonth.slice(5, 7) !== filterMonth) return false;
      return true;
    });
  }, [invoices, filterClientId, filterMonth, filterYear, filterStatus]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#F8FAFC]">Billing &amp; Subscription Management</h2>
          <p className="text-sm text-[#CBD5E1] mt-0.5">
            Manage client pricing, generate or edit invoices, download PDFs, and run automated monthly billing.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runAction(async () => {
                const res = await devApi.runBillingCycle();
                return `Auto-billing cycle complete: ${res.generatedCount} generated, ${res.overdueMarkedCount} marked overdue, ${res.emailsSentCount} emails sent.`;
              }, 'Billing cycle complete.')
            }
            className="bg-[#2878D0] hover:bg-[#1E63B0] disabled:opacity-60 text-white px-4 py-2.5 rounded-lg text-xs font-semibold flex items-center space-x-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Run Auto-Billing Cycle</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runAction(async () => {
                const res = await devApi.runExpirySweep();
                return `Expiry sweep: ${res.checked} checked, ${res.markedPastDue} past due, ${res.suspendedCount} suspended.`;
              }, 'Expiry sweep complete.')
            }
            className="bg-[#142B45] hover:bg-[#0F233A] border border-[#334B63] text-[#CBD5E1] px-4 py-2.5 rounded-lg text-xs font-semibold cursor-pointer"
          >
            Run Expiry Sweep
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      {revenue && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#1C3550] border border-[#334B63] rounded-lg p-5">
            <p className="text-xs font-bold uppercase text-emerald-300">Monthly Recurring Revenue</p>
            <p className="text-2xl font-bold text-white mt-1">PKR {revenue.mrrPkr.toLocaleString()}</p>
            <p className="text-xs text-[#CBD5E1] mt-1">
              {revenue.counts.active} Active • {revenue.counts.trial} Trial
            </p>
          </div>
          <div className="bg-[#1C3550] border border-[#334B63] rounded-lg p-5">
            <p className="text-xs font-bold uppercase text-[#CBD5E1]">Total Collected</p>
            <p className="text-2xl font-bold text-[#60A5FA] mt-1">PKR {revenue.totalCollectedPkr.toLocaleString()}</p>
            <p className="text-xs text-[#CBD5E1] mt-1">Paid invoices</p>
          </div>
          <div className="bg-[#1C3550] border border-[#334B63] rounded-lg p-5">
            <p className="text-xs font-bold uppercase text-[#CBD5E1]">Unpaid / Overdue</p>
            <p className="text-2xl font-bold text-amber-400 mt-1">PKR {revenue.unpaidPkr.toLocaleString()}</p>
            <p className="text-xs text-[#CBD5E1] mt-1">
              {revenue.counts.pastDue} Past Due • {revenue.counts.suspended} Suspended
            </p>
          </div>
          <div className="bg-[#1C3550] border border-[#334B63] rounded-lg p-5">
            <p className="text-xs font-bold uppercase text-[#CBD5E1]">Pending Payment Approvals</p>
            <p className="text-2xl font-bold text-[#F8FAFC] mt-1">{revenue.pendingVerifications}</p>
            <p className="text-xs text-[#CBD5E1] mt-1">Awaiting verification</p>
          </div>
        </div>
      )}

      {/* Plan Assignment + Manual Invoice Generation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] space-y-3">
          <h3 className="text-base font-bold text-[#F8FAFC]">Assign Subscription Plan &amp; Price</h3>
          <select
            value={subInstId || installations[0]?.id || ''}
            onChange={(e) => setSubInstId(e.target.value)}
            className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3.5 py-2 text-sm"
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
              className="bg-[#142B45] border border-[#334B63] rounded-lg px-3.5 py-2 text-sm font-semibold"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.code}>
                  {p.name} (PKR {Number(p.monthlyPricePkr).toLocaleString()})
                </option>
              ))}
            </select>
            <select
              value={subStatus}
              onChange={(e) => setSubStatus(e.target.value as 'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'SUSPENDED')}
              className="bg-[#142B45] border border-[#334B63] rounded-lg px-3.5 py-2 text-sm font-semibold"
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="TRIAL">TRIAL</option>
              <option value="PAST_DUE">PAST DUE</option>
              <option value="SUSPENDED">SUSPENDED</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              min="0"
              placeholder="Custom Monthly Price (optional)"
              value={customPriceInput}
              onChange={(e) => setCustomPriceInput(e.target.value)}
              className="bg-[#142B45] border border-[#334B63] rounded-lg px-3.5 py-2 text-sm"
            />
            <select
              value={billingCycleInput}
              onChange={(e) => setBillingCycleInput(e.target.value as 'MONTHLY' | 'QUARTERLY' | 'YEARLY')}
              className="bg-[#142B45] border border-[#334B63] rounded-lg px-3.5 py-2 text-sm"
            >
              <option value="MONTHLY">Monthly</option>
              <option value="QUARTERLY">Quarterly (3x)</option>
              <option value="YEARLY">Yearly (12x)</option>
            </select>
          </div>
          <button
            type="button"
            disabled={busy || !(subInstId || installations[0]?.id)}
            onClick={() =>
              void runAction(async () => {
                await devApi.assignPlan(subInstId || installations[0]!.id, {
                  planCode: subPlanCode,
                  status: subStatus,
                  periodDays: 30,
                  customMonthlyPricePkr: customPriceInput.trim() ? Number(customPriceInput) : null,
                  billingCycle: billingCycleInput,
                });
                return `Plan ${subPlanCode} (${subStatus}) assigned.`;
              }, 'Plan updated.')
            }
            className="w-full bg-[#2878D0] hover:bg-[#1E63B0] text-white py-2.5 rounded-lg text-sm font-semibold cursor-pointer"
          >
            Save Package &amp; Pricing
          </button>
        </div>

        <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] space-y-3">
          <h3 className="text-base font-bold text-[#F8FAFC]">Generate Invoice Manually</h3>
          <select
            value={invInstId || installations[0]?.id || ''}
            onChange={(e) => setInvInstId(e.target.value)}
            className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3.5 py-2 text-sm"
          >
            {installations.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} ({i.installationCode})
              </option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-3">
            <input
              type="month"
              value={invMonth}
              onChange={(e) => setInvMonth(e.target.value)}
              className="bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm font-semibold"
            />
            <input
              type="number"
              min="0"
              placeholder="Amount override (PKR)"
              value={invAmountOverride}
              onChange={(e) => setInvAmountOverride(e.target.value)}
              className="bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
            />
            <input
              type="number"
              min="0"
              placeholder="Credit adj (PKR)"
              value={invCreditAdj}
              onChange={(e) => setInvCreditAdj(e.target.value)}
              className="bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <input
            type="text"
            placeholder="Invoice notes (optional)"
            value={invNotes}
            onChange={(e) => setInvNotes(e.target.value)}
            className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3.5 py-2 text-sm"
          />
          <button
            type="button"
            disabled={busy || !(invInstId || installations[0]?.id) || !invMonth}
            onClick={() =>
              void runAction(async () => {
                await devApi.createInvoice({
                  installationId: invInstId || installations[0]!.id,
                  billingMonth: invMonth,
                  dueDays: 7,
                  amountPkr: invAmountOverride.trim() ? Number(invAmountOverride) : undefined,
                  creditAdjustmentPkr: Number(invCreditAdj || 0),
                  notes: invNotes.trim() || undefined,
                });
                setInvAmountOverride('');
                setInvCreditAdj('0');
                setInvNotes('');
                return `Invoice generated for ${invMonth}.`;
              }, 'Invoice generated.')
            }
            className="w-full bg-[#2878D0] hover:bg-[#1E63B0] text-white py-2.5 rounded-lg text-sm font-semibold cursor-pointer"
          >
            Create Invoice
          </button>
        </div>
      </div>

      {/* Tenant Subscriptions & Billing Cycle Config */}
      <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] space-y-3">
        <h3 className="text-base font-bold text-[#F8FAFC]">Client Subscriptions &amp; Billing Schedules</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#142B45] text-[#CBD5E1] uppercase border-b border-[#334B63]">
              <tr>
                <th className="py-2.5 px-3">Station &amp; Client</th>
                <th className="py-2.5 px-3">Plan &amp; Price</th>
                <th className="py-2.5 px-3">Cycle</th>
                <th className="py-2.5 px-3">Next Billing</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#334B63]/60">
              {subscriptions.map((s) => {
                const effectivePrice = s.customMonthlyPricePkr ?? s.plan.monthlyPricePkr;
                return (
                  <tr key={s.id}>
                    <td className="py-3 px-3">
                      <p className="font-bold text-[#F8FAFC]">{s.installation.name}</p>
                      <p className="text-[#CBD5E1]">
                        {s.installation.client.name} • {s.installation.client.contactEmail || s.installation.client.contactPhone}
                      </p>
                    </td>
                    <td className="py-3 px-3 font-semibold text-[#F8FAFC]">
                      {s.plan.name} (PKR {Number(effectivePrice).toLocaleString()}/mo)
                      {s.customMonthlyPricePkr !== null && (
                        <span className="ml-1.5 text-[10px] text-amber-300">(Custom)</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-[#CBD5E1]">
                      {s.billingCycle} • Day {s.billingDay} • Due +{s.dueDays}d
                    </td>
                    <td className="py-3 px-3 text-[#CBD5E1]">
                      {s.nextBillingDate ? s.nextBillingDate.slice(0, 10) : s.currentPeriodEnd.slice(0, 10)}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          s.status === 'ACTIVE'
                            ? 'bg-emerald-950/70 text-emerald-300'
                            : s.status === 'SUSPENDED'
                              ? 'bg-red-950/70 text-red-200'
                              : 'bg-amber-950/70 text-amber-300'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setConfigTarget(s);
                          setCfgForm({
                            customMonthlyPricePkr:
                              s.customMonthlyPricePkr !== null ? String(s.customMonthlyPricePkr) : '',
                            billingCycle: s.billingCycle || 'MONTHLY',
                            billingDay: s.billingDay ?? 1,
                            dueDays: s.dueDays ?? 7,
                            reminderDaysBefore: s.reminderDaysBefore ?? 3,
                            reminderDaysAfter: s.reminderDaysAfter ?? 3,
                            nextBillingDate: s.nextBillingDate ? s.nextBillingDate.slice(0, 10) : '',
                            autoSuspend: s.autoSuspend,
                          });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#142B45] hover:bg-[#2878D0]/30 border border-[#334B63] text-xs font-semibold text-[#F8FAFC] inline-flex items-center space-x-1 cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5" />
                        <span>Configure</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invoices List + Filters */}
      <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <h3 className="text-base font-bold text-[#F8FAFC]">All Invoices ({filteredInvoices.length})</h3>
          <div className="flex flex-wrap gap-2">
            <select
              value={filterClientId}
              onChange={(e) => setFilterClientId(e.target.value)}
              className="bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-1.5 text-xs"
            >
              <option value="">All Clients</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              className="bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-1.5 text-xs"
            >
              <option value="">All Years</option>
              <option value="2025">2025</option>
              <option value="2026">2026</option>
              <option value="2027">2027</option>
            </select>
            <select
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-1.5 text-xs"
            >
              <option value="">All Months</option>
              {Array.from({ length: 12 }, (_, idx) => String(idx + 1).padStart(2, '0')).map((m) => (
                <option key={m} value={m}>
                  Month {m}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-1.5 text-xs"
            >
              <option value="ALL">All Statuses</option>
              <option value="UNPAID">UNPAID</option>
              <option value="OVERDUE">OVERDUE</option>
              <option value="PENDING_VERIFICATION">PENDING VERIFICATION</option>
              <option value="PAID">PAID</option>
              <option value="VOID">VOID</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#142B45] text-[#CBD5E1] uppercase border-b border-[#334B63]">
              <tr>
                <th className="py-2.5 px-3">Invoice #</th>
                <th className="py-2.5 px-3">Client / Station</th>
                <th className="py-2.5 px-3">Period</th>
                <th className="py-2.5 px-3">Amount</th>
                <th className="py-2.5 px-3">Due Date</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Email</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#334B63]/60">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-[#CBD5E1]">
                    No invoices found for the selected filters.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const pendingPay = inv.payments.find((p) => p.status === 'PENDING');
                  const clientLabel =
                    inv.installation?.client.name || inv.archivedClientName || 'Archived Client';
                  const stationLabel =
                    inv.installation?.name || inv.archivedStationCode || 'Archived Station';
                  return (
                    <tr key={inv.id} className="hover:bg-[#142B45]/40">
                      <td className="py-3 px-3 font-bold text-[#F8FAFC]">{inv.invoiceNo}</td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-[#F8FAFC]">{stationLabel}</p>
                        <p className="text-[11px] text-[#CBD5E1]">{clientLabel}</p>
                      </td>
                      <td className="py-3 px-3 text-[#CBD5E1]">{inv.billingMonth}</td>
                      <td className="py-3 px-3 font-bold text-[#F8FAFC]">
                        PKR {Number(inv.amountPkr).toLocaleString()}
                        {Number(inv.creditAdjustmentPkr) > 0 && (
                          <span className="block text-[10px] text-emerald-300">
                            Credit: -{Number(inv.creditAdjustmentPkr).toLocaleString()}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-[#CBD5E1]">{inv.dueDate.slice(0, 10)}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            inv.status === 'PAID'
                              ? 'bg-emerald-950/70 text-emerald-300'
                              : inv.status === 'OVERDUE'
                                ? 'bg-red-950/70 text-red-200'
                                : inv.status === 'VOID'
                                  ? 'bg-slate-800 text-slate-300'
                                  : 'bg-amber-950/70 text-amber-300'
                          }`}
                        >
                          {inv.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          title={inv.emailError || undefined}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            inv.emailStatus === 'SENT'
                              ? 'bg-blue-950/70 text-[#93C5FD]'
                              : inv.emailStatus === 'FAILED'
                                ? 'bg-red-950/70 text-red-200'
                                : 'bg-[#142B45] text-[#CBD5E1]'
                          }`}
                        >
                          {inv.emailStatus}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          <button
                            type="button"
                            title="Download PDF"
                            disabled={busy}
                            onClick={() =>
                              void runAction(async () => {
                                await downloadDevInvoicePdf(inv.id, `${inv.invoiceNo}.pdf`);
                                return `Downloaded ${inv.invoiceNo}.pdf`;
                              }, 'PDF downloaded.')
                            }
                            className="p-1.5 rounded bg-[#142B45] hover:bg-[#2878D0]/30 border border-[#334B63] text-[#CBD5E1] cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          {inv.status !== 'VOID' && inv.installation && (
                            <button
                              type="button"
                              title="Send Invoice Email"
                              disabled={busy}
                              onClick={() =>
                                void runAction(async () => {
                                  const res = await devApi.sendInvoiceEmail(inv.id);
                                  if (!res.sent) throw new Error(res.error || 'Email not sent.');
                                  return `Invoice email sent for ${inv.invoiceNo}.`;
                                }, 'Email sent.')
                              }
                              className="p-1.5 rounded bg-[#142B45] hover:bg-[#2878D0]/30 border border-[#334B63] text-[#CBD5E1] cursor-pointer"
                            >
                              <Mail className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            title="Edit / Mark Paid"
                            disabled={busy || inv.status === 'VOID'}
                            onClick={() => {
                              setEditInv(inv);
                              setInvForm({
                                status:
                                  inv.status === 'PAID' || inv.status === 'OVERDUE' || inv.status === 'VOID'
                                    ? inv.status
                                    : 'UNPAID',
                                amountPkr: String(inv.amountPkr),
                                creditAdjustmentPkr: String(inv.creditAdjustmentPkr ?? 0),
                                dueDate: inv.dueDate.slice(0, 10),
                                paidAt: inv.paidAt ? inv.paidAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
                                paymentMethod: inv.paymentMethod || 'BANK_TRANSFER',
                                paymentReference: inv.paymentReference || '',
                                notes: inv.notes || '',
                              });
                            }}
                            className="p-1.5 rounded bg-[#142B45] hover:bg-[#2878D0]/30 border border-[#334B63] text-[#CBD5E1] disabled:opacity-40 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {inv.status !== 'VOID' && (
                            <button
                              type="button"
                              title="Void / Cancel Invoice"
                              disabled={busy}
                              onClick={() => {
                                setVoidInv(inv);
                                setVoidReason('');
                              }}
                              className="p-1.5 rounded bg-red-950/50 hover:bg-red-900/70 border border-red-700/60 text-red-300 cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {pendingPay && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runAction(async () => {
                                  await devApi.verifyPayment(pendingPay.id, 'VERIFIED');
                                  return `Payment verified for ${inv.invoiceNo}.`;
                                }, 'Payment verified.')
                              }
                              className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center space-x-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Verify</span>
                            </button>
                          )}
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

      {/* Global Billing Settings */}
      <div className="bg-[#1C3550] rounded-lg p-6 border border-[#334B63] space-y-4">
        <h3 className="text-base font-bold text-[#F8FAFC]">Global Billing &amp; Automation Settings</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-[#CBD5E1] mb-1">Default Due Days</label>
            <input
              type="number"
              min="1"
              max="60"
              value={settingsForm.defaultDueDays}
              onChange={(e) => setSettingsForm({ ...settingsForm, defaultDueDays: Number(e.target.value) })}
              className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[#CBD5E1] mb-1">Reminder Days Before Due</label>
            <input
              type="number"
              min="0"
              max="30"
              value={settingsForm.defaultReminderDaysBefore}
              onChange={(e) =>
                setSettingsForm({ ...settingsForm, defaultReminderDaysBefore: Number(e.target.value) })
              }
              className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[#CBD5E1] mb-1">Reminder Days After Overdue</label>
            <input
              type="number"
              min="0"
              max="30"
              value={settingsForm.defaultReminderDaysAfter}
              onChange={(e) =>
                setSettingsForm({ ...settingsForm, defaultReminderDaysAfter: Number(e.target.value) })
              }
              className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <input
            type="email"
            placeholder="Billing Support Email"
            value={settingsForm.supportEmail}
            onChange={(e) => setSettingsForm({ ...settingsForm, supportEmail: e.target.value })}
            className="bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
          />
          <input
            type="text"
            placeholder="Billing Support Phone"
            value={settingsForm.supportPhone}
            onChange={(e) => setSettingsForm({ ...settingsForm, supportPhone: e.target.value })}
            className="bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-[#CBD5E1] mb-1">
            Payment Instructions (shown on PDFs and Client Billing page)
          </label>
          <textarea
            rows={2}
            value={settingsForm.paymentInstructions}
            onChange={(e) => setSettingsForm({ ...settingsForm, paymentInstructions: e.target.value })}
            className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
          />
        </div>
        <label className="flex items-center space-x-2 text-xs text-[#CBD5E1] cursor-pointer">
          <input
            type="checkbox"
            checked={settingsForm.autoGenerateEnabled}
            onChange={(e) => setSettingsForm({ ...settingsForm, autoGenerateEnabled: e.target.checked })}
          />
          <span>Enable automatic monthly invoice generation &amp; scheduled reminders</span>
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void runAction(async () => {
              await devApi.updateBillingSettings({
                defaultDueDays: settingsForm.defaultDueDays,
                defaultReminderDaysBefore: settingsForm.defaultReminderDaysBefore,
                defaultReminderDaysAfter: settingsForm.defaultReminderDaysAfter,
                autoGenerateEnabled: settingsForm.autoGenerateEnabled,
                paymentInstructions: settingsForm.paymentInstructions.trim(),
                supportEmail: settingsForm.supportEmail.trim() || null,
                supportPhone: settingsForm.supportPhone.trim() || null,
              });
              return 'Global billing settings saved.';
            }, 'Settings saved.')
          }
          className="bg-[#2878D0] hover:bg-[#1E63B0] text-white px-5 py-2.5 rounded-lg text-xs font-semibold cursor-pointer"
        >
          Save Billing Settings
        </button>
      </div>

      {/* PER-CLIENT BILLING CONFIG MODAL */}
      {configTarget && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#1C3550] rounded-lg max-w-md w-full p-6 border border-[#334B63] space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold text-[#F8FAFC]">
                Billing Config — {configTarget.installation.name}
              </h3>
              <button
                type="button"
                onClick={() => setConfigTarget(null)}
                className="p-1 text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#CBD5E1] mb-1">Custom Monthly Price (PKR)</label>
                <input
                  type="number"
                  min="0"
                  placeholder={`Default (${configTarget.plan.monthlyPricePkr})`}
                  value={cfgForm.customMonthlyPricePkr}
                  onChange={(e) => setCfgForm({ ...cfgForm, customMonthlyPricePkr: e.target.value })}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[#CBD5E1] mb-1">Billing Cycle</label>
                <select
                  value={cfgForm.billingCycle}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, billingCycle: e.target.value as 'MONTHLY' | 'QUARTERLY' | 'YEARLY' })
                  }
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
                >
                  <option value="MONTHLY">MONTHLY</option>
                  <option value="QUARTERLY">QUARTERLY</option>
                  <option value="YEARLY">YEARLY</option>
                </select>
              </div>
              <div>
                <label className="block text-[#CBD5E1] mb-1">Billing Day (1-28)</label>
                <input
                  type="number"
                  min="1"
                  max="28"
                  value={cfgForm.billingDay}
                  onChange={(e) => setCfgForm({ ...cfgForm, billingDay: Number(e.target.value) })}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[#CBD5E1] mb-1">Due Days</label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={cfgForm.dueDays}
                  onChange={(e) => setCfgForm({ ...cfgForm, dueDays: Number(e.target.value) })}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[#CBD5E1] mb-1">Remind Before (days)</label>
                <input
                  type="number"
                  min="0"
                  max="30"
                  value={cfgForm.reminderDaysBefore}
                  onChange={(e) => setCfgForm({ ...cfgForm, reminderDaysBefore: Number(e.target.value) })}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[#CBD5E1] mb-1">Remind After (days)</label>
                <input
                  type="number"
                  min="0"
                  max="30"
                  value={cfgForm.reminderDaysAfter}
                  onChange={(e) => setCfgForm({ ...cfgForm, reminderDaysAfter: Number(e.target.value) })}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#CBD5E1] mb-1">Next Billing Date</label>
              <input
                type="date"
                value={cfgForm.nextBillingDate}
                onChange={(e) => setCfgForm({ ...cfgForm, nextBillingDate: e.target.value })}
                className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfigTarget(null)}
                className="px-4 py-2 rounded-lg text-xs text-[#CBD5E1] hover:bg-[#142B45] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const instId = configTarget.installationId;
                  setConfigTarget(null);
                  void runAction(async () => {
                    await devApi.updateBillingConfig(instId, {
                      customMonthlyPricePkr: cfgForm.customMonthlyPricePkr.trim()
                        ? Number(cfgForm.customMonthlyPricePkr)
                        : null,
                      billingCycle: cfgForm.billingCycle,
                      billingDay: cfgForm.billingDay,
                      dueDays: cfgForm.dueDays,
                      reminderDaysBefore: cfgForm.reminderDaysBefore,
                      reminderDaysAfter: cfgForm.reminderDaysAfter,
                      nextBillingDate: cfgForm.nextBillingDate
                        ? new Date(`${cfgForm.nextBillingDate}T00:00:00.000Z`).toISOString()
                        : null,
                      autoSuspend: cfgForm.autoSuspend,
                    });
                    return 'Client billing configuration updated.';
                  }, 'Config saved.');
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#2878D0] hover:bg-[#1E63B0] text-white cursor-pointer"
              >
                Save Config
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT / MARK PAID INVOICE MODAL */}
      {editInv && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#1C3550] rounded-lg max-w-md w-full p-6 border border-[#334B63] space-y-4">
            <h3 className="text-base font-bold text-[#F8FAFC]">Edit Invoice — {editInv.invoiceNo}</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#CBD5E1] mb-1">Status</label>
                <select
                  value={invForm.status}
                  onChange={(e) =>
                    setInvForm({ ...invForm, status: e.target.value as 'UNPAID' | 'PAID' | 'OVERDUE' | 'VOID' })
                  }
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
                >
                  <option value="UNPAID">UNPAID</option>
                  <option value="OVERDUE">OVERDUE</option>
                  <option value="PAID">PAID</option>
                </select>
              </div>
              <div>
                <label className="block text-[#CBD5E1] mb-1">Due Date</label>
                <input
                  type="date"
                  value={invForm.dueDate}
                  onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[#CBD5E1] mb-1">Amount (PKR)</label>
                <input
                  type="number"
                  min="0"
                  value={invForm.amountPkr}
                  onChange={(e) => setInvForm({ ...invForm, amountPkr: e.target.value })}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[#CBD5E1] mb-1">Credit Adjustment (PKR)</label>
                <input
                  type="number"
                  min="0"
                  value={invForm.creditAdjustmentPkr}
                  onChange={(e) => setInvForm({ ...invForm, creditAdjustmentPkr: e.target.value })}
                  className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
            {invForm.status === 'PAID' && (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[#CBD5E1] mb-1">Payment Date</label>
                  <input
                    type="date"
                    value={invForm.paidAt}
                    onChange={(e) => setInvForm({ ...invForm, paidAt: e.target.value })}
                    className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[#CBD5E1] mb-1">Payment Method</label>
                  <select
                    value={invForm.paymentMethod}
                    onChange={(e) => setInvForm({ ...invForm, paymentMethod: e.target.value })}
                    className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="JAZZCASH">JazzCash</option>
                    <option value="EASYPAISA">EasyPaisa</option>
                    <option value="CASH">Cash</option>
                  </select>
                </div>
                <input
                  type="text"
                  placeholder="Payment Reference / Tx ID"
                  value={invForm.paymentReference}
                  onChange={(e) => setInvForm({ ...invForm, paymentReference: e.target.value })}
                  className="col-span-2 bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
                />
              </div>
            )}
            <input
              type="text"
              placeholder="Notes"
              value={invForm.notes}
              onChange={(e) => setInvForm({ ...invForm, notes: e.target.value })}
              className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditInv(null)}
                className="px-4 py-2 rounded-lg text-xs text-[#CBD5E1] hover:bg-[#142B45] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const id = editInv.id;
                  setEditInv(null);
                  void runAction(async () => {
                    await devApi.updateInvoice(id, {
                      status: invForm.status,
                      amountPkr: Number(invForm.amountPkr),
                      creditAdjustmentPkr: Number(invForm.creditAdjustmentPkr || 0),
                      dueDate: new Date(`${invForm.dueDate}T00:00:00.000Z`).toISOString(),
                      paidAt:
                        invForm.status === 'PAID' && invForm.paidAt
                          ? new Date(`${invForm.paidAt}T00:00:00.000Z`).toISOString()
                          : null,
                      paymentMethod: invForm.status === 'PAID' ? invForm.paymentMethod : null,
                      paymentReference: invForm.status === 'PAID' ? invForm.paymentReference || null : null,
                      notes: invForm.notes || null,
                    });
                    return `Invoice ${editInv.invoiceNo} updated.`;
                  }, 'Invoice updated.');
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#2878D0] hover:bg-[#1E63B0] text-white cursor-pointer"
              >
                Save Invoice
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VOID INVOICE MODAL */}
      {voidInv && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#1C3550] rounded-lg max-w-md w-full p-6 border border-red-700/60 space-y-4">
            <h3 className="text-base font-bold text-[#F8FAFC]">Void / Cancel Invoice {voidInv.invoiceNo}</h3>
            <p className="text-xs text-[#CBD5E1]">
              Voiding keeps the invoice and audit trail intact while cancelling the payable balance.
            </p>
            <input
              type="text"
              placeholder="Reason for voiding (min 3 chars)"
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              className="w-full bg-[#142B45] border border-[#334B63] rounded-lg px-3 py-2 text-sm text-[#F8FAFC]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVoidInv(null)}
                className="px-4 py-2 rounded-lg text-xs text-[#CBD5E1] hover:bg-[#142B45] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || voidReason.trim().length < 3}
                onClick={() => {
                  const id = voidInv.id;
                  const no = voidInv.invoiceNo;
                  setVoidInv(null);
                  void runAction(async () => {
                    await devApi.voidInvoice(id, voidReason.trim());
                    return `Invoice ${no} voided.`;
                  }, 'Invoice voided.');
                }}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white cursor-pointer"
              >
                Confirm Void
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
