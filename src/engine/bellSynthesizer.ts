import type { BellCue, BellSoundId } from '../types/timer'

export interface BellInstrumentMeta {
  id: BellSoundId
  name: string
  subtitle: string
  decaySeconds: number
}

export const BELL_INSTRUMENTS: BellInstrumentMeta[] = [
  {
    id: 'tibetan-bowl',
    name: 'Tibetan Singing Bowl',
    subtitle: 'Rich brass bowl voiced for clear iPhone speaker projection',
    decaySeconds: 4.8,
  },
  {
    id: 'temple-gong',
    name: 'Japanese Temple Gong',
    subtitle: 'Resonant bronze Rin gong with warm upper harmonics',
    decaySeconds: 5.2,
  },
  {
    id: 'crystal-bowl',
    name: 'Crystal Singing Bowl',
    subtitle: 'Luminous quartz 528 Hz tone with clear overtone bloom',
    decaySeconds: 4.8,
  },
  {
    id: 'tingsha',
    name: 'Tingsha Cymbals',
    subtitle: 'Bright crystalline Tibetan mindfulness chime',
    decaySeconds: 3.8,
  },
  {
    id: 'zen-woodblock',
    name: 'Zen Woodblock',
    subtitle: 'Crisp hardwood strike for Phase 1 / Phase 2 transitions',
    decaySeconds: 0.7,
  },
  {
    id: 'silent',
    name: 'Silent (Haptic Only)',
    subtitle: 'No acoustic sound; subtle vibration cue only',
    decaySeconds: 0.2,
  },
]

interface PartialSpec {
  freq: number
  gain: number
  decay: number
}

/**
 * Voiced specifically so fundamental + overtones project loudly and clearly
 * through iPhone micro-speakers (400 Hz – 2600 Hz sweet spot) as well as headphones.
 */
const INSTRUMENT_PARTIALS: Record<Exclude<BellSoundId, 'silent'>, PartialSpec[]> = {
  'tibetan-bowl': [
    { freq: 293.66, gain: 0.45, decay: 4.6 },
    { freq: 587.33, gain: 0.85, decay: 4.5 },
    { freq: 589.1, gain: 0.52, decay: 4.2 },
    { freq: 1174.66, gain: 0.42, decay: 3.2 },
    { freq: 1762.0, gain: 0.22, decay: 2.1 },
  ],
  'temple-gong': [
    { freq: 196.0, gain: 0.5, decay: 5.0 },
    { freq: 392.0, gain: 0.88, decay: 4.8 },
    { freq: 393.4, gain: 0.48, decay: 4.4 },
    { freq: 784.0, gain: 0.46, decay: 3.5 },
    { freq: 1176.0, gain: 0.28, decay: 2.5 },
    { freq: 1568.0, gain: 0.16, decay: 1.7 },
  ],
  'crystal-bowl': [
    { freq: 528.0, gain: 0.9, decay: 4.7 },
    { freq: 529.2, gain: 0.55, decay: 4.5 },
    { freq: 1056.0, gain: 0.38, decay: 3.4 },
    { freq: 1584.0, gain: 0.2, decay: 2.4 },
  ],
  tingsha: [
    { freq: 1318.5, gain: 0.72, decay: 3.7 },
    { freq: 1323.0, gain: 0.55, decay: 3.5 },
    { freq: 2093.0, gain: 0.48, decay: 2.8 },
    { freq: 2637.0, gain: 0.3, decay: 2.0 },
  ],
  'zen-woodblock': [
    { freq: 740.0, gain: 0.9, decay: 0.26 },
    { freq: 1185.0, gain: 0.58, decay: 0.15 },
    { freq: 1820.0, gain: 0.32, decay: 0.08 },
  ],
}

function encodeMonoWavBlobUrl(samples: Float32Array, sampleRate: number): string {
  const numSamples = samples.length
  const buffer = new ArrayBuffer(44 + numSamples * 2)
  const view = new DataView(buffer)

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i))
    }
  }

  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + numSamples * 2, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // Mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeStr(36, 'data')
  view.setUint32(40, numSamples * 2, true)

  for (let i = 0; i < numSamples; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(
      44 + i * 2,
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
      true,
    )
  }

  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }))
}

