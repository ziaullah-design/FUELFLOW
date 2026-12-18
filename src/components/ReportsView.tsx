import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Download,
  Droplet,
  Fuel,
  Printer,
  ShoppingBag,
  Truck,
  Users,
  WalletCards,
} from 'lucide-react';
import {
  employeesApi,
  inventoryApi,
  posApi,
  reportsApi,
  suppliersApi,
} from '../api/fuelflowApi';
import { printOnePageReport } from '../utils/printReceipt';
import type {
  CreditTxApi,
  CustomerApi,
  DeliveryApi,
  EmployeeApi,
  EmployeePaymentApi,
  ExpenseApi,
  NozzleApi,
  ReportsSummaryApi,
  SaleRecordApi,
  ShiftApi,
  ShopProductApi,
  ShopSaleApi,
  SupplierApi,
  SupplierPaymentApi,
  TankApi,
  TankDipApi,
} from '../api/types';

interface ReportsViewProps {
  stationName?: string;
  summary: ReportsSummaryApi | null;
  sales: SaleRecordApi[];
  shifts: ShiftApi[];
  tanks: TankApi[];
  nozzles: NozzleApi[];
  deliveries: DeliveryApi[];
  expenses: ExpenseApi[];
  customers: CustomerApi[];
  creditTxs: CreditTxApi[];
  suppliers: SupplierApi[];
  canExport: boolean;
}

type ReportTab =
  | 'overview'
  | 'sales'
  | 'shifts'
  | 'inventory'
  | 'credit'
  | 'suppliers'
  | 'expenses'
  | 'pos';

