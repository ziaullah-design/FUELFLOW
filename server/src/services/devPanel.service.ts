import { BackupStatus, ClientStatus, SubscriptionStatus } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import type { AuthenticatedDeveloper } from '../middleware/devAuth.js';
import { AppError } from '../middleware/errorHandler.js';
import { hashPassword } from '../utils/password.js';

export async function getDevDashboardSummary() {
  const dbStart = Date.now();
  let dbConnected = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbConnected = true;
  } catch {
    dbConnected = false;
  }
  const dbLatencyMs = Date.now() - dbStart;

  const [
    totalClients,
    totalStations,
    totalRegisteredUsers,
    pendingClientRequests,
    installations,
    currentRelease,
    recentErrors,
    recentBackups,
    recentMaintenance,
  ] = await Promise.all([
    prisma.clientOrganization.count(),
    prisma.station.count(),
    prisma.user.count(),
    prisma.clientRequest.count({ where: { status: 'PENDING' } }),
    prisma.stationInstallation.findMany({
      select: { id: true, isActive: true, currentVersion: true },
    }),
    prisma.softwareRelease.findFirst({ where: { isCurrent: true }, orderBy: { publishedAt: 'desc' } }),
    prisma.systemErrorLog.findMany({ orderBy: { createdAt: 'desc' }, take: 5 }),
    prisma.backupRecord.findMany({ orderBy: { createdAt: 'desc' }, take: 5 }),
    prisma.maintenanceLog.findMany({
      orderBy: { performedAt: 'desc' },
      take: 5,
      include: {
        developer: { select: { fullName: true, username: true } },
        installation: { select: { installationCode: true, name: true } },
      },
    }),
  ]);

  const activeInstallations = installations.filter((i) => i.isActive).length;
  const inactiveInstallations = installations.length - activeInstallations;
  const versionsCount = installations.reduce<Record<string, number>>((acc, inst) => {
    acc[inst.currentVersion] = (acc[inst.currentVersion] || 0) + 1;
    return acc;
  }, {});

  return {
    totalClients,
    totalStations,
    totalRegisteredUsers,
    pendingClientRequests,
    totalInstallations: installations.length,
    activeInstallations,
    inactiveInstallations,
    currentSoftwareVersion: currentRelease?.version ?? '1.0.0',
    versionsBreakdown: versionsCount,
    systemHealth: {
      apiStatus: 'ok',
      databaseConnected: dbConnected,
      databaseLatencyMs: dbLatencyMs,
      uptimeSeconds: Math.round(process.uptime()),
      memoryRssMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
    },
    latestBackup: recentBackups[0] ?? null,
    recentErrors,
    recentBackups,
    recentMaintenance,
  };
}

export async function listClients() {
  return prisma.clientOrganization.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      installations: {
        orderBy: { createdAt: 'asc' },
        include: {
          station: {
            select: {
              id: true,
              code: true,
              name: true,
              city: true,
              currency: true,
              config: true,
            },
          },
          featureFlags: true,
        },
      },
    },
  });
}

export async function createClient(
  dev: AuthenticatedDeveloper,
  input: {
    name: string;
    contactName: string;
    contactPhone: string;
    contactEmail?: string;
    city?: string;
    notes?: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const client = await tx.clientOrganization.create({
      data: {
        name: input.name,
        contactName: input.contactName,
        contactPhone: input.contactPhone,
        contactEmail: input.contactEmail ?? null,
        city: input.city ?? null,
        notes: input.notes ?? null,
        status: ClientStatus.ACTIVE,
      },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'CLIENT_CREATED',
        entityType: 'ClientOrganization',
        entityId: client.id,
        details: { name: client.name, city: client.city },
      },
    });

    return client;
  });
}

export async function listInstallations() {
  return prisma.stationInstallation.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      client: { select: { id: true, name: true, contactName: true, contactPhone: true } },
      station: { select: { id: true, code: true, name: true, currency: true } },
      featureFlags: true,
    },
  });
}

export async function createInstallation(
  dev: AuthenticatedDeveloper,
  input: {
    clientId: string;
    stationId?: string;
    installationCode: string;
    name: string;
    currentVersion: string;
    subscriptionStatus: SubscriptionStatus;
    supportNotes?: string;
  }
) {
  const client = await prisma.clientOrganization.findUnique({ where: { id: input.clientId } });
  if (!client) {
    throw new AppError('Client organization not found.', 404, 'CLIENT_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const installation = await tx.stationInstallation.create({
      data: {
        clientId: client.id,
        stationId: input.stationId ?? null,
        installationCode: input.installationCode,
        name: input.name,
        currentVersion: input.currentVersion,
        subscriptionStatus: input.subscriptionStatus,
        isActive: true,
        supportNotes: input.supportNotes ?? null,
      },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'INSTALLATION_CREATED',
        entityType: 'StationInstallation',
        entityId: installation.id,
        details: {
          installationCode: installation.installationCode,
          clientId: client.id,
          currentVersion: installation.currentVersion,
        },
      },
    });

    return installation;
  });
}

