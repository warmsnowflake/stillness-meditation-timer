import { useEffect, useRef } from 'react'
import type { ConcreteSeason } from '../engine/seasons'

interface SeasonalBackdropProps {
  season: ConcreteSeason | null
  isDark: boolean
}

interface Particle {
  x: number
  y: number
  size: number
  /** Pixels per second (frame-rate independent for 60Hz & 120Hz ProMotion iPhones) */
  vy: number
  vx: number
  swayAmp: number
  swaySpeed: number
  phase: number
  rotation: number
  rotSpeed: number
  opacity: number
  tintIndex: number
}

interface WaterRipple {
  x: number
  y: number
  radius: number
  maxRadius: number
  alpha: number
}

function createParticle(
  width: number,
  height: number,
  season: ConcreteSeason,
  randomY = true,
): Particle {
  const depth = Math.random()
  const x = Math.random() * width
  const y =
    season === 'summer'
      ? randomY
        ? Math.random() * height
        : height + 12
      : randomY
        ? Math.random() * height
        : -16 - Math.random() * 40

  // Ultra-gentle prompt-box style snow: fine motes, slow 9–22 px/sec float
  if (season === 'winter') {
    return {
      x,
      y,
      size: 1.4 + depth * 2.0,
      vy: 9 + depth * 13,
      vx: -2.5 + Math.random() * 5,
      swayAmp: 4 + depth * 7,
      swaySpeed: 0.25 + Math.random() * 0.3,
      phase: Math.random() * Math.PI * 2,
      rotation: 0,
      rotSpeed: 0,
      opacity: 0.28 + depth * 0.36,
      tintIndex: 0,
    }
  }

  // Gentle slow-motion water droplets: fine vertical mist drops drifting at 26–52 px/sec
  if (season === 'water') {
    return {
      x,
      y,
      size: 7 + depth * 8,
      vy: 26 + depth * 26,
      vx: 1.5 + depth * 2,
      swayAmp: 1.2,
      swaySpeed: 0.2,
      phase: Math.random() * Math.PI * 2,
      rotation: 0,
      rotSpeed: 0,
      opacity: 0.22 + depth * 0.3,
      tintIndex: 0,
    }
  }

  if (season === 'spring') {
    return {
      x,
      y,
      size: 2.8 + depth * 2.8,
      vy: 11 + depth * 13,
      vx: 3 + Math.random() * 5,
      swayAmp: 7 + depth * 9,
      swaySpeed: 0.3 + Math.random() * 0.3,
      phase: Math.random() * Math.PI * 2,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.45,
      opacity: 0.26 + depth * 0.3,
      tintIndex: Math.floor(Math.random() * 3),
    }
  }

  if (season === 'summer') {
    return {
      x,
      y,
      size: 1.6 + depth * 2.1,
      vy: -(6 + depth * 10),
      vx: -2 + Math.random() * 4,
      swayAmp: 5 + depth * 6,
      swaySpeed: 0.35 + Math.random() * 0.35,
      phase: Math.random() * Math.PI * 2,
      rotation: 0,
      rotSpeed: 0,
      opacity: 0.24 + depth * 0.34,
      tintIndex: Math.floor(Math.random() * 2),
    }
  }

  // Autumn leaves: gentle slow drift with clear visibility on mobile screens
  return {
    x,
    y,
    size: 3.6 + depth * 3.4,
    vy: 12 + depth * 14,
    vx: 3 + Math.random() * 6,
    swayAmp: 8 + depth * 10,
    swaySpeed: 0.28 + Math.random() * 0.3,
    phase: Math.random() * Math.PI * 2,
    rotation: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.5,
    opacity: 0.3 + depth * 0.34,
    tintIndex: Math.floor(Math.random() * 3),
  }
}

/** Smoothly fades particles in near the top edge and dissolves them near the bottom */
function computeVerticalFade(y: number, height: number): number {
  if (height <= 0) return 1
  const ratio = y / height
  if (ratio < 0) return 0
  if (ratio < 0.12) return ratio / 0.12
  if (ratio > 0.85) return Math.max(0, (1 - ratio) / 0.15)
  return 1
}

