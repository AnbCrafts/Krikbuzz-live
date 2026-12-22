import { SentIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { AnimatePresence, motion, useMotionValue, useSpring } from 'motion/react'
import { useRef, useState, type PointerEvent } from 'react'

export interface SlingButtonProps {
  onSend?: () => void | Promise<void>
  padColor?: string
  iconColor?: string
  accentColor?: string
  wellColor?: string
  bandColor?: string
  size?: number
  strokeWidth?: number
  armAt?: number
  maxPull?: number
  launchSpeed?: number
  recoil?: number
  flight?: number
  particles?: number
  spread?: number
  axis?: 'any' | 'x' | 'y'
  tapSends?: boolean
  disabled?: boolean
  ariaLabel?: string
}

interface BurstDot {
  id: number
  dx: number
  dy: number
  size: number
}

export function SlingButton({
  onSend,
  padColor = '#10b981',
  iconColor = '#052e16',
  accentColor = '#34d399',
  wellColor = '#1e293b',
  bandColor = '#475569',
  size = 42,
  strokeWidth = 2.2,
  armAt = 32,
  maxPull = 80,
  recoil = 0.25,
  particles = 10,
  spread = 46,
  axis = 'any',
  tapSends = true,
  disabled = false,
  ariaLabel = 'Send message',
}: SlingButtonProps) {
  const dragX = useMotionValue(0)
  const dragY = useMotionValue(0)
  const smoothX = useSpring(dragX, { stiffness: 320, damping: 20 })
  const smoothY = useSpring(dragY, { stiffness: 320, damping: 20 })

  const [armed, setArmed] = useState(false)
  const [bursts, setBursts] = useState<BurstDot[]>([])
  const [pullLine, setPullLine] = useState({ x: 0, y: 0 })
  const originRef = useRef<{ x: number; y: number } | null>(null)
  const burstIdRef = useRef(1)

  const spawnParticles = () => {
    const baseId = burstIdRef.current
    burstIdRef.current += particles
    const dots: BurstDot[] = Array.from({ length: particles }, (_, idx) => {
      const angle = (Math.PI * 2 * idx) / particles + (Math.random() - 0.5) * 0.4
      const dist = spread * (0.55 + Math.random() * 0.65)
      return {
        id: baseId + idx,
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist,
        size: 3 + Math.random() * 3,
      }
    })
    setBursts(dots)
    window.setTimeout(() => setBursts([]), 480)
  }

  const triggerSend = () => {
    if (disabled) return
    spawnParticles()
    void onSend?.()
  }

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled) return
    e.currentTarget.setPointerCapture(e.pointerId)
    originRef.current = { x: e.clientX, y: e.clientY }
  }

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const origin = originRef.current
    if (!origin || disabled) return

    let dx = axis === 'y' ? 0 : e.clientX - origin.x
    let dy = axis === 'x' ? 0 : e.clientY - origin.y

    const dist = Math.hypot(dx, dy)
    if (dist > maxPull) {
      const scale = maxPull / dist
      dx *= scale
      dy *= scale
    }

    dragX.set(dx)
    dragY.set(dy)
    setPullLine({ x: dx, y: dy })
    setArmed(Math.hypot(dx, dy) >= armAt)
  }

  const handlePointerUp = () => {
    const origin = originRef.current
    originRef.current = null
    if (!origin) return

    const dist = Math.hypot(pullLine.x, pullLine.y)
    dragX.set(0)
    dragY.set(0)
    setPullLine({ x: 0, y: 0 })

    if (dist >= armAt) {
      setArmed(false)
      triggerSend()
    } else if (tapSends && dist < 10) {
      triggerSend()
    } else {
      setArmed(false)
    }
  }

  const half = size / 2

  return (
    <div
      style={{ width: `${size}px`, height: `${size}px` }}
      className="relative inline-flex shrink-0 items-center justify-center"
    >
      {/* Well / elastic band */}
      <div
        aria-hidden="true"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          backgroundColor: wellColor,
        }}
        className="absolute inset-0 rounded-xl opacity-70"
      />

      {Math.hypot(pullLine.x, pullLine.y) > 4 ? (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute overflow-visible"
          style={{ width: size, height: size, left: 0, top: 0 }}
        >
          <line
            x1={half}
            y1={half}
            x2={half + pullLine.x}
            y2={half + pullLine.y}
            stroke={armed ? accentColor : bandColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </svg>
      ) : null}

      {/* Burst particles */}
      <AnimatePresence>
        {bursts.map((dot) => (
          <motion.span
            key={dot.id}
            aria-hidden="true"
            initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
            animate={{ x: dot.dx, y: dot.dy, scale: 0, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            style={{
              width: dot.size,
              height: dot.size,
              backgroundColor: accentColor,
            }}
            className="pointer-events-none absolute rounded-full"
          />
        ))}
      </AnimatePresence>

      {/* Launch pad button */}
      <motion.button
        type="button"
        aria-label={ariaLabel}
        title={tapSends ? 'Tap or pull to send' : 'Pull to send'}
        disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        whileTap={{ scale: disabled ? 1 : 1 - recoil * 0.35 }}
        style={{
          x: smoothX,
          y: smoothY,
          width: `${size}px`,
          height: `${size}px`,
          backgroundColor: armed ? accentColor : padColor,
          color: iconColor,
        }}
        className="relative z-10 inline-flex touch-none items-center justify-center rounded-xl shadow-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <HugeiconsIcon
          icon={SentIcon}
          size={Math.round(size * 0.44)}
          strokeWidth={strokeWidth}
        />
      </motion.button>
    </div>
  )
}

export default SlingButton
