import { Notification02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'

export interface BellToggleProps {
  offLabel?: string
  onLabel?: string
  color?: string
  background?: string
  onColor?: string
  onBackground?: string
  size?: 'sm' | 'md' | 'lg'
  radius?: number
  ringAmplitude?: number
  ringPasses?: number
  ringDecay?: number
  ringDuration?: number
  ringPivot?: number
  crossfadeMs?: number
  revealBounce?: number
  count?: number
  badge?: boolean
  badgeColor?: string
  waves?: boolean
  clapper?: boolean
  defaultPressed?: boolean
  pressed?: boolean
  onChange?: (pressed: boolean) => void
  disabled?: boolean
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { btn: string; icon: number }> = {
  sm: { btn: 'h-8 px-2.5 text-xs gap-1.5', icon: 15 },
  md: { btn: 'h-9 px-3.5 text-xs gap-2 sm:text-sm', icon: 17 },
  lg: { btn: 'h-11 px-4.5 text-sm gap-2.5', icon: 20 },
}

export function BellToggle({
  offLabel = 'Notify me',
  onLabel = "You'll be notified",
  color = '#f5f5f5',
  background = '#1c1c1f',
  onColor = '#052e16',
  onBackground = '#34d399',
  size = 'md',
  radius = 22,
  ringAmplitude = 17,
  ringPasses = 5,
  ringDecay = 1,
  ringDuration = 820,
  ringPivot = 16,
  crossfadeMs = 200,
  revealBounce = 0,
  count = 0,
  badge = true,
  badgeColor = '#ef4444',
  waves = true,
  clapper = false,
  defaultPressed = false,
  pressed: controlledPressed,
  onChange,
  disabled = false,
}: BellToggleProps) {
  const [internalPressed, setInternalPressed] = useState(defaultPressed)
  const [ringKey, setRingKey] = useState(0)

  const isPressed =
    controlledPressed !== undefined ? controlledPressed : internalPressed

  const handleClick = () => {
    if (disabled) return
    const next = !isPressed
    if (controlledPressed === undefined) {
      setInternalPressed(next)
    }
    if (next) {
      setRingKey((k) => k + 1)
    }
    onChange?.(next)
  }

  const keyframes: number[] = [0]
  for (let i = 0; i < ringPasses; i++) {
    const dir = i % 2 === 0 ? 1 : -1
    const factor = Math.pow(1 - i / (ringPasses + 0.5), ringDecay)
    keyframes.push(dir * ringAmplitude * factor)
  }
  keyframes.push(0)

  const sizeCfg = SIZE_CLASSES[size]

  return (
    <motion.button
      type="button"
      aria-pressed={isPressed}
      disabled={disabled}
      onClick={handleClick}
      whileTap={{ scale: disabled ? 1 : 0.96 }}
      style={{
        borderRadius: `${radius}px`,
        backgroundColor: isPressed ? onBackground : background,
        color: isPressed ? onColor : color,
      }}
      className={`relative inline-flex items-center justify-center border border-white/10 font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:cursor-not-allowed disabled:opacity-50 ${sizeCfg.btn}`}
    >
      <span className="relative inline-flex items-center justify-center">
        {waves && isPressed && ringKey > 0 ? (
          <motion.span
            key={`wave-${ringKey}`}
            aria-hidden="true"
            initial={{ scale: 0.9, opacity: 0.65 }}
            animate={{ scale: 2.1, opacity: 0 }}
            transition={{ duration: ringDuration / 1000, ease: 'easeOut' }}
            className="pointer-events-none absolute inset-0 rounded-full border border-current"
          />
        ) : null}

        <motion.span
          key={`bell-${ringKey}`}
          initial={{ rotate: 0 }}
          animate={ringKey > 0 && isPressed ? { rotate: keyframes } : { rotate: 0 }}
          transition={{ duration: ringDuration / 1000, ease: 'easeInOut' }}
          style={{ transformOrigin: `50% ${ringPivot}%` }}
          className="inline-flex items-center justify-center"
        >
          <HugeiconsIcon
            icon={Notification02Icon}
            size={sizeCfg.icon}
            strokeWidth={clapper ? 2.4 : 2}
          />
        </motion.span>

        {badge && count > 0 ? (
          <span
            style={{ backgroundColor: badgeColor }}
            className="absolute -top-1.5 -right-2 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white tabular-nums shadow-sm"
          >
            {count > 99 ? '99+' : count}
          </span>
        ) : null}
      </span>

      <span className="relative inline-flex overflow-hidden whitespace-nowrap">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={isPressed ? 'on' : 'off'}
            initial={{ opacity: 0, y: revealBounce > 0 ? 6 : 2 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -2 }}
            transition={{
              duration: crossfadeMs / 1000,
              ease: 'easeOut',
            }}
          >
            {isPressed ? onLabel : offLabel}
          </motion.span>
        </AnimatePresence>
      </span>
    </motion.button>
  )
}

export default BellToggle
