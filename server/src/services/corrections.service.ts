import { CreditTxType, ExpenseCategory, PaymentMode, ShiftStatus } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import type { AuthenticatedUser } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { calculateSaleAmount, calculateSoldLitres, toNumber } from '../utils/calculations.js';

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

export async function editFuelSale(
  authUser: AuthenticatedUser,
  saleId: string,
  input: {
    closingReading: number;
    testLitres: number;
    paymentMode: PaymentMode;
    customerId?: string | null;
    reason: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const sale = await tx.sale.findFirst({
      where: { id: saleId, stationId: authUser.stationId, isVoided: false },
      include: {
        meterReading: { include: { nozzle: true } },
        creditTransaction: true,
      },
    });
    if (!sale) throw new AppError('Fuel sale not found.', 404, 'SALE_NOT_FOUND');

    const nozzle = sale.meterReading.nozzle;
    const oldLitres = toNumber(sale.litres);
    const oldAmount = toNumber(sale.totalAmount);
    const opening = toNumber(sale.meterReading.openingReading);
    const newLitres = calculateSoldLitres(opening, input.closingReading, input.testLitres);
    if (newLitres <= 0) {
      throw new AppError('Closing meter must exceed opening + test litres.', 400, 'INVALID_METER_READING');
    }

    const price = toNumber(sale.pricePerLitre);
    const newAmount = calculateSaleAmount(newLitres, price);
    const litreDelta = newLitres - oldLitres;

    const tank = await tx.tank.findUnique({ where: { id: nozzle.tankId } });
    if (!tank || toNumber(tank.currentStock) - litreDelta < 0) {
      throw new AppError('Insufficient tank stock for this edited reading.', 400, 'INSUFFICIENT_STOCK');
    }

    await tx.tank.update({
      where: { id: nozzle.tankId },
      data: { currentStock: { decrement: litreDelta } },
    });

    if (toNumber(nozzle.currentReading) === toNumber(sale.meterReading.closingReading)) {
      await tx.nozzle.update({
        where: { id: nozzle.id },
        data: { currentReading: input.closingReading },
      });
    }

    await tx.meterReading.update({
      where: { id: sale.meterReadingId },
      data: {
        closingReading: input.closingReading,
        testLitres: input.testLitres,
        soldLitres: newLitres,
      },
    });

    // Reverse old shift & credit impact, then apply new
    await tx.shift.update({
      where: { id: sale.shiftId },
      data: {
        totalSales: { decrement: oldAmount },
        ...(sale.paymentMode === PaymentMode.CASH
          ? { cashSales: { decrement: oldAmount } }
          : { creditSales: { decrement: oldAmount } }),
      },
    });

    if (sale.paymentMode === PaymentMode.CREDIT && sale.customerId) {
      await tx.customer.update({
        where: { id: sale.customerId },
        data: { currentBalance: { decrement: oldAmount } },
      });
    }

    const targetCustomerId = input.paymentMode === PaymentMode.CREDIT ? input.customerId || null : null;
    if (input.paymentMode === PaymentMode.CREDIT && !targetCustomerId) {
      throw new AppError('Select a fleet customer for credit sale.', 400, 'CUSTOMER_REQUIRED');
    }

    await tx.shift.update({
      where: { id: sale.shiftId },
      data: {
        totalSales: { increment: newAmount },
        ...(input.paymentMode === PaymentMode.CASH
          ? { cashSales: { increment: newAmount } }
          : { creditSales: { increment: newAmount } }),
      },
    });

    if (input.paymentMode === PaymentMode.CREDIT && targetCustomerId) {
      const cust = await tx.customer.update({
        where: { id: targetCustomerId },
        data: { currentBalance: { increment: newAmount } },
      });
      if (sale.creditTransaction) {
        await tx.creditTransaction.update({
          where: { id: sale.creditTransaction.id },
          data: {
            customerId: targetCustomerId,
            amount: newAmount,
            balanceAfter: cust.currentBalance,
            editedByName: authUser.fullName,
            editedByUsername: authUser.username,
            editedAt: new Date(),
            editReason: input.reason,
          },
        });
      }
    } else if (sale.creditTransaction) {
      await tx.creditTransaction.update({
        where: { id: sale.creditTransaction.id },
        data: { isVoided: true, voidReason: `Changed to CASH: ${input.reason}`, voidedAt: new Date() },
      });
    }

    const updated = await tx.sale.update({
      where: { id: sale.id },
      data: {
        paymentMode: input.paymentMode,
        customerId: targetCustomerId,
        litres: newLitres,
        totalAmount: newAmount,
        editedByName: authUser.fullName,
        editedByUsername: authUser.username,
        editedAt: new Date(),
        editReason: input.reason,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'SALE_EDITED',
        entityType: 'Sale',
        entityId: sale.id,
        previousData: { litres: oldLitres, totalAmount: oldAmount, paymentMode: sale.paymentMode },
        newData: { litres: newLitres, totalAmount: newAmount, paymentMode: input.paymentMode, reason: input.reason },
      },
    });

    return updated;
  });
}

