import { PaymentMode, ShiftStatus } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import type { AuthenticatedUser } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

export async function listShopProducts(stationId: string) {
  return prisma.shopProduct.findMany({
    where: { stationId },
    orderBy: { name: 'asc' },
  });
}

export async function createShopProduct(
  user: AuthenticatedUser,
  input: { name: string; category: string; unitPrice: number; stockQty: number }
) {
  const existing = await prisma.shopProduct.findUnique({
    where: { stationId_name: { stationId: user.stationId, name: input.name } },
  });
  if (existing) {
    throw new AppError(`Item "${input.name}" already exists in your POS catalog.`, 409, 'ITEM_EXISTS');
  }

  return prisma.$transaction(async (tx) => {
    const product = await tx.shopProduct.create({
      data: {
        stationId: user.stationId,
        name: input.name,
        category: input.category,
        unitPrice: input.unitPrice,
        stockQty: input.stockQty,
        isActive: true,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: user.stationId,
        actorId: user.id,
        action: 'POS_PRODUCT_CREATED',
        entityType: 'ShopProduct',
        entityId: product.id,
        newData: { name: product.name, unitPrice: Number(product.unitPrice), stockQty: product.stockQty },
      },
    });

    return product;
  });
}

export async function restockShopProduct(
  user: AuthenticatedUser,
  productId: string,
  addQty: number,
  unitPrice?: number
) {
  const product = await prisma.shopProduct.findFirst({
    where: { id: productId, stationId: user.stationId },
  });
  if (!product) {
    throw new AppError('POS item not found.', 404, 'POS_PRODUCT_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.shopProduct.update({
      where: { id: product.id },
      data: {
        stockQty: { increment: addQty },
        ...(unitPrice !== undefined ? { unitPrice } : {}),
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: user.stationId,
        actorId: user.id,
        action: 'POS_PRODUCT_RESTOCKED',
        entityType: 'ShopProduct',
        entityId: product.id,
        previousData: { stockQty: product.stockQty, unitPrice: Number(product.unitPrice) },
        newData: { stockQty: updated.stockQty, unitPrice: Number(updated.unitPrice) },
      },
    });

    return updated;
  });
}

export async function listShopSales(stationId: string) {
  return prisma.shopSale.findMany({
    where: { stationId, isVoided: false },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      product: { select: { id: true, name: true, category: true } },
      soldBy: { select: { id: true, fullName: true, username: true } },
      shift: { select: { id: true, shiftName: true, shiftDate: true } },
    },
  });
}

export async function recordShopSale(
  user: AuthenticatedUser,
  input: {
    productId: string;
    quantity: number;
    paymentMode: PaymentMode;
    saleDate: string;
    customerId?: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const product = await tx.shopProduct.findFirst({
      where: { id: input.productId, stationId: user.stationId, isActive: true },
    });
    if (!product) {
      throw new AppError('Selected POS item not found.', 404, 'POS_PRODUCT_NOT_FOUND');
    }
    if (product.stockQty < input.quantity) {
      throw new AppError(
        `Insufficient stock for ${product.name} (${product.stockQty} available).`,
        400,
        'INSUFFICIENT_POS_STOCK'
      );
    }

    const openShift = await tx.shift.findFirst({
      where: { stationId: user.stationId, status: ShiftStatus.OPEN },
      orderBy: { openedAt: 'desc' },
    });

    const unitPrice = Number(product.unitPrice);
    const totalAmount = Number((unitPrice * input.quantity).toFixed(2));

    if (input.paymentMode === PaymentMode.CREDIT) {
      if (!input.customerId) {
        throw new AppError('Select a fleet customer for credit POS sale.', 400, 'CUSTOMER_REQUIRED');
      }
      const customer = await tx.customer.findFirst({
        where: { id: input.customerId, stationId: user.stationId },
      });
      if (!customer) {
        throw new AppError('Customer account not found.', 404, 'CUSTOMER_NOT_FOUND');
      }
      const nextBalance = Number(customer.currentBalance) + totalAmount;
      await tx.customer.update({
        where: { id: customer.id },
        data: { currentBalance: nextBalance },
      });
      await tx.creditTransaction.create({
        data: {
          stationId: user.stationId,
          customerId: customer.id,
          shiftId: openShift?.id ?? null,
          txDate: new Date(input.saleDate),
          type: 'FUEL_PURCHASE',
          amount: totalAmount,
          balanceAfter: nextBalance,
          referenceNo: `POS-${Date.now().toString().slice(-5)}`,
          notes: `POS: ${input.quantity}x ${product.name}`,
        },
      });
    }

    await tx.shopProduct.update({
      where: { id: product.id },
      data: { stockQty: { decrement: input.quantity } },
    });

    if (openShift) {
      await tx.shift.update({
        where: { id: openShift.id },
        data: {
          totalSales: { increment: totalAmount },
          ...(input.paymentMode === PaymentMode.CASH
            ? { cashSales: { increment: totalAmount } }
            : { creditSales: { increment: totalAmount } }),
        },
      });
    }

    const sale = await tx.shopSale.create({
      data: {
        stationId: user.stationId,
        shiftId: openShift?.id ?? null,
        productId: product.id,
        soldById: user.id,
        saleDate: new Date(input.saleDate),
        quantity: input.quantity,
        unitPrice,
        totalAmount,
        paymentMode: input.paymentMode,
        customerId: input.paymentMode === PaymentMode.CREDIT ? input.customerId! : null,
      },
      include: {
        product: { select: { id: true, name: true, category: true } },
        soldBy: { select: { id: true, fullName: true, username: true } },
        shift: { select: { id: true, shiftName: true, shiftDate: true } },
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: user.stationId,
        actorId: user.id,
        action: 'POS_SALE_RECORDED',
        entityType: 'ShopSale',
        entityId: sale.id,
        newData: {
          product: product.name,
          quantity: input.quantity,
          totalAmount,
          paymentMode: input.paymentMode,
        },
      },
    });

    return sale;
  });
}
