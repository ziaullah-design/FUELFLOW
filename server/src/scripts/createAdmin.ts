import 'dotenv/config';
import { prisma } from '../db/prisma.js';
import { hashPassword } from '../utils/password.js';

async function main() {
  const username = process.env.ADMIN_USERNAME?.trim();
  const fullName = process.env.ADMIN_FULL_NAME?.trim();
  const password = process.env.ADMIN_PASSWORD;
  const stationCode = process.env.STATION_CODE?.trim() || 'STATION-01';

  if (!username || !fullName || !password || password.length < 8) {
    console.error(
      'Usage: set ADMIN_USERNAME, ADMIN_FULL_NAME, and ADMIN_PASSWORD (min 8 chars) in env before running admin:create.'
    );
    process.exitCode = 1;
    return;
  }

  const [station, adminRole, existingUser] = await Promise.all([
    prisma.station.findUnique({ where: { code: stationCode } }),
    prisma.role.findUnique({ where: { name: 'admin' } }),
    prisma.user.findUnique({ where: { username } }),
  ]);

  if (!station) {
    throw new Error(`Station '${stationCode}' not found. Run prisma:seed first.`);
  }
  if (!adminRole) {
    throw new Error("Role 'admin' not found. Run prisma:seed first.");
  }
  if (existingUser) {
    throw new Error(`User '${username}' already exists.`);
  }

  const passwordHash = await hashPassword(password);
  const created = await prisma.user.create({
    data: {
      stationId: station.id,
      roleId: adminRole.id,
      username,
      fullName,
      passwordHash,
      isActive: true,
    },
    select: {
      id: true,
      username: true,
      fullName: true,
      stationId: true,
    },
  });

  console.log('Admin user created:', created);
}

main()
  .catch((error) => {
    console.error('Failed to create admin:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
