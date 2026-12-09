import React from 'react';
import { Fuel, Receipt, Users, TrendingUp, AlertTriangle, ArrowUpRight } from 'lucide-react';
import type {
  CustomerApi,
  NozzleApi,
  ReportsSummaryApi,
  SaleRecordApi,
  TankApi,
} from '../api/types';

interface DashboardProps {
  tanks: TankApi[];
  nozzles: NozzleApi[];
  sales: SaleRecordApi[];
  customers: CustomerApi[];
  summary: ReportsSummaryApi | null;
  setCurrentTab: (tab: string) => void;
  canCreateSale: boolean;
  canOpenShift: boolean;
  canRecordDelivery: boolean;
  canRecordCredit: boolean;
}

export const Dashboard: React.FC<DashboardProps> = ({
  tanks,
  nozzles,
  sales,
  customers,
  summary,
  setCurrentTab,
  canCreateSale,
  canOpenShift,
  canRecordDelivery,
  canRecordCredit,
}) => {
  const totalSalesAmount =
    summary?.totalSales ?? sales.reduce((acc, r) => acc + Number(r.sale?.totalAmount ?? 0), 0);
  const totalLitresSold =
    summary?.totalLitres ?? sales.reduce((acc, r) => acc + Number(r.soldLitres ?? 0), 0);
  const totalTankStock =
    summary?.totalTankStock ?? tanks.reduce((acc, t) => acc + Number(t.currentStock), 0);
  const totalCreditOutstanding =
    summary?.totalCreditOutstanding ??
    customers.reduce((acc, c) => acc + Number(c.currentBalance), 0);

  const activeNozzlesCount = nozzles.filter((n) => n.status === 'ACTIVE').length;
  const lowTanks = tanks.filter((t) => Number(t.currentStock) <= Number(t.lowStockThreshold));

  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Total Sales</span>
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl font-extrabold text-gray-900">PKR {totalSalesAmount.toLocaleString()}</h3>
            <p className="text-xs text-emerald-600 font-semibold mt-1 flex items-center">
              <ArrowUpRight className="w-3.5 h-3.5 mr-1" /> {totalLitresSold.toLocaleString()} Litres Sold
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Total Tank Stock</span>
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
              <Fuel className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl font-extrabold text-gray-900">{totalTankStock.toLocaleString()} L</h3>
            <p className={`text-xs font-semibold mt-1 ${lowTanks.length > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
              {lowTanks.length > 0 ? `${lowTanks.length} Tank(s) Low Stock` : 'All Tanks Healthy'}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Credit Receivables</span>
            <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl font-extrabold text-gray-900">PKR {totalCreditOutstanding.toLocaleString()}</h3>
            <p className="text-xs text-gray-500 mt-1">{customers.length} Customer Accounts</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Active Nozzles</span>
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
              <Receipt className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl font-extrabold text-gray-900">
              {activeNozzlesCount} / {nozzles.length}
            </h3>
            <p className="text-xs text-gray-500 mt-1">Operational Dispensers</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-bold text-gray-900">Underground Tank Inventory Status</h3>
              <p className="text-xs text-gray-500">Live stock capacity from PostgreSQL</p>
            </div>
            <button
              onClick={() => setCurrentTab('inventory')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition"
            >
              View Inventory →
            </button>
          </div>

          {tanks.length === 0 ? (
            <p className="text-sm text-gray-500 py-8 text-center">
              No tanks configured yet. Add a tank in Fuel Inventory to begin tracking stock.
            </p>
          ) : (
            <div className="space-y-5">
              {tanks.map((tank) => {
                const stock = Number(tank.currentStock);
                const cap = Number(tank.capacityLitres) || 1;
                const percentage = Math.min(100, Math.round((stock / cap) * 100));
                const isLow = stock <= Number(tank.lowStockThreshold);
                const isPetrol = tank.fuelProduct.code === 'PETROL';
                return (
                  <div key={tank.id} className="space-y-2">
                    <div className="flex justify-between items-center text-sm">
                      <div className="flex items-center space-x-2">
                        <span className={`w-3 h-3 rounded-full ${isPetrol ? 'bg-red-500' : 'bg-blue-600'}`}></span>
                        <span className="font-bold text-gray-800">{tank.name}</span>
                        {isLow && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-amber-100 text-amber-800">
                            <AlertTriangle className="w-3 h-3 mr-1" /> Low Stock
                          </span>
                        )}
                      </div>
                      <span className="font-bold text-gray-900">
                        {stock.toLocaleString()} / {cap.toLocaleString()} L ({percentage}%)
                      </span>
                    </div>
                    <div className="w-full bg-gray-100 h-3 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isLow ? 'bg-amber-500' : isPetrol ? 'bg-red-500' : 'bg-blue-600'
                        }`}
                        style={{ width: `${percentage}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col justify-between">
          <div>
            <h3 className="text-lg font-bold text-gray-900 mb-1">Quick Actions</h3>
            <p className="text-xs text-gray-500 mb-6">Common daily pump tasks</p>

            <div className="space-y-3">
              {canCreateSale && (
                <button
                  onClick={() => setCurrentTab('sales')}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 px-4 rounded-xl text-sm font-semibold transition flex items-center justify-between shadow-lg shadow-blue-600/20"
                >
                  <span>Record Meter Reading & Sale</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              )}

              {canOpenShift && (
                <button
                  onClick={() => setCurrentTab('shifts')}
                  className="w-full bg-gray-50 hover:bg-gray-100 text-gray-800 py-3 px-4 rounded-xl text-sm font-semibold transition border border-gray-200 flex items-center justify-between"
                >
                  <span>Open / Reconcile Shift</span>
                  <ArrowUpRight className="w-4 h-4 text-gray-400" />
                </button>
              )}

              {canRecordDelivery && (
                <button
                  onClick={() => setCurrentTab('inventory')}
                  className="w-full bg-gray-50 hover:bg-gray-100 text-gray-800 py-3 px-4 rounded-xl text-sm font-semibold transition border border-gray-200 flex items-center justify-between"
                >
                  <span>Log Fuel Tanker Delivery</span>
                  <ArrowUpRight className="w-4 h-4 text-gray-400" />
                </button>
              )}

              {canRecordCredit && (
                <button
                  onClick={() => setCurrentTab('credit')}
                  className="w-full bg-gray-50 hover:bg-gray-100 text-gray-800 py-3 px-4 rounded-xl text-sm font-semibold transition border border-gray-200 flex items-center justify-between"
                >
                  <span>Record Customer Credit Payment</span>
                  <ArrowUpRight className="w-4 h-4 text-gray-400" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-400">
            <span>Currency: PKR</span>
            <span>PostgreSQL Verified</span>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Recent Meter Readings & Sales</h3>
            <p className="text-xs text-gray-500">Latest dispenser entries from the station</p>
          </div>
          <button
            onClick={() => setCurrentTab('sales')}
            className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition"
          >
            All Sales →
          </button>
        </div>

        {sales.length === 0 ? (
          <p className="text-sm text-gray-500 py-6 text-center">No meter readings recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Date & Nozzle</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4">Opening → Closing</th>
                  <th className="py-3 px-4">Litres Sold</th>
                  <th className="py-3 px-4">Rate (PKR)</th>
                  <th className="py-3 px-4 text-right">Amount (PKR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sales.slice(0, 5).map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50 transition">
                    <td className="py-3 px-4">
                      <p className="font-bold text-gray-900">{r.nozzle.name}</p>
                      <p className="text-xs text-gray-400">{r.readingDate.split('T')[0]}</p>
                    </td>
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
                    <td className="py-3 px-4 font-bold text-gray-900">{Number(r.soldLitres).toLocaleString()} L</td>
                    <td className="py-3 px-4">PKR {Number(r.sale?.pricePerLitre ?? 0).toFixed(2)}</td>
                    <td className="py-3 px-4 text-right font-extrabold text-blue-600">
                      PKR {Number(r.sale?.totalAmount ?? 0).toLocaleString()}
                    </td>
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
