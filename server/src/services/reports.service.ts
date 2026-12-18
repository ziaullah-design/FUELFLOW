import { PaymentMode } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { round2, round3, toNumber } from '../utils/calculations.js';

function csvEscape(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  return `"${str.replace(/"/g, '""')}"`;
}

function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  return [
    headers.map(csvEscape).join(','),
    ...rows.map((row) => row.map(csvEscape).join(',')),
  ].join('\n');
}

export async function getReportsSummary(stationId: string) {
  const [sales, expenses, customers, tanks] = await Promise.all([
    prisma.sale.findMany({ where: { stationId, isVoided: false } }),
    prisma.expense.findMany({ where: { stationId, isVoided: false } }),
    prisma.customer.findMany({ where: { stationId } }),
    prisma.tank.findMany({ where: { stationId } }),
  ]);

  let totalSales = 0;
  let cashSales = 0;
  let creditSales = 0;
  let totalLitres = 0;

  for (const s of sales) {
    const amount = toNumber(s.totalAmount);
    totalSales += amount;
    totalLitres += toNumber(s.litres);
    if (s.paymentMode === PaymentMode.CREDIT) {
      creditSales += amount;
    } else {
      cashSales += amount;
    }
  }

  const totalExpenses = expenses.reduce((acc, e) => acc + toNumber(e.amount), 0);
  const totalCreditOutstanding = customers.reduce((acc, c) => acc + toNumber(c.currentBalance), 0);
  const totalTankStock = tanks.reduce((acc, t) => acc + toNumber(t.currentStock), 0);

  return {
    currency: 'PKR',
    totalSales: round2(totalSales),
    cashSales: round2(cashSales),
    creditSales: round2(creditSales),
    totalLitres: round3(totalLitres),
    totalExpenses: round2(totalExpenses),
    netRevenue: round2(totalSales - totalExpenses),
    totalCreditOutstanding: round2(totalCreditOutstanding),
    totalTankStock: round3(totalTankStock),
  };
}

export async function exportSalesCsv(stationId: string): Promise<string> {
  const sales = await prisma.sale.findMany({
    where: { stationId, isVoided: false },
    orderBy: { createdAt: 'desc' },
    include: {
      meterReading: {
        include: { nozzle: { select: { name: true } } },
      },
      customer: { select: { name: true } },
    },
  });

  return toCsv(
    [
      'Sale ID',
      'Date',
      'Shift ID',
      'Nozzle',
      'Payment Mode',
      'Customer',
      'Litres',
      'Price Per Litre (PKR)',
      'Total Amount (PKR)',
    ],
    sales.map((s) => [
      s.id,
      s.meterReading.readingDate.toISOString().split('T')[0],
      s.shiftId,
      s.meterReading.nozzle.name,
      s.paymentMode,
      s.customer?.name ?? '',
      toNumber(s.litres),
      toNumber(s.pricePerLitre),
      toNumber(s.totalAmount),
    ])
  );
}

export async function exportExpensesCsv(stationId: string): Promise<string> {
  const expenses = await prisma.expense.findMany({
    where: { stationId, isVoided: false },
    orderBy: { createdAt: 'desc' },
  });

  return toCsv(
    ['Expense ID', 'Date', 'Shift ID', 'Category', 'Paid To', 'Amount (PKR)', 'Notes'],
    expenses.map((e) => [
      e.id,
      e.expenseDate.toISOString().split('T')[0],
      e.shiftId ?? '',
      e.category,
      e.paidTo,
      toNumber(e.amount),
      e.notes ?? '',
    ])
  );
}
