import { ExpenseCategory, ShiftStatus } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import type { AuthenticatedUser } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { parseIsoDateOnly, round2, toNumber } from '../utils/calculations.js';

export async function listExpenses(stationId: string) {
  return prisma.expense.findMany({
    where: { stationId, isVoided: false },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      recordedBy: { select: { id: true, username: true, fullName: true } },
    },
  });
}

export async function recordExpense(
  authUser: AuthenticatedUser,
  input: {
    shiftId?: string;
    expenseDate: string;
    category: ExpenseCategory;
    amount: number;
    paidTo: string;
    notes?: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    let targetShiftId: string | null = null;
    let prevExpensesTotal = 0;

    if (input.shiftId) {
      const locked = await tx.$queryRaw<
        Array<{ id: string; status: ShiftStatus; expensesTotal: unknown }>
      >`SELECT id, status, "expensesTotal" FROM "Shift" WHERE id = ${input.shiftId} AND "stationId" = ${authUser.stationId} FOR UPDATE`;

      const shift = locked[0];
      if (!shift || shift.status !== ShiftStatus.OPEN) {
        throw new AppError('Target shift must be open and belong to your station.', 400, 'INVALID_SHIFT');
      }
      targetShiftId = shift.id;
      prevExpensesTotal = toNumber(shift.expensesTotal as number);
    } else {
      const lockedOpen = await tx.$queryRaw<
        Array<{ id: string; expensesTotal: unknown }>
      >`SELECT id, "expensesTotal" FROM "Shift" WHERE "stationId" = ${authUser.stationId} AND status = 'OPEN' ORDER BY "openedAt" DESC LIMIT 1 FOR UPDATE`;

      if (lockedOpen[0]) {
        targetShiftId = lockedOpen[0].id;
        prevExpensesTotal = toNumber(lockedOpen[0].expensesTotal as number);
      }
    }

    const expense = await tx.expense.create({
      data: {
        stationId: authUser.stationId,
        shiftId: targetShiftId,
        recordedById: authUser.id,
        expenseDate: parseIsoDateOnly(input.expenseDate),
        category: input.category,
        amount: input.amount,
        paidTo: input.paidTo,
        notes: input.notes ?? null,
      },
    });

    if (targetShiftId) {
      await tx.shift.update({
        where: { id: targetShiftId },
        data: { expensesTotal: round2(prevExpensesTotal + input.amount) },
      });
    }

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'EXPENSE_RECORDED',
        entityType: 'Expense',
        entityId: expense.id,
        newData: {
          category: expense.category,
          amount: Number(expense.amount),
          paidTo: expense.paidTo,
          shiftId: targetShiftId,
        },
      },
    });

    return expense;
  });
}
