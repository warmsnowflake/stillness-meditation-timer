import type {
  BreathVisualMode,
  LivingSoulSegmentMeta,
  PhaseCount,
  SessionPhaseKind,
} from '../types/timer'

export interface BreathVisualOption {
  id: BreathVisualMode
  label: string
  shortLabel: string
  subtitle: string
  swatchHex: string
}

export interface VisualizerColorPalette {
  orbHex: string
  rgb: [number, number, number]
  lightBgHex: string
  darkBgHex: string
}

export const BREATH_VISUAL_CATALOG: BreathVisualOption[] = [
  {
    id: 'off',
    label: 'Classic Countdown Ring',
    shortLabel: 'Dial Only',
    subtitle: 'Minimalist analog countdown circle',
    swatchHex: '#8e8e93',
  },
  {
    id: 'living-soul',
    label: 'Warm Coral Organic Orb',
    shortLabel: 'Coral Orb',
    subtitle: 'Morphing organic breath orb with soft rose glow & orbiting cycle dot',
    swatchHex: '#de2b1f',
  },
  {
    id: 'heart-coherence',
    label: 'Coherent Emerald Orb',
    shortLabel: 'Coherent Green',
    subtitle: 'Heart-coherence emerald organic orb to gently slow heart rate',
    swatchHex: '#059669',
  },
  {
    id: 'phase-orbit',
    label: 'Ocean Sigh Orb',
    shortLabel: 'Ocean Blue',
    subtitle: 'Calming ocean-sky organic orb for box breathing & vagal sigh',
    swatchHex: '#0284c7',
  },
  {
    id: 'fibonacci',
    label: 'Golden Belly Orb',
    shortLabel: 'Amber Gold',
    subtitle: 'Warm solar-amber organic orb for deep diaphragmatic stillness',
    swatchHex: '#d97706',
  },
]

export function getVisualizerPalette(
  mode: Exclude<BreathVisualMode, 'off'>,
): VisualizerColorPalette {
  switch (mode) {
    case 'heart-coherence':
      return {
        orbHex: '#059669',
        rgb: [5, 150, 105],
        lightBgHex: '#eef8f3',
        darkBgHex: '#0d1914',
      }
    case 'phase-orbit':
      return {
        orbHex: '#0284c7',
        rgb: [2, 132, 199],
        lightBgHex: '#edf6fc',
        darkBgHex: '#0c161e',
      }
    case 'fibonacci':
      return {
        orbHex: '#d97706',
        rgb: [217, 119, 6],
        lightBgHex: '#fcf5ea',
        darkBgHex: '#19130c',
      }
    case 'living-soul':
    default:
      return {
        orbHex: '#de2b1f',
        rgb: [222, 43, 31],
        lightBgHex: '#fbeae8',
        darkBgHex: '#19100f',
      }
  }
}

export interface BreathPhaseKinematics {
  /** 0.0 (contracted / exhaled) .. 1.0 (expanded / inhaled) */
  breathLevel: number
  /** 0-based active phase index within cycle (0..phaseCount-1) */
  phaseSlot: number
  /** Clean uppercase cue displayed inside the organic orb (INHALE..., HOLD, EXHALE...) */
  orbWord: string
  /** Secondary human cue */
  cueLabel: string
  /** Continuous 0.0 .. 1.0 clockwise progress across one complete breath cycle */
  cycleProgress: number
}

/**
 * Computes smooth breath expansion [0..1], clean orb word ("INHALE...", "HOLD", "EXHALE..."),
 * and continuous full-cycle clockwise progress [0..1] for the orbiting session dot.
 */
