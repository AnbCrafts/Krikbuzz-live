import {
  Activity,
  Award,
  BarChart3,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Target,
} from 'lucide-react'
import { useCallback, useState } from 'react'
import { useParams } from 'react-router'
import { AdminSimulateBar } from '../components/admin/AdminSimulateBar'
import { AskMatchPanel } from '../components/ai/AskMatchPanel'
import { FanChatPanel } from '../components/chat/FanChatPanel'
import { AppHeader } from '../components/layout/AppHeader'
import { BottomNav, type MobileTab } from '../components/layout/BottomNav'
import { BallFeed } from '../components/match/BallFeed'
import { InningsSummaryCard } from '../components/match/InningsSummaryCard'
import { ScoreboardHero } from '../components/match/ScoreboardHero'
import { ScorecardPanel } from '../components/match/ScorecardPanel'
import { LeaderboardPanel } from '../components/predictions/LeaderboardPanel'
import { PredictionPanel } from '../components/predictions/PredictionPanel'
import { PeekRating } from '../components/ui/PeekRating'
import { useToast } from '../components/ui/useToast'
import { useMatchStream } from '../hooks/useMatchStream'
import { DEMO_MATCH_ID } from '../lib/config'

type DesktopMainTab = 'feed' | 'scorecard' | 'predictions' | 'summary'
type DesktopSideTab = 'chat' | 'ask'

