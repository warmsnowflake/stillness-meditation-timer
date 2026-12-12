import { useEffect, useRef } from 'react'
import type { ConcreteSeason } from '../engine/seasons'

interface SeasonalBackdropProps {
  season: ConcreteSeason | null
  isDark: boolean
}

interface Particle {
  x: number
  y: number
  radius: number
  speedY: number
  speedX: number
  swayAmp: number
  swayFreq: number
  phase: number
  rotation: number
  rotSpeed: number
  opacity: number
  tintIndex: number
  layer: number
}

function createParticle(
  width: number,
  height: number,
  season: ConcreteSeason,
  randomY = true,
): Particle {
  const layer = Math.random()
  const y = randomY ? Math.random() * height : -18 - Math.random() * 40
  const x = Math.random() * width

  if (season === 'winter') {
    const radius = 1.6 + layer * 4.2
    return {
      x,
      y,
      radius,
      speedY: 0.38 + layer * 0.95,
      speedX: -0.15 + Math.random() * 0.3,
      swayAmp: 0.35 + layer * 0.75,
      swayFreq: 0.008 + Math.random() * 0.012,
      phase: Math.random() * Math.PI * 2,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.012,
      opacity: 0.38 + layer * 0.52,
      tintIndex: 0,
      layer,
    }
  }

  if (season === 'spring') {
    return {
      x,
      y,
      radius: 3.5 + layer * 3.8,
      speedY: 0.45 + layer * 0.75,
      speedX: 0.22 + Math.random() * 0.35,
      swayAmp: 0.6 + layer * 0.9,
      swayFreq: 0.01 + Math.random() * 0.014,
      phase: Math.random() * Math.PI * 2,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.028,
      opacity: 0.42 + layer * 0.42,
      tintIndex: Math.floor(Math.random() * 3),
      layer,
    }
  }

  if (season === 'summer') {
    return {
      x,
      y: randomY ? Math.random() * height : height + 12,
      radius: 1.8 + layer * 2.8,
      speedY: -(0.18 + layer * 0.42),
      speedX: (Math.random() - 0.5) * 0.28,
      swayAmp: 0.4 + layer * 0.6,
      swayFreq: 0.014 + Math.random() * 0.02,
      phase: Math.random() * Math.PI * 2,
      rotation: 0,
      rotSpeed: 0,
      opacity: 0.3 + layer * 0.55,
      tintIndex: Math.floor(Math.random() * 2),
      layer,
    }
  }

  // Autumn leaves
  return {
    x,
    y,
    radius: 4.5 + layer * 4.5,
    speedY: 0.5 + layer * 0.85,
    speedX: 0.15 + Math.random() * 0.4,
    swayAmp: 0.8 + layer * 1.1,
    swayFreq: 0.009 + Math.random() * 0.013,
    phase: Math.random() * Math.PI * 2,
    rotation: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.03,
    opacity: 0.45 + layer * 0.42,
    tintIndex: Math.floor(Math.random() * 3),
    layer,
  }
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

    const count =
      season === 'winter'
        ? Math.min(95, Math.max(48, Math.floor(width / 9)))
        : season === 'summer'
          ? 42
          : 46

    const particles: Particle[] = Array.from({ length: count }, () =>
      createParticle(width, height, season, true),
    )

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches

    let rafId = 0
    let tickCount = 0

    const drawSnowCrystal = (p: Particle) => {
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rotation)

      // Soft frosty halo so snowflakes stand out cleanly in both light & dark modes
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, p.radius * 1.6)
      if (isDark) {
        grad.addColorStop(0, `rgba(255, 255, 255, ${p.opacity})`)
        grad.addColorStop(0.55, `rgba(218, 235, 255, ${p.opacity * 0.55})`)
        grad.addColorStop(1, 'rgba(186, 218, 255, 0)')
      } else {
        grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, p.opacity + 0.18)})`)
        grad.addColorStop(0.6, `rgba(148, 179, 214, ${p.opacity * 0.48})`)
        grad.addColorStop(1, 'rgba(148, 179, 214, 0)')
      }

      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(0, 0, p.radius * 1.6, 0, Math.PI * 2)
      ctx.fill()

      // Delicate 6-spoke crystal arms on foreground flakes
      if (p.radius > 4.1) {
        ctx.strokeStyle = isDark
          ? `rgba(255, 255, 255, ${p.opacity * 0.72})`
          : `rgba(255, 255, 255, ${Math.min(1, p.opacity * 0.9)})`
        ctx.lineWidth = 0.9
        for (let arm = 0; arm < 3; arm += 1) {
          const angle = (arm * Math.PI) / 3
          const r = p.radius * 1.05
          ctx.beginPath()
          ctx.moveTo(-Math.cos(angle) * r, -Math.sin(angle) * r)
          ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r)
          ctx.stroke()
        }
      }
      ctx.restore()
    }

    const drawPetalOrLeaf = (p: Particle, colors: string[]) => {
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rotation)
      ctx.globalAlpha = p.opacity
      ctx.fillStyle = colors[p.tintIndex % colors.length]
      ctx.beginPath()
      const r = p.radius
      ctx.moveTo(0, -r)
      ctx.bezierCurveTo(r * 0.85, -r * 0.5, r * 0.85, r * 0.6, 0, r)
      ctx.bezierCurveTo(-r * 0.85, r * 0.6, -r * 0.85, -r * 0.5, 0, -r)
      ctx.fill()
      ctx.restore()
    }

    const drawFirefly = (p: Particle) => {
      const pulse = 0.45 + 0.55 * Math.sin(p.phase + tickCount * 0.03)
      const alpha = p.opacity * pulse
      const r = p.radius * 2.6
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
      const core = p.tintIndex === 0 ? '253, 224, 71' : '245, 158, 11'
      grad.addColorStop(0, `rgba(${core}, ${alpha})`)
      grad.addColorStop(0.45, `rgba(${core}, ${alpha * 0.45})`)
      grad.addColorStop(1, `rgba(${core}, 0)`)
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
      ctx.fill()
    }

    const springColors = isDark
      ? ['#fbcfe8', '#f9a8d4', '#fce7f3']
      : ['#f472b6', '#fb7185', '#f9a8d4']
    const autumnColors = isDark
      ? ['#f59e0b', '#ea580c', '#d97706']
      : ['#d97706', '#c2410c', '#b45309']

    const renderFrame = () => {
      tickCount += 1
      ctx.clearRect(0, 0, width, height)

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i]
        if (!reducedMotion) {
          p.phase += p.swayFreq
          p.x += p.speedX + Math.sin(p.phase) * p.swayAmp
          p.y += p.speedY
          p.rotation += p.rotSpeed

          if (season === 'summer') {
            if (p.y < -20) {
              particles[i] = createParticle(width, height, season, false)
            }
          } else if (p.y > height + 24) {
            particles[i] = createParticle(width, height, season, false)
          }

          if (p.x > width + 24) p.x = -20
          else if (p.x < -24) p.x = width + 20
        }

        if (season === 'winter') drawSnowCrystal(p)
        else if (season === 'spring') drawPetalOrLeaf(p, springColors)
        else if (season === 'summer') drawFirefly(p)
        else drawPetalOrLeaf(p, autumnColors)
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(renderFrame)
      }
    }

    renderFrame()
    window.addEventListener('resize', resize)
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
    }
  }, [season, isDark])

  if (!season) return null

  const atmosphereGradient =
    season === 'winter'
      ? isDark
        ? 'linear-gradient(180deg, #071120 0%, #0d1829 55%, #090d16 100%)'
        : 'linear-gradient(180deg, #d7e5f5 0%, #e7eff9 52%, #f1f5fa 100%)'
      : season === 'spring'
        ? isDark
          ? 'linear-gradient(180deg, #16111c 0%, #10141d 100%)'
          : 'linear-gradient(180deg, #faeef4 0%, #f3f5fa 100%)'
        : season === 'summer'
          ? isDark
            ? 'linear-gradient(180deg, #0b1512 0%, #11151c 100%)'
            : 'linear-gradient(180deg, #f6f3e4 0%, #f2f5f7 100%)'
          : isDark
            ? 'linear-gradient(180deg, #1b120c 0%, #111216 100%)'
            : 'linear-gradient(180deg, #f7ece0 0%, #f4f3f6 100%)'

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden transition-colors duration-500"
      style={{ background: atmosphereGradient }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  )
}
