import { useEffect, useRef } from 'react'
import {
  computeBreathKinematics,
  sampleCycleWave,
} from '../engine/breathVisuals'
import { computeLiveBreathCount } from '../engine/livingSoul'
import type {
  BreathVisualMode,
  LivingSoulSegmentMeta,
  PhaseCount,
  SessionPhaseKind,
} from '../types/timer'

function getPhaseAccent(phase: SessionPhaseKind, isDark: boolean): string {
  if (phase === 'interval2') return isDark ? '#30d158' : '#28a745'
  if (phase === 'interval3' || phase === 'prep')
    return isDark ? '#0a84ff' : '#007aff'
  if (phase === 'interval4') return isDark ? '#32ade6' : '#0284c7'
  return isDark ? '#f5b041' : '#c87d20'
}

function drawHeartShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(scale, scale)
  ctx.beginPath()
  ctx.moveTo(0, 12)
  ctx.bezierCurveTo(-18, -2, -22, -18, -10, -22)
  ctx.bezierCurveTo(-3, -24, 0, -17, 0, -13)
  ctx.bezierCurveTo(0, -17, 3, -24, 10, -22)
  ctx.bezierCurveTo(22, -18, 18, -2, 0, 12)
  ctx.closePath()
  ctx.restore()
}

interface BreathworkVisualizerCanvasProps {
  mode: Exclude<BreathVisualMode, 'off'>
  phase: SessionPhaseKind
  phaseCount: PhaseCount
  segmentProgress: number
  totalElapsedMs: number
  livingSoulMeta?: LivingSoulSegmentMeta
  size?: number
  forceDark?: boolean
}

