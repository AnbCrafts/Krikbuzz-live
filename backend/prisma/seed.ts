import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import {
  MatchStatus,
  PrismaClient,
  Role,
} from '../src/generated/prisma/client.js';
import { SEED_MATCHES } from '../src/modules/simulator/services/match-catalog.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL must be set before running the seed script.');
}

function createSeedPool(connectionString: string): pg.Pool {
  try {
    const url = new URL(connectionString);
    const isLocal =
      url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    const sslMode = url.searchParams.get('sslmode');

    if (!isLocal && sslMode !== 'disable') {
      url.searchParams.delete('sslmode');
      return new pg.Pool({
        connectionString: url.toString(),
        ssl: { rejectUnauthorized: false },
      });
    }
  } catch {
    // Fallback to raw connectionString
  }

  return new pg.Pool({ connectionString });
}

const pool = createSeedPool(databaseUrl);
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main(): Promise<void> {
  const demoMatchId = process.env.DEMO_MATCH_ID ?? 'demo';

  for (const def of SEED_MATCHES) {
    const id = def.id === 'demo' ? demoMatchId : def.id;
    await prisma.match.upsert({
      where: { id },
      update: {
        title: def.title,
        teamA: def.teamA,
        teamAShort: def.teamAShort,
        teamB: def.teamB,
        teamBShort: def.teamBShort,
        venue: def.venue,
        oversPerInnings: def.oversPerInnings,
      },
      create: {
        id,
        title: def.title,
        teamA: def.teamA,
        teamAShort: def.teamAShort,
        teamB: def.teamB,
        teamBShort: def.teamBShort,
        venue: def.venue,
        status: MatchStatus.LIVE,
        oversPerInnings: def.oversPerInnings,
        currentInnings: 1,
        battingTeam: def.teamA,
        bowlingTeam: def.teamB,
      },
    });
  }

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

  const ids = SEED_MATCHES.map((m) => (m.id === 'demo' ? demoMatchId : m.id));
  console.log(
    `Seed complete: matches=[${ids.join(', ')}], admin="${adminEmail}", fan="${fanEmail}"`,
  );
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