function downloadCsvRows(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function inRange(dateStr: string | undefined | null, from: string, to: string): boolean {
  if (!dateStr) return true;
  const d = String(dateStr).slice(0, 10);
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  stationName = 'FUELFLOW Petrol Station',
  summary,
  sales,
  shifts,
  tanks,
  nozzles,
  deliveries,
  expenses,
  customers,
  creditTxs,
  suppliers,
  canExport,
}) => {
  const [activeReport, setActiveReport] = useState<ReportTab>('overview');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const [dips, setDips] = useState<TankDipApi[]>([]);
  const [posProducts, setPosProducts] = useState<ShopProductApi[]>([]);
  const [posSales, setPosSales] = useState<ShopSaleApi[]>([]);
  const [employees, setEmployees] = useState<EmployeeApi[]>([]);
  const [empPayments, setEmpPayments] = useState<EmployeePaymentApi[]>([]);
  const [supPayments, setSupPayments] = useState<SupplierPaymentApi[]>([]);

  useEffect(() => {
    void (async () => {
      const results = await Promise.allSettled([
        inventoryApi.listDips(),
        posApi.listProducts(),
        posApi.listSales(),
        employeesApi.list(),
        employeesApi.listPayments(),
        suppliersApi.listPayments(),
      ]);
      if (results[0].status === 'fulfilled') setDips(results[0].value);
      if (results[1].status === 'fulfilled') setPosProducts(results[1].value);
      if (results[2].status === 'fulfilled') setPosSales(results[2].value);
      if (results[3].status === 'fulfilled') setEmployees(results[3].value);
      if (results[4].status === 'fulfilled') setEmpPayments(results[4].value);
      if (results[5].status === 'fulfilled') setSupPayments(results[5].value);
    })();
  }, []);

  const filteredSales = sales.filter((s) => inRange(s.readingDate, fromDate, toDate));
  const filteredShifts = shifts.filter((s) => inRange(s.shiftDate, fromDate, toDate));
  const filteredDeliveries = deliveries.filter((d) => inRange(d.deliveryDate, fromDate, toDate));
  const filteredDips = dips.filter((d) => inRange(d.dipDate, fromDate, toDate));
  const filteredExpenses = expenses.filter((e) => inRange(e.expenseDate, fromDate, toDate));
  const filteredCreditTxs = creditTxs.filter((c) => inRange(c.txDate, fromDate, toDate));
  const filteredSupPayments = supPayments.filter((p) => inRange(p.paymentDate, fromDate, toDate));
  const filteredEmpPayments = empPayments.filter((p) => inRange(p.paymentDate, fromDate, toDate));
  const filteredPosSales = posSales.filter((p) => inRange(p.saleDate, fromDate, toDate));

  // Computed totals for filtered date range
  const fuelSalesTotal = filteredSales.reduce((a, r) => a + Number(r.sale?.totalAmount ?? 0), 0);
  const fuelCashTotal = filteredSales
    .filter((r) => r.sale?.paymentMode !== 'CREDIT')
    .reduce((a, r) => a + Number(r.sale?.totalAmount ?? 0), 0);
  const fuelCreditTotal = filteredSales
    .filter((r) => r.sale?.paymentMode === 'CREDIT')
    .reduce((a, r) => a + Number(r.sale?.totalAmount ?? 0), 0);
  const fuelLitresTotal = filteredSales.reduce((a, r) => a + Number(r.soldLitres ?? 0), 0);

  const posSalesTotal = filteredPosSales.reduce((a, p) => a + Number(p.totalAmount ?? 0), 0);
  const expensesTotal = filteredExpenses.reduce((a, e) => a + Number(e.amount ?? 0), 0);
  const payrollTotal = filteredEmpPayments.reduce((a, p) => a + Number(p.amount ?? 0), 0);
  const deliveriesCostTotal = filteredDeliveries.reduce((a, d) => a + Number(d.totalAmount ?? 0), 0);
  const creditCollectionsTotal = filteredCreditTxs
    .filter((c) => c.type === 'PAYMENT_RECEIVED')
    .reduce((a, c) => a + Number(c.amount ?? 0), 0);

  const combinedRevenue = fuelSalesTotal + posSalesTotal;
  const netProfitEstimate = combinedRevenue - expensesTotal - payrollTotal;

  const expenseByCategory = filteredExpenses.reduce<Record<string, number>>((acc, e) => {
    acc[e.category] = (acc[e.category] || 0) + Number(e.amount);
    return acc;
  }, {});
  const maxCategoryAmount = Math.max(1, ...Object.values(expenseByCategory));

  // Nozzle sales breakdown
  const nozzleStats = nozzles.map((n) => {
    const recs = filteredSales.filter((s) => s.nozzleId === n.id);
    const litres = recs.reduce((a, r) => a + Number(r.soldLitres ?? 0), 0);
    const amount = recs.reduce((a, r) => a + Number(r.sale?.totalAmount ?? 0), 0);
    return { nozzle: n, litres, amount, count: recs.length };
  });

  const handleServerExport = async (kind: 'sales' | 'expenses') => {
    setExportError(null);
    setDownloading(true);
    try {
      if (kind === 'sales') await reportsApi.downloadSalesCsv();
      else await reportsApi.downloadExpensesCsv();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to export CSV report.');
    } finally {
      setDownloading(false);
    }
  };

  const handlePrintCurrentReport = () => {
    const dateRangeLabel =
      fromDate || toDate ? `${fromDate || 'Start'} to ${toDate || 'Today'}` : 'All Dates';

    if (activeReport === 'sales') {
      printOnePageReport({
        stationName,
        reportTitle: 'Fuel Sales Report',
        dateRangeLabel,
        kpis: [
          { label: 'Total Fuel Sales', value: `PKR ${fuelSalesTotal.toLocaleString()}` },
          { label: 'Total Litres', value: `${fuelLitresTotal.toLocaleString()} L` },
          { label: 'Cash Sales', value: `PKR ${fuelCashTotal.toLocaleString()}` },
          { label: 'Credit Sales', value: `PKR ${fuelCreditTotal.toLocaleString()}` },
        ],
        tableHeaders: ['Date', 'Nozzle', 'Opening', 'Closing', 'Litres', 'Mode', 'Amount (PKR)'],
        tableRows: filteredSales.slice(0, 35).map((s) => [
          String(s.readingDate).slice(0, 10),
          s.nozzle.name,
          s.openingReading,
          s.closingReading,
          `${Number(s.soldLitres).toLocaleString()} L`,
          s.sale?.paymentMode ?? 'CASH',
          `PKR ${Number(s.sale?.totalAmount ?? 0).toLocaleString()}`,
        ]),
      });
      return;
    }

    if (activeReport === 'shifts') {
      printOnePageReport({
        stationName,
        reportTitle: 'Shift Reconciliation Report',
        dateRangeLabel,
        kpis: [
          { label: 'Shifts Count', value: `${filteredShifts.length}` },
          { label: 'Cash Sales', value: `PKR ${filteredShifts.reduce((a, s) => a + Number(s.cashSales), 0).toLocaleString()}` },
          { label: 'Credit Sales', value: `PKR ${filteredShifts.reduce((a, s) => a + Number(s.creditSales), 0).toLocaleString()}` },
          { label: 'Expenses', value: `PKR ${filteredShifts.reduce((a, s) => a + Number(s.expensesTotal), 0).toLocaleString()}` },
        ],
        tableHeaders: ['Date', 'Shift', 'Cashier', 'Status', 'Expected Cash', 'Closing Cash', 'Short/Excess'],
        tableRows: filteredShifts.slice(0, 35).map((s) => [
          String(s.shiftDate).slice(0, 10),
          s.shiftName,
          s.cashier.fullName,
          s.status,
          `PKR ${Number(s.expectedCash).toLocaleString()}`,
          s.status === 'CLOSED' ? `PKR ${Number(s.closingCash).toLocaleString()}` : 'Open',
          s.status === 'CLOSED' ? `PKR ${Number(s.shortageOrExcess).toLocaleString()}` : '—',
        ]),
      });
      return;
    }

    if (activeReport === 'inventory') {
      printOnePageReport({
        stationName,
        reportTitle: 'Tanks & Physical Dip Report',
        dateRangeLabel,
        kpis: [
          { label: 'Total Tank Stock', value: `${tanks.reduce((a, t) => a + Number(t.currentStock), 0).toLocaleString()} L` },
          { label: 'Tanks Count', value: `${tanks.length}` },
          { label: 'Deliveries', value: `${filteredDeliveries.length}` },
          { label: 'Dip Checks', value: `${filteredDips.length}` },
        ],
        tableHeaders: ['Date', 'Tank', 'System (L)', 'Physical Dip (L)', 'Variance (L)', 'Notes'],
        tableRows: filteredDips.slice(0, 35).map((d) => [
          String(d.dipDate).slice(0, 10),
          d.tank.name,
          Number(d.systemLitres).toLocaleString(),
          Number(d.physicalLitres).toLocaleString(),
          Number(d.varianceLitres).toLocaleString(),
          d.notes || '—',
        ]),
      });
      return;
    }

    if (activeReport === 'credit') {
      printOnePageReport({
        stationName,
        reportTitle: 'Customer Credit Report',
        dateRangeLabel,
        kpis: [
          { label: 'Fleet Accounts', value: `${customers.length}` },
          { label: 'Total Receivables', value: `PKR ${customers.reduce((a, c) => a + Number(c.currentBalance), 0).toLocaleString()}` },
          { label: 'Credit Sales', value: `PKR ${fuelCreditTotal.toLocaleString()}` },
          { label: 'Collections', value: `PKR ${creditCollectionsTotal.toLocaleString()}` },
        ],
        tableHeaders: ['Customer', 'Company', 'Vehicle', 'Phone', 'Limit (PKR)', 'Balance (PKR)'],
        tableRows: customers.slice(0, 35).map((c) => [
          c.name,
          c.company,
          c.vehicleNumber,
          c.phone,
          Number(c.creditLimit).toLocaleString(),
          Number(c.currentBalance).toLocaleString(),
        ]),
      });
      return;
    }

    if (activeReport === 'suppliers') {
      printOnePageReport({
        stationName,
        reportTitle: 'Suppliers & Payables Report',
        dateRangeLabel,
        kpis: [
          { label: 'Suppliers', value: `${suppliers.length}` },
          { label: 'Total Payables', value: `PKR ${suppliers.reduce((a, s) => a + Number(s.currentPayable), 0).toLocaleString()}` },
          { label: 'Tanker Deliveries', value: `${filteredDeliveries.length}` },
          { label: 'Purchases Total', value: `PKR ${deliveriesCostTotal.toLocaleString()}` },
        ],
        tableHeaders: ['Supplier', 'Contact', 'Phone', 'Fuel', 'Payable (PKR)'],
        tableRows: suppliers.slice(0, 35).map((s) => [
          s.name,
          s.contactPerson,
          s.phone,
          s.fuelProduct?.name ?? '—',
          `PKR ${Number(s.currentPayable).toLocaleString()}`,
        ]),
      });
      return;
    }

    if (activeReport === 'expenses') {
      printOnePageReport({
        stationName,
        reportTitle: 'Expenses & Payroll Report',
        dateRangeLabel,
        kpis: [
          { label: 'Station Expenses', value: `PKR ${expensesTotal.toLocaleString()}` },
          { label: 'Staff Payroll', value: `PKR ${payrollTotal.toLocaleString()}` },
          { label: 'Combined Outflow', value: `PKR ${(expensesTotal + payrollTotal).toLocaleString()}` },
          { label: 'Active Staff', value: `${employees.filter((e) => e.isActive).length}` },
        ],
        tableHeaders: ['Date', 'Category', 'Paid To', 'Notes', 'Amount (PKR)'],
        tableRows: filteredExpenses.slice(0, 35).map((e) => [
          String(e.expenseDate).slice(0, 10),
          e.category,
          e.paidTo,
          e.notes || '—',
          `PKR ${Number(e.amount).toLocaleString()}`,
        ]),
      });
      return;
    }

    if (activeReport === 'pos') {
      printOnePageReport({
        stationName,
        reportTitle: 'POS & Lubricants Report',
        dateRangeLabel,
        kpis: [
          { label: 'POS Sales Total', value: `PKR ${posSalesTotal.toLocaleString()}` },
          { label: 'Transactions', value: `${filteredPosSales.length}` },
          { label: 'Catalog Items', value: `${posProducts.length}` },
          { label: 'Units in Stock', value: `${posProducts.reduce((a, p) => a + p.stockQty, 0)}` },
        ],
        tableHeaders: ['Date', 'Item', 'Category', 'Qty', 'Mode', 'Total (PKR)'],
        tableRows: filteredPosSales.slice(0, 35).map((p) => [
          String(p.saleDate).slice(0, 10),
          p.product.name,
          p.product.category,
          p.quantity,
          p.paymentMode,
          `PKR ${Number(p.totalAmount).toLocaleString()}`,
        ]),
      });
      return;
    }

    // Default: Profit & Summary one-page report
    printOnePageReport({
      stationName,
      reportTitle: 'Executive Profit & Station Summary',
      dateRangeLabel,
      kpis: [
        { label: 'Total Fuel + POS Sales', value: `PKR ${combinedRevenue.toLocaleString()}` },
        { label: 'Cash vs Credit', value: `${fuelCashTotal.toLocaleString()} / ${fuelCreditTotal.toLocaleString()}` },
        { label: 'Expenses + Payroll', value: `PKR ${(expensesTotal + payrollTotal).toLocaleString()}` },
        { label: 'Net Operating Cash', value: `PKR ${netProfitEstimate.toLocaleString()}` },
      ],
      tableHeaders: ['Summary Metric', 'Details', 'Amount / Value'],
      tableRows: [
        ['Fuel Sales Revenue', `${fuelLitresTotal.toLocaleString()} Litres Sold`, `PKR ${fuelSalesTotal.toLocaleString()}`],
        ['POS & Lubricants Sales', `${filteredPosSales.length} POS Sale(s)`, `PKR ${posSalesTotal.toLocaleString()}`],
        ['Cash Sales Received', 'Direct Cash at Dispenser & POS', `PKR ${fuelCashTotal.toLocaleString()}`],
        ['Credit Sales Issued', 'Billed to Fleet Accounts', `PKR ${fuelCreditTotal.toLocaleString()}`],
        ['Credit Collections', 'Payments Received from Fleet', `PKR ${creditCollectionsTotal.toLocaleString()}`],
        ['Station Expenses', `${filteredExpenses.length} Expense Entry(s)`, `PKR ${expensesTotal.toLocaleString()}`],
        ['Staff Salaries & Advances', `${filteredEmpPayments.length} Payment(s)`, `PKR ${payrollTotal.toLocaleString()}`],
        ['Customer Credit Receivables', `${customers.length} Fleet Account(s)`, `PKR ${customers.reduce((a, c) => a + Number(c.currentBalance), 0).toLocaleString()}`],
        ['Supplier Payables Owed', `${suppliers.length} Supplier(s)`, `PKR ${suppliers.reduce((a, s) => a + Number(s.currentPayable), 0).toLocaleString()}`],
        ['Underground Tank Stock', `${tanks.length} Tank(s)`, `${tanks.reduce((a, t) => a + Number(t.currentStock), 0).toLocaleString()} L`],
      ],
    });
  };

  const reportTabs: Array<{ id: ReportTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Profit & Summary', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'sales', label: 'Fuel Sales', icon: <Fuel className="w-3.5 h-3.5" /> },
    { id: 'shifts', label: 'Shifts & Cash', icon: <Calendar className="w-3.5 h-3.5" /> },
    { id: 'inventory', label: 'Tanks & Dip', icon: <Droplet className="w-3.5 h-3.5" /> },
    { id: 'credit', label: 'Customer Credit', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'suppliers', label: 'Suppliers', icon: <Truck className="w-3.5 h-3.5" /> },
    { id: 'expenses', label: 'Expenses & Payroll', icon: <WalletCards className="w-3.5 h-3.5" /> },
    { id: 'pos', label: 'POS & Lubricants', icon: <ShoppingBag className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header + Date Filter + Print/Export */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-900/10 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-[#052E23]">
              Complete Station Reports Center
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {stationName} • Filter by date, inspect every module, print reports, or export CSV.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={handlePrintCurrentReport}
              className="bg-white hover:bg-emerald-50 text-[#052E23] border border-emerald-900/20 px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-emerald-700" />
              <span>Print Report</span>
            </button>
            {canExport && (
              <>
                <button
                  disabled={downloading}
                  onClick={() => void handleServerExport('sales')}
                  className="bg-gradient-to-r from-[#052E23] to-[#047857] text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-amber-300" />
                  <span>Fuel Sales CSV</span>
                </button>
                <button
                  disabled={downloading}
                  onClick={() => void handleServerExport('expenses')}
                  className="bg-amber-500 hover:bg-amber-600 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Expenses CSV</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Date Filter Bar */}
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100 print:hidden">
          <span className="text-xs font-bold uppercase text-slate-500">Date Filter:</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#052E23]"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#052E23]"
          />
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
              }}
              className="text-xs font-bold text-emerald-700 underline cursor-pointer"
            >
              Clear Dates
            </button>
          )}
        </div>

        {/* 8 Report Sub-tabs */}
        <div className="flex flex-wrap gap-2 pt-2 print:hidden">
          {reportTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveReport(t.id)}
              className={`inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeReport === t.id
                  ? 'bg-[#052E23] text-white shadow-sm'
                  : 'bg-slate-100 hover:bg-emerald-50 text-slate-700'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {exportError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-4 text-xs font-semibold">
          {exportError}
        </div>
      )}

      {/* 1. PROFIT & SUMMARY */}
      {activeReport === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-gradient-to-br from-[#052E23] to-[#047857] text-white p-6 rounded-2xl shadow-md">
              <p className="text-xs font-bold uppercase text-emerald-200">Total Fuel + POS Sales</p>
              <h3 className="text-2xl font-black mt-1">PKR {combinedRevenue.toLocaleString()}</h3>
              <p className="text-xs text-emerald-100 mt-1">
                {fuelLitresTotal.toLocaleString()} L Fuel + PKR {posSalesTotal.toLocaleString()} POS
              </p>
            </div>
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-900/10">
              <p className="text-xs font-bold uppercase text-slate-400">Cash vs Credit Sales</p>
              <h3 className="text-xl font-black text-emerald-700 mt-1">
                PKR {fuelCashTotal.toLocaleString()} Cash
              </h3>
              <p className="text-xs text-amber-600 font-bold mt-1">
                Credit: PKR {fuelCreditTotal.toLocaleString()} • Collections: PKR {creditCollectionsTotal.toLocaleString()}
              </p>
            </div>
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-900/10">
              <p className="text-xs font-bold uppercase text-slate-400">Expenses & Payroll</p>
              <h3 className="text-xl font-black text-amber-600 mt-1">
                PKR {(expensesTotal + payrollTotal).toLocaleString()}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Station Exp: PKR {expensesTotal.toLocaleString()} • Staff: PKR {payrollTotal.toLocaleString()}
              </p>
            </div>
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-900/10">
              <p className="text-xs font-bold uppercase text-slate-400">Net Operating Cash Flow</p>
              <h3 className={`text-2xl font-black mt-1 ${netProfitEstimate >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                PKR {netProfitEstimate.toLocaleString()}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Stock Value: {summary?.totalTankStock.toLocaleString() ?? '0'} L
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10">
              <h3 className="text-base font-extrabold text-[#052E23] mb-4">Expense Breakdown</h3>
              {Object.keys(expenseByCategory).length === 0 ? (
                <p className="text-sm text-slate-500">No expenses in this date range.</p>
              ) : (
                <div className="space-y-3">
                  {Object.entries(expenseByCategory).map(([cat, amt]) => (
                    <div key={cat} className="space-y-1">
                      <div className="flex justify-between text-xs font-bold">
                        <span className="text-slate-700">{cat}</span>
                        <span className="text-[#052E23]">PKR {amt.toLocaleString()}</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#052E23] to-amber-500 rounded-full"
                          style={{ width: `${Math.round((amt / maxCategoryAmount) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 space-y-3">
              <h3 className="text-base font-extrabold text-[#052E23]">Balance Sheet Snapshot</h3>
              <div className="flex justify-between text-sm py-2 border-b border-slate-100">
                <span className="text-slate-600">Customer Credit Receivables</span>
                <strong className="text-amber-700">
                  PKR {customers.reduce((a, c) => a + Number(c.currentBalance), 0).toLocaleString()}
                </strong>
              </div>
              <div className="flex justify-between text-sm py-2 border-b border-slate-100">
                <span className="text-slate-600">Supplier Payables Owed</span>
                <strong className="text-rose-700">
                  PKR {suppliers.reduce((a, s) => a + Number(s.currentPayable), 0).toLocaleString()}
                </strong>
              </div>
              <div className="flex justify-between text-sm py-2 border-b border-slate-100">
                <span className="text-slate-600">Tanker Fuel Purchases (Period)</span>
                <strong className="text-[#052E23]">PKR {deliveriesCostTotal.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between text-sm py-2">
                <span className="text-slate-600">Active Employees</span>
                <strong className="text-[#052E23]">{employees.filter((e) => e.isActive).length}</strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. FUEL SALES REPORT */}
      {activeReport === 'sales' && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 space-y-5">
          <div className="flex justify-between items-center">
            <h3 className="text-base font-extrabold text-[#052E23]">Fuel Sales by Nozzle & Transactions</h3>
            {canExport && (
              <button
                type="button"
                onClick={() =>
                  downloadCsvRows(
                    'fuelflow_nozzle_sales.csv',
                    ['Date', 'Nozzle', 'Opening', 'Closing', 'Sold Litres', 'Mode', 'Total PKR'],
                    filteredSales.map((s) => [
                      s.readingDate,
                      s.nozzle.name,
                      s.openingReading,
                      s.closingReading,
                      s.soldLitres,
                      s.sale?.paymentMode ?? 'CASH',
                      s.sale?.totalAmount ?? 0,
                    ])
                  )
                }
                className="px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Filtered CSV</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {nozzleStats.map(({ nozzle, litres, amount, count }) => (
              <div key={nozzle.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-bold text-[#052E23]">{nozzle.name}</p>
                <p className="text-lg font-black text-emerald-700 mt-1">PKR {amount.toLocaleString()}</p>
                <p className="text-xs text-slate-500">{litres.toLocaleString()} L • {count} sale(s)</p>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Nozzle</th>
                  <th className="py-2.5 px-3">Meter (Open → Close)</th>
                  <th className="py-2.5 px-3">Litres</th>
                  <th className="py-2.5 px-3">Mode</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSales.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-3">{String(s.readingDate).slice(0, 10)}</td>
                    <td className="py-2.5 px-3 font-bold text-[#052E23]">{s.nozzle.name}</td>
                    <td className="py-2.5 px-3 font-mono">{s.openingReading} → {s.closingReading}</td>
                    <td className="py-2.5 px-3 font-bold">{Number(s.soldLitres).toLocaleString()} L</td>
                    <td className="py-2.5 px-3">{s.sale?.paymentMode ?? 'CASH'}</td>
                    <td className="py-2.5 px-3 text-right font-black">PKR {Number(s.sale?.totalAmount ?? 0).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. SHIFT RECONCILIATION REPORT */}
      {activeReport === 'shifts' && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-base font-extrabold text-[#052E23]">Shift Reconciliation Report</h3>
            {canExport && (
              <button
                type="button"
                onClick={() =>
                  downloadCsvRows(
                    'fuelflow_shifts_report.csv',
                    ['Date', 'Shift', 'Cashier', 'Status', 'Opening', 'Cash Sales', 'Credit Sales', 'Expenses', 'Expected Cash', 'Closing Cash', 'Variance'],
                    filteredShifts.map((s) => [
                      String(s.shiftDate).slice(0, 10),
                      s.shiftName,
                      s.cashier.fullName,
                      s.status,
                      s.openingCash,
                      s.cashSales,
                      s.creditSales,
                      s.expensesTotal,
                      s.expectedCash,
                      s.closingCash,
                      s.shortageOrExcess,
                    ])
                  )
                }
                className="px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Shifts CSV</span>
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Date & Shift</th>
                  <th className="py-2.5 px-3">Cashier</th>
                  <th className="py-2.5 px-3">Cash Sales</th>
                  <th className="py-2.5 px-3">Credit Sales</th>
                  <th className="py-2.5 px-3">Expected Cash</th>
                  <th className="py-2.5 px-3">Closing Cash</th>
                  <th className="py-2.5 px-3 text-right">Short/Excess</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredShifts.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-3 font-bold text-[#052E23]">
                      {String(s.shiftDate).slice(0, 10)} • {s.shiftName} ({s.status})
                    </td>
                    <td className="py-2.5 px-3">{s.cashier.fullName}</td>
                    <td className="py-2.5 px-3">PKR {Number(s.cashSales).toLocaleString()}</td>
                    <td className="py-2.5 px-3">PKR {Number(s.creditSales).toLocaleString()}</td>
                    <td className="py-2.5 px-3 font-bold text-emerald-700">PKR {Number(s.expectedCash).toLocaleString()}</td>
                    <td className="py-2.5 px-3">
                      {s.status === 'CLOSED' ? `PKR ${Number(s.closingCash).toLocaleString()}` : 'Open'}
                    </td>
                    <td className={`py-2.5 px-3 text-right font-black ${Number(s.shortageOrExcess) >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {s.status === 'CLOSED' ? `PKR ${Number(s.shortageOrExcess).toLocaleString()}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. TANKS, DELIVERIES & DIP REPORT */}
      {activeReport === 'inventory' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 space-y-4">
            <h3 className="text-base font-extrabold text-[#052E23]">Underground Tank Stock & Deliveries</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {tanks.map((t) => (
                <div key={t.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex justify-between items-center">
                  <div>
                    <p className="font-bold text-sm text-[#052E23]">{t.name}</p>
                    <p className="text-xs text-slate-500">Capacity: {Number(t.capacityLitres).toLocaleString()} L</p>
                  </div>
                  <p className="text-lg font-black text-emerald-700">{Number(t.currentStock).toLocaleString()} L</p>
                </div>
              ))}
            </div>
            <h4 className="text-xs font-bold uppercase text-slate-400 pt-2">Physical Dip Variance History</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3">Date & Tank</th>
                    <th className="py-2 px-3">System Litres</th>
                    <th className="py-2 px-3">Physical Dip</th>
                    <th className="py-2 px-3 text-right">Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDips.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 px-3 font-bold text-[#052E23]">{String(d.dipDate).slice(0, 10)} • {d.tank.name}</td>
                      <td className="py-2.5 px-3">{Number(d.systemLitres).toLocaleString()} L</td>
                      <td className="py-2.5 px-3">{Number(d.physicalLitres).toLocaleString()} L</td>
                      <td className={`py-2.5 px-3 text-right font-black ${Number(d.varianceLitres) >= 0 ? 'text-emerald-700' : 'text-amber-600'}`}>
                        {Number(d.varianceLitres).toLocaleString()} L
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 5. CUSTOMER CREDIT REPORT */}
      {activeReport === 'credit' && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-base font-extrabold text-[#052E23]">Customer Credit & Collections Report</h3>
            {canExport && (
              <button
                type="button"
                onClick={() =>
                  downloadCsvRows(
                    'fuelflow_credit_accounts.csv',
                    ['Customer', 'Company', 'Vehicle', 'Phone', 'Credit Limit', 'Current Balance'],
                    customers.map((c) => [c.name, c.company, c.vehicleNumber, c.phone, c.creditLimit, c.currentBalance])
                  )
                }
                className="px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Credit CSV</span>
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Customer & Vehicle</th>
                  <th className="py-2.5 px-3">Credit Limit</th>
                  <th className="py-2.5 px-3 text-right">Current Owed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-3 font-bold text-[#052E23]">{c.name} ({c.vehicleNumber})</td>
                    <td className="py-2.5 px-3">PKR {Number(c.creditLimit).toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right font-black text-rose-600">PKR {Number(c.currentBalance).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. SUPPLIERS REPORT */}
      {activeReport === 'suppliers' && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 space-y-4">
          <h3 className="text-base font-extrabold text-[#052E23]">Supplier Payables & Deliveries Report</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {suppliers.map((s) => (
              <div key={s.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex justify-between items-center">
                <div>
                  <p className="font-bold text-sm text-[#052E23]">{s.name}</p>
                  <p className="text-xs text-slate-500">{s.contactPerson} • {s.phone}</p>
                </div>
                <p className="text-base font-black text-rose-700">PKR {Number(s.currentPayable).toLocaleString()}</p>
              </div>
            ))}
          </div>
          <p className="text-xs font-bold text-slate-500 pt-2">
            Payments Made in Period: PKR {filteredSupPayments.reduce((a, p) => a + Number(p.amount), 0).toLocaleString()}
          </p>
        </div>
      )}

      {/* 7. EXPENSES & PAYROLL REPORT */}
      {activeReport === 'expenses' && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 space-y-4">
          <h3 className="text-base font-extrabold text-[#052E23]">Expenses & Staff Payroll Report</h3>
          <p className="text-xs text-slate-600">
            Station Expenses: <strong>PKR {expensesTotal.toLocaleString()}</strong> • Staff Salaries/Advances: <strong>PKR {payrollTotal.toLocaleString()}</strong>
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Paid To</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExpenses.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2.5 px-3">{String(e.expenseDate).slice(0, 10)}</td>
                    <td className="py-2.5 px-3 font-bold">{e.category}</td>
                    <td className="py-2.5 px-3">{e.paidTo}</td>
                    <td className="py-2.5 px-3 text-right font-black text-amber-700">PKR {Number(e.amount).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 8. POS & LUBRICANTS REPORT */}
      {activeReport === 'pos' && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-900/10 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-base font-extrabold text-[#052E23]">POS & Lubricants Sales Report</h3>
            {canExport && (
              <button
                type="button"
                onClick={() =>
                  downloadCsvRows(
                    'fuelflow_pos_sales.csv',
                    ['Date', 'Item', 'Category', 'Quantity', 'Mode', 'Total PKR'],
                    filteredPosSales.map((p) => [
                      String(p.saleDate).slice(0, 10),
                      p.product.name,
                      p.product.category,
                      p.quantity,
                      p.paymentMode,
                      p.totalAmount,
                    ])
                  )
                }
                className="px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export POS CSV</span>
              </button>
            )}
          </div>
          <p className="text-xs text-slate-600">
            Total POS Sales in Period: <strong>PKR {posSalesTotal.toLocaleString()}</strong> • Catalog Items: <strong>{posProducts.length}</strong>
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Item</th>
                  <th className="py-2.5 px-3">Qty</th>
                  <th className="py-2.5 px-3">Mode</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPosSales.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-3">{String(p.saleDate).slice(0, 10)}</td>
                    <td className="py-2.5 px-3 font-bold text-[#052E23]">{p.product.name}</td>
                    <td className="py-2.5 px-3">{p.quantity}</td>
                    <td className="py-2.5 px-3">{p.paymentMode}</td>
                    <td className="py-2.5 px-3 text-right font-black">PKR {Number(p.totalAmount).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
