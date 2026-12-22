import type { BallEventPayload } from '../../../common/types/events.types.js';
import type { BallStatInput } from '../../../common/utils/cricket.util.js';
import { ExtraType, WicketType, type Ball } from '../../../generated/prisma/client.js';

const EXTRA_TO_API: Record<ExtraType, BallEventPayload['extraType']> = {
  [ExtraType.WIDE]: 'wide',
  [ExtraType.NO_BALL]: 'no_ball',
  [ExtraType.BYE]: 'bye',
  [ExtraType.LEG_BYE]: 'leg_bye',
};

const WICKET_TO_API: Record<WicketType, BallEventPayload['wicketType']> = {
  [WicketType.BOWLED]: 'bowled',
  [WicketType.CAUGHT]: 'caught',
  [WicketType.LBW]: 'lbw',
  [WicketType.RUN_OUT]: 'run_out',
  [WicketType.STUMPED]: 'stumped',
  [WicketType.HIT_WICKET]: 'hit_wicket',
};

export const EXTRA_FROM_API: Record<
  NonNullable<BallEventPayload['extraType']>,
  ExtraType
> = {
  wide: ExtraType.WIDE,
  no_ball: ExtraType.NO_BALL,
  bye: ExtraType.BYE,
  leg_bye: ExtraType.LEG_BYE,
};

export const WICKET_FROM_API: Record<
  NonNullable<BallEventPayload['wicketType']>,
  WicketType
> = {
  bowled: WicketType.BOWLED,
  caught: WicketType.CAUGHT,
  lbw: WicketType.LBW,
  run_out: WicketType.RUN_OUT,
  stumped: WicketType.STUMPED,
  hit_wicket: WicketType.HIT_WICKET,
};

export function serializeBall(ball: Ball): BallEventPayload {
  return {
    id: ball.id,
    matchId: ball.matchId,
    seq: ball.seq,
    innings: ball.innings,
    over: ball.over,
    ballInOver: ball.ballInOver,
    batter: ball.batter,
    nonStriker: ball.nonStriker,
    bowler: ball.bowler,
    runsOffBat: ball.runsOffBat,
    extras: ball.extras,
    totalRuns: ball.totalRuns,
    extraType: ball.extraType ? EXTRA_TO_API[ball.extraType] : null,
    isLegal: ball.isLegal,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType ? WICKET_TO_API[ball.wicketType] : null,
    dismissedPlayer: ball.dismissedPlayer,
    commentary: ball.commentary,
    createdAt: ball.createdAt.toISOString(),
  };
}

export function toBallStatInput(ball: Ball): BallStatInput {
  return {
    seq: ball.seq,
    innings: ball.innings,
    over: ball.over,
    ballInOver: ball.ballInOver,
    batter: ball.batter,
    nonStriker: ball.nonStriker,
    bowler: ball.bowler,
    runsOffBat: ball.runsOffBat,
    extras: ball.extras,
    totalRuns: ball.totalRuns,
    extraType: ball.extraType ? EXTRA_TO_API[ball.extraType] : null,
    isLegal: ball.isLegal,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType ? WICKET_TO_API[ball.wicketType] : null,
    dismissedPlayer: ball.dismissedPlayer,
  };
}
