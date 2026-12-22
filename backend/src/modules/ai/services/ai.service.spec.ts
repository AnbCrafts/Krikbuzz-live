import { EventEmitter2 } from '@nestjs/event-emitter';
import type { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import type { LlmService } from '../../../infrastructure/llm/llm.service.js';
import { AiService } from './ai.service.js';

describe('AiService', () => {
  const mockMatchFindUnique = vi.fn();
  const mockBallFindMany = vi.fn();
  const mockBallUpdate = vi.fn();
  const prisma = {
    match: { findUnique: mockMatchFindUnique },
    ball: { findMany: mockBallFindMany, update: mockBallUpdate },
  } as unknown as PrismaService;

  const llmService = {
    isEnabled: false,
    generateText: vi.fn().mockResolvedValue(null),
  } as unknown as LlmService;

  const eventEmitter = {
    emit: vi.fn(),
  } as unknown as EventEmitter2;

  let service: AiService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AiService(prisma, llmService, eventEmitter);
  });

  it('produces deterministic fallback commentary when LLM returns null', async () => {
    const line = await service.generateBallCommentary({
      id: 'b1',
      matchId: 'demo',
      seq: 1,
      innings: 1,
      over: 1,
      ballInOver: 1,
      batter: 'Rohit Sharma',
      nonStriker: 'Shubman Gill',
      bowler: 'Mitchell Starc',
      runsOffBat: 6,
      extras: 0,
      totalRuns: 6,
      extraType: null,
      isLegal: true,
      isWicket: false,
      wicketType: null,
      dismissedPlayer: null,
      commentary: null,
      createdAt: '2026-12-22T00:00:00.000Z',
    });

    expect(line).toContain('SIX');
    expect(line).toContain('Rohit Sharma');
  });

  it('answers top scorer from stored balls and refuses unanswerable questions', async () => {
    mockMatchFindUnique.mockResolvedValue({
      id: 'demo',
      title: 'India vs Australia',
      teamA: 'India',
      teamB: 'Australia',
      venue: 'Wankhede',
      status: 'LIVE',
      oversPerInnings: 20,
      currentInnings: 1,
      battingTeam: 'India',
      bowlingTeam: 'Australia',
      target: null,
      inningsSummaries: [],
    });
    mockBallFindMany.mockResolvedValue([
      {
        seq: 1,
        innings: 1,
        over: 1,
        ballInOver: 1,
        batter: 'Virat Kohli',
        nonStriker: 'Rohit Sharma',
        bowler: 'Mitchell Starc',
        runsOffBat: 4,
        extras: 0,
        totalRuns: 4,
        extraType: null,
        isLegal: true,
        isWicket: false,
        wicketType: null,
        dismissedPlayer: null,
      },
    ]);

    const top = await service.askMatch('demo', 'Who is the top scorer?');
    expect(top.answer).toContain('Virat Kohli');
    expect(top.answer).toContain('4 runs');

    const refused = await service.askMatch(
      'demo',
      'What will the weather be tomorrow?',
    );
    expect(refused.answer.toLowerCase()).toContain('cannot answer');
  });
});
