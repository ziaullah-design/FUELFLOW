import React, { useEffect, useState } from 'react';
import { Receipt, Plus, RotateCcw, Edit3 } from 'lucide-react';
import { salesApi } from '../api/fuelflowApi';
import type { CustomerApi, NozzleApi, SaleRecordApi, ShiftApi } from '../api/types';

interface SalesViewProps {
  nozzles: NozzleApi[];
  sales: SaleRecordApi[];
  shifts: ShiftApi[];
  customers: CustomerApi[];
  isAdmin?: boolean;
  canCreate: boolean;
  onRefresh: () => Promise<void>;
}

export const SalesView: React.FC<SalesViewProps> = ({
  nozzles,
  sales,
  shifts,
  customers,
  isAdmin = false,
  canCreate,
  onRefresh,
}) => {
  const openShift = shifts.find((s) => s.status === 'OPEN');
  const [nozzleId, setNozzleId] = useState(nozzles[0]?.id || '');
  const selectedNozzle = nozzles.find((n) => n.id === (nozzleId || nozzles[0]?.id));

  const [openingReading, setOpeningReading] = useState(
    selectedNozzle ? Number(selectedNozzle.currentReading) : 0
  );
  const [closingReading, setClosingReading] = useState(
    selectedNozzle ? Number(selectedNozzle.currentReading) + 100 : 100
  );
  const [testLitres, setTestLitres] = useState(0);
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'CREDIT'>('CASH');
  const [customerId, setCustomerId] = useState(customers[0]?.id || '');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Edit sale modal state (available to all employees)
  const [editTarget, setEditTarget] = useState<SaleRecordApi | null>(null);
  const [editClosing, setEditClosing] = useState(0);
  const [editTestLitres, setEditTestLitres] = useState(0);
  const [editMode, setEditMode] = useState<'CASH' | 'CREDIT'>('CASH');
  const [editCustomerId, setEditCustomerId] = useState('');
  const [editReason, setEditReason] = useState('');

  useEffect(() => {
    if (selectedNozzle) {
      const current = Number(selectedNozzle.currentReading);
      setOpeningReading(current);
      setClosingReading(current + 100);
    }
  }, [selectedNozzle?.id, selectedNozzle?.currentReading]);

  const handleNozzleChange = (nid: string) => {
    setNozzleId(nid);
    const n = nozzles.find((item) => item.id === nid);
    if (n) {
      const current = Number(n.currentReading);
      setOpeningReading(current);
      setClosingReading(current + 100);
    }
  };

  const previewLitres = Math.max(0, closingReading - openingReading - Math.max(0, testLitres));
  const rate = selectedNozzle ? Number(selectedNozzle.pricePerLitre) : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!openShift) {
      setError('Please open an active shift before recording meter readings.');
      return;
    }
    const targetNozzleId = nozzleId || nozzles[0]?.id || '';
    if (!targetNozzleId) {
      setError('Please configure at least one active nozzle.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await salesApi.record({
        shiftId: openShift.id,
        nozzleId: targetNozzleId,
        readingDate: new Date().toISOString().split('T')[0],
        openingReading,
        closingReading,
        testLitres,
        paymentMode,
        customerId: paymentMode === 'CREDIT' ? customerId || customers[0]?.id : undefined,
      });
      setNotice(
        `Sale recorded: ${Number(res.sale?.litres ?? 0).toLocaleString()} L • PKR ${Number(res.sale?.totalAmount ?? 0).toLocaleString()}`
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record meter reading.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <h2 className="text-xl font-bold text-gray-900">Daily Sales & Meter Readings</h2>
        <p className="text-xs text-gray-500 mt-0.5">Record opening and closing meter readings; totals and stock deductions are verified by PostgreSQL.</p>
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

      {canCreate && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
            <Receipt className="w-5 h-5 mr-2 text-blue-600" /> New Meter Reading Entry
          </h3>

          {!openShift ? (
            <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-4">
              No active open shift found. Open a shift in Shift Management before recording sales.
            </p>
          ) : nozzles.length === 0 ? (
            <p className="text-sm text-gray-500 py-4">No nozzles configured yet.</p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Select Nozzle</label>
                  <select
                    value={nozzleId || nozzles[0]?.id || ''}
                    onChange={(e) => handleNozzleChange(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                  >
                    {nozzles.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name} ({n.fuelProduct.name} • {n.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Opening Meter Reading</label>
                  <input
                    type="number"
                    step="0.001"
                    value={openingReading}
                    onChange={(e) => setOpeningReading(Number(e.target.value))}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Closing Meter Reading</label>
                  <input
                    type="number"
                    step="0.001"
                    value={closingReading}
                    onChange={(e) => setClosingReading(Number(e.target.value))}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Testing Litres</label>
                  <input
                    type="number"
                    step="0.001"
                    value={testLitres}
                    onChange={(e) => setTestLitres(Number(e.target.value))}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Server Price / Litre (PKR)</label>
                  <input
                    type="text"
                    disabled
                    value={`PKR ${rate.toFixed(2)}`}
                    className="w-full bg-gray-100 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-700 cursor-not-allowed"
                  />
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col justify-center">
                  <span className="text-[11px] font-bold text-blue-600 uppercase">Preview Net Volume</span>
                  <span className="text-xl font-black text-blue-900">{previewLitres.toLocaleString()} Litres</span>
                  <span className="text-sm font-extrabold text-blue-700 mt-0.5">
                    PKR {(previewLitres * rate).toLocaleString()}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Payment Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as 'CASH' | 'CREDIT')}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                  >
                    <option value="CASH">Cash Sale</option>
                    <option value="CREDIT">Credit Sale (Fleet Account)</option>
                  </select>
                </div>

                {paymentMode === 'CREDIT' && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Credit Customer</label>
                    <select
                      value={customerId || customers[0]?.id || ''}
                      onChange={(e) => setCustomerId(e.target.value)}
                      className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                    >
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.vehicleNumber})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-4 border-t border-gray-100">
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-8 py-3 rounded-xl text-sm font-semibold transition shadow-lg shadow-blue-600/30 flex items-center space-x-2"
                >
                  <Plus className="w-4 h-4" />
                  <span>{submitting ? 'Saving...' : 'Save & Deduct Tank Stock'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
        <h3 className="text-lg font-bold text-gray-900 mb-4">Meter Readings Log</h3>
        {sales.length === 0 ? (
          <p className="text-sm text-gray-500 py-6 text-center">No meter readings recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Date & Shift</th>
                  <th className="py-3 px-4">Nozzle</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4">Opening → Closing</th>
                  <th className="py-3 px-4">Sold Litres</th>
                  <th className="py-3 px-4">Rate</th>
                  <th className="py-3 px-4">Total Amount (PKR)</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sales.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50">
                    <td className="py-3 px-4">
                      <p className="font-bold text-gray-900">{r.readingDate.split('T')[0]}</p>
                      <p className="text-xs text-gray-400">{r.shift.shiftName}</p>
                      {r.sale?.editedByName && (
                        <p className="text-[11px] text-gray-400 italic mt-0.5">
                          Edited by {r.sale.editedByName} (@{r.sale.editedByUsername})
                          {r.sale.editReason ? ` • ${r.sale.editReason}` : ''}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 font-semibold text-gray-900">{r.nozzle.name}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                          r.sale?.paymentMode === 'CREDIT'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {r.sale?.paymentMode || 'CASH'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs">
                      {Number(r.openingReading).toLocaleString()} → {Number(r.closingReading).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-blue-600">{Number(r.soldLitres).toLocaleString()} L</td>
                    <td className="py-3 px-4">PKR {Number(r.sale?.pricePerLitre ?? 0).toFixed(2)}</td>
                    <td className="py-3 px-4 font-black text-gray-900">
                      PKR {Number(r.sale?.totalAmount ?? 0).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {r.sale?.id && (
                        <div className="inline-flex items-center space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditTarget(r);
                              setEditClosing(Number(r.closingReading));
                              setEditTestLitres(Number(r.testLitres));
                              setEditMode(r.sale?.paymentMode === 'CREDIT' ? 'CREDIT' : 'CASH');
                              setEditCustomerId(r.sale?.customerId || customers[0]?.id || '');
                              setEditReason('');
                            }}
                            className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-[#052E23] text-xs font-bold cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                const reason = window.prompt('Enter reason to reverse this mistaken fuel sale:');
                                if (!reason || reason.trim().length < 3) return;
                                void (async () => {
                                  try {
                                    setError(null);
                                    const res = await salesApi.voidSale(r.sale!.id, reason.trim());
                                    setNotice(res.message);
                                    await onRefresh();
                                  } catch (err) {
                                    setError(err instanceof Error ? err.message : 'Failed to reverse sale.');
                                  }
                                })();
                              }}
                              className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reverse</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editTarget && editTarget.sale && (
        <div className="fixed inset-0 bg-[#052E23]/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-emerald-900/10 space-y-4">
            <h3 className="text-lg font-extrabold text-[#052E23]">Edit Fuel Sale</h3>
            <p className="text-xs text-slate-500">
              {editTarget.nozzle.name} • Opening Meter: <strong>{editTarget.openingReading}</strong>
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Closing Meter</label>
                <input
                  type="number"
                  value={editClosing}
                  onChange={(e) => setEditClosing(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Test Litres</label>
                <input
                  type="number"
                  value={editTestLitres}
                  onChange={(e) => setEditTestLitres(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Payment Mode</label>
              <select
                value={editMode}
                onChange={(e) => setEditMode(e.target.value as 'CASH' | 'CREDIT')}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-semibold"
              >
                <option value="CASH">Cash Sale</option>
                <option value="CREDIT">Credit Sale (Fleet)</option>
              </select>
            </div>
            {editMode === 'CREDIT' && (
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Fleet Customer</label>
                <select
                  value={editCustomerId}
                  onChange={(e) => setEditCustomerId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.vehicleNumber})</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Edit Reason</label>
              <input
                type="text"
                placeholder="e.g. Wrong closing meter entered"
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={editReason.trim().length < 2}
                onClick={() => {
                  void (async () => {
                    try {
                      setError(null);
                      await salesApi.editSale(editTarget.sale!.id, {
                        closingReading: editClosing,
                        testLitres: editTestLitres,
                        paymentMode: editMode,
                        customerId: editMode === 'CREDIT' ? editCustomerId : null,
                        reason: editReason.trim(),
                      });
                      setNotice('Fuel sale updated and stamped with your username.');
                      setEditTarget(null);
                      await onRefresh();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Failed to edit sale.');
                    }
                  })();
                }}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#052E23] hover:bg-emerald-900 disabled:opacity-50 text-white cursor-pointer"
              >
                Save Correction
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
