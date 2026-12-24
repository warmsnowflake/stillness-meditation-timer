import { describe, expect, it, vi } from 'vitest'
import {
  AMBIENT_MUSIC_CATALOG,
  ambientMusicEngine,
  CONTINUOUS_TRACK_SECONDS,
  normalizeAmbientMusicId,
  REAL_RECORDING_URLS,
  synthesizeNatureSoundscapePcm,
} from '../ambientMusic'
import { computeBreathKinematics } from '../breathVisuals'

describe('Organic Breathwork Kinematics, Real Acoustic Recordings & Soundscapes', () => {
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

  it('ships real non-AI recordings for Light Rain, Handpan, and Bansuri alongside 432 Hz Drone, Ocean Waves, and Water Flowing', () => {
    expect(CONTINUOUS_TRACK_SECONDS).toBe(1800)
    expect(AMBIENT_MUSIC_CATALOG.map((m) => m.id)).toEqual([
      'off',
      'gentle-rain',
      'handpan',
      'bansuri',
      'earth-drone',
      'ocean-waves',
      'water-flowing',
    ])

    expect(REAL_RECORDING_URLS).toEqual({
      'gentle-rain': './audio/light-rain.mp3',
      handpan: './audio/handpan.mp3',
      bansuri: './audio/bansuri.mp3',
    })

    expect(normalizeAmbientMusicId('heart-opening')).toBe('off')
    expect(normalizeAmbientMusicId('light-rain')).toBe('gentle-rain')
    expect(normalizeAmbientMusicId('handpan')).toBe('handpan')
    expect(normalizeAmbientMusicId('bansuri')).toBe('bansuri')
    expect(normalizeAmbientMusicId('earth-drone')).toBe('earth-drone')
  })

  it('synthesizes continuous unbroken PCM for Ocean Waves, Water Flowing, and 432 Hz Drone without dropouts or clipping', () => {
    const sampleRate = 12000
    const durationSec = 24

    for (const trackId of [
      'ocean-waves',
      'water-flowing',
      'earth-drone',
    ] as const) {
      const pcm = synthesizeNatureSoundscapePcm(trackId, sampleRate, durationSec)
      expect(pcm.length).toBe(sampleRate * durationSec)

      let peak = 0
      for (let i = 0; i < pcm.length; i += 1) {
        peak = Math.max(peak, Math.abs(pcm[i]))
      }
      expect(peak).toBeGreaterThan(2500)
      expect(peak).toBeLessThanOrEqual(32767)

      for (let sec = 2; sec < durationSec - 2; sec += 1) {
        let sumSq = 0
        const start = sec * sampleRate
        for (let k = 0; k < sampleRate; k += 1) {
          const s = pcm[start + k]
          sumSq += s * s
        }
        const rms = Math.sqrt(sumSq / sampleRate)
        expect(rms).toBeGreaterThan(350)
      }
    }
  })

  it('stops soundscape immediately, suspends Web Audio, and prevents late-resolving <audio>.play() from unmuting after session end', async () => {
    let resolvePlay: (() => void) | null = null
    let suspendedCount = 0
    let lastMasterGainSet = -1

    const fakeAudioEl = {
      id: '',
      loop: false,
      preload: 'auto',
      src: '',
      muted: false,
      volume: 1,
      currentTime: 12,
      paused: false,
      style: { display: '' },
      setAttribute: vi.fn(),
      removeAttribute(attr: string) {
        if (attr === 'src') this.src = ''
      },
      pause: vi.fn(function (this: { paused: boolean }) {
        this.paused = true
      }),
      load: vi.fn(),
      play: vi.fn(
        () =>
          new Promise<void>((res) => {
            resolvePlay = res
          }),
      ),
    }

    const makeParam = (trackMaster = false) => ({
      value: 1,
      cancelScheduledValues: vi.fn(),
      setValueAtTime: vi.fn((v: number) => {
        if (trackMaster) lastMasterGainSet = v
      }),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      setTargetAtTime: vi.fn(),
    })

    let createdGainCount = 0
    class FakeAudioContext {
      public sampleRate = 12000
      public currentTime = 0
      public state: 'running' | 'suspended' = 'running'
      public destination = {}
      public resume = vi.fn(async () => {
        this.state = 'running'
      })
      public suspend = vi.fn(async () => {
        this.state = 'suspended'
        suspendedCount += 1
      })
      public createGain() {
        createdGainCount += 1
        const isRootMaster = createdGainCount === 1
        return {
          gain: makeParam(isRootMaster),
          connect: vi.fn(),
          disconnect: vi.fn(),
        }
      }
      public createBuffer(_ch: number, len: number) {
        return {
          getChannelData: () => new Float32Array(len),
        }
      }
      public createBufferSource() {
        return {
          buffer: null,
          loop: false,
          playbackRate: { value: 1 },
          connect: vi.fn(),
          disconnect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        }
      }
      public createBiquadFilter() {
        return {
          type: 'lowpass',
          frequency: makeParam(),
          Q: { value: 1 },
          connect: vi.fn(),
          disconnect: vi.fn(),
        }
      }
      public createOscillator() {
        return {
          type: 'sine',
          frequency: makeParam(),
          connect: vi.fn(),
          disconnect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        }
      }
    }

    vi.stubGlobal('window', {
      AudioContext: FakeAudioContext,
      setInterval: globalThis.setInterval.bind(globalThis),
      clearInterval: globalThis.clearInterval.bind(globalThis),
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      addEventListener: vi.fn(),
    })
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      createElement: () => fakeAudioEl,
      body: { appendChild: vi.fn() },
      addEventListener: vi.fn(),
      querySelectorAll: () => [fakeAudioEl],
    })

    try {
      ambientMusicEngine.startOrSwitch('ocean-waves', 0.5)
      expect(fakeAudioEl.play).toHaveBeenCalledTimes(1)

      // User ends the session while <audio>.play() is still pending
      ambientMusicEngine.stop()
      expect(lastMasterGainSet).toBe(0)
      expect(suspendedCount).toBeGreaterThanOrEqual(1)
      expect(fakeAudioEl.muted).toBe(true)
      expect(fakeAudioEl.src).toBe('')

      // Late play() resolution must NOT unmute or keep playing
      const completePlay = resolvePlay as (() => void) | null
      if (completePlay) completePlay()
      await Promise.resolve()

      expect(fakeAudioEl.muted).toBe(true)
      expect(fakeAudioEl.src).toBe('')
      expect(fakeAudioEl.pause).toHaveBeenCalled()
      expect(fakeAudioEl.load).toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
