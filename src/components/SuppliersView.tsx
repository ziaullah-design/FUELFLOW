import React, { useEffect, useState } from 'react';
import { Truck, Plus, CreditCard } from 'lucide-react';
import { suppliersApi } from '../api/fuelflowApi';
import type { FuelProductApi, SupplierApi, SupplierPaymentApi } from '../api/types';

interface SuppliersViewProps {
  suppliers: SupplierApi[];
  products: FuelProductApi[];
  canManage: boolean;
  onRefresh: () => Promise<void>;
}

export const SuppliersView: React.FC<SuppliersViewProps> = ({
  suppliers,
  products,
  canManage,
  onRefresh,
}) => {
  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [fuelProductId, setFuelProductId] = useState(products[0]?.id || '');

  const [payments, setPayments] = useState<SupplierPaymentApi[]>([]);
  const [paySupplierId, setPaySupplierId] = useState(suppliers[0]?.id || '');
  const [payAmount, setPayAmount] = useState(100000);
  const [payRef, setPayRef] = useState('SP-' + Math.floor(1000 + Math.random() * 9000));
  const [payNotes, setPayNotes] = useState('Bank transfer');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadPayments = async () => {
    try {
      const list = await suppliersApi.listPayments();
      setPayments(list);
    } catch {
      // handled at station level if unauthorized
    }
  };

  useEffect(() => {
    void loadPayments();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!name.trim() || !contactPerson.trim() || !phone.trim()) {
      setError('Please enter supplier name, contact person, and phone.');
      return;
    }

    setSubmitting(true);
    try {
      await suppliersApi.create({
        name: name.trim(),
        contactPerson: contactPerson.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        fuelProductId: fuelProductId || products[0]?.id || undefined,
      });
      setName('');
      setContactPerson('');
      setPhone('');
      setEmail('');
      setNotice('Fuel supplier added.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create supplier.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const targetSupplierId = paySupplierId || suppliers[0]?.id || '';
    if (!targetSupplierId || payAmount <= 0 || !payRef.trim()) {
      setError('Please select a supplier, positive amount, and reference number.');
      return;
    }

    setSubmitting(true);
    try {
      await suppliersApi.recordPayment({
        supplierId: targetSupplierId,
        amount: payAmount,
        paymentDate: new Date().toISOString().split('T')[0],
        referenceNo: payRef.trim(),
        notes: payNotes.trim() || undefined,
      });
      setPayRef('SP-' + Math.floor(1000 + Math.random() * 9000));
      setNotice('Supplier payment recorded and payable reduced.');
      await loadPayments();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record supplier payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <h2 className="text-xl font-bold text-gray-900">Supplier Management & Payables</h2>
        <p className="text-xs text-gray-500 mt-0.5">Manage oil marketing companies, accounts payable, and supplier payments.</p>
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

      {canManage && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
              <Plus className="w-5 h-5 mr-2 text-blue-600" /> Add Fuel Supplier
            </h3>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <input
                  type="text"
                  placeholder="Supplier Name (e.g. PSO)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                />
                <input
                  type="text"
                  placeholder="Contact Person"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <input
                  type="text"
                  placeholder="Phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                />
                <select
                  value={fuelProductId || products[0]?.id || ''}
                  onChange={(e) => setFuelProductId(e.target.value)}
                  className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-semibold transition"
              >
                {submitting ? 'Saving...' : 'Add Supplier'}
              </button>
            </form>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
              <CreditCard className="w-5 h-5 mr-2 text-emerald-600" /> Record Supplier Payment
            </h3>
            {suppliers.length === 0 ? (
              <p className="text-sm text-gray-500">Add a supplier first.</p>
            ) : (
              <form onSubmit={handlePayment} className="space-y-4">
                <select
                  value={paySupplierId || suppliers[0]?.id || ''}
                  onChange={(e) => setPaySupplierId(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (Payable: PKR {Number(s.currentPayable).toLocaleString()})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-4">
                  <input
                    type="number"
                    placeholder="Amount (PKR)"
                    value={payAmount}
                    onChange={(e) => setPayAmount(Number(e.target.value))}
                    className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900"
                  />
                  <input
                    type="text"
                    placeholder="Reference / Cheque No"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Notes"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-semibold transition"
                >
                  {submitting ? 'Recording...' : 'Post Payment & Reduce Payable'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {suppliers.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center text-sm text-gray-500 border border-gray-100">
          No suppliers added yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {suppliers.map((s) => {
            const isPetrol = s.fuelProduct?.code === 'PETROL';
            return (
              <div key={s.id} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-center space-x-3">
                      <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                        <Truck className="w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-gray-900">{s.name}</h3>
                        {s.fuelProduct && (
                          <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${isPetrol ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>
                            {s.fuelProduct.name} Supplier
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-gray-400 font-semibold uppercase">Current Payable</p>
                      <p className="text-lg font-black text-rose-600">PKR {Number(s.currentPayable).toLocaleString()}</p>
                    </div>
                  </div>

                  <div className="space-y-2 mt-4 pt-4 border-t border-gray-100 text-sm text-gray-600">
                    <p>Contact Person: <strong className="text-gray-900">{s.contactPerson}</strong></p>
                    <p>Phone: <strong className="text-gray-900">{s.phone}</strong></p>
                    <p>Email: <strong className="text-gray-900">{s.email || '—'}</strong></p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
        <h3 className="text-lg font-bold text-gray-900 mb-4">Supplier Payments Ledger</h3>
        {payments.length === 0 ? (
          <p className="text-sm text-gray-500 py-6 text-center">No supplier payments recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Date & Ref</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4">Amount Paid (PKR)</th>
                  <th className="py-3 px-4">Payable After</th>
                  <th className="py-3 px-4">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50">
                    <td className="py-3 px-4">
                      <p className="font-bold text-gray-900">{p.paymentDate.split('T')[0]}</p>
                      <p className="text-xs text-gray-400 font-mono">{p.referenceNo}</p>
                    </td>
                    <td className="py-3 px-4 font-semibold text-gray-900">{p.supplier.name}</td>
                    <td className="py-3 px-4 font-black text-emerald-600">PKR {Number(p.amount).toLocaleString()}</td>
                    <td className="py-3 px-4 font-bold text-gray-900">PKR {Number(p.balanceAfter).toLocaleString()}</td>
                    <td className="py-3 px-4 text-xs text-gray-500">{p.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
