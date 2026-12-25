import React, { useState } from 'react';
import {
  Fuel,
  Users,
  TrendingUp,
  AlertTriangle,
  ArrowRight,
  PieChart,
  Zap,
  Gauge,
  CalendarDays,
  Truck,
  CreditCard,
  ShoppingCart,
  Droplet,
  Banknote,
} from 'lucide-react';
import type {
  CustomerApi,
  NozzleApi,
  ReportsSummaryApi,
  SaleRecordApi,
  TankApi,
} from '../api/types';

interface DashboardProps {
  currentUserName?: string;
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
  currentUserName = 'Admin',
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
  const [hoveredTankId, setHoveredTankId] = useState<string | null>(null);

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
  const maintenanceNozzlesCount = Math.max(0, nozzles.length - activeNozzlesCount);
  const lowTanks = tanks.filter((t) => Number(t.currentStock) <= Number(t.lowStockThreshold));

  // Real calculated Expected Cash & Fuel Stock Value
  const expectedCashAmount = Math.max(0, cashSalesAmount - totalExpensesAmount);
  const totalFuelStockValue = tanks.reduce((acc, tank) => {
    const matchingNozzle = nozzles.find((n) => n.fuelProduct?.code === tank.fuelProduct?.code);
    const rate = Number(matchingNozzle?.pricePerLitre ?? 0);
    return acc + Number(tank.currentStock) * rate;
  }, 0);

  // SVG Donut geometry
  const donutTotal = Math.max(1, cashSalesAmount + creditSalesAmount + totalExpensesAmount);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const cashLen = (cashSalesAmount / donutTotal) * circumference;
  const creditLen = (creditSalesAmount / donutTotal) * circumference;
  const expenseLen = (totalExpensesAmount / donutTotal) * circumference;

  const centerLabel =
    hoveredSegment === 'cash'
      ? { title: 'Cash Sales', value: cashSalesAmount, pct: Math.round((cashSalesAmount / donutTotal) * 100) }
      : hoveredSegment === 'credit'
        ? { title: 'Credit Sales', value: creditSalesAmount, pct: Math.round((creditSalesAmount / donutTotal) * 100) }
        : hoveredSegment === 'expense'
          ? { title: 'Expenses', value: totalExpensesAmount, pct: Math.round((totalExpensesAmount / donutTotal) * 100) }
          : { title: 'Total Sales', value: totalSalesAmount, pct: 100 };

