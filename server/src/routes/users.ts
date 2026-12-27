import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { requireAuth, requirePermission, resolveUserPermissions } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateRequest } from '../middleware/validate.js';
import { DEFAULT_NO_SUBSCRIPTION_MAX_USERS } from '../services/subscription.service.js';
import { hashPassword } from '../utils/password.js';

export const usersRouter = Router();

const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(50)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may only contain letters, numbers, _, ., -'),
  fullName: z.string().trim().min(2).max(100),
  password: z.string().min(8).max(128),
  roleName: z.enum(['admin', 'manager', 'cashier']),
});

const updateStatusSchema = z.object({
  isActive: z.boolean(),
});

const userIdParamsSchema = z.object({
  id: z.string().min(1),
});

usersRouter.use(requireAuth);

usersRouter.get('/', requirePermission('user:view'), async (req, res, next) => {
  try {
    const authUser = req.authUser!;
    const users = await prisma.user.findMany({
      where: { stationId: authUser.stationId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        username: true,
        fullName: true,
        isActive: true,
        stationId: true,
        customPermissions: true,
        createdAt: true,
        role: {
          select: {
            name: true,
            permissions: { include: { permission: true } },
          },
        },
      },
    });

    res.status(200).json({
      success: true,
      data: users.map((u) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        isActive: u.isActive,
        stationId: u.stationId,
        role: u.role.name,
        hasCustomPermissions: Array.isArray(u.customPermissions),
        permissions: resolveUserPermissions(u.role.permissions, u.customPermissions),
        createdAt: u.createdAt,
      })),
    });
  } catch (error) {
    next(error);
  }
});

usersRouter.get('/permissions', requirePermission('user:view'), async (_req, res, next) => {
  try {
    const perms = await prisma.permission.findMany({
      orderBy: { key: 'asc' },
      select: { key: true, description: true },
    });
    res.status(200).json({ success: true, data: perms });
  } catch (error) {
    next(error);
  }
});

const updatePermissionsSchema = z.object({
  permissions: z.array(z.string().min(1)).nullable(),
});

