import type {
  BallEvent,
  BatterStats,
  BowlerStats,
  ScorecardSnapshot,
} from './types'

const BOWLER_CREDITED_WICKETS = new Set([
  'bowled',
  'caught',
  'lbw',
  'stumped',
  'hit_wicket',
])

export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls))
  return `${Math.floor(safeBalls / 6)}.${safeBalls % 6}`
}

export function calculateRunRate(totalRuns: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0
  return Number((totalRuns / (legalBalls / 6)).toFixed(2))
}

export function computeScorecard(balls: BallEvent[]): ScorecardSnapshot {
  let totalRuns = 0
  let wickets = 0
  let extras = 0
  let legalBalls = 0

  const batterMap = new Map<
    string,
    { runs: number; balls: number; fours: number; sixes: number; isOut: boolean }
  >()
  const bowlerMap = new Map<
    string,
    { legalBalls: number; runsConceded: number; wickets: number }
  >()

  for (const ball of balls) {
    totalRuns += ball.totalRuns
    extras += ball.extras
    if (ball.isLegal) legalBalls += 1
    if (ball.isWicket) wickets += 1

    let batter = batterMap.get(ball.batter)
    if (!batter) {
      batter = { runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false }
      batterMap.set(ball.batter, batter)
    }
    batter.runs += ball.runsOffBat
    if (ball.extraType !== 'wide') batter.balls += 1
    if (ball.runsOffBat === 4) batter.fours += 1
    if (ball.runsOffBat === 6) batter.sixes += 1

    if (ball.isWicket && ball.dismissedPlayer) {
      let dismissed = batterMap.get(ball.dismissedPlayer)
      if (!dismissed) {
        dismissed = { runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false }
        batterMap.set(ball.dismissedPlayer, dismissed)
      }
      dismissed.isOut = true
    }

    let bowler = bowlerMap.get(ball.bowler)
    if (!bowler) {
      bowler = { legalBalls: 0, runsConceded: 0, wickets: 0 }
      bowlerMap.set(ball.bowler, bowler)
    }
    if (ball.isLegal) bowler.legalBalls += 1
    if (ball.extraType !== 'bye' && ball.extraType !== 'leg_bye') {
      bowler.runsConceded += ball.totalRuns
    }
    if (
      ball.isWicket &&
      ball.wicketType &&
      BOWLER_CREDITED_WICKETS.has(ball.wicketType)
    ) {
      bowler.wickets += 1
    }
  }

  const batters: BatterStats[] = Array.from(batterMap.entries()).map(([name, b]) => ({
    name,
    runs: b.runs,
    balls: b.balls,
    fours: b.fours,
    sixes: b.sixes,
    strikeRate: b.balls > 0 ? Number(((b.runs / b.balls) * 100).toFixed(2)) : 0,
    isOut: b.isOut,
  }))

  const bowlers: BowlerStats[] = Array.from(bowlerMap.entries()).map(([name, bw]) => ({
    name,
    legalBalls: bw.legalBalls,
    overs: formatOvers(bw.legalBalls),
    runsConceded: bw.runsConceded,
    wickets: bw.wickets,
    economy: calculateRunRate(bw.runsConceded, bw.legalBalls),
  }))

  const topScorer =
    batters.length > 0
      ? [...batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0]
      : null

  const topBowler =
    bowlers.length > 0
      ? [...bowlers].sort(
          (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded,
        )[0]
      : null

  return {
    totalRuns,
    wickets,
    extras,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calculateRunRate(totalRuns, legalBalls),
    currentOver: Math.floor(legalBalls / 6) + 1,
    ballInCurrentOver: legalBalls % 6,
    batters,
    bowlers,
    topScorer,
    topBowler,
  }
}

export function getBallBadgeLabel(ball: BallEvent): string {
  if (ball.isWicket) return 'W'
  if (ball.extraType === 'wide') return ball.extras > 1 ? `${ball.extras}Wd` : 'Wd'
  if (ball.extraType === 'no_ball') {
    return ball.runsOffBat > 0 ? `${ball.runsOffBat}Nb` : 'Nb'
  }
  if (ball.extraType === 'bye') return `${ball.extras}B`
  if (ball.extraType === 'leg_bye') return `${ball.extras}Lb`
  return String(ball.runsOffBat)
}

export function getBallBadgeTone(ball: BallEvent): string {
  if (ball.isWicket) {
    return 'bg-red-500/20 text-red-300 border-red-500/40 ring-1 ring-red-500/20'
  }
  if (ball.runsOffBat === 6) {
    return 'bg-amber-500/20 text-amber-200 border-amber-400/45 ring-1 ring-amber-400/20'
  }
  if (ball.runsOffBat === 4) {
    return 'bg-sky-500/20 text-sky-200 border-sky-400/45 ring-1 ring-sky-400/20'
  }
  if (ball.extraType) {
    return 'bg-violet-500/15 text-violet-200 border-violet-400/35'
  }
  if (ball.totalRuns === 0) {
    return 'bg-slate-800/80 text-slate-400 border-slate-700'
  }
  return 'bg-emerald-500/15 text-emerald-200 border-emerald-500/30'
}