export async function updateInstallation(
  dev: AuthenticatedDeveloper,
  installationId: string,
  updates: {
    isActive?: boolean;
    subscriptionStatus?: SubscriptionStatus;
    currentVersion?: string;
    targetVersion?: string | null;
    supportNotes?: string | null;
  }
) {
  const existing = await prisma.stationInstallation.findUnique({ where: { id: installationId } });
  if (!existing) {
    throw new AppError('Installation not found.', 404, 'INSTALLATION_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.stationInstallation.update({
      where: { id: existing.id },
      data: {
        ...(updates.isActive !== undefined ? { isActive: updates.isActive } : {}),
        ...(updates.subscriptionStatus !== undefined
          ? { subscriptionStatus: updates.subscriptionStatus }
          : {}),
        ...(updates.currentVersion !== undefined ? { currentVersion: updates.currentVersion } : {}),
        ...(updates.targetVersion !== undefined ? { targetVersion: updates.targetVersion } : {}),
        ...(updates.supportNotes !== undefined ? { supportNotes: updates.supportNotes } : {}),
      },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'INSTALLATION_UPDATED',
        entityType: 'StationInstallation',
        entityId: updated.id,
        details: updates,
      },
    });

    return updated;
  });
}

export async function listReleases() {
  return prisma.softwareRelease.findMany({ orderBy: { publishedAt: 'desc' } });
}

export async function createRelease(
  dev: AuthenticatedDeveloper,
  input: { version: string; releaseNotes: string; isCurrent?: boolean }
) {
  return prisma.$transaction(async (tx) => {
    if (input.isCurrent) {
      await tx.softwareRelease.updateMany({
        where: { isCurrent: true },
        data: { isCurrent: false },
      });
    }

    const release = await tx.softwareRelease.create({
      data: {
        version: input.version,
        releaseNotes: input.releaseNotes,
        isCurrent: Boolean(input.isCurrent),
      },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'RELEASE_PUBLISHED',
        entityType: 'SoftwareRelease',
        entityId: release.id,
        details: { version: release.version, isCurrent: release.isCurrent },
      },
    });

    return release;
  });
}

export async function setFeatureFlag(
  dev: AuthenticatedDeveloper,
  installationId: string,
  featureKey: string,
  isEnabled: boolean
) {
  const installation = await prisma.stationInstallation.findUnique({
    where: { id: installationId },
  });
  if (!installation) {
    throw new AppError('Installation not found.', 404, 'INSTALLATION_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const flag = await tx.installationFeatureFlag.upsert({
      where: {
        installationId_featureKey: {
          installationId,
          featureKey,
        },
      },
      update: { isEnabled },
      create: { installationId, featureKey, isEnabled },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'FEATURE_FLAG_UPDATED',
        entityType: 'InstallationFeatureFlag',
        entityId: flag.id,
        details: { installationId, featureKey, isEnabled },
      },
    });

    return flag;
  });
}

export async function listErrors() {
  return prisma.systemErrorLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
}

export async function listBackups() {
  return prisma.backupRecord.findMany({
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: { installation: { select: { installationCode: true, name: true } } },
  });
}

export async function createBackupRecord(
  dev: AuthenticatedDeveloper,
  input: {
    installationId?: string;
    status: BackupStatus;
    sizeBytes?: number;
    locationLabel: string;
    notes?: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const record = await tx.backupRecord.create({
      data: {
        installationId: input.installationId ?? null,
        status: input.status,
        sizeBytes: input.sizeBytes ?? null,
        locationLabel: input.locationLabel,
        notes: input.notes ?? null,
        verifiedAt: input.status === BackupStatus.VERIFIED ? new Date() : null,
      },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'BACKUP_RECORD_LOGGED',
        entityType: 'BackupRecord',
        entityId: record.id,
        details: { status: record.status, locationLabel: record.locationLabel },
      },
    });

    return record;
  });
}

export async function listMaintenanceLogs() {
  return prisma.maintenanceLog.findMany({
    orderBy: { performedAt: 'desc' },
    take: 50,
    include: {
      developer: { select: { fullName: true, username: true } },
      installation: { select: { installationCode: true, name: true } },
    },
  });
}

