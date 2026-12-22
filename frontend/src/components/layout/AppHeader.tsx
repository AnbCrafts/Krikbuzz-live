import { LogOut, Shield, Trophy, User, Zap } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../../context/useAuth'
import { DEMO_MATCH_ID } from '../../lib/config'
import type { StreamStatus } from '../../lib/types'
import { BellToggle } from '../ui/BellToggle'
import { ConnectionBadge } from './ConnectionBadge'

interface AppHeaderProps {
  streamStatus?: StreamStatus
  replayedCount?: number
  alertsEnabled?: boolean
  unreadAlerts?: number
  onToggleAlerts?: (pressed: boolean) => void
}

export function AppHeader({
  streamStatus,
  replayedCount,
  alertsEnabled,
  unreadAlerts = 0,
  onToggleAlerts,
}: AppHeaderProps) {
  const { user, isAdmin, logout } = useAuth()
  const location = useLocation()

  const isMatchesActive = location.pathname === '/matches'
  const isLiveActive =
    location.pathname === '/' || location.pathname.startsWith('/matches/')

  return (
    <header className="sticky top-0 z-40 border-b border-[#24324d]/80 bg-[#0b1120]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4">
        <div className="flex items-center gap-5">
          <Link
            to="/"
            className="flex items-center gap-2 text-base font-bold tracking-tight text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-lg"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-teal-600 text-slate-950 shadow-lg shadow-emerald-500/20">
              <Zap className="h-4.5 w-4.5 fill-current" />
            </span>
            <span>
              Krikbuzz <span className="text-emerald-400">Live</span>
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 sm:flex">
            <Link
              to={`/matches/${DEMO_MATCH_ID}`}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                isLiveActive && !isMatchesActive
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              Live Match
            </Link>
            <Link
              to="/matches"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                isMatchesActive
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              Matches
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {onToggleAlerts ? (
            <div className="hidden sm:block">
              <BellToggle
                offLabel="Wicket alerts"
                onLabel="Alerts on"
                size="sm"
                radius={999}
                background="#111a2e"
                color="#e2e8f0"
                onBackground="#10b981"
                onColor="#052e16"
                count={unreadAlerts}
                badge
                badgeColor="#ef4444"
                pressed={alertsEnabled}
                onChange={onToggleAlerts}
              />
            </div>
          ) : null}

          {streamStatus ? (
            <ConnectionBadge
              status={streamStatus}
              replayedCount={replayedCount}
            />
          ) : null}

          {user ? (
            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-1.5 rounded-full border border-[#24324d] bg-[#111a2e] px-2.5 py-1 text-xs font-medium text-slate-200 md:inline-flex">
                {isAdmin ? (
                  <Shield className="h-3.5 w-3.5 text-amber-400" />
                ) : (
                  <User className="h-3.5 w-3.5 text-emerald-400" />
                )}
                <span className="max-w-[120px] truncate">{user.name}</span>
                {isAdmin ? (
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                    Admin
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={logout}
                aria-label="Log out"
                title="Log out"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#24324d] bg-[#111a2e] px-2.5 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <Link
                to="/login"
                state={{ from: location.pathname }}
                className="inline-flex h-9 items-center rounded-lg px-3 text-xs font-semibold text-slate-200 transition hover:bg-slate-800/80 hover:text-white sm:text-sm"
              >
                Log in
              </Link>
              <Link
                to="/signup"
                state={{ from: location.pathname }}
                className="inline-flex h-9 items-center rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-slate-950 shadow-sm shadow-emerald-500/25 transition hover:bg-emerald-400 sm:text-sm"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
