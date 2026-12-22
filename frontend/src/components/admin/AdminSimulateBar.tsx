import { Loader2, Shield, Zap } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../../context/useAuth'
import { ApiError, api } from '../../lib/api'
import { useToast } from '../ui/useToast'

interface AdminSimulateBarProps {
  matchId: string
}

export function AdminSimulateBar({ matchId }: AdminSimulateBarProps) {
  const { isAdmin } = useAuth()
  const { showToast } = useToast()
  const [busy, setBusy] = useState(false)

  if (!isAdmin) return null

  async function trigger(
    label: string,
    payload: Parameters<typeof api.simulate>[1],
  ) {
    setBusy(true)
    try {
      await api.simulate(matchId, payload)
      showToast(`Simulated: ${label}`, 'success')
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Simulation failed',
        'error',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5">
      <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
        <Shield className="h-4 w-4 text-amber-400" />
        <span>Admin Simulator</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => void trigger('Random ball', { count: 1 })}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-400/30 bg-[#0b1120] px-2.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/20 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Zap className="h-3 w-3" />}
          +1 Ball
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void trigger('FOUR', { count: 1, runsOffBat: 4 })}
          className="h-8 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
        >
          4
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void trigger('SIX', { count: 1, runsOffBat: 6 })}
          className="h-8 rounded-lg border border-amber-400/45 bg-amber-500/20 px-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/30 disabled:opacity-50"
        >
          6
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void trigger('WIDE', { count: 1, extraType: 'wide', extras: 1 })
          }
          className="h-8 rounded-lg border border-violet-400/40 bg-violet-500/15 px-2.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
        >
          WD
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void trigger('WICKET', {
              count: 1,
              isWicket: true,
              wicketType: 'bowled',
            })
          }
          className="h-8 rounded-lg border border-red-400/45 bg-red-500/20 px-2.5 text-xs font-bold text-red-200 hover:bg-red-500/30 disabled:opacity-50"
        >
          W
        </button>
      </div>
    </div>
  )
}
