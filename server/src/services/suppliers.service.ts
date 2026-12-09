import { prisma } from '../db/prisma.js';
import type { AuthenticatedUser } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { parseIsoDateOnly, round2, toNumber } from '../utils/calculations.js';

export async function listSuppliers(stationId: string) {
  return prisma.supplier.findMany({
    where: { stationId },
    orderBy: { name: 'asc' },
    include: {
      fuelProduct: { select: { id: true, name: true, code: true } },
    },
  });
}

export async function createSupplier(
  authUser: AuthenticatedUser,
  input: {
    name: string;
    fuelProductId?: string;
    contactPerson: string;
    phone: string;
    email?: string;
  }
) {
  if (input.fuelProductId) {
    const product = await prisma.fuelProduct.findFirst({
      where: { id: input.fuelProductId, stationId: authUser.stationId },
    });
    if (!product) {
      throw new AppError('Fuel product not found in your station.', 404, 'FUEL_PRODUCT_NOT_FOUND');
    }
  }

  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.create({
      data: {
        stationId: authUser.stationId,
        fuelProductId: input.fuelProductId ?? null,
        name: input.name,
        contactPerson: input.contactPerson,
        phone: input.phone,
        email: input.email ?? null,
        currentPayable: 0,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'SUPPLIER_CREATED',
        entityType: 'Supplier',
        entityId: supplier.id,
        newData: { name: supplier.name, contactPerson: supplier.contactPerson },
      },
    });

    return supplier;
  });
}

export async function updateSupplier(
  authUser: AuthenticatedUser,
  supplierId: string,
  updates: {
    name?: string;
    contactPerson?: string;
    phone?: string;
    email?: string | null;
  }
) {
  const existing = await prisma.supplier.findFirst({
    where: { id: supplierId, stationId: authUser.stationId },
  });
  if (!existing) {
    throw new AppError('Supplier not found in your station.', 404, 'SUPPLIER_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.supplier.update({
      where: { id: existing.id },
      data: {
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.contactPerson !== undefined ? { contactPerson: updates.contactPerson } : {}),
        ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
        ...(updates.email !== undefined ? { email: updates.email } : {}),
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'SUPPLIER_UPDATED',
        entityType: 'Supplier',
        entityId: updated.id,
        previousData: { name: existing.name, phone: existing.phone },
        newData: { name: updated.name, phone: updated.phone },
      },
    });

    return updated;
  });
}

export async function listSupplierPayments(stationId: string) {
  return prisma.supplierPayment.findMany({
    where: { stationId },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      supplier: { select: { id: true, name: true } },
    },
  });
}

export async function recordSupplierPayment(
  authUser: AuthenticatedUser,
  input: {
    supplierId: string;
    amount: number;
    paymentDate: string;
    referenceNo: string;
    notes?: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      Array<{ id: string; name: string; currentPayable: unknown }>
    >`SELECT id, name, "currentPayable" FROM "Supplier" WHERE id = ${input.supplierId} AND "stationId" = ${authUser.stationId} FOR UPDATE`;

    const supplier = locked[0];
    if (!supplier) {
      throw new AppError('Supplier not found in your station.', 404, 'SUPPLIER_NOT_FOUND');
    }

    const prevPayable = toNumber(supplier.currentPayable as number);
    if (input.amount > prevPayable) {
      throw new AppError(
        `Payment (PKR ${input.amount.toLocaleString()}) cannot exceed current payable (PKR ${prevPayable.toLocaleString()}).`,
        400,
        'OVERPAYMENT_FORBIDDEN'
      );
    }

    const newPayable = round2(prevPayable - input.amount);
    await tx.supplier.update({
      where: { id: supplier.id },
      data: { currentPayable: newPayable },
    });

    const payment = await tx.supplierPayment.create({
      data: {
        stationId: authUser.stationId,
        supplierId: supplier.id,
        recordedById: authUser.id,
        paymentDate: parseIsoDateOnly(input.paymentDate),
        amount: input.amount,
        balanceAfter: newPayable,
        referenceNo: input.referenceNo,
        notes: input.notes ?? null,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'SUPPLIER_PAYMENT_RECORDED',
        entityType: 'SupplierPayment',
        entityId: payment.id,
        previousData: { currentPayable: prevPayable },
        newData: {
          supplierId: supplier.id,
          amount: input.amount,
          balanceAfter: newPayable,
          referenceNo: input.referenceNo,
        },
      },
    });

    return payment;
  });
}
