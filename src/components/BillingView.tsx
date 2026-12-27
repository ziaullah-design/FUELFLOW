import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Mail,
  Phone,
  ReceiptText,
} from 'lucide-react';
import { stationApi } from '../api/fuelflowApi';
import type { StationBillingOverviewApi } from '../api/types';

interface BillingViewProps {
  canManageBilling: boolean;
  onRefresh?: () => Promise<void>;
}

export const BillingView: React.FC<BillingViewProps> = ({ canManageBilling, onRefresh }) => {
  const [data, setData] = useState<StationBillingOverviewApi | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'BANK_TRANSFER' | 'JAZZCASH' | 'EASYPAISA' | 'CASH'>('BANK_TRANSFER');
  const [referenceNo, setReferenceNo] = useState('');
  const [proofNotes, setProofNotes] = useState('');

  const loadBilling = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const overview = await stationApi.getBillingOverview();
      setData(overview);
      const firstPayable = overview.invoices.find((i) => i.status === 'UNPAID' || i.status === 'OVERDUE');
      setSelectedInvoiceId((prev) => prev || firstPayable?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load billing information.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  const handleDownloadPdf = async (invoiceId: string, invoiceNo: string) => {
    setError(null);
    setBusy(true);
    try {
      await stationApi.downloadInvoicePdf(invoiceId, invoiceNo);
      setNotice(`Downloaded ${invoiceNo}.pdf`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not download PDF.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoiceId || !referenceNo.trim()) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await stationApi.submitInvoicePayment({
        invoiceId: selectedInvoiceId,
        paymentMethod,
        referenceNo: referenceNo.trim(),
        proofNotes: proofNotes.trim() || undefined,
      });
      setReferenceNo('');
      setProofNotes('');
      setNotice('Payment reference submitted for verification. Billing status will update once confirmed.');
      await loadBilling();
      if (onRefresh) await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit payment reference.');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-6 text-sm text-slate-600">
        Loading subscription &amp; billing details...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-5 text-sm">
        {error || 'Billing details unavailable.'}
      </div>
    );
  }

  const sub = data.subscription;
  const invoices = data.invoices || [];
  const paymentHistory = data.paymentHistory || [];
  const overdueInvoices = invoices.filter((i) => i.status === 'OVERDUE');
  const unpaidInvoices = invoices.filter((i) => i.status === 'UNPAID');
  const payableInvoices = [...overdueInvoices, ...unpaidInvoices];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0B1F3A] flex items-center space-x-2">
            <ReceiptText className="w-5 h-5 text-[#1677F2]" />
            <span>Billing &amp; Subscription</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            View your FUELFLOW subscription plan, monthly invoices, PDF receipts, and payment instructions.
          </p>
        </div>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs font-semibold flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs font-semibold flex items-center space-x-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Overdue / New Invoice Notification Banner */}
      {overdueInvoices.length > 0 ? (
        <div className="bg-rose-50 border border-rose-300 text-rose-950 rounded-xl p-4 flex items-start space-x-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold text-sm">
              Action Required: {overdueInvoices.length} Overdue Invoice(s)
            </p>
            <p>
              Please settle invoice{' '}
              <strong>{overdueInvoices.map((i) => i.invoiceNo).join(', ')}</strong> using the payment instructions below to avoid service interruption.
            </p>
          </div>
        </div>
      ) : unpaidInvoices.length > 0 ? (
        <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-xl p-4 flex items-start space-x-3">
          <FileText className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold text-sm">
              New Monthly Invoice Available ({unpaidInvoices[0]!.invoiceNo})
            </p>
            <p>
              Amount due: <strong>PKR {Number(unpaidInvoices[0]!.amountPkr).toLocaleString()}</strong> • Due by{' '}
              <strong>{unpaidInvoices[0]!.dueDate.slice(0, 10)}</strong>.
            </p>
          </div>
        </div>
      ) : null}

      {/* Subscription Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-slate-500">Current Plan</p>
          <p className="text-lg font-bold text-[#0B1F3A] mt-1">{sub.planName}</p>
          <p className="text-xs text-slate-500 mt-0.5">
            {sub.billingCycle || 'MONTHLY'} • Up to {sub.maxUsers} users
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-slate-500">Monthly Price</p>
          <p className="text-lg font-bold text-[#0B1F3A] mt-1">
            PKR {Number(sub.monthlyPricePkr).toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">Managed by FUELFLOW Billing</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-slate-500">Billing Status</p>
          <p className="mt-1.5">
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                sub.status === 'ACTIVE'
                  ? 'bg-emerald-100 text-emerald-800'
                  : sub.status === 'SUSPENDED'
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-amber-100 text-amber-800'
              }`}
            >
              {sub.status}
            </span>
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-slate-500">Upcoming Billing Date</p>
          <p className="text-lg font-bold text-[#0B1F3A] mt-1">
            {(sub.nextBillingDate || sub.currentPeriodEnd || '').slice(0, 10) || '—'}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {sub.daysRemaining !== null ? `${sub.daysRemaining} day(s) remaining` : 'Auto-billed'}
          </p>
        </div>
      </div>

      {/* Payment Instructions & Submit Payment Reference */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-[#0B1F3A]">Payment Instructions &amp; Billing Support</h3>
          <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
            {data.billingSettings.paymentInstructions}
          </p>
          <div className="flex flex-wrap gap-4 text-xs text-slate-600 pt-1">
            {data.billingSettings.supportEmail && (
              <span className="inline-flex items-center space-x-1.5">
                <Mail className="w-3.5 h-3.5 text-[#1677F2]" />
                <span>{data.billingSettings.supportEmail}</span>
              </span>
            )}
            {data.billingSettings.supportPhone && (
              <span className="inline-flex items-center space-x-1.5">
                <Phone className="w-3.5 h-3.5 text-[#1677F2]" />
                <span>{data.billingSettings.supportPhone}</span>
              </span>
            )}
          </div>
        </div>

        {canManageBilling && payableInvoices.length > 0 && (
          <form
            onSubmit={(e) => void handleSubmitPayment(e)}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3"
          >
            <h3 className="text-sm font-bold text-[#0B1F3A] flex items-center space-x-2">
              <CreditCard className="w-4 h-4 text-[#1677F2]" />
              <span>Submit Payment Reference</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={selectedInvoiceId}
                onChange={(e) => setSelectedInvoiceId(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold"
              >
                {payableInvoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoiceNo} — PKR {Number(inv.amountPkr).toLocaleString()} ({inv.status})
                  </option>
                ))}
              </select>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as 'BANK_TRANSFER' | 'JAZZCASH' | 'EASYPAISA' | 'CASH')
                }
                className="border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold"
              >
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="JAZZCASH">JazzCash</option>
                <option value="EASYPAISA">EasyPaisa</option>
                <option value="CASH">Cash</option>
              </select>
            </div>
            <input
              type="text"
              required
              placeholder="Transaction / Reference Number"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Optional notes (bank branch, sender name)"
              value={proofNotes}
              onChange={(e) => setProofNotes(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={busy || !selectedInvoiceId || !referenceNo.trim()}
              className="bg-[#1677F2] hover:bg-[#0F62D1] disabled:opacity-50 text-white px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              {busy ? 'Submitting...' : 'Submit Payment for Verification'}
            </button>
          </form>
        )}
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-[#0B1F3A]">Invoices</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Billing Period</th>
                <th className="py-3 px-4">Issue Date</th>
                <th className="py-3 px-4">Due Date</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    No invoices have been issued yet.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-bold text-[#0B1F3A]">{inv.invoiceNo}</td>
                    <td className="py-3 px-4 text-slate-600">{inv.billingMonth}</td>
                    <td className="py-3 px-4 text-slate-600">
                      {(inv.issueDate || inv.dueDate).slice(0, 10)}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{inv.dueDate.slice(0, 10)}</td>
                    <td className="py-3 px-4 font-bold text-[#0B1F3A]">
                      PKR {Number(inv.amountPkr).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          inv.status === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : inv.status === 'OVERDUE'
                              ? 'bg-rose-100 text-rose-800'
                              : inv.status === 'VOID'
                                ? 'bg-slate-200 text-slate-700'
                                : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {inv.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDownloadPdf(inv.id, inv.invoiceNo)}
                        className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-[#0B1F3A] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download PDF</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment History */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-[#0B1F3A]">Payment History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Invoice</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4">Reference</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paymentHistory.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    No payments recorded yet.
                  </td>
                </tr>
              ) : (
                paymentHistory.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 text-slate-600">{p.createdAt.slice(0, 10)}</td>
                    <td className="py-3 px-4 font-semibold text-[#0B1F3A]">{p.invoice.invoiceNo}</td>
                    <td className="py-3 px-4 text-slate-600">{p.paymentMethod.replace('_', ' ')}</td>
                    <td className="py-3 px-4 text-slate-600">{p.referenceNo}</td>
                    <td className="py-3 px-4 font-bold text-[#0B1F3A]">
                      PKR {Number(p.amountPkr).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          p.status === 'VERIFIED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : p.status === 'REJECTED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
