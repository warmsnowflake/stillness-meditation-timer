import { describe, expect, it } from 'vitest'
import { synthesizeAmbientLoopPcm } from '../ambientMusic'
import { computeBreathKinematics } from '../breathVisuals'

describe('Organic Breathwork Kinematics & Gapless Meditative Music Synthesizer', () => {
  it('maps 4-phase meditations into INHALE..., HOLD, EXHALE..., HOLD with continuous 0->1 cycleProgress', () => {
    const p1Start = computeBreathKinematics('interval1', 4, 0, 0)
    const p1End = computeBreathKinematics('interval1', 4, 1, 7000)
    const p2Mid = computeBreathKinematics('interval2', 4, 0.5, 10500)
    const p3Mid = computeBreathKinematics('interval3', 4, 0.5, 17500)
    const p4Mid = computeBreathKinematics('interval4', 4, 0.5, 24500)

    expect(p1Start.orbWord).toBe('INHALE...')
    expect(p1Start.breathLevel).toBeCloseTo(0, 3)
    expect(p1Start.cycleProgress).toBeCloseTo(0, 3)

    expect(p1End.breathLevel).toBeCloseTo(1, 3)
    expect(p1End.cycleProgress).toBeCloseTo(0.25, 3)

    expect(p2Mid.orbWord).toBe('HOLD')
    expect(p2Mid.breathLevel).toBeCloseTo(1, 3)
    expect(p2Mid.cycleProgress).toBeCloseTo(0.375, 3)

    expect(p3Mid.orbWord).toBe('EXHALE...')
    expect(p3Mid.breathLevel).toBeCloseTo(0.5, 2)
    expect(p3Mid.cycleProgress).toBeCloseTo(0.625, 3)

    expect(p4Mid.orbWord).toBe('HOLD')
    expect(p4Mid.breathLevel).toBeCloseTo(0, 3)
    expect(p4Mid.cycleProgress).toBeCloseTo(0.875, 3)
  })

  it('maintains steady gap-free mono (L+R) and stereo RMS energy across 30s with zero 10s dropouts or wrap clicks', () => {
    const sampleRate = 16000
    const loopSeconds = 30
    const pcm = synthesizeAmbientLoopPcm('heart-opening', sampleRate, loopSeconds)
    const totalFrames = sampleRate * loopSeconds
    expect(pcm.length).toBe(totalFrames * 2)

    let peak = 0
    for (let i = 0; i < pcm.length; i += 1) {
      peak = Math.max(peak, Math.abs(pcm[i]))
    }
    expect(peak).toBeGreaterThan(8000)
    expect(peak).toBeLessThanOrEqual(32767)

    // Verify mono-summed (L+R)/2 RMS across every 0.5-second window never dips (no 10s cancellation!)
    const winFrames = Math.floor(sampleRate * 0.5)
    const numWindows = Math.floor(totalFrames / winFrames)
    const windowRms: number[] = []
    for (let w = 0; w < numWindows; w += 1) {
      let sumSq = 0
      const base = w * winFrames
      for (let k = 0; k < winFrames; k += 1) {
        const idx = (base + k) * 2
        const mono = 0.5 * (pcm[idx] + pcm[idx + 1])
        sumSq += mono * mono
      }
      windowRms.push(Math.sqrt(sumSq / winFrames))
    }

    const meanRms =
      windowRms.reduce((acc, v) => acc + v, 0) / windowRms.length
    const minRms = Math.min(...windowRms)
    expect(minRms / meanRms).toBeGreaterThan(0.88)

    // Seamless loop boundary check: wrap jump equals a normal single-sample step (no click)
    const firstL = pcm[0]
    const secondL = pcm[2]
    const lastL = pcm[pcm.length - 2]
    const normalStep = Math.abs(secondL - firstL)
    const wrapStep = Math.abs(firstL - lastL)
    expect(Math.abs(wrapStep - normalStep)).toBeLessThan(80)
  })
})
