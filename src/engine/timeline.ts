import type {
  BellCue,
  MeditationPreset,
  SessionPhaseKind,
  TimelineSegment,
} from '../types/timer'
import {
  DEFAULT_BELL_SETTINGS,
  inferPhaseCount,
  presetToCalculatorFormula,
} from './formulaParser'
import { buildLivingSoulTimeline, sanitizeLivingSoulConfig } from './livingSoul'

export interface ActiveCyclePhase {
  index: 1 | 2 | 3 | 4
  kind: SessionPhaseKind
  label: string
  durationSeconds: number
  endBell: BellCue
}

export function resolveActiveCyclePhases(
  preset: MeditationPreset,
): ActiveCyclePhase[] {
  const count = inferPhaseCount(preset)
  const phases: ActiveCyclePhase[] = [
    {
      index: 1,
      kind: 'interval1',
      label: preset.interval1Label.trim() || 'Phase 1',
      durationSeconds: Math.max(1, Math.floor(preset.interval1Seconds || 60)),
      endBell: preset.interval1Bell,
    },
  ]

  const i2 = Math.max(0, Math.floor(preset.interval2Seconds || 0))
  if (count >= 2 && i2 > 0) {
    phases.push({
      index: 2,
      kind: 'interval2',
      label: preset.interval2Label.trim() || 'Phase 2',
      durationSeconds: i2,
      endBell: preset.interval2Bell,
    })
  }

  const i3 = Math.max(0, Math.floor(preset.interval3Seconds || 0))
  if (count >= 3 && i3 > 0) {
    phases.push({
      index: 3,
      kind: 'interval3',
      label: (preset.interval3Label ?? 'Phase 3').trim() || 'Phase 3',
      durationSeconds: i3,
      endBell: preset.interval3Bell ?? DEFAULT_BELL_SETTINGS.interval3Bell,
    })
  }

  const i4 = Math.max(0, Math.floor(preset.interval4Seconds || 0))
  if (count >= 4 && i4 > 0) {
    phases.push({
      index: 4,
      kind: 'interval4',
      label: (preset.interval4Label ?? 'Phase 4').trim() || 'Phase 4',
      durationSeconds: i4,
      endBell: preset.interval4Bell ?? DEFAULT_BELL_SETTINGS.interval4Bell,
    })
  }

  return phases
}

export function getFinalActivePhaseBell(preset: MeditationPreset): BellCue {
  const phases = resolveActiveCyclePhases(preset)
  return phases[phases.length - 1].endBell
}

export const DEFAULT_CONTINUOUS_HORIZON_SEC = 3600

export interface BuildTimelineOptions {
  continuousHorizonSeconds?: number
}

export function buildSessionTimeline(
  preset: MeditationPreset,
  options?: BuildTimelineOptions,
): TimelineSegment[] {
  if (preset.livingSoul) {
    return buildLivingSoulTimeline(
      preset,
      preset.livingSoul,
      options?.continuousHorizonSeconds,
    )
  }

  const segments: TimelineSegment[] = []
  const isContinuous = Boolean(preset.continuousRepeat)
  const baseRepeats = Math.max(
    1,
    Math.min(99, Math.floor(preset.repeatCount || 1)),
  )
  const prepDuration = Math.max(0, Math.floor(preset.prepSeconds || 0))
  const coolDuration = isContinuous
    ? 0
    : Math.max(0, Math.floor(preset.coolDownSeconds || 0))
  const activePhases = resolveActiveCyclePhases(preset)
  const singleCycleSec = Math.max(
    1,
    activePhases.reduce((acc, ph) => acc + ph.durationSeconds, 0),
  )

  const horizonSec = Math.max(
    1800,
    options?.continuousHorizonSeconds ?? DEFAULT_CONTINUOUS_HORIZON_SEC,
  )
  const effectiveRepeats = isContinuous
    ? Math.min(
        2400,
        Math.max(baseRepeats * 2, 60, Math.ceil(horizonSec / singleCycleSec)),
      )
    : baseRepeats

  let cursorMs = 0

  const pushSegment = (
    id: string,
    phase: TimelineSegment['phase'],
    label: string,
    durationSeconds: number,
    cycle: number | null,
    onEnterBell: BellCue | null,
    onCompleteBell: BellCue | null = null,
  ) => {
    const startOffsetMs = cursorMs
    const endOffsetMs = cursorMs + durationSeconds * 1000
    cursorMs = endOffsetMs
    segments.push({
      id,
      phase,
      label,
      durationSeconds,
      startOffsetMs,
      endOffsetMs,
      cycle,
      totalCycles: baseRepeats,
      isContinuous,
      onEnterBell,
      onCompleteBell,
    })
  }

  if (prepDuration > 0) {
    pushSegment(
      'prep',
      'prep',
      'Start Phase',
      prepDuration,
      null,
      preset.startBell,
      null,
    )
  }

  for (let cycle = 1; cycle <= effectiveRepeats; cycle += 1) {
    const isFirstCycle = cycle === 1
    const isLastCycle = !isContinuous && cycle === effectiveRepeats

    for (let pIdx = 0; pIdx < activePhases.length; pIdx += 1) {
      const ph = activePhases[pIdx]
      let enterBell: BellCue | null
      if (pIdx === 0) {
        enterBell = isFirstCycle
          ? preset.startBell
          : activePhases[activePhases.length - 1].endBell
      } else {
        enterBell = activePhases[pIdx - 1].endBell
      }

      const isFinalLoopSegment =
        isLastCycle && pIdx === activePhases.length - 1
      const completeBell =
        isFinalLoopSegment && coolDuration === 0 ? preset.endBell : null

      pushSegment(
        `c${cycle}-i${ph.index}`,
        ph.kind,
        ph.label,
        ph.durationSeconds,
        cycle,
        enterBell,
        completeBell,
      )
    }
  }

  if (coolDuration > 0 && !isContinuous) {
    const enterEndPhaseBell = activePhases[activePhases.length - 1].endBell
    pushSegment(
      'cooldown',
      'cooldown',
      'End Phase',
      coolDuration,
      null,
      enterEndPhaseBell,
      preset.endBell,
    )
  }

  return segments
}

