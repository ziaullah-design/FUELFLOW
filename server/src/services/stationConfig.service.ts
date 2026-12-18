import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import type { AuthenticatedDeveloper } from '../middleware/devAuth.js';
import { AppError } from '../middleware/errorHandler.js';

export interface StationConfigPayload {
  customExpenseCategories?: string[];
  employeeProfileFields?: {
    showCnic: boolean;
    requireCnic: boolean;
    showShiftPreference: boolean;
  };
  reportOptions?: {
    allowCsvExport: boolean;
    includeAuditSummary: boolean;
    defaultCurrencyLabel: string;
  };
  businessSettings?: {
    stationName?: string;
    city?: string;
    lowStockAlertDefault: number;
    receiptFooter: string;
  };
}

export async function getStationConfigWithFlags(stationId: string) {
  const [station, config, installation] = await Promise.all([
    prisma.station.findUnique({
      where: { id: stationId },
      select: { id: true, name: true, city: true, currency: true },
    }),
    prisma.stationConfig.upsert({
      where: { stationId },
      update: {},
      create: { stationId },
    }),
    prisma.stationInstallation.findUnique({
      where: { stationId },
      include: { featureFlags: true },
    }),
  ]);

  const featureFlags = (installation?.featureFlags ?? []).reduce<Record<string, boolean>>(
    (acc, f) => {
      acc[f.featureKey] = f.isEnabled;
      return acc;
    },
    {}
  );

  return {
    station,
    config,
    featureFlags,
  };
}

export async function updateInstallationConfig(
  dev: AuthenticatedDeveloper,
  installationId: string,
  input: StationConfigPayload
) {
  const installation = await prisma.stationInstallation.findUnique({
    where: { id: installationId },
    include: { station: true },
  });
  if (!installation || !installation.stationId) {
    throw new AppError(
      'This installation is not linked to a petrol station yet.',
      400,
      'INSTALLATION_NOT_LINKED'
    );
  }

  const stationId = installation.stationId;

  return prisma.$transaction(async (tx) => {
    if (input.businessSettings?.stationName || input.businessSettings?.city !== undefined) {
      await tx.station.update({
        where: { id: stationId },
        data: {
          ...(input.businessSettings.stationName
            ? { name: input.businessSettings.stationName.trim() }
            : {}),
          ...(input.businessSettings.city !== undefined
            ? { city: input.businessSettings.city.trim() || null }
            : {}),
        },
      });
    }

    const existing = await tx.stationConfig.upsert({
      where: { stationId },
      update: {},
      create: { stationId },
    });

    const updated = await tx.stationConfig.update({
      where: { stationId },
      data: {
        ...(input.customExpenseCategories !== undefined
          ? { customExpenseCategories: input.customExpenseCategories as Prisma.InputJsonValue }
          : {}),
        ...(input.employeeProfileFields !== undefined
          ? { employeeProfileFields: input.employeeProfileFields as Prisma.InputJsonValue }
          : {}),
        ...(input.reportOptions !== undefined
          ? { reportOptions: input.reportOptions as Prisma.InputJsonValue }
          : {}),
        ...(input.businessSettings !== undefined
          ? {
              businessSettings: {
                lowStockAlertDefault: input.businessSettings.lowStockAlertDefault,
                receiptFooter: input.businessSettings.receiptFooter,
              } as Prisma.InputJsonValue,
            }
          : {}),
      },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'STATION_CONFIG_UPDATED',
        entityType: 'StationConfig',
        entityId: existing.id,
        details: { installationId, stationId },
      },
    });

    return updated;
  });
}
