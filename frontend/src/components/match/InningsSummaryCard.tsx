import { Award, CheckCircle2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import type { InningsSummary } from '../../lib/types'

interface InningsSummaryCardProps {
  matchId: string
  refreshTick: number
}

export function InningsSummaryCard({
  matchId,
  refreshTick,
}: InningsSummaryCardProps) {
  const [summaries, setSummaries] = useState<InningsSummary[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    api
      .getSummaries(matchId)
      .then((res) => {
        if (active) setSummaries(res.summaries)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [matchId, refreshTick])

  if (loading && summaries.length === 0) {
    return (
      <div className="h-28 animate-pulse rounded-2xl border border-[#24324d] bg-[#111a2e]/70" />
    )
  }

  if (summaries.length === 0) {
    return (
      <div className="rounded-2xl border border-[#24324d] bg-[#111a2e] p-6 text-center">
        <Award className="mx-auto mb-2 h-6 w-6 text-slate-500" />
        <p className="text-sm font-medium text-slate-300">
          No innings summary yet
        </p>
        <p className="mt-1 text-xs text-slate-500">
          AI generates 3 highlights automatically when an innings concludes.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {summaries.map((item) => (
        <div
          key={item.innings}
          className="rounded-2xl border border-amber-500/35 bg-gradient-to-br from-amber-500/10 via-[#111a2e] to-[#111a2e] p-5"
        >
          <div className="flex items-center gap-2">
            <Award className="h-4.5 w-4.5 text-amber-300" />
            <h3 className="text-sm font-bold text-white">
              Innings {item.innings} AI Highlights
            </h3>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-slate-200">
            {item.summary}
          </p>
          <ul className="mt-3 space-y-1.5">
            {item.highlights.map((h, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-xs text-slate-300"
              >
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>{h}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
