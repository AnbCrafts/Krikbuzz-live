import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'
import { WS_URL } from '../lib/config'
import { computeScorecard } from '../lib/cricket'
import { loadMatchCache, saveMatchCache } from '../lib/storage'
import type {
  BallEvent,
  ChatMessage,
  MatchDetail,
  ScorecardSnapshot,
  StreamStatus,
  WsIncomingMessage,
} from '../lib/types'

interface UseMatchStreamOptions {
  matchId: string
  onReplay?: (count: number) => void
  onWicket?: (ball: BallEvent) => void
}

export interface MatchStreamState {
  match: MatchDetail | null
  balls: BallEvent[]
  scorecard: ScorecardSnapshot | null
  chatMessages: ChatMessage[]
  loading: boolean
  error: string | null
  usingOfflineCache: boolean
  cachedAt: string | null
  streamStatus: StreamStatus
  replayedCount: number
  lastEventBall: BallEvent | null
  overCompletedTick: number
  inningsCompletedTick: number
  appendChatMessage: (msg: ChatMessage) => void
  refreshMatch: () => Promise<void>
}

export function useMatchStream({
  matchId,
  onReplay,
  onWicket,
}: UseMatchStreamOptions): MatchStreamState {
  const [match, setMatch] = useState<MatchDetail | null>(null)
  const [balls, setBalls] = useState<BallEvent[]>([])
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [usingOfflineCache, setUsingOfflineCache] = useState(false)
  const [cachedAt, setCachedAt] = useState<string | null>(null)
  const [streamStatus, setStreamStatus] = useState<StreamStatus>('connecting')
  const [replayedCount, setReplayedCount] = useState(0)
  const [lastEventBall, setLastEventBall] = useState<BallEvent | null>(null)
  const [overCompletedTick, setOverCompletedTick] = useState(0)
  const [inningsCompletedTick, setInningsCompletedTick] = useState(0)

  const lastSeqRef = useRef(0)
  const matchRef = useRef<MatchDetail | null>(null)
  const ballsRef = useRef<BallEvent[]>([])
  const onReplayRef = useRef(onReplay)
  const onWicketRef = useRef(onWicket)

  useEffect(() => {
    onReplayRef.current = onReplay
  }, [onReplay])

  useEffect(() => {
    onWicketRef.current = onWicket
  }, [onWicket])

  useEffect(() => {
    matchRef.current = match
  }, [match])

  useEffect(() => {
    ballsRef.current = balls
  }, [balls])

  const appendChatMessage = useCallback((msg: ChatMessage) => {
    setChatMessages((prev) => {
      if (prev.some((existing) => existing.id === msg.id)) return prev
      return [...prev.slice(-99), msg]
    })
  }, [])

  const refreshMatch = useCallback(async () => {
    const detail = await api.getMatch(matchId)
    setMatch(detail)
    matchRef.current = detail
    setError(null)
    setUsingOfflineCache(false)
  }, [matchId])

  useEffect(() => {
    let disposed = false
    let ws: WebSocket | null = null
    let reconnectTimer: number | null = null
    let reconnectAttempts = 0
    let replayBurst = 0
    let replayTimer: number | null = null
    let hasConnectedOnce = false

    const persistCache = (nextMatch: MatchDetail | null, nextBalls: BallEvent[]) => {
      if (!nextMatch) return
      saveMatchCache(matchId, {
        match: nextMatch,
        balls: nextBalls,
        lastSeq: lastSeqRef.current,
        savedAt: new Date().toISOString(),
      })
    }

    const scheduleReplayToast = () => {
      if (replayTimer) window.clearTimeout(replayTimer)
      replayTimer = window.setTimeout(() => {
        if (replayBurst > 0) {
          setReplayedCount(replayBurst)
          onReplayRef.current?.(replayBurst)
          replayBurst = 0
        }
      }, 350)
    }

    const connectWs = () => {
      if (disposed) return

      const since = lastSeqRef.current
      const url = `${WS_URL}?matchId=${encodeURIComponent(matchId)}&since=${since}`
      setStreamStatus(hasConnectedOnce ? 'reconnecting' : 'connecting')

      try {
        ws = new WebSocket(url)
      } catch {
        setStreamStatus('offline')
        scheduleReconnect()
        return
      }

      ws.onopen = () => {
        if (disposed) {
          ws?.close()
          return
        }
        hasConnectedOnce = true
        reconnectAttempts = 0
        setStreamStatus('live')
      }

      ws.onmessage = (event) => {
        if (disposed || typeof event.data !== 'string') return

        let msg: WsIncomingMessage
        try {
          msg = JSON.parse(event.data) as WsIncomingMessage
        } catch {
          return
        }

        if (msg.type === 'ball') {
          // Handle looping demo match resetting back to seq 1.
          if (msg.seq === 1 && lastSeqRef.current > 1) {
            lastSeqRef.current = 1
            ballsRef.current = [msg]
            setBalls([msg])
            setLastEventBall(msg)
            void api
              .getMatch(matchId)
              .then((fresh) => {
                if (!disposed) {
                  setMatch(fresh)
                  persistCache(fresh, [msg])
                }
              })
              .catch(() => {})
            return
          }

          if (msg.seq <= lastSeqRef.current) return

          const wasCatchingUp =
            hasConnectedOnce && lastSeqRef.current > 0 && msg.seq > lastSeqRef.current
          lastSeqRef.current = msg.seq

          setBalls((prev) => {
            if (prev.some((b) => b.seq === msg.seq)) return prev
            const next = [...prev, msg].sort((a, b) => a.seq - b.seq)
            ballsRef.current = next
            persistCache(matchRef.current, next)
            return next
          })

          setLastEventBall(msg)
          if (msg.isWicket) {
            onWicketRef.current?.(msg)
          }

          if (reconnectAttempts > 0 || (wasCatchingUp && msg.seq - since > 0)) {
            if (msg.seq <= since + 100 && hasConnectedOnce && reconnectAttempts > 0) {
              replayBurst += 1
              scheduleReplayToast()
            }
          }
          return
        }

        if (msg.type === 'commentary') {
          setBalls((prev) =>
            prev.map((b) =>
              b.seq === msg.seq ? { ...b, commentary: msg.commentary } : b,
            ),
          )
          return
        }

        if (msg.type === 'chat') {
          appendChatMessage(msg.message)
          return
        }

        if (msg.type === 'over_completed') {
          setOverCompletedTick((n) => n + 1)
          return
        }

        if (msg.type === 'innings_completed') {
          setInningsCompletedTick((n) => n + 1)
          void api
            .getMatch(matchId)
            .then((fresh) => {
              if (!disposed) {
                setMatch(fresh)
                persistCache(fresh, ballsRef.current)
              }
            })
            .catch(() => {})
        }
      }

      ws.onerror = () => {
        ws?.close()
      }

      ws.onclose = () => {
        if (disposed) return
        setStreamStatus(navigator.onLine ? 'reconnecting' : 'offline')
        scheduleReconnect()
      }
    }

    const scheduleReconnect = () => {
      if (disposed) return
      reconnectAttempts += 1
      const delay = Math.min(10_000, 1000 * 2 ** (reconnectAttempts - 1))
      reconnectTimer = window.setTimeout(() => {
        connectWs()
      }, delay)
    }

    const bootstrap = async () => {
      try {
        const [detail, ballsRes, chatRes] = await Promise.all([
          api.getMatch(matchId),
          api.getBalls(matchId, 0),
          api.listChat(matchId).catch(() => ({ messages: [] as ChatMessage[] })),
        ])

        if (disposed) return

        const sortedBalls = [...ballsRes.balls].sort((a, b) => a.seq - b.seq)
        const maxSeq =
          sortedBalls.length > 0
            ? sortedBalls[sortedBalls.length - 1].seq
            : detail.lastSeq

        lastSeqRef.current = maxSeq
        matchRef.current = detail
        ballsRef.current = sortedBalls

        setMatch(detail)
        setBalls(sortedBalls)
        setChatMessages(chatRes.messages)
        setUsingOfflineCache(false)
        setCachedAt(null)
        setError(null)
        setLoading(false)
        persistCache(detail, sortedBalls)
        connectWs()
      } catch (err) {
        if (disposed) return
        const cached = loadMatchCache(matchId)
        if (cached) {
          lastSeqRef.current = cached.lastSeq
          matchRef.current = cached.match
          ballsRef.current = cached.balls
          setMatch(cached.match)
          setBalls(cached.balls)
          setUsingOfflineCache(true)
          setCachedAt(cached.savedAt)
          setError(null)
          setStreamStatus('offline')
        } else {
          setError(
            err instanceof Error ? err.message : 'Unable to load match data',
          )
          setStreamStatus('offline')
        }
        setLoading(false)
        scheduleReconnect()
      }
    }

    void bootstrap()

    return () => {
      disposed = true
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      if (replayTimer) window.clearTimeout(replayTimer)
      ws?.close()
    }
  }, [matchId, appendChatMessage])

  const scorecard = useMemo(() => {
    if (!match) return null
    const currentInningsBalls = balls.filter(
      (b) => b.innings === match.currentInnings,
    )
    if (currentInningsBalls.length === 0 && balls.length === 0) {
      return match.scorecard
    }
    return computeScorecard(currentInningsBalls)
  }, [match, balls])

  return {
    match,
    balls,
    scorecard,
    chatMessages,
    loading,
    error,
    usingOfflineCache,
    cachedAt,
    streamStatus,
    replayedCount,
    lastEventBall,
    overCompletedTick,
    inningsCompletedTick,
    appendChatMessage,
    refreshMatch,
  }
}
