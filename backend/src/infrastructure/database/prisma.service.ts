import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { PrismaClient } from '../../generated/prisma/client.js';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);
  private readonly pool: pg.Pool;
  private readonly hasDatabaseUrl: boolean;

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    const pool = connectionString
      ? new pg.Pool({ connectionString })
      : new pg.Pool();
    const adapter = new PrismaPg(pool);

    super({ adapter });

    this.pool = pool;
    this.hasDatabaseUrl = Boolean(connectionString);
  }

  async onModuleInit(): Promise<void> {
    if (!this.hasDatabaseUrl) {
      this.logger.warn(
        'DATABASE_URL is not set; skipping eager database connection.',
      );
      return;
    }

    await this.$connect();
    this.logger.log('Connected to PostgreSQL');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    await this.pool.end();
  }
}
