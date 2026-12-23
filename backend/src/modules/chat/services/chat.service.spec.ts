import { HttpException, HttpStatus, UnprocessableEntityException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import type { LlmService } from '../../../infrastructure/llm/llm.service.js';
import type { RedisService } from '../../../infrastructure/redis/redis.service.js';
import { ChatService } from './chat.service.js';

describe('ChatService', () => {
  const mockMatchFindUnique = vi.fn();
  const mockChatCreate = vi.fn();
  const prisma = {
    match: { findUnique: mockMatchFindUnique },
    chatMessage: { create: mockChatCreate },
  } as unknown as PrismaService;

  const llmService = {
    isEnabled: true,
    isChannelEnabled: vi.fn().mockReturnValue(true),
    generateText: vi.fn(),
  } as unknown as LlmService;

  const redisService = {
    getClient: vi.fn().mockReturnValue(null),
  } as unknown as RedisService;

  const mockEmit = vi.fn();
  const eventEmitter = {
    emit: mockEmit,
  } as unknown as EventEmitter2;

  let service: ChatService;

  beforeEach(() => {
    vi.clearAllMocks();
    mockMatchFindUnique.mockResolvedValue({ id: 'demo' });
    mockChatCreate.mockResolvedValue({
      id: 'c1',
      matchId: 'demo',
      userId: 'u1',
      text: 'What a six!',
      createdAt: new Date('2026-12-22T00:00:00.000Z'),
    });
    (llmService.generateText as ReturnType<typeof vi.fn>).mockResolvedValue(
      'ALLOW',
    );
    service = new ChatService(prisma, llmService, redisService, eventEmitter);
  });

  it('allows clean cricket messages and emits realtime event', async () => {
    const result = await service.postMessage('u1', 'Fan', 'demo', 'What a six!');
    expect(result.text).toBe('What a six!');
    expect(mockEmit).toHaveBeenCalledTimes(1);
  });

  it('blocks abusive messages via deterministic filter with HTTP 422', async () => {
    await expect(
      service.postMessage('u1', 'Fan', 'demo', 'You are an asshole'),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(mockChatCreate).not.toHaveBeenCalled();
  });

  it('blocks messages flagged by AI moderation with HTTP 422', async () => {
    (llmService.generateText as ReturnType<typeof vi.fn>).mockResolvedValue(
      'BLOCK',
    );

    await expect(
      service.postMessage('u1', 'Fan', 'demo', 'go die you loser'),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(mockChatCreate).not.toHaveBeenCalled();
  });

  it('enforces 5 messages per 10 seconds rate limit with HTTP 429', async () => {
    for (let i = 0; i < 5; i += 1) {
      await service.postMessage('rate-user', 'Fan', 'demo', `msg ${i}`);
    }

    try {
      await service.postMessage('rate-user', 'Fan', 'demo', 'msg 6');
      expect.unreachable('Expected 429');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  });
});
