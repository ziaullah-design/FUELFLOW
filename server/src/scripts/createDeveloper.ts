import 'dotenv/config';
import { prisma } from '../db/prisma.js';
import { hashPassword } from '../utils/password.js';

async function main() {
  const username = process.env.DEV_USERNAME?.trim();
  const fullName = process.env.DEV_FULL_NAME?.trim();
  const email = process.env.DEV_EMAIL?.trim();
  const password = process.env.DEV_PASSWORD;

  if (!username || !fullName || !email || !password || password.length < 10) {
    console.error(
      'Usage: set DEV_USERNAME, DEV_FULL_NAME, DEV_EMAIL, and DEV_PASSWORD (min 10 chars) in env before running dev-admin:create.'
    );
    process.exitCode = 1;
    return;
  }

  const existing = await prisma.developerAccount.findFirst({
    where: { OR: [{ username }, { email }] },
  });
  if (existing) {
    throw new Error(`Developer account '${username}' or '${email}' already exists.`);
  }

  const passwordHash = await hashPassword(password);
  const dev = await prisma.developerAccount.create({
    data: {
      username,
      fullName,
      email,
      passwordHash,
      isActive: true,
    },
    select: {
      id: true,
      username: true,
      fullName: true,
      email: true,
    },
  });

  console.log('Developer account created:', dev);
}

main()
  .catch((error) => {
    console.error('Failed to create developer account:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
