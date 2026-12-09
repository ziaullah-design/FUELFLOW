import type { Shift } from '../types';

/**
 * Calculates net sold litres from manual nozzle meter readings.
 */
export function calculateSoldLitres(
  openingReading: number,
  closingReading: number,
  testLitres: number
): number {
  return Math.max(0, closingReading - openingReading - Math.max(0, testLitres));
}

/**
 * Calculates total sale amount in PKR.
 */
export function calculateSaleAmount(soldLitres: number, pricePerLitre: number): number {
  return soldLitres * pricePerLitre;
}

/**
 * Calculates expected cash in drawer for a shift:
 * openingCash + cashSales + cashCollections - cashExpenses.
 * Credit sales are excluded from cash receipts.
 */
export function calculateExpectedShiftCash(
  shift: Pick<Shift, 'openingCash' | 'totalSales' | 'creditSales' | 'expenses' | 'cashCollections'>
): number {
  const cashSales = Math.max(0, shift.totalSales - shift.creditSales);
  const cashCollections = shift.cashCollections ?? 0;
  return shift.openingCash + cashSales + cashCollections - shift.expenses;
}
