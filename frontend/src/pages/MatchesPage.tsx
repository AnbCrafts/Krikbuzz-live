import { ArrowRight, MapPin, Radio, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { AppHeader } from '../components/layout/AppHeader'
import { api } from '../lib/api'
import type { MatchSummary } from '../lib/types'

export function MatchesPage() {
  const [matches, setMatches] = useState<MatchSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadMatches = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.listMatches()
      setMatches(res.matches)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load matches')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    api
      .listMatches()
      .then((res) => {
        if (active) {
          setMatches(res.matches)
          setError(null)
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load matches')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="min-h-dvh">
      <AppHeader />

      <main className="mx-auto max-w-5xl px-4 py-8">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-emerald-400 uppercase">
              Match Centre
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Live &amp; Recent Matches
            </h1>
          </div>
          <button
            type="button"
            onClick={() => void loadMatches()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#24324d] bg-[#111a2e] px-3 text-xs font-medium text-slate-200 transition hover:border-slate-500"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[1, 2].map((key) => (
              <div
                key={key}
                className="h-48 animate-pulse rounded-2xl border border-[#24324d] bg-[#111a2e]/70"
              />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-500/35 bg-red-500/10 p-6 text-center">
            <p className="text-sm text-red-200">{error}</p>
            <button
              type="button"
              onClick={() => void loadMatches()}
              className="mt-4 inline-flex items-center rounded-lg bg-red-500/20 px-4 py-2 text-sm font-medium text-red-100 hover:bg-red-500/30"
            >
              Try again
            </button>
          </div>
        ) : matches.length === 0 ? (
          <div className="rounded-2xl border border-[#24324d] bg-[#111a2e] p-10 text-center">
            <p className="text-slate-300">No matches available right now.</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {matches.map((match) => (
              <Link
                key={match.id}
                to={`/matches/${match.id}`}
                className="group relative flex flex-col justify-between rounded-2xl border border-[#24324d] bg-[#111a2e] p-5 transition hover:border-emerald-500/50 hover:bg-[#142038] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 uppercase">
                      <Radio className="h-3 w-3 animate-pulse" />
                      {match.status}
                    </span>
                    <span className="text-xs font-medium text-slate-400">
                      T20 · Innings {match.currentInnings}
                    </span>
                  </div>

                  <h2 className="mt-3 text-lg font-bold text-white group-hover:text-emerald-300 transition">
                    {match.title}
                  </h2>

                  <div className="mt-4 flex items-baseline justify-between rounded-xl border border-[#24324d]/70 bg-[#0b1120]/70 px-4 py-3">
                    <div>
                      <p className="text-xs font-medium text-slate-400">
                        {match.battingTeam}
                      </p>
                      <p className="mt-0.5 text-2xl font-bold text-white tabular-nums">
                        {match.scorecard.totalRuns}/{match.scorecard.wickets}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-400 tabular-nums">
                        {match.scorecard.overs} / {match.oversPerInnings} ov
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-emerald-300 tabular-nums">
                        RR {match.scorecard.runRate.toFixed(2)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    {match.venue}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-400">
                    Open Centre
                    <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
