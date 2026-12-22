import { ConflictException } from '@nestjs/common';
import { PredictionBucket } from '../../../generated/prisma/client.js';
import type { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { PredictionsService } from './predictions.service.js';

describe('PredictionsService', () => {
  const mockMatchFindUnique = vi.fn();
  const mockBallFindFirst = vi.fn();
  const mockPredFindUnique = vi.fn();
  const mockPredFindMany = vi.fn();
  const mockPredCreate = vi.fn();
  const mockPredUpdate = vi.fn();
  const mockTransaction = vi.fn();

  const prisma = {
    match: { findUnique: mockMatchFindUnique },
    ball: { findFirst: mockBallFindFirst },
    prediction: {
      findUnique: mockPredFindUnique,
      findMany: mockPredFindMany,
      create: mockPredCreate,
      update: mockPredUpdate,
    },
    $transaction: mockTransaction,
  } as unknown as PrismaService;

  let service: PredictionsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PredictionsService(prisma);
  });

  it('locks predictions once the target over has started', async () => {
    mockMatchFindUnique.mockResolvedValue({
      id: 'demo',
      currentInnings: 1,
      oversPerInnings: 20,
    });
    mockBallFindFirst.mockResolvedValue({ id: 'b1' });

    await expect(
      service.createPrediction('u1', 'demo', {
        innings: 1,
        over: 1,
        bucket: '6-10',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('prevents duplicate predictions by the same user for the same over', async () => {
    mockMatchFindUnique.mockResolvedValue({
      id: 'demo',
      currentInnings: 1,
      oversPerInnings: 20,
    });
    mockBallFindFirst.mockResolvedValue(null);
    mockPredFindUnique.mockResolvedValue({ id: 'existing' });

    await expect(
      service.createPrediction('u1', 'demo', {
        innings: 1,
        over: 2,
        bucket: '0-5',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('scores pending predictions at over end (10 exact / 3 adjacent / 0 miss)', async () => {
    mockPredFindMany.mockResolvedValue([
      { id: 'p1', bucket: PredictionBucket.LOW },
      { id: 'p2', bucket: PredictionBucket.MID },
      { id: 'p3', bucket: PredictionBucket.HIGH },
    ]);
    mockTransaction.mockResolvedValue([]);

    const count = await service.scoreOverPredictions('demo', 1, 1, 8);
    expect(count).toBe(3);

    expect(mockPredUpdate).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { id: 'p1' },
        data: expect.objectContaining({ points: 3, actualRuns: 8 }),
      }),
    );
    expect(mockPredUpdate).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { id: 'p2' },
        data: expect.objectContaining({ points: 10, actualRuns: 8 }),
      }),
    );
    expect(mockPredUpdate).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        where: { id: 'p3' },
        data: expect.objectContaining({ points: 3, actualRuns: 8 }),
      }),
    );
  });
});