export function SeasonalBackdrop({ season, isDark }: SeasonalBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (!season) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = window.innerWidth
    let height = window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()

    // Sparse, calm density like the Antigravity prompt box
    const count =
      season === 'winter'
        ? Math.min(42, Math.max(24, Math.floor(width / 24)))
        : season === 'water'
          ? Math.min(36, Math.max(20, Math.floor(width / 28)))
          : 26

    const particles: Particle[] = Array.from({ length: count }, () =>
      createParticle(width, height, season, true),
    )
    const ripples: WaterRipple[] = []

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches

    let rafId = 0
    let lastTime = performance.now()
    let elapsedSec = 0

    const springColors = isDark
      ? ['#fbcfe8', '#f9a8d4', '#fce7f3']
      : ['#ec4899', '#f472b6', '#fb7185']
    const autumnColors = isDark
      ? ['#fbbf24', '#f59e0b', '#ea580c']
      : ['#d97706', '#c2410c', '#b45309']

    const renderFrame = (now: number) => {
      // Clamp dt so tab-switching or 120Hz ProMotion never jumps or speeds up
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now
      elapsedSec += dt

      ctx.clearRect(0, 0, width, height)

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i]

        if (!reducedMotion) {
          p.phase += p.swaySpeed * dt
          const lateralSway = Math.sin(p.phase) * p.swayAmp
          p.x += (p.vx + lateralSway) * dt
          p.y += p.vy * dt
          p.rotation += p.rotSpeed * dt

          if (season === 'summer') {
            if (p.y < -16) {
              particles[i] = createParticle(width, height, season, false)
            }
          } else if (p.y > height * 0.94 && season === 'water') {
            if (ripples.length < 8 && Math.random() < 0.35) {
              ripples.push({
                x: p.x,
                y: p.y,
                radius: 1.5,
                maxRadius: 9 + Math.random() * 8,
                alpha: isDark ? 0.14 : 0.16,
              })
            }
            particles[i] = createParticle(width, height, season, false)
          } else if (p.y > height + 16) {
            particles[i] = createParticle(width, height, season, false)
          }

          if (p.x > width + 18) p.x = -16
          else if (p.x < -18) p.x = width + 16
        }

        const edgeFade = computeVerticalFade(p.y, height)
        const alpha = p.opacity * edgeFade
        if (alpha <= 0.005) continue

        if (season === 'winter') {
          const r = p.size * 1.5
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
          if (isDark) {
            grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`)
            grad.addColorStop(0.55, `rgba(216, 232, 255, ${alpha * 0.45})`)
            grad.addColorStop(1, 'rgba(216, 232, 255, 0)')
          } else {
            grad.addColorStop(0, `rgba(110, 142, 180, ${alpha * 1.15})`)
            grad.addColorStop(0.6, `rgba(140, 170, 206, ${alpha * 0.45})`)
            grad.addColorStop(1, 'rgba(140, 170, 206, 0)')
          }
          ctx.fillStyle = grad
          ctx.beginPath()
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
          ctx.fill()
        } else if (season === 'water') {
          // Soft translucent water droplet streak + tiny luminous bead at tip
          const tailY = p.y - p.size
          const tailX = p.x - p.size * 0.06
          const grad = ctx.createLinearGradient(tailX, tailY, p.x, p.y)
          const rgb = isDark ? '186, 222, 255' : '92, 142, 196'
          grad.addColorStop(0, `rgba(${rgb}, 0)`)
          grad.addColorStop(0.75, `rgba(${rgb}, ${alpha * 0.7})`)
          grad.addColorStop(1, `rgba(${rgb}, ${alpha * 1.15})`)

          ctx.strokeStyle = grad
          ctx.lineWidth = 1.05
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(tailX, tailY)
          ctx.lineTo(p.x, p.y)
          ctx.stroke()

          ctx.fillStyle = `rgba(${rgb}, ${alpha * 1.1})`
          ctx.beginPath()
          ctx.arc(p.x, p.y, 1.05, 0, Math.PI * 2)
          ctx.fill()
        } else if (season === 'summer') {
          const pulse = 0.55 + 0.45 * Math.sin(p.phase + elapsedSec * 1.1)
          const a = alpha * pulse
          const r = p.size * 2.2
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
          const core = p.tintIndex === 0 ? '251, 191, 36' : '245, 158, 11'
          grad.addColorStop(0, `rgba(${core}, ${a})`)
          grad.addColorStop(1, `rgba(${core}, 0)`)
          ctx.fillStyle = grad
          ctx.beginPath()
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
          ctx.fill()
        } else {
          const colors = season === 'spring' ? springColors : autumnColors
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rotation)
          ctx.globalAlpha = alpha
          ctx.fillStyle = colors[p.tintIndex % colors.length]
          ctx.beginPath()
          const r = p.size
          ctx.moveTo(0, -r)
          ctx.bezierCurveTo(r * 0.8, -r * 0.45, r * 0.8, r * 0.55, 0, r)
          ctx.bezierCurveTo(-r * 0.8, r * 0.55, -r * 0.8, -r * 0.45, 0, -r)
          ctx.fill()
          ctx.restore()
        }
      }

      // Delicate expanding water ripples
      if (season === 'water' && ripples.length > 0) {
        const rgb = isDark ? '186, 222, 255' : '92, 142, 196'
        for (let rIdx = ripples.length - 1; rIdx >= 0; rIdx -= 1) {
          const rp = ripples[rIdx]
          rp.radius += 10 * dt
          const progress = rp.radius / rp.maxRadius
          const a = rp.alpha * Math.max(0, 1 - progress)
          if (progress >= 1 || a <= 0.004) {
            ripples.splice(rIdx, 1)
            continue
          }
          ctx.strokeStyle = `rgba(${rgb}, ${a})`
          ctx.lineWidth = 0.8
          ctx.beginPath()
          ctx.ellipse(rp.x, rp.y, rp.radius, rp.radius * 0.34, 0, 0, Math.PI * 2)
          ctx.stroke()
        }
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(renderFrame)
      }
    }

    rafId = requestAnimationFrame(renderFrame)
    window.addEventListener('resize', resize)
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
    }
  }, [season, isDark])

  if (!season) return null

  // Subtle, barely-there ambient wash so the Apple HIG surfaces remain calm & neutral
  const subtleWash = isDark
    ? 'radial-gradient(ellipse at 50% 0%, rgba(148, 184, 232, 0.06) 0%, rgba(0, 0, 0, 0) 70%)'
    : 'radial-gradient(ellipse at 50% 0%, rgba(180, 204, 232, 0.18) 0%, rgba(242, 242, 247, 0) 72%)'

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        style={{ backgroundImage: subtleWash }}
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-40 block h-full w-full"
      />
    </>
  )
}