function synthesizeWavUrl(sound: Exclude<BellSoundId, 'silent'>): string {
  const sampleRate = 22050
  const partials = INSTRUMENT_PARTIALS[sound]
  const durationSec = sound === 'zen-woodblock' ? 0.55 : 4.8
  const totalSamples = Math.floor(sampleRate * durationSec)
  const samples = new Float32Array(totalSamples)
  const attackSec =
    sound === 'crystal-bowl' ? 0.04 : sound === 'zen-woodblock' ? 0.003 : 0.01

  let peak = 0.001
  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate
    let val = 0
    for (let pIdx = 0; pIdx < partials.length; pIdx += 1) {
      const p = partials[pIdx]
      const env =
        t < attackSec
          ? (t / attackSec) * p.gain
          : p.gain * Math.exp((-4.2 * (t - attackSec)) / p.decay)
      const freq =
        sound === 'zen-woodblock' ? p.freq * (1 - 0.14 * Math.min(1, t / 0.09)) : p.freq
      val += Math.sin(2 * Math.PI * freq * t) * env
    }
    // Add crisp mallet strike click in first 12ms for speaker presence
    if (t < 0.012) {
      val += Math.sin(2 * Math.PI * 1680 * t) * (1 - t / 0.012) * 0.25
    }
    samples[i] = val
    const abs = Math.abs(val)
    if (abs > peak) peak = abs
  }

  // Normalize to -0.7 dBFS (0.92) so iPhone speakers project loudly and cleanly
  const norm = 0.92 / peak
  for (let i = 0; i < totalSamples; i += 1) {
    samples[i] *= norm
  }

  return encodeMonoWavBlobUrl(samples, sampleRate)
}

function createSilentKeepAliveWavUrl(): string {
  const sampleRate = 8000
  const samples = new Float32Array(sampleRate) // 1 second near-zero PCM
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = (i % 2 === 0 ? 1 : -1) * 0.00005
  }
  return encodeMonoWavBlobUrl(samples, sampleRate)
}

interface NavigatorWithAudioSession extends Navigator {
  audioSession?: {
    type: 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record'
  }
}

class IOSFirstBellEngine {
  private wavUrls = new Map<Exclude<BellSoundId, 'silent'>, string>()
  private keepAliveAudio: HTMLAudioElement | null = null
  private keepAliveUrl: string | null = null
  private audioPool: HTMLAudioElement[] = []
  private poolCursor = 0
  private poolBlessed = false
  private pendingTimers = new Set<number>()
  private ctx: AudioContext | null = null
  private ctxKeepAliveOsc: OscillatorNode | null = null

  private setIOSPlaybackSession(): void {
    if (typeof navigator === 'undefined') return
    const nav = navigator as NavigatorWithAudioSession
    if (nav.audioSession) {
      try {
        // Forces iOS 17+/18+ Safari & Home Screen PWA to play even when Silent Switch is ON
        nav.audioSession.type = 'playback'
      } catch {
        // Ignore if unsupported browser
      }
    }
  }

  private getWavUrl(sound: Exclude<BellSoundId, 'silent'>): string {
    let url = this.wavUrls.get(sound)
    if (!url) {
      url = synthesizeWavUrl(sound)
      this.wavUrls.set(sound, url)
    }
    return url
  }

  private ensureKeepAliveUrl(): string {
    if (!this.keepAliveUrl) {
      this.keepAliveUrl = createSilentKeepAliveWavUrl()
    }
    return this.keepAliveUrl
  }

  private ensurePool(): HTMLAudioElement[] {
    if (this.audioPool.length === 0 && typeof window !== 'undefined') {
      for (let i = 0; i < 4; i += 1) {
        const el = new Audio()
        el.setAttribute('playsinline', 'true')
        el.preload = 'auto'
        this.audioPool.push(el)
      }
    }
    return this.audioPool
  }

  private prewarmAllWavs(): void {
    const sounds: Exclude<BellSoundId, 'silent'>[] = [
      'tibetan-bowl',
      'temple-gong',
      'crystal-bowl',
      'tingsha',
      'zen-woodblock',
    ]
    for (const s of sounds) {
      this.getWavUrl(s)
    }
  }

  /**
   * Call synchronously inside user tap handler ("Begin Session", "Ring", "Test Bowl").
   * Unlocks iOS HTML5 Media Playback pool + Web Audio route and keeps the session alive.
   */
  public unlock(keepSessionAlive = false): void {
    if (typeof window === 'undefined') return
    this.setIOSPlaybackSession()
    this.prewarmAllWavs()
    const silentUrl = this.ensureKeepAliveUrl()

    // Bless all 4 reusable <audio> channels inside the synchronous user gesture
    const pool = this.ensurePool()
    if (!this.poolBlessed) {
      this.poolBlessed = true
      for (const el of pool) {
        if (el.paused) {
          el.src = silentUrl
          el.volume = 0.01
          void el
            .play()
            .then(() => {
              if (el.src === silentUrl) {
                el.pause()
                el.currentTime = 0
              }
            })
            .catch((err: unknown) => {
              if ((err as { name?: string })?.name !== 'AbortError') {
                this.poolBlessed = false
              }
            })
        }
      }
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext
    if (AudioCtx) {
      if (!this.ctx) this.ctx = new AudioCtx()
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume()
      }
    }

    if (keepSessionAlive) {
      this.startKeepAlive()
    }
  }

