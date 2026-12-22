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
  padColor = '#f5f5f5',
  iconColor = '#18181b',
  accentColor = '#34d399',
  wellColor = '#1e293b',
  bandColor = '#64748b',
  size = 48,
  strokeWidth = 2.6,
  armAt = 32,
  maxPull = 110,
  launchSpeed = 2600,
  recoil = 0.25,
  flight = 120,
  particles = 14,
  spread = 56,
  axis = 'any',
  tapSends = true,
  disabled = false,
  ariaLabel = 'Send',
}: SlingButtonProps) {
  const dragX = useMotionValue(0)
  const dragY = useMotionValue(0)
  const smoothX = useSpring(dragX, { stiffness: 300, damping: 18 })
  const smoothY = useSpring(dragY, { stiffness: 300, damping: 18 })

  const [pull, setPull] = useState({ x: 0, y: 0 })
  const [armed, setArmed] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [launching, setLaunching] = useState(false)
  const [bursts, setBursts] = useState<BurstDot[]>([])

  const originRef = useRef<{ x: number; y: number } | null>(null)
  const burstIdRef = useRef(1)

  const spawnParticles = () => {
    const baseId = burstIdRef.current
    burstIdRef.current += particles
    const dots: BurstDot[] = Array.from({ length: particles }, (_, idx) => {
      const angle =
        (Math.PI * 2 * idx) / particles + (Math.random() - 0.5) * 0.45
      const dist = spread * (0.55 + Math.random() * 0.7)
      return {
        id: baseId + idx,
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist,
        size: 3 + Math.random() * 3.5,
      }
    })
    setBursts(dots)
    window.setTimeout(() => setBursts([]), 520)
  }

  const fireLaunch = (fromX: number, fromY: number) => {
    if (disabled) return
    setLaunching(true)
    spawnParticles()

    // Shoot icon briefly opposite to pull direction for slingshot recoil feel.
    const dist = Math.hypot(fromX, fromY)
    const dirX = dist > 6 ? -fromX / dist : 1
    const dirY = dist > 6 ? -fromY / dist : -1
    const duration = Math.max(90, Math.min(260, (flight * 1000) / Math.max(800, launchSpeed)))

    dragX.set(dirX * Math.min(26, dist * 0.45))
    dragY.set(dirY * Math.min(26, dist * 0.45))

    window.setTimeout(() => {
      dragX.set(0)
      dragY.set(0)
      setLaunching(false)
    }, duration)

    void onSend?.()
  }

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled) return
    e.currentTarget.setPointerCapture(e.pointerId)
    originRef.current = { x: e.clientX, y: e.clientY }
    setDragging(true)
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
    setPull({ x: dx, y: dy })
    setArmed(dist >= armAt)
  }

  const handlePointerUp = () => {
    const origin = originRef.current
    originRef.current = null
    setDragging(false)
    if (!origin) return

    const { x, y } = pull
    const dist = Math.hypot(x, y)
    setPull({ x: 0, y: 0 })

    if (dist >= armAt) {
      setArmed(false)
      fireLaunch(x, y)
    } else if (tapSends && dist < 10) {
      setArmed(false)
      fireLaunch(0, 0)
    } else {
      dragX.set(0)
      dragY.set(0)
      setArmed(false)
    }
  }

  const center = size / 2
  const pullDist = Math.hypot(pull.x, pull.y)
  const anchorOffset = Math.round(size * 0.34)
  const activeBandColor = armed ? accentColor : bandColor
  const padBg = disabled ? '#334155' : armed || launching ? accentColor : padColor
  const currentIconColor = disabled ? '#94a3b8' : iconColor

  return (
    <div
      style={{ width: `${size}px`, height: `${size}px` }}
      className="relative inline-flex shrink-0 items-center justify-center"
    >
      {/* Circular recessed well */}
      <div
        aria-hidden="true"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          backgroundColor: wellColor,
          boxShadow: armed
            ? `0 0 0 2px ${accentColor}88, inset 0 2px 6px rgba(0,0,0,0.55)`
            : '0 0 0 1px rgba(255,255,255,0.12), inset 0 2px 6px rgba(0,0,0,0.5)',
        }}
        className="absolute inset-0 rounded-full transition-shadow duration-150"
      />

      {/* Anchor posts on the well rim */}
      <span
        aria-hidden="true"
        style={{
          left: center - anchorOffset - 3,
          top: center - 3,
          backgroundColor: activeBandColor,
        }}
        className="pointer-events-none absolute h-1.5 w-1.5 rounded-full opacity-80"
      />
      <span
        aria-hidden="true"
        style={{
          left: center + anchorOffset - 3,
          top: center - 3,
          backgroundColor: activeBandColor,
        }}
        className="pointer-events-none absolute h-1.5 w-1.5 rounded-full opacity-80"
      />

      {/* Twin elastic slingshot bands */}
      {dragging && pullDist > 2 ? (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-visible"
          style={{ width: size, height: size }}
        >
          <line
            x1={center - anchorOffset}
            y1={center}
            x2={center + pull.x}
            y2={center + pull.y}
            stroke={activeBandColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <line
            x1={center + anchorOffset}
            y1={center}
            x2={center + pull.x}
            y2={center + pull.y}
            stroke={activeBandColor}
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
            transition={{ duration: 0.48, ease: 'easeOut' }}
            style={{
              width: dot.size,
              height: dot.size,
              backgroundColor: accentColor,
            }}
            className="pointer-events-none absolute rounded-full"
          />
        ))}
      </AnimatePresence>

      {/* Circular draggable launch pad */}
      <motion.button
        type="button"
        aria-label={ariaLabel}
        title={tapSends ? 'Tap or pull back & release to send' : 'Pull & release to send'}
        disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        whileHover={{ scale: disabled ? 1 : 1.06 }}
        whileTap={{ scale: disabled ? 1 : 1 - recoil * 0.35 }}
        style={{
          x: smoothX,
          y: smoothY,
          width: `${Math.round(size * 0.76)}px`,
          height: `${Math.round(size * 0.76)}px`,
          backgroundColor: padBg,
          color: currentIconColor,
          boxShadow: armed
            ? `0 0 22px ${accentColor}88`
            : '0 4px 12px rgba(0,0,0,0.4)',
        }}
        className="relative z-10 inline-flex cursor-grab touch-none items-center justify-center rounded-full transition-colors active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:cursor-not-allowed"
      >
        <HugeiconsIcon
          icon={SentIcon}
          size={Math.round(size * 0.36)}
          strokeWidth={strokeWidth}
        />
      </motion.button>
    </div>
  )
}

export default SlingButton
