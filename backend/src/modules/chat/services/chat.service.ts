import {
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  APP_EVENTS,
  type ChatMessageEventPayload,
} from '../../../common/types/events.types.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { LlmService } from '../../../infrastructure/llm/llm.service.js';
import { RedisService } from '../../../infrastructure/redis/redis.service.js';

const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10_000;

const BLOCKED_TERMS_PATTERN =
  /\b(fuck|fucking|shithead|asshole|bitch|bastard|slur|kill yourself|kys|rape|motherfucker|nigger|faggot|chutiya|madarchod|bhenchod|harami)\b/i;

@Injectable()
export class ChatService {
  private readonly localBuckets = new Map<string, number[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly llmService: LlmService,
    private readonly redisService: RedisService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async listMessages(
    matchId: string,
  ): Promise<{ messages: ChatMessageEventPayload[] }> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });

    if (!match) {
      throw new NotFoundException(`Match "${matchId}" not found`);
    }

    const rows = await this.prisma.chatMessage.findMany({
      where: { matchId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        user: { select: { name: true } },
      },
    });

    const messages: ChatMessageEventPayload[] = rows
      .reverse()
      .map((row) => ({
        id: row.id,
        matchId: row.matchId,
        userId: row.userId,
        userName: row.user.name,
        text: row.text,
        createdAt: row.createdAt.toISOString(),
      }));

    return { messages };
  }

  async postMessage(
    userId: string,
    userName: string,
    matchId: string,
    text: string,
  ): Promise<ChatMessageEventPayload> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });

    if (!match) {
      throw new NotFoundException(`Match "${matchId}" not found`);
    }

    await this.enforceRateLimit(userId);
    await this.moderateText(text);

    const created = await this.prisma.chatMessage.create({
      data: {
        matchId,
        userId,
        text,
      },
    });

    const payload: ChatMessageEventPayload = {
      id: created.id,
      matchId: created.matchId,
      userId: created.userId,
      userName,
      text: created.text,
      createdAt: created.createdAt.toISOString(),
    };

    this.eventEmitter.emit(APP_EVENTS.CHAT_MESSAGE_CREATED, payload);
    return payload;
  }

  private async enforceRateLimit(userId: string): Promise<void> {
    const redis = this.redisService.getClient();
    if (redis) {
      const bucket = Math.floor(Date.now() / RATE_LIMIT_WINDOW_MS);
      const key = `ratelimit:chat:${userId}:${bucket}`;
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.pexpire(key, RATE_LIMIT_WINDOW_MS);
      }
      if (count > RATE_LIMIT_MAX) {
        throw new HttpException(
          'Rate limit exceeded: max 5 messages per 10 seconds',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      return;
    }

    const now = Date.now();
    const cutoff = now - RATE_LIMIT_WINDOW_MS;
    const timestamps = (this.localBuckets.get(userId) ?? []).filter(
      (ts) => ts > cutoff,
    );

    if (timestamps.length >= RATE_LIMIT_MAX) {
      this.localBuckets.set(userId, timestamps);
      throw new HttpException(
        'Rate limit exceeded: max 5 messages per 10 seconds',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    timestamps.push(now);
    this.localBuckets.set(userId, timestamps);
  }

  private async moderateText(text: string): Promise<void> {
    if (BLOCKED_TERMS_PATTERN.test(text)) {
      throw new UnprocessableEntityException(
        'Message blocked by moderation: abusive language is not allowed',
      );
    }

    if (!this.llmService.isChannelEnabled('chat')) {
      return;
    }

    const verdict = await this.llmService.generateText({
      channel: 'chat',
      systemInstruction:
        'You are a strict cricket fan chat moderator. Reply with EXACTLY one word: ALLOW or BLOCK. BLOCK hate speech, slurs, profanity, harassment, threats, sexual abuse, or spam/scams. ALLOW normal cricket banter, excitement, and criticism of players/shots.',
      prompt: `Message: """${text}"""`,
      temperature: 0,
      maxOutputTokens: 10,
    });

    if (verdict && verdict.toUpperCase().includes('BLOCK')) {
      throw new UnprocessableEntityException(
        'Message blocked by moderation: violates community guidelines',
      );
    }
  }
}
