import { EmployeePaymentType, ExpenseCategory, ShiftName, ShiftStatus } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import type { AuthenticatedUser } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { parseIsoDateOnly, round2, toNumber } from '../utils/calculations.js';

export async function listEmployees(stationId: string) {
  return prisma.employee.findMany({
    where: { stationId },
    orderBy: { fullName: 'asc' },
  });
}

export async function listEmployeePayments(stationId: string) {
  return prisma.employeePayment.findMany({
    where: { stationId },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      employee: { select: { id: true, fullName: true, designation: true } },
    },
  });
}

export async function createEmployee(
  authUser: AuthenticatedUser,
  input: {
    fullName: string;
    designation: string;
    phone: string;
    cnic?: string;
    monthlySalary: number;
    shiftPreference?: ShiftName;
    joinedDate: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const employee = await tx.employee.create({
      data: {
        stationId: authUser.stationId,
        fullName: input.fullName,
        designation: input.designation,
        phone: input.phone,
        cnic: input.cnic ?? null,
        monthlySalary: input.monthlySalary,
        shiftPreference: input.shiftPreference ?? null,
        joinedDate: parseIsoDateOnly(input.joinedDate),
        isActive: true,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'EMPLOYEE_CREATED',
        entityType: 'Employee',
        entityId: employee.id,
        newData: {
          fullName: employee.fullName,
          designation: employee.designation,
          monthlySalary: Number(employee.monthlySalary),
        },
      },
    });

    return employee;
  });
}

export async function updateEmployee(
  authUser: AuthenticatedUser,
  employeeId: string,
  updates: {
    designation?: string;
    phone?: string;
    monthlySalary?: number;
    shiftPreference?: ShiftName | null;
    isActive?: boolean;
  }
) {
  const existing = await prisma.employee.findFirst({
    where: { id: employeeId, stationId: authUser.stationId },
  });
  if (!existing) {
    throw new AppError('Employee not found in your station.', 404, 'EMPLOYEE_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.employee.update({
      where: { id: existing.id },
      data: {
        ...(updates.designation !== undefined ? { designation: updates.designation } : {}),
        ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
        ...(updates.monthlySalary !== undefined ? { monthlySalary: updates.monthlySalary } : {}),
        ...(updates.shiftPreference !== undefined ? { shiftPreference: updates.shiftPreference } : {}),
        ...(updates.isActive !== undefined ? { isActive: updates.isActive } : {}),
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'EMPLOYEE_UPDATED',
        entityType: 'Employee',
        entityId: updated.id,
        previousData: {
          designation: existing.designation,
          monthlySalary: Number(existing.monthlySalary),
          isActive: existing.isActive,
        },
        newData: {
          designation: updated.designation,
          monthlySalary: Number(updated.monthlySalary),
          isActive: updated.isActive,
        },
      },
    });

    return updated;
  });
}

export async function recordEmployeePayment(
  authUser: AuthenticatedUser,
  employeeId: string,
  input: {
    type: EmployeePaymentType;
    amount: number;
    paymentDate: string;
    notes?: string;
    recordAsShiftExpense?: boolean;
  }
) {
  return prisma.$transaction(async (tx) => {
    const employee = await tx.employee.findFirst({
      where: { id: employeeId, stationId: authUser.stationId },
    });
    if (!employee || !employee.isActive) {
      throw new AppError('Active employee not found in your station.', 404, 'EMPLOYEE_NOT_FOUND');
    }

    const paymentDate = parseIsoDateOnly(input.paymentDate);
    const payment = await tx.employeePayment.create({
      data: {
        stationId: authUser.stationId,
        employeeId: employee.id,
        recordedById: authUser.id,
        paymentDate,
        type: input.type,
        amount: input.amount,
        notes: input.notes ?? null,
      },
    });

    if (input.recordAsShiftExpense) {
      const openShifts = await tx.$queryRaw<
        Array<{ id: string; status: ShiftStatus; expensesTotal: unknown }>
      >`SELECT id, status, "expensesTotal" FROM "Shift" WHERE "stationId" = ${authUser.stationId} AND status = 'OPEN' ORDER BY "openedAt" DESC LIMIT 1 FOR UPDATE`;
      const activeShift = openShifts[0];

      await tx.expense.create({
        data: {
          stationId: authUser.stationId,
          shiftId: activeShift?.id ?? null,
          recordedById: authUser.id,
          expenseDate: paymentDate,
          category: ExpenseCategory.SALARY,
          amount: input.amount,
          paidTo: employee.fullName,
          notes: input.notes ?? `${input.type} payment`,
        },
      });

      if (activeShift) {
        await tx.shift.update({
          where: { id: activeShift.id },
          data: {
            expensesTotal: round2(toNumber(activeShift.expensesTotal as number) + input.amount),
          },
        });
      }
    }

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'EMPLOYEE_PAYMENT_RECORDED',
        entityType: 'EmployeePayment',
        entityId: payment.id,
        newData: {
          employeeId: employee.id,
          fullName: employee.fullName,
          type: input.type,
          amount: input.amount,
          recordAsShiftExpense: Boolean(input.recordAsShiftExpense),
        },
      },
    });

    return payment;
  });
}
