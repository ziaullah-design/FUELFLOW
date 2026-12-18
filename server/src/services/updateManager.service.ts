import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BackupStatus } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import type { AuthenticatedDeveloper } from '../middleware/devAuth.js';
import { AppError } from '../middleware/errorHandler.js';
import { restoreFromBackup, runRealBackup } from './backup.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_PKG_PATH = path.resolve(__dirname, '../../../package.json');

export async function getInstalledAppVersion(): Promise<string> {
  try {
    const raw = await fs.readFile(ROOT_PKG_PATH, 'utf8');
    const parsed = JSON.parse(raw) as { version?: string };
    return parsed.version && parsed.version !== '0.0.0' ? parsed.version : '1.0.0';
  } catch {
    return '1.0.0';
  }
}

export async function getUpdateManagerStatus() {
  const [installedVersion, releases, latestVerifiedBackup, installations] = await Promise.all([
    getInstalledAppVersion(),
    prisma.softwareRelease.findMany({ orderBy: { publishedAt: 'desc' } }),
    prisma.backupRecord.findFirst({
      where: { status: BackupStatus.VERIFIED },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.stationInstallation.findMany({
      select: { id: true, name: true, installationCode: true, currentVersion: true, targetVersion: true },
    }),
  ]);

  const currentRelease = releases.find((r) => r.isCurrent) ?? releases[0] ?? null;
  const availableRelease =
    releases.find((r) => r.version !== installedVersion && r.publishedAt >= (currentRelease?.publishedAt ?? new Date(0))) ??
    null;

  return {
    installedVersion,
    currentRelease,
    availableRelease,
    releases,
    installations,
    latestVerifiedBackup,
    githubDeploymentConfigured: Boolean(env.GITHUB_DEPLOY_TOKEN && env.GITHUB_REPO),
  };
}

export async function checkForAvailableUpdates(dev: AuthenticatedDeveloper) {
  const installedVersion = await getInstalledAppVersion();
  let githubLatest: { version: string; notes: string } | null = null;

  if (env.GITHUB_REPO) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/releases/latest`, {
        headers: {
          Accept: 'application/vnd.github+json',
          ...(env.GITHUB_DEPLOY_TOKEN ? { Authorization: `Bearer ${env.GITHUB_DEPLOY_TOKEN}` } : {}),
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as { tag_name?: string; body?: string };
        if (json.tag_name) {
          const cleanVer = json.tag_name.replace(/^v/i, '');
          githubLatest = {
            version: cleanVer,
            notes: json.body || `Release ${cleanVer} published on GitHub.`,
          };
          await prisma.softwareRelease.upsert({
            where: { version: cleanVer },
            update: { releaseNotes: githubLatest.notes },
            create: {
              version: cleanVer,
              releaseNotes: githubLatest.notes,
              isCurrent: false,
            },
          });
        }
      }
    } catch {
      // Offline or rate-limited — continue gracefully with local release registry
    }
  }

  await prisma.developerAuditLog.create({
    data: {
      developerId: dev.id,
      action: 'UPDATE_CHECKED',
      entityType: 'SoftwareRelease',
      entityId: installedVersion,
      details: { installedVersion, githubLatestFound: Boolean(githubLatest) },
    },
  });

  return getUpdateManagerStatus();
}

export async function installApprovedUpdate(
  dev: AuthenticatedDeveloper,
  input: { targetVersion: string; installationId?: string }
) {
  const release = await prisma.softwareRelease.findUnique({
    where: { version: input.targetVersion },
  });
  if (!release) {
    throw new AppError(
      `Approved version ${input.targetVersion} was not found in the release list.`,
      404,
      'RELEASE_NOT_FOUND'
    );
  }

  // Mandatory Safety Check: create & verify a database backup before any update
  const safetyBackup = await runRealBackup(dev, {
    installationId: input.installationId,
    notes: `Pre-update safety backup before updating to v${release.version}`,
  });

  let deploymentTriggered = false;
  let deploymentNote =
    'Version tracking updated and pre-update backup verified. Because automatic cloud deployment is not connected on this server, push/deploy the updated build via GitHub Actions or your hosting dashboard.';

  if (env.GITHUB_DEPLOY_TOKEN && env.GITHUB_REPO) {
    const workflow = env.GITHUB_DEPLOY_WORKFLOW || 'deploy-pages.yml';
    const ghRes = await fetch(
      `https://api.github.com/repos/${env.GITHUB_REPO}/actions/workflows/${workflow}/dispatches`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${env.GITHUB_DEPLOY_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ref: 'main' }),
      }
    );

    if (!ghRes.ok) {
      throw new AppError(
        `Pre-update backup succeeded (${safetyBackup.fileName}), but GitHub deployment could not be started (status ${ghRes.status}). No live deployment was changed.`,
        502,
        'DEPLOYMENT_TRIGGER_FAILED'
      );
    }

    deploymentTriggered = true;
    deploymentNote = `Pre-update backup verified (${safetyBackup.fileName}) and secure GitHub Actions deployment workflow started for v${release.version}.`;
  }

  await prisma.$transaction(async (tx) => {
    await tx.softwareRelease.updateMany({ data: { isCurrent: false } });
    await tx.softwareRelease.update({
      where: { id: release.id },
      data: { isCurrent: true },
    });

    if (input.installationId) {
      await tx.stationInstallation.update({
        where: { id: input.installationId },
        data: { currentVersion: release.version, targetVersion: null },
      });
    } else {
      await tx.stationInstallation.updateMany({
        data: { currentVersion: release.version, targetVersion: null },
      });
    }

    await tx.maintenanceLog.create({
      data: {
        developerId: dev.id,
        installationId: input.installationId ?? null,
        title: `Software updated to v${release.version}`,
        notes: deploymentNote,
      },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'SOFTWARE_UPDATE_APPLIED',
        entityType: 'SoftwareRelease',
        entityId: release.id,
        details: {
          targetVersion: release.version,
          safetyBackupId: safetyBackup.id,
          deploymentTriggered,
        },
      },
    });
  });

  return {
    version: release.version,
    safetyBackupFile: safetyBackup.fileName,
    deploymentTriggered,
    message: deploymentNote,
  };
}

export async function rollbackSoftwareWithBackup(
  dev: AuthenticatedDeveloper,
  input: {
    backupId: string;
    previousVersion: string;
    installationId?: string;
    confirmPhrase: string;
  }
) {
  const restored = await restoreFromBackup(dev, input.backupId, input.confirmPhrase);

  await prisma.$transaction(async (tx) => {
    const prevRelease = await tx.softwareRelease.findUnique({
      where: { version: input.previousVersion },
    });
    if (prevRelease) {
      await tx.softwareRelease.updateMany({ data: { isCurrent: false } });
      await tx.softwareRelease.update({
        where: { id: prevRelease.id },
        data: { isCurrent: true },
      });
    }

    if (input.installationId) {
      await tx.stationInstallation.update({
        where: { id: input.installationId },
        data: { currentVersion: input.previousVersion },
      });
    }

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'SOFTWARE_ROLLED_BACK',
        entityType: 'SoftwareRelease',
        entityId: input.previousVersion,
        details: { backupId: input.backupId, restoredFile: restored.restoredFile },
      },
    });
  });

  return {
    restoredFile: restored.restoredFile,
    version: input.previousVersion,
    message: `Safely rolled back to version ${input.previousVersion} using backup ${restored.restoredFile}.`,
  };
}