  public startKeepAlive(): void {
    if (typeof window === 'undefined') return
    this.setIOSPlaybackSession()
    const silentUrl = this.ensureKeepAliveUrl()
    if (!this.keepAliveAudio) {
      const audio = new Audio(silentUrl)
      audio.loop = true
      audio.volume = 0.01
      audio.setAttribute('playsinline', 'true')
      this.keepAliveAudio = audio
    }
    void this.keepAliveAudio.play().catch(() => {
      // Ignored if called outside user gesture
    })

    // Also keep AudioContext hardware clock active with an inaudible oscillator
    if (this.ctx && !this.ctxKeepAliveOsc) {
      try {
        const osc = this.ctx.createOscillator()
        const gain = this.ctx.createGain()
        osc.frequency.value = 40
        gain.gain.value = 0.00001
        osc.connect(gain)
        gain.connect(this.ctx.destination)
        osc.start()
        this.ctxKeepAliveOsc = osc
      } catch {
        // Ignore if context closed
      }
    }
  }

  public stopKeepAlive(): void {
    if (this.keepAliveAudio) {
      try {
        this.keepAliveAudio.pause()
        this.keepAliveAudio.currentTime = 0
      } catch {
        // Ignore pause errors
      }
    }
    if (this.ctxKeepAliveOsc) {
      try {
        this.ctxKeepAliveOsc.stop()
        this.ctxKeepAliveOsc.disconnect()
      } catch {
        // Ignore stop errors
      }
      this.ctxKeepAliveOsc = null
    }
  }

  public stopAll(): void {
    for (const timerId of this.pendingTimers) {
      window.clearTimeout(timerId)
    }
    this.pendingTimers.clear()

    for (const player of this.audioPool) {
      try {
        player.pause()
        player.currentTime = 0
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  public playCue(
    cue: BellCue,
    volume = 0.85,
    onHaptic?: () => void,
    initialDelaySec = 0,
  ): void {
    onHaptic?.()
    if (cue.sound === 'silent' || volume <= 0.001 || typeof window === 'undefined') {
      return
    }
    const sound = cue.sound
    this.setIOSPlaybackSession()

    const spacingSec = sound === 'zen-woodblock' ? 0.65 : 2.1
    for (let strike = 0; strike < cue.strikes; strike += 1) {
      const delayMs = Math.round((initialDelaySec + strike * spacingSec) * 1000)
      if (delayMs <= 0) {
        this.triggerSingleStrike(sound, volume)
      } else {
        const id = window.setTimeout(() => {
          this.pendingTimers.delete(id)
          this.triggerSingleStrike(sound, volume)
        }, delayMs)
        this.pendingTimers.add(id)
      }
    }
  }

  public playCueSequence(
    cues: BellCue[],
    volume = 0.85,
    onHaptic?: () => void,
  ): void {
    let offsetSec = 0
    for (const cue of cues) {
      this.playCue(cue, volume, offsetSec === 0 ? onHaptic : undefined, offsetSec)
      const spacing = cue.sound === 'zen-woodblock' ? 0.65 : 2.1
      offsetSec += Math.max(1.3, cue.strikes * spacing * 0.75)
    }
  }

  private triggerSingleStrike(
    sound: Exclude<BellSoundId, 'silent'>,
    volume: number,
  ): void {
    const url = this.getWavUrl(sound)
    const clampedVol = Math.max(0.05, Math.min(1, volume))
    const pool = this.ensurePool()

    // Use next pre-blessed HTMLAudioElement channel from pool
    const player = pool[this.poolCursor % pool.length]
    this.poolCursor = (this.poolCursor + 1) % pool.length

    if (player) {
      try {
        player.pause()
        player.src = url
        player.currentTime = 0
        player.volume = clampedVol
        void player.play().catch(() => {
          this.playWebAudioFallback(sound, clampedVol)
        })
        return
      } catch {
        // Fall through to Web Audio fallback
      }
    }

    this.playWebAudioFallback(sound, clampedVol)
  }

  private playWebAudioFallback(
    sound: Exclude<BellSoundId, 'silent'>,
    volume: number,
  ): void {
    if (!this.ctx) return
    const run = () => {
      if (!this.ctx) return
      const now = this.ctx.currentTime
      const master = this.ctx.createGain()
      master.gain.setValueAtTime(volume * 0.75, now)
      master.connect(this.ctx.destination)
      for (const p of INSTRUMENT_PARTIALS[sound]) {
        const osc = this.ctx.createOscillator()
        const env = this.ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(p.freq, now)
        env.gain.setValueAtTime(0.0001, now)
        env.gain.linearRampToValueAtTime(p.gain * 0.4, now + 0.012)
        env.gain.exponentialRampToValueAtTime(0.0001, now + p.decay)
        osc.connect(env)
        env.connect(master)
        osc.start(now)
        osc.stop(now + p.decay + 0.05)
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(run)
    } else {
      run()
    }
  }
}

export const bellEngine = new IOSFirstBellEngine()

export function getBellName(id: BellSoundId): string {
  return BELL_INSTRUMENTS.find((b) => b.id === id)?.name ?? 'Bell'
}
