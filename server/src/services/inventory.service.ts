import { prisma } from '../db/prisma.js';
import type { AuthenticatedUser } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { parseIsoDateOnly, round2, round3, toNumber } from '../utils/calculations.js';

export async function listTanks(stationId: string) {
  return prisma.tank.findMany({
    where: { stationId },
    orderBy: { name: 'asc' },
    include: {
      fuelProduct: { select: { id: true, name: true, code: true, pricePerLitre: true } },
    },
  });
}

export async function createTank(
  authUser: AuthenticatedUser,
  input: {
    name: string;
    fuelProductId: string;
    capacityLitres: number;
    currentStock: number;
    lowStockThreshold: number;
  }
) {
  if (input.currentStock > input.capacityLitres) {
    throw new AppError('Initial stock cannot exceed tank capacity.', 400, 'CAPACITY_EXCEEDED');
  }

  const fuelProduct = await prisma.fuelProduct.findFirst({
    where: { id: input.fuelProductId, stationId: authUser.stationId },
  });
  if (!fuelProduct) {
    throw new AppError('Fuel product not found in your station.', 404, 'FUEL_PRODUCT_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const tank = await tx.tank.create({
      data: {
        stationId: authUser.stationId,
        fuelProductId: fuelProduct.id,
        name: input.name,
        capacityLitres: input.capacityLitres,
        currentStock: input.currentStock,
        lowStockThreshold: input.lowStockThreshold,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'TANK_CREATED',
        entityType: 'Tank',
        entityId: tank.id,
        newData: {
          name: tank.name,
          capacityLitres: Number(tank.capacityLitres),
          currentStock: Number(tank.currentStock),
        },
      },
    });

    return tank;
  });
}

export async function listDeliveries(stationId: string) {
  return prisma.delivery.findMany({
    where: { stationId },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      supplier: { select: { id: true, name: true } },
      tank: { select: { id: true, name: true } },
      fuelProduct: { select: { id: true, name: true, code: true } },
    },
  });
}

export async function recordDelivery(
  authUser: AuthenticatedUser,
  input: {
    supplierId: string;
    tankId: string;
    deliveryDate: string;
    litresOrdered: number;
    litresDelivered: number;
    purchasePricePerLitre: number;
    invoiceNumber: string;
  }
) {
  const totalAmount = round2(input.litresDelivered * input.purchasePricePerLitre);

  return prisma.$transaction(async (tx) => {
    const lockedTanks = await tx.$queryRaw<
      Array<{
        id: string;
        name: string;
        fuelProductId: string;
        currentStock: unknown;
        capacityLitres: unknown;
      }>
    >`SELECT id, name, "fuelProductId", "currentStock", "capacityLitres" FROM "Tank" WHERE id = ${input.tankId} AND "stationId" = ${authUser.stationId} FOR UPDATE`;

    const tank = lockedTanks[0];
    if (!tank) {
      throw new AppError('Target tank not found in your station.', 404, 'TANK_NOT_FOUND');
    }

    const lockedSuppliers = await tx.$queryRaw<Array<{ id: string; currentPayable: unknown }>>`
      SELECT id, "currentPayable" FROM "Supplier" WHERE id = ${input.supplierId} AND "stationId" = ${authUser.stationId} FOR UPDATE
    `;
    const supplier = lockedSuppliers[0];
    if (!supplier) {
      throw new AppError('Supplier not found in your station.', 404, 'SUPPLIER_NOT_FOUND');
    }

    const prevStock = toNumber(tank.currentStock as number);
    const newStock = round3(prevStock + input.litresDelivered);
    const capacity = toNumber(tank.capacityLitres as number);
    if (newStock > capacity) {
      throw new AppError(
        `Delivery exceeds tank capacity (${capacity.toLocaleString()} L max, resulting stock ${newStock.toLocaleString()} L).`,
        400,
        'TANK_CAPACITY_EXCEEDED'
      );
    }

    const delivery = await tx.delivery.create({
      data: {
        stationId: authUser.stationId,
        supplierId: supplier.id,
        tankId: tank.id,
        fuelProductId: tank.fuelProductId,
        deliveryDate: parseIsoDateOnly(input.deliveryDate),
        litresOrdered: input.litresOrdered,
        litresDelivered: input.litresDelivered,
        purchasePricePerLitre: input.purchasePricePerLitre,
        totalAmount,
        invoiceNumber: input.invoiceNumber,
      },
    });

    await tx.tank.update({
      where: { id: tank.id },
      data: { currentStock: newStock },
    });

    const newPayable = round2(toNumber(supplier.currentPayable as number) + totalAmount);
    await tx.supplier.update({
      where: { id: supplier.id },
      data: { currentPayable: newPayable },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'DELIVERY_RECORDED',
        entityType: 'Delivery',
        entityId: delivery.id,
        previousData: { tankStock: prevStock, supplierPayable: toNumber(supplier.currentPayable as number) },
        newData: {
          tankStock: newStock,
          supplierPayable: newPayable,
          litresDelivered: input.litresDelivered,
          totalAmount,
          invoiceNumber: input.invoiceNumber,
        },
      },
    });

    return delivery;
  });
}

