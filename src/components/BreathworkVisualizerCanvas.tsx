import { useEffect, useMemo, useRef } from 'react'
import {
  computeBreathKinematics,
  getVisualizerPalette,
} from '../engine/breathVisuals'
import { computeLiveBreathCount } from '../engine/livingSoul'
import type {
  BreathVisualMode,
  LivingSoulSegmentMeta,
  PhaseCount,
  SessionPhaseKind,
} from '../types/timer'

interface ParticleSeed {
  baseAngle: number
  baseRadiusFrac: number
  driftSpeed: number
  radialSpeed: number
  dotRadius: number
  baseAlpha: number
  phaseOffset: number
}

function createParticleSeeds(count: number): ParticleSeed[] {
  const seeds: ParticleSeed[] = []
  for (let i = 0; i < count; i += 1) {
    // Deterministic golden-angle distribution for balanced zen spacing
    const u = (i + 0.5) / count
    seeds.push({
      baseAngle: i * 2.39996323,
      baseRadiusFrac: 0.48 + 0.48 * Math.sqrt(u),
      driftSpeed: 0.035 + (i % 5) * 0.012,
      radialSpeed: 0.22 + (i % 4) * 0.09,
      dotRadius: 1.6 + (i % 4) * 0.85,
      baseAlpha: 0.22 + (i % 5) * 0.08,
      phaseOffset: i * 1.13,
    })
  }
  return seeds
}

interface BreathworkVisualizerCanvasProps {
  mode: Exclude<BreathVisualMode, 'off'>
  phase: SessionPhaseKind
  phaseCount: PhaseCount
  segmentProgress: number
  totalElapsedMs: number
  livingSoulMeta?: LivingSoulSegmentMeta
  phaseDurationsSec?: number[]
  isPaused?: boolean
  onTogglePlayPause?: () => void
  size?: number
  forceDark?: boolean
}

/**
 * Organic Morphing Breathing Visualizer inspired by deepbreathingexercises.com:
 * - Layer 0: Gentle drifting ambient particles (<canvas>)
 * - Layer 1: Wide soft radial color glow halo breathing in sync with the orb
 * - Layer 2: Delicate 1px outer guide ring (1.08x orb horizon) + 360° clockwise orbiting glow dot
 * - Layer 3: Morphing organic blob (`animate-organic-blob`) scaling smoothly 0.58 <-> 1.00
 * - Layer 4: Crisp, serene white uppercase cue ("INHALE...", "HOLD", "EXHALE...") centered inside
 */
