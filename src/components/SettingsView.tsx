import React, { useEffect, useState } from 'react';
import {
  Bell,
  Building2,
  CreditCard,
  Database,
  MessageSquarePlus,
  Save,
  Send,
  Shield,
  Sliders,
} from 'lucide-react';
import { stationApi } from '../api/fuelflowApi';
import type {
  AuthUser,
  ClientRequestApi,
  StationInfo,
  SubscriptionInvoiceApi,
  TenantNotificationApi,
} from '../api/types';

interface SettingsViewProps {
  station: StationInfo | null;
  currentUser: AuthUser;
  canManageBusiness?: boolean;
  onRefresh?: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  station,
  currentUser,
  canManageBusiness = false,
  onRefresh,
}) => {
  // Business / Station Settings state
  const [bizName, setBizName] = useState(station?.name || '');
  const [bizCity, setBizCity] = useState(station?.city || '');
  const [lowStockDefault, setLowStockDefault] = useState(3000);
  const [receiptFooter, setReceiptFooter] = useState('Thank you for fueling with FUELFLOW');
  const [bizSaving, setBizSaving] = useState(false);
  const [bizMsg, setBizMsg] = useState<string | null>(null);
  const [bizErr, setBizErr] = useState<string | null>(null);

  // General Settings state
  const [expenseCategoriesText, setExpenseCategoriesText] = useState('Generator Fuel, Canopy Cleaning, Staff Tea');
  const [showCnic, setShowCnic] = useState(true);
  const [requireCnic, setRequireCnic] = useState(false);
  const [showShiftPref, setShowShiftPref] = useState(true);
  const [allowCsvExport, setAllowCsvExport] = useState(true);
  const [includeAuditSummary, setIncludeAuditSummary] = useState(true);
  const [currencyLabel, setCurrencyLabel] = useState('PKR');
  const [genSaving, setGenSaving] = useState(false);
  const [genMsg, setGenMsg] = useState<string | null>(null);
  const [genErr, setGenErr] = useState<string | null>(null);

  // Client Requests state
  const [requests, setRequests] = useState<ClientRequestApi[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<'FEATURE' | 'SUPPORT' | 'BUG'>('FEATURE');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // SaaS Subscription, Invoices & Notifications state
  const [invoices, setInvoices] = useState<SubscriptionInvoiceApi[]>([]);
  const [notifications, setNotifications] = useState<TenantNotificationApi[]>([]);
  const [payInvoiceId, setPayInvoiceId] = useState('');
  const [payMethod, setPayMethod] = useState<'BANK_TRANSFER' | 'JAZZCASH' | 'EASYPAISA' | 'CASH'>('BANK_TRANSFER');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payMsg, setPayMsg] = useState<string | null>(null);
  const [payErr, setPayErr] = useState<string | null>(null);

  useEffect(() => {
    if (station) {
      setBizName(station.name);
      setBizCity(station.city || '');
    }
  }, [station]);

  useEffect(() => {
    void (async () => {
      try {
        const [cfg, reqs, invs, notes] = await Promise.all([
          stationApi.getConfig(),
          stationApi.listRequests(),
          stationApi.listInvoices().catch(() => [] as SubscriptionInvoiceApi[]),
          stationApi.listNotifications().catch(() => [] as TenantNotificationApi[]),
        ]);
        if (cfg.config?.businessSettings) {
          if (cfg.config.businessSettings.lowStockAlertDefault !== undefined) {
            setLowStockDefault(Number(cfg.config.businessSettings.lowStockAlertDefault));
          }
          if (cfg.config.businessSettings.receiptFooter) {
            setReceiptFooter(cfg.config.businessSettings.receiptFooter);
          }
        }
        if (Array.isArray(cfg.config?.customExpenseCategories) && cfg.config.customExpenseCategories.length > 0) {
          setExpenseCategoriesText(cfg.config.customExpenseCategories.join(', '));
        }
        if (cfg.config?.employeeProfileFields) {
          setShowCnic(cfg.config.employeeProfileFields.showCnic);
          setRequireCnic(cfg.config.employeeProfileFields.requireCnic);
          setShowShiftPref(cfg.config.employeeProfileFields.showShiftPreference);
        }
        if (cfg.config?.reportOptions) {
          setAllowCsvExport(cfg.config.reportOptions.allowCsvExport);
          setIncludeAuditSummary(cfg.config.reportOptions.includeAuditSummary);
          setCurrencyLabel(cfg.config.reportOptions.defaultCurrencyLabel || 'PKR');
        }
        setRequests(reqs);
        setInvoices(invs);
        setNotifications(notes);
        const firstUnpaid = invs.find((i) => i.status === 'UNPAID');
        if (firstUnpaid) setPayInvoiceId(firstUnpaid.id);
      } catch {
        // ignore if unavailable
      }
    })();
  }, []);

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    setBizMsg(null);
    setBizErr(null);
    if (bizName.trim().length < 2) {
      setBizErr('Please enter a valid business / station name.');
      return;
    }
    setBizSaving(true);
    try {
      await stationApi.updateProfile({
        name: bizName.trim(),
        city: bizCity.trim() || null,
        lowStockAlertDefault: Number(lowStockDefault),
        receiptFooter: receiptFooter.trim(),
      });
      await onRefresh?.();
      setBizMsg('Business name and station settings updated.');
    } catch (error) {
      setBizErr(error instanceof Error ? error.message : 'Could not update business settings.');
    } finally {
      setBizSaving(false);
    }
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenMsg(null);
    setGenErr(null);
    setGenSaving(true);
    try {
      await stationApi.updateProfile({
        name: bizName.trim() || station?.name || 'Station',
        customExpenseCategories: expenseCategoriesText
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s.length >= 2),
        employeeProfileFields: {
          showCnic,
          requireCnic,
          showShiftPreference: showShiftPref,
        },
        reportOptions: {
          allowCsvExport,
          includeAuditSummary,
          defaultCurrencyLabel: currencyLabel.trim() || 'PKR',
        },
      });
      await onRefresh?.();
      setGenMsg('General settings saved successfully.');
    } catch (error) {
      setGenErr(error instanceof Error ? error.message : 'Could not save general settings.');
    } finally {
      setGenSaving(false);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    if (title.trim().length < 3 || description.trim().length < 5) {
      setErr('Please enter a short title and description for your request.');
      return;
    }
    setSubmitting(true);
    try {
      await stationApi.createRequest({
        title: title.trim(),
        category,
        description: description.trim(),
      });
      setTitle('');
      setDescription('');
      setMsg('Your request has been sent to the FUELFLOW developer team.');
      const updatedReqs = await stationApi.listRequests();
      setRequests(updatedReqs);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-900/10">
        <h2 className="text-xl font-extrabold text-[#052E23]">Business & General Settings</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Manage your station business name, general operational preferences, and support requests.
        </p>
      </div>

      {/* Business & Station Settings */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 space-y-6">
        <div className="flex items-center space-x-2.5">
          <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-[#052E23]">Business & Station Information</h3>
            <p className="text-xs text-slate-500">
              {canManageBusiness
                ? 'Edit your petrol pump business name, city, and receipt preferences.'
                : 'Station details and system configuration.'}
            </p>
          </div>
        </div>

        {bizMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3 text-xs font-semibold">
            {bizMsg}
          </div>
        )}
        {bizErr && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-3 text-xs font-semibold">
            {bizErr}
          </div>
        )}

        {canManageBusiness ? (
          <form onSubmit={handleSaveBusiness} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Business / Station Name
              </label>
              <input
                type="text"
                value={bizName}
                onChange={(e) => setBizName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#052E23]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">City</label>
              <input
                type="text"
                value={bizCity}
                onChange={(e) => setBizCity(e.target.value)}
                placeholder="e.g. Islamabad"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#052E23]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Default Low-Stock Alert (Litres)
              </label>
              <input
                type="number"
                value={lowStockDefault}
                onChange={(e) => setLowStockDefault(Number(e.target.value))}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#052E23]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Receipt / Report Footer Note
              </label>
              <input
                type="text"
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#052E23]"
              />
            </div>
            <div className="md:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={bizSaving}
                className="bg-gradient-to-r from-[#052E23] to-[#047857] hover:from-[#04241B] hover:to-[#059669] disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-2 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-amber-300" />
                <span>{bizSaving ? 'Saving...' : 'Save Business Settings'}</span>
              </button>
            </div>
          </form>
        ) : null}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm pt-2 border-t border-slate-100">
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
            <p className="text-xs text-slate-400 font-semibold uppercase">Station Code & Currency</p>
            <p className="font-bold text-emerald-700 mt-1">
              {station?.code || currentUser.stationCode} • {station?.currency || 'PKR'}
            </p>
          </div>
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
            <p className="text-xs text-slate-400 font-semibold uppercase">Database Architecture</p>
            <p className="font-bold text-slate-900 mt-1 flex items-center">
              <Database className="w-4 h-4 text-emerald-600 mr-1.5" /> PostgreSQL + Prisma ORM
            </p>
          </div>
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
            <p className="text-xs text-slate-400 font-semibold uppercase">Account Role</p>
            <p className="font-bold text-[#052E23] mt-1 capitalize flex items-center">
              <Shield className="w-4 h-4 mr-1.5 text-emerald-700" /> {currentUser.role}
            </p>
          </div>
        </div>
      </div>

      {/* General Settings (for Station Admins) */}
      {canManageBusiness && (
        <form
          onSubmit={handleSaveGeneral}
          className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 space-y-5"
        >
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#052E23]">General Settings</h3>
              <p className="text-xs text-slate-500">
                Customize expense categories, employee profile fields, and report preferences.
              </p>
            </div>
          </div>

          {genMsg && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3 text-xs font-semibold">
              {genMsg}
            </div>
          )}
          {genErr && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-3 text-xs font-semibold">
              {genErr}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Custom Expense Categories (comma separated)
              </label>
              <input
                type="text"
                value={expenseCategoriesText}
                onChange={(e) => setExpenseCategoriesText(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm text-[#052E23]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Default Currency Label
              </label>
              <input
                type="text"
                value={currencyLabel}
                onChange={(e) => setCurrencyLabel(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#052E23]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs font-semibold text-slate-700 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <label className="flex items-center space-x-2 cursor-pointer">
              <input type="checkbox" checked={showCnic} onChange={(e) => setShowCnic(e.target.checked)} />
              <span>Show Employee CNIC</span>
            </label>
            <label className="flex items-center space-x-2 cursor-pointer">
              <input type="checkbox" checked={requireCnic} onChange={(e) => setRequireCnic(e.target.checked)} />
              <span>Require Employee CNIC</span>
            </label>
            <label className="flex items-center space-x-2 cursor-pointer">
              <input type="checkbox" checked={showShiftPref} onChange={(e) => setShowShiftPref(e.target.checked)} />
              <span>Show Shift Preference</span>
            </label>
            <label className="flex items-center space-x-2 cursor-pointer">
              <input type="checkbox" checked={allowCsvExport} onChange={(e) => setAllowCsvExport(e.target.checked)} />
              <span>Allow CSV Reports Export</span>
            </label>
            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeAuditSummary}
                onChange={(e) => setIncludeAuditSummary(e.target.checked)}
              />
              <span>Include Audit Summary</span>
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={genSaving}
              className="bg-gradient-to-r from-[#052E23] to-[#047857] hover:from-[#04241B] hover:to-[#059669] disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-2 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-amber-300" />
              <span>{genSaving ? 'Saving...' : 'Save General Settings'}</span>
            </button>
          </div>
        </form>
      )}

      {/* SaaS Subscription, Monthly Invoices & Notifications */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#052E23]">Subscription Plan & Billing</h3>
              <p className="text-xs text-slate-500">
                View your active FUELFLOW package, monthly invoices, and submit renewal payments.
              </p>
            </div>
          </div>
          {currentUser.subscription && (
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 self-start sm:self-center">
              {currentUser.subscription.planName} • {currentUser.subscription.status}
            </span>
          )}
        </div>

        {currentUser.subscription && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-slate-400 font-bold uppercase">Monthly Package</p>
              <p className="text-base font-black text-[#052E23] mt-1">
                PKR {currentUser.subscription.monthlyPricePkr.toLocaleString()} / mo
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-slate-400 font-bold uppercase">Valid Until</p>
              <p className="text-base font-black text-[#052E23] mt-1">
                {currentUser.subscription.currentPeriodEnd
                  ? currentUser.subscription.currentPeriodEnd.slice(0, 10)
                  : 'Active'}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-slate-400 font-bold uppercase">User Limit</p>
              <p className="text-base font-black text-[#052E23] mt-1">
                Up to {currentUser.subscription.maxUsers} Staff Accounts
              </p>
            </div>
          </div>
        )}

        {payMsg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3 text-xs font-semibold">{payMsg}</div>}
        {payErr && <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-3 text-xs font-semibold">{payErr}</div>}

        {invoices.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase text-slate-400">Monthly Invoices</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3">Invoice</th>
                    <th className="py-2 px-3">Month & Plan</th>
                    <th className="py-2 px-3">Amount</th>
                    <th className="py-2 px-3">Due Date</th>
                    <th className="py-2 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2.5 px-3 font-bold text-[#052E23]">{inv.invoiceNo}</td>
                      <td className="py-2.5 px-3">{inv.billingMonth} • {inv.plan.name}</td>
                      <td className="py-2.5 px-3 font-bold">PKR {Number(inv.amountPkr).toLocaleString()}</td>
                      <td className="py-2.5 px-3">{inv.dueDate.slice(0, 10)}</td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          inv.status === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : inv.status === 'PENDING_VERIFICATION'
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}>
                          {inv.status.replace('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {canManageBusiness && invoices.some((i) => i.status === 'UNPAID') && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPayMsg(null);
              setPayErr(null);
              if (!payInvoiceId || payRef.trim().length < 2) {
                setPayErr('Select an unpaid invoice and enter your payment reference number.');
                return;
              }
              void (async () => {
                try {
                  await stationApi.submitInvoicePayment({
                    invoiceId: payInvoiceId,
                    paymentMethod: payMethod,
                    referenceNo: payRef.trim(),
                    proofNotes: payNotes.trim() || undefined,
                  });
                  setPayRef('');
                  setPayNotes('');
                  setPayMsg('Payment reference submitted! The FUELFLOW Super Admin will verify it shortly.');
                  const nextInvs = await stationApi.listInvoices();
                  setInvoices(nextInvs);
                } catch (error) {
                  setPayErr(error instanceof Error ? error.message : 'Failed to submit payment.');
                }
              })();
            }}
            className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200"
          >
            <select
              value={payInvoiceId}
              onChange={(e) => setPayInvoiceId(e.target.value)}
              className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold"
            >
              {invoices
                .filter((i) => i.status === 'UNPAID')
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.invoiceNo} (PKR {Number(i.amountPkr).toLocaleString()})
                  </option>
                ))}
            </select>
            <select
              value={payMethod}
              onChange={(e) =>
                setPayMethod(e.target.value as 'BANK_TRANSFER' | 'JAZZCASH' | 'EASYPAISA' | 'CASH')
              }
              className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold"
            >
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="JAZZCASH">JazzCash</option>
              <option value="EASYPAISA">Easypaisa</option>
              <option value="CASH">Cash</option>
            </select>
            <input
              type="text"
              placeholder="Transaction / Slip Ref #"
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="bg-[#052E23] hover:bg-emerald-900 text-white rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
            >
              Submit Payment Proof
            </button>
          </form>
        )}

        {notifications.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <h4 className="text-xs font-bold uppercase text-slate-400 flex items-center space-x-1.5">
              <Bell className="w-3.5 h-3.5 text-amber-500" />
              <span>Account Notifications</span>
            </h4>
            {notifications.slice(0, 5).map((n) => (
              <div
                key={n.id}
                className={`p-3 rounded-xl border text-xs flex justify-between items-start gap-2 ${
                  n.isRead ? 'bg-slate-50 border-slate-200 text-slate-600' : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}
              >
                <div>
                  <p className="font-bold">{n.title}</p>
                  <p className="mt-0.5">{n.message}</p>
                </div>
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => {
                      void stationApi.markNotificationRead(n.id).then(() => {
                        setNotifications((prev) =>
                          prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x))
                        );
                      });
                    }}
                    className="text-[11px] font-bold underline cursor-pointer"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Client Support & Feature Requests */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 space-y-6">
        <div className="flex items-center space-x-2.5">
          <MessageSquarePlus className="w-5 h-5 text-emerald-700" />
          <div>
            <h3 className="text-lg font-bold text-[#052E23]">Support & Feature Requests</h3>
            <p className="text-xs text-slate-500">Request new features or report an issue directly to the software developer.</p>
          </div>
        </div>

        {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3 text-xs font-semibold">{msg}</div>}
        {err && <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-3 text-xs font-semibold">{err}</div>}

        <form onSubmit={handleSubmitRequest} className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Request Title</label>
            <input
              type="text"
              placeholder="e.g. Add monthly WhatsApp summary or custom receipt note"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Type</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as 'FEATURE' | 'SUPPORT' | 'BUG')}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900"
            >
              <option value="FEATURE">New Feature</option>
              <option value="SUPPORT">Support Question</option>
              <option value="BUG">Problem / Bug</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Details</label>
            <textarea
              rows={2}
              placeholder="Describe what you need in simple words..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900"
            />
          </div>
          <div className="md:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="bg-gradient-to-r from-[#052E23] to-[#047857] hover:from-[#04241B] hover:to-[#059669] disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-semibold flex items-center space-x-2 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-amber-300" />
              <span>{submitting ? 'Sending...' : 'Submit Request'}</span>
            </button>
          </div>
        </form>

        {requests.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase text-slate-400">Your Submitted Requests</h4>
            {requests.map((req) => (
              <div key={req.id} className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="text-sm font-bold text-[#052E23]">{req.title}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">{req.category}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{req.description}</p>
                  {req.developerNotes && (
                    <p className="text-xs text-emerald-700 font-medium mt-1">
                      Developer Note: {req.developerNotes}
                      {req.implementedVersion ? ` (v${req.implementedVersion})` : ''}
                    </p>
                  )}
                </div>
                <span className="self-start sm:self-center px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  {req.status.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
