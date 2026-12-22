export interface BallStatInput {
  seq: number;
  innings: number;
  over: number;
  ballInOver: number;
  batter: string;
  nonStriker: string;
  bowler: string;
  runsOffBat: number;
  extras: number;
  totalRuns: number;
  extraType: 'wide' | 'no_ball' | 'bye' | 'leg_bye' | null;
  isLegal: boolean;
  isWicket: boolean;
  wicketType:
    | 'bowled'
    | 'caught'
    | 'lbw'
    | 'run_out'
    | 'stumped'
    | 'hit_wicket'
    | null;
  dismissedPlayer: string | null;
}

export interface BatterStats {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
}

export interface BowlerStats {
  name: string;
  legalBalls: number;
  overs: string;
  runsConceded: number;
  wickets: number;
  economy: number;
}

export interface ScorecardSnapshot {
  totalRuns: number;
  wickets: number;
  extras: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  currentOver: number;
  ballInCurrentOver: number;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  topScorer: BatterStats | null;
  topBowler: BowlerStats | null;
}

const BOWLER_CREDITED_WICKETS = new Set([
  'bowled',
  'caught',
  'lbw',
  'stumped',
  'hit_wicket',
]);

export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const remainingBalls = safeBalls % 6;
  return `${completedOvers}.${remainingBalls}`;
}

export function calculateRunRate(totalRuns: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  const overs = legalBalls / 6;
  return Number((totalRuns / overs).toFixed(2));
}

export function computeScorecard(balls: BallStatInput[]): ScorecardSnapshot {
  let totalRuns = 0;
  let wickets = 0;
  let extras = 0;
  let legalBalls = 0;

  const batterMap = new Map<
    string,
    { runs: number; balls: number; fours: number; sixes: number; isOut: boolean }
  >();
  const bowlerMap = new Map<
    string,
    { legalBalls: number; runsConceded: number; wickets: number }
  >();

  for (const ball of balls) {
    totalRuns += ball.totalRuns;
    extras += ball.extras;
    if (ball.isLegal) {
      legalBalls += 1;
    }
    if (ball.isWicket) {
      wickets += 1;
    }

    let batter = batterMap.get(ball.batter);
    if (!batter) {
      batter = { runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false };
      batterMap.set(ball.batter, batter);
    }
    batter.runs += ball.runsOffBat;
    if (ball.extraType !== 'wide') {
      batter.balls += 1;
    }
    if (ball.runsOffBat === 4) batter.fours += 1;
    if (ball.runsOffBat === 6) batter.sixes += 1;

    if (ball.isWicket && ball.dismissedPlayer) {
      let dismissed = batterMap.get(ball.dismissedPlayer);
      if (!dismissed) {
        dismissed = { runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false };
        batterMap.set(ball.dismissedPlayer, dismissed);
      }
      dismissed.isOut = true;
    }

    let bowler = bowlerMap.get(ball.bowler);
    if (!bowler) {
      bowler = { legalBalls: 0, runsConceded: 0, wickets: 0 };
      bowlerMap.set(ball.bowler, bowler);
    }
    if (ball.isLegal) {
      bowler.legalBalls += 1;
    }
    if (ball.extraType !== 'bye' && ball.extraType !== 'leg_bye') {
      bowler.runsConceded += ball.totalRuns;
    }
    if (
      ball.isWicket &&
      ball.wicketType &&
      BOWLER_CREDITED_WICKETS.has(ball.wicketType)
    ) {
      bowler.wickets += 1;
    }
  }

  const batters: BatterStats[] = Array.from(batterMap.entries()).map(
    ([name, b]) => ({
      name,
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
      strikeRate: b.balls > 0 ? Number(((b.runs / b.balls) * 100).toFixed(2)) : 0,
      isOut: b.isOut,
    }),
  );

  const bowlers: BowlerStats[] = Array.from(bowlerMap.entries()).map(
    ([name, bw]) => ({
      name,
      legalBalls: bw.legalBalls,
      overs: formatOvers(bw.legalBalls),
      runsConceded: bw.runsConceded,
      wickets: bw.wickets,
      economy: calculateRunRate(bw.runsConceded, bw.legalBalls),
    }),
  );

  const topScorer =
    batters.length > 0
      ? [...batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0]
      : null;

  const topBowler =
    bowlers.length > 0
      ? [...bowlers].sort(
          (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded,
        )[0]
      : null;

  const completedOvers = Math.floor(legalBalls / 6);
  const ballInCurrentOver = legalBalls % 6;

  return {
    totalRuns,
    wickets,
    extras,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calculateRunRate(totalRuns, legalBalls),
    currentOver: completedOvers + 1,
    ballInCurrentOver,
    batters,
    bowlers,
    topScorer,
    topBowler,
  };
}
