import { CreditTxType, PaymentMode, ShiftStatus } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import type { AuthenticatedUser } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { toNumber } from '../utils/calculations.js';

function assertStationAdmin(user: AuthenticatedUser) {
  if (user.role !== 'admin') {
    throw new AppError(
      'Only the Station Admin (Superadmin) can void or correct records.',
      403,
      'FORBIDDEN'
    );
  }
}

export async function voidFuelSale(authUser: AuthenticatedUser, saleId: string, reason: string) {
  assertStationAdmin(authUser);

  return prisma.$transaction(async (tx) => {
    const sale = await tx.sale.findFirst({
      where: { id: saleId, stationId: authUser.stationId },
      include: {
        meterReading: { include: { nozzle: true } },
        creditTransaction: true,
      },
    });
    if (!sale) {
      throw new AppError('Fuel sale record not found.', 404, 'SALE_NOT_FOUND');
    }
    if (sale.isVoided) {
      throw new AppError('This fuel sale has already been voided.', 409, 'ALREADY_VOIDED');
    }

    const soldLitres = toNumber(sale.litres);
    const totalAmount = toNumber(sale.totalAmount);
    const nozzle = sale.meterReading.nozzle;

    await tx.sale.update({
      where: { id: sale.id },
      data: { isVoided: true, voidReason: reason, voidedAt: new Date() },
    });

    await tx.tank.update({
      where: { id: nozzle.tankId },
      data: { currentStock: { increment: soldLitres } },
    });

    // If this was the latest reading on the nozzle, roll back the nozzle's currentReading
    if (toNumber(nozzle.currentReading) === toNumber(sale.meterReading.closingReading)) {
      await tx.nozzle.update({
        where: { id: nozzle.id },
        data: { currentReading: sale.meterReading.openingReading },
      });
    }

    await tx.shift.update({
      where: { id: sale.shiftId },
      data: {
        totalSales: { decrement: totalAmount },
        ...(sale.paymentMode === PaymentMode.CASH
          ? { cashSales: { decrement: totalAmount } }
          : { creditSales: { decrement: totalAmount } }),
      },
    });

    if (sale.paymentMode === PaymentMode.CREDIT && sale.customerId) {
      await tx.customer.update({
        where: { id: sale.customerId },
        data: { currentBalance: { decrement: totalAmount } },
      });
      if (sale.creditTransaction) {
        await tx.creditTransaction.update({
          where: { id: sale.creditTransaction.id },
          data: { isVoided: true, voidReason: reason, voidedAt: new Date() },
        });
      }
    }

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'SALE_VOIDED_BY_ADMIN',
        entityType: 'Sale',
        entityId: sale.id,
        previousData: {
          nozzle: nozzle.name,
          litres: soldLitres,
          totalAmount,
          paymentMode: sale.paymentMode,
        },
        newData: { isVoided: true, reason },
      },
    });

    return { id: sale.id, isVoided: true, message: 'Fuel sale voided and stock/shift restored.' };
  });
}

export async function voidExpense(authUser: AuthenticatedUser, expenseId: string, reason: string) {
  assertStationAdmin(authUser);

  return prisma.$transaction(async (tx) => {
    const expense = await tx.expense.findFirst({
      where: { id: expenseId, stationId: authUser.stationId },
    });
    if (!expense) {
      throw new AppError('Expense record not found.', 404, 'EXPENSE_NOT_FOUND');
    }
    if (expense.isVoided) {
      throw new AppError('This expense has already been voided.', 409, 'ALREADY_VOIDED');
    }

    const amount = toNumber(expense.amount);

    await tx.expense.update({
      where: { id: expense.id },
      data: { isVoided: true, voidReason: reason, voidedAt: new Date() },
    });

    if (expense.shiftId) {
      await tx.shift.update({
        where: { id: expense.shiftId },
        data: { expensesTotal: { decrement: amount } },
      });
    }

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'EXPENSE_VOIDED_BY_ADMIN',
        entityType: 'Expense',
        entityId: expense.id,
        previousData: { category: expense.category, amount, paidTo: expense.paidTo },
        newData: { isVoided: true, reason },
      },
    });

    return { id: expense.id, isVoided: true, message: 'Expense voided and shift cash updated.' };
  });
}

