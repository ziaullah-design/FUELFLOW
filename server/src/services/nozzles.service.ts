import { NozzleStatus } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import type { AuthenticatedUser } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

export async function listNozzles(stationId: string) {
  return prisma.nozzle.findMany({
    where: { stationId },
    orderBy: { name: 'asc' },
    include: {
      tank: { select: { id: true, name: true, currentStock: true } },
      fuelProduct: { select: { id: true, name: true, code: true } },
    },
  });
}

export async function createNozzle(
  authUser: AuthenticatedUser,
  input: {
    name: string;
    tankId: string;
    currentReading: number;
    pricePerLitre: number;
  }
) {
  const tank = await prisma.tank.findFirst({
    where: { id: input.tankId, stationId: authUser.stationId },
    include: { fuelProduct: true },
  });

  if (!tank) {
    throw new AppError('Linked tank not found in your station.', 404, 'TANK_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const nozzle = await tx.nozzle.create({
      data: {
        stationId: authUser.stationId,
        tankId: tank.id,
        fuelProductId: tank.fuelProductId,
        name: input.name,
        currentReading: input.currentReading,
        pricePerLitre: input.pricePerLitre,
        status: NozzleStatus.ACTIVE,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'NOZZLE_CREATED',
        entityType: 'Nozzle',
        entityId: nozzle.id,
        newData: {
          name: nozzle.name,
          tankId: nozzle.tankId,
          pricePerLitre: Number(nozzle.pricePerLitre),
        },
      },
    });

    return nozzle;
  });
}

export async function updateNozzle(
  authUser: AuthenticatedUser,
  nozzleId: string,
  updates: {
    pricePerLitre?: number;
    status?: NozzleStatus;
    name?: string;
  }
) {
  const existing = await prisma.nozzle.findFirst({
    where: { id: nozzleId, stationId: authUser.stationId },
  });

  if (!existing) {
    throw new AppError('Nozzle not found in your station.', 404, 'NOZZLE_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.nozzle.update({
      where: { id: existing.id },
      data: {
        ...(updates.pricePerLitre !== undefined ? { pricePerLitre: updates.pricePerLitre } : {}),
        ...(updates.status !== undefined ? { status: updates.status } : {}),
        ...(updates.name !== undefined ? { name: updates.name } : {}),
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: authUser.stationId,
        actorId: authUser.id,
        action: 'NOZZLE_UPDATED',
        entityType: 'Nozzle',
        entityId: updated.id,
        previousData: {
          name: existing.name,
          pricePerLitre: Number(existing.pricePerLitre),
          status: existing.status,
        },
        newData: {
          name: updated.name,
          pricePerLitre: Number(updated.pricePerLitre),
          status: updated.status,
        },
      },
    });

    return updated;
  });
}
