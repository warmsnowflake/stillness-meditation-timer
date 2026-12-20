import { describe, expect, it } from 'vitest'
import { synthesizeAmbientLoopPcm } from '../ambientMusic'
import { computeBreathKinematics } from '../breathVisuals'

describe('Phase-Aware Breathwork Kinematics & Meditative Music Synthesizer', () => {
  it('maps 4-phase meditations into Inhale (0->1), Top Hold (1), Exhale (1->0), and Rest Hold (0)', () => {
    const p1Start = computeBreathKinematics('interval1', 4, 0, 0)
    const p1End = computeBreathKinematics('interval1', 4, 1, 7000)
    const p2Mid = computeBreathKinematics('interval2', 4, 0.5, 10500)
    const p3Mid = computeBreathKinematics('interval3', 4, 0.5, 17500)
    const p4Mid = computeBreathKinematics('interval4', 4, 0.5, 24500)

    expect(p1Start.breathLevel).toBeCloseTo(0, 3)
    expect(p1End.breathLevel).toBeCloseTo(1, 3)
    expect(p2Mid.breathLevel).toBeCloseTo(1, 3)
    expect(p2Mid.phaseSlot).toBe(1)
    expect(p3Mid.breathLevel).toBeCloseTo(0.5, 2)
    expect(p3Mid.phaseSlot).toBe(2)
    expect(p4Mid.breathLevel).toBeCloseTo(0, 3)
    expect(p4Mid.phaseSlot).toBe(3)
  })

  it('synthesizes seamless stereo PCM for Heart Opening meditative music without clipping or NaNs', () => {
    const pcm = synthesizeAmbientLoopPcm('heart-opening', 22050, 4)
    expect(pcm.length).toBe(22050 * 4 * 2)

    let peak = 0
    for (let i = 0; i < pcm.length; i += 1) {
      peak = Math.max(peak, Math.abs(pcm[i]))
    }
    expect(peak).toBeGreaterThan(8000)
    expect(peak).toBeLessThanOrEqual(32767)

    // Seamless loop boundary check: wrap jump equals a normal single-sample step (no click)
    const firstL = pcm[0]
    const secondL = pcm[2]
    const lastL = pcm[pcm.length - 2]
    const normalStep = Math.abs(secondL - firstL)
    const wrapStep = Math.abs(firstL - lastL)
    expect(Math.abs(wrapStep - normalStep)).toBeLessThan(80)
  })
})