export function BreathworkVisualizerCanvas({
  mode,
  phase,
  phaseCount,
  segmentProgress,
  totalElapsedMs,
  livingSoulMeta,
  phaseDurationsSec,
  isPaused = false,
  onTogglePlayPause,
  size = 320,
}: BreathworkVisualizerCanvasProps) {
  const particleCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const palette = getVisualizerPalette(mode)
  const [r, g, b] = palette.rgb

  const kin = computeBreathKinematics(
    phase,
    phaseCount,
    segmentProgress,
    totalElapsedMs,
    livingSoulMeta,
    phaseDurationsSec,
  )

  const liveBeat = livingSoulMeta
    ? computeLiveBreathCount(segmentProgress, livingSoulMeta.targetCounts)
    : null

  const isCompact = size < 140
  const particleSeeds = useMemo(
    () => createParticleSeeds(isCompact ? 0 : 22),
    [isCompact],
  )

  // Gentle ambient particles drifting softly around the organic orb
  useEffect(() => {
    if (isCompact) return
    const canvas = particleCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const canvasSpan = Math.round(size * 1.35)
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
    const px = Math.round(canvasSpan * dpr)
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px
      canvas.height = px
    }

    ctx.save()
    ctx.scale(dpr, dpr)
    ctx.clearRect(0, 0, canvasSpan, canvasSpan)

    const cx = canvasSpan / 2
    const cy = canvasSpan / 2
    const maxR = canvasSpan * 0.48
    const tSec = totalElapsedMs / 1000

    for (const seed of particleSeeds) {
      const angle = seed.baseAngle + tSec * seed.driftSpeed
      const breathPush = 0.04 * kin.breathLevel
      const radialWave = 0.045 * Math.sin(tSec * seed.radialSpeed + seed.phaseOffset)
      const dist = maxR * (seed.baseRadiusFrac + breathPush + radialWave)
      const x = cx + Math.cos(angle) * dist
      const y = cy + Math.sin(angle) * dist
      const alpha =
        seed.baseAlpha *
        (0.75 + 0.25 * Math.sin(tSec * 0.6 + seed.phaseOffset))

      ctx.beginPath()
      ctx.arc(x, y, seed.dotRadius, 0, Math.PI * 2)
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`
      ctx.fill()
    }

    ctx.restore()
  }, [isCompact, size, totalElapsedMs, kin.breathLevel, particleSeeds, r, g, b])

  // Geometry ratios faithful to deepbreathingexercises.com:
  // - Max full-inhale orb diameter = 76% of stage
  // - Outer hairline guide ring = 1.08x max orb diameter (~82% of stage)
  // - Orb breath scale: 0.58 (fully exhaled) -> 1.00 (fully inhaled)
  const orbMaxPx = size * 0.76
  const ringPx = orbMaxPx * 1.09
  const orbScale = 0.58 + 0.42 * kin.breathLevel
  const glowScale = 0.64 + 0.36 * kin.breathLevel

  // Clockwise 360-degree orbiting dot position around the hairline guide ring
  const dotAngle = -Math.PI / 2 + kin.cycleProgress * Math.PI * 2
  const ringRadius = ringPx / 2
  const dotX = ringRadius + Math.cos(dotAngle) * ringRadius
  const dotY = ringRadius + Math.sin(dotAngle) * ringRadius
  const dotSize = isCompact ? 4 : 7

  const InteractiveTag = onTogglePlayPause ? 'button' : 'div'

  return (
    <div
      id="breathwork-visualizer-canvas"
      className="relative flex items-center justify-center select-none"
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      {/* Layer 0: Sparse Drifting Ambient Particles */}
      {!isCompact && (
        <canvas
          ref={particleCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute"
          style={{
            width: `${Math.round(size * 1.35)}px`,
            height: `${Math.round(size * 1.35)}px`,
          }}
        />
      )}

      {/* Layer 1: Wide Soft Radial Glow Wash */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute rounded-full"
        style={{
          width: `${Math.round(orbMaxPx * 1.78)}px`,
          height: `${Math.round(orbMaxPx * 1.78)}px`,
          background: `radial-gradient(circle, rgba(${r}, ${g}, ${b}, 0.42) 0%, rgba(${r}, ${g}, ${b}, 0.18) 38%, rgba(${r}, ${g}, ${b}, 0) 70%)`,
          transform: `scale(${glowScale.toFixed(4)})`,
          willChange: 'transform',
        }}
      />

      {/* Layer 2: Delicate 1px Hairline Guide Ring & Full-Cycle Orbiting Session Dot */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute rounded-full"
        style={{
          width: `${ringPx}px`,
          height: `${ringPx}px`,
          border: `1px solid rgba(${r}, ${g}, ${b}, 0.30)`,
        }}
      >
        <span
          data-session-dot="true"
          className="absolute rounded-full"
          style={{
            width: `${dotSize}px`,
            height: `${dotSize}px`,
            left: `${dotX - dotSize / 2}px`,
            top: `${dotY - dotSize / 2}px`,
            backgroundColor: palette.orbHex,
            boxShadow: `0 0 8px ${palette.orbHex}, 0 0 18px rgba(${r}, ${g}, ${b}, 0.45)`,
            opacity: 0.88,
          }}
        />
      </div>

      {/* Layer 3: Morphing Organic Breathing Blob */}
      <InteractiveTag
        {...(onTogglePlayPause
          ? {
              type: 'button' as const,
              onClick: onTogglePlayPause,
              'aria-label': isPaused
                ? 'Resume breathing session'
                : 'Pause breathing session',
            }
          : {})}
        className={`animate-organic-blob relative flex items-center justify-center focus:outline-none ${
          onTogglePlayPause ? 'cursor-pointer' : ''
        }`}
        style={{
          width: `${orbMaxPx}px`,
          height: `${orbMaxPx}px`,
          backgroundColor: palette.orbHex,
          boxShadow: `inset 0 0 42px rgba(0, 0, 0, 0.17), 0 10px 32px rgba(${r}, ${g}, ${b}, 0.22)`,
          transform: `scale(${orbScale.toFixed(4)})`,
          transition: 'background-color 450ms cubic-bezier(0.23, 1, 0.32, 1)',
        }}
      />

      {/* Layer 4: Serene Centered White Cue Overlay (unscaled so text stays steady & crisp) */}
      {!isCompact && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <h2
            className="text-2xl font-bold tracking-[0.09em] text-white uppercase drop-shadow-sm sm:text-[26px]"
            style={{ opacity: 0.94 }}
          >
            {isPaused ? 'PAUSED' : kin.orbWord}
          </h2>
          {livingSoulMeta && liveBeat && !isPaused && (
            <span className="tabular-clock mt-1 text-xs font-semibold tracking-[0.06em] text-white/80">
              {liveBeat.currentCount} / {livingSoulMeta.targetCounts}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