usersRouter.patch(
  '/:id/permissions',
  requirePermission('user:manage'),
  validateRequest({ params: userIdParamsSchema, body: updatePermissionsSchema }),
  async (req, res, next) => {
    try {
      const authUser = req.authUser!;
      if (authUser.role !== 'admin') {
        throw new AppError(
          'Only the Station Admin (Superadmin) can customize employee permissions.',
          403,
          'FORBIDDEN'
        );
      }

      const targetId = String(req.params.id);
      const { permissions } = req.body as z.infer<typeof updatePermissionsSchema>;

      const target = await prisma.user.findFirst({
        where: { id: targetId, stationId: authUser.stationId },
        include: {
          role: {
            include: { permissions: { include: { permission: true } } },
          },
        },
      });
      if (!target) {
        throw new AppError('User not found in your station.', 404, 'USER_NOT_FOUND');
      }

      if (target.id === authUser.id && permissions && !permissions.includes('user:manage')) {
        throw new AppError(
          'You cannot remove User Management access from your own Admin account.',
          400,
          'SELF_LOCKOUT_FORBIDDEN'
        );
      }

      const validPerms = await prisma.permission.findMany({ select: { key: true } });
      const validSet = new Set(validPerms.map((p) => p.key));
      const cleanPerms = permissions ? permissions.filter((k) => validSet.has(k)) : null;

      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: target.id },
          data: {
            customPermissions: cleanPerms === null ? Prisma.JsonNull : cleanPerms,
          },
        });

        await tx.auditLog.create({
          data: {
            stationId: authUser.stationId,
            actorId: authUser.id,
            action: 'USER_PERMISSIONS_CUSTOMIZED',
            entityType: 'User',
            entityId: target.id,
            newData: {
              username: target.username,
              customPermissions: cleanPerms,
            },
          },
        });
      });

      res.status(200).json({
        success: true,
        data: {
          id: target.id,
          hasCustomPermissions: cleanPerms !== null,
          permissions: resolveUserPermissions(target.role.permissions, cleanPerms),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

usersRouter.post(
  '/',
  requirePermission('user:manage'),
  validateRequest({ body: createUserSchema }),
  async (req, res, next) => {
    try {
      const authUser = req.authUser!;
      const { username, fullName, password, roleName } = req.body as z.infer<
        typeof createUserSchema
      >;

      // Prevent privilege escalation: only admin can create another admin
      if (roleName === 'admin' && authUser.role !== 'admin') {
        throw new AppError('Only an Admin can create an Admin user.', 403, 'FORBIDDEN');
      }

      // Pre-hash password before acquiring the station row lock
      const passwordHash = await hashPassword(password);

      // Station-scoped & serialized: lock Station row so concurrent requests cannot exceed maxUsers
      const created = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Station" WHERE id = ${authUser.stationId} FOR UPDATE`;

        const [existing, role, installation, activeUserCount] = await Promise.all([
          tx.user.findUnique({ where: { username } }),
          tx.role.findUnique({ where: { name: roleName } }),
          tx.stationInstallation.findUnique({
            where: { stationId: authUser.stationId },
            include: { subscription: { include: { plan: true } } },
          }),
          tx.user.count({ where: { stationId: authUser.stationId, isActive: true } }),
        ]);

        const maxUsers =
          installation?.subscription?.plan.maxUsers ?? DEFAULT_NO_SUBSCRIPTION_MAX_USERS;
        const planName = installation?.subscription?.plan.name ?? 'Default Access';

        if (activeUserCount >= maxUsers) {
          throw new AppError(
            `Your ${planName} allows up to ${maxUsers} active users. Upgrade your plan to add more staff.`,
            403,
            'USER_LIMIT_REACHED'
          );
        }

        if (existing) {
          throw new AppError('Username is already in use.', 409, 'USERNAME_CONFLICT');
        }
        if (!role) {
          throw new AppError('Requested role does not exist.', 400, 'INVALID_ROLE');
        }

        const user = await tx.user.create({
          data: {
            stationId: authUser.stationId,
            roleId: role.id,
            username,
            fullName,
            passwordHash,
            isActive: true,
          },
          select: {
            id: true,
            username: true,
            fullName: true,
            isActive: true,
            stationId: true,
            createdAt: true,
            role: { select: { name: true } },
          },
        });

        await tx.auditLog.create({
          data: {
            stationId: authUser.stationId,
            actorId: authUser.id,
            action: 'USER_CREATED',
            entityType: 'User',
            entityId: user.id,
            newData: {
              username: user.username,
              fullName: user.fullName,
              role: user.role.name,
            },
          },
        });

        return user;
      });

      res.status(201).json({
        success: true,
        data: {
          id: created.id,
          username: created.username,
          fullName: created.fullName,
          isActive: created.isActive,
          stationId: created.stationId,
          role: created.role.name,
          createdAt: created.createdAt,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

usersRouter.patch(
  '/:id/status',
  requirePermission('user:manage'),
  validateRequest({ params: userIdParamsSchema, body: updateStatusSchema }),
  async (req, res, next) => {
    try {
      const authUser = req.authUser!;
      const { id } = req.params as z.infer<typeof userIdParamsSchema>;
      const { isActive } = req.body as z.infer<typeof updateStatusSchema>;

      if (id === authUser.id && !isActive) {
        throw new AppError('You cannot deactivate your own account.', 400, 'SELF_DEACTIVATE');
      }

      const target = await prisma.user.findFirst({
        where: { id, stationId: authUser.stationId },
        include: { role: true },
      });

      if (!target) {
        throw new AppError('User not found in your station.', 404, 'USER_NOT_FOUND');
      }

      const updated = await prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id: target.id },
          data: { isActive },
          select: {
            id: true,
            username: true,
            fullName: true,
            isActive: true,
            stationId: true,
          },
        });

        if (!isActive) {
          await tx.refreshToken.updateMany({
            where: { userId: target.id, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }

        await tx.auditLog.create({
          data: {
            stationId: authUser.stationId,
            actorId: authUser.id,
            action: 'USER_STATUS_UPDATED',
            entityType: 'User',
            entityId: target.id,
            previousData: { isActive: target.isActive },
            newData: { isActive },
          },
        });

        return user;
      });

      res.status(200).json({
        success: true,
        data: {
          ...updated,
          role: target.role.name,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8).max(128),
});

usersRouter.patch(
  '/:id/password',
  requirePermission('user:manage'),
  validateRequest({ body: resetPasswordSchema }),
  async (req, res, next) => {
    try {
      const authUser = req.authUser!;
      const targetUserId = String(req.params.id);
      const { newPassword } = req.body as z.infer<typeof resetPasswordSchema>;

      const target = await prisma.user.findFirst({
        where: { id: targetUserId, stationId: authUser.stationId },
        include: { role: { select: { name: true } } },
      });

      if (!target) {
        throw new AppError('User not found in your station.', 404, 'USER_NOT_FOUND');
      }

      if (target.role.name === 'admin' && authUser.role !== 'admin') {
        throw new AppError('Only an Admin can reset an Admin password.', 403, 'FORBIDDEN');
      }

      const passwordHash = await hashPassword(newPassword);

      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: target.id },
          data: { passwordHash },
        });

        await tx.refreshToken.updateMany({
          where: { userId: target.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });

        await tx.auditLog.create({
          data: {
            stationId: authUser.stationId,
            actorId: authUser.id,
            action: 'USER_PASSWORD_RESET_BY_ADMIN',
            entityType: 'User',
            entityId: target.id,
            newData: { username: target.username },
          },
        });
      });

      res.status(200).json({
        success: true,
        data: { message: `Password reset for ${target.username}.` },
      });
    } catch (error) {
      next(error);
    }
  }
);
