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

  const activeCount = nozzles.filter((n) => n.status === 'ACTIVE').length;
  const maintenanceCount = nozzles.length - activeCount;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 bg-white p-6 rounded-lg shadow-xs border border-[#E2E8F0]">
        <div className="flex items-center space-x-4">
          <div className="p-3 rounded-lg bg-[#142B45] text-white">
            <Fuel className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="ff-section-title">
                Nozzle & Dispenser Management
              </h2>
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-green-50 text-green-700 border border-green-200">
                {activeCount} Active
              </span>
              {maintenanceCount > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                  {maintenanceCount} Maintenance
                </span>
              )}
            </div>
            <p className="text-xs text-[#64748B] mt-1">
              Monitor live meter readings, PKR pricing, and dispenser operational status.
            </p>
          </div>
        </div>
        {canManage && (
          <button
            onClick={() => {
              setError(null);
              if (!addTankId && tanks[0]) setAddTankId(tanks[0].id);
              setIsAddModalOpen(true);
            }}
            className="ff-btn-primary"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Nozzle</span>
          </button>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 text-xs font-semibold">
          {error}
        </div>
      )}

      {nozzles.length === 0 ? (
        <div className="bg-white rounded-lg p-8 text-center text-sm text-[#64748B] border border-[#E2E8F0]">
          Nozzles have not been configured yet. Create a fuel tank first, then add nozzles.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {nozzles.map((nozzle) => {
            const isPetrol = nozzle.fuelProduct.code === 'PETROL';
            const isActive = nozzle.status === 'ACTIVE';
            return (
              <div
                key={nozzle.id}
                className="bg-white rounded-lg p-6 shadow-xs border border-[#E2E8F0] hover:border-[#2878D0] transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex justify-between items-start gap-3">
                    <div className="flex items-center space-x-3.5">
                      <div
                        className={`p-2.5 rounded-lg ${
                          isPetrol ? 'bg-[#142B45] text-white' : 'bg-[#2878D0] text-white'
                        }`}
                      >
                        <Fuel className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded uppercase tracking-wider bg-[#F1F5F9] text-[#142B45] border border-[#E2E8F0]">
                          {nozzle.fuelProduct.name}
                        </span>
                        <h3 className="text-base font-bold text-[#142B45] mt-1">
                          {nozzle.name}
                        </h3>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center space-x-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded border ${
                        isActive
                          ? 'bg-green-50 text-green-700 border-green-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isActive ? 'bg-green-600' : 'bg-amber-500'
                        }`}
                      />
                      <span>{nozzle.status}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3.5 mt-5">
                    <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                      <p className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider">
                        Current Meter Reading
                      </p>
                      <p className="text-lg font-bold text-[#142B45] mt-1 tabular-nums">
                        {Number(nozzle.currentReading).toLocaleString()}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                      <p className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider">
                        Price per Litre
                      </p>
                      <p className="text-lg font-bold text-[#2878D0] mt-1 tabular-nums">
                        PKR {Number(nozzle.pricePerLitre).toFixed(2)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 px-3.5 py-2.5 rounded-xl bg-white/80 border border-slate-200/70 text-xs text-slate-500 flex items-center justify-between">
                    <span>
                      Connected Tank:{' '}
                      <strong className="text-[#142B45] font-bold">{nozzle.tank.name}</strong>
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-[#142B45] font-bold">
                      {Number(nozzle.tank.currentStock).toLocaleString()} L
                    </span>
                  </div>
                </div>

                {(canManage || canUpdatePrice) && (
                  <div className="relative mt-5 pt-4 border-t border-[#E2E8F0] flex justify-end">
                    <button
                      onClick={() => handleOpenEdit(nozzle)}
                      className="bg-white hover:bg-[#142B45] text-[#142B45] hover:text-white border border-[#E2E8F0] hover:border-[#142B45] px-4 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-all duration-200 shadow-xs cursor-pointer"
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
        <div className="fixed inset-0 bg-[#142B45]/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full p-6 shadow-md border border-[#E2E8F0]">
            <h3 className="text-lg font-extrabold text-[#142B45] mb-1">
              Configure {selectedNozzle.name}
            </h3>
            <p className="text-xs text-slate-500 mb-6">
              Modify fuel pricing or operational status for this dispenser.
            </p>

            <div className="space-y-4">
              {canUpdatePrice && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    New Price per Litre (PKR)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={newPrice}
                    onChange={(e) => setNewPrice(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-bold text-[#142B45] focus:outline-none focus:border-[#2878D0] focus:ring-2 focus:ring-[#2878D0]/15"
                  />
                </div>
              )}

              {canManage && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Operational Status
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as 'ACTIVE' | 'MAINTENANCE')}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-bold text-[#142B45] focus:outline-none focus:border-[#2878D0] focus:ring-2 focus:ring-[#2878D0]/15"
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
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={saving}
                onClick={() => void handleSaveEdit()}
                className="bg-[#2878D0] hover:bg-[#1E63B0] disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-semibold transition shadow-md shadow-emerald-950/20 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isAddModalOpen && (
        <div className="fixed inset-0 bg-[#142B45]/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleCreateNozzle}
            className="bg-white rounded-lg max-w-md w-full p-6 shadow-md border border-[#E2E8F0] space-y-4"
          >
            <h3 className="text-lg font-extrabold text-[#142B45]">Add New Nozzle</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Nozzle Name
              </label>
              <input
                type="text"
                placeholder="e.g. Nozzle 1 - Petrol"
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#142B45] focus:outline-none focus:border-[#2878D0] focus:ring-2 focus:ring-[#2878D0]/15"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Connected Tank
              </label>
              <select
                value={addTankId}
                onChange={(e) => setAddTankId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#142B45] focus:outline-none focus:border-[#2878D0] focus:ring-2 focus:ring-[#2878D0]/15"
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
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Initial Meter
                </label>
                <input
                  type="number"
                  value={addReading}
                  onChange={(e) => setAddReading(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-bold text-[#142B45] focus:outline-none focus:border-[#2878D0] focus:ring-2 focus:ring-[#2878D0]/15"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Price / Litre (PKR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={addPrice}
                  onChange={(e) => setAddPrice(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-bold text-[#142B45] focus:outline-none focus:border-[#2878D0] focus:ring-2 focus:ring-[#2878D0]/15"
                />
              </div>
            </div>
            <div className="flex justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="bg-[#2878D0] hover:bg-[#1E63B0] disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-semibold transition shadow-md shadow-emerald-950/20 cursor-pointer"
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
