import { describe, expect, it } from 'vitest'
import type { MeditationPreset } from '../../types/timer'
import {
  applyFormulaWithDefaultBells,
  parseCalculatorFormula,
  presetToCalculatorFormula,
} from '../formulaParser'
import {
  buildSessionTimeline,
  collectDueBells,
  computeTotalSessionSeconds,
  resolveTimelinePosition,
} from '../timeline'

const SAMPLE_DUAL_PRESET: MeditationPreset = {
  id: 'test-dual',
  name: 'Phase 1 & Phase 2',
  prepSeconds: 80,
  startBell: { sound: 'tibetan-bowl', strikes: 1 },
  interval1Label: 'Phase 1',
  interval1Seconds: 60,
  interval1Bell: { sound: 'tingsha', strikes: 1 },
  interval2Label: 'Phase 2',
  interval2Seconds: 20,
  interval2Bell: { sound: 'tibetan-bowl', strikes: 1 },
  repeatCount: 4,
  endBell: { sound: 'tibetan-bowl', strikes: 3 },
  coolDownSeconds: 60,
  suppressFinalIntervalBell: true,
}

describe('Calculator Formula Parser & Serializer', () => {
  it('parses 1m20s + (1m + 20s)*4 + 1m accurately and applies default bells', () => {
    const res = parseCalculatorFormula('1m20s + (1m + 20s)*4 + 1m')
    expect(res.ok).toBe(true)
    if (!res.ok) return

    expect(res.value).toEqual({
      prepSeconds: 80,
      interval1Seconds: 60,
      interval2Seconds: 20,
      repeatCount: 4,
      coolDownSeconds: 60,
      totalSeconds: 80 + (60 + 20) * 4 + 60,
    })

    const updated = applyFormulaWithDefaultBells(SAMPLE_DUAL_PRESET, res.value)
    expect(updated.interval1Label).toBe('Phase 1')
    expect(updated.interval2Label).toBe('Phase 2')
    expect(updated.startBell).toEqual({ sound: 'tibetan-bowl', strikes: 1 })
    expect(updated.endBell).toEqual({ sound: 'tibetan-bowl', strikes: 3 })
    expect(presetToCalculatorFormula(updated)).toBe('1m20s + (1m + 20s)*4 + 1m')
  })

  it('supports single-phase repeats, simple durations, and clear validation errors', () => {
    const loopOnly = parseCalculatorFormula('(5m)*3')
    expect(loopOnly.ok).toBe(true)
    if (loopOnly.ok) {
      expect(loopOnly.value.prepSeconds).toBe(0)
      expect(loopOnly.value.interval1Seconds).toBe(300)
      expect(loopOnly.value.interval2Seconds).toBe(0)
      expect(loopOnly.value.repeatCount).toBe(3)
      expect(loopOnly.value.coolDownSeconds).toBe(0)
    }

    const single = parseCalculatorFormula('20m')
    expect(single.ok).toBe(true)
    if (single.ok) {
      expect(single.value.totalSeconds).toBe(1200)
    }

    const broken = parseCalculatorFormula('1m20s + (1m + ')
    expect(broken.ok).toBe(false)
  })
})

describe('Phase 1 & Phase 2 Timeline Engine', () => {
  it('builds Start -> (Phase 1 -> Phase 2)*4 -> End segments and rings End Bell at finish', () => {
    const segments = buildSessionTimeline(SAMPLE_DUAL_PRESET)
    expect(segments[0].label).toBe('Start Phase')
    expect(segments[1].label).toBe('Phase 1')
    expect(segments[2].label).toBe('Phase 2')
    expect(segments[segments.length - 1].label).toBe('End Phase')
    expect(computeTotalSessionSeconds(SAMPLE_DUAL_PRESET)).toBe(460)

    // At 460_000ms (end of final + 1m End Phase), 3x Tibetan Bowl End Bell rings
    const finishCues = collectDueBells(
      segments,
      459_500,
      460_000,
      SAMPLE_DUAL_PRESET,
    )
    expect(finishCues).toEqual([{ sound: 'tibetan-bowl', strikes: 3 }])
  })

  it('skips Phase 2 cleanly when interval2Seconds is 0', () => {
    const singlePhase: MeditationPreset = {
      ...SAMPLE_DUAL_PRESET,
      prepSeconds: 0,
      interval2Seconds: 0,
      repeatCount: 3,
      coolDownSeconds: 0,
    }
    const segments = buildSessionTimeline(singlePhase)
    expect(segments.map((s) => s.id)).toEqual(['c1-i1', 'c2-i1', 'c3-i1'])

    const startCues = collectDueBells(segments, -1, 50, singlePhase)
    expect(startCues).toEqual([{ sound: 'tibetan-bowl', strikes: 1 }])
  })

  it('resolves drift-free wall-clock positions across cycle transitions', () => {
    const segments = buildSessionTimeline(SAMPLE_DUAL_PRESET)
    // 80s start + 60s c1-i1 + 5s into c1-i2 = 145_000ms
    const snap = resolveTimelinePosition(segments, 145_000)
    expect(snap.activeSegment.id).toBe('c1-i2')
    expect(snap.activeSegment.label).toBe('Phase 2')
    expect(snap.activeSegment.cycle).toBe(1)
    expect(snap.segmentRemainingMs).toBe(15_000)
  })
})
