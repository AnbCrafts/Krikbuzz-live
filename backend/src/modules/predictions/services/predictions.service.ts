import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  APP_EVENTS,
  type OverCompletedPayload,
} from '../../../common/types/events.types.js';
import {
  fromPrismaBucket,
  scorePrediction,
  toPrismaBucket,
} from '../../../common/utils/prediction.util.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import type {
  CreatePredictionInput,
  PredictionBucketLabel,
} from '../validations/predictions.validation.js';

export interface PredictionDto {
  id: string;
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucketLabel;
  points: number | null;
  actualRuns: number | null;
  createdAt: string;
  scoredAt: string | null;
}

export interface LeaderboardEntryDto {
  rank: number;
  userId: string;
  name: string;
  points: number;
  exactHits: number;
  adjacentHits: number;
  scoredPredictions: number;
  totalPredictions: number;
}

@Injectable()
export class PredictionsService {
  private readonly logger = new Logger(PredictionsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createPrediction(
    userId: string,
    matchId: string,
    input: CreatePredictionInput,
  ): Promise<PredictionDto> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true, currentInnings: true, oversPerInnings: true },
    });

    if (!match) {
      throw new NotFoundException(`Match "${matchId}" not found`);
    }

    if (input.over > match.oversPerInnings) {
      throw new BadRequestException(
        `Over must be between 1 and ${match.oversPerInnings}`,
      );
    }

    if (input.innings < match.currentInnings) {
      throw new ConflictException('Predictions for this innings are closed');
    }

    // Lock predictions as soon as the target over has started (first ball recorded).
    if (input.innings === match.currentInnings) {
      const startedBall = await this.prisma.ball.findFirst({
        where: {
          matchId,
          innings: input.innings,
          over: input.over,
        },
        select: { id: true },
      });

      if (startedBall) {
        throw new ConflictException(
          `Predictions for innings ${input.innings}, over ${input.over} are locked`,
        );
      }
    }

    const existing = await this.prisma.prediction.findUnique({
      where: {
        userId_matchId_innings_over: {
          userId,
          matchId,
          innings: input.innings,
          over: input.over,
        },
      },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException(
        `You already submitted a prediction for innings ${input.innings}, over ${input.over}`,
      );
    }

    const created = await this.prisma.prediction.create({
      data: {
        userId,
        matchId,
        innings: input.innings,
        over: input.over,
        bucket: toPrismaBucket(input.bucket),
      },
    });

    return this.toDto(created);
  }

  async getMyPredictions(
    userId: string,
    matchId: string,
  ): Promise<{ predictions: PredictionDto[] }> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });

    if (!match) {
      throw new NotFoundException(`Match "${matchId}" not found`);
    }

    const rows = await this.prisma.prediction.findMany({
      where: { userId, matchId },
      orderBy: [{ innings: 'desc' }, { over: 'desc' }],
    });

    return { predictions: rows.map((row) => this.toDto(row)) };
  }

  async getLeaderboard(
    matchId: string,
  ): Promise<{ leaderboard: LeaderboardEntryDto[] }> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });

    if (!match) {
      throw new NotFoundException(`Match "${matchId}" not found`);
    }

    const rows = await this.prisma.prediction.findMany({
      where: { matchId },
      select: {
        userId: true,
        points: true,
        user: { select: { name: true } },
      },
    });

    const stats = new Map<
      string,
      {
        name: string;
        points: number;
        exactHits: number;
        adjacentHits: number;
        scoredPredictions: number;
        totalPredictions: number;
      }
    >();

    for (const row of rows) {
      let entry = stats.get(row.userId);
      if (!entry) {
        entry = {
          name: row.user.name,
          points: 0,
          exactHits: 0,
          adjacentHits: 0,
          scoredPredictions: 0,
          totalPredictions: 0,
        };
        stats.set(row.userId, entry);
      }

      entry.totalPredictions += 1;
      if (row.points !== null) {
        entry.scoredPredictions += 1;
        entry.points += row.points;
        if (row.points === 10) entry.exactHits += 1;
        if (row.points === 3) entry.adjacentHits += 1;
      }
    }

    const sorted = Array.from(stats.entries())
      .map(([userId, entry]) => ({ userId, ...entry }))
      .sort(
        (a, b) =>
          b.points - a.points ||
          b.exactHits - a.exactHits ||
          a.name.localeCompare(b.name),
      );

    const leaderboard: LeaderboardEntryDto[] = sorted.map((entry, idx) => ({
      rank: idx + 1,
      ...entry,
    }));

    return { leaderboard };
  }

  @OnEvent(APP_EVENTS.OVER_COMPLETED)
  async handleOverCompleted(payload: OverCompletedPayload): Promise<void> {
    try {
      await this.scoreOverPredictions(
        payload.matchId,
        payload.innings,
        payload.over,
        payload.totalRuns,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Failed to score predictions for ${payload.matchId} inn=${payload.innings} over=${payload.over}: ${msg}`,
      );
    }
  }

  async scoreOverPredictions(
    matchId: string,
    innings: number,
    over: number,
    actualRuns: number,
  ): Promise<number> {
    const pending = await this.prisma.prediction.findMany({
      where: {
        matchId,
        innings,
        over,
        points: null,
      },
    });

    if (pending.length === 0) return 0;

    const now = new Date();
    await this.prisma.$transaction(
      pending.map((prediction) => {
        const label = fromPrismaBucket(prediction.bucket);
        const points = scorePrediction(label, actualRuns);
        return this.prisma.prediction.update({
          where: { id: prediction.id },
          data: {
            points,
            actualRuns,
            scoredAt: now,
          },
        });
      }),
    );

    this.logger.log(
      `Scored ${pending.length} predictions for match="${matchId}" inn=${innings} over=${over} (runs=${actualRuns})`,
    );
    return pending.length;
  }

  private toDto(row: {
    id: string;
    userId: string;
    matchId: string;
    innings: number;
    over: number;
    bucket: Parameters<typeof fromPrismaBucket>[0];
    points: number | null;
    actualRuns: number | null;
    createdAt: Date;
    scoredAt: Date | null;
  }): PredictionDto {
    return {
      id: row.id,
      userId: row.userId,
      matchId: row.matchId,
      innings: row.innings,
      over: row.over,
      bucket: fromPrismaBucket(row.bucket),
      points: row.points,
      actualRuns: row.actualRuns,
      createdAt: row.createdAt.toISOString(),
      scoredAt: row.scoredAt ? row.scoredAt.toISOString() : null,
    };
  }
}
