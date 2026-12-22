import { StarIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'

export interface PeekRatingProps {
  defaultValue?: number
  value?: number
  count?: number
  shape?: 'star'
  labels?: string[]
  activeColor?: string
  idleColor?: string
  tipColor?: string
  tipTextColor?: string
  size?: number
  lift?: number
  magnify?: number
  riseDuration?: number
  popScale?: number
  showTip?: boolean
  allowClear?: boolean
  showLabels?: boolean
  readOnly?: boolean
  onChange?: (value: number) => void
}

export function PeekRating({
  defaultValue = 0,
  value: controlledValue,
  count = 5,
  labels = ['Poor', 'Fair', 'Good', 'Great', 'Superb'],
  activeColor = '#ffb627',
  idleColor = '#52525b',
  tipColor = '#1e293b',
  tipTextColor = '#f5f5f5',
  size = 32,
  lift = 6,
  magnify = 1.15,
  riseDuration = 260,
  popScale = 1.28,
  showTip = true,
  allowClear = true,
  showLabels = false,
  readOnly = false,
  onChange,
}: PeekRatingProps) {
  const [internalVal, setInternalVal] = useState(defaultValue)
  const [hovered, setHovered] = useState<number | null>(null)
  const [popped, setPopped] = useState<number | null>(null)

  const currentValue =
    controlledValue !== undefined ? controlledValue : internalVal
  const displayValue = hovered !== null ? hovered : currentValue

  const handleSelect = (idx: number) => {
    if (readOnly) return
    const next = allowClear && currentValue === idx ? 0 : idx
    if (controlledValue === undefined) {
      setInternalVal(next)
    }
    setPopped(idx)
    window.setTimeout(() => setPopped(null), 260)
    onChange?.(next)
  }

  return (
    <div
      className="inline-flex flex-col items-start gap-1.5"
      onMouseLeave={() => setHovered(null)}
    >
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
        {Array.from({ length: count }, (_, i) => {
          const ratingValue = i + 1
          const active = ratingValue <= displayValue
          const isHovered = hovered === ratingValue
          const label = labels[i] ?? `${ratingValue}`

          return (
            <div key={ratingValue} className="relative flex flex-col items-center">
              <AnimatePresence>
                {showTip && isHovered ? (
                  <motion.span
                    initial={{ opacity: 0, y: 4, scale: 0.92 }}
                    animate={{ opacity: 1, y: -6, scale: 1 }}
                    exit={{ opacity: 0, y: 2, scale: 0.92 }}
                    transition={{ duration: 0.14 }}
                    style={{ backgroundColor: tipColor, color: tipTextColor }}
                    className="pointer-events-none absolute -top-7 rounded-md px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap shadow-lg"
                  >
                    {label}
                  </motion.span>
                ) : null}
              </AnimatePresence>

              <motion.button
                type="button"
                role="radio"
                aria-checked={currentValue === ratingValue}
                aria-label={`${ratingValue} — ${label}`}
                disabled={readOnly}
                onMouseEnter={() => !readOnly && setHovered(ratingValue)}
                onFocus={() => !readOnly && setHovered(ratingValue)}
                onBlur={() => setHovered(null)}
                onClick={() => handleSelect(ratingValue)}
                animate={{
                  y: isHovered ? -lift : 0,
                  scale:
                    popped === ratingValue
                      ? popScale
                      : isHovered
                        ? magnify
                        : 1,
                }}
                transition={{
                  duration: riseDuration / 1000,
                  type: 'spring',
                  stiffness: 340,
                  damping: 20,
                }}
                style={{ color: active ? activeColor : idleColor }}
                className="inline-flex cursor-pointer items-center justify-center rounded-lg p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:cursor-default"
              >
                <HugeiconsIcon
                  icon={StarIcon}
                  size={size}
                  fill={active ? activeColor : 'none'}
                  strokeWidth={1.8}
                />
              </motion.button>
            </div>
          )
        })}
      </div>

      {showLabels && displayValue > 0 ? (
        <span className="text-xs font-medium text-slate-300">
          {labels[displayValue - 1] ?? `${displayValue}/${count}`}
        </span>
      ) : null}
    </div>
  )
}

export default PeekRating
