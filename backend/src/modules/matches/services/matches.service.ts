import { Injectable, NotFoundException } from '@nestjs/common';
import type { BallEventPayload } from '../../../common/types/events.types.js';
import {
  computeScorecard,
  type ScorecardSnapshot,
} from '../../../common/utils/cricket.util.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { serializeBall, toBallStatInput } from './ball.mapper.js';

export interface MatchSummaryDto {
  id: string;
  title: string;
  teamA: string;
  teamAShort: string;
  teamB: string;
  teamBShort: string;
  venue: string;
  status: string;
  oversPerInnings: number;
  currentInnings: number;
  battingTeam: string;
  bowlingTeam: string;
  target: number | null;
  lastSeq: number;
  scorecard: {
    totalRuns: number;
    wickets: number;
    extras: number;
    legalBalls: number;
    overs: string;
    runRate: number;
    currentOver: number;
    ballInCurrentOver: number;
  };
}

export interface MatchDetailDto extends Omit<MatchSummaryDto, 'scorecard'> {
  scorecard: ScorecardSnapshot;
  recentBalls: BallEventPayload[];
}

@Injectable()
export class MatchesService {
  constructor(private readonly prisma: PrismaService) {}

  async listMatches(): Promise<{ matches: MatchSummaryDto[] }> {
    const matches = await this.prisma.match.findMany({
      orderBy: { createdAt: 'asc' },
    });

    const summaries = await Promise.all(
      matches.map(async (match) => {
        const [lastBall, inningsBalls] = await Promise.all([
          this.prisma.ball.findFirst({
            where: { matchId: match.id },
            orderBy: { seq: 'desc' },
            select: { seq: true },
          }),
          this.prisma.ball.findMany({
            where: { matchId: match.id, innings: match.currentInnings },
            orderBy: { seq: 'asc' },
          }),
        ]);

        const card = computeScorecard(inningsBalls.map(toBallStatInput));

        return {
          id: match.id,
          title: match.title,
          teamA: match.teamA,
          teamAShort: match.teamAShort,
          teamB: match.teamB,
          teamBShort: match.teamBShort,
          venue: match.venue,
          status: match.status.toLowerCase(),
          oversPerInnings: match.oversPerInnings,
          currentInnings: match.currentInnings,
          battingTeam: match.battingTeam,
          bowlingTeam: match.bowlingTeam,
          target: match.target,
          lastSeq: lastBall?.seq ?? 0,
          scorecard: {
            totalRuns: card.totalRuns,
            wickets: card.wickets,
            extras: card.extras,
            legalBalls: card.legalBalls,
            overs: card.overs,
            runRate: card.runRate,
            currentOver: card.currentOver,
            ballInCurrentOver: card.ballInCurrentOver,
          },
        };
      }),
    );

    return { matches: summaries };
  }

  async getMatchDetail(matchId: string): Promise<MatchDetailDto> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      throw new NotFoundException(`Match "${matchId}" not found`);
    }

    const [inningsBalls, lastBall, recentBalls] = await Promise.all([
      this.prisma.ball.findMany({
        where: { matchId, innings: match.currentInnings },
        orderBy: { seq: 'asc' },
      }),
      this.prisma.ball.findFirst({
        where: { matchId },
        orderBy: { seq: 'desc' },
        select: { seq: true },
      }),
      this.prisma.ball.findMany({
        where: { matchId },
        orderBy: { seq: 'desc' },
        take: 24,
      }),
    ]);

    return {
      id: match.id,
      title: match.title,
      teamA: match.teamA,
      teamAShort: match.teamAShort,
      teamB: match.teamB,
      teamBShort: match.teamBShort,
      venue: match.venue,
      status: match.status.toLowerCase(),
      oversPerInnings: match.oversPerInnings,
      currentInnings: match.currentInnings,
      battingTeam: match.battingTeam,
      bowlingTeam: match.bowlingTeam,
      target: match.target,
      lastSeq: lastBall?.seq ?? 0,
      scorecard: computeScorecard(inningsBalls.map(toBallStatInput)),
      recentBalls: recentBalls.map(serializeBall),
    };
  }

  async getBallsSince(
    matchId: string,
    since: number,
  ): Promise<{ balls: BallEventPayload[] }> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });

    if (!match) {
      throw new NotFoundException(`Match "${matchId}" not found`);
    }

    const balls = await this.prisma.ball.findMany({
      where: {
        matchId,
        seq: { gt: since },
      },
      orderBy: { seq: 'asc' },
    });

    return { balls: balls.map(serializeBall) };
  }
}
