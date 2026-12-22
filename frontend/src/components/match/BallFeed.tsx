import { Sparkles } from 'lucide-react'
import { getBallBadgeLabel, getBallBadgeTone } from '../../lib/cricket'
import type { BallEvent } from '../../lib/types'

interface BallFeedProps {
  balls: BallEvent[]
}

export function BallFeed({ balls }: BallFeedProps) {
  const ordered = [...balls].reverse().slice(0, 60)

  if (ordered.length === 0) {
    return (
      <div className="rounded-2xl border border-[#24324d] bg-[#111a2e] p-8 text-center">
        <p className="text-sm font-medium text-slate-300">
          Waiting for the first delivery…
        </p>
        <p className="mt-1 text-xs text-slate-500">
          The live simulator bowls a ball every 3 seconds.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-2.5" aria-label="Ball-by-ball commentary">
      {ordered.map((ball, idx) => (
        <article
          key={`${ball.matchId}-${ball.seq}`}
          className={`rounded-xl border px-3.5 py-3 transition ${
            ball.isWicket
              ? 'border-red-500/40 bg-red-500/[0.06]'
              : ball.runsOffBat === 6
                ? 'border-amber-500/35 bg-amber-500/[0.05]'
                : ball.runsOffBat === 4
                  ? 'border-sky-500/30 bg-sky-500/[0.04]'
                  : 'border-[#24324d] bg-[#111a2e]'
          } ${idx === 0 ? 'animate-ball-pop' : ''}`}
        >
          <div className="flex items-start gap-3">
            <div className="flex flex-col items-center gap-1 pt-0.5">
              <span
                className={`inline-flex h-8 min-w-[34px] items-center justify-center rounded-full border px-2 text-xs font-bold tabular-nums ${getBallBadgeTone(ball)}`}
              >
                {getBallBadgeLabel(ball)}
              </span>
              <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                {ball.over - 1}.{ball.ballInOver}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-200">
                  {ball.bowler}{' '}
                  <span className="font-normal text-slate-400">to</span>{' '}
                  {ball.batter}
                  {ball.isWicket ? (
                    <span className="ml-2 rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-bold text-red-300 uppercase">
                      OUT · {ball.wicketType?.replace('_', ' ') ?? 'wicket'}
                    </span>
                  ) : null}
                  {ball.extraType ? (
                    <span className="ml-2 rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-violet-200 uppercase">
                      {ball.extraType.replace('_', ' ')}
                    </span>
                  ) : null}
                </p>
                <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                  #{ball.seq}
                </span>
              </div>

              {ball.commentary ? (
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                  {ball.commentary}
                </p>
              ) : (
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <Sparkles className="h-3 w-3 animate-pulse text-emerald-400/70" />
                  Generating AI commentary…
                </p>
              )}
            </div>
          </div>
        </article>
      ))}
    </div>
  )
}
