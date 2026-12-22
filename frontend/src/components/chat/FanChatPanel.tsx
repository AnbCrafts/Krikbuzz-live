import { AlertTriangle, MessageSquare, ShieldAlert } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../../context/useAuth'
import { ApiError, api } from '../../lib/api'
import type { ChatMessage } from '../../lib/types'
import { SlingButton } from '../ui/SlingButton'

interface FanChatPanelProps {
  matchId: string
  messages: ChatMessage[]
  onMessageSent: (msg: ChatMessage) => void
}

export function FanChatPanel({
  matchId,
  messages,
  onMessageSent,
}: FanChatPanelProps) {
  const { user } = useAuth()
  const location = useLocation()

  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [feedback, setFeedback] = useState<{
    tone: 'moderation' | 'ratelimit' | 'error'
    message: string
  } | null>(null)
  const [cooldownSec, setCooldownSec] = useState(0)

  const bottomRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length])

  useEffect(() => {
    if (cooldownSec <= 0) return
    const timer = window.setTimeout(() => setCooldownSec((s) => s - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldownSec])

  const sendCurrentMessage = async () => {
    const trimmed = text.trim()
    if (!trimmed || !user || sending || cooldownSec > 0) return

    setFeedback(null)
    setSending(true)
    try {
      const created = await api.postChat(matchId, trimmed)
      onMessageSent(created)
      setText('')
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 422) {
          setFeedback({
            tone: 'moderation',
            message: err.message || 'Blocked by AI moderation.',
          })
        } else if (err.status === 429) {
          setCooldownSec(10)
          setFeedback({
            tone: 'ratelimit',
            message: 'Slow down! Limit is 5 messages per 10 seconds.',
          })
        } else {
          setFeedback({ tone: 'error', message: err.message })
        }
      } else {
        setFeedback({ tone: 'error', message: 'Could not send message.' })
      }
    } finally {
      setSending(false)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    await sendCurrentMessage()
  }

  return (
    <div className="flex h-[520px] flex-col rounded-2xl border border-[#24324d] bg-[#111a2e] lg:h-[calc(100dvh-14.5rem)] lg:min-h-[460px]">
      <div className="flex items-center justify-between border-b border-[#24324d] px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-emerald-400" />
          <h3 className="text-sm font-bold text-white">Fan Chat</h3>
        </div>
        <span className="text-[11px] text-slate-400">
          AI moderated · 5 / 10s
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-2.5 overflow-y-auto px-3.5 py-3">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-400">
            <MessageSquare className="mb-2 h-6 w-6 text-slate-600" />
            <p>No chat messages yet.</p>
            <p className="mt-0.5 text-slate-500">Cheer your team below!</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = user?.id === msg.userId
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                <div className="mb-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                  <span className="font-semibold text-slate-300">
                    {isMe ? 'You' : msg.userName}
                  </span>
                  <span className="tabular-nums">
                    {new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed sm:text-[13px] ${
                    isMe
                      ? 'rounded-tr-sm bg-emerald-500/20 text-emerald-50 border border-emerald-500/30'
                      : 'rounded-tl-sm bg-[#0b1120] text-slate-200 border border-[#24324d]'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            )
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Feedback Banner */}
      {feedback ? (
        <div
          role="alert"
          className={`mx-3 mb-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
            feedback.tone === 'moderation'
              ? 'border-red-500/45 bg-red-500/10 text-red-200'
              : feedback.tone === 'ratelimit'
                ? 'border-amber-500/45 bg-amber-500/10 text-amber-200'
                : 'border-slate-600 bg-slate-800 text-slate-200'
          }`}
        >
          {feedback.tone === 'moderation' ? (
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          )}
          <span className="flex-1">
            {feedback.message}
            {feedback.tone === 'ratelimit' && cooldownSec > 0
              ? ` (${cooldownSec}s)`
              : ''}
          </span>
        </div>
      ) : null}

      {/* Composer */}
      <div className="border-t border-[#24324d] p-3">
        {!user ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#24324d] bg-[#0b1120]/70 px-3 py-2 text-xs">
            <span className="text-slate-400">Log in to join the conversation</span>
            <Link
              to="/login"
              state={{ from: location.pathname }}
              className="rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Log in
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-1.5">
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={500}
                value={text}
                onChange={(e) => {
                  setText(e.target.value)
                  if (feedback?.tone === 'moderation') setFeedback(null)
                }}
                placeholder="Say something about the match…"
                aria-label="Chat message"
                className="h-10 flex-1 rounded-xl border border-[#24324d] bg-[#0b1120] px-3 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
              />
              <SlingButton
                onSend={() => sendCurrentMessage()}
                disabled={sending || !text.trim() || cooldownSec > 0}
                padColor="#f5f5f5"
                iconColor="#18181b"
                accentColor="#34d399"
                wellColor="#27272a"
                bandColor="#52525b"
                size={42}
                strokeWidth={2.5}
                armAt={38}
                maxPull={130}
                launchSpeed={2600}
                recoil={0.2}
                flight={100}
                particles={14}
                spread={60}
                axis="any"
                tapSends
                ariaLabel="Send chat message (tap or pull)"
              />
            </div>
            <div className="flex justify-between px-1 text-[10px] text-slate-500">
              <span>Respectful banter only</span>
              <span className="tabular-nums">{text.length}/500</span>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