export async function createMaintenanceLog(
  dev: AuthenticatedDeveloper,
  input: { installationId?: string; title: string; notes: string }
) {
  return prisma.$transaction(async (tx) => {
    const log = await tx.maintenanceLog.create({
      data: {
        installationId: input.installationId ?? null,
        developerId: dev.id,
        title: input.title,
        notes: input.notes,
      },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'MAINTENANCE_LOGGED',
        entityType: 'MaintenanceLog',
        entityId: log.id,
        details: { title: log.title, installationId: log.installationId },
      },
    });

    return log;
  });
}

export async function listDevAuditLogs() {
  return prisma.developerAuditLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: { developer: { select: { username: true, fullName: true } } },
  });
}

export async function onboardClientStation(
  dev: AuthenticatedDeveloper,
  input: {
    clientId: string;
    stationCode: string;
    stationName: string;
    city?: string;
    adminUsername: string;
    adminFullName: string;
    adminPassword: string;
  }
) {
  const client = await prisma.clientOrganization.findUnique({ where: { id: input.clientId } });
  if (!client) {
    throw new AppError('Selected client business was not found.', 404, 'CLIENT_NOT_FOUND');
  }

  const normalizedCode = input.stationCode.trim().toUpperCase();
  const normalizedUsername = input.adminUsername.trim();

  const [existingStation, existingUser, adminRole, currentRelease] = await Promise.all([
    prisma.station.findUnique({ where: { code: normalizedCode } }),
    prisma.user.findUnique({ where: { username: normalizedUsername } }),
    prisma.role.findUnique({ where: { name: 'admin' } }),
    prisma.softwareRelease.findFirst({ where: { isCurrent: true }, orderBy: { publishedAt: 'desc' } }),
  ]);

  if (existingStation) {
    throw new AppError(`Station code "${normalizedCode}" is already in use.`, 409, 'STATION_CODE_TAKEN');
  }
  if (existingUser) {
    throw new AppError(`Username "${normalizedUsername}" is already in use.`, 409, 'USERNAME_TAKEN');
  }
  if (!adminRole) {
    throw new AppError('Admin role is not seeded in the database.', 500, 'ROLE_NOT_FOUND');
  }

  const passwordHash = await hashPassword(input.adminPassword);

  return prisma.$transaction(async (tx) => {
    const station = await tx.station.create({
      data: {
        code: normalizedCode,
        name: input.stationName.trim(),
        city: input.city?.trim() || null,
        currency: 'PKR',
        isActive: true,
      },
    });

    await tx.fuelProduct.createMany({
      data: [
        { stationId: station.id, code: 'PETROL', name: 'Petrol', pricePerLitre: 285.5 },
        { stationId: station.id, code: 'DIESEL', name: 'Diesel', pricePerLitre: 293.0 },
      ],
    });

    await tx.stationConfig.create({
      data: { stationId: station.id },
    });

    const adminUser = await tx.user.create({
      data: {
        stationId: station.id,
        roleId: adminRole.id,
        username: normalizedUsername,
        fullName: input.adminFullName.trim(),
        passwordHash,
        isActive: true,
      },
      select: { id: true, username: true, fullName: true },
    });

    const installation = await tx.stationInstallation.create({
      data: {
        clientId: client.id,
        stationId: station.id,
        installationCode: `INST-${normalizedCode}`,
        name: station.name,
        currentVersion: currentRelease?.version ?? '1.0.0',
        subscriptionStatus: SubscriptionStatus.TRIAL,
        isActive: true,
      },
    });

    const defaultPlan =
      (await tx.subscriptionPlan.findUnique({ where: { code: 'STANDARD' } })) ??
      (await tx.subscriptionPlan.findFirst({ where: { isActive: true } }));

    if (defaultPlan) {
      const trialEnd = new Date();
      trialEnd.setDate(trialEnd.getDate() + 30);
      await tx.tenantSubscription.create({
        data: {
          installationId: installation.id,
          planId: defaultPlan.id,
          status: SubscriptionStatus.TRIAL,
          startDate: new Date(),
          currentPeriodEnd: trialEnd,
          graceDays: 5,
          autoSuspend: true,
        },
      });
    }

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'STATION_ONBOARDED',
        entityType: 'StationInstallation',
        entityId: installation.id,
        details: {
          clientId: client.id,
          stationCode: station.code,
          adminUsername: adminUser.username,
        },
      },
    });

    return {
      station,
      adminUser,
      installation,
    };
  });
}

export async function listAvailableStationsForLinking() {
  return prisma.station.findMany({
    orderBy: { code: 'asc' },
    select: { id: true, code: true, name: true, city: true, currency: true, isActive: true },
  });
}
