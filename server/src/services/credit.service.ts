import { CreditTxType } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import type { AuthenticatedUser } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { parseIsoDateOnly, round2, toNumber } from '../utils/calculations.js';

export async function listCustomers(stationId: string) {
  return prisma.customer.findMany({
    where: { stationId },
    orderBy: { name: 'asc' },
  });
}

export async function createCustomer(
  authUser: AuthenticatedUser,
  input: {
    name: string;
    company: string;
    phone: string;
    vehicleNumber: string;
    creditLimit: number;
  }
) {
  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.create({
      data: {
        stationId: authUser.stationId,
        name: input.name,
        company: input.company,
        phone: input.phone,
        vehicleNumber: input.vehicleNumber,
        creditLimit: input.creditLimit,
        currentBalance: 0,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'CUSTOMER_CREATED',
        entityType: 'Customer',
        entityId: customer.id,
        newData: {
          name: customer.name,
          creditLimit: Number(customer.creditLimit),
        },
      },
    });

    return customer;
  });
}

export async function listCreditTransactions(stationId: string, customerId?: string) {
  return prisma.creditTransaction.findMany({
    where: {
      stationId,
      isVoided: false,
      ...(customerId ? { customerId } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      customer: { select: { id: true, name: true, vehicleNumber: true } },
    },
  });
}

export async function recordCreditCollection(
  authUser: AuthenticatedUser,
  input: {
    customerId: string;
    amount: number;
    txDate: string;
    referenceNo: string;
    notes?: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const lockedCust = await tx.$queryRaw<
      Array<{ id: string; name: string; currentBalance: unknown; isActive: boolean }>
    >`SELECT id, name, "currentBalance", "isActive" FROM "Customer" WHERE id = ${input.customerId} AND "stationId" = ${authUser.stationId} FOR UPDATE`;

    const customer = lockedCust[0];
    if (!customer || !customer.isActive) {
      throw new AppError('Active customer not found in your station.', 404, 'CUSTOMER_NOT_FOUND');
    }

    const prevBalance = toNumber(customer.currentBalance as number);
    if (input.amount > prevBalance) {
      throw new AppError(
        `Payment (PKR ${input.amount.toLocaleString()}) cannot exceed outstanding balance (PKR ${prevBalance.toLocaleString()}).`,
        400,
        'OVERPAYMENT_FORBIDDEN'
      );
    }

    const newBalance = round2(prevBalance - input.amount);

    const openShifts = await tx.$queryRaw<
      Array<{ id: string; cashCollections: unknown }>
    >`SELECT id, "cashCollections" FROM "Shift" WHERE "stationId" = ${authUser.stationId} AND status = 'OPEN' ORDER BY "openedAt" DESC LIMIT 1 FOR UPDATE`;
    const activeShift = openShifts[0];

    await tx.customer.update({
      where: { id: customer.id },
      data: { currentBalance: newBalance },
    });

    if (activeShift) {
      await tx.shift.update({
        where: { id: activeShift.id },
        data: {
          cashCollections: round2(toNumber(activeShift.cashCollections as number) + input.amount),
        },
      });
    }

    const creditTx = await tx.creditTransaction.create({
      data: {
        stationId: authUser.stationId,
        customerId: customer.id,
        shiftId: activeShift?.id ?? null,
        txDate: parseIsoDateOnly(input.txDate),
        type: CreditTxType.PAYMENT_RECEIVED,
        amount: input.amount,
        balanceAfter: newBalance,
        referenceNo: input.referenceNo,
        notes: input.notes ?? null,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'CREDIT_COLLECTION_RECORDED',
        entityType: 'CreditTransaction',
        entityId: creditTx.id,
        previousData: { currentBalance: prevBalance },
        newData: {
          customerId: customer.id,
          amount: input.amount,
          balanceAfter: newBalance,
          referenceNo: input.referenceNo,
          shiftId: activeShift?.id ?? null,
        },
      },
    });

    return creditTx;
  });
}
