import React, { useState } from 'react';
import { CalendarDays, Printer, RotateCcw, Share2 } from 'lucide-react';
import { shiftsApi } from '../api/fuelflowApi';
import type { ShiftApi } from '../api/types';
import { openWhatsAppShare, printReceiptHtml } from '../utils/printReceipt';

interface ShiftsViewProps {
  shifts: ShiftApi[];
  stationName?: string;
  isAdmin?: boolean;
  canOpen: boolean;
  canClose: boolean;
  onRefresh: () => Promise<void>;
}

export const ShiftsView: React.FC<ShiftsViewProps> = ({
  shifts,
  stationName = 'FUELFLOW Petrol Station',
  isAdmin = false,
  canOpen,
  canClose,
  onRefresh,
}) => {
  const [openingCash, setOpeningCash] = useState(25000);
  const [shiftName, setShiftName] = useState<'MORNING' | 'EVENING' | 'NIGHT'>('MORNING');
  const [closingCashInput, setClosingCashInput] = useState<{ [key: string]: number }>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleOpenNewShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await shiftsApi.open({
        shiftName,
        shiftDate: new Date().toISOString().split('T')[0],
        openingCash,
      });
      setNotice('New shift opened successfully.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open shift.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseShift = async (shiftId: string) => {
    setError(null);
    setNotice(null);
    const closing = closingCashInput[shiftId] ?? 0;
    setSubmitting(true);
    try {
      const closed = await shiftsApi.close(shiftId, closing);
      const diff = Number(closed.shortageOrExcess);
      setNotice(
        `Shift closed! Reconciliation: ${diff >= 0 ? 'Excess/Matched by' : 'Shortage of'} PKR ${Math.abs(diff).toLocaleString()}`
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to close shift.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <h2 className="text-xl font-bold text-gray-900">Shift Management & Cash Reconciliation</h2>
        <p className="text-xs text-gray-500 mt-0.5">Manage cashier shifts, opening cash drawer, and server-verified cash reconciliation.</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-xs font-semibold">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl p-4 text-xs font-semibold">
          {notice}
        </div>
      )}

      {canOpen && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
            <CalendarDays className="w-5 h-5 mr-2 text-blue-600" /> Open New Shift
          </h3>

          <form onSubmit={handleOpenNewShift} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Shift Timing</label>
              <select
                value={shiftName}
                onChange={(e) => setShiftName(e.target.value as 'MORNING' | 'EVENING' | 'NIGHT')}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
              >
                <option value="MORNING">Morning Shift (06:00 - 14:00)</option>
                <option value="EVENING">Evening Shift (14:00 - 22:00)</option>
                <option value="NIGHT">Night Shift (22:00 - 06:00)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Opening Cash Drawer (PKR)</label>
              <input
                type="number"
                value={openingCash}
                onChange={(e) => setOpeningCash(Number(e.target.value))}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-semibold transition shadow-lg shadow-blue-600/30"
              >
                {submitting ? 'Opening...' : 'Start Shift Now'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
        <h3 className="text-lg font-bold text-gray-900 mb-4">Shifts History & Cash Reconciliation</h3>
        {shifts.length === 0 ? (
          <p className="text-sm text-gray-500 py-6 text-center">No shifts recorded yet.</p>
        ) : (
          <div className="space-y-6">
            {shifts.map((shift) => {
              const diff = Number(shift.shortageOrExcess);
              return (
                <div key={shift.id} className="border border-gray-200 rounded-2xl p-6 bg-gray-50/50">
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-gray-200">
                    <div>
                      <div className="flex items-center space-x-3">
                        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${shift.status === 'OPEN' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'}`}>
                          {shift.status} Shift
                        </span>
                        <span className="text-xs text-gray-500 font-medium">{shift.shiftDate.split('T')[0]}</span>
                      </div>
                      <h4 className="text-lg font-black text-gray-900 mt-1">
                        {shift.shiftName} Shift - Cashier: {shift.cashier.fullName}
                      </h4>
                    </div>

                    {shift.status === 'OPEN' && canClose ? (
                      <div className="flex items-center space-x-3 w-full md:w-auto">
                        <input
                          type="number"
                          placeholder="Closing Drawer Cash (PKR)"
                          value={closingCashInput[shift.id] ?? ''}
                          onChange={(e) => setClosingCashInput({ ...closingCashInput, [shift.id]: Number(e.target.value) })}
                          className="bg-white border border-gray-300 rounded-xl px-4 py-2 text-sm font-bold text-gray-900 w-48"
                        />
                        <button
                          disabled={submitting}
                          onClick={() => void handleCloseShift(shift.id)}
                          className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-5 py-2 rounded-xl text-sm font-semibold transition shadow-md shadow-emerald-600/30 whitespace-nowrap"
                        >
                          Close & Reconcile
                        </button>
                      </div>
                    ) : shift.status === 'CLOSED' ? (
                      <div className="text-right">
                        <span className="text-xs text-gray-500">Reconciliation Result:</span>
                        <p className={`text-sm font-black ${diff >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                          {diff >= 0 ? `Excess: +PKR ${diff.toLocaleString()}` : `Shortage: -PKR ${Math.abs(diff).toLocaleString()}`}
                        </p>
                      </div>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-6 gap-4 mt-4 pt-2 text-sm">
                    <div>
                      <p className="text-xs text-gray-400 font-semibold uppercase">Opening Cash</p>
                      <p className="font-bold text-gray-900 mt-1">PKR {Number(shift.openingCash).toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 font-semibold uppercase">Cash Sales</p>
                      <p className="font-bold text-blue-600 mt-1">PKR {Number(shift.cashSales).toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 font-semibold uppercase">Credit Sales</p>
                      <p className="font-bold text-gray-900 mt-1">PKR {Number(shift.creditSales).toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 font-semibold uppercase">Expenses Deducted</p>
                      <p className="font-bold text-amber-600 mt-1">PKR {Number(shift.expensesTotal).toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 font-semibold uppercase">Expected Cash</p>
                      <p className="font-bold text-emerald-700 mt-1">PKR {Number(shift.expectedCash).toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 font-semibold uppercase">Closing Cash</p>
                      <p className="font-bold text-gray-900 mt-1">
                        {shift.status === 'CLOSED' ? `PKR ${Number(shift.closingCash).toLocaleString()}` : 'Pending'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-gray-200/70 flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        printReceiptHtml({
                          title: `${shift.shiftName} Shift Closing Slip`,
                          stationName,
                          subtitle: `${new Date(shift.shiftDate).toLocaleDateString()} • Cashier: ${shift.cashier.fullName}`,
                          rows: [
                            { label: 'Status', value: shift.status },
                            { label: 'Opening Cash', value: `PKR ${Number(shift.openingCash).toLocaleString()}` },
                            { label: 'Cash Sales', value: `PKR ${Number(shift.cashSales).toLocaleString()}` },
                            { label: 'Credit Sales', value: `PKR ${Number(shift.creditSales).toLocaleString()}` },
                            { label: 'Cash Collections', value: `PKR ${Number(shift.cashCollections).toLocaleString()}` },
                            { label: 'Expenses Deducted', value: `PKR ${Number(shift.expensesTotal).toLocaleString()}` },
                            { label: 'Expected Cash', value: `PKR ${Number(shift.expectedCash).toLocaleString()}`, bold: true },
                            {
                              label: 'Closing Cash',
                              value: shift.status === 'CLOSED' ? `PKR ${Number(shift.closingCash).toLocaleString()}` : 'Open',
                              bold: true,
                            },
                          ],
                        })
                      }
                      className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-900/15 text-xs font-bold text-[#052E23] cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Print Shift Slip</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openWhatsAppShare(
                          `*${stationName} — ${shift.shiftName} Shift Summary*\n` +
                            `Date: ${new Date(shift.shiftDate).toLocaleDateString()}\n` +
                            `Cashier: ${shift.cashier.fullName}\n` +
                            `Cash Sales: PKR ${Number(shift.cashSales).toLocaleString()}\n` +
                            `Credit Sales: PKR ${Number(shift.creditSales).toLocaleString()}\n` +
                            `Expenses: PKR ${Number(shift.expensesTotal).toLocaleString()}\n` +
                            `Expected Cash: PKR ${Number(shift.expectedCash).toLocaleString()}\n` +
                            `Status: ${shift.status}`
                        )
                      }
                      className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share on WhatsApp</span>
                    </button>

                    {isAdmin && shift.status === 'CLOSED' && (
                      <button
                        type="button"
                        onClick={() => {
                          const reason = window.prompt('Enter reason to re-open this closed shift:');
                          if (!reason || reason.trim().length < 3) return;
                          void (async () => {
                            try {
                              setError(null);
                              await shiftsApi.reopen(shift.id, reason.trim());
                              setNotice(`${shift.shiftName} shift re-opened by Station Admin.`);
                              await onRefresh();
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Could not re-open shift.');
                            }
                          })();
                        }}
                        className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-xs font-bold text-amber-900 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Re-open Shift</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
