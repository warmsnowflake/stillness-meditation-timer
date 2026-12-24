import { describe, expect, it } from 'vitest'
import type { MeditationPreset } from '../../types/timer'
import {
  bellEngine,
  computePerceptualBellGain,
  extractSessionStrikes,
} from '../bellSynthesizer'
import { buildSessionTimeline } from '../timeline'

describe('Foreground Lock-Screen Session Audio Track Strike Schedule', () => {
  it('bakes opening, repeating Phase 1, End Phase, and 3x Ending Bell strikes at exact timestamps', () => {
    const preset: MeditationPreset = {
      id: 'test-lockscreen',
      name: 'Phase 1 Cycle',
      prepSeconds: 80,
      startBell: { sound: 'tibetan-bowl', strikes: 1 },
      interval1Label: 'Phase 1',
      interval1Seconds: 60,
      interval1Bell: { sound: 'tingsha', strikes: 1 },
      interval2Label: 'Phase 2',
      interval2Seconds: 0,
      interval2Bell: { sound: 'tibetan-bowl', strikes: 1 },
      repeatCount: 4,
      endBell: { sound: 'tibetan-bowl', strikes: 3 },
      coolDownSeconds: 60,
      suppressFinalIntervalBell: true,
    }

    const segments = buildSessionTimeline(preset)
    const strikes = extractSessionStrikes(segments, preset)

    // Expected timestamps (seconds):
    // 0s: Start Phase enter (tibetan-bowl)
    // 80s: Phase 1 Cycle 1 enter (tibetan-bowl)
    // 140s, 200s, 260s: Phase 1 Cycles 2..4 enter (tingsha)
    // 320s: End Phase enter (tingsha)
    // 380s, 382.1s, 384.2s: 3x Ending Bell (tibetan-bowl)
    expect(strikes.map((s) => Number(s.timeSec.toFixed(1)))).toEqual([
      0, 80, 140, 200, 260, 320, 380, 382.1, 384.2,
    ])
    expect(strikes[strikes.length - 1].sound).toBe('tibetan-bowl')
  })

  it('bakes perceptual digital bell volume directly into WAV PCM so iPhone bells play softly below soundscapes', () => {
    const preset: MeditationPreset = {
      id: 'test-bell-vol',
      name: 'Soft Chimes',
      prepSeconds: 0,
      startBell: { sound: 'tibetan-bowl', strikes: 1 },
      interval1Label: 'Phase 1',
      interval1Seconds: 10,
      interval1Bell: { sound: 'tibetan-bowl', strikes: 1 },
      interval2Label: 'Phase 2',
      interval2Seconds: 0,
      interval2Bell: { sound: 'tibetan-bowl', strikes: 1 },
      repeatCount: 2,
      endBell: { sound: 'tibetan-bowl', strikes: 1 },
      coolDownSeconds: 0,
      suppressFinalIntervalBell: true,
    }
    const segments = buildSessionTimeline(preset)

    const fullWav = bellEngine.buildSessionWavBuffer(segments, preset, 1.0)
    const softWav = bellEngine.buildSessionWavBuffer(segments, preset, 0.2)

    const fullPcm = new Int16Array(fullWav.buffer, 44)
    const softPcm = new Int16Array(softWav.buffer, 44)

    let fullPeak = 0
    let softPeak = 0
    for (let i = 0; i < 16000; i += 1) {
      fullPeak = Math.max(fullPeak, Math.abs(fullPcm[i]))
      softPeak = Math.max(softPeak, Math.abs(softPcm[i]))
    }

    // 20% UI slider -> x^1.65 ~= 0.070 perceptual gain (~-23 dB whisper-soft chime)
    expect(computePerceptualBellGain(1.0)).toBeCloseTo(1.0, 4)
    expect(computePerceptualBellGain(0.2)).toBeLessThan(0.1)
    expect(fullPeak).toBeGreaterThan(15000)
    expect(softPeak).toBeLessThan(fullPeak * 0.12)
    expect(softPeak).toBeGreaterThan(500)

    // Quiet anti-sleep carrier window (between strikes at t = 7s..8s) stays at ±8 (-72 dBFS)
    let carrierPeak = 0
    for (let i = 7 * 16000; i < 8 * 16000; i += 1) {
      carrierPeak = Math.max(carrierPeak, Math.abs(softPcm[i]))
    }
    expect(carrierPeak).toBeGreaterThanOrEqual(7)
    expect(carrierPeak).toBeLessThanOrEqual(9)
  })
})