export function computeTotalSessionSeconds(preset: MeditationPreset): number {
  const finitePreset: MeditationPreset = {
    ...preset,
    continuousRepeat: false,
    livingSoul: preset.livingSoul
      ? { ...preset.livingSoul, continuousLoops: false }
      : undefined,
  }
  const segments = buildSessionTimeline(finitePreset)
  return segments.reduce((sum, seg) => sum + seg.durationSeconds, 0)
}

export interface TimelineSnapshot {
  isComplete: boolean
  activeIndex: number
  activeSegment: TimelineSegment
  nextSegment: TimelineSegment | null
  segmentRemainingMs: number
  segmentElapsedMs: number
  segmentProgress: number
  totalElapsedMs: number
  totalDurationMs: number
  totalRemainingMs: number
  totalProgress: number
}

export function resolveTimelinePosition(
  segments: TimelineSegment[],
  elapsedMs: number,
): TimelineSnapshot {
  const totalDurationMs =
    segments.length > 0 ? segments[segments.length - 1].endOffsetMs : 0
  const clampedElapsed = Math.max(0, Math.min(elapsedMs, totalDurationMs))

  if (segments.length === 0) {
    throw new Error('Session timeline must contain at least one segment.')
  }

  if (clampedElapsed >= totalDurationMs) {
    const last = segments[segments.length - 1]
    return {
      isComplete: true,
      activeIndex: segments.length - 1,
      activeSegment: last,
      nextSegment: null,
      segmentRemainingMs: 0,
      segmentElapsedMs: last.durationSeconds * 1000,
      segmentProgress: 1,
      totalElapsedMs: totalDurationMs,
      totalDurationMs,
      totalRemainingMs: 0,
      totalProgress: 1,
    }
  }

  let activeIndex = segments.findIndex(
    (seg) => clampedElapsed >= seg.startOffsetMs && clampedElapsed < seg.endOffsetMs,
  )
  if (activeIndex === -1) {
    activeIndex = segments.length - 1
  }

  const activeSegment = segments[activeIndex]
  const nextSegment =
    activeIndex + 1 < segments.length ? segments[activeIndex + 1] : null
  const segDurationMs = Math.max(1, activeSegment.endOffsetMs - activeSegment.startOffsetMs)
  const segmentElapsedMs = Math.max(0, clampedElapsed - activeSegment.startOffsetMs)
  const segmentRemainingMs = Math.max(0, activeSegment.endOffsetMs - clampedElapsed)

  return {
    isComplete: false,
    activeIndex,
    activeSegment,
    nextSegment,
    segmentRemainingMs,
    segmentElapsedMs,
    segmentProgress: Math.min(1, segmentElapsedMs / segDurationMs),
    totalElapsedMs: clampedElapsed,
    totalDurationMs,
    totalRemainingMs: Math.max(0, totalDurationMs - clampedElapsed),
    totalProgress: totalDurationMs > 0 ? clampedElapsed / totalDurationMs : 1,
  }
}

export function collectDueBells(
  segments: TimelineSegment[],
  prevElapsedMs: number,
  currElapsedMs: number,
  preset?: MeditationPreset,
): BellCue[] {
  const cues: BellCue[] = []
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i]
    if (
      seg.onEnterBell &&
      ((prevElapsedMs < 0 && seg.startOffsetMs === 0) ||
        (prevElapsedMs < seg.startOffsetMs && currElapsedMs >= seg.startOffsetMs))
    ) {
      cues.push(seg.onEnterBell)
    }

    if (
      seg.onCompleteBell &&
      prevElapsedMs < seg.endOffsetMs &&
      currElapsedMs >= seg.endOffsetMs
    ) {
      const isVeryEndWithoutEndPhase =
        i === segments.length - 1 &&
        preset &&
        !preset.suppressFinalIntervalBell &&
        preset.coolDownSeconds === 0
      if (isVeryEndWithoutEndPhase) {
        cues.push(getFinalActivePhaseBell(preset))
      }
      cues.push(seg.onCompleteBell)
    }
  }
  return cues
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function formatHumanDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  const parts: string[] = []
  if (m > 0) parts.push(`${m}m`)
  if (s > 0 || parts.length === 0) parts.push(`${s}s`)
  return parts.join(' ')
}

export function formatPresetFormula(preset: MeditationPreset): string {
  if (preset.livingSoul) {
    const ls = sanitizeLivingSoulConfig(preset.livingSoul)
    if (ls.continuousLoops || preset.continuousRepeat) {
      return `${ls.cleansingBreaths} Cleanse · (1→${ls.peakCount}→1 @ 1:2)×∞`
    }
    return `${ls.cleansingBreaths} Cleanse · (1→${ls.peakCount}→1 @ 1:2)×${ls.pyramidLoops} · ${ls.restBreaths} Rest`
  }
  return presetToCalculatorFormula(preset)
}
