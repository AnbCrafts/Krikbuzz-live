import { RefreshCw, Trophy } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../context/useAuth'
import { api } from '../../lib/api'
import type { LeaderboardEntry } from '../../lib/types'

interface LeaderboardPanelProps {
  matchId: string
  refreshTick: number
}

export function LeaderboardPanel({
  matchId,
  refreshTick,
}: LeaderboardPanelProps) {
  const { user } = useAuth()
  const [entries, setEntries] = useState<LeaderboardEntry[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.getLeaderboard(matchId)
      setEntries(res.leaderboard)
    } finally {
      setLoading(false)
    }
  }, [matchId])

  useEffect(() => {
    let active = true
    api
      .getLeaderboard(matchId)
      .then((res) => {
        if (active) setEntries(res.leaderboard)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [matchId, refreshTick])

  return (
    <div className="rounded-2xl border border-[#24324d] bg-[#111a2e] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
            <Trophy className="h-4.5 w-4.5" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-white">Live Leaderboard</h3>
            <p className="text-xs text-slate-400">Updates automatically after each over</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          aria-label="Refresh leaderboard"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#24324d] bg-[#0b1120] text-slate-300 hover:border-slate-500 hover:text-white"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loading && entries.length === 0 ? (
        <div className="mt-4 space-y-2">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-10 animate-pulse rounded-lg bg-[#0b1120]" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="mt-4 rounded-xl border border-[#24324d]/70 bg-[#0b1120]/60 p-6 text-center text-xs text-slate-400">
          No predictions yet. Be the first fan on the board!
        </div>
      ) : (
        <div className="mt-4 space-y-1.5">
          {entries.map((entry) => {
            const isMe = user?.id === entry.userId
            return (
              <div
                key={entry.userId}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                  isMe
                    ? 'border-emerald-500/45 bg-emerald-500/10'
                    : 'border-[#24324d]/70 bg-[#0b1120]/60'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                      entry.rank === 1
                        ? 'bg-amber-400 text-slate-950'
                        : entry.rank === 2
                          ? 'bg-slate-300 text-slate-950'
                          : entry.rank === 3
                            ? 'bg-amber-700 text-amber-100'
                            : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {entry.rank}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">
                      {entry.name}
                      {isMe ? (
                        <span className="ml-1.5 text-[10px] text-emerald-400">
                          (you)
                        </span>
                      ) : null}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      {entry.exactHits} exact · {entry.adjacentHits} close ·{' '}
                      {entry.scoredPredictions}/{entry.totalPredictions} scored
                    </p>
                  </div>
                </div>

                <span className="ml-2 shrink-0 text-sm font-extrabold text-emerald-300 tabular-nums">
                  {entry.points} <span className="text-[10px] font-medium text-slate-400">pts</span>
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
