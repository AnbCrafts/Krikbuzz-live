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

  const sampleMatch = {
    id: 'eng-sa',
    title: 'England vs South Africa — T20I',
    teamA: 'England',
    teamB: 'South Africa',
    venue: "Lord's, London",
    status: 'LIVE',
    oversPerInnings: 20,
    currentInnings: 1,
    battingTeam: 'England',
    bowlingTeam: 'South Africa',
    target: null,
    inningsSummaries: [],
  };

  const sampleBalls = [
    {
      seq: 1,
      innings: 1,
      over: 1,
      ballInOver: 1,
      batter: 'Jos Buttler',
      nonStriker: 'Phil Salt',
      bowler: 'Kagiso Rabada',
      runsOffBat: 4,
      extras: 0,
      totalRuns: 4,
      extraType: null,
      isLegal: true,
      isWicket: false,
      wicketType: null,
      dismissedPlayer: null,
    },
    {
      seq: 2,
      innings: 1,
      over: 1,
      ballInOver: 2,
      batter: 'Jos Buttler',
      nonStriker: 'Phil Salt',
      bowler: 'Kagiso Rabada',
      runsOffBat: 6,
      extras: 0,
      totalRuns: 6,
      extraType: null,
      isLegal: true,
      isWicket: false,
      wicketType: null,
      dismissedPlayer: null,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    mockMatchFindUnique.mockResolvedValue(sampleMatch);
    mockBallFindMany.mockResolvedValue(sampleBalls);
    service = new AiService(prisma, llmService, eventEmitter);
  });

  it('produces grounded fallback commentary without calling Gemini in default mode', async () => {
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

    expect(line.toLowerCase()).toContain('six');
    expect(line).toContain('Rohit Sharma');
  });

  it('answers top scorer and "best player in both innings" from stored data', async () => {
    const top = await service.askMatch('eng-sa', 'Who is the top scorer?');
    expect(top.answer).toContain('Jos Buttler');
    expect(top.answer).toContain('10 runs');

    const best = await service.askMatch(
      'eng-sa',
      'who is playing best among the players in both innings right now',
    );
    expect(best.answer).toContain('Jos Buttler');
    expect(best.answer).toContain('Kagiso Rabada');
    expect(best.answer).toContain('Innings 2 has not started yet');
  });

  it('answers specific over and boundary queries from stored data', async () => {
    const overQ = await service.askMatch('eng-sa', 'How many runs in over 1?');
    expect(overQ.answer).toContain('10 runs');

    const boundaryQ = await service.askMatch('eng-sa', 'How many sixes and fours?');
    expect(boundaryQ.answer).toContain('1 four');
    expect(boundaryQ.answer).toContain('1 six');
  });

  it('strictly refuses unanswerable questions', async () => {
    const refused = await service.askMatch(
      'eng-sa',
      'What will the weather be tomorrow?',
    );
    expect(refused.answer.toLowerCase()).toContain('cannot answer');
  });

  it('caches identical /ask responses per (matchId, lastSeq, question)', async () => {
    const mockGenerate = llmService.generateText as ReturnType<typeof vi.fn>;
    mockGenerate.mockResolvedValueOnce('Jos Buttler leads with 10 runs off 2 balls.');

    const first = await service.askMatch('eng-sa', 'Who is leading?');
    const second = await service.askMatch('eng-sa', '  who   is leading? ');

    expect(first.answer).toBe('Jos Buttler leads with 10 runs off 2 balls.');
    expect(second.answer).toBe(first.answer);
    expect(mockGenerate).toHaveBeenCalledTimes(1);

    // Advance seq by adding a ball -> cache misses and recomputes
    mockBallFindMany.mockResolvedValueOnce([
      ...sampleBalls,
      { ...sampleBalls[1], seq: 3, ballInOver: 3, runsOffBat: 1, totalRuns: 1 },
    ]);
    mockGenerate.mockResolvedValueOnce('Jos Buttler leads with 11 runs off 3 balls.');

    const third = await service.askMatch('eng-sa', 'Who is leading?');
    expect(third.answer).toBe('Jos Buttler leads with 11 runs off 3 balls.');
    expect(mockGenerate).toHaveBeenCalledTimes(2);
  });
});
