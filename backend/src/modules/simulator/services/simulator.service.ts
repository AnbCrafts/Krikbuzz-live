import {
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  APP_EVENTS,
  type BallEventPayload,
  type InningsCompletedPayload,
  type OverCompletedPayload,
} from '../../../common/types/events.types.js';
import {
  computeScorecard,
  formatOvers,
  type ScorecardSnapshot,
} from '../../../common/utils/cricket.util.js';
import { MatchStatus } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import {
  EXTRA_FROM_API,
  WICKET_FROM_API,
  serializeBall,
  toBallStatInput,
} from '../../matches/services/ball.mapper.js';
import type { SimulateBallInput } from '../validations/simulator.validation.js';
import { SEED_MATCHES, TEAM_LINEUPS } from './match-catalog.js';

const FALLBACK_BATTERS = [
  'Batter 1',
  'Batter 2',
  'Batter 3',
  'Batter 4',
  'Batter 5',
  'Batter 6',
  'Batter 7',
  'Batter 8',
  'Batter 9',
  'Batter 10',
  'Batter 11',
];

const FALLBACK_BOWLERS = ['Bowler 1', 'Bowler 2', 'Bowler 3', 'Bowler 4'];

const WICKET_TYPES: NonNullable<BallEventPayload['wicketType']>[] = [
  'caught',
  'bowled',
  'lbw',
  'stumped',
  'run_out',
];

interface GeneratedOutcome {
  runsOffBat: number;
  extras: number;
  extraType: BallEventPayload['extraType'];
  isLegal: boolean;
  isWicket: boolean;
  wicketType: BallEventPayload['wicketType'];
}

