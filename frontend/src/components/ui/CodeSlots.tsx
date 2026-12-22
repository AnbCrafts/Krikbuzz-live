import { AlertCircleIcon, Tick02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { motion } from 'motion/react'
import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'

export type CodeSlotsStatus = 'idle' | 'success' | 'error'

export interface CodeSlotsProps {
  length?: number
  status?: CodeSlotsStatus
  onChange?: (code: string) => void
  onComplete?: (code: string) => void | Promise<void>
  accentColor?: string
  inkColor?: string
  slotColor?: string
  digitColor?: string
  dangerColor?: string
  slotSize?: number
  gap?: number
  radius?: number
  bounce?: number
  settle?: number
  rise?: number
  cascade?: number
  mask?: boolean
  caret?: boolean
  outcome?: 'accept' | 'reset'
  disabled?: boolean
}

export function CodeSlots({
  length = 6,
  status = 'idle',
  onChange,
  onComplete,
  accentColor = '#34d399',
  inkColor = '#f5f5f5',
  slotColor = '#0b1120',
  digitColor = '#fafafa',
  dangerColor = '#ff8585',
  slotSize = 44,
  gap = 6,
  radius = 12,
  bounce = 0.2,
  settle = 0.3,
  rise = 8,
  cascade = 20,
  mask = false,
  caret = true,
  outcome = 'accept',
  disabled = false,
}: CodeSlotsProps) {
  const [digits, setDigits] = useState<string[]>(() =>
    Array.from({ length }, () => ''),
  )
  const [focusedIndex, setFocusedIndex] = useState<number>(-1)
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])

  const updateDigits = (next: string[], focusIdx?: number) => {
    setDigits(next)
    const code = next.join('')
    onChange?.(code)

    if (focusIdx !== undefined && inputRefs.current[focusIdx]) {
      inputRefs.current[focusIdx]?.focus()
    }

    if (next.every((d) => d.length === 1)) {
      void onComplete?.(code)
      if (outcome === 'reset') {
        setDigits(Array.from({ length }, () => ''))
      }
    }
  }

  const handleInput = (index: number, raw: string) => {
    if (disabled) return
    const cleaned = raw.replace(/\D/g, '')
    if (!cleaned) {
      const next = [...digits]
      next[index] = ''
      updateDigits(next)
      return
    }

    const next = [...digits]
    let cursor = index
    for (const ch of cleaned) {
      if (cursor >= length) break
      next[cursor] = ch
      cursor += 1
    }
    updateDigits(next, Math.min(cursor, length - 1))
  }

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      e.preventDefault()
      const next = [...digits]
      next[index - 1] = ''
      updateDigits(next, index - 1)
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault()
      inputRefs.current[index - 1]?.focus()
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault()
      inputRefs.current[index + 1]?.focus()
    }
  }

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length)
    if (!pasted) return
    const next = Array.from({ length }, (_, idx) => pasted[idx] ?? '')
    updateDigits(next, Math.min(pasted.length, length - 1))
  }

  const borderFor = (idx: number) => {
    if (status === 'error') return dangerColor
    if (status === 'success') return accentColor
    if (focusedIndex === idx) return accentColor
    return 'rgba(255,255,255,0.14)'
  }

  return (
    <div className="inline-flex flex-col items-center gap-2">
      <div
        className="flex items-center"
        style={{ gap: `${gap}px`, color: inkColor }}
      >
        {digits.map((val, idx) => (
          <motion.div
            key={idx}
            animate={
              status === 'error'
                ? { x: [0, -5, 5, -3, 3, 0] }
                : status === 'success'
                  ? { y: [0, -rise * 0.6, 0] }
                  : { x: 0, y: 0 }
            }
            transition={{
              duration: settle,
              delay: (idx * cascade) / 1000,
              ease: 'easeOut',
            }}
            style={{
              width: `${slotSize}px`,
              height: `${slotSize + 4}px`,
              borderRadius: `${radius}px`,
              backgroundColor: slotColor,
              borderColor: borderFor(idx),
            }}
            className="relative flex items-center justify-center border transition-colors"
          >
            <input
              ref={(el) => {
                inputRefs.current[idx] = el
              }}
              type={mask ? 'password' : 'text'}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={1}
              disabled={disabled}
              value={val}
              aria-label={`Code digit ${idx + 1} of ${length}`}
              onFocus={() => setFocusedIndex(idx)}
              onBlur={() => setFocusedIndex(-1)}
              onChange={(e) => handleInput(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              onPaste={handlePaste}
              style={{
                color: digitColor,
                caretColor: caret ? accentColor : 'transparent',
              }}
              className="h-full w-full bg-transparent text-center text-lg font-bold tabular-nums focus:outline-none disabled:opacity-50"
            />
            {val ? (
              <motion.span
                key={`${idx}-${val}`}
                aria-hidden="true"
                initial={{ scale: 0.6, y: rise * 0.5, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                transition={{
                  type: 'spring',
                  bounce,
                  duration: settle,
                }}
                className="pointer-events-none absolute inset-0 rounded-[inherit]"
              />
            ) : null}
          </motion.div>
        ))}

        {status === 'success' ? (
          <motion.span
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            style={{ color: accentColor }}
            className="ml-1 inline-flex"
            aria-label="Code verified"
          >
            <HugeiconsIcon icon={Tick02Icon} size={20} />
          </motion.span>
        ) : status === 'error' ? (
          <motion.span
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            style={{ color: dangerColor }}
            className="ml-1 inline-flex"
            aria-label="Invalid code"
          >
            <HugeiconsIcon icon={AlertCircleIcon} size={20} />
          </motion.span>
        ) : null}
      </div>
    </div>
  )
}

export default CodeSlots
