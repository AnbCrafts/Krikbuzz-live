import { Radio, RefreshCw, WifiOff } from 'lucide-react'
import type { StreamStatus } from '../../lib/types'

interface ConnectionBadgeProps {
  status: StreamStatus
  replayedCount?: number
}

export function ConnectionBadge({ status, replayedCount }: ConnectionBadgeProps) {
  if (status === 'live') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold tracking-wide text-emerald-300"
        title="Connected to live ball stream"
      >
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
        </span>
        LIVE
        {replayedCount && replayedCount > 0 ? (
          <span className="text-[11px] font-medium text-emerald-200/80">
            +{replayedCount} synced
          </span>
        ) : null}
      </span>
    )
  }

  if (status === 'connecting' || status === 'reconnecting') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-200">
        <RefreshCw className="h-3 w-3 animate-spin" />
        {status === 'connecting' ? 'Connecting' : 'Reconnecting'}
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-600 bg-slate-800/90 px-2.5 py-1 text-xs font-semibold text-slate-300">
      {navigator.onLine ? (
        <Radio className="h-3 w-3 text-slate-400" />
      ) : (
        <WifiOff className="h-3 w-3 text-amber-300" />
      )}
      {navigator.onLine ? 'Standby' : 'Offline'}
    </span>
  )
}
