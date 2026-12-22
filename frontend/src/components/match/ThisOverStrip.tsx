import { getBallBadgeLabel, getBallBadgeTone } from '../../lib/cricket'
import type { BallEvent } from '../../lib/types'

interface ThisOverStripProps {
  balls: BallEvent[]
  currentInnings: number
  currentOver: number
}

export function ThisOverStrip({
  balls,
  currentInnings,
  currentOver,
}: ThisOverStripProps) {
  const overBalls = balls.filter(
    (b) => b.innings === currentInnings && b.over === currentOver,
  )

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#24324d]/80 bg-[#0b1120]/70 px-3.5 py-2.5">
      <span className="mr-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase tabular-nums">
        Over {currentOver}
      </span>
      {overBalls.length === 0 ? (
        <span className="text-xs text-slate-500">New over starting…</span>
      ) : (
        overBalls.map((ball, idx) => (
          <span
            key={ball.seq}
            title={`${ball.over - 1}.${ball.ballInOver} ${ball.bowler} to ${ball.batter}: ${ball.totalRuns} run(s)${ball.isWicket ? ' WICKET' : ''}`}
            className={`inline-flex h-8 min-w-[32px] items-center justify-center rounded-full border px-2 text-xs font-bold tabular-nums ${getBallBadgeTone(ball)} ${
              idx === overBalls.length - 1 ? 'animate-ball-pop scale-105' : ''
            }`}
          >
            {getBallBadgeLabel(ball)}
          </span>
        ))
      )}
    </div>
  )
}