export async function adjustTankStock(
  authUser: AuthenticatedUser,
  tankId: string,
  deltaLitres: number,
  reason: string
) {
  return prisma.$transaction(async (tx) => {
    const lockedTanks = await tx.$queryRaw<
      Array<{ id: string; name: string; currentStock: unknown; capacityLitres: unknown }>
    >`SELECT id, name, "currentStock", "capacityLitres" FROM "Tank" WHERE id = ${tankId} AND "stationId" = ${authUser.stationId} FOR UPDATE`;

    const tank = lockedTanks[0];
    if (!tank) {
      throw new AppError('Tank not found in your station.', 404, 'TANK_NOT_FOUND');
    }

    const prevStock = toNumber(tank.currentStock as number);
    const newStock = round3(prevStock + deltaLitres);
    const capacity = toNumber(tank.capacityLitres as number);

    if (newStock < 0) {
      throw new AppError(
        `Adjustment would cause negative stock for ${tank.name}.`,
        400,
        'NEGATIVE_STOCK_FORBIDDEN'
      );
    }
    if (newStock > capacity) {
      throw new AppError(
        `Adjustment exceeds capacity for ${tank.name}.`,
        400,
        'TANK_CAPACITY_EXCEEDED'
      );
    }

    await tx.tank.update({
      where: { id: tank.id },
      data: { currentStock: newStock },
    });

    const adjustment = await tx.stockAdjustment.create({
      data: {
        stationId: authUser.stationId,
        tankId: tank.id,
        recordedById: authUser.id,
        deltaLitres,
        previousStock: prevStock,
        newStock,
        reason,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'STOCK_ADJUSTED',
        entityType: 'Tank',
        entityId: tank.id,
        previousData: { currentStock: prevStock },
        newData: { currentStock: newStock, deltaLitres, reason },
      },
    });

    return adjustment;
  });
}

export async function listTankDips(stationId: string) {
  return prisma.tankDipReading.findMany({
    where: { stationId },
    orderBy: [{ dipDate: 'desc' }, { createdAt: 'desc' }],
    take: 60,
    include: {
      tank: { select: { id: true, name: true } },
      recordedBy: { select: { id: true, fullName: true, username: true } },
    },
  });
}

export async function recordTankDip(
  authUser: AuthenticatedUser,
  input: { tankId: string; dipDate: string; physicalLitres: number; notes?: string }
) {
  return prisma.$transaction(async (tx) => {
    const tank = await tx.tank.findFirst({
      where: { id: input.tankId, stationId: authUser.stationId },
    });
    if (!tank) {
      throw new AppError('Tank not found in your station.', 404, 'TANK_NOT_FOUND');
    }

    const systemLitres = Number(tank.currentStock);
    const varianceLitres = Number((input.physicalLitres - systemLitres).toFixed(3));

    const dip = await tx.tankDipReading.create({
      data: {
        stationId: authUser.stationId,
        tankId: tank.id,
        recordedById: authUser.id,
        dipDate: new Date(input.dipDate),
        physicalLitres: input.physicalLitres,
        systemLitres,
        varianceLitres,
        notes: input.notes ?? null,
      },
      include: {
        tank: { select: { id: true, name: true } },
        recordedBy: { select: { id: true, fullName: true, username: true } },
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'TANK_DIP_RECORDED',
        entityType: 'Tank',
        entityId: tank.id,
        newData: {
          dipDate: input.dipDate,
          physicalLitres: input.physicalLitres,
          systemLitres,
          varianceLitres,
        },
      },
    });

    return dip;
  });
}
