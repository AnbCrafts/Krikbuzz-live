import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { useRef, useState, type PointerEvent, type ReactNode } from 'react'

export interface FlipCardProps {
  front: ReactNode
  back: ReactNode
  axis?: 'x' | 'y'
  flipOnClick?: boolean
  draggable?: boolean
  dragDistance?: number
  tilt?: boolean
  tiltMax?: number
  glare?: boolean
  glareOpacity?: number
  hoverScale?: number
  perspective?: number
  stiffness?: number
  damping?: number
  width?: number | string
  height?: number | string
  radius?: number
  background?: string
  color?: string
  shadow?: boolean
  shadowColor?: string
  shadowOpacity?: number
  className?: string
  onFlipChange?: (flipped: boolean) => void
}

export function FlipCard({
  front,
  back,
  axis = 'y',
  flipOnClick = true,
  draggable = true,
  dragDistance = 40,
  tilt = true,
  tiltMax = 10,
  glare = true,
  glareOpacity = 0.2,
  hoverScale = 1.015,
  perspective = 1100,
  stiffness = 170,
  damping = 20,
  width = '100%',
  height = 'auto',
  radius = 22,
  background = '#111a2e',
  color = '#f5f5f5',
  shadow = true,
  shadowColor = '#000000',
  shadowOpacity = 0.45,
  className = '',
  onFlipChange,
}: FlipCardProps) {
  const [flipped, setFlipped] = useState(false)
  const [hovered, setHovered] = useState(false)
  const dragStartRef = useRef<{ x: number; y: number; moved: boolean } | null>(
    null,
  )

  const pointerX = useMotionValue(0.5)
  const pointerY = useMotionValue(0.5)

  const smoothX = useSpring(pointerX, { stiffness: 260, damping: 24 })
  const smoothY = useSpring(pointerY, { stiffness: 260, damping: 24 })

  const tiltRotateY = useTransform(smoothX, [0, 1], [-tiltMax, tiltMax])
  const tiltRotateX = useTransform(smoothY, [0, 1], [tiltMax, -tiltMax])
  const glareBg = useTransform(
    [smoothX, smoothY],
    ([x, y]: number[]) =>
      `radial-gradient(circle at ${x * 100}% ${y * 100}%, rgba(255,255,255,${hovered && glare ? glareOpacity : 0}), transparent 62%)`,
  )

  const toggleFlip = () => {
    setFlipped((prev) => {
      const next = !prev
      onFlipChange?.(next)
      return next
    })
  }

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (tilt || glare) {
      const rect = e.currentTarget.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        pointerX.set((e.clientX - rect.left) / rect.width)
        pointerY.set((e.clientY - rect.top) / rect.height)
      }
    }

    if (draggable && dragStartRef.current) {
      const dx = Math.abs(e.clientX - dragStartRef.current.x)
      const dy = Math.abs(e.clientY - dragStartRef.current.y)
      if (dx > 8 || dy > 8) {
        dragStartRef.current.moved = true
      }
    }
  }

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    // Do not intercept clicks on inner links or buttons.
    const target = e.target as HTMLElement
    if (target.closest('button, a, input, select, textarea')) return
    dragStartRef.current = { x: e.clientX, y: e.clientY, moved: false }
  }

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current
    dragStartRef.current = null
    if (!start) return

    const dx = Math.abs(e.clientX - start.x)
    const dy = Math.abs(e.clientY - start.y)
    const threshold = dragDistance > 0 ? dragDistance : 32

    if (draggable && (axis === 'y' ? dx : dy) >= threshold) {
      toggleFlip()
      return
    }

    if (flipOnClick && !start.moved) {
      toggleFlip()
    }
  }

  const handlePointerLeave = () => {
    setHovered(false)
    dragStartRef.current = null
    pointerX.set(0.5)
    pointerY.set(0.5)
  }

  const shadowHexAlpha = Math.round(Math.min(1, Math.max(0, shadowOpacity)) * 255)
    .toString(16)
    .padStart(2, '0')

  return (
    <div
      className={`select-none ${className}`}
      style={{
        width: typeof width === 'number' ? `${width}px` : width,
        height: typeof height === 'number' ? `${height}px` : height,
        perspective: `${perspective}px`,
      }}
      onPointerEnter={() => setHovered(true)}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
    >
      <motion.div
        style={{
          rotateX: tilt ? tiltRotateX : 0,
          rotateY: tilt ? tiltRotateY : 0,
          transformStyle: 'preserve-3d',
        }}
        animate={{ scale: hovered ? hoverScale : 1 }}
        transition={{ type: 'spring', stiffness: 280, damping: 24 }}
        className="relative h-full w-full"
      >
        <motion.div
          animate={{
            rotateY: axis === 'y' ? (flipped ? 180 : 0) : 0,
            rotateX: axis === 'x' ? (flipped ? 180 : 0) : 0,
          }}
          transition={{ type: 'spring', stiffness, damping }}
          style={{
            transformStyle: 'preserve-3d',
            borderRadius: `${radius}px`,
            boxShadow: shadow
              ? `0 20px 45px -15px ${shadowColor}${shadowHexAlpha}`
              : undefined,
          }}
          className="relative grid h-full w-full cursor-pointer"
        >
          {/* Front Face */}
          <div
            style={{
              gridArea: '1 / 1',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              borderRadius: `${radius}px`,
              background,
              color,
            }}
            className="relative overflow-hidden"
          >
            {front}
            {glare ? (
              <motion.div
                aria-hidden="true"
                style={{ background: glareBg }}
                className="pointer-events-none absolute inset-0 transition-opacity duration-200"
              />
            ) : null}
          </div>

          {/* Back Face */}
          <div
            style={{
              gridArea: '1 / 1',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: axis === 'y' ? 'rotateY(180deg)' : 'rotateX(180deg)',
              borderRadius: `${radius}px`,
              background,
              color,
            }}
            className="relative overflow-hidden"
          >
            {back}
            {glare ? (
              <motion.div
                aria-hidden="true"
                style={{ background: glareBg }}
                className="pointer-events-none absolute inset-0 transition-opacity duration-200"
              />
            ) : null}
          </div>
        </motion.div>
      </motion.div>
    </div>
  )
}

export default FlipCard
