import { CheckCircle2, Clock, Loader2, Lock, Target } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useToast } from '../ui/useToast'
import { useAuth } from '../../context/useAuth'
import { ApiError, api } from '../../lib/api'
import type { Prediction, PredictionBucket } from '../../lib/types'

const BUCKETS: { value: PredictionBucket; label: string; hint: string }[] = [
  { value: '0-5', label: '0–5', hint: 'Tight over' },
  { value: '6-10', label: '6–10', hint: 'Steady pace' },
  { value: '11+', label: '11+', hint: 'Big over' },
]

interface PredictionPanelProps {
  matchId: string
  currentInnings: number
  currentOver: number
  oversPerInnings: number
  overCompletedTick: number
  onPredicted?: () => void
}

export function PredictionPanel({
  matchId,
  currentInnings,
  currentOver,
  oversPerInnings,
  overCompletedTick,
  onPredicted,
}: PredictionPanelProps) {
  const { user } = useAuth()
  const { showToast } = useToast()
  const location = useLocation()

  const nextOpenOver = Math.min(oversPerInnings, currentOver + 1)
  const [selectedOver, setSelectedOver] = useState<number>(nextOpenOver)
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>('6-10')
  const [predictions, setPredictions] = useState<Prediction[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refreshMine = useCallback(async () => {
    if (!user) return
    try {
      const res = await api.getMyPredictions(matchId)
      setPredictions(res.predictions)
    } catch {
      // Non-fatal background refresh.
    }
  }, [matchId, user])

  useEffect(() => {
    if (!user) return
    let active = true
    api
      .getMyPredictions(matchId)
      .then((res) => {
        if (active) setPredictions(res.predictions)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [matchId, user, overCompletedTick])

  const effectiveOver = selectedOver > currentOver ? selectedOver : nextOpenOver
  const allOversStarted = currentOver >= oversPerInnings

  const alreadyPredictedForSelected = predictions.some(
    (p) => p.innings === currentInnings && p.over === effectiveOver,
  )

  const selectableOvers: number[] = []
  for (let o = nextOpenOver; o <= Math.min(oversPerInnings, nextOpenOver + 3); o++) {
    if (o > currentOver) selectableOvers.push(o)
  }

  async function handleSubmit() {
    if (!user || allOversStarted) return
    setError(null)
    setSubmitting(true)
    try {
      await api.createPrediction(matchId, {
        innings: currentInnings,
        over: effectiveOver,
        bucket: selectedBucket,
      })
      showToast(
        `Locked in "${selectedBucket}" for Innings ${currentInnings}, Over ${effectiveOver}!`,
        'success',
      )
      await refreshMine()
      onPredicted?.()
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : 'Could not submit prediction'
      setError(message)
      showToast(message, 'warning')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="rounded-2xl border border-[#24324d] bg-[#111a2e] p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <Target className="h-4.5 w-4.5" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-white">Predict Next Over</h3>
            <p className="text-xs text-slate-400">
              Exact: <strong className="text-emerald-300">10 pts</strong> · Adjacent:{' '}
              <strong className="text-sky-300">3 pts</strong>
            </p>
          </div>
        </div>
        <span className="rounded-full border border-[#24324d] bg-[#0b1120] px-2.5 py-0.5 text-[11px] font-medium text-slate-300 tabular-nums">
          Over {currentOver} live
        </span>
      </div>

      {!user ? (
        <div className="mt-4 rounded-xl border border-[#24324d] bg-[#0b1120]/70 p-4 text-center">
          <p className="text-xs text-slate-300">
            Log in to predict runs in upcoming overs and climb the leaderboard.
          </p>
          <div className="mt-3 flex justify-center gap-2">
            <Link
              to="/login"
              state={{ from: location.pathname }}
              className="inline-flex h-9 items-center rounded-lg bg-emerald-500 px-4 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Log in
            </Link>
            <Link
              to="/signup"
              state={{ from: location.pathname }}
              className="inline-flex h-9 items-center rounded-lg border border-[#24324d] bg-[#111a2e] px-4 text-xs font-semibold text-slate-200 hover:border-slate-500"
            >
              Sign up
            </Link>
          </div>
        </div>
      ) : allOversStarted ? (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-3 text-xs text-amber-200">
          <Lock className="h-4 w-4 shrink-0" />
          All overs in innings {currentInnings} have started. Next predictions open when the next innings begins.
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* Over Selector */}
          <div>
            <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Target Over (Innings {currentInnings})
            </p>
            <div className="flex flex-wrap gap-2">
              {selectableOvers.map((overNum) => {
                const done = predictions.some(
                  (p) => p.innings === currentInnings && p.over === overNum,
                )
                const active = effectiveOver === overNum
                return (
                  <button
                    key={overNum}
                    type="button"
                    onClick={() => {
                      setSelectedOver(overNum)
                      setError(null)
                    }}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold tabular-nums transition ${
                      active
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-[#24324d] bg-[#0b1120] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    Over {overNum}
                    {done ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    ) : null}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Bucket Selector */}
          <div>
            <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Runs in Over {effectiveOver}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {BUCKETS.map((b) => {
                const active = selectedBucket === b.value
                return (
                  <button
                    key={b.value}
                    type="button"
                    onClick={() => setSelectedBucket(b.value)}
                    disabled={alreadyPredictedForSelected}
                    className={`flex min-h-[60px] flex-col items-center justify-center rounded-xl border px-2 py-2 transition disabled:opacity-50 ${
                      active
                        ? 'border-emerald-400 bg-emerald-500/20 text-white shadow-sm shadow-emerald-500/20'
                        : 'border-[#24324d] bg-[#0b1120] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <span className="text-base font-extrabold tabular-nums">
                      {b.label}
                    </span>
                    <span className="text-[10px] text-slate-400">{b.hint}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
            >
              {error}
            </div>
          ) : null}

          <button
            type="button"
            disabled={submitting || alreadyPredictedForSelected}
            onClick={() => void handleSubmit()}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : alreadyPredictedForSelected ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Prediction locked for Over {effectiveOver}
              </>
            ) : (
              <>Lock Prediction ({selectedBucket})</>
            )}
          </button>
        </div>
      )}

      {/* Personal history */}
      {user && predictions.length > 0 ? (
        <div className="mt-5 border-t border-[#24324d] pt-4">
          <p className="mb-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Your Predictions
          </p>
          <div className="space-y-1.5">
            {predictions.slice(0, 6).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-lg border border-[#24324d]/70 bg-[#0b1120]/60 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-200 tabular-nums">
                    Inn {p.innings} · Ov {p.over}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
                    {p.bucket}
                  </span>
                </div>
                {p.points === null ? (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Clock className="h-3 w-3" />
                    Pending
                  </span>
                ) : (
                  <span
                    className={`rounded-full px-2 py-0.5 font-bold tabular-nums ${
                      p.points === 10
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : p.points === 3
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    +{p.points} pts ({p.actualRuns}r)
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
