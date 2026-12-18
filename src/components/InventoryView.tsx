import React, { useEffect, useState } from 'react';
import { Truck, AlertTriangle, Plus, Ruler } from 'lucide-react';
import { inventoryApi } from '../api/fuelflowApi';
import type { DeliveryApi, FuelProductApi, SupplierApi, TankApi, TankDipApi } from '../api/types';

interface InventoryViewProps {
  tanks: TankApi[];
  products: FuelProductApi[];
  deliveries: DeliveryApi[];
  suppliers: SupplierApi[];
  canRecordDelivery: boolean;
  canAdjustStock: boolean;
  onRefresh: () => Promise<void>;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  tanks,
  products,
  deliveries,
  suppliers,
  canRecordDelivery,
  canAdjustStock,
  onRefresh,
}) => {
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '');
  const [tankId, setTankId] = useState(tanks[0]?.id || '');
  const [litres, setLitres] = useState(10000);
  const [pricePerLitre, setPricePerLitre] = useState(275);
  const [invoiceNo, setInvoiceNo] = useState('INV-' + Math.floor(1000 + Math.random() * 9000));

  const [adjTankId, setAdjTankId] = useState(tanks[0]?.id || '');
  const [adjDelta, setAdjDelta] = useState(0);
  const [adjReason, setAdjReason] = useState('Dip stick reconciliation');

  const [newTankName, setNewTankName] = useState('');
  const [newTankProductId, setNewTankProductId] = useState(products[0]?.id || '');
  const [newTankCapacity, setNewTankCapacity] = useState(25000);
  const [newTankStock, setNewTankStock] = useState(10000);
  const newTankThreshold = 2500;

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Physical Tank Dip state
  const [dips, setDips] = useState<TankDipApi[]>([]);
  const [dipTankId, setDipTankId] = useState(tanks[0]?.id || '');
  const [dipDate, setDipDate] = useState(new Date().toISOString().slice(0, 10));
  const [dipLitres, setDipLitres] = useState(0);
  const [dipNotes, setDipNotes] = useState('');

  const loadDips = async () => {
    try {
      const data = await inventoryApi.listDips();
      setDips(data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadDips();
  }, []);

  const handleDeliverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const targetSupplierId = supplierId || suppliers[0]?.id || '';
    const targetTankId = tankId || tanks[0]?.id || '';
    if (!targetSupplierId || !targetTankId || litres <= 0 || pricePerLitre <= 0) {
      setError('Please select a supplier, tank, and valid delivery quantities.');
      return;
    }

    setSubmitting(true);
    try {
      await inventoryApi.recordDelivery({
        supplierId: targetSupplierId,
        tankId: targetTankId,
        deliveryDate: new Date().toISOString().split('T')[0],
        litresOrdered: litres,
        litresDelivered: litres,
        purchasePricePerLitre: pricePerLitre,
        invoiceNumber: invoiceNo,
      });
      setInvoiceNo('INV-' + Math.floor(1000 + Math.random() * 9000));
      setNotice('Fuel delivery recorded and tank stock updated.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record fuel delivery.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const targetTankId = adjTankId || tanks[0]?.id || '';
    if (!targetTankId || adjDelta === 0 || !adjReason.trim()) {
      setError('Please select a tank, non-zero adjustment litres, and a reason.');
      return;
    }

    setSubmitting(true);
    try {
      await inventoryApi.adjustTank(targetTankId, {
        deltaLitres: adjDelta,
        reason: adjReason.trim(),
      });
      setAdjDelta(0);
      setNotice('Tank stock adjusted and logged in audit trail.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to adjust tank stock.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateTank = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const productId = newTankProductId || products[0]?.id || '';
    if (!newTankName.trim() || !productId) {
      setError('Please enter tank name and fuel product.');
      return;
    }

    setSubmitting(true);
    try {
      await inventoryApi.createTank({
        name: newTankName.trim(),
        fuelProductId: productId,
        capacityLitres: newTankCapacity,
        currentStock: newTankStock,
        lowStockThreshold: newTankThreshold,
      });
      setNewTankName('');
      setNotice('Underground tank created.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create tank.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <h2 className="text-xl font-bold text-gray-900">Fuel Inventory & Tank Storage</h2>
        <p className="text-xs text-gray-500 mt-0.5">Real-time underground tank levels, stock thresholds, and bulk tanker receipts.</p>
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

      {tanks.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center text-sm text-gray-500 border border-gray-100">
          No underground tanks configured yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {tanks.map((tank) => {
            const stock = Number(tank.currentStock);
            const cap = Number(tank.capacityLitres) || 1;
            const threshold = Number(tank.lowStockThreshold);
            const percentage = Math.min(100, Math.round((stock / cap) * 100));
            const isLow = stock <= threshold;
            const isPetrol = tank.fuelProduct.code === 'PETROL';
            return (
              <div key={tank.id} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${isPetrol ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>
                      {tank.fuelProduct.name} Tank
                    </span>
                    <h3 className="text-lg font-bold text-gray-900 mt-2">{tank.name}</h3>
                  </div>
                  <div className="text-right">
                    <span className="text-2xl font-black text-gray-900">{stock.toLocaleString()} L</span>
                    <p className="text-xs text-gray-400">Capacity: {cap.toLocaleString()} L</p>
                  </div>
                </div>

                <div className="w-full bg-gray-100 h-4 rounded-full overflow-hidden my-4">
                  <div
                    className={`h-full transition-all duration-500 ${isLow ? 'bg-amber-500' : isPetrol ? 'bg-red-600' : 'bg-blue-600'}`}
                    style={{ width: `${percentage}%` }}
                  ></div>
                </div>

                <div className="flex justify-between items-center text-xs pt-2 border-t border-gray-100">
                  <span className="text-gray-500">Threshold: {threshold.toLocaleString()} L</span>
                  {isLow ? (
                    <span className="text-amber-700 font-bold flex items-center bg-amber-50 px-2 py-1 rounded">
                      <AlertTriangle className="w-3.5 h-3.5 mr-1 text-amber-600" /> Low Stock Reorder Required
                    </span>
                  ) : (
                    <span className="text-emerald-600 font-bold">Stock Level Safe</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {canAdjustStock && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
            <Plus className="w-5 h-5 mr-2 text-blue-600" /> Add Underground Tank
          </h3>
          <form onSubmit={handleCreateTank} className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <input
              type="text"
              placeholder="Tank Name (e.g. Tank 1 - Petrol)"
              value={newTankName}
              onChange={(e) => setNewTankName(e.target.value)}
              className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
            />
            <select
              value={newTankProductId || products[0]?.id || ''}
              onChange={(e) => setNewTankProductId(e.target.value)}
              className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <input
              type="number"
              placeholder="Capacity (L)"
              value={newTankCapacity}
              onChange={(e) => setNewTankCapacity(Number(e.target.value))}
              className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
            />
            <input
              type="number"
              placeholder="Initial Stock (L)"
              value={newTankStock}
              onChange={(e) => setNewTankStock(Number(e.target.value))}
              className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
            />
            <button
              type="submit"
              disabled={submitting}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-semibold transition"
            >
              Create Tank
            </button>
          </form>
        </div>
      )}

      {canRecordDelivery && tanks.length > 0 && suppliers.length > 0 && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
            <Truck className="w-5 h-5 mr-2 text-blue-600" /> Record New Fuel Delivery (Tanker Arrival)
          </h3>

          <form onSubmit={handleDeliverySubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Supplier</label>
              <select
                value={supplierId || suppliers[0]?.id || ''}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Target Tank</label>
              <select
                value={tankId || tanks[0]?.id || ''}
                onChange={(e) => setTankId(e.target.value)}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
              >
                {tanks.map((t) => (
                  <option key={t.id} value={t.id}>{t.name} ({t.fuelProduct.name})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Litres Delivered</label>
              <input
                type="number"
                value={litres}
                onChange={(e) => setLitres(Number(e.target.value))}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Purchase Price / Litre (PKR)</label>
              <input
                type="number"
                step="0.01"
                value={pricePerLitre}
                onChange={(e) => setPricePerLitre(Number(e.target.value))}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Invoice / Delivery Challan No</label>
              <input
                type="text"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-semibold transition shadow-lg shadow-blue-600/30"
              >
                {submitting ? 'Saving...' : 'Receive Fuel & Update Stock'}
              </button>
            </div>
          </form>
        </div>
      )}

      {canAdjustStock && tanks.length > 0 && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <h3 className="text-lg font-bold text-gray-900 mb-4">Manual Stock Adjustment (Dip / Calibration)</h3>
          <form onSubmit={handleAdjustSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Target Tank</label>
              <select
                value={adjTankId || tanks[0]?.id || ''}
                onChange={(e) => setAdjTankId(e.target.value)}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
              >
                {tanks.map((t) => (
                  <option key={t.id} value={t.id}>{t.name} ({t.fuelProduct.name})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Adjustment (+/- Litres)</label>
              <input
                type="number"
                value={adjDelta}
                onChange={(e) => setAdjDelta(Number(e.target.value))}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Reason</label>
              <input
                type="text"
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-semibold transition"
              >
                Apply Adjustment
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
        <h3 className="text-lg font-bold text-gray-900 mb-4">Recent Fuel Deliveries Log</h3>
        {deliveries.length === 0 ? (
          <p className="text-sm text-gray-500 py-6 text-center">No fuel deliveries recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Date & Invoice</th>
                  <th className="py-3 px-4">Fuel Type</th>
                  <th className="py-3 px-4">Litres</th>
                  <th className="py-3 px-4">Rate (PKR)</th>
                  <th className="py-3 px-4">Total Amount (PKR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {deliveries.map((del) => {
                  const isPetrol = del.fuelProduct.code === 'PETROL';
                  return (
                    <tr key={del.id} className="hover:bg-gray-50">
                      <td className="py-3 px-4">
                        <p className="font-bold text-gray-900">{del.invoiceNumber}</p>
                        <p className="text-xs text-gray-400">{del.deliveryDate.split('T')[0]} • {del.supplier.name}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${isPetrol ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>
                          {del.fuelProduct.name}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-gray-900">{Number(del.litresDelivered).toLocaleString()} L</td>
                      <td className="py-3 px-4">PKR {Number(del.purchasePricePerLitre).toFixed(2)}</td>
                      <td className="py-3 px-4 font-black text-gray-900">PKR {Number(del.totalAmount).toLocaleString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Physical Tank Dip vs System Stock */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 space-y-5">
        <div className="flex items-center space-x-2.5">
          <Ruler className="w-5 h-5 text-emerald-700" />
          <div>
            <h3 className="text-lg font-bold text-gray-900">Daily Physical Dip vs. System Stock</h3>
            <p className="text-xs text-gray-500">Record physical dip-stick measurement to track evaporation or variance.</p>
          </div>
        </div>

        {canAdjustStock && tanks.length > 0 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void (async () => {
                setError(null);
                setNotice(null);
                try {
                  await inventoryApi.recordDip({
                    tankId: dipTankId || tanks[0].id,
                    dipDate,
                    physicalLitres: dipLitres,
                    notes: dipNotes.trim() || undefined,
                  });
                  setDipNotes('');
                  setNotice('Physical tank dip recorded and variance calculated.');
                  await loadDips();
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Failed to record tank dip.');
                }
              })();
            }}
            className="grid grid-cols-1 md:grid-cols-5 gap-3 bg-gray-50 p-4 rounded-xl border border-gray-200"
          >
            <select
              value={dipTankId || tanks[0]?.id || ''}
              onChange={(e) => setDipTankId(e.target.value)}
              className="bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-semibold text-gray-900"
            >
              {tanks.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
            <input
              type="date"
              value={dipDate}
              onChange={(e) => setDipDate(e.target.value)}
              className="bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-semibold text-gray-900"
            />
            <input
              type="number"
              step="0.01"
              placeholder="Physical Dip (L)"
              value={dipLitres}
              onChange={(e) => setDipLitres(Number(e.target.value))}
              className="bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs font-bold text-gray-900"
            />
            <input
              type="text"
              placeholder="Notes (optional)"
              value={dipNotes}
              onChange={(e) => setDipNotes(e.target.value)}
              className="bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs text-gray-900"
            />
            <button
              type="submit"
              className="bg-[#052E23] hover:bg-emerald-900 text-white rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
            >
              Record Dip
            </button>
          </form>
        )}

        {dips.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-gray-600">
              <thead className="bg-gray-50 font-bold uppercase text-gray-500 border-b border-gray-200">
                <tr>
                  <th className="py-2.5 px-3">Date & Tank</th>
                  <th className="py-2.5 px-3">System Stock</th>
                  <th className="py-2.5 px-3">Physical Dip</th>
                  <th className="py-2.5 px-3">Variance</th>
                  <th className="py-2.5 px-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {dips.map((d) => {
                  const variance = Number(d.varianceLitres);
                  return (
                    <tr key={d.id}>
                      <td className="py-2.5 px-3 font-bold text-gray-900">
                        {String(d.dipDate).slice(0, 10)} • {d.tank.name}
                      </td>
                      <td className="py-2.5 px-3">{Number(d.systemLitres).toLocaleString()} L</td>
                      <td className="py-2.5 px-3 font-bold">{Number(d.physicalLitres).toLocaleString()} L</td>
                      <td className={`py-2.5 px-3 font-black ${variance >= 0 ? 'text-emerald-700' : 'text-amber-600'}`}>
                        {variance >= 0 ? `+${variance.toLocaleString()} L` : `${variance.toLocaleString()} L`}
                      </td>
                      <td className="py-2.5 px-3 text-gray-500">{d.notes || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
