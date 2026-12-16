import React, { useState } from 'react';
import { Download, BarChart3 } from 'lucide-react';
import { reportsApi } from '../api/fuelflowApi';
import type { ExpenseApi, ReportsSummaryApi } from '../api/types';

interface ReportsViewProps {
  summary: ReportsSummaryApi | null;
  expenses: ExpenseApi[];
  canExport: boolean;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ summary, expenses, canExport }) => {
  const [exportError, setExportError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async (kind: 'sales' | 'expenses') => {
    setExportError(null);
    setDownloading(true);
    try {
      if (kind === 'sales') {
        await reportsApi.downloadSalesCsv();
      } else {
        await reportsApi.downloadExpensesCsv();
      }
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to export CSV report.');
    } finally {
      setDownloading(false);
    }
  };

  const expenseByCategory = expenses.reduce<Record<string, number>>((acc, e) => {
    acc[e.category] = (acc[e.category] || 0) + Number(e.amount);
    return acc;
  }, {});
  const maxCategoryAmount = Math.max(1, ...Object.values(expenseByCategory));

  const totalSales = summary?.totalSales || 0;
  const cashPct = totalSales > 0 ? Math.round(((summary?.cashSales || 0) / totalSales) * 100) : 0;
  const creditPct = totalSales > 0 ? 100 - cashPct : 0;

  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-900/10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#052E23]">Financial Reports & CSV Export</h2>
          <p className="text-xs text-gray-500 mt-0.5">Live PostgreSQL station performance summaries, visual charts, and CSV exports.</p>
        </div>
        {canExport && (
          <div className="flex gap-3">
            <button
              disabled={downloading}
              onClick={() => void handleDownload('sales')}
              className="bg-gradient-to-r from-[#052E23] to-[#047857] hover:from-[#04241B] hover:to-[#059669] disabled:opacity-60 text-white px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center space-x-2 shadow-md shadow-emerald-900/20 transition cursor-pointer"
            >
              <Download className="w-4 h-4 text-amber-300" />
              <span>Export Sales CSV</span>
            </button>
            <button
              disabled={downloading}
              onClick={() => void handleDownload('expenses')}
              className="bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center space-x-2 transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export Expenses CSV</span>
            </button>
          </div>
        )}
      </div>

      {exportError && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-xs font-semibold">
          {exportError}
        </div>
      )}

      {!summary ? (
        <div className="bg-white p-8 rounded-2xl shadow-sm border border-emerald-900/10 text-center text-sm text-gray-500">
          Summary report data is unavailable or loading.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-900/10">
              <p className="text-xs font-semibold text-gray-400 uppercase">Total Sales Revenue</p>
              <h3 className="text-2xl font-black text-[#052E23] mt-1">PKR {summary.totalSales.toLocaleString()}</h3>
              <p className="text-xs text-emerald-600 font-semibold mt-1">{summary.totalLitres.toLocaleString()} Litres Delivered</p>
            </div>
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-900/10">
              <p className="text-xs font-semibold text-gray-400 uppercase">Total Station Expenses</p>
              <h3 className="text-2xl font-black text-amber-600 mt-1">PKR {summary.totalExpenses.toLocaleString()}</h3>
              <p className="text-xs text-gray-500 font-semibold mt-1">
                Cash Sales: PKR {summary.cashSales.toLocaleString()}
              </p>
            </div>
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-900/10">
              <p className="text-xs font-semibold text-gray-400 uppercase">Net Revenue (Sales - Exp)</p>
              <h3 className="text-2xl font-black text-emerald-700 mt-1">PKR {summary.netRevenue.toLocaleString()}</h3>
              <p className="text-xs text-amber-600 font-semibold mt-1">
                Credit Sales: PKR {summary.creditSales.toLocaleString()}
              </p>
            </div>
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-900/10">
              <p className="text-xs font-semibold text-gray-400 uppercase">Total Credit Outstanding</p>
              <h3 className="text-2xl font-black text-rose-600 mt-1">PKR {summary.totalCreditOutstanding.toLocaleString()}</h3>
              <p className="text-xs text-gray-500 font-semibold mt-1">
                Tank Stock: {summary.totalTankStock.toLocaleString()} L
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-900/10 space-y-4">
              <h3 className="text-lg font-bold text-[#052E23] flex items-center">
                <BarChart3 className="w-5 h-5 mr-2 text-emerald-700" /> Sales Mix (Cash vs Credit)
              </h3>
              {totalSales === 0 ? (
                <p className="text-sm text-gray-500 py-4">No sales recorded yet.</p>
              ) : (
                <div className="space-y-4">
                  <div className="w-full h-5 rounded-full overflow-hidden bg-gray-100 flex">
                    <div className="bg-emerald-600 h-full transition-all duration-500" style={{ width: `${cashPct}%` }} />
                    <div className="bg-amber-500 h-full transition-all duration-500" style={{ width: `${creditPct}%` }} />
                  </div>
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-emerald-700">Cash Sales: PKR {summary.cashSales.toLocaleString()} ({cashPct}%)</span>
                    <span className="text-amber-700">Credit Sales: PKR {summary.creditSales.toLocaleString()} ({creditPct}%)</span>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-emerald-900/10 space-y-4">
              <h3 className="text-lg font-bold text-[#052E23] flex items-center">
                <BarChart3 className="w-5 h-5 mr-2 text-amber-500" /> Expenses by Category
              </h3>
              {Object.keys(expenseByCategory).length === 0 ? (
                <p className="text-sm text-gray-500 py-4">No expenses recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {Object.entries(expenseByCategory).map(([cat, amt]) => (
                    <div key={cat} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-gray-700">{cat}</span>
                        <span className="text-gray-900">PKR {amt.toLocaleString()}</span>
                      </div>
                      <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-amber-500 to-amber-400 rounded-full transition-all duration-500"
                          style={{ width: `${Math.round((amt / maxCategoryAmount) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
