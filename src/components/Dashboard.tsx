import React, { useState } from 'react';
import {
  Fuel,
  Receipt,
  Users,
  TrendingUp,
  AlertTriangle,
  ArrowUpRight,
  PieChart,
} from 'lucide-react';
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
  const [hoveredSegment, setHoveredSegment] = useState<'cash' | 'credit' | 'expense' | null>(null);

  const totalSalesAmount =
    summary?.totalSales ?? sales.reduce((acc, r) => acc + Number(r.sale?.totalAmount ?? 0), 0);
  const cashSalesAmount =
    summary?.cashSales ??
    sales
      .filter((r) => r.sale?.paymentMode !== 'CREDIT')
      .reduce((acc, r) => acc + Number(r.sale?.totalAmount ?? 0), 0);
  const creditSalesAmount =
    summary?.creditSales ??
    sales
      .filter((r) => r.sale?.paymentMode === 'CREDIT')
      .reduce((acc, r) => acc + Number(r.sale?.totalAmount ?? 0), 0);
  const totalExpensesAmount = summary?.totalExpenses ?? 0;

  const totalLitresSold =
    summary?.totalLitres ?? sales.reduce((acc, r) => acc + Number(r.soldLitres ?? 0), 0);
  const totalTankStock =
    summary?.totalTankStock ?? tanks.reduce((acc, t) => acc + Number(t.currentStock), 0);
  const totalCreditOutstanding =
    summary?.totalCreditOutstanding ??
    customers.reduce((acc, c) => acc + Number(c.currentBalance), 0);

  const activeNozzlesCount = nozzles.filter((n) => n.status === 'ACTIVE').length;
  const lowTanks = tanks.filter((t) => Number(t.currentStock) <= Number(t.lowStockThreshold));

  // SVG Donut geometry
  const donutTotal = Math.max(1, cashSalesAmount + creditSalesAmount + totalExpensesAmount);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const cashLen = (cashSalesAmount / donutTotal) * circumference;
  const creditLen = (creditSalesAmount / donutTotal) * circumference;
  const expenseLen = (totalExpensesAmount / donutTotal) * circumference;

  const centerLabel =
    hoveredSegment === 'cash'
      ? { title: 'Cash Sales', value: cashSalesAmount, color: 'text-emerald-700' }
      : hoveredSegment === 'credit'
        ? { title: 'Credit Sales', value: creditSalesAmount, color: 'text-amber-600' }
        : hoveredSegment === 'expense'
          ? { title: 'Expenses', value: totalExpensesAmount, color: 'text-rose-600' }
          : { title: 'Total Sales', value: totalSalesAmount, color: 'text-[#052E23]' };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <button
          type="button"
          onClick={() => setCurrentTab('sales')}
          className="text-left bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 hover:border-emerald-500/40 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 flex flex-col justify-between cursor-pointer"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Total Sales</span>
            <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-100">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl font-black text-[#052E23]">PKR {totalSalesAmount.toLocaleString()}</h3>
            <p className="text-xs text-emerald-600 font-semibold mt-1 flex items-center">
              <ArrowUpRight className="w-3.5 h-3.5 mr-1" /> {totalLitresSold.toLocaleString()} Litres Sold
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('inventory')}
          className="text-left bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 hover:border-sky-500/40 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 flex flex-col justify-between cursor-pointer"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Total Tank Stock</span>
            <div className="p-2.5 bg-sky-50 text-sky-700 rounded-xl border border-sky-100">
              <Fuel className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl font-black text-[#052E23]">{totalTankStock.toLocaleString()} L</h3>
            <p className={`text-xs font-semibold mt-1 ${lowTanks.length > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
              {lowTanks.length > 0 ? `${lowTanks.length} Tank(s) Low Stock` : 'All Tanks Healthy'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('credit')}
          className="text-left bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 hover:border-amber-500/40 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 flex flex-col justify-between cursor-pointer"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Credit Receivables</span>
            <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl border border-amber-100">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl font-black text-[#052E23]">PKR {totalCreditOutstanding.toLocaleString()}</h3>
            <p className="text-xs text-gray-500 mt-1">{customers.length} Fleet Accounts</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('nozzles')}
          className="text-left bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 hover:border-emerald-500/40 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 flex flex-col justify-between cursor-pointer"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Active Nozzles</span>
            <div className="p-2.5 bg-emerald-900/5 text-[#052E23] rounded-xl border border-emerald-900/10">
              <Receipt className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-2xl font-black text-[#052E23]">
              {activeNozzlesCount} / {nozzles.length}
            </h3>
            <p className="text-xs text-gray-500 mt-1">Operational Dispensers</p>
          </div>
        </button>
      </div>

      {/* Main Middle Grid: Tank Inventory + Interactive Revenue Donut + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-base font-bold text-[#052E23]">Underground Tank Levels</h3>
              <p className="text-xs text-gray-500">Petrol (Emerald) & Diesel (Blue)</p>
            </div>
            <button
              onClick={() => setCurrentTab('inventory')}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 transition cursor-pointer"
            >
              View All →
            </button>
          </div>

          {tanks.length === 0 ? (
            <p className="text-sm text-gray-500 py-8 text-center">
              No tanks configured yet.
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
                    <div className="flex justify-between items-center text-xs">
                      <div className="flex items-center space-x-2">
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            isPetrol ? 'bg-emerald-600' : 'bg-sky-600'
                          }`}
                        ></span>
                        <span className="font-bold text-gray-800">{tank.name}</span>
                        {isLow && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                            <AlertTriangle className="w-3 h-3 mr-0.5" /> Low
                          </span>
                        )}
                      </div>
                      <span className="font-bold text-gray-900">
                        {stock.toLocaleString()} L ({percentage}%)
                      </span>
                    </div>
                    <div className="w-full bg-gray-100 h-3 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isLow ? 'bg-amber-500' : isPetrol ? 'bg-emerald-600' : 'bg-sky-600'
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

        {/* Interactive SVG Revenue Donut Chart */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-[#052E23] flex items-center space-x-2">
                <PieChart className="w-4 h-4 text-emerald-700" />
                <span>Revenue & Cash Mix</span>
              </h3>
              <p className="text-xs text-gray-500">Hover segments to inspect PKR</p>
            </div>
          </div>

          <div className="flex items-center justify-center my-2 relative">
            <svg viewBox="0 0 140 140" className="w-40 h-40 -rotate-90">
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#F1F5F9"
                strokeWidth="16"
              />
              {cashSalesAmount > 0 && (
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#059669"
                  strokeWidth={hoveredSegment === 'cash' ? '19' : '16'}
                  strokeDasharray={`${cashLen} ${circumference}`}
                  strokeDashoffset={0}
                  className="transition-all duration-200 cursor-pointer"
                  onMouseEnter={() => setHoveredSegment('cash')}
                  onMouseLeave={() => setHoveredSegment(null)}
                />
              )}
              {creditSalesAmount > 0 && (
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth={hoveredSegment === 'credit' ? '19' : '16'}
                  strokeDasharray={`${creditLen} ${circumference}`}
                  strokeDashoffset={-cashLen}
                  className="transition-all duration-200 cursor-pointer"
                  onMouseEnter={() => setHoveredSegment('credit')}
                  onMouseLeave={() => setHoveredSegment(null)}
                />
              )}
              {totalExpensesAmount > 0 && (
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#E11D48"
                  strokeWidth={hoveredSegment === 'expense' ? '19' : '16'}
                  strokeDasharray={`${expenseLen} ${circumference}`}
                  strokeDashoffset={-(cashLen + creditLen)}
                  className="transition-all duration-200 cursor-pointer"
                  onMouseEnter={() => setHoveredSegment('expense')}
                  onMouseLeave={() => setHoveredSegment(null)}
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              <span className="text-[10px] font-bold uppercase text-gray-400">
                {centerLabel.title}
              </span>
              <span className={`text-sm font-black ${centerLabel.color}`}>
                PKR {centerLabel.value.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-gray-100 text-[11px] font-semibold">
            <div
              onMouseEnter={() => setHoveredSegment('cash')}
              onMouseLeave={() => setHoveredSegment(null)}
              className="flex items-center space-x-1.5 cursor-pointer"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
              <span className="text-gray-700">Cash</span>
            </div>
            <div
              onMouseEnter={() => setHoveredSegment('credit')}
              onMouseLeave={() => setHoveredSegment(null)}
              className="flex items-center space-x-1.5 cursor-pointer"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <span className="text-gray-700">Credit</span>
            </div>
            <div
              onMouseEnter={() => setHoveredSegment('expense')}
              onMouseLeave={() => setHoveredSegment(null)}
              className="flex items-center space-x-1.5 cursor-pointer"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
              <span className="text-gray-700">Expense</span>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold text-[#052E23] mb-1">Quick Actions</h3>
            <p className="text-xs text-gray-500 mb-5">Common daily pump tasks</p>

            <div className="space-y-3">
              {canCreateSale && (
                <button
                  onClick={() => setCurrentTab('sales')}
                  className="w-full bg-gradient-to-r from-[#052E23] to-[#047857] hover:from-[#04241B] hover:to-[#059669] text-white py-3 px-4 rounded-xl text-sm font-semibold transition-all duration-200 flex items-center justify-between shadow-md shadow-emerald-900/20 cursor-pointer"
                >
                  <span>Record Meter Reading & Sale</span>
                  <ArrowUpRight className="w-4 h-4 text-amber-300" />
                </button>
              )}

              {canOpenShift && (
                <button
                  onClick={() => setCurrentTab('shifts')}
                  className="w-full bg-gray-50 hover:bg-emerald-50 text-gray-800 py-3 px-4 rounded-xl text-sm font-semibold transition border border-gray-200 hover:border-emerald-200 flex items-center justify-between cursor-pointer"
                >
                  <span>Open / Reconcile Shift</span>
                  <ArrowUpRight className="w-4 h-4 text-emerald-700" />
                </button>
              )}

              {canRecordDelivery && (
                <button
                  onClick={() => setCurrentTab('inventory')}
                  className="w-full bg-gray-50 hover:bg-emerald-50 text-gray-800 py-3 px-4 rounded-xl text-sm font-semibold transition border border-gray-200 hover:border-emerald-200 flex items-center justify-between cursor-pointer"
                >
                  <span>Log Fuel Tanker Delivery</span>
                  <ArrowUpRight className="w-4 h-4 text-emerald-700" />
                </button>
              )}

              {canRecordCredit && (
                <button
                  onClick={() => setCurrentTab('credit')}
                  className="w-full bg-gray-50 hover:bg-amber-50 text-gray-800 py-3 px-4 rounded-xl text-sm font-semibold transition border border-gray-200 hover:border-amber-200 flex items-center justify-between cursor-pointer"
                >
                  <span>Record Customer Credit Payment</span>
                  <ArrowUpRight className="w-4 h-4 text-amber-600" />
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

      {/* Recent Meter Readings */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-lg font-bold text-[#052E23]">Recent Meter Readings & Sales</h3>
            <p className="text-xs text-gray-500">Latest dispenser entries from the station</p>
          </div>
          <button
            onClick={() => setCurrentTab('sales')}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 transition cursor-pointer"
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
                  <tr key={r.id} className="hover:bg-emerald-50/40 transition">
                    <td className="py-3 px-4">
                      <p className="font-bold text-gray-900">{r.nozzle.name}</p>
                      <p className="text-xs text-gray-400">{r.readingDate.split('T')[0]}</p>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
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
                    <td className="py-3 px-4 text-right font-extrabold text-emerald-700">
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
