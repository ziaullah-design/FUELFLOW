import React, { useState } from 'react';
import { WalletCards, Plus, RotateCcw, Edit3 } from 'lucide-react';
import { expensesApi } from '../api/fuelflowApi';
import type { ExpenseApi } from '../api/types';

interface ExpensesViewProps {
  expenses: ExpenseApi[];
  isAdmin?: boolean;
  canCreate: boolean;
  onRefresh: () => Promise<void>;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  expenses,
  isAdmin = false,
  canCreate,
  onRefresh,
}) => {
  const [category, setCategory] = useState<'UTILITIES' | 'MAINTENANCE' | 'SALARY' | 'TRANSPORT' | 'OTHER'>('UTILITIES');
  const [amount, setAmount] = useState(1500);
  const [paidTo, setPaidTo] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editExp, setEditExp] = useState<ExpenseApi | null>(null);
  const [editCat, setEditCat] = useState<ExpenseApi['category']>('UTILITIES');
  const [editAmt, setEditAmt] = useState(0);
  const [editPaidTo, setEditPaidTo] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editReason, setEditReason] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!paidTo.trim() || amount <= 0) {
      setError('Please enter a valid payee and positive amount.');
      return;
    }

    setSubmitting(true);
    try {
      await expensesApi.create({
        expenseDate: new Date().toISOString().split('T')[0],
        category,
        amount,
        paidTo: paidTo.trim(),
        notes: notes.trim() || undefined,
      });
      setPaidTo('');
      setNotes('');
      setAmount(1500);
      setNotice('Expense recorded and linked to active shift.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record expense.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <h2 className="text-xl font-bold text-gray-900">Station Expense Management</h2>
        <p className="text-xs text-gray-500 mt-0.5">Track daily operational expenses, utility bills, and maintenance costs.</p>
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
            <WalletCards className="w-5 h-5 mr-2 text-blue-600" /> Record New Expense
          </h3>

          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
              >
                <option value="UTILITIES">Utilities (Electricity/Water)</option>
                <option value="MAINTENANCE">Maintenance & Repairs</option>
                <option value="SALARY">Staff Salary / Advance</option>
                <option value="TRANSPORT">Transport & Logistics</option>
                <option value="OTHER">Other Expenses</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Amount (PKR)</label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Paid To (Payee Name)</label>
              <input
                type="text"
                placeholder="e.g. LESCO / Electrician"
                value={paidTo}
                onChange={(e) => setPaidTo(e.target.value)}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Notes / Description</label>
              <input
                type="text"
                placeholder="Optional description"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-semibold transition shadow-lg shadow-blue-600/30 flex items-center justify-center space-x-2"
              >
                <Plus className="w-4 h-4" />
                <span>{submitting ? 'Recording...' : 'Record Expense'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
        <h3 className="text-lg font-bold text-gray-900 mb-4">Station Expenses Log</h3>
        {expenses.length === 0 ? (
          <p className="text-sm text-gray-500 py-6 text-center">No expenses recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Paid To</th>
                  <th className="py-3 px-4">Notes</th>
                  <th className="py-3 px-4 text-right">Amount (PKR)</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {expenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-gray-50">
                    <td className="py-3 px-4 font-bold text-gray-900">
                      <p>{exp.expenseDate.split('T')[0]}</p>
                      {exp.editedByName && (
                        <p className="text-[11px] font-normal text-gray-400 italic mt-0.5">
                          Edited by {exp.editedByName} (@{exp.editedByUsername})
                          {exp.editReason ? ` • ${exp.editReason}` : ''}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-800">
                        {exp.category}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-gray-900">{exp.paidTo}</td>
                    <td className="py-3 px-4 text-xs text-gray-500">{exp.notes || '—'}</td>
                    <td className="py-3 px-4 text-right font-black text-amber-600">
                      PKR {Number(exp.amount).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center space-x-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditExp(exp);
                            setEditCat(exp.category);
                            setEditAmt(Number(exp.amount));
                            setEditPaidTo(exp.paidTo);
                            setEditNotes(exp.notes || '');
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
                              const reason = window.prompt('Enter reason to reverse this mistaken expense:');
                              if (!reason || reason.trim().length < 3) return;
                              void (async () => {
                                try {
                                  setError(null);
                                  const res = await expensesApi.voidExpense(exp.id, reason.trim());
                                  setNotice(res.message);
                                  await onRefresh();
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : 'Failed to reverse expense.');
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editExp && (
        <div className="fixed inset-0 bg-[#052E23]/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-emerald-900/10 space-y-4">
            <h3 className="text-lg font-extrabold text-[#052E23]">Edit Expense</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Category</label>
                <select
                  value={editCat}
                  onChange={(e) => setEditCat(e.target.value as ExpenseApi['category'])}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-semibold"
                >
                  <option value="UTILITIES">Utilities</option>
                  <option value="MAINTENANCE">Maintenance</option>
                  <option value="SALARY">Salary</option>
                  <option value="TRANSPORT">Transport</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Amount (PKR)</label>
                <input
                  type="number"
                  value={editAmt}
                  onChange={(e) => setEditAmt(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Paid To</label>
              <input
                type="text"
                value={editPaidTo}
                onChange={(e) => setEditPaidTo(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Notes</label>
              <input
                type="text"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Edit Reason</label>
              <input
                type="text"
                placeholder="e.g. Wrong amount entered"
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setEditExp(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={editReason.trim().length < 2 || editAmt <= 0}
                onClick={() => {
                  void (async () => {
                    try {
                      setError(null);
                      await expensesApi.editExpense(editExp.id, {
                        category: editCat,
                        amount: editAmt,
                        paidTo: editPaidTo.trim(),
                        notes: editNotes.trim() || null,
                        reason: editReason.trim(),
                      });
                      setNotice('Expense updated and stamped with your username.');
                      setEditExp(null);
                      await onRefresh();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Failed to edit expense.');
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