export function computeBreathKinematics(
  phase: SessionPhaseKind,
  phaseCount: PhaseCount,
  segmentProgress: number,
  totalElapsedMs: number,
  livingSoulMeta?: LivingSoulSegmentMeta,
  phaseDurationsSec?: number[],
): BreathPhaseKinematics {
  const p = Math.max(0, Math.min(1, segmentProgress))
  const smoothRise = 0.5 - 0.5 * Math.cos(Math.PI * p)
  const smoothFall = 0.5 + 0.5 * Math.cos(Math.PI * p)

  // Living Soul 1:2 Pyramid Breathwork: proportional 1/3 Inhale + 2/3 Exhale cycle orbit
  if (livingSoulMeta) {
    const totalCounts = Math.max(
      2,
      livingSoulMeta.inhaleCounts + livingSoulMeta.exhaleCounts,
    )
    const inShare = livingSoulMeta.inhaleCounts / totalCounts
    if (livingSoulMeta.direction === 'inhale') {
      return {
        breathLevel: smoothRise,
        phaseSlot: 0,
        orbWord: 'INHALE...',
        cueLabel: `${livingSoulMeta.stageLabel} · Inhale`,
        cycleProgress: inShare * p,
      }
    }
    return {
      breathLevel: smoothFall,
      phaseSlot: 1,
      orbWord: 'EXHALE...',
      cueLabel: `${livingSoulMeta.stageLabel} · Exhale`,
      cycleProgress: inShare + (1 - inShare) * p,
    }
  }

  if (phase === 'prep') {
    const gentle = 0.22 + 0.14 * (0.5 - 0.5 * Math.cos(((totalElapsedMs / 1000) * Math.PI) / 3))
    return {
      breathLevel: gentle,
      phaseSlot: 0,
      orbWord: 'SETTLE...',
      cueLabel: 'Settle & Center',
      cycleProgress: p,
    }
  }

  if (phase === 'cooldown') {
    const gentle = 0.18 + 0.12 * (0.5 - 0.5 * Math.cos(((totalElapsedMs / 1000) * Math.PI) / 4))
    return {
      breathLevel: gentle,
      phaseSlot: 0,
      orbWord: 'REST...',
      cueLabel: 'Rest in Stillness',
      cycleProgress: p,
    }
  }

  // Compute duration-weighted full-cycle progress across phases 1..N
  const computeWeightedCycleProgress = (slot: number, count: number): number => {
    if (phaseDurationsSec && phaseDurationsSec.length >= count) {
      const slice = phaseDurationsSec.slice(0, count)
      const total = slice.reduce((acc, d) => acc + Math.max(0.1, d), 0)
      const before = slice
        .slice(0, slot)
        .reduce((acc, d) => acc + Math.max(0.1, d), 0)
      const current = Math.max(0.1, slice[slot] ?? 1)
      return (before + current * p) / total
    }
    return (slot + p) / count
  }

  if (phaseCount === 4) {
    if (phase === 'interval1') {
      return {
        breathLevel: smoothRise,
        phaseSlot: 0,
        orbWord: 'INHALE...',
        cueLabel: 'Inhale · Expand',
        cycleProgress: computeWeightedCycleProgress(0, 4),
      }
    }
    if (phase === 'interval2') {
      return {
        breathLevel: 1.0,
        phaseSlot: 1,
        orbWord: 'HOLD',
        cueLabel: 'Hold · Coherence',
        cycleProgress: computeWeightedCycleProgress(1, 4),
      }
    }
    if (phase === 'interval3') {
      return {
        breathLevel: smoothFall,
        phaseSlot: 2,
        orbWord: 'EXHALE...',
        cueLabel: 'Exhale · Slow Down',
        cycleProgress: computeWeightedCycleProgress(2, 4),
      }
    }
    return {
      breathLevel: 0.0,
      phaseSlot: 3,
      orbWord: 'HOLD',
      cueLabel: 'Hold · Deep Rest',
      cycleProgress: computeWeightedCycleProgress(3, 4),
    }
  }

  if (phaseCount === 3) {
    if (phase === 'interval1') {
      return {
        breathLevel: smoothRise,
        phaseSlot: 0,
        orbWord: 'INHALE...',
        cueLabel: 'Inhale · Rise',
        cycleProgress: computeWeightedCycleProgress(0, 3),
      }
    }
    if (phase === 'interval2') {
      return {
        breathLevel: 1.0,
        phaseSlot: 1,
        orbWord: 'HOLD',
        cueLabel: 'Hold · Stillness',
        cycleProgress: computeWeightedCycleProgress(1, 3),
      }
    }
    return {
      breathLevel: smoothFall,
      phaseSlot: 2,
      orbWord: 'EXHALE...',
      cueLabel: 'Exhale · Release',
      cycleProgress: computeWeightedCycleProgress(2, 3),
    }
  }

  if (phaseCount === 2) {
    if (phase === 'interval1') {
      return {
        breathLevel: smoothRise,
        phaseSlot: 0,
        orbWord: 'INHALE...',
        cueLabel: 'Breathe In · Coherence',
        cycleProgress: computeWeightedCycleProgress(0, 2),
      }
    }
    return {
      breathLevel: smoothFall,
      phaseSlot: 1,
      orbWord: 'EXHALE...',
      cueLabel: 'Breathe Out · Slow Pulse',
      cycleProgress: computeWeightedCycleProgress(1, 2),
    }
  }

  // 1-Phase Visualization: Continuous 0.1 Hz (5s inhale / 5s exhale = 6 breaths/min) coherent breath
  const cycleSec = (totalElapsedMs / 1000) % 10
  const inInhale = cycleSec < 5
  const subP = inInhale ? cycleSec / 5 : (cycleSec - 5) / 5
  const level = inInhale
    ? 0.5 - 0.5 * Math.cos(Math.PI * subP)
    : 0.5 + 0.5 * Math.cos(Math.PI * subP)
  return {
    breathLevel: level,
    phaseSlot: 0,
    orbWord: inInhale ? 'INHALE...' : 'EXHALE...',
    cueLabel: inInhale ? 'Heart Inhale (5s)' : 'Slow Exhale (5s)',
    cycleProgress: cycleSec / 10,
  }
}

/**
 * Evaluates normalized wave height [0..1] across one full multi-phase cycle u in [0..1].
 */
export function sampleCycleWave(u: number, phaseCount: PhaseCount): number {
  const x = ((u % 1) + 1) % 1
  if (phaseCount === 4) {
    if (x < 0.25) return 0.5 - 0.5 * Math.cos(Math.PI * (x / 0.25))
    if (x < 0.5) return 1.0
    if (x < 0.75) return 0.5 + 0.5 * Math.cos(Math.PI * ((x - 0.5) / 0.25))
    return 0.0
  }
  if (phaseCount === 3) {
    if (x < 1 / 3) return 0.5 - 0.5 * Math.cos(Math.PI * (x * 3))
    if (x < 2 / 3) return 1.0
    return 0.5 + 0.5 * Math.cos(Math.PI * ((x - 2 / 3) * 3))
  }
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * x)
}
