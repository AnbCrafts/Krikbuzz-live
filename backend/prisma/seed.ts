import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { MatchStatus, PrismaClient, Role } from '../src/generated/prisma/client.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL must be set before running the seed script.');
}

const pool = new pg.Pool({ connectionString: databaseUrl });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main(): Promise<void> {
  const demoMatchId = process.env.DEMO_MATCH_ID ?? 'demo';

  await prisma.match.upsert({
    where: { id: demoMatchId },
    update: {},
    create: {
      id: demoMatchId,
      title: 'India vs Australia — Live Demo T20',
      teamA: 'India',
      teamAShort: 'IND',
      teamB: 'Australia',
      teamBShort: 'AUS',
      venue: 'Wankhede Stadium, Mumbai',
      status: MatchStatus.LIVE,
      oversPerInnings: 20,
      currentInnings: 1,
      battingTeam: 'India',
      bowlingTeam: 'Australia',
    },
  });

  const adminEmail = (
    process.env.SEED_ADMIN_EMAIL ?? 'admin@krikbuzz.live'
  ).toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMeAdmin123!';
  const adminHash = await bcrypt.hash(adminPassword, 10);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      name: 'Krikbuzz Admin',
      passwordHash: adminHash,
      role: Role.ADMIN,
    },
  });

  const fanEmail = (
    process.env.SEED_FAN_EMAIL ?? 'fan@krikbuzz.live'
  ).toLowerCase();
  const fanPassword = process.env.SEED_FAN_PASSWORD ?? 'ChangeMeFan123!';
  const fanHash = await bcrypt.hash(fanPassword, 10);

  await prisma.user.upsert({
    where: { email: fanEmail },
    update: {},
    create: {
      email: fanEmail,
      name: 'Demo Fan',
      passwordHash: fanHash,
      role: Role.FAN,
    },
  });

  console.log(`Seed complete: match="${demoMatchId}", admin="${adminEmail}", fan="${fanEmail}"`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