  const firstName = currentUserName.split(' ')[0] || 'Admin';

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-[#0B1F3A] border border-[#122E54] shadow-sm min-h-[124px] flex items-center">
        <div className="relative z-10 flex items-center space-x-4 px-6 py-6 sm:px-8 max-w-xl">
          <div className="w-1 h-12 rounded-full bg-[#F2A900] flex-shrink-0" />
          <div>
            <h1 className="text-[22px] sm:text-[26px] font-bold text-white tracking-tight leading-snug">
              Welcome Back, <span className="text-[#F2A900]">{firstName}!</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Here&apos;s what&apos;s happening at your station today.
            </p>
          </div>
        </div>

        <div className="hidden md:block absolute right-0 top-0 bottom-0 w-[48%] pointer-events-none">
          <img
            src={`${import.meta.env.BASE_URL}station-canopy.jpg`}
            alt="FUELFLOW Station Canopy"
            className="w-full h-full object-cover object-center opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B1F3A] via-[#0B1F3A]/50 to-transparent" />
        </div>
      </div>

      {/* Four Colorful KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 2xl:gap-5">
        <button
          type="button"
          onClick={() => setCurrentTab('sales')}
          className="group ff-kpi-interactive text-left rounded-2xl p-4 2xl:p-5 bg-gradient-to-br from-white via-white to-blue-50/90 border border-blue-200/80 hover:border-[#1677F2] shadow-xs flex items-center space-x-3.5 cursor-pointer"
        >
          <div className="w-11 h-11 rounded-2xl bg-[#1677F2] text-white flex items-center justify-center shadow-sm flex-shrink-0 group-hover:scale-105 group-hover:-rotate-3 transition-transform duration-200">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#1677F2]">Total Sales</p>
            <h3 className="text-[20px] 2xl:text-[24px] font-bold text-[#0B1F3A] tabular-nums leading-tight mt-0.5 whitespace-nowrap">
              PKR {totalSalesAmount.toLocaleString()}
            </h3>
            <p className="text-xs font-medium text-[#16A36A] mt-1 tabular-nums">
              ↑ {totalLitresSold.toLocaleString()} L Sold
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('inventory')}
          className="group ff-kpi-interactive text-left rounded-2xl p-4 2xl:p-5 bg-gradient-to-br from-white via-white to-emerald-50/90 border border-emerald-200/80 hover:border-[#16A36A] shadow-xs flex items-center space-x-3.5 cursor-pointer"
        >
          <div className="w-11 h-11 rounded-2xl bg-[#16A36A] text-white flex items-center justify-center shadow-sm flex-shrink-0 group-hover:scale-105 group-hover:-rotate-3 transition-transform duration-200">
            <Fuel className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#16A36A]">Total Tank Stock</p>
            <h3 className="text-[20px] 2xl:text-[24px] font-bold text-[#0B1F3A] tabular-nums leading-tight mt-0.5 whitespace-nowrap">
              {totalTankStock.toLocaleString()} L
            </h3>
            <p
              className={`text-xs font-medium mt-1 ${
                lowTanks.length > 0 ? 'text-[#F2A900]' : 'text-[#16A36A]'
              }`}
            >
              {lowTanks.length > 0 ? `${lowTanks.length} Tank(s) Low Stock` : '✓ All Tanks Healthy'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('credit')}
          className="group ff-kpi-interactive text-left rounded-2xl p-4 2xl:p-5 bg-gradient-to-br from-white via-white to-amber-50/90 border border-amber-200/80 hover:border-[#F2A900] shadow-xs flex items-center space-x-3.5 cursor-pointer"
        >
          <div className="w-11 h-11 rounded-2xl bg-[#F2A900] text-white flex items-center justify-center shadow-sm flex-shrink-0 group-hover:scale-105 group-hover:-rotate-3 transition-transform duration-200">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#D97706]">Credit Receivables</p>
            <h3 className="text-[20px] 2xl:text-[24px] font-bold text-[#0B1F3A] tabular-nums leading-tight mt-0.5 whitespace-nowrap">
              PKR {totalCreditOutstanding.toLocaleString()}
            </h3>
            <p className="text-xs font-medium text-[#64748B] mt-1 tabular-nums">
              {customers.length} Fleet Accounts
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCurrentTab('nozzles')}
          className="group ff-kpi-interactive text-left rounded-2xl p-4 2xl:p-5 bg-gradient-to-br from-white via-white to-violet-50/90 border border-violet-200/80 hover:border-[#6547E8] shadow-xs flex items-center space-x-3.5 cursor-pointer"
        >
          <div className="w-11 h-11 rounded-2xl bg-[#6547E8] text-white flex items-center justify-center shadow-sm flex-shrink-0 group-hover:scale-105 group-hover:-rotate-3 transition-transform duration-200">
            <Gauge className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#6547E8]">Active Nozzles</p>
            <h3 className="text-[20px] 2xl:text-[24px] font-bold text-[#0B1F3A] tabular-nums leading-tight mt-0.5 whitespace-nowrap">
              {activeNozzlesCount} / {nozzles.length}
            </h3>
            <p className="text-xs font-medium text-[#64748B] mt-1 tabular-nums">
              {maintenanceNozzlesCount > 0
                ? `${maintenanceNozzlesCount} Maintenance`
                : 'All Operational'}
            </p>
          </div>
        </button>
      </div>

      {/* Main Middle Panels: Underground Tank Levels + Dark Navy Revenue Donut + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Underground Tank Levels */}
        <div className="ff-card overflow-hidden flex flex-col justify-between">
          <div>
            <div className="bg-gradient-to-r from-[#0B1F3A] to-[#1677F2] px-5 py-4 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="p-2 rounded-xl bg-white/15 text-white">
                  <Fuel className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-[15px] font-semibold text-white">Underground Tank Levels</h3>
                  <p className="text-[11px] text-blue-100">Petrol &amp; Diesel Storage</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCurrentTab('inventory')}
                className="text-xs font-semibold text-white/90 hover:text-white transition-colors cursor-pointer"
              >
                View Details →
              </button>
            </div>