export function MatchCentrePage({ matchIdOverride }: { matchIdOverride?: string }) {
  const params = useParams<{ id: string }>()
  const matchId = matchIdOverride || params.id || DEMO_MATCH_ID
  const { showToast } = useToast()

  const [desktopMainTab, setDesktopMainTab] = useState<DesktopMainTab>('feed')
  const [desktopSideTab, setDesktopSideTab] = useState<DesktopSideTab>('chat')
  const [mobileTab, setMobileTab] = useState<MobileTab>('feed')
  const [leaderboardTick, setLeaderboardTick] = useState(0)
  const [alertsEnabled, setAlertsEnabled] = useState(false)
  const [unreadWickets, setUnreadWickets] = useState(0)

  const handleToggleAlerts = useCallback(
    (pressed: boolean) => {
      setAlertsEnabled(pressed)
      if (pressed) {
        setUnreadWickets(0)
        if (
          typeof Notification !== 'undefined' &&
          Notification.permission === 'default'
        ) {
          void Notification.requestPermission()
        }
        showToast('Wicket alerts enabled!', 'success')
      } else {
        showToast('Wicket alerts muted', 'info')
      }
    },
    [showToast],
  )

  const handleReplay = useCallback(
    (count: number) => {
      showToast(`Reconnected — synced ${count} missed ball${count === 1 ? '' : 's'}!`, 'info')
    },
    [showToast],
  )

  const handleWicket = useCallback(
    (ball: { bowler: string; dismissedPlayer: string | null; batter: string }) => {
      const msg = `WICKET! ${ball.dismissedPlayer ?? ball.batter} out off ${ball.bowler}!`
      if (alertsEnabled) {
        showToast(msg, 'error')
        if (
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted' &&
          document.hidden
        ) {
          new Notification('Krikbuzz Live — Wicket!', { body: msg })
        }
      } else {
        setUnreadWickets((n) => n + 1)
      }
    },
    [alertsEnabled, showToast],
  )

  const stream = useMatchStream({
    matchId,
    onReplay: handleReplay,
    onWicket: handleWicket,
  })

  const refreshLeaderboard = useCallback(() => {
    setLeaderboardTick((n) => n + 1)
  }, [])

  const desktopTabs: { id: DesktopMainTab; label: string; icon: typeof Activity }[] = [
    { id: 'feed', label: 'Ball-by-Ball', icon: Activity },
    { id: 'scorecard', label: 'Scorecard', icon: BarChart3 },
    { id: 'predictions', label: 'Predict & Board', icon: Target },
    { id: 'summary', label: 'Summary', icon: Award },
  ]

  return (
    <div className="min-h-dvh pb-20 lg:pb-8">
      <AppHeader
        streamStatus={stream.streamStatus}
        replayedCount={stream.replayedCount}
        alertsEnabled={alertsEnabled}
        unreadAlerts={unreadWickets}
        onToggleAlerts={handleToggleAlerts}
      />

      <main className="mx-auto max-w-7xl px-4 pt-4">
        {stream.loading ? (
          <div className="space-y-4">
            <div className="h-52 animate-pulse rounded-2xl border border-[#24324d] bg-[#111a2e]/70" />
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="h-96 animate-pulse rounded-2xl border border-[#24324d] bg-[#111a2e]/70 lg:col-span-8" />
              <div className="h-96 animate-pulse rounded-2xl border border-[#24324d] bg-[#111a2e]/70 lg:col-span-4" />
            </div>
          </div>
        ) : stream.error || !stream.match || !stream.scorecard ? (
          <div className="mx-auto mt-12 max-w-md rounded-2xl border border-red-500/35 bg-red-500/10 p-6 text-center">
            <h1 className="text-base font-bold text-white">
              Could not load match
            </h1>
            <p className="mt-1.5 text-sm text-red-200">
              {stream.error ?? 'Match not found.'}
            </p>
            <button
              type="button"
              onClick={() => void stream.refreshMatch()}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <RefreshCw className="h-4 w-4" />
              Retry
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <ScoreboardHero
              match={stream.match}
              scorecard={stream.scorecard}
              balls={stream.balls}
              lastEventBall={stream.lastEventBall}
              usingOfflineCache={stream.usingOfflineCache}
              cachedAt={stream.cachedAt}
            />

            <AdminSimulateBar matchId={matchId} />

            {/* Desktop 2-column layout */}
            <div className="hidden gap-4 lg:grid lg:grid-cols-12 lg:items-start">
              <div className="space-y-4 lg:col-span-8">
                <div
                  role="tablist"
                  aria-label="Match details tabs"
                  className="flex gap-1 rounded-xl border border-[#24324d] bg-[#111a2e] p-1"
                >
                  {desktopTabs.map((tab) => {
                    const Icon = tab.icon
                    const active = desktopMainTab === tab.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setDesktopMainTab(tab.id)}
                        className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                          active
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        {tab.label}
                      </button>
                    )
                  })}
                </div>

                {desktopMainTab === 'feed' ? (
                  <BallFeed balls={stream.balls} />
                ) : desktopMainTab === 'scorecard' ? (
                  <ScorecardPanel
                    scorecard={stream.scorecard}
                    battingTeam={stream.match.battingTeam}
                    bowlingTeam={stream.match.bowlingTeam}
                  />
                ) : desktopMainTab === 'predictions' ? (
                  <div className="grid gap-4 xl:grid-cols-2">
                    <PredictionPanel
                      matchId={matchId}
                      currentInnings={stream.match.currentInnings}
                      currentOver={stream.scorecard.currentOver}
                      oversPerInnings={stream.match.oversPerInnings}
                      overCompletedTick={stream.overCompletedTick}
                      onPredicted={refreshLeaderboard}
                    />
                    <LeaderboardPanel
                      matchId={matchId}
                      refreshTick={stream.overCompletedTick + leaderboardTick}
                    />
                  </div>
                ) : (
                  <div className="space-y-4">
                    <InningsSummaryCard
                      matchId={matchId}
                      refreshTick={stream.inningsCompletedTick}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#24324d] bg-[#111a2e] px-5 py-4">
                      <div>
                        <h3 className="text-sm font-bold text-white">
                          Rate this match
                        </h3>
                        <p className="text-xs text-slate-400">
                          How exciting is the live action?
                        </p>
                      </div>
                      <PeekRating
                        defaultValue={4}
                        count={5}
                        labels={['Quiet', 'Fair', 'Good', 'Great', 'Thriller!']}
                        size={28}
                        lift={6}
                        showTip
                        showLabels
                        onChange={(value) => {
                          if (value > 0) {
                            showToast(`Thanks for rating ${value}/5!`, 'success')
                          }
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Sticky Right Sidebar: Chat & Ask AI */}
              <aside className="sticky top-[4.5rem] space-y-3 lg:col-span-4">
                <div
                  role="tablist"
                  aria-label="Live interaction"
                  className="grid grid-cols-2 gap-1 rounded-xl border border-[#24324d] bg-[#111a2e] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={desktopSideTab === 'chat'}
                    onClick={() => setDesktopSideTab('chat')}
                    className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
                      desktopSideTab === 'chat'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Fan Chat
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={desktopSideTab === 'ask'}
                    onClick={() => setDesktopSideTab('ask')}
                    className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
                      desktopSideTab === 'ask'
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Ask AI
                  </button>
                </div>

                {desktopSideTab === 'chat' ? (
                  <FanChatPanel
                    matchId={matchId}
                    messages={stream.chatMessages}
                    onMessageSent={stream.appendChatMessage}
                  />
                ) : (
                  <AskMatchPanel matchId={matchId} />
                )}
              </aside>
            </div>

            {/* Mobile single-column layout */}
            <div className="space-y-4 lg:hidden">
              {mobileTab === 'feed' ? (
                <>
                  <BallFeed balls={stream.balls} />
                  <InningsSummaryCard
                    matchId={matchId}
                    refreshTick={stream.inningsCompletedTick}
                  />
                </>
              ) : mobileTab === 'predict' ? (
                <div className="space-y-4">
                  <PredictionPanel
                    matchId={matchId}
                    currentInnings={stream.match.currentInnings}
                    currentOver={stream.scorecard.currentOver}
                    oversPerInnings={stream.match.oversPerInnings}
                    overCompletedTick={stream.overCompletedTick}
                    onPredicted={refreshLeaderboard}
                  />
                  <LeaderboardPanel
                    matchId={matchId}
                    refreshTick={stream.overCompletedTick + leaderboardTick}
                  />
                </div>
              ) : mobileTab === 'scorecard' ? (
                <div className="space-y-4">
                  <ScorecardPanel
                    scorecard={stream.scorecard}
                    battingTeam={stream.match.battingTeam}
                    bowlingTeam={stream.match.bowlingTeam}
                  />
                  <InningsSummaryCard
                    matchId={matchId}
                    refreshTick={stream.inningsCompletedTick}
                  />
                </div>
              ) : mobileTab === 'chat' ? (
                <FanChatPanel
                  matchId={matchId}
                  messages={stream.chatMessages}
                  onMessageSent={stream.appendChatMessage}
                />
              ) : (
                <AskMatchPanel matchId={matchId} />
              )}
            </div>
          </div>
        )}
      </main>

      <BottomNav activeTab={mobileTab} onSelect={setMobileTab} />
    </div>
  )
}