export async function editExpense(
  authUser: AuthenticatedUser,
  expenseId: string,
  input: {
    category: ExpenseCategory;
    amount: number;
    paidTo: string;
    notes?: string | null;
    reason: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const expense = await tx.expense.findFirst({
      where: { id: expenseId, stationId: authUser.stationId, isVoided: false },
    });
    if (!expense) throw new AppError('Expense not found.', 404, 'EXPENSE_NOT_FOUND');

    const oldAmount = toNumber(expense.amount);
    const delta = input.amount - oldAmount;

    if (expense.shiftId && delta !== 0) {
      await tx.shift.update({
        where: { id: expense.shiftId },
        data: { expensesTotal: { increment: delta } },
      });
    }

    const updated = await tx.expense.update({
      where: { id: expense.id },
      data: {
        category: input.category,
        amount: input.amount,
        paidTo: input.paidTo,
        notes: input.notes ?? null,
        editedByName: authUser.fullName,
        editedByUsername: authUser.username,
        editedAt: new Date(),
        editReason: input.reason,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'EXPENSE_EDITED',
        entityType: 'Expense',
        entityId: expense.id,
        previousData: { category: expense.category, amount: oldAmount, paidTo: expense.paidTo },
        newData: { category: input.category, amount: input.amount, paidTo: input.paidTo, reason: input.reason },
      },
    });

    return updated;
  });
}

export async function editPosSale(
  authUser: AuthenticatedUser,
  posSaleId: string,
  input: {
    quantity: number;
    paymentMode: PaymentMode;
    customerId?: string | null;
    reason: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const posSale = await tx.shopSale.findFirst({
      where: { id: posSaleId, stationId: authUser.stationId, isVoided: false },
      include: { product: true },
    });
    if (!posSale) throw new AppError('POS sale not found.', 404, 'POS_SALE_NOT_FOUND');

    const qtyDelta = input.quantity - posSale.quantity;
    if (posSale.product.stockQty - qtyDelta < 0) {
      throw new AppError(`Insufficient stock for ${posSale.product.name}.`, 400, 'INSUFFICIENT_POS_STOCK');
    }

    const oldAmount = toNumber(posSale.totalAmount);
    const newAmount = Number((toNumber(posSale.unitPrice) * input.quantity).toFixed(2));

    await tx.shopProduct.update({
      where: { id: posSale.productId },
      data: { stockQty: { decrement: qtyDelta } },
    });

    if (posSale.shiftId) {
      await tx.shift.update({
        where: { id: posSale.shiftId },
        data: {
          totalSales: { decrement: oldAmount },
          ...(posSale.paymentMode === PaymentMode.CASH
            ? { cashSales: { decrement: oldAmount } }
            : { creditSales: { decrement: oldAmount } }),
        },
      });
    }

    if (posSale.paymentMode === PaymentMode.CREDIT && posSale.customerId) {
      await tx.customer.update({
        where: { id: posSale.customerId },
        data: { currentBalance: { decrement: oldAmount } },
      });
    }

    const targetCustId = input.paymentMode === PaymentMode.CREDIT ? input.customerId || null : null;
    if (input.paymentMode === PaymentMode.CREDIT && !targetCustId) {
      throw new AppError('Select a fleet customer for credit POS sale.', 400, 'CUSTOMER_REQUIRED');
    }

    if (posSale.shiftId) {
      await tx.shift.update({
        where: { id: posSale.shiftId },
        data: {
          totalSales: { increment: newAmount },
          ...(input.paymentMode === PaymentMode.CASH
            ? { cashSales: { increment: newAmount } }
            : { creditSales: { increment: newAmount } }),
        },
      });
    }

    if (input.paymentMode === PaymentMode.CREDIT && targetCustId) {
      await tx.customer.update({
        where: { id: targetCustId },
        data: { currentBalance: { increment: newAmount } },
      });
    }

    const updated = await tx.shopSale.update({
      where: { id: posSale.id },
      data: {
        quantity: input.quantity,
        totalAmount: newAmount,
        paymentMode: input.paymentMode,
        customerId: targetCustId,
        editedByName: authUser.fullName,
        editedByUsername: authUser.username,
        editedAt: new Date(),
        editReason: input.reason,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'POS_SALE_EDITED',
        entityType: 'ShopSale',
        entityId: posSale.id,
        previousData: { quantity: posSale.quantity, totalAmount: oldAmount },
        newData: { quantity: input.quantity, totalAmount: newAmount, reason: input.reason },
      },
    });

    return updated;
  });
}

export async function editCreditCollection(
  authUser: AuthenticatedUser,
  txId: string,
  input: {
    amount: number;
    referenceNo: string;
    notes?: string | null;
    reason: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const creditTx = await tx.creditTransaction.findFirst({
      where: { id: txId, stationId: authUser.stationId, isVoided: false },
    });
    if (!creditTx || creditTx.type !== CreditTxType.PAYMENT_RECEIVED) {
      throw new AppError('Credit payment receipt not found.', 404, 'CREDIT_TX_NOT_FOUND');
    }

    const oldAmount = toNumber(creditTx.amount);
    const delta = input.amount - oldAmount;

    const cust = await tx.customer.update({
      where: { id: creditTx.customerId },
      data: { currentBalance: { decrement: delta } },
    });

    if (creditTx.shiftId && delta !== 0) {
      await tx.shift.update({
        where: { id: creditTx.shiftId },
        data: { cashCollections: { increment: delta } },
      });
    }

    const updated = await tx.creditTransaction.update({
      where: { id: creditTx.id },
      data: {
        amount: input.amount,
        balanceAfter: cust.currentBalance,
        referenceNo: input.referenceNo,
        notes: input.notes ?? null,
        editedByName: authUser.fullName,
        editedByUsername: authUser.username,
        editedAt: new Date(),
        editReason: input.reason,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'CREDIT_COLLECTION_EDITED',
        entityType: 'CreditTransaction',
        entityId: creditTx.id,
        previousData: { amount: oldAmount, referenceNo: creditTx.referenceNo },
        newData: { amount: input.amount, referenceNo: input.referenceNo, reason: input.reason },
      },
    });

    return updated;
  });
}
