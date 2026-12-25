import React, { useState } from 'react';
import { Users, Plus, CreditCard, Printer, Share2, RotateCcw, Edit3 } from 'lucide-react';
import { creditApi } from '../api/fuelflowApi';
import type { CreditTxApi, CustomerApi } from '../api/types';
import { openWhatsAppShare, printReceiptHtml } from '../utils/printReceipt';

interface CreditViewProps {
  customers: CustomerApi[];
  creditTxs: CreditTxApi[];
  stationName?: string;
  isAdmin?: boolean;
  canManageCustomers: boolean;
  canRecordPayment: boolean;
  onRefresh: () => Promise<void>;
}

export const CreditView: React.FC<CreditViewProps> = ({
  customers,
  creditTxs,
  stationName = 'FUELFLOW Petrol Station',
  isAdmin = false,
  canManageCustomers,
  canRecordPayment,
  onRefresh,
}) => {
  const [selectedCustId, setSelectedCustId] = useState(customers[0]?.id || '');
  const [payAmount, setPayAmount] = useState(10000);
  const [refNo, setRefNo] = useState('REC-' + Math.floor(1000 + Math.random() * 9000));
  const [notes, setNotes] = useState('Cash collection');

  const [editTx, setEditTx] = useState<CreditTxApi | null>(null);
  const [editTxAmt, setEditTxAmt] = useState(0);
  const [editTxRef, setEditTxRef] = useState('');
  const [editTxNotes, setEditTxNotes] = useState('');
  const [editTxReason, setEditTxReason] = useState('');

  const [newCustName, setNewCustName] = useState('');
  const [newCompany, setNewCompany] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newVehicle, setNewVehicle] = useState('');
  const [newLimit, setNewLimit] = useState(300000);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const targetCustId = selectedCustId || customers[0]?.id || '';
    if (!targetCustId || payAmount <= 0) {
      setError('Please select a customer and enter a valid payment amount.');
      return;
    }

    setSubmitting(true);
    try {
      await creditApi.recordCollection({
        customerId: targetCustId,
        amount: payAmount,
        txDate: new Date().toISOString().split('T')[0],
        referenceNo: refNo,
        notes,
      });
      setRefNo('REC-' + Math.floor(1000 + Math.random() * 9000));
      setNotice('Credit payment recorded and customer balance reduced.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record credit payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!newCustName.trim()) {
      setError('Please enter customer name.');
      return;
    }

    setSubmitting(true);
    try {
      await creditApi.createCustomer({
        name: newCustName.trim(),
        company: newCompany.trim() || newCustName.trim(),
        phone: newPhone.trim(),
        vehicleNumber: newVehicle.trim(),
        creditLimit: newLimit,
      });
      setNewCustName('');
      setNewCompany('');
      setNewPhone('');
      setNewVehicle('');
      setNotice('New credit customer account created.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create customer.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100">
        <h2 className="text-xl font-bold text-gray-900">Customer Credit Ledger & Fleet Accounts</h2>
        <p className="text-xs text-gray-500 mt-0.5">Manage credit accounts, credit limits, fleet vehicles, and incoming payments.</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-xs font-semibold">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-green-50 border border-green-200 text-green-800 rounded-xl p-4 text-xs font-semibold">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {canRecordPayment && (
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
              <CreditCard className="w-5 h-5 mr-2 text-blue-600" /> Record Credit Payment Received
            </h3>

            {customers.length === 0 ? (
              <p className="text-sm text-gray-500">No credit customers created yet.</p>
            ) : (
              <form onSubmit={handlePaymentSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Customer Account</label>
                  <select
                    value={selectedCustId || customers[0]?.id || ''}
                    onChange={(e) => setSelectedCustId(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (Owes: PKR {Number(c.currentBalance).toLocaleString()})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Payment Amount (PKR)</label>
                  <input
                    type="number"
                    value={payAmount}
                    onChange={(e) => setPayAmount(Number(e.target.value))}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Receipt / Ref No</label>
                  <input
                    type="text"
                    value={refNo}
                    onChange={(e) => setRefNo(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Notes</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white py-3 rounded-xl text-sm font-semibold transition shadow-sm shadow-blue-600/30 flex items-center justify-center space-x-2"
                >
                  <Plus className="w-4 h-4" />
                  <span>{submitting ? 'Posting...' : 'Post Payment & Reduce Balance'}</span>
                </button>
              </form>
            )}
          </div>
        )}

        {canManageCustomers && (
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
              <Users className="w-5 h-5 mr-2 text-blue-600" /> Add New Credit Customer
            </h3>

            <form onSubmit={handleCustomerSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Customer / Fleet Name</label>
                <input
                  type="text"
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Company</label>
                <input
                  type="text"
                  value={newCompany}
                  onChange={(e) => setNewCompany(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Phone</label>
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Vehicle Number</label>
                  <input
                    type="text"
                    value={newVehicle}
                    onChange={(e) => setNewVehicle(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Credit Limit (PKR)</label>
                <input
                  type="number"
                  value={newLimit}
                  onChange={(e) => setNewLimit(Number(e.target.value))}
                  className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-[#2878D0] hover:bg-[#1E63B0] disabled:opacity-60 text-white py-3 rounded-xl text-sm font-semibold transition shadow-sm shadow-emerald-600/30 flex items-center justify-center space-x-2"
              >
                <Plus className="w-4 h-4" />
                <span>Create Credit Account</span>
              </button>
            </form>
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-100">
        <h3 className="text-lg font-bold text-gray-900 mb-4">Active Credit Accounts Balance Ledger</h3>
        {customers.length === 0 ? (
          <p className="text-sm text-gray-500 py-6 text-center">No customer credit accounts found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Customer Name</th>
                  <th className="py-3 px-4">Phone / Vehicle</th>
                  <th className="py-3 px-4">Credit Limit</th>
                  <th className="py-3 px-4">Current Outstanding</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Slip / WhatsApp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {customers.map((c) => {
                  const bal = Number(c.currentBalance);
                  const limit = Number(c.creditLimit);
                  const isOverLimit = bal > limit;
                  return (
                    <tr key={c.id} className="hover:bg-gray-50">
                      <td className="py-3 px-4 font-bold text-gray-900">{c.name}</td>
                      <td className="py-3 px-4">
                        <p className="text-xs text-gray-900">{c.phone}</p>
                        <p className="text-[11px] text-gray-400 font-mono">{c.vehicleNumber}</p>
                      </td>
                      <td className="py-3 px-4">PKR {limit.toLocaleString()}</td>
                      <td className="py-3 px-4 font-bold text-rose-600">PKR {bal.toLocaleString()}</td>
                      <td className="py-3 px-4">
                        {isOverLimit ? (
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 animate-pulse">Over Limit</span>
                        ) : (
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200">Normal</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center space-x-2">
                          <button
                            type="button"
                            onClick={() =>
                              printReceiptHtml({
                                title: 'Customer Credit Statement',
                                stationName,
                                subtitle: `${c.name} (${c.vehicleNumber})`,
                                rows: [
                                  { label: 'Company', value: c.company },
                                  { label: 'Phone', value: c.phone },
                                  { label: 'Credit Limit', value: `PKR ${limit.toLocaleString()}` },
                                  { label: 'Outstanding Balance', value: `PKR ${bal.toLocaleString()}`, bold: true },
                                ],
                              })
                            }
                            className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-[#142B45] text-xs font-bold cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Print</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openWhatsAppShare(
                                `Assalam-o-Alaikum ${c.name},\n` +
                                  `Your current outstanding balance at *${stationName}* (${c.vehicleNumber}) is *PKR ${bal.toLocaleString()}*.\n` +
                                  `Credit Limit: PKR ${limit.toLocaleString()}.\n` +
                                  `Thank you!`
                              )
                            }
                            className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-[#2878D0] hover:bg-[#1E63B0] text-white text-xs font-bold cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-100">
        <h3 className="text-lg font-bold text-gray-900 mb-4">Credit Transactions Ledger</h3>
        {creditTxs.length === 0 ? (
          <p className="text-sm text-gray-500 py-6 text-center">No credit transactions recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Date & Ref</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Amount (PKR)</th>
                  <th className="py-3 px-4">Balance After</th>
                  <th className="py-3 px-4">Notes</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {creditTxs.map((tx) => {
                  const isPayment = tx.type === 'PAYMENT_RECEIVED';
                  return (
                    <tr key={tx.id} className="hover:bg-gray-50">
                      <td className="py-3 px-4">
                        <p className="font-bold text-gray-900">{tx.txDate.split('T')[0]}</p>
                        <p className="text-xs text-gray-400 font-mono">{tx.referenceNo}</p>
                        {tx.editedByName && (
                          <p className="text-[11px] text-gray-400 italic mt-0.5">
                            Edited by {tx.editedByName} (@{tx.editedByUsername})
                            {tx.editReason ? ` • ${tx.editReason}` : ''}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-gray-900">{tx.customer.name}</td>
                      <td className="py-3 px-4">
                        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${isPayment ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-amber-100 text-amber-800'}`}>
                          {tx.type}
                        </span>
                      </td>
                      <td className={`py-3 px-4 font-bold ${isPayment ? 'text-green-600' : 'text-rose-600'}`}>
                        {isPayment ? '-' : '+'}PKR {Number(tx.amount).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-bold text-gray-900">PKR {Number(tx.balanceAfter).toLocaleString()}</td>
                      <td className="py-3 px-4 text-xs text-gray-500">{tx.notes || '—'}</td>
                      <td className="py-3 px-4 text-right">
                        {isPayment && (
                          <div className="inline-flex items-center space-x-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditTx(tx);
                                setEditTxAmt(Number(tx.amount));
                                setEditTxRef(tx.referenceNo);
                                setEditTxNotes(tx.notes || '');
                                setEditTxReason('');
                              }}
                              className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-[#142B45] text-xs font-bold cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  const reason = window.prompt('Enter reason to reverse this credit payment receipt:');
                                  if (!reason || reason.trim().length < 3) return;
                                  void (async () => {
                                    try {
                                      setError(null);
                                      const res = await creditApi.voidCollection(tx.id, reason.trim());
                                      setNotice(res.message);
                                      await onRefresh();
                                    } catch (err) {
                                      setError(err instanceof Error ? err.message : 'Failed to reverse receipt.');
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
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editTx && (
        <div className="fixed inset-0 bg-[#142B45]/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full p-6 shadow-md border border-[#E2E8F0] space-y-4">
            <h3 className="text-lg font-extrabold text-[#142B45]">Edit Credit Payment Receipt</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Amount (PKR)</label>
                <input
                  type="number"
                  value={editTxAmt}
                  onChange={(e) => setEditTxAmt(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Receipt / Ref No</label>
                <input
                  type="text"
                  value={editTxRef}
                  onChange={(e) => setEditTxRef(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Notes</label>
              <input
                type="text"
                value={editTxNotes}
                onChange={(e) => setEditTxNotes(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Edit Reason</label>
              <input
                type="text"
                placeholder="e.g. Wrong receipt amount"
                value={editTxReason}
                onChange={(e) => setEditTxReason(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setEditTx(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={editTxReason.trim().length < 2 || editTxAmt <= 0}
                onClick={() => {
                  void (async () => {
                    try {
                      setError(null);
                      await creditApi.editCollection(editTx.id, {
                        amount: editTxAmt,
                        referenceNo: editTxRef.trim(),
                        notes: editTxNotes.trim() || null,
                        reason: editTxReason.trim(),
                      });
                      setNotice('Credit receipt updated and stamped with your username.');
                      setEditTx(null);
                      await onRefresh();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Failed to edit receipt.');
                    }
                  })();
                }}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#142B45] hover:bg-[#1C3550] disabled:opacity-50 text-white cursor-pointer"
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