export function BreathworkVisualizerCanvas({
  mode,
  phase,
  phaseCount,
  segmentProgress,
  totalElapsedMs,
  livingSoulMeta,
  size = 296,
  forceDark = false,
}: BreathworkVisualizerCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const px = Math.round(size * dpr)
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px
      canvas.height = px
    }

    const isDark =
      forceDark || document.documentElement.classList.contains('dark')
    const accent = getPhaseAccent(phase, isDark)
    const kin = computeBreathKinematics(
      phase,
      phaseCount,
      segmentProgress,
      totalElapsedMs,
    )
    const tSec = totalElapsedMs / 1000
    const clampedProg = Math.max(0, Math.min(1, segmentProgress))

    ctx.save()
    ctx.scale(dpr, dpr)
    ctx.clearRect(0, 0, size, size)

    const cx = size / 2
    const cy = size / 2
    const outerR = size * 0.455

    // Subtle outer 360-degree analog countdown track + remaining arc on every visualizer
    ctx.beginPath()
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2)
    ctx.strokeStyle = isDark
      ? 'rgba(120, 120, 128, 0.20)'
      : 'rgba(120, 120, 128, 0.14)'
    ctx.lineWidth = 4.5
    ctx.stroke()

    if (1 - clampedProg > 0.002) {
      const topA = -Math.PI / 2
      ctx.beginPath()
      ctx.arc(
        cx,
        cy,
        outerR,
        topA + clampedProg * Math.PI * 2,
        topA + Math.PI * 2,
        false,
      )
      ctx.strokeStyle = accent
      ctx.lineWidth = 4.5
      ctx.lineCap = 'round'
      ctx.stroke()
    }

    if (mode === 'heart-coherence') {
      // --- 1. HEART COHERENCE (HeartMath Wave + Coherent Torus Lotus + Heart Core) ---
      const orbCy = cy - size * 0.075
      const minR = size * 0.105
      const maxR = size * 0.255
      const coreR = minR + (maxR - minR) * kin.breathLevel

      // Soft warm rose-gold radial glow field
      const grad = ctx.createRadialGradient(
        cx,
        orbCy,
        coreR * 0.15,
        cx,
        orbCy,
        coreR * 1.48,
      )
      grad.addColorStop(
        0,
        isDark ? 'rgba(244, 114, 182, 0.34)' : 'rgba(244, 63, 94, 0.24)',
      )
      grad.addColorStop(
        0.55,
        isDark ? 'rgba(245, 176, 65, 0.18)' : 'rgba(234, 88, 12, 0.13)',
      )
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.beginPath()
      ctx.arc(cx, orbCy, coreR * 1.48, 0, Math.PI * 2)
      ctx.fillStyle = grad
      ctx.fill()

      // Coherent harmonic petals (4 petals for 4-phase, 3 or 6 for 3-phase, 6 for 1-2 phase)
      const petalCount = phaseCount === 4 ? 4 : 6
      for (let k = 0; k < petalCount; k += 1) {
        const a = (k * Math.PI * 2) / petalCount + tSec * 0.18
        const offset = coreR * 0.36 * (0.4 + 0.6 * kin.breathLevel)
        const px0 = cx + Math.cos(a) * offset
        const py0 = orbCy + Math.sin(a) * offset
        ctx.beginPath()
        ctx.arc(px0, py0, coreR * 0.62, 0, Math.PI * 2)
        const isActiveQuad = phaseCount === 4 && k === kin.phaseSlot
        ctx.strokeStyle = isActiveQuad
          ? accent
          : isDark
            ? 'rgba(251, 113, 133, 0.34)'
            : 'rgba(225, 29, 72, 0.26)'
        ctx.lineWidth = isActiveQuad ? 2.2 : 1.3
        ctx.stroke()
      }

      // Slow vagal pulse ripple rings during Hold / Exhale
      for (let rIdx = 0; rIdx < 2; rIdx += 1) {
        const pulse = ((tSec * 0.35 + rIdx * 0.5) % 1)
        ctx.beginPath()
        ctx.arc(cx, orbCy, coreR * (0.65 + pulse * 0.65), 0, Math.PI * 2)
        ctx.strokeStyle = isDark
          ? `rgba(245, 196, 105, ${(1 - pulse) * 0.32})`
          : `rgba(200, 125, 32, ${(1 - pulse) * 0.26})`
        ctx.lineWidth = 1.4
        ctx.stroke()
      }

      // Center luminous Heart emblem scaling smoothly with breath
      const heartScale = (size / 296) * (0.72 + 0.42 * kin.breathLevel)
      drawHeartShape(ctx, cx, orbCy + 5 * heartScale, heartScale)
      ctx.fillStyle = isDark
        ? 'rgba(251, 113, 133, 0.85)'
        : 'rgba(225, 29, 72, 0.82)'
      ctx.fill()

      // Bottom Live HeartMath Coherence Wave Ribbon (phase-count-aware: 1-2 sine, 3-stage, or 4-phase trapezoid)
      const waveLeft = cx - size * 0.29
      const waveW = size * 0.58
      const waveBaseY = cy + size * 0.245
      const waveAmp = size * 0.095

      // 4-phase or 3-phase subtle vertical zone dividers
      const zones = phaseCount >= 2 ? phaseCount : 2
      for (let z = 1; z < zones; z += 1) {
        const zx = waveLeft + (waveW * z) / zones
        ctx.beginPath()
        ctx.moveTo(zx, waveBaseY - waveAmp - 4)
        ctx.lineTo(zx, waveBaseY + 6)
        ctx.strokeStyle = isDark
          ? 'rgba(255,255,255,0.10)'
          : 'rgba(60,60,67,0.10)'
        ctx.lineWidth = 1
        ctx.stroke()
      }

      ctx.beginPath()
      const steps = 72
      for (let s = 0; s <= steps; s += 1) {
        const u = s / steps
        const yVal = sampleCycleWave(u, phaseCount)
        const wx = waveLeft + u * waveW
        const wy = waveBaseY - yVal * waveAmp
        if (s === 0) ctx.moveTo(wx, wy)
        else ctx.lineTo(wx, wy)
      }
      ctx.strokeStyle = isDark
        ? 'rgba(251, 113, 133, 0.48)'
        : 'rgba(225, 29, 72, 0.42)'
      ctx.lineWidth = 2.6
      ctx.lineCap = 'round'
      ctx.stroke()

      // Current cycle cursor position uNow in [0..1]
      const uNow =
        phaseCount === 1
          ? ((tSec % 10) / 10)
          : (kin.phaseSlot + clampedProg) / phaseCount
      const pacerX = waveLeft + uNow * waveW
      const pacerY = waveBaseY - sampleCycleWave(uNow, phaseCount) * waveAmp

      ctx.beginPath()
      ctx.arc(pacerX, pacerY, 7, 0, Math.PI * 2)
      ctx.fillStyle = accent
      ctx.fill()
      ctx.beginPath()
      ctx.arc(pacerX, pacerY, 3, 0, Math.PI * 2)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
    } else if (mode === 'fibonacci') {
      // --- 2. FIBONACCI GOLDEN-ANGLE (137.50776°) PHYLLOTAXIS SPIRAL ---
      const N = 164
      const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)) // ~2.39996323 rad (137.50776 deg)
      const maxSpread = outerR * (0.34 + 0.54 * kin.breathLevel)
      // Gentle golden swirl rotation coupled to breath expansion
      const globalSpin =
        tSec * 0.16 + (1 - kin.breathLevel) * 0.55

      // Subtle 4-quadrant sacred golden square during 4-phase meditations
      if (phaseCount === 4) {
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(globalSpin * 0.25)
        const sq = maxSpread * 0.78
        ctx.strokeStyle = isDark
          ? 'rgba(245, 196, 105, 0.16)'
          : 'rgba(200, 125, 32, 0.15)'
        ctx.lineWidth = 1.2
        ctx.strokeRect(-sq, -sq, sq * 2, sq * 2)
        ctx.restore()
      }

      // Draw 13-arm Fibonacci parastichy connecting curves for silky geometric flow
      const armStep = 13
      ctx.lineWidth = 1.05
      for (let arm = 0; arm < armStep; arm += 1) {
        ctx.beginPath()
        let started = false
        for (let i = arm + 1; i <= N; i += armStep) {
          const norm = Math.sqrt(i / N)
          const twist = (1 - kin.breathLevel) * (1 - norm) * 1.35
          const theta = i * GOLDEN_ANGLE + globalSpin + twist
          const rad = norm * maxSpread
          const sx = cx + Math.cos(theta) * rad
          const sy = cy + Math.sin(theta) * rad
          if (!started) {
            ctx.moveTo(sx, sy)
            started = true
          } else {
            ctx.lineTo(sx, sy)
          }
        }
        ctx.strokeStyle = isDark
          ? 'rgba(245, 196, 105, 0.16)'
          : 'rgba(200, 125, 32, 0.15)'
        ctx.stroke()
      }

      // Draw all 164 Fibonacci golden-ratio seeds
      const palette4 = isDark
        ? ['#f5b041', '#30d158', '#0a84ff', '#32ade6']
        : ['#c87d20', '#28a745', '#007aff', '#0284c7']

      for (let i = 1; i <= N; i += 1) {
        const norm = Math.sqrt(i / N)
        const twist = (1 - kin.breathLevel) * (1 - norm) * 1.35
        const theta = i * GOLDEN_ANGLE + globalSpin + twist
        const rad = norm * maxSpread
        const sx = cx + Math.cos(theta) * rad
        const sy = cy + Math.sin(theta) * rad
        const dotR = (1.3 + norm * 2.7) * (0.78 + 0.3 * kin.breathLevel)

        ctx.beginPath()
        ctx.arc(sx, sy, dotR, 0, Math.PI * 2)
        if (phaseCount === 4) {
          // Highlight the active phase's Fibonacci spiral family
          const matchSlot = i % 4 === kin.phaseSlot
          ctx.fillStyle = matchSlot
            ? palette4[kin.phaseSlot]
            : isDark
              ? 'rgba(245, 215, 150, 0.42)'
              : 'rgba(180, 120, 40, 0.38)'
        } else {
          ctx.fillStyle =
            i % 5 === 0
              ? accent
              : isDark
                ? `rgba(250, 214, 145, ${0.35 + 0.55 * norm})`
                : `rgba(195, 122, 28, ${0.35 + 0.55 * norm})`
        }
        ctx.fill()
      }
    } else {
      // --- 3. PHASE GEOMETRY ORBIT (4-Side Box for 4 Phases, Triangle for 3, Vagal Pill for 1-2) ---
      if (phaseCount === 4) {
        const half = outerR * 0.58
        const left = cx - half
        const top = cy - half
        const side = half * 2
        const sideColors = isDark
          ? ['#f5b041', '#30d158', '#0a84ff', '#32ade6']
          : ['#c87d20', '#28a745', '#007aff', '#0284c7']

        // Inner breathing square
        const innerHalf = half * (0.38 + 0.52 * kin.breathLevel)
        ctx.beginPath()
        ctx.roundRect(
          cx - innerHalf,
          cy - innerHalf,
          innerHalf * 2,
          innerHalf * 2,
          14,
        )
        ctx.fillStyle = isDark
          ? 'rgba(245, 176, 65, 0.12)'
          : 'rgba(200, 125, 32, 0.10)'
        ctx.fill()

        // 4 color-coded box sides: 0=Left(Up), 1=Top(Right), 2=Right(Down), 3=Bottom(Left)
        const corners = [
          [left, top + side], // bottom-left
          [left, top], // top-left
          [left + side, top], // top-right
          [left + side, top + side], // bottom-right
        ]
        for (let s = 0; s < 4; s += 1) {
          const [x0, y0] = corners[s]
          const [x1, y1] = corners[(s + 1) % 4]
          ctx.beginPath()
          ctx.moveTo(x0, y0)
          ctx.lineTo(x1, y1)
          ctx.strokeStyle =
            s === kin.phaseSlot
              ? sideColors[s]
              : isDark
                ? 'rgba(255,255,255,0.18)'
                : 'rgba(60,60,67,0.18)'
          ctx.lineWidth = s === kin.phaseSlot ? 6 : 3
          ctx.lineCap = 'round'
          ctx.stroke()
        }

        // Moving pacer orb along the active side of the 4-phase box
        const [sx0, sy0] = corners[kin.phaseSlot]
        const [sx1, sy1] = corners[(kin.phaseSlot + 1) % 4]
        const orbX = sx0 + (sx1 - sx0) * clampedProg
        const orbY = sy0 + (sy1 - sy0) * clampedProg

        ctx.beginPath()
        ctx.arc(orbX, orbY, 9, 0, Math.PI * 2)
        ctx.fillStyle = sideColors[kin.phaseSlot]
        ctx.fill()
        ctx.beginPath()
        ctx.arc(orbX, orbY, 3.6, 0, Math.PI * 2)
        ctx.fillStyle = '#ffffff'
        ctx.fill()
      } else if (phaseCount === 3) {
        // 3-Side Equilateral Triangle for 3-Phase Breathwork (Anulom-Vilom)
        const triR = outerR * 0.68
        const pts = [
          [cx - triR * 0.866, cy + triR * 0.5], // bottom-left
          [cx, cy - triR * 0.88], // apex
          [cx + triR * 0.866, cy + triR * 0.5], // bottom-right
        ]
        const triColors = isDark
          ? ['#f5b041', '#30d158', '#0a84ff']
          : ['#c87d20', '#28a745', '#007aff']

        for (let s = 0; s < 3; s += 1) {
          const [x0, y0] = pts[s]
          const [x1, y1] = pts[(s + 1) % 3]
          ctx.beginPath()
          ctx.moveTo(x0, y0)
          ctx.lineTo(x1, y1)
          ctx.strokeStyle =
            s === kin.phaseSlot
              ? triColors[s]
              : isDark
                ? 'rgba(255,255,255,0.18)'
                : 'rgba(60,60,67,0.18)'
          ctx.lineWidth = s === kin.phaseSlot ? 6 : 3
          ctx.lineCap = 'round'
          ctx.stroke()
        }

        const [sx0, sy0] = pts[kin.phaseSlot]
        const [sx1, sy1] = pts[(kin.phaseSlot + 1) % 3]
        const orbX = sx0 + (sx1 - sx0) * clampedProg
        const orbY = sy0 + (sy1 - sy0) * clampedProg

        ctx.beginPath()
        ctx.arc(orbX, orbY, 9, 0, Math.PI * 2)
        ctx.fillStyle = triColors[kin.phaseSlot]
        ctx.fill()
        ctx.beginPath()
        ctx.arc(orbX, orbY, 3.6, 0, Math.PI * 2)
        ctx.fillStyle = '#ffffff'
        ctx.fill()
      } else {
        // 1-2 Phase Smooth Vertical Vagal Pacer Column
        const trackH = outerR * 1.18
        const topY = cy - trackH / 2
        const botY = cy + trackH / 2

        ctx.beginPath()
        ctx.moveTo(cx, botY)
        ctx.lineTo(cx, topY)
        ctx.strokeStyle = isDark
          ? 'rgba(255,255,255,0.18)'
          : 'rgba(60,60,67,0.16)'
        ctx.lineWidth = 8
        ctx.lineCap = 'round'
        ctx.stroke()

        const orbY = botY - kin.breathLevel * trackH
        ctx.beginPath()
        ctx.moveTo(cx, botY)
        ctx.lineTo(cx, orbY)
        ctx.strokeStyle = accent
        ctx.lineWidth = 8
        ctx.lineCap = 'round'
        ctx.stroke()

        ctx.beginPath()
        ctx.arc(cx, orbY, 14 + 8 * kin.breathLevel, 0, Math.PI * 2)
        ctx.fillStyle = accent
        ctx.fill()
        ctx.beginPath()
        ctx.arc(cx, orbY, 4.5, 0, Math.PI * 2)
        ctx.fillStyle = '#ffffff'
        ctx.fill()
      }
    }

    if (mode === 'living-soul') {
      const amberCol = isDark ? '#f5b041' : '#c87d20'
      const emeraldCol = isDark ? '#30d158' : '#16a34a'
      const cyanCol = isDark ? '#32ade6' : '#0284c7'

      // Resolve Living Soul counts (or 4:8 1:2 fallback if selected on a standard timer)
      let inCounts = 4
      let outCounts = 8
      let isExhale = false
      let localProg = clampedProg
      if (livingSoulMeta) {
        inCounts = livingSoulMeta.inhaleCounts
        outCounts = livingSoulMeta.exhaleCounts
        isExhale = livingSoulMeta.direction === 'exhale'
        localProg = clampedProg
      } else {
        const cycleSec = tSec % 12
        isExhale = cycleSec >= 4
        localProg = isExhale ? (cycleSec - 4) / 8 : cycleSec / 4
      }

      const targetCounts = isExhale ? outCounts : inCounts
      const liveBeat = computeLiveBreathCount(localProg, targetCounts)
      const orbLevel = isExhale
        ? 0.5 + 0.5 * Math.cos(Math.PI * localProg)
        : 0.5 - 0.5 * Math.cos(Math.PI * localProg)

      const isFull = size >= 140
      const orbCy = isFull ? cy - size * 0.08 : cy
      const ringR = isFull ? size * 0.268 : size * 0.34

      // 1. Proportional Inhale : Exhale Dual-Arc Ring (1/3 Inhale : 2/3 Exhale for 1:2)
      const totalCounts = Math.max(2, inCounts + outCounts)
      const inShare = inCounts / totalCounts
      const topA = -Math.PI / 2
      const splitA = topA + inShare * Math.PI * 2
      const endA = topA + Math.PI * 2
      const gap = 0.035

      // Base Inhale & Exhale background tracks
      ctx.lineCap = 'round'
      ctx.lineWidth = isFull ? 6.5 : 3.5
      ctx.beginPath()
      ctx.arc(cx, orbCy, ringR, topA + gap, splitA - gap)
      ctx.strokeStyle = isDark
        ? 'rgba(245, 176, 65, 0.22)'
        : 'rgba(200, 125, 32, 0.18)'
      ctx.stroke()

      ctx.beginPath()
      ctx.arc(cx, orbCy, ringR, splitA + gap, endA - gap)
      ctx.strokeStyle = isDark
        ? 'rgba(48, 209, 88, 0.22)'
        : 'rgba(22, 163, 74, 0.18)'
      ctx.stroke()

      // Active filled Dual-Arc sweep
      const currentCycleShare = isExhale
        ? inShare + (1 - inShare) * localProg
        : inShare * localProg
      const currentAngle = topA + currentCycleShare * Math.PI * 2

      // Filled Inhale arc
      const inFillEnd = isExhale ? splitA - gap : Math.max(topA + gap, currentAngle)
      if (inFillEnd > topA + gap + 0.01) {
        ctx.beginPath()
        ctx.arc(cx, orbCy, ringR, topA + gap, Math.min(splitA - gap, inFillEnd))
        ctx.strokeStyle = amberCol
        ctx.stroke()
      }

      // Filled Exhale arc
      if (isExhale && currentAngle > splitA + gap + 0.01) {
        ctx.beginPath()
        ctx.arc(cx, orbCy, ringR, splitA + gap, Math.min(endA - gap, currentAngle))
        ctx.strokeStyle = emeraldCol
        ctx.stroke()
      }

      // Subtle count tick marks around the dual-arc ring
      if (isFull && totalCounts <= 30) {
        const completedTotalCounts = isExhale
          ? inCounts + liveBeat.currentCount - 1
          : liveBeat.currentCount - 1
        for (let c = 0; c < totalCounts; c += 1) {
          const tickA = topA + (c / totalCounts) * Math.PI * 2
          const rIn = ringR + 6
          const rOut = ringR + (c === 0 || c === inCounts ? 11.5 : 8.8)
          ctx.beginPath()
          ctx.moveTo(cx + Math.cos(tickA) * rIn, orbCy + Math.sin(tickA) * rIn)
          ctx.lineTo(cx + Math.cos(tickA) * rOut, orbCy + Math.sin(tickA) * rOut)
          const lit = c <= completedTotalCounts
          ctx.strokeStyle = lit
            ? c < inCounts
              ? amberCol
              : emeraldCol
            : isDark
              ? 'rgba(255,255,255,0.18)'
              : 'rgba(60,60,67,0.18)'
          ctx.lineWidth = c === 0 || c === inCounts ? 2.2 : 1.4
          ctx.stroke()
        }
      }

      // Sweeping Pacer Bead along the Dual-Arc Ring
      const beadX = cx + Math.cos(currentAngle) * ringR
      const beadY = orbCy + Math.sin(currentAngle) * ringR
      const activeTone =
        livingSoulMeta?.stage === 'rest'
          ? cyanCol
          : isExhale
            ? emeraldCol
            : amberCol

      ctx.beginPath()
      ctx.arc(beadX, beadY, isFull ? 6.5 : 3.5, 0, Math.PI * 2)
      ctx.fillStyle = activeTone
      ctx.fill()
      ctx.beginPath()
      ctx.arc(beadX, beadY, isFull ? 2.6 : 1.5, 0, Math.PI * 2)
      ctx.fillStyle = '#ffffff'
      ctx.fill()

      // 2. Luminous Breathing Soul Orb + Intra-Beat Pulse
      const beatPulse = Math.sin(Math.PI * liveBeat.intraCountProgress)
      const auraR = ringR * (0.48 + 0.42 * orbLevel + 0.04 * beatPulse)
      const auraGrad = ctx.createRadialGradient(cx, orbCy, 2, cx, orbCy, auraR)
      if (livingSoulMeta?.stage === 'rest') {
        auraGrad.addColorStop(0, 'rgba(50, 173, 230, 0.50)')
        auraGrad.addColorStop(0.65, 'rgba(56, 189, 248, 0.18)')
        auraGrad.addColorStop(1, 'rgba(56, 189, 248, 0.0)')
      } else if (isExhale) {
        auraGrad.addColorStop(0, 'rgba(48, 209, 88, 0.46)')
        auraGrad.addColorStop(0.65, 'rgba(20, 184, 166, 0.18)')
        auraGrad.addColorStop(1, 'rgba(20, 184, 166, 0.0)')
      } else {
        auraGrad.addColorStop(0, 'rgba(245, 176, 65, 0.52)')
        auraGrad.addColorStop(0.65, 'rgba(251, 146, 60, 0.20)')
        auraGrad.addColorStop(1, 'rgba(245, 176, 65, 0.0)')
      }
      ctx.beginPath()
      ctx.arc(cx, orbCy, auraR, 0, Math.PI * 2)
      ctx.fillStyle = auraGrad
      ctx.fill()

      const coreR = ringR * (0.34 + 0.36 * orbLevel)
      ctx.beginPath()
      ctx.arc(cx, orbCy, coreR, 0, Math.PI * 2)
      ctx.fillStyle = isDark
        ? 'rgba(24, 24, 28, 0.72)'
        : 'rgba(255, 255, 255, 0.84)'
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = activeTone
      ctx.stroke()

      // Live Count Number inside the Soul Orb
      if (isFull) {
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = isDark ? '#ffffff' : '#1c1c1e'
        ctx.font = `700 ${Math.round(size * 0.12)}px -apple-system, BlinkMacSystemFont, "SF Pro Rounded", sans-serif`
        ctx.fillText(String(liveBeat.currentCount), cx, orbCy - size * 0.015)

        ctx.fillStyle = activeTone
        ctx.font = `600 ${Math.round(size * 0.039)}px -apple-system, BlinkMacSystemFont, sans-serif`
        ctx.fillText(
          `of ${targetCounts} · ${isExhale ? 'OUT' : 'IN'}`,
          cx,
          orbCy + size * 0.062,
        )
      }

      // 3. Symmetric 1 -> Peak -> 1 Living Pyramid & Cleansing/Rest Beads along Lower Arc
      if (isFull) {
        const peak = livingSoulMeta?.peakCount ?? 7
        const numCols = peak * 2
        const pyrW = size * 0.56
        const pyrMaxH = size * 0.125
        const pyrBaseY = cy + size * 0.335
        const colStep = pyrW / numCols
        const barW = Math.max(3, colStep * 0.66)
        const startX = cx - pyrW / 2

        const stage = livingSoulMeta?.stage ?? 'ascending'
        const activeCol =
          stage === 'ascending'
            ? (livingSoulMeta?.stepIndexInStage ?? 1) - 1
            : stage === 'descending'
              ? peak + (livingSoulMeta?.stepIndexInStage ?? 1) - 1
              : -1

        for (let i = 0; i < numCols; i += 1) {
          const rung = i < peak ? i + 1 : numCols - i
          const barH = Math.max(5, (rung / peak) * pyrMaxH)
          const bx = startX + i * colStep + (colStep - barW) / 2
          const by = pyrBaseY - barH

          const isPast =
            stage === 'rest' ||
            (activeCol >= 0 && i < activeCol)
          const isActiveBar = i === activeCol

          // Base column silhouette
          ctx.fillStyle = isPast
            ? i < peak
              ? isDark
                ? 'rgba(245, 176, 65, 0.52)'
                : 'rgba(200, 125, 32, 0.45)'
              : isDark
                ? 'rgba(48, 209, 88, 0.52)'
                : 'rgba(22, 163, 74, 0.45)'
            : isDark
              ? 'rgba(255, 255, 255, 0.13)'
              : 'rgba(60, 60, 67, 0.12)'

          ctx.beginPath()
          ctx.roundRect(bx, by, barW, barH, 2)
          ctx.fill()

          if (isActiveBar) {
            const fillH = Math.max(3, barH * (0.2 + 0.8 * orbLevel))
            ctx.fillStyle = isExhale ? emeraldCol : amberCol
            ctx.beginPath()
            ctx.roundRect(bx, pyrBaseY - fillH, barW, fillH, 2)
            ctx.fill()

            // Glowing beacon dot above active pyramid rung
            ctx.beginPath()
            ctx.arc(bx + barW / 2, by - 5, 2.6, 0, Math.PI * 2)
            ctx.fillStyle = isExhale ? emeraldCol : amberCol
            ctx.fill()
          }
        }

        // Cleansing or Rest breath beads row beneath pyramid
        if (stage === 'cleansing' || stage === 'rest') {
          const totalDots = livingSoulMeta?.totalStepsInStage ?? (stage === 'cleansing' ? 3 : 10)
          const curDot = livingSoulMeta?.stepIndexInStage ?? 1
          const dotSpan = Math.min(pyrW, totalDots * 14)
          const dotStart = cx - dotSpan / 2
          const dotY = pyrBaseY + 10
          for (let d = 0; d < totalDots; d += 1) {
            const dx =
              totalDots === 1
                ? cx
                : dotStart + (d / (totalDots - 1)) * dotSpan
            const done = d + 1 < curDot
            const current = d + 1 === curDot
            ctx.beginPath()
            ctx.arc(dx, dotY, current ? 3.8 : 2.5, 0, Math.PI * 2)
            ctx.fillStyle = current
              ? stage === 'cleansing'
                ? amberCol
                : cyanCol
              : done
                ? stage === 'cleansing'
                  ? 'rgba(245, 176, 65, 0.65)'
                  : 'rgba(50, 173, 230, 0.65)'
                : isDark
                  ? 'rgba(255,255,255,0.18)'
                  : 'rgba(60,60,67,0.18)'
            ctx.fill()
          }
        }
      }
    }

    ctx.restore()
  }, [
    mode,
    phase,
    phaseCount,
    segmentProgress,
    totalElapsedMs,
    livingSoulMeta,
    size,
    forceDark,
  ])

  return (
    <canvas
      id="breathwork-visualizer-canvas"
      ref={canvasRef}
      width={size}
      height={size}
      style={{ width: `${size}px`, height: `${size}px` }}
      className="select-none"
    />
  )
}
