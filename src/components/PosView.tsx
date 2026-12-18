import React, { useEffect, useState } from 'react';
import { Edit3, PackagePlus, Printer, RotateCcw, ShoppingBag, ShoppingCart } from 'lucide-react';
import { posApi } from '../api/fuelflowApi';
import type { CustomerApi, ShopProductApi, ShopSaleApi, StationInfo } from '../api/types';
import { printReceiptHtml } from '../utils/printReceipt';

interface PosViewProps {
  station: StationInfo | null;
  customers: CustomerApi[];
  isAdmin?: boolean;
  canSell: boolean;
  canManageStock: boolean;
  onRefresh: () => Promise<void>;
}

export const PosView: React.FC<PosViewProps> = ({
  station,
  customers,
  isAdmin = false,
  canSell,
  canManageStock,
  onRefresh,
}) => {
  const [products, setProducts] = useState<ShopProductApi[]>([]);
  const [sales, setSales] = useState<ShopSaleApi[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Quick Sale state
  const [selectedProductId, setSelectedProductId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'CREDIT'>('CASH');
  const [customerId, setCustomerId] = useState('');
  const [saleDate, setSaleDate] = useState(new Date().toISOString().slice(0, 10));
  const [savingSale, setSavingSale] = useState(false);

  // Add Item state
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState('LUBRICANT');
  const [itemPrice, setItemPrice] = useState(1500);
  const [itemStock, setItemStock] = useState(10);
  const [savingItem, setSavingItem] = useState(false);

  const [editPos, setEditPos] = useState<ShopSaleApi | null>(null);
  const [editQty, setEditQty] = useState(1);
  const [editMode, setEditMode] = useState<'CASH' | 'CREDIT'>('CASH');
  const [editCustId, setEditCustId] = useState('');
  const [editReason, setEditReason] = useState('');

  const loadPos = async () => {
    setLoading(true);
    try {
      const [prods, sls] = await Promise.all([posApi.listProducts(), posApi.listSales()]);
      setProducts(prods);
      setSales(sls);
      if (!selectedProductId && prods[0]) setSelectedProductId(prods[0].id);
      if (!customerId && customers[0]) setCustomerId(customers[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load POS items.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPos();
  }, []);

  const selectedProduct = products.find((p) => p.id === selectedProductId) ?? products[0] ?? null;
  const computedTotal = selectedProduct ? Number(selectedProduct.unitPrice) * quantity : 0;

  const handleRecordSale = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!selectedProduct || quantity <= 0) {
      setError('Select a valid item and quantity.');
      return;
    }
    if (paymentMode === 'CREDIT' && !customerId) {
      setError('Select a fleet customer for credit POS sale.');
      return;
    }
    setSavingSale(true);
    try {
      const created = await posApi.recordSale({
        productId: selectedProduct.id,
        quantity,
        paymentMode,
        saleDate,
        customerId: paymentMode === 'CREDIT' ? customerId : undefined,
      });
      setQuantity(1);
      setSuccess(
        `POS Sale recorded: ${created.quantity}x ${created.product.name} — PKR ${Number(created.totalAmount).toLocaleString()}`
      );
      await Promise.all([loadPos(), onRefresh()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete POS sale.');
    } finally {
      setSavingSale(false);
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (itemName.trim().length < 2 || itemPrice <= 0) {
      setError('Enter item name and valid price.');
      return;
    }
    setSavingItem(true);
    try {
      await posApi.createProduct({
        name: itemName.trim(),
        category: itemCategory,
        unitPrice: itemPrice,
        stockQty: itemStock,
      });
      setItemName('');
      setSuccess('New POS item added to catalog.');
      await loadPos();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add POS item.');
    } finally {
      setSavingItem(false);
    }
  };

  const handlePrintPosReceipt = (sale: ShopSaleApi) => {
    printReceiptHtml({
      title: 'POS Sales Receipt',
      stationName: station?.name || 'FUELFLOW Station',
      subtitle: new Date(sale.saleDate).toLocaleDateString(),
      rows: [
        { label: 'Item', value: sale.product.name },
        { label: 'Qty', value: `${sale.quantity} x PKR ${Number(sale.unitPrice).toLocaleString()}` },
        { label: 'Payment', value: sale.paymentMode },
        { label: 'Total Paid', value: `PKR ${Number(sale.totalAmount).toLocaleString()}`, bold: true },
        { label: 'Cashier', value: sale.soldBy.fullName },
      ],
    });
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-900/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center space-x-3">
          <div className="p-3 rounded-xl bg-gradient-to-br from-[#052E23] to-emerald-700 text-amber-300 shadow-sm">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-[#052E23]">POS — Lubricants, Filters & Shop</h2>
            <p className="text-xs text-slate-500">
              Sell engine oil, coolant, filters, and shop items with automatic shift cash & receipt printing.
            </p>
          </div>
        </div>
      </div>

      {error && <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-4 text-xs font-semibold">{error}</div>}
      {success && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-4 text-xs font-semibold">{success}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {canSell && (
          <form onSubmit={handleRecordSale} className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 space-y-4">
            <h3 className="text-base font-extrabold text-[#052E23] flex items-center space-x-2">
              <ShoppingCart className="w-4 h-4 text-emerald-700" />
              <span>Quick POS Sale</span>
            </h3>

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Select Item</label>
              <select
                value={selectedProduct?.id || ''}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#052E23]"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — PKR {Number(p.unitPrice).toLocaleString()} ({p.stockQty} in stock)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Quantity</label>
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-bold text-[#052E23]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Payment Mode</label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as 'CASH' | 'CREDIT')}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#052E23]"
                >
                  <option value="CASH">CASH</option>
                  <option value="CREDIT">CREDIT (Fleet Account)</option>
                </select>
              </div>
            </div>

            {paymentMode === 'CREDIT' && (
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Fleet Customer</label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm text-[#052E23]"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.vehicleNumber})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 items-center bg-emerald-50 border border-emerald-200 rounded-xl p-4">
              <div>
                <p className="text-[11px] font-bold uppercase text-emerald-700">Sale Date</p>
                <input
                  type="date"
                  value={saleDate}
                  onChange={(e) => setSaleDate(e.target.value)}
                  className="bg-transparent text-xs font-bold text-[#052E23] mt-1 focus:outline-none"
                />
              </div>
              <div className="text-right">
                <p className="text-[11px] font-bold uppercase text-emerald-700">Total Amount</p>
                <p className="text-xl font-black text-[#052E23]">PKR {computedTotal.toLocaleString()}</p>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSale || !selectedProduct}
              className="w-full bg-gradient-to-r from-[#052E23] to-[#047857] hover:from-[#04241B] hover:to-[#059669] disabled:opacity-50 text-white py-3 rounded-xl text-sm font-bold cursor-pointer"
            >
              {savingSale ? 'Recording Sale...' : 'Complete POS Sale'}
            </button>
          </form>
        )}

        {canManageStock && (
          <form onSubmit={handleCreateItem} className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 space-y-4">
            <h3 className="text-base font-extrabold text-[#052E23] flex items-center space-x-2">
              <PackagePlus className="w-4 h-4 text-emerald-700" />
              <span>Add POS / Lubricant Item</span>
            </h3>

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Item Name</label>
              <input
                type="text"
                placeholder="e.g. Shell Rimula R4 4L"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm text-[#052E23]"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Category</label>
                <select
                  value={itemCategory}
                  onChange={(e) => setItemCategory(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-[#052E23]"
                >
                  <option value="LUBRICANT">Lubricant</option>
                  <option value="FILTER">Filter</option>
                  <option value="ACCESSORY">Accessory</option>
                  <option value="SHOP">Tuck Shop</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Price (PKR)</label>
                <input
                  type="number"
                  value={itemPrice}
                  onChange={(e) => setItemPrice(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-bold text-[#052E23]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Initial Qty</label>
                <input
                  type="number"
                  value={itemStock}
                  onChange={(e) => setItemStock(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-bold text-[#052E23]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingItem}
              className="w-full bg-[#052E23] hover:bg-emerald-900 disabled:opacity-50 text-white py-3 rounded-xl text-sm font-bold cursor-pointer"
            >
              {savingItem ? 'Adding...' : 'Add Item to POS'}
            </button>
          </form>
        )}
      </div>

      {/* Recent POS Sales with Print Receipt */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 space-y-4">
        <h3 className="text-base font-extrabold text-[#052E23]">Recent POS Sales</h3>
        {loading ? (
          <p className="text-xs text-slate-500">Loading POS sales...</p>
        ) : sales.length === 0 ? (
          <p className="text-xs text-slate-500">No POS sales recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-400 uppercase">
                  <th className="py-2.5">Date</th>
                  <th className="py-2.5">Item</th>
                  <th className="py-2.5">Qty</th>
                  <th className="py-2.5">Mode</th>
                  <th className="py-2.5">Total</th>
                  <th className="py-2.5 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 text-slate-600">{String(s.saleDate).slice(0, 10)}</td>
                    <td className="py-3 font-bold text-[#052E23]">
                      <p>{s.product.name}</p>
                      {s.editedByName && (
                        <p className="text-[11px] font-normal text-slate-400 italic mt-0.5">
                          Edited by {s.editedByName} (@{s.editedByUsername})
                          {s.editReason ? ` • ${s.editReason}` : ''}
                        </p>
                      )}
                    </td>
                    <td className="py-3">{s.quantity}</td>
                    <td className="py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${s.paymentMode === 'CASH' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                        {s.paymentMode}
                      </span>
                    </td>
                    <td className="py-3 font-bold text-[#052E23]">PKR {Number(s.totalAmount).toLocaleString()}</td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center space-x-2">
                        <button
                          type="button"
                          onClick={() => handlePrintPosReceipt(s)}
                          className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-[#052E23] font-bold cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Print</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditPos(s);
                            setEditQty(s.quantity);
                            setEditMode(s.paymentMode);
                            setEditCustId(s.customerId || customers[0]?.id || '');
                            setEditReason('');
                          }}
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-[#052E23] font-bold cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              const reason = window.prompt('Enter reason to reverse this POS sale:');
                              if (!reason || reason.trim().length < 3) return;
                              void (async () => {
                                try {
                                  setError(null);
                                  const res = await posApi.voidSale(s.id, reason.trim());
                                  setSuccess(res.message);
                                  await Promise.all([loadPos(), onRefresh()]);
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : 'Failed to reverse POS sale.');
                                }
                              })();
                            }}
                            className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold cursor-pointer"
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

      {editPos && (
        <div className="fixed inset-0 bg-[#052E23]/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-emerald-900/10 space-y-4">
            <h3 className="text-lg font-extrabold text-[#052E23]">Edit POS Sale — {editPos.product.name}</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Quantity</label>
                <input
                  type="number"
                  min={1}
                  value={editQty}
                  onChange={(e) => setEditQty(Math.max(1, Number(e.target.value)))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Payment Mode</label>
                <select
                  value={editMode}
                  onChange={(e) => setEditMode(e.target.value as 'CASH' | 'CREDIT')}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-semibold"
                >
                  <option value="CASH">CASH</option>
                  <option value="CREDIT">CREDIT</option>
                </select>
              </div>
            </div>
            {editMode === 'CREDIT' && (
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Fleet Customer</label>
                <select
                  value={editCustId}
                  onChange={(e) => setEditCustId(e.target.value)}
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
                placeholder="e.g. Wrong quantity entered"
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setEditPos(null)}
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
                      await posApi.editSale(editPos.id, {
                        quantity: editQty,
                        paymentMode: editMode,
                        customerId: editMode === 'CREDIT' ? editCustId : null,
                        reason: editReason.trim(),
                      });
                      setSuccess('POS sale updated and stamped with your username.');
                      setEditPos(null);
                      await Promise.all([loadPos(), onRefresh()]);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Failed to edit POS sale.');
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
