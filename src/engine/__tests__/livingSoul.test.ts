import { describe, expect, it } from 'vitest'
import {
  computeLiveBreathCount,
  computeLivingSoulSummary,
  createLivingSoulPreset,
  DEFAULT_LIVING_SOUL_CONFIG,
} from '../livingSoul'
import { buildSessionTimeline, computeTotalSessionSeconds } from '../timeline'

describe('Living Soul 1:2 Pyramid Breathwork Engine', () => {
  it('builds 3 cleansing breaths, 1->7 ascending (1:2), 7->1 descending (1:2), and 10 rest breaths', () => {
    const preset = createLivingSoulPreset(DEFAULT_LIVING_SOUL_CONFIG)
    const segments = buildSessionTimeline(preset)

    // 3 cleansing (6) + 7 ascending (14) + 7 descending (14) + 10 rest (20) = 54 half-segments
    expect(segments).toHaveLength(54)

    const cleansing = segments.filter(
      (s) => s.livingSoulMeta?.stage === 'cleansing',
    )
    expect(cleansing).toHaveLength(6)
    expect(cleansing[0].onEnterBell?.sound).toBe('tibetan-bowl')

    const ascending = segments.filter(
      (s) => s.livingSoulMeta?.stage === 'ascending',
    )
    expect(ascending).toHaveLength(14)
    // Verify 1 in (2 out) up to 7 in (14 out)
    for (let rung = 1; rung <= 7; rung += 1) {
      const inSeg = ascending[(rung - 1) * 2]
      const outSeg = ascending[(rung - 1) * 2 + 1]
      expect(inSeg.livingSoulMeta?.direction).toBe('inhale')
      expect(inSeg.livingSoulMeta?.targetCounts).toBe(rung)
      expect(outSeg.livingSoulMeta?.direction).toBe('exhale')
      expect(outSeg.livingSoulMeta?.targetCounts).toBe(rung * 2)
    }

    const descending = segments.filter(
      (s) => s.livingSoulMeta?.stage === 'descending',
    )
    expect(descending).toHaveLength(14)
    // Verify 7 in (14 out) back down to 1 in (2 out)
    for (let idx = 0; idx < 7; idx += 1) {
      const expectedIn = 7 - idx
      const inSeg = descending[idx * 2]
      const outSeg = descending[idx * 2 + 1]
      expect(inSeg.livingSoulMeta?.targetCounts).toBe(expectedIn)
      expect(outSeg.livingSoulMeta?.targetCounts).toBe(expectedIn * 2)
    }

    const rest = segments.filter((s) => s.livingSoulMeta?.stage === 'rest')
    expect(rest).toHaveLength(20)
    expect(rest[rest.length - 1].onCompleteBell).toEqual({
      sound: 'tibetan-bowl',
      strikes: 3,
    })

    const summary = computeLivingSoulSummary(DEFAULT_LIVING_SOUL_CONFIG)
    expect(computeTotalSessionSeconds(preset)).toBeCloseTo(
      summary.totalSeconds,
      3,
    )
  })

  it('loops only the ascending-descending pyramid when pyramidLoops > 1', () => {
    const loopedCfg = {
      ...DEFAULT_LIVING_SOUL_CONFIG,
      pyramidLoops: 3,
      secondsPerCount: 1.2,
    }
    const preset = createLivingSoulPreset(loopedCfg)
    const segments = buildSessionTimeline(preset)

    // 3 cleansing (6) + 3 * (14 + 14) + 10 rest (20) = 110 segments
    expect(segments).toHaveLength(110)
    expect(
      segments.filter((s) => s.livingSoulMeta?.stage === 'cleansing'),
    ).toHaveLength(6)
    expect(
      segments.filter((s) => s.livingSoulMeta?.stage === 'ascending'),
    ).toHaveLength(42)
    expect(
      segments.filter((s) => s.livingSoulMeta?.stage === 'descending'),
    ).toHaveLength(42)
    expect(
      segments.filter((s) => s.livingSoulMeta?.stage === 'rest'),
    ).toHaveLength(20)

    const summary = computeLivingSoulSummary(loopedCfg)
    expect(computeTotalSessionSeconds(preset)).toBeCloseTo(
      summary.totalSeconds,
      3,
    )
  })

  it('computes 1-based live beat counts accurately across [0, 1)', () => {
    expect(computeLiveBreathCount(0, 14).currentCount).toBe(1)
    expect(computeLiveBreathCount(0.5, 14).currentCount).toBe(8)
    expect(computeLiveBreathCount(0.999, 14).currentCount).toBe(14)
  })
})