@Injectable()
export class SimulatorService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SimulatorService.name);
  private readonly enabled: boolean;
  private readonly intervalMs: number;
  private readonly demoMatchId: string;
  private readonly timers: NodeJS.Timeout[] = [];
  private readonly startTimeouts: NodeJS.Timeout[] = [];
  private readonly inFlightMatches = new Set<string>();
  private readonly matchLocks = new Map<string, Promise<unknown>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    const nodeEnv = this.configService.get<string>('NODE_ENV') ?? 'development';
    const configuredEnabled =
      this.configService.get<boolean>('SIMULATOR_ENABLED') ?? true;
    this.enabled =
      nodeEnv !== 'test' &&
      configuredEnabled &&
      Boolean(process.env.DATABASE_URL);
    this.intervalMs =
      this.configService.get<number>('SIMULATOR_INTERVAL_MS') ?? 3000;
    this.demoMatchId =
      this.configService.get<string>('DEMO_MATCH_ID') ?? 'demo';
  }

  async onModuleInit(): Promise<void> {
    if (!this.enabled) {
      this.logger.log('Ball simulator auto-loop disabled.');
      return;
    }

    await this.ensureSeedMatchesExist();

    // Start each seeded match on a staggered interval so DB writes stay smooth.
    for (const def of SEED_MATCHES) {
      const matchId = def.id === 'demo' ? this.demoMatchId : def.id;
      const interval = def.id === 'demo' ? this.intervalMs : def.intervalMs;

      const schedule = () => {
        const timer = setInterval(() => {
          void this.tickMatch(matchId);
        }, interval);
        this.timers.push(timer);
      };

      if (def.initialDelayMs > 0) {
        const timeout = setTimeout(schedule, def.initialDelayMs);
        this.startTimeouts.push(timeout);
      } else {
        schedule();
      }
    }

    this.logger.log(
      `Ball simulator started for ${SEED_MATCHES.length} live matches (demo=${this.intervalMs}ms, others staggered 5–6s)`,
    );
  }

  onModuleDestroy(): void {
    for (const timeout of this.startTimeouts) {
      clearTimeout(timeout);
    }
    this.startTimeouts.length = 0;

    for (const timer of this.timers) {
      clearInterval(timer);
    }
    this.timers.length = 0;
  }

  async simulateDeliveries(
    matchId: string,
    input: SimulateBallInput,
  ): Promise<{ balls: BallEventPayload[]; scorecard: ScorecardSnapshot }> {
    const count = input?.count ?? 1;
    const emitted: BallEventPayload[] = [];

    for (let i = 0; i < count; i += 1) {
      const override = i === 0 ? input : undefined;
      const ball = await this.recordNextBall(matchId, override);
      emitted.push(ball);
    }

    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { currentInnings: true },
    });

    const inningsBalls = await this.prisma.ball.findMany({
      where: { matchId, innings: match?.currentInnings ?? 1 },
      orderBy: { seq: 'asc' },
    });

    return {
      balls: emitted,
      scorecard: computeScorecard(inningsBalls.map(toBallStatInput)),
    };
  }

  private async tickMatch(matchId: string): Promise<void> {
    if (this.inFlightMatches.has(matchId)) return;
    this.inFlightMatches.add(matchId);

    try {
      await this.recordNextBall(matchId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Simulator tick failed for "${matchId}": ${msg}`);
    } finally {
      this.inFlightMatches.delete(matchId);
    }
  }

  private async ensureSeedMatchesExist(): Promise<void> {
    for (const def of SEED_MATCHES) {
      const id = def.id === 'demo' ? this.demoMatchId : def.id;
      await this.prisma.match.upsert({
        where: { id },
        update: {},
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
  }

  async recordNextBall(
    matchId: string,
    override?: SimulateBallInput,
  ): Promise<BallEventPayload> {
    const previous = this.matchLocks.get(matchId) ?? Promise.resolve();
    const run = previous
      .catch(() => undefined)
      .then(() => this.recordNextBallWithRetry(matchId, override));

    this.matchLocks.set(matchId, run);
    try {
      return await run;
    } finally {
      if (this.matchLocks.get(matchId) === run) {
        this.matchLocks.delete(matchId);
      }
    }
  }

  private async recordNextBallWithRetry(
    matchId: string,
    override?: SimulateBallInput,
  ): Promise<BallEventPayload> {
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await this.executeRecordNextBall(matchId, override);
      } catch (err) {
        const isUniqueSeqCollision =
          typeof err === 'object' &&
          err !== null &&
          'code' in err &&
          (err as { code?: string }).code === 'P2002';
        if (!isUniqueSeqCollision || attempt === maxAttempts) {
          throw err;
        }
        this.logger.warn(
          `Retrying recordNextBall for "${matchId}" after seq collision (attempt ${attempt}/${maxAttempts})`,
        );
      }
    }
    throw new Error(`Failed to record next ball for "${matchId}"`);
  }

  private async executeRecordNextBall(
    matchId: string,
    override?: SimulateBallInput,
  ): Promise<BallEventPayload> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      throw new NotFoundException(`Match "${matchId}" not found`);
    }

    const existingBalls = await this.prisma.ball.findMany({
      where: { matchId, innings: match.currentInnings },
      orderBy: { seq: 'asc' },
    });

    const lastBallOverall = await this.prisma.ball.findFirst({
      where: { matchId },
      orderBy: { seq: 'desc' },
      select: { seq: true },
    });

    const currentCard = computeScorecard(existingBalls.map(toBallStatInput));
    const maxLegalBalls = match.oversPerInnings * 6;
    const isInningsDone =
      currentCard.legalBalls >= maxLegalBalls ||
      currentCard.wickets >= 10 ||
      (match.currentInnings === 2 &&
        match.target !== null &&
        currentCard.totalRuns >= match.target);

    let activeInnings = match.currentInnings;
    let activeBattingTeam = match.battingTeam;
    let activeBowlingTeam = match.bowlingTeam;
    let activeBalls = existingBalls;

    if (isInningsDone) {
      if (activeInnings === 1) {
        const target = currentCard.totalRuns + 1;
        activeInnings = 2;
        activeBattingTeam = match.bowlingTeam;
        activeBowlingTeam = match.battingTeam;
        activeBalls = [];

        await this.prisma.match.update({
          where: { id: matchId },
          data: {
            currentInnings: 2,
            battingTeam: activeBattingTeam,
            bowlingTeam: activeBowlingTeam,
            target,
            status: MatchStatus.LIVE,
          },
        });
      } else {
        // Loop forever for the live demo match by resetting the innings history.
        await this.prisma.$transaction([
          this.prisma.ball.deleteMany({ where: { matchId } }),
          this.prisma.prediction.deleteMany({ where: { matchId } }),
          this.prisma.inningsSummary.deleteMany({ where: { matchId } }),
          this.prisma.match.update({
            where: { id: matchId },
            data: {
              currentInnings: 1,
              battingTeam: match.teamA,
              bowlingTeam: match.teamB,
              target: null,
              status: MatchStatus.LIVE,
            },
          }),
        ]);
        activeInnings = 1;
        activeBattingTeam = match.teamA;
        activeBowlingTeam = match.teamB;
        activeBalls = [];
        this.logger.log(`Match "${matchId}" completed — looped back to Innings 1`);
      }
    }

    const updatedCard =
      activeBalls === existingBalls
        ? currentCard
        : computeScorecard(activeBalls.map(toBallStatInput));
    const lastSeq =
      activeBalls.length === 0 && activeInnings === 1 && isInningsDone
        ? 0
        : (lastBallOverall?.seq ?? 0);

    const nextSeq = lastSeq + 1;
    const over = Math.floor(updatedCard.legalBalls / 6) + 1;
    const nextBallNumber = (updatedCard.legalBalls % 6) + 1;

    const { batter, nonStriker, bowler } = this.pickPlayers(
      activeBattingTeam,
      activeBowlingTeam,
      activeBalls,
      over,
    );

    const outcome = this.buildOutcome(override);
    const totalRuns = outcome.runsOffBat + outcome.extras;

    const created = await this.prisma.ball.create({
      data: {
        matchId,
        seq: nextSeq,
        innings: activeInnings,
        over,
        ballInOver: nextBallNumber,
        batter,
        nonStriker,
        bowler,
        runsOffBat: outcome.runsOffBat,
        extras: outcome.extras,
        totalRuns,
        extraType: outcome.extraType ? EXTRA_FROM_API[outcome.extraType] : null,
        isLegal: outcome.isLegal,
        isWicket: outcome.isWicket,
        wicketType: outcome.wicketType
          ? WICKET_FROM_API[outcome.wicketType]
          : null,
        dismissedPlayer: outcome.isWicket ? batter : null,
      },
    });

    const payload = serializeBall(created);
    this.eventEmitter.emit(APP_EVENTS.BALL_RECORDED, payload);

    const newLegalBalls = updatedCard.legalBalls + (outcome.isLegal ? 1 : 0);
    const newTotalRuns = updatedCard.totalRuns + totalRuns;
    const newWickets = updatedCard.wickets + (outcome.isWicket ? 1 : 0);

    // Emit over completed event when a legal 6th ball finishes the over.
    if (outcome.isLegal && newLegalBalls % 6 === 0) {
      const overRuns =
        activeBalls
          .filter((b) => b.over === over)
          .reduce((sum, b) => sum + b.totalRuns, 0) + totalRuns;
      const overWickets =
        activeBalls.filter((b) => b.over === over && b.isWicket).length +
        (outcome.isWicket ? 1 : 0);

      const overEvent: OverCompletedPayload = {
        matchId,
        innings: activeInnings,
        over,
        totalRuns: overRuns,
        wickets: overWickets,
      };
      this.eventEmitter.emit(APP_EVENTS.OVER_COMPLETED, overEvent);
    }

    // Emit innings completed event for G2 AI summary generation.
    const reachedTarget =
      activeInnings === 2 &&
      match.target !== null &&
      newTotalRuns >= match.target;
    if (newLegalBalls >= maxLegalBalls || newWickets >= 10 || reachedTarget) {
      const inningsEvent: InningsCompletedPayload = {
        matchId,
        innings: activeInnings,
        battingTeam: activeBattingTeam,
        totalRuns: newTotalRuns,
        wickets: newWickets,
        overs: formatOvers(newLegalBalls),
      };
      this.eventEmitter.emit(APP_EVENTS.INNINGS_COMPLETED, inningsEvent);
    }

    return payload;
  }

  private pickPlayers(
    battingTeam: string,
    bowlingTeam: string,
    inningsBalls: {
      batter: string;
      nonStriker: string;
      runsOffBat: number;
      extras: number;
      isLegal: boolean;
      isWicket: boolean;
      dismissedPlayer: string | null;
      over: number;
    }[],
    currentOver: number,
  ): { batter: string; nonStriker: string; bowler: string } {
    const batters = TEAM_LINEUPS[battingTeam]?.batters ?? FALLBACK_BATTERS;
    const bowlers = TEAM_LINEUPS[bowlingTeam]?.bowlers ?? FALLBACK_BOWLERS;

    let striker = batters[0];
    let nonStriker = batters[1];
    let nextBatterIdx = 2;

    for (let i = 0; i < inningsBalls.length; i += 1) {
      const b = inningsBalls[i];
      striker = b.batter;
      nonStriker = b.nonStriker;

      if (b.isWicket && b.dismissedPlayer) {
        const replacement = batters[Math.min(nextBatterIdx, batters.length - 1)];
        nextBatterIdx += 1;
        if (b.dismissedPlayer === striker) {
          striker = replacement;
        } else {
          nonStriker = replacement;
        }
      }

      if ((b.runsOffBat + b.extras) % 2 === 1) {
        [striker, nonStriker] = [nonStriker, striker];
      }

      const nextBall = inningsBalls[i + 1];
      if (b.isLegal && nextBall && nextBall.over !== b.over) {
        [striker, nonStriker] = [nonStriker, striker];
      } else if (b.isLegal && !nextBall && b.over !== currentOver) {
        [striker, nonStriker] = [nonStriker, striker];
      }
    }

    const bowler = bowlers[(currentOver - 1) % bowlers.length];
    return { batter: striker, nonStriker, bowler };
  }

  private buildOutcome(override?: SimulateBallInput): GeneratedOutcome {
    if (
      override &&
      (override.runsOffBat !== undefined ||
        override.extraType !== undefined ||
        override.isWicket !== undefined)
    ) {
      const extraType = override.extraType ?? null;
      const isLegal = extraType !== 'wide' && extraType !== 'no_ball';
      const extras =
        override.extras ?? (extraType === 'wide' || extraType === 'no_ball' ? 1 : extraType ? 1 : 0);
      const runsOffBat =
        extraType === 'wide' || extraType === 'bye' || extraType === 'leg_bye'
          ? 0
          : (override.runsOffBat ?? 0);
      const isWicket = Boolean(override.isWicket);
      return {
        runsOffBat,
        extras,
        extraType,
        isLegal,
        isWicket,
        wicketType: isWicket ? (override.wicketType ?? 'caught') : null,
      };
    }

    const roll = Math.random();
    if (roll < 0.05) {
      return {
        runsOffBat: 0,
        extras: 0,
        extraType: null,
        isLegal: true,
        isWicket: true,
        wicketType:
          WICKET_TYPES[Math.floor(Math.random() * WICKET_TYPES.length)],
      };
    }
    if (roll < 0.09) {
      return {
        runsOffBat: 0,
        extras: 1,
        extraType: 'wide',
        isLegal: false,
        isWicket: false,
        wicketType: null,
      };
    }
    if (roll < 0.11) {
      const batRuns = Math.random() < 0.35 ? 4 : Math.random() < 0.5 ? 1 : 0;
      return {
        runsOffBat: batRuns,
        extras: 1,
        extraType: 'no_ball',
        isLegal: false,
        isWicket: false,
        wicketType: null,
      };
    }
    if (roll < 0.14) {
      return {
        runsOffBat: 0,
        extras: Math.random() < 0.7 ? 1 : 2,
        extraType: Math.random() < 0.5 ? 'bye' : 'leg_bye',
        isLegal: true,
        isWicket: false,
        wicketType: null,
      };
    }
    if (roll < 0.42) {
      return {
        runsOffBat: 0,
        extras: 0,
        extraType: null,
        isLegal: true,
        isWicket: false,
        wicketType: null,
      };
    }
    if (roll < 0.72) {
      return {
        runsOffBat: 1,
        extras: 0,
        extraType: null,
        isLegal: true,
        isWicket: false,
        wicketType: null,
      };
    }
    if (roll < 0.83) {
      return {
        runsOffBat: 2,
        extras: 0,
        extraType: null,
        isLegal: true,
        isWicket: false,
        wicketType: null,
      };
    }
    if (roll < 0.93) {
      return {
        runsOffBat: 4,
        extras: 0,
        extraType: null,
        isLegal: true,
        isWicket: false,
        wicketType: null,
      };
    }
    return {
      runsOffBat: 6,
      extras: 0,
      extraType: null,
      isLegal: true,
      isWicket: false,
      wicketType: null,
    };
  }
}
