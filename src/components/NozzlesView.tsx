import React, { useState } from 'react';
import { Fuel, Plus, Edit3, ShieldAlert } from 'lucide-react';
import { nozzlesApi } from '../api/fuelflowApi';
import type { NozzleApi, TankApi } from '../api/types';

interface NozzlesViewProps {
  nozzles: NozzleApi[];
  tanks: TankApi[];
  canManage: boolean;
  canUpdatePrice: boolean;
  onRefresh: () => Promise<void>;
}

export const NozzlesView: React.FC<NozzlesViewProps> = ({
  nozzles,
  tanks,
  canManage,
  canUpdatePrice,
  onRefresh,
}) => {
  const [selectedNozzle, setSelectedNozzle] = useState<NozzleApi | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newPrice, setNewPrice] = useState(0);
  const [newStatus, setNewStatus] = useState<'ACTIVE' | 'MAINTENANCE'>('ACTIVE');

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addTankId, setAddTankId] = useState(tanks[0]?.id || '');
  const [addReading, setAddReading] = useState(0);
  const [addPrice, setAddPrice] = useState(285.5);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleOpenEdit = (nozzle: NozzleApi) => {
    setError(null);
    setSelectedNozzle(nozzle);
    setNewPrice(Number(nozzle.pricePerLitre));
    setNewStatus(nozzle.status);
    setIsModalOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!selectedNozzle) return;
    setError(null);
    setSaving(true);
    try {
      const payload: { pricePerLitre?: number; status?: 'ACTIVE' | 'MAINTENANCE' } = {};
      if (canUpdatePrice) payload.pricePerLitre = newPrice;
      if (canManage) payload.status = newStatus;

      await nozzlesApi.update(selectedNozzle.id, payload);
      setIsModalOpen(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update nozzle.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNozzle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const targetTankId = addTankId || tanks[0]?.id || '';
    if (!addName.trim() || !targetTankId || addPrice <= 0) {
      setError('Please enter a valid nozzle name, tank, and price.');
      return;
    }

    setSaving(true);
    try {
      await nozzlesApi.create({
        name: addName.trim(),
        tankId: targetTankId,
        currentReading: addReading,
        pricePerLitre: addPrice,
      });
      setAddName('');
      setAddReading(0);
      setIsAddModalOpen(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create nozzle.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex justify-between items-center bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Nozzle & Dispenser Management</h2>
          <p className="text-xs text-gray-500 mt-0.5">Monitor meters, pricing (PKR), and operational status.</p>
        </div>
        {canManage && (
          <button
            onClick={() => {
              setError(null);
              if (!addTankId && tanks[0]) setAddTankId(tanks[0].id);
              setIsAddModalOpen(true);
            }}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center space-x-2 transition shadow-lg shadow-blue-600/30"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Nozzle</span>
          </button>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-xs font-semibold">
          {error}
        </div>
      )}

      {nozzles.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center text-sm text-gray-500 border border-gray-100">
          Nozzles have not been configured yet. Create a fuel tank first, then add nozzles.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {nozzles.map((nozzle) => {
            const isPetrol = nozzle.fuelProduct.code === 'PETROL';
            return (
              <div key={nozzle.id} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start">
                    <div className="flex items-center space-x-3">
                      <div className={`p-3 rounded-xl ${isPetrol ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600'}`}>
                        <Fuel className="w-6 h-6" />
                      </div>
                      <div>
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${isPetrol ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>
                          {nozzle.fuelProduct.name}
                        </span>
                        <h3 className="text-lg font-bold text-gray-900 mt-1">{nozzle.name}</h3>
                      </div>
                    </div>
                    <span className={`text-xs font-bold px-3 py-1 rounded-full ${nozzle.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {nozzle.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-4 mt-6 p-4 rounded-xl bg-gray-50 border border-gray-100">
                    <div>
                      <p className="text-xs text-gray-400 font-semibold uppercase">Current Meter Reading</p>
                      <p className="text-lg font-mono font-black text-gray-900 mt-1">{Number(nozzle.currentReading).toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 font-semibold uppercase">Price per Litre</p>
                      <p className="text-lg font-black text-blue-600 mt-1">PKR {Number(nozzle.pricePerLitre).toFixed(2)}</p>
                    </div>
                  </div>

                  <div className="mt-4 text-xs text-gray-500 flex items-center justify-between">
                    <span>Connected Tank: <strong className="text-gray-800">{nozzle.tank.name}</strong></span>
                    <span>Stock Available: <strong className="text-gray-800">{Number(nozzle.tank.currentStock).toLocaleString()} L</strong></span>
                  </div>
                </div>

                {(canManage || canUpdatePrice) && (
                  <div className="mt-6 pt-4 border-t border-gray-100 flex justify-end">
                    <button
                      onClick={() => handleOpenEdit(nozzle)}
                      className="bg-gray-100 hover:bg-gray-200 text-gray-800 px-4 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Update Price / Status</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {isModalOpen && selectedNozzle && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-gray-900 mb-2">Configure {selectedNozzle.name}</h3>
            <p className="text-xs text-gray-500 mb-6">Modify fuel pricing or operational status for this dispenser.</p>

            <div className="space-y-4">
              {canUpdatePrice && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">New Price per Litre (PKR)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newPrice}
                    onChange={(e) => setNewPrice(Number(e.target.value))}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
              )}

              {canManage && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Operational Status</label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as 'ACTIVE' | 'MAINTENANCE')}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900 focus:outline-none focus:border-blue-600"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="MAINTENANCE">MAINTENANCE</option>
                  </select>
                </div>
              )}

              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start space-x-3 text-xs text-amber-800">
                <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <span>Changes are logged to the immutable PostgreSQL audit trail.</span>
              </div>
            </div>

            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 transition"
              >
                Cancel
              </button>
              <button
                disabled={saving}
                onClick={() => void handleSaveEdit()}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-semibold transition shadow-lg shadow-blue-600/30"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isAddModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <form onSubmit={handleCreateNozzle} className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-gray-900">Add New Nozzle</h3>
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Nozzle Name</label>
              <input
                type="text"
                placeholder="e.g. Nozzle 1 - Petrol"
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Connected Tank</label>
              <select
                value={addTankId}
                onChange={(e) => setAddTankId(e.target.value)}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
              >
                {tanks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.fuelProduct.name})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Initial Meter</label>
                <input
                  type="number"
                  value={addReading}
                  onChange={(e) => setAddReading(Number(e.target.value))}
                  className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Price / Litre (PKR)</label>
                <input
                  type="number"
                  step="0.01"
                  value={addPrice}
                  onChange={(e) => setAddPrice(Number(e.target.value))}
                  className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900"
                />
              </div>
            </div>
            <div className="flex justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-semibold transition"
              >
                {saving ? 'Creating...' : 'Create Nozzle'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
