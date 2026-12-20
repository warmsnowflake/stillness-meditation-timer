import type {
  BreathVisualMode,
  PhaseCount,
  SessionPhaseKind,
} from '../types/timer'

export interface BreathVisualOption {
  id: BreathVisualMode
  label: string
  shortLabel: string
  subtitle: string
}

export const BREATH_VISUAL_CATALOG: BreathVisualOption[] = [
  {
    id: 'off',
    label: 'Classic Countdown Ring',
    shortLabel: 'Dial Only',
    subtitle: 'Minimalist analog countdown circle',
  },
  {
    id: 'living-soul',
    label: 'Living Soul 1:2 Pyramid',
    shortLabel: 'Living Soul',
    subtitle: '1:2 inhale/exhale dual-arc orb, live beat counter & 1→7→1 pyramid',
  },
  {
    id: 'heart-coherence',
    label: 'Heart Coherence (HeartMath)',
    shortLabel: 'Heart Coherence',
    subtitle: 'Smooth coherence pacer wave & heart bloom to slow heart rate',
  },
  {
    id: 'fibonacci',
    label: 'Fibonacci Golden Spiral',
    shortLabel: 'Fibonacci',
    subtitle: '137.5° golden-ratio phyllotaxis bloom synced to every phase',
  },
  {
    id: 'phase-orbit',
    label: 'Phase Geometry (4-Box / Orbit)',
    shortLabel: 'Phase Orbit',
    subtitle: '4-side sacred square for 4 phases, triangle for 3, wave for 1–2',
  },
]

export interface BreathPhaseKinematics {
  /** 0.0 (fully contracted/exhaled) .. 1.0 (fully expanded/inhaled) */
  breathLevel: number
  /** 0-based active phase index within cycle (0..phaseCount-1) */
  phaseSlot: number
  /** Human cue tailored to phase count (e.g. Inhale, Hold, Exhale, Rest) */
  cueLabel: string
}

/**
 * Computes phase-aware breath level [0..1] and somatic cue so 4-phase, 3-phase,
 * 2-phase, and 1-phase meditations each drive a matching multi-phase visualization.
 */
export function computeBreathKinematics(
  phase: SessionPhaseKind,
  phaseCount: PhaseCount,
  segmentProgress: number,
  totalElapsedMs: number,
): BreathPhaseKinematics {
  const p = Math.max(0, Math.min(1, segmentProgress))
  const smoothRise = 0.5 - 0.5 * Math.cos(Math.PI * p)
  const smoothFall = 0.5 + 0.5 * Math.cos(Math.PI * p)

  if (phase === 'prep') {
    return {
      breathLevel: 0.25 + 0.15 * Math.sin((totalElapsedMs / 1000) * 1.2),
      phaseSlot: 0,
      cueLabel: 'Settle & Center',
    }
  }

  if (phase === 'cooldown') {
    return {
      breathLevel: 0.2 + 0.12 * Math.sin((totalElapsedMs / 1000) * 0.9),
      phaseSlot: 0,
      cueLabel: 'Rest in Stillness',
    }
  }

  if (phaseCount === 4) {
    if (phase === 'interval1') {
      return { breathLevel: smoothRise, phaseSlot: 0, cueLabel: 'Inhale · Expand' }
    }
    if (phase === 'interval2') {
      return { breathLevel: 1.0, phaseSlot: 1, cueLabel: 'Hold · Coherence' }
    }
    if (phase === 'interval3') {
      return { breathLevel: smoothFall, phaseSlot: 2, cueLabel: 'Exhale · Slow Down' }
    }
    return { breathLevel: 0.0, phaseSlot: 3, cueLabel: 'Hold · Deep Rest' }
  }

  if (phaseCount === 3) {
    if (phase === 'interval1') {
      return { breathLevel: smoothRise, phaseSlot: 0, cueLabel: 'Inhale · Rise' }
    }
    if (phase === 'interval2') {
      return { breathLevel: 1.0, phaseSlot: 1, cueLabel: 'Hold · Stillness' }
    }
    return { breathLevel: smoothFall, phaseSlot: 2, cueLabel: 'Exhale · Release' }
  }

  if (phaseCount === 2) {
    if (phase === 'interval1') {
      return { breathLevel: smoothRise, phaseSlot: 0, cueLabel: 'Breathe In · Coherence' }
    }
    return { breathLevel: smoothFall, phaseSlot: 1, cueLabel: 'Breathe Out · Slow Pulse' }
  }

  // 1-Phase Visualization: Continuous 0.1 Hz (5s inhale / 5s exhale = 6 breaths/min) HeartMath pacer
  const cycleSec = (totalElapsedMs / 1000) % 10
  const inInhale = cycleSec < 5
  const subP = inInhale ? cycleSec / 5 : (cycleSec - 5) / 5
  const level = inInhale
    ? 0.5 - 0.5 * Math.cos(Math.PI * subP)
    : 0.5 + 0.5 * Math.cos(Math.PI * subP)
  return {
    breathLevel: level,
    phaseSlot: 0,
    cueLabel: inInhale ? 'Heart Inhale (5s)' : 'Slow Exhale (5s)',
  }
}

export function sampleCycleWave(uRaw: number, phaseCount: PhaseCount): number {
  const u = ((uRaw % 1) + 1) % 1
  if (phaseCount === 4) {
    const seg = u * 4
    if (seg < 1) return 0.5 - 0.5 * Math.cos(Math.PI * seg)
    if (seg < 2) return 1.0
    if (seg < 3) return 0.5 + 0.5 * Math.cos(Math.PI * (seg - 2))
    return 0.0
  }
  if (phaseCount === 3) {
    const seg = u * 3
    if (seg < 1) return 0.5 - 0.5 * Math.cos(Math.PI * seg)
    if (seg < 2) return 1.0
    return 0.5 + 0.5 * Math.cos(Math.PI * (seg - 2))
  }
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * u)
}