export async function voidPosSale(authUser: AuthenticatedUser, posSaleId: string, reason: string) {
  assertStationAdmin(authUser);

  return prisma.$transaction(async (tx) => {
    const posSale = await tx.shopSale.findFirst({
      where: { id: posSaleId, stationId: authUser.stationId },
      include: { product: true },
    });
    if (!posSale) {
      throw new AppError('POS sale record not found.', 404, 'POS_SALE_NOT_FOUND');
    }
    if (posSale.isVoided) {
      throw new AppError('This POS sale has already been voided.', 409, 'ALREADY_VOIDED');
    }

    const totalAmount = toNumber(posSale.totalAmount);

    await tx.shopSale.update({
      where: { id: posSale.id },
      data: { isVoided: true, voidReason: reason, voidedAt: new Date() },
    });

    await tx.shopProduct.update({
      where: { id: posSale.productId },
      data: { stockQty: { increment: posSale.quantity } },
    });

    if (posSale.shiftId) {
      await tx.shift.update({
        where: { id: posSale.shiftId },
        data: {
          totalSales: { decrement: totalAmount },
          ...(posSale.paymentMode === PaymentMode.CASH
            ? { cashSales: { decrement: totalAmount } }
            : { creditSales: { decrement: totalAmount } }),
        },
      });
    }

    if (posSale.paymentMode === PaymentMode.CREDIT && posSale.customerId) {
      await tx.customer.update({
        where: { id: posSale.customerId },
        data: { currentBalance: { decrement: totalAmount } },
      });
    }

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'POS_SALE_VOIDED_BY_ADMIN',
        entityType: 'ShopSale',
        entityId: posSale.id,
        previousData: {
          product: posSale.product.name,
          quantity: posSale.quantity,
          totalAmount,
        },
        newData: { isVoided: true, reason },
      },
    });

    return { id: posSale.id, isVoided: true, message: 'POS sale voided and item stock restored.' };
  });
}

export async function voidCreditCollection(
  authUser: AuthenticatedUser,
  txId: string,
  reason: string
) {
  assertStationAdmin(authUser);

  return prisma.$transaction(async (tx) => {
    const creditTx = await tx.creditTransaction.findFirst({
      where: { id: txId, stationId: authUser.stationId },
      include: { customer: true },
    });
    if (!creditTx) {
      throw new AppError('Credit transaction not found.', 404, 'CREDIT_TX_NOT_FOUND');
    }
    if (creditTx.type !== CreditTxType.PAYMENT_RECEIVED) {
      throw new AppError(
        'Only payment collection receipts can be voided here (void the fuel sale instead).',
        400,
        'INVALID_TX_TYPE'
      );
    }
    if (creditTx.isVoided) {
      throw new AppError('This receipt has already been voided.', 409, 'ALREADY_VOIDED');
    }

    const amount = toNumber(creditTx.amount);

    await tx.creditTransaction.update({
      where: { id: creditTx.id },
      data: { isVoided: true, voidReason: reason, voidedAt: new Date() },
    });

    await tx.customer.update({
      where: { id: creditTx.customerId },
      data: { currentBalance: { increment: amount } },
    });

    if (creditTx.shiftId) {
      await tx.shift.update({
        where: { id: creditTx.shiftId },
        data: { cashCollections: { decrement: amount } },
      });
    }

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'CREDIT_COLLECTION_VOIDED_BY_ADMIN',
        entityType: 'CreditTransaction',
        entityId: creditTx.id,
        previousData: { customer: creditTx.customer.name, amount, referenceNo: creditTx.referenceNo },
        newData: { isVoided: true, reason },
      },
    });

    return {
      id: creditTx.id,
      isVoided: true,
      message: 'Credit collection voided and customer balance restored.',
    };
  });
}

export async function reopenClosedShift(
  authUser: AuthenticatedUser,
  shiftId: string,
  reason: string
) {
  assertStationAdmin(authUser);

  return prisma.$transaction(async (tx) => {
    const shift = await tx.shift.findFirst({
      where: { id: shiftId, stationId: authUser.stationId },
    });
    if (!shift) {
      throw new AppError('Shift not found.', 404, 'SHIFT_NOT_FOUND');
    }
    if (shift.status === ShiftStatus.OPEN) {
      throw new AppError('This shift is already open.', 400, 'SHIFT_ALREADY_OPEN');
    }

    const otherOpen = await tx.shift.findFirst({
      where: { stationId: authUser.stationId, status: ShiftStatus.OPEN },
    });
    if (otherOpen) {
      throw new AppError(
        'Close the currently open shift before re-opening an older shift.',
        409,
        'OPEN_SHIFT_EXISTS'
      );
    }

    const updated = await tx.shift.update({
      where: { id: shift.id },
      data: {
        status: ShiftStatus.OPEN,
        closedAt: null,
        closingCash: 0,
        shortageOrExcess: 0,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'SHIFT_REOPENED_BY_ADMIN',
        entityType: 'Shift',
        entityId: shift.id,
        previousData: { status: 'CLOSED', closingCash: toNumber(shift.closingCash) },
        newData: { status: 'OPEN', reason },
      },
    });

    return updated;
  });
}
