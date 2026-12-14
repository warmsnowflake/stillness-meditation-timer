import { describe, expect, it } from 'vitest'
import type { MeditationPreset } from '../../types/timer'
import { extractSessionStrikes } from '../bellSynthesizer'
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
})
