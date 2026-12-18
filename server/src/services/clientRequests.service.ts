import { ClientRequestCategory, ClientRequestStatus } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import type { AuthenticatedUser } from '../middleware/auth.js';
import type { AuthenticatedDeveloper } from '../middleware/devAuth.js';
import { AppError } from '../middleware/errorHandler.js';

export async function listClientRequestsForStation(stationId: string) {
  return prisma.clientRequest.findMany({
    where: { stationId },
    orderBy: { createdAt: 'desc' },
    include: {
      submittedBy: { select: { id: true, fullName: true, username: true } },
    },
  });
}

export async function createClientRequest(
  user: AuthenticatedUser,
  input: {
    title: string;
    category: ClientRequestCategory;
    description: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const created = await tx.clientRequest.create({
      data: {
        stationId: user.stationId,
        submittedByUserId: user.id,
        title: input.title,
        category: input.category,
        description: input.description,
        status: ClientRequestStatus.PENDING,
      },
      include: {
        submittedBy: { select: { id: true, fullName: true, username: true } },
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: user.stationId,
        actorId: user.id,
        action: 'CLIENT_REQUEST_SUBMITTED',
        entityType: 'ClientRequest',
        entityId: created.id,
        newData: { title: created.title, category: created.category },
      },
    });

    return created;
  });
}

export async function listAllClientRequestsForDev() {
  return prisma.clientRequest.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      station: { select: { id: true, code: true, name: true } },
      submittedBy: { select: { id: true, fullName: true, username: true } },
    },
  });
}

export async function updateClientRequestForDev(
  dev: AuthenticatedDeveloper,
  requestId: string,
  input: {
    status?: ClientRequestStatus;
    developerNotes?: string | null;
    implementedVersion?: string | null;
  }
) {
  const existing = await prisma.clientRequest.findUnique({ where: { id: requestId } });
  if (!existing) {
    throw new AppError('Client request was not found.', 404, 'CLIENT_REQUEST_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.clientRequest.update({
      where: { id: requestId },
      data: {
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.developerNotes !== undefined ? { developerNotes: input.developerNotes } : {}),
        ...(input.implementedVersion !== undefined
          ? { implementedVersion: input.implementedVersion }
          : {}),
      },
      include: {
        station: { select: { id: true, code: true, name: true } },
        submittedBy: { select: { id: true, fullName: true, username: true } },
      },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'CLIENT_REQUEST_UPDATED',
        entityType: 'ClientRequest',
        entityId: updated.id,
        details: {
          status: updated.status,
          implementedVersion: updated.implementedVersion,
        },
      },
    });

    return updated;
  });
}
