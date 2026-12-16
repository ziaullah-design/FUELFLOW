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
      <div className="relative overflow-hidden flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 bg-gradient-to-r from-white via-white to-emerald-50/60 p-6 rounded-2xl shadow-sm border border-emerald-900/10">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#052E23] via-emerald-500 to-amber-400" />
        <div className="flex items-center space-x-4">
          <div className="p-3 rounded-2xl bg-gradient-to-br from-[#052E23] to-emerald-700 text-amber-300 shadow-md shadow-emerald-950/20">
            <Fuel className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold text-[#052E23] tracking-tight">
                Nozzle & Dispenser Management
              </h2>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200/80">
                {activeCount} Active
              </span>
              {maintenanceCount > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200/80">
                  {maintenanceCount} Maintenance
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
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
            className="bg-gradient-to-r from-[#052E23] to-[#047857] hover:from-[#04241B] hover:to-[#059669] text-white px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center space-x-2 transition-all duration-200 shadow-md shadow-emerald-950/20 hover:-translate-y-0.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-amber-300" />
            <span>Add New Nozzle</span>
          </button>
        )}
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-4 text-xs font-semibold">
          {error}
        </div>
      )}

      {nozzles.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-emerald-900/10 shadow-sm">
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
                className={`group relative overflow-hidden bg-gradient-to-br rounded-2xl p-6 shadow-sm border transition-all duration-300 hover:-translate-y-1 hover:shadow-lg flex flex-col justify-between ${
                  isPetrol
                    ? 'from-white via-white to-emerald-50/70 border-emerald-200/80 hover:border-emerald-400/70 hover:shadow-emerald-900/10'
                    : 'from-white via-white to-sky-50/70 border-sky-200/80 hover:border-sky-400/70 hover:shadow-sky-900/10'
                }`}
              >
                <div
                  className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${
                    isPetrol
                      ? 'from-[#052E23] via-emerald-500 to-amber-400'
                      : 'from-sky-600 via-blue-500 to-cyan-400'
                  }`}
                />
                <div
                  className={`absolute -right-8 -top-8 w-28 h-28 rounded-full blur-2xl pointer-events-none transition-all duration-300 ${
                    isPetrol
                      ? 'bg-emerald-400/10 group-hover:bg-emerald-400/20'
                      : 'bg-sky-400/10 group-hover:bg-sky-400/20'
                  }`}
                />

                <div className="relative">
                  <div className="flex justify-between items-start gap-3">
                    <div className="flex items-center space-x-3.5">
                      <div
                        className={`p-3 rounded-xl shadow-md transition-transform duration-300 group-hover:scale-105 ${
                          isPetrol
                            ? 'bg-gradient-to-br from-[#052E23] to-emerald-700 text-amber-300 shadow-emerald-900/20'
                            : 'bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sky-500/25'
                        }`}
                      >
                        <Fuel className="w-6 h-6" />
                      </div>
                      <div>
                        <span
                          className={`inline-flex items-center text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider border ${
                            isPetrol
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80'
                              : 'bg-sky-50 text-sky-800 border-sky-200/80'
                          }`}
                        >
                          {nozzle.fuelProduct.name}
                        </span>
                        <h3 className="text-lg font-extrabold text-[#052E23] mt-1 tracking-tight">
                          {nozzle.name}
                        </h3>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center space-x-1.5 text-[11px] font-bold px-3 py-1 rounded-full border ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isActive ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                        }`}
                      />
                      <span>{nozzle.status}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3.5 mt-5">
                    <div className="p-3.5 rounded-xl bg-slate-50/90 border border-slate-200/80">
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                        Current Meter Reading
                      </p>
                      <p className="text-lg font-mono font-black text-[#052E23] mt-1">
                        {Number(nozzle.currentReading).toLocaleString()}
                      </p>
                    </div>
                    <div
                      className={`p-3.5 rounded-xl border ${
                        isPetrol
                          ? 'bg-emerald-50/70 border-emerald-200/70'
                          : 'bg-sky-50/70 border-sky-200/70'
                      }`}
                    >
                      <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                        Price per Litre
                      </p>
                      <p
                        className={`text-lg font-black mt-1 ${
                          isPetrol ? 'text-emerald-700' : 'text-sky-700'
                        }`}
                      >
                        PKR {Number(nozzle.pricePerLitre).toFixed(2)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 px-3.5 py-2.5 rounded-xl bg-white/80 border border-slate-200/70 text-xs text-slate-500 flex items-center justify-between">
                    <span>
                      Connected Tank:{' '}
                      <strong className="text-[#052E23] font-bold">{nozzle.tank.name}</strong>
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-[#052E23] font-bold">
                      {Number(nozzle.tank.currentStock).toLocaleString()} L
                    </span>
                  </div>
                </div>

                {(canManage || canUpdatePrice) && (
                  <div className="relative mt-5 pt-4 border-t border-emerald-900/10 flex justify-end">
                    <button
                      onClick={() => handleOpenEdit(nozzle)}
                      className="bg-white hover:bg-[#052E23] text-[#052E23] hover:text-white border border-emerald-900/15 hover:border-[#052E23] px-4 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-all duration-200 shadow-xs cursor-pointer"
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
        <div className="fixed inset-0 bg-[#052E23]/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-emerald-900/10">
            <h3 className="text-lg font-extrabold text-[#052E23] mb-1">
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
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-bold text-[#052E23] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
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
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-bold text-[#052E23] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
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
                className="bg-gradient-to-r from-[#052E23] to-[#047857] hover:from-[#04241B] hover:to-[#059669] disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-semibold transition shadow-md shadow-emerald-950/20 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isAddModalOpen && (
        <div className="fixed inset-0 bg-[#052E23]/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleCreateNozzle}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-emerald-900/10 space-y-4"
          >
            <h3 className="text-lg font-extrabold text-[#052E23]">Add New Nozzle</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Nozzle Name
              </label>
              <input
                type="text"
                placeholder="e.g. Nozzle 1 - Petrol"
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#052E23] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Connected Tank
              </label>
              <select
                value={addTankId}
                onChange={(e) => setAddTankId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#052E23] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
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
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-bold text-[#052E23] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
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
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm font-bold text-[#052E23] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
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
                className="bg-gradient-to-r from-[#052E23] to-[#047857] hover:from-[#04241B] hover:to-[#059669] disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-semibold transition shadow-md shadow-emerald-950/20 cursor-pointer"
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
