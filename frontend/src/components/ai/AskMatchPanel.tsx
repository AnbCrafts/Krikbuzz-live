import { Loader2, Mic, MicOff, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useVoiceInput } from '../../hooks/useVoiceInput'
import { ApiError, api } from '../../lib/api'
import { SlingButton } from '../ui/SlingButton'

interface QaItem {
  id: number
  question: string
  answer: string
  isRefusal: boolean
}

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
      try {
        const res = await api.askMatch(matchId, q)
        const lower = res.answer.toLowerCase()
        const isRefusal =
          lower.includes('cannot answer') ||
          lower.includes("can't answer") ||
          lower.includes('no deliveries have been recorded')
        setItems((prev) => [
          ...prev,
          { id: idRef.current++, question: q, answer: res.answer, isRefusal },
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
              <div className="flex justify-start">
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
          <div className="flex items-center gap-2 text-xs text-sky-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Checking match data…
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
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            maxLength={300}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              voice.listening ? 'Listening… speak now' : 'Ask about scores, batters, wickets…'
            }
            aria-label="Ask a question about the match"
            className="h-10 flex-1 rounded-xl border border-[#24324d] bg-[#0b1120] px-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/25"
          />

          {voice.supported ? (
            <button
              type="button"
              onClick={voice.toggle}
              aria-label={voice.listening ? 'Stop voice input' : 'Ask by voice'}
              title={voice.listening ? 'Stop listening' : 'Ask by voice'}
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ${
                voice.listening
                  ? 'border-red-400 bg-red-500/25 text-red-200 animate-pulse'
                  : 'border-[#24324d] bg-[#0b1120] text-slate-300 hover:border-sky-400 hover:text-white'
              }`}
            >
              {voice.listening ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>
          ) : null}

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
