import { Prisma } from '@prisma/client';

export function toNumber(value: Prisma.Decimal | number | string): number {
  return Number(value);
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function calculateSoldLitres(
  openingReading: number,
  closingReading: number,
  testLitres: number
): number {
  return round3(Math.max(0, closingReading - openingReading - Math.max(0, testLitres)));
}

export function calculateSaleAmount(soldLitres: number, pricePerLitre: number): number {
  return round2(soldLitres * pricePerLitre);
}

export function calculateExpectedShiftCash(shift: {
  openingCash: Prisma.Decimal | number;
  cashSales: Prisma.Decimal | number;
  cashCollections: Prisma.Decimal | number;
  expensesTotal: Prisma.Decimal | number;
}): number {
  return round2(
    toNumber(shift.openingCash) +
      toNumber(shift.cashSales) +
      toNumber(shift.cashCollections) -
      toNumber(shift.expensesTotal)
  );
}

export function parseIsoDateOnly(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}
