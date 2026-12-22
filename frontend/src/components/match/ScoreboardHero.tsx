import { Award, MapPin, RotateCw, WifiOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type {
  BallEvent,
  MatchDetail,
  ScorecardSnapshot,
} from '../../lib/types'
import { FlipCard } from '../ui/FlipCard'
import { ThisOverStrip } from './ThisOverStrip'

interface ScoreboardHeroProps {
  match: MatchDetail
  scorecard: ScorecardSnapshot
  balls: BallEvent[]
  lastEventBall: BallEvent | null
  usingOfflineCache: boolean
  cachedAt: string | null
}

export function ScoreboardHero({
  match,
  scorecard,
  balls,
  lastEventBall,
  usingOfflineCache,
  cachedAt,
}: ScoreboardHeroProps) {
  const [flashClass, setFlashClass] = useState('')
  const lastSeqRef = useRef<number | null>(null)

  useEffect(() => {
    if (!lastEventBall || lastEventBall.seq === lastSeqRef.current) return
    lastSeqRef.current = lastEventBall.seq

    const nextClass = lastEventBall.isWicket
      ? 'animate-wicket-flash'
      : lastEventBall.runsOffBat === 4 || lastEventBall.runsOffBat === 6
        ? 'animate-boundary-flash'
        : ''

    if (!nextClass) return

    const start = window.setTimeout(() => setFlashClass(nextClass), 0)
    const clear = window.setTimeout(() => setFlashClass(''), 1200)
    return () => {
      window.clearTimeout(start)
      window.clearTimeout(clear)
    }
  }, [lastEventBall])

  const latestInningsBall = [...balls]
    .reverse()
    .find((b) => b.innings === match.currentInnings)

  const strikerName = latestInningsBall?.batter
  const nonStrikerName = latestInningsBall?.nonStriker
  const currentBowlerName = latestInningsBall?.bowler

  const strikerStats = strikerName
    ? scorecard.batters.find((b) => b.name === strikerName)
    : undefined
  const nonStrikerStats = nonStrikerName
    ? scorecard.batters.find((b) => b.name === nonStrikerName)
    : undefined
  const bowlerStats = currentBowlerName
    ? scorecard.bowlers.find((b) => b.name === currentBowlerName)
    : undefined

  const runsNeeded =
    match.currentInnings === 2 && match.target !== null
      ? Math.max(0, match.target - scorecard.totalRuns)
      : null
  const ballsRemaining = Math.max(
    0,
    match.oversPerInnings * 6 - scorecard.legalBalls,
  )

  const frontFace = (
    <div
      className={`h-full overflow-hidden rounded-[22px] border border-[#24324d] bg-gradient-to-br from-[#13203b] via-[#111a2e] to-[#0e172a] p-4 sm:p-6 ${flashClass}`}
    >
      {usingOfflineCache ? (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>
            Offline mode — showing cached scorecard
            {cachedAt ? ` (saved ${new Date(cachedAt).toLocaleTimeString()})` : ''}
          </span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">
            Innings {match.currentInnings}
          </span>
          <span className="font-medium text-slate-200">{match.title}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-1 sm:inline-flex">
            <MapPin className="h-3.5 w-3.5" />
            {match.venue}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
            <RotateCw className="h-3 w-3" />
            Flip stats
          </span>
        </div>
      </div>

      {/* Main score readout with polite screen-reader updates */}
      <div
        aria-live="polite"
        className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
      >
        <div>
          <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
            {match.battingTeam} vs {match.bowlingTeam}
          </p>
          <div className="mt-1 flex items-baseline gap-3">
            <span className="text-4xl font-extrabold tracking-tight text-white tabular-nums sm:text-5xl">
              {scorecard.totalRuns}/{scorecard.wickets}
            </span>
            <span className="text-lg font-semibold text-slate-300 tabular-nums sm:text-xl">
              ({scorecard.overs} / {match.oversPerInnings} ov)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <div className="rounded-xl border border-[#24324d] bg-[#0b1120]/70 px-3 py-1.5">
            <span className="text-[11px] font-medium text-slate-400 uppercase">
              Run Rate
            </span>
            <p className="text-base font-bold text-emerald-300 tabular-nums">
              {scorecard.runRate.toFixed(2)}
            </p>
          </div>
          <div className="rounded-xl border border-[#24324d] bg-[#0b1120]/70 px-3 py-1.5">
            <span className="text-[11px] font-medium text-slate-400 uppercase">
              Extras
            </span>
            <p className="text-base font-bold text-slate-200 tabular-nums">
              {scorecard.extras}
            </p>
          </div>
          {runsNeeded !== null ? (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5">
              <span className="text-[11px] font-medium text-amber-200/80 uppercase">
                Target {match.target}
              </span>
              <p className="text-base font-bold text-amber-200 tabular-nums">
                Need {runsNeeded} in {ballsRemaining}b
              </p>
            </div>
          ) : null}
        </div>
      </div>

      {/* On-crease batters & current bowler */}
      {latestInningsBall ? (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#24324d]/70 bg-[#0b1120]/55 px-3.5 py-2 text-xs">
            <div>
              <span className="font-semibold text-white">
                {strikerName}
                <span className="ml-1 text-emerald-400">*</span>
              </span>
              <span className="ml-2 text-slate-300 tabular-nums">
                {strikerStats ? `${strikerStats.runs} (${strikerStats.balls})` : '0 (0)'}
              </span>
            </div>
            {nonStrikerName && nonStrikerName !== strikerName ? (
              <div className="text-slate-400">
                <span>{nonStrikerName}</span>
                <span className="ml-1.5 tabular-nums">
                  {nonStrikerStats
                    ? `${nonStrikerStats.runs} (${nonStrikerStats.balls})`
                    : '0 (0)'}
                </span>
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#24324d]/70 bg-[#0b1120]/55 px-3.5 py-2 text-xs">
            <span className="font-medium text-slate-400">
              Bowling:{' '}
              <strong className="text-white">{currentBowlerName}</strong>
            </span>
            <span className="font-semibold text-sky-300 tabular-nums">
              {bowlerStats
                ? `${bowlerStats.wickets}/${bowlerStats.runsConceded} (${bowlerStats.overs})`
                : '0/0 (0.0)'}
            </span>
          </div>
        </div>
      ) : null}

      <div className="mt-4">
        <ThisOverStrip
          balls={balls}
          currentInnings={match.currentInnings}
          currentOver={scorecard.currentOver}
        />
      </div>
    </div>
  )

  const backFace = (
    <div className="flex h-full flex-col justify-between rounded-[22px] border border-emerald-500/35 bg-gradient-to-br from-[#0e2030] via-[#111a2e] to-[#0b1120] p-4 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Award className="h-4.5 w-4.5 text-emerald-400" />
          <h2 className="text-sm font-bold text-white sm:text-base">
            Quick Match Snapshot · {match.battingTeam}{' '}
            <span className="tabular-nums text-emerald-300">
              {scorecard.totalRuns}/{scorecard.wickets}
            </span>
          </h2>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
          <RotateCw className="h-3 w-3" />
          Tap to flip
        </span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-[#24324d] bg-[#0b1120]/70 p-3.5">
          <p className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Top Scorer
          </p>
          {scorecard.topScorer ? (
            <>
              <p className="mt-1 text-base font-bold text-white">
                {scorecard.topScorer.name}
              </p>
              <p className="mt-0.5 text-xs text-emerald-300 tabular-nums">
                {scorecard.topScorer.runs} ({scorecard.topScorer.balls}b) ·{' '}
                {scorecard.topScorer.fours}×4 · {scorecard.topScorer.sixes}×6 · SR{' '}
                {scorecard.topScorer.strikeRate.toFixed(1)}
              </p>
            </>
          ) : (
            <p className="mt-1 text-xs text-slate-500">No runs yet</p>
          )}
        </div>

        <div className="rounded-xl border border-[#24324d] bg-[#0b1120]/70 p-3.5">
          <p className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Top Bowler
          </p>
          {scorecard.topBowler ? (
            <>
              <p className="mt-1 text-base font-bold text-white">
                {scorecard.topBowler.name}
              </p>
              <p className="mt-0.5 text-xs text-sky-300 tabular-nums">
                {scorecard.topBowler.wickets}/{scorecard.topBowler.runsConceded} in{' '}
                {scorecard.topBowler.overs} ov · Econ{' '}
                {scorecard.topBowler.economy.toFixed(2)}
              </p>
            </>
          ) : (
            <p className="mt-1 text-xs text-slate-500">No wickets yet</p>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5" />
          {match.venue}
        </span>
        <span className="tabular-nums">
          Legal balls: <strong className="text-slate-200">{scorecard.legalBalls}</strong> ·
          Extras: <strong className="text-slate-200">{scorecard.extras}</strong>
        </span>
      </div>
    </div>
  )

  return (
    <section aria-label="Live scoreboard">
      <FlipCard
        front={frontFace}
        back={backFace}
        axis="y"
        flipOnClick
        draggable
        dragDistance={40}
        tilt
        tiltMax={4}
        glare
        glareOpacity={0.1}
        hoverScale={1.008}
        perspective={1400}
        stiffness={180}
        damping={22}
        width="100%"
        radius={22}
        background="#111a2e"
        shadow
        shadowOpacity={0.4}
      />
    </section>
  )
}
