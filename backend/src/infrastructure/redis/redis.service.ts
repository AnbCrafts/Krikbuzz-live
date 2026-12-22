import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private subscriber: Redis | null = null;
  private readonly handlers = new Map<string, Set<(message: string) => void>>();

  constructor(private readonly configService: ConfigService) {}

  get isEnabled(): boolean {
    return this.client !== null;
  }

  getClient(): Redis | null {
    return this.client;
  }

  async onModuleInit(): Promise<void> {
    const redisUrl = this.configService.get<string>('REDIS_URL');
    if (!redisUrl) {
      this.logger.warn('REDIS_URL is not set; Redis pub/sub disabled.');
      return;
    }

    try {
      this.client = new Redis(redisUrl, { maxRetriesPerRequest: 3 });
      this.subscriber = new Redis(redisUrl, { maxRetriesPerRequest: 3 });

      this.subscriber.on('message', (channel: string, message: string) => {
        const listeners = this.handlers.get(channel);
        if (!listeners) return;
        for (const handler of listeners) {
          handler(message);
        }
      });

      this.client.on('error', (err) => {
        this.logger.warn(`Redis client error: ${err.message}`);
      });
      this.subscriber.on('error', (err) => {
        this.logger.warn(`Redis subscriber error: ${err.message}`);
      });

      await Promise.all([this.client.ping(), this.subscriber.ping()]);
      this.logger.log('Connected to Redis');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Failed to initialize Redis: ${msg}`);
      await this.closeClients();
    }
  }

  async publish(channel: string, payload: unknown): Promise<void> {
    if (!this.client) return;
    await this.client.publish(channel, JSON.stringify(payload));
  }

  async subscribe(
    channel: string,
    handler: (message: string) => void,
  ): Promise<void> {
    if (!this.subscriber) return;

    let set = this.handlers.get(channel);
    if (!set) {
      set = new Set();
      this.handlers.set(channel, set);
      await this.subscriber.subscribe(channel);
    }
    set.add(handler);
  }

  async onModuleDestroy(): Promise<void> {
    await this.closeClients();
  }

  private async closeClients(): Promise<void> {
    const toClose = [this.client, this.subscriber].filter(
      (instance): instance is Redis => instance !== null,
    );
    this.client = null;
    this.subscriber = null;
    await Promise.allSettled(toClose.map((instance) => instance.quit()));
  }
}
