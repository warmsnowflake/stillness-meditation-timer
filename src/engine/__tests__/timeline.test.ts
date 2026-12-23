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
      phaseCount: 2,
      prepSeconds: 80,
      interval1Seconds: 60,
      interval2Seconds: 20,
      interval3Seconds: 0,
      interval4Seconds: 0,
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

  it('parses 3-phase Anulom-Vilom (5s + 20s + 10s)*4 and 4-phase Box Breathing (7s + 7s + 7s + 7s)*4', () => {
    const anulom = parseCalculatorFormula('(5s + 20s + 10s)*4')
    expect(anulom.ok).toBe(true)
    if (anulom.ok) {
      expect(anulom.value.phaseCount).toBe(3)
      expect(anulom.value.interval1Seconds).toBe(5)
      expect(anulom.value.interval2Seconds).toBe(20)
      expect(anulom.value.interval3Seconds).toBe(10)
      expect(anulom.value.interval4Seconds).toBe(0)
      expect(anulom.value.totalSeconds).toBe(35 * 4)

      const preset3 = applyFormulaWithDefaultBells(SAMPLE_DUAL_PRESET, anulom.value)
      expect(presetToCalculatorFormula(preset3)).toBe('(5s + 20s + 10s)*4')
    }

    const box = parseCalculatorFormula('(7s + 7s + 7s + 7s)*4')
    expect(box.ok).toBe(true)
    if (box.ok) {
      expect(box.value.phaseCount).toBe(4)
      expect(box.value.interval1Seconds).toBe(7)
      expect(box.value.interval2Seconds).toBe(7)
      expect(box.value.interval3Seconds).toBe(7)
      expect(box.value.interval4Seconds).toBe(7)
      expect(box.value.totalSeconds).toBe(28 * 4)

      const preset4 = applyFormulaWithDefaultBells(SAMPLE_DUAL_PRESET, box.value)
      expect(presetToCalculatorFormula(preset4)).toBe('(7s + 7s + 7s + 7s)*4')
    }
  })

  it('supports single-phase repeats, simple durations, and clear validation errors', () => {
    const loopOnly = parseCalculatorFormula('(5m)*3')
    expect(loopOnly.ok).toBe(true)
    if (loopOnly.ok) {
      expect(loopOnly.value.phaseCount).toBe(1)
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

describe('Multi-Phase Timeline Engine (1 to 4 Phases)', () => {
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

  it('builds 3-phase (5s/20s/10s) and 4-phase (7s/7s/7s/7s) cycles and suppresses only the final phase bell', () => {
    const parsed4 = parseCalculatorFormula('(7s + 7s + 7s + 7s)*2')
    expect(parsed4.ok).toBe(true)
    if (!parsed4.ok) return
    const boxPreset = applyFormulaWithDefaultBells(SAMPLE_DUAL_PRESET, parsed4.value)
    const segments = buildSessionTimeline(boxPreset)
    expect(segments.map((s) => s.id)).toEqual([
      'c1-i1',
      'c1-i2',
      'c1-i3',
      'c1-i4',
      'c2-i1',
      'c2-i2',
      'c2-i3',
      'c2-i4',
    ])
    expect(computeTotalSessionSeconds(boxPreset)).toBe(56)

    // Transition from c1-i3 -> c1-i4 at 21_000ms rings Phase 3 bell
    const phase3Bell = collectDueBells(segments, 20_500, 21_000, boxPreset)
    expect(phase3Bell).toEqual([boxPreset.interval3Bell!])

    // Final end at 56_000ms suppresses c2-i4 interval bell and rings 3x End Bell
    const endCues = collectDueBells(segments, 55_500, 56_000, boxPreset)
    expect(endCues).toEqual([{ sound: 'tibetan-bowl', strikes: 3 }])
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

  it('expands repeatable breathwork rounds past 10 continuously when continuousRepeat is enabled', () => {
    const parsed = parseCalculatorFormula('(7s + 7s + 7s + 7s)*10')
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    const continuousBox: MeditationPreset = {
      ...applyFormulaWithDefaultBells(SAMPLE_DUAL_PRESET, parsed.value),
      continuousRepeat: true,
    }

    expect(presetToCalculatorFormula(continuousBox)).toBe('(7s + 7s + 7s + 7s)*∞')
    // Baseline planned duration stays 280s (10 rounds * 28s)
    expect(computeTotalSessionSeconds(continuousBox)).toBe(280)

    const segments = buildSessionTimeline(continuousBox)
    const lastSeg = segments[segments.length - 1]
    // Continues smoothly well beyond Round 10 out to >= 60 minutes (3,600,000 ms) without ending at Round 10!
    expect(lastSeg.endOffsetMs).toBeGreaterThanOrEqual(3_600_000)
    expect(lastSeg.isContinuous).toBe(true)
    expect(lastSeg.onCompleteBell).toBeNull()

    // At 281_000ms (1s after Round 10 finishes), practitioner is seamlessly in Round 11 Phase 1!
    const snapRound11 = resolveTimelinePosition(segments, 281_000)
    expect(snapRound11.activeSegment.cycle).toBe(11)
    expect(snapRound11.activeSegment.phase).toBe('interval1')
  })
})

