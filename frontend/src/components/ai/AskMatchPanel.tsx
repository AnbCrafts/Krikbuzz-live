import { Sparkles } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useVoiceInput } from '../../hooks/useVoiceInput'
import { ApiError, api } from '../../lib/api'
import { SlingButton } from '../ui/SlingButton'
import { ThoughtLine } from '../ui/ThoughtLine'
import { VoicePill } from '../ui/VoicePill'

interface QaItem {
  id: number
  question: string
  answer: string
  isRefusal: boolean
  elapsedSec: number
}

const THINKING_STEPS = [
  'Reading your question',
  'Checking stored ball-by-ball stats',
  'Drafting a grounded answer',
]

const QUICK_PROMPTS = [
  'Who is the top scorer?',
  'What is the current score and run rate?',
  'Who has the most wickets?',
  'What will the weather be tomorrow?',
]

export function AskMatchPanel({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('')
  const [items, setItems] = useState<QaItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const idRef = useRef(1)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [items.length, loading])

  const submitQuestion = useCallback(
    async (raw: string) => {
      const q = raw.trim()
      if (q.length < 2 || loading) return

      setError(null)
      setQuestion('')
      setLoading(true)
      const startedAt = performance.now()
      try {
        const res = await api.askMatch(matchId, q)
        const elapsedSec = Math.max(
          0.1,
          Number(((performance.now() - startedAt) / 1000).toFixed(1)),
        )
        const lower = res.answer.toLowerCase()
        const isRefusal =
          lower.includes('cannot answer') ||
          lower.includes("can't answer") ||
          lower.includes('no deliveries have been recorded')
        setItems((prev) => [
          ...prev,
          {
            id: idRef.current++,
            question: q,
            answer: res.answer,
            isRefusal,
            elapsedSec,
          },
        ])
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Unable to answer right now. Try again.',
        )
      } finally {
        setLoading(false)
      }
    },
    [loading, matchId],
  )

  const handleVoiceTranscript = useCallback(
    (transcript: string) => {
      setQuestion(transcript)
      void submitQuestion(transcript)
    },
    [submitQuestion],
  )

  const voice = useVoiceInput(handleVoiceTranscript)

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    void submitQuestion(question)
  }

  return (
    <div className="flex h-[520px] flex-col rounded-2xl border border-[#24324d] bg-[#111a2e] lg:h-[calc(100dvh-14.5rem)] lg:min-h-[460px]">
      <div className="flex items-center justify-between border-b border-[#24324d] px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-sky-400" />
          <h3 className="text-sm font-bold text-white">Ask the Match</h3>
        </div>
        <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
          DB Grounded
        </span>
      </div>

      {/* Q&A thread */}
      <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3">
        {items.length === 0 ? (
          <div className="flex h-full flex-col justify-center gap-4">
            <div className="text-center">
              <Sparkles className="mx-auto mb-2 h-6 w-6 text-sky-400/80" />
              <p className="text-sm font-semibold text-white">
                Grounded Cricket AI
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Answers strictly from stored ball-by-ball data — never invents stats.
              </p>
            </div>
            <div className="grid gap-1.5">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void submitQuestion(prompt)}
                  className="rounded-xl border border-[#24324d] bg-[#0b1120]/80 px-3 py-2 text-left text-xs text-slate-200 transition hover:border-sky-400/50 hover:text-white"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          items.map((item) => (
            <div key={item.id} className="space-y-1.5 animate-ball-pop">
              <div className="flex justify-end">
                <p className="max-w-[85%] rounded-2xl rounded-tr-sm border border-sky-500/30 bg-sky-500/15 px-3 py-2 text-xs text-sky-100">
                  {item.question}
                </p>
              </div>
              <div className="flex flex-col items-start gap-1.5">
                <ThoughtLine
                  working={false}
                  elapsed={item.elapsedSec}
                  steps={THINKING_STEPS}
                  label="Thinking…"
                  doneLabel="Thought for"
                  glyph="sparkle"
                  color="#94a3b8"
                  glyphColor="#38bdf8"
                  fontSize={12}
                  collapsible
                  collapseOnSettle
                  showTimer
                />
                <p
                  className={`max-w-[90%] rounded-2xl rounded-tl-sm border px-3 py-2 text-xs leading-relaxed sm:text-[13px] ${
                    item.isRefusal
                      ? 'border-amber-500/35 bg-amber-500/10 text-amber-100'
                      : 'border-[#24324d] bg-[#0b1120] text-slate-200'
                  }`}
                >
                  {item.answer}
                </p>
              </div>
            </div>
          ))
        )}

        {loading ? (
          <div className="flex justify-start py-1">
            <ThoughtLine
              working
              steps={THINKING_STEPS}
              label="Thinking…"
              doneLabel="Thought for"
              glyph="sparkle"
              color="#7dd3fc"
              glyphColor="#38bdf8"
              fontSize={13}
              breathPeriod={1.6}
              breathDepth={0.45}
              settleDuration={350}
              settleBlur={2}
              collapsible
              collapseOnSettle
              showTimer
            />
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
          >
            {error}
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-[#24324d] p-3">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="relative flex min-w-0 flex-1 items-center rounded-xl border border-[#24324d] bg-[#0b1120] pl-3 pr-1.5 focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/25">
            <input
              type="text"
              maxLength={300}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                voice.listening ? 'Listening…' : 'Ask about scores, batters, wickets…'
              }
              aria-label="Ask a question about the match"
              className="h-10 min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
            />

            {voice.supported ? (
              <div className="ml-1 shrink-0">
                <VoicePill
                  accentColor="#38bdf8"
                  iconColor="#cbd5e1"
                  background="#1e293b"
                  size={30}
                  shape="pill"
                  reach={8}
                  showTime
                  waveform
                  slideToCancel
                  cancelDistance={64}
                  reactive="mic"
                  ariaLabel="Dictate match question (slide left to cancel)"
                  onStart={() => {
                    voice.start()
                  }}
                  onStop={({ reason }) => {
                    if (
                      reason === 'cancel' ||
                      reason === 'escape' ||
                      reason === 'blur' ||
                      reason === 'mic-denied'
                    ) {
                      voice.cancel()
                    } else {
                      voice.stop()
                    }
                  }}
                />
              </div>
            ) : null}
          </div>

          <SlingButton
            onSend={() => submitQuestion(question)}
            disabled={loading || question.trim().length < 2}
            padColor="#f5f5f5"
            iconColor="#18181b"
            accentColor="#38bdf8"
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
            ariaLabel="Submit question (tap or pull)"
          />
        </form>
      </div>
    </div>
  )
}