            <div className="p-5 space-y-4">
              {tanks.length === 0 ? (
                <p className="text-sm text-[#64748B] py-6 text-center">
                  No tanks configured yet.
                </p>
              ) : (
                tanks.map((tank) => {
                  const stock = Number(tank.currentStock);
                  const cap = Number(tank.capacityLitres) || 1;
                  const threshold = Number(tank.lowStockThreshold);
                  const percentage = Math.min(100, Math.round((stock / cap) * 100));
                  const isLow = stock <= threshold;
                  const isPetrol = tank.fuelProduct.code === 'PETROL';
                  const isHovered = hoveredTankId === tank.id;

                  return (
                    <div
                      key={tank.id}
                      onMouseEnter={() => setHoveredTankId(tank.id)}
                      onMouseLeave={() => setHoveredTankId(null)}
                      className="relative space-y-1.5 rounded-xl p-2 -mx-2 hover:bg-[#F4F7FC] transition-colors"
                    >
                      <div className="flex justify-between items-center text-xs">
                        <div className="flex items-center space-x-2 min-w-0">
                          <span
                            className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
                              isLow
                                ? 'bg-[#F2A900]'
                                : isPetrol
                                  ? 'bg-[#16A36A]'
                                  : 'bg-[#1677F2]'
                            }`}
                          />
                          <span className="font-semibold text-[#0B1F3A] leading-snug">{tank.name}</span>
                          {isLow && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                              <AlertTriangle className="w-3 h-3 mr-0.5" /> Low
                            </span>
                          )}
                        </div>
                        <span className="font-bold text-[#0B1F3A] tabular-nums flex-shrink-0 ml-2">
                          {stock.toLocaleString()} L ({percentage}%)
                        </span>
                      </div>

                      <div className="w-full bg-[#E3EAF2] h-2.5 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isLow
                              ? 'bg-[#F2A900]'
                              : isPetrol
                                ? 'bg-[#16A36A]'
                                : 'bg-[#1677F2]'
                          }`}
                          style={{ width: `${percentage}%` }}
                        />
                      </div>

                      {isHovered && (
                        <div className="text-[11px] text-[#64748B] flex items-center justify-between pt-0.5 tabular-nums">
                          <span>Capacity: {cap.toLocaleString()} L</span>
                          <span>Alert Threshold: {threshold.toLocaleString()} L</span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="relative h-28 overflow-hidden border-t border-[#E3EAF2]">
            <img
              src={`${import.meta.env.BASE_URL}tank-farm.jpg`}
              alt="Fuel Storage Tanks"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-white/50 via-transparent to-transparent" />
          </div>
        </div>

        {/* Dark Navy Revenue & Cash Mix */}
        <div className="rounded-2xl bg-[#0B1F3A] border border-[#122E54] shadow-sm p-6 flex flex-col justify-between text-white">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-[#1677F2]/20 text-[#60A5FA] rounded-xl border border-[#1677F2]/30">
                <PieChart className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-[15px] font-semibold text-white">Revenue &amp; Cash Mix</h3>
                <p className="text-[11px] text-slate-300">Hover segments to inspect details</p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#122E54] text-slate-200 border border-[#1E3F6B] tabular-nums">
              {hoveredSegment ? `${centerLabel.pct}% ${centerLabel.title}` : 'Live Mix'}
            </span>
          </div>

          <div className="flex items-center justify-center my-4">
            <div className="relative flex items-center justify-center">
              <svg viewBox="0 0 140 140" className="w-44 h-44 -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#1C3550"
                  strokeWidth="17"
                />
                {cashSalesAmount > 0 && (
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="#1677F2"
                    strokeWidth={hoveredSegment === 'cash' ? '21' : '17'}
                    strokeDasharray={`${cashLen} ${circumference}`}
                    strokeDashoffset={0}
                    className={`transition-all duration-200 cursor-pointer ${
                      hoveredSegment && hoveredSegment !== 'cash' ? 'opacity-35' : 'opacity-100'
                    }`}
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
                    stroke="#F2A900"
                    strokeWidth={hoveredSegment === 'credit' ? '21' : '17'}
                    strokeDasharray={`${creditLen} ${circumference}`}
                    strokeDashoffset={-cashLen}
                    className={`transition-all duration-200 cursor-pointer ${
                      hoveredSegment && hoveredSegment !== 'credit' ? 'opacity-35' : 'opacity-100'
                    }`}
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
                    stroke="#94A3B8"
                    strokeWidth={hoveredSegment === 'expense' ? '21' : '17'}
                    strokeDasharray={`${expenseLen} ${circumference}`}
                    strokeDashoffset={-(cashLen + creditLen)}
                    className={`transition-all duration-200 cursor-pointer ${
                      hoveredSegment && hoveredSegment !== 'expense' ? 'opacity-35' : 'opacity-100'
                    }`}
                    onMouseEnter={() => setHoveredSegment('expense')}
                    onMouseLeave={() => setHoveredSegment(null)}
                  />
                )}
              </svg>
              <div className="absolute w-24 h-24 rounded-full bg-[#071D3B] border border-[#1E3F6B] flex flex-col items-center justify-center text-center pointer-events-none px-1">
                <span className="text-[10px] font-medium text-slate-300">
                  {centerLabel.title}
                </span>
                <span className="text-xs font-bold text-white mt-0.5 leading-tight tabular-nums">
                  PKR {centerLabel.value.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-4 border-t border-[#122E54]">
            <div
              onMouseEnter={() => setHoveredSegment('cash')}
              onMouseLeave={() => setHoveredSegment(null)}
              className={`rounded-xl p-2.5 border transition-colors cursor-pointer ${
                hoveredSegment === 'cash'
                  ? 'bg-[#1677F2]/20 border-[#1677F2]'
                  : 'bg-[#071D3B]/60 border-[#122E54] hover:border-[#1677F2]/60'
              }`}
            >
              <div className="flex items-center space-x-1.5">
                <span className="w-2 h-2 rounded-full bg-[#1677F2]" />
                <span className="text-[11px] font-semibold text-slate-200">Cash</span>
              </div>
              <p className="text-sm font-bold text-white mt-1 tabular-nums">
                {Math.round((cashSalesAmount / donutTotal) * 100)}%
              </p>
            </div>
            <div
              onMouseEnter={() => setHoveredSegment('credit')}
              onMouseLeave={() => setHoveredSegment(null)}
              className={`rounded-xl p-2.5 border transition-colors cursor-pointer ${
                hoveredSegment === 'credit'
                  ? 'bg-[#F2A900]/20 border-[#F2A900]'
                  : 'bg-[#071D3B]/60 border-[#122E54] hover:border-[#F2A900]/60'
              }`}
            >
              <div className="flex items-center space-x-1.5">
                <span className="w-2 h-2 rounded-full bg-[#F2A900]" />
                <span className="text-[11px] font-semibold text-slate-200">Credit</span>
              </div>
              <p className="text-sm font-bold text-white mt-1 tabular-nums">
                {Math.round((creditSalesAmount / donutTotal) * 100)}%
              </p>
            </div>
            <div
              onMouseEnter={() => setHoveredSegment('expense')}
              onMouseLeave={() => setHoveredSegment(null)}
              className={`rounded-xl p-2.5 border transition-colors cursor-pointer ${
                hoveredSegment === 'expense'
                  ? 'bg-slate-400/20 border-slate-400'
                  : 'bg-[#071D3B]/60 border-[#122E54] hover:border-slate-400/60'
              }`}
            >
              <div className="flex items-center space-x-1.5">
                <span className="w-2 h-2 rounded-full bg-slate-400" />
                <span className="text-[11px] font-semibold text-slate-200">Expense</span>
              </div>
              <p className="text-sm font-bold text-white mt-1 tabular-nums">
                {Math.round((totalExpensesAmount / donutTotal) * 100)}%
              </p>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="ff-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center space-x-2.5 mb-1">
              <Zap className="w-4 h-4 text-[#1677F2]" />
              <h3 className="ff-card-title">Quick Actions</h3>
            </div>
            <p className="text-xs text-[#64748B] mb-5">Common daily pump tasks</p>

            <div className="space-y-3">
              {canCreateSale && (
                <button
                  type="button"
                  onClick={() => setCurrentTab('sales')}
                  className="group w-full ff-btn-primary justify-between py-3 px-4"
                >
                  <span className="flex items-center space-x-2.5">
                    <Gauge className="w-4 h-4" />
                    <span>Record Meter Reading &amp; Sale</span>
                  </span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </button>
              )}

              {canOpenShift && (
                <button
                  type="button"
                  onClick={() => setCurrentTab('shifts')}
                  className="group w-full ff-btn-secondary justify-between py-3 px-4 hover:border-[#1677F2]/50"
                >
                  <span className="flex items-center space-x-2.5">
                    <CalendarDays className="w-4 h-4 text-[#0B1F3A]" />
                    <span>Open / Reconcile Shift</span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#64748B] group-hover:text-[#1677F2] group-hover:translate-x-0.5 transition-all" />
                </button>
              )}

              {canRecordDelivery && (
                <button
                  type="button"
                  onClick={() => setCurrentTab('inventory')}
                  className="group w-full ff-btn-secondary justify-between py-3 px-4 hover:border-[#1677F2]/50"
                >
                  <span className="flex items-center space-x-2.5">
                    <Truck className="w-4 h-4 text-[#0B1F3A]" />
                    <span>Log Fuel Tanker Delivery</span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#64748B] group-hover:text-[#1677F2] group-hover:translate-x-0.5 transition-all" />
                </button>
              )}

              {canRecordCredit && (
                <button
                  type="button"
                  onClick={() => setCurrentTab('credit')}
                  className="group w-full ff-btn-secondary justify-between py-3 px-4 hover:border-[#1677F2]/50"
                >
                  <span className="flex items-center space-x-2.5">
                    <CreditCard className="w-4 h-4 text-[#0B1F3A]" />
                    <span>Record Customer Credit Payment</span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#64748B] group-hover:text-[#1677F2] group-hover:translate-x-0.5 transition-all" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-[#E3EAF2] flex items-center justify-between text-xs text-[#64748B]">
            <span>Currency: PKR</span>
            <span>PostgreSQL Verified</span>
          </div>
        </div>
      </div>

      {/* Bottom Performance Analytics Cards (Informational, Real Data) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="ff-card p-5 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#16A36A] border border-emerald-200 flex items-center justify-center flex-shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#64748B]">Daily Revenue</p>
              <p className="text-lg font-bold text-[#0B1F3A] tabular-nums truncate">
                PKR {totalSalesAmount.toLocaleString()}
              </p>
              <p className="text-[11px] font-semibold text-[#16A36A] tabular-nums">
                {sales.length} Recorded Entries
              </p>
            </div>
          </div>
          <svg viewBox="0 0 64 28" className="w-16 h-7 flex-shrink-0" aria-hidden="true">
            <path
              d="M2 24 L14 18 L26 20 L38 11 L50 13 L62 4"
              fill="none"
              stroke="#16A36A"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="ff-card p-5 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#1677F2] border border-blue-200 flex items-center justify-center flex-shrink-0">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#64748B]">Total Litres Sold</p>
              <p className="text-lg font-bold text-[#0B1F3A] tabular-nums truncate">
                {totalLitresSold.toLocaleString()} L
              </p>
              <p className="text-[11px] font-semibold text-[#1677F2] tabular-nums">
                Across {nozzles.length} Nozzles
              </p>
            </div>
          </div>
          <svg viewBox="0 0 64 28" className="w-16 h-7 flex-shrink-0" aria-hidden="true">
            <path
              d="M2 22 L16 20 L28 14 L40 16 L52 8 L62 5"
              fill="none"
              stroke="#1677F2"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="ff-card p-5 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-[#F2A900] border border-amber-200 flex items-center justify-center flex-shrink-0">
              <Banknote className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#64748B]">Expected Cash</p>
              <p className="text-lg font-bold text-[#0B1F3A] tabular-nums truncate">
                PKR {expectedCashAmount.toLocaleString()}
              </p>
              <p className="text-[11px] font-semibold text-[#D97706] tabular-nums">
                Cash − Expenses
              </p>
            </div>
          </div>
          <svg viewBox="0 0 64 28" className="w-16 h-7 flex-shrink-0" aria-hidden="true">
            <path
              d="M2 25 L16 21 L28 19 L40 12 L52 10 L62 4"
              fill="none"
              stroke="#F2A900"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="ff-card p-5 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-violet-50 text-[#6547E8] border border-violet-200 flex items-center justify-center flex-shrink-0">
              <Droplet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#64748B]">Fuel Stock Value</p>
              <p className="text-lg font-bold text-[#0B1F3A] tabular-nums truncate">
                PKR {Math.round(totalFuelStockValue).toLocaleString()}
              </p>
              <p className="text-[11px] font-semibold text-[#6547E8] tabular-nums">
                {tanks.length} Underground Tanks
              </p>
            </div>
          </div>
          <svg viewBox="0 0 64 28" className="w-16 h-7 flex-shrink-0" aria-hidden="true">
            <path
              d="M2 23 L15 19 L27 17 L40 13 L51 8 L62 5"
              fill="none"
              stroke="#6547E8"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>

      {/* Recent Meter Readings */}
      <div className="ff-card p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="ff-section-title">Recent Meter Readings &amp; Sales</h3>
            <p className="text-xs text-[#64748B] mt-0.5">Latest dispenser entries from the station</p>
          </div>
          <button
            type="button"
            onClick={() => setCurrentTab('sales')}
            className="text-xs font-semibold text-[#1677F2] hover:text-[#0B1F3A] transition-colors cursor-pointer"
          >
            All Sales →
          </button>
        </div>

        {sales.length === 0 ? (
          <p className="text-sm text-[#64748B] py-6 text-center">No meter readings recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="ff-table">
              <thead>
                <tr>
                  <th>Date &amp; Nozzle</th>
                  <th>Mode</th>
                  <th>Opening → Closing</th>
                  <th>Litres Sold</th>
                  <th>Rate (PKR)</th>
                  <th className="text-right">Amount (PKR)</th>
                </tr>
              </thead>
              <tbody>
                {sales.slice(0, 5).map((r) => (
                  <tr key={r.id}>
                    <td>
                      <p className="font-semibold text-[#0B1F3A]">{r.nozzle.name}</p>
                      <p className="text-xs text-[#64748B] tabular-nums">{r.readingDate.split('T')[0]}</p>
                    </td>
                    <td>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                          r.sale?.paymentMode === 'CREDIT'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-blue-50 text-[#1677F2] border-blue-200'
                        }`}
                      >
                        {r.sale?.paymentMode || 'CASH'}
                      </span>
                    </td>
                    <td className="tabular-nums text-xs text-[#334155]">
                      {Number(r.openingReading).toLocaleString()} → {Number(r.closingReading).toLocaleString()}
                    </td>
                    <td className="font-semibold text-[#0B1F3A] tabular-nums">
                      {Number(r.soldLitres).toLocaleString()} L
                    </td>
                    <td className="tabular-nums">PKR {Number(r.sale?.pricePerLitre ?? 0).toFixed(2)}</td>
                    <td className="text-right font-bold text-[#0B1F3A] tabular-nums">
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
