import { ShiftName, ShiftStatus } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import type { AuthenticatedUser } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  calculateExpectedShiftCash,
  parseIsoDateOnly,
  round2,
  toNumber,
} from '../utils/calculations.js';

export async function listShifts(stationId: string) {
  const shifts = await prisma.shift.findMany({
    where: { stationId },
    orderBy: { openedAt: 'desc' },
    take: 100,
    include: {
      cashier: { select: { id: true, username: true, fullName: true } },
    },
  });

  return shifts.map((s) => ({
    ...s,
    expectedCash: calculateExpectedShiftCash(s),
  }));
}

export async function openShift(
  authUser: AuthenticatedUser,
  input: {
    shiftName: ShiftName;
    shiftDate: string;
    openingCash: number;
  }
) {
  return prisma.$transaction(async (tx) => {
    // Lock station row to serialize concurrent shift opens
    await tx.$queryRaw`SELECT id FROM "Station" WHERE id = ${authUser.stationId} FOR UPDATE`;

    const existingOpen = await tx.shift.findFirst({
      where: { stationId: authUser.stationId, status: ShiftStatus.OPEN },
    });

    if (existingOpen) {
      throw new AppError(
        'An open shift already exists for this station. Close it before opening a new shift.',
        409,
        'OPEN_SHIFT_EXISTS'
      );
    }

    const shift = await tx.shift.create({
      data: {
        stationId: authUser.stationId,
        cashierId: authUser.id,
        shiftName: input.shiftName,
        shiftDate: parseIsoDateOnly(input.shiftDate),
        status: ShiftStatus.OPEN,
        openingCash: input.openingCash,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'SHIFT_OPENED',
        entityType: 'Shift',
        entityId: shift.id,
        newData: {
          shiftName: shift.shiftName,
          openingCash: Number(shift.openingCash),
        },
      },
    });

    return {
      ...shift,
      expectedCash: calculateExpectedShiftCash(shift),
    };
  });
}

export async function closeShift(
  authUser: AuthenticatedUser,
  shiftId: string,
  closingCash: number
) {
  return prisma.$transaction(async (tx) => {
    const lockedShifts = await tx.$queryRaw<
      Array<{
        id: string;
        status: ShiftStatus;
        openingCash: unknown;
        cashSales: unknown;
        cashCollections: unknown;
        expensesTotal: unknown;
      }>
    >`SELECT id, status, "openingCash", "cashSales", "cashCollections", "expensesTotal" FROM "Shift" WHERE id = ${shiftId} AND "stationId" = ${authUser.stationId} FOR UPDATE`;

    const shift = lockedShifts[0];
    if (!shift) {
      throw new AppError('Shift not found in your station.', 404, 'SHIFT_NOT_FOUND');
    }
    if (shift.status !== ShiftStatus.OPEN) {
      throw new AppError('Shift is already closed.', 409, 'SHIFT_ALREADY_CLOSED');
    }

    const expectedCash = calculateExpectedShiftCash({
      openingCash: toNumber(shift.openingCash as number),
      cashSales: toNumber(shift.cashSales as number),
      cashCollections: toNumber(shift.cashCollections as number),
      expensesTotal: toNumber(shift.expensesTotal as number),
    });
    const shortageOrExcess = round2(closingCash - expectedCash);

    const closed = await tx.shift.update({
      where: { id: shift.id },
      data: {
        status: ShiftStatus.CLOSED,
        closingCash,
        shortageOrExcess,
        closedAt: new Date(),
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'SHIFT_CLOSED',
        entityType: 'Shift',
        entityId: closed.id,
        previousData: { status: ShiftStatus.OPEN },
        newData: {
          status: ShiftStatus.CLOSED,
          expectedCash,
          closingCash,
          shortageOrExcess,
        },
      },
    });

    return {
      ...closed,
      expectedCash,
    };
  });
}
