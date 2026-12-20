import type { AmbientMusicId } from '../types/timer'

export interface AmbientMusicOption {
  id: AmbientMusicId
  label: string
  shortLabel: string
  subtitle: string
}

export const AMBIENT_MUSIC_CATALOG: AmbientMusicOption[] = [
  {
    id: 'off',
    label: 'No Music (Bells Only)',
    shortLabel: 'Off',
    subtitle: 'Pure silence between meditation chimes',
  },
  {
    id: 'heart-opening',
    label: 'Heart Opening · Warm Rose',
    shortLabel: 'Heart Opening',
    subtitle: 'Continuous warm F-Lydian harmonic pad with gentle rose overtones',
  },
  {
    id: 'vagal-calm',
    label: 'Heart-Rate Slowing · Vagal Drift',
    shortLabel: 'Heart Slowing',
    subtitle: 'Continuous deep D-major warm drone for slow effortless breathing',
  },
  {
    id: 'earth-drone',
    label: 'Sacred Tanpura · 432 Hz',
    shortLabel: '432 Hz Drone',
    subtitle: 'Steady grounding 432 Hz fifths for sigil & pyramid focus',
  },
  {
    id: 'singing-bowls',
    label: 'Singing Bowl Halo',
    shortLabel: 'Bowl Halo',
    subtitle: 'Sustained Tibetan & crystal singing-bowl resonance',
  },
]

interface NavigatorWithAudioSession extends Navigator {
  audioSession?: {
    type: 'auto' | 'playback' | 'transient' | 'ambient' | 'play-and-record'
  }
}

function writeStereoWavHeader(
  view: DataView,
  numFrames: number,
  sampleRate: number,
): void {
  const numChannels = 2
  const bytesPerSample = 2
  const blockAlign = numChannels * bytesPerSample
  const byteRate = sampleRate * blockAlign
  const dataBytes = numFrames * blockAlign

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i))
    }
  }

  writeAscii(0, 'RIFF')
  view.setUint32(4, 36 + dataBytes, true)
  writeAscii(8, 'WAVE')
  writeAscii(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, byteRate, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true)
  writeAscii(36, 'data')
  view.setUint32(40, dataBytes, true)
}

/**
 * Quantizes any target frequency to an exact integer number of cycles over
 * `loopSeconds` so `t = 0` and `t = loopSeconds` match in phase and derivative.
 */
function quantizeLoopFreq(freqHz: number, loopSeconds: number): number {
  const cycles = Math.max(1, Math.round(freqHz * loopSeconds))
  return cycles / loopSeconds
}

interface VoiceSpec {
  freq: number
  amp: number
  /** Base stereo placement (-0.6 left .. +0.6 right) */
  pan: number
  /** Prime/coprime spatial pan drift cycles over loopSeconds */
  panCycles: number
  panPhase: number
  /** Optional subtle upper-harmonic shimmer depth (0 for steady foundation voices) */
  shimmerDepth: number
  shimmerCycles: number
  shimmerPhase: number
}

/**
 * Synthesizes a continuous, gap-free stereo 16-bit PCM soundscape.
 *
 * Key acoustic guarantees:
 * 1. Mono-safe stereo imaging: Left and Right share the exact quantized carrier
 *    frequency per voice with constant-sum panning `(0.5 - p) + (0.5 + p) === 1.0`,
 *    preventing the 0.1 Hz Left+Right beat cancellation that causes 10s dropouts
 *    on phone speakers.
 * 2. Zero global envelope troughs: Foundation root/fifth voices maintain 100% steady
 *    energy while upper chord voices shimmer gently with staggered prime periods.
 */
export function synthesizeAmbientLoopPcm(
  trackId: Exclude<AmbientMusicId, 'off'>,
  sampleRate = 16000,
  loopSeconds = 60,
): Int16Array {
  const frames = Math.floor(sampleRate * loopSeconds)
  const out = new Int16Array(frames * 2)
  const left = new Float32Array(frames)
  const right = new Float32Array(frames)

  let voices: VoiceSpec[] = []

  if (trackId === 'heart-opening') {
    // Warm F-Lydian / Fmaj9 Anahata continuous pad
    voices = [
      { freq: 87.31, amp: 0.34, pan: 0.0, panCycles: 1, panPhase: 0.0, shimmerDepth: 0.0, shimmerCycles: 1, shimmerPhase: 0.0 }, // F2 steady root
      { freq: 130.81, amp: 0.28, pan: -0.22, panCycles: 3, panPhase: 0.9, shimmerDepth: 0.0, shimmerCycles: 2, shimmerPhase: 0.5 }, // C3 steady fifth
      { freq: 174.61, amp: 0.30, pan: 0.20, panCycles: 2, panPhase: 1.8, shimmerDepth: 0.05, shimmerCycles: 3, shimmerPhase: 1.1 }, // F3 octave
      { freq: 220.0, amp: 0.24, pan: -0.32, panCycles: 5, panPhase: 2.6, shimmerDepth: 0.07, shimmerCycles: 5, shimmerPhase: 2.3 }, // A3 major 3rd
      { freq: 261.63, amp: 0.18, pan: 0.32, panCycles: 3, panPhase: 3.7, shimmerDepth: 0.07, shimmerCycles: 7, shimmerPhase: 3.4 }, // C4
      { freq: 329.63, amp: 0.11, pan: -0.26, panCycles: 5, panPhase: 4.4, shimmerDepth: 0.08, shimmerCycles: 11, shimmerPhase: 0.7 }, // E4 maj7 warmth
      { freq: 392.0, amp: 0.12, pan: 0.25, panCycles: 7, panPhase: 1.4, shimmerDepth: 0.08, shimmerCycles: 7, shimmerPhase: 4.8 }, // G4 add9
      { freq: 528.0, amp: 0.045, pan: 0.28, panCycles: 7, panPhase: 2.9, shimmerDepth: 0.09, shimmerCycles: 13, shimmerPhase: 1.9 }, // Soft 528 Hz halo
    ]
  } else if (trackId === 'vagal-calm') {
    // Deep Dmaj9 continuous warm blanket
    voices = [
      { freq: 73.42, amp: 0.38, pan: 0.0, panCycles: 1, panPhase: 0.0, shimmerDepth: 0.0, shimmerCycles: 1, shimmerPhase: 0.0 }, // D2 steady root
      { freq: 110.0, amp: 0.31, pan: -0.24, panCycles: 2, panPhase: 1.3, shimmerDepth: 0.0, shimmerCycles: 3, shimmerPhase: 0.8 }, // A2 steady fifth
      { freq: 146.83, amp: 0.28, pan: 0.24, panCycles: 3, panPhase: 2.5, shimmerDepth: 0.05, shimmerCycles: 5, shimmerPhase: 1.9 }, // D3
      { freq: 185.0, amp: 0.20, pan: -0.34, panCycles: 5, panPhase: 3.9, shimmerDepth: 0.07, shimmerCycles: 7, shimmerPhase: 3.1 }, // F#3
      { freq: 246.94, amp: 0.13, pan: 0.30, panCycles: 3, panPhase: 0.7, shimmerDepth: 0.08, shimmerCycles: 11, shimmerPhase: 4.2 }, // B3 warm 6th
      { freq: 329.63, amp: 0.08, pan: -0.20, panCycles: 7, panPhase: 2.1, shimmerDepth: 0.08, shimmerCycles: 13, shimmerPhase: 1.5 }, // E4 9th
    ]
  } else if (trackId === 'earth-drone') {
    // 432 Hz reference C-G-C-E continuous tanpura drone
    voices = [
      { freq: 64.22, amp: 0.36, pan: 0.0, panCycles: 1, panPhase: 0.0, shimmerDepth: 0.0, shimmerCycles: 1, shimmerPhase: 0.0 }, // C2
      { freq: 96.22, amp: 0.33, pan: -0.20, panCycles: 2, panPhase: 1.0, shimmerDepth: 0.0, shimmerCycles: 3, shimmerPhase: 0.6 }, // G2
      { freq: 128.43, amp: 0.30, pan: 0.20, panCycles: 3, panPhase: 2.2, shimmerDepth: 0.04, shimmerCycles: 5, shimmerPhase: 1.7 }, // C3
      { freq: 192.43, amp: 0.22, pan: -0.30, panCycles: 5, panPhase: 3.4, shimmerDepth: 0.06, shimmerCycles: 7, shimmerPhase: 2.8 }, // G3
      { freq: 256.87, amp: 0.14, pan: 0.28, panCycles: 7, panPhase: 4.3, shimmerDepth: 0.07, shimmerCycles: 11, shimmerPhase: 3.9 }, // C4
      { freq: 323.63, amp: 0.08, pan: -0.18, panCycles: 5, panPhase: 1.6, shimmerDepth: 0.07, shimmerCycles: 13, shimmerPhase: 0.9 }, // E4
    ]
  } else {
    // singing-bowls: Sustained Tibetan & Crystal bowl resonance
    voices = [
      { freq: 110.0, amp: 0.28, pan: 0.0, panCycles: 1, panPhase: 0.2, shimmerDepth: 0.0, shimmerCycles: 1, shimmerPhase: 0.0 },
      { freq: 165.0, amp: 0.24, pan: 0.22, panCycles: 2, panPhase: 1.5, shimmerDepth: 0.0, shimmerCycles: 3, shimmerPhase: 0.9 },
      { freq: 220.0, amp: 0.30, pan: -0.26, panCycles: 3, panPhase: 1.1, shimmerDepth: 0.05, shimmerCycles: 5, shimmerPhase: 1.8 },
      { freq: 330.0, amp: 0.21, pan: 0.28, panCycles: 5, panPhase: 2.4, shimmerDepth: 0.06, shimmerCycles: 7, shimmerPhase: 2.9 },
      { freq: 432.0, amp: 0.15, pan: -0.34, panCycles: 7, panPhase: 3.7, shimmerDepth: 0.07, shimmerCycles: 11, shimmerPhase: 4.1 },
      { freq: 648.0, amp: 0.06, pan: 0.32, panCycles: 5, panPhase: 0.9, shimmerDepth: 0.08, shimmerCycles: 13, shimmerPhase: 2.2 },
    ]
  }

  for (const v of voices) {
    const fQ = quantizeLoopFreq(v.freq, loopSeconds)
    const w = 2 * Math.PI * fQ
    const wPan = (2 * Math.PI * v.panCycles) / loopSeconds
    const wShim = (2 * Math.PI * v.shimmerCycles) / loopSeconds

    // Fixed per-voice phase offset prevents all sines peaking identically at t = 0
    const carrierPhase = v.panPhase * 1.37

    for (let i = 0; i < frames; i += 1) {
      const t = i / sampleRate
      const mod =
        v.shimmerDepth > 0
          ? 1 - v.shimmerDepth * 0.5 + v.shimmerDepth * 0.5 * Math.sin(wShim * t + v.shimmerPhase)
          : 1.0
      // Constant-sum stereo panning: (0.5 - p) + (0.5 + p) === 1.0 -> zero mono cancellation!
      const p = Math.max(-0.42, Math.min(0.42, v.pan * 0.55 + 0.14 * Math.sin(wPan * t + v.panPhase)))
      const sample = Math.sin(w * t + carrierPhase) * v.amp * mod
      left[i] += sample * (0.5 - p) * 2
      right[i] += sample * (0.5 + p) * 2
    }
  }

  let peak = 0.001
  for (let i = 0; i < frames; i += 1) {
    const m = Math.max(Math.abs(left[i]), Math.abs(right[i]))
    if (m > peak) peak = m
  }

  // Gentle meditative headroom (-5.5 dBFS peak) so bells always ring clearly above the pad
  const scale = (0.53 / peak) * 32767
  for (let i = 0; i < frames; i += 1) {
    out[i * 2] = Math.max(-32767, Math.min(32767, Math.round(left[i] * scale)))
    out[i * 2 + 1] = Math.max(-32767, Math.min(32767, Math.round(right[i] * scale)))
  }

  return out
}

/**
 * Gapless meditative music player.
 * Uses Web Audio API `AudioBufferSourceNode` (`loop = true`) for 0-sample hardware-level
 * gapless looping & working volume control on iOS Safari, paired with a synchronized
 * `<audio loop>` element fallback so music continues seamlessly even if iOS locks the screen.
 */
class AmbientMusicPlayer {
  private ctx: AudioContext | null = null
  private gainNode: GainNode | null = null
  private sourceNode: AudioBufferSourceNode | null = null
  private pcmCache = new Map<Exclude<AmbientMusicId, 'off'>, Int16Array>()
  private bufferCache = new Map<Exclude<AmbientMusicId, 'off'>, AudioBuffer>()
  private blobUrlCache = new Map<Exclude<AmbientMusicId, 'off'>, string>()
  private fallbackAudioEl: HTMLAudioElement | null = null

  private currentTrack: AmbientMusicId = 'off'
  private currentVolume = 0.45
  private isPlaying = false
  private previewTimer: number | null = null
  private visibilityBound = false
  private fallbackBlessed = false

  private readonly sampleRate = 16000
  private readonly loopSeconds = 60

  private setIOSPlaybackPriority(): void {
    if (typeof navigator === 'undefined') return
    const nav = navigator as NavigatorWithAudioSession
    if (nav.audioSession) {
      try {
        nav.audioSession.type = 'playback'
      } catch {
        // Ignore
      }
    }
  }

  private getPcm(trackId: Exclude<AmbientMusicId, 'off'>): Int16Array {
    let pcm = this.pcmCache.get(trackId)
    if (!pcm) {
      pcm = synthesizeAmbientLoopPcm(trackId, this.sampleRate, this.loopSeconds)
      this.pcmCache.set(trackId, pcm)
    }
    return pcm
  }

  private ensureWebAudio(): AudioContext | null {
    if (typeof window === 'undefined') return null
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext
    if (!Ctor) return null

    if (!this.ctx) {
      try {
        this.ctx = new Ctor()
        this.gainNode = this.ctx.createGain()
        this.gainNode.gain.value = this.currentVolume
        this.gainNode.connect(this.ctx.destination)
      } catch {
        return null
      }
    }
    return this.ctx
  }

  private getAudioBuffer(
    ctx: AudioContext,
    trackId: Exclude<AmbientMusicId, 'off'>,
  ): AudioBuffer {
    let buf = this.bufferCache.get(trackId)
    if (!buf) {
      const pcm = this.getPcm(trackId)
      const frames = pcm.length / 2
      buf = ctx.createBuffer(2, frames, this.sampleRate)
      const chL = buf.getChannelData(0)
      const chR = buf.getChannelData(1)
      const inv = 1 / 32768
      for (let i = 0; i < frames; i += 1) {
        chL[i] = pcm[i * 2] * inv
        chR[i] = pcm[i * 2 + 1] * inv
      }
      this.bufferCache.set(trackId, buf)
    }
    return buf
  }

  private ensureFallbackAudioEl(): HTMLAudioElement | null {
    if (typeof document === 'undefined') return null
    if (!this.fallbackAudioEl) {
      const el = document.createElement('audio')
      el.id = 'stillness-ambient-music-audio'
      el.loop = true
      el.preload = 'auto'
      el.setAttribute('playsinline', 'true')
      el.style.display = 'none'
      document.body.appendChild(el)
      this.fallbackAudioEl = el
    }
    if (!this.visibilityBound && typeof document !== 'undefined') {
      this.visibilityBound = true
      document.addEventListener('visibilitychange', () => {
        if (!this.isPlaying || this.currentTrack === 'off') return
        if (document.visibilityState === 'hidden') {
          // Hand over smoothly to <audio> if iOS suspends Web Audio on screen lock
          this.stopWebSourceOnly()
          this.startFallbackEl(this.currentTrack, this.currentVolume)
        } else {
          // Restore sample-accurate 0-gap Web Audio loop when screen wakes
          this.pauseFallbackEl()
          this.startWebSource(this.currentTrack, this.currentVolume)
        }
      })
    }
    return this.fallbackAudioEl
  }

  private getTrackBlobUrl(trackId: Exclude<AmbientMusicId, 'off'>): string {
    let url = this.blobUrlCache.get(trackId)
    if (!url) {
      const pcm = this.getPcm(trackId)
      const frames = pcm.length / 2
      const buffer = new ArrayBuffer(44 + pcm.byteLength)
      writeStereoWavHeader(new DataView(buffer), frames, this.sampleRate)
      new Int16Array(buffer, 44, pcm.length).set(pcm)
      url = URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }))
      this.blobUrlCache.set(trackId, url)
    }
    return url
  }

  private startFallbackEl(
    trackId: Exclude<AmbientMusicId, 'off'>,
    volume: number,
  ): void {
    const el = this.ensureFallbackAudioEl()
    if (!el) return
    const nextUrl = this.getTrackBlobUrl(trackId)
    if (el.src !== nextUrl) {
      el.src = nextUrl
    }
    el.loop = true
    el.volume = Math.max(0.02, Math.min(1, volume))
    if (el.paused) {
      void el.play().catch(() => {})
    }
  }

  private pauseFallbackEl(): void {
    if (this.fallbackAudioEl && !this.fallbackAudioEl.paused) {
      this.fallbackAudioEl.pause()
    }
  }

  private stopWebSourceOnly(): void {
    if (this.sourceNode) {
      try {
        this.sourceNode.stop()
        this.sourceNode.disconnect()
      } catch {
        // Ignore
      }
      this.sourceNode = null
    }
  }

  private startWebSource(
    trackId: Exclude<AmbientMusicId, 'off'>,
    volume: number,
  ): boolean {
    const ctx = this.ensureWebAudio()
    if (!ctx || !this.gainNode) return false

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {})
    }

    this.stopWebSourceOnly()
    const buffer = this.getAudioBuffer(ctx, trackId)
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true
    src.loopStart = 0
    src.loopEnd = buffer.duration
    src.connect(this.gainNode)

    const safeVol = Math.max(0.02, Math.min(1, volume))
    const now = ctx.currentTime
    this.gainNode.gain.cancelScheduledValues(now)
    this.gainNode.gain.setValueAtTime(0.001, now)
    this.gainNode.gain.linearRampToValueAtTime(safeVol, now + 0.35)

    src.start(0)
    this.sourceNode = src
    return true
  }

  private clearPreviewTimer(): void {
    if (this.previewTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.previewTimer)
      this.previewTimer = null
    }
  }

  public startOrSwitch(trackId: AmbientMusicId, volume: number): void {
    this.clearPreviewTimer()
    this.currentVolume = Math.max(0.02, Math.min(1, volume))

    if (trackId === 'off') {
      this.stop()
      return
    }

    // If same track is already playing, just update volume smoothly without restarting!
    if (this.isPlaying && this.currentTrack === trackId) {
      this.setVolume(this.currentVolume)
      return
    }

    this.currentTrack = trackId
    this.isPlaying = true
    this.setIOSPlaybackPriority()

    // Prime & bless fallback <audio> element during user gesture so lock-screen handover works on iOS
    const fallbackEl = this.ensureFallbackAudioEl()
    if (
      typeof document !== 'undefined' &&
      document.visibilityState === 'hidden'
    ) {
      this.stopWebSourceOnly()
      this.startFallbackEl(trackId, this.currentVolume)
      return
    }

    this.pauseFallbackEl()
    const startedWeb = this.startWebSource(trackId, this.currentVolume)
    if (!startedWeb) {
      this.startFallbackEl(trackId, this.currentVolume)
    } else if (!this.fallbackBlessed && fallbackEl) {
      this.fallbackBlessed = true
      fallbackEl.src = this.getTrackBlobUrl(trackId)
      fallbackEl.muted = true
      void fallbackEl
        .play()
        .then(() => {
          if (document.visibilityState !== 'hidden' && this.sourceNode) {
            fallbackEl.pause()
            fallbackEl.currentTime = 0
          }
          fallbackEl.muted = false
        })
        .catch(() => {
          fallbackEl.muted = false
          this.fallbackBlessed = false
        })
    }
  }

  /** Plays a gentle 4.5-second preview when selecting music before starting a session */
  public previewSnippet(trackId: AmbientMusicId, volume: number): void {
    this.clearPreviewTimer()
    if (trackId === 'off') {
      this.stop()
      return
    }
    this.isPlaying = false // force fresh start for preview tap
    this.startOrSwitch(trackId, volume)
    if (typeof window !== 'undefined') {
      this.previewTimer = window.setTimeout(() => {
        this.stop()
      }, 4500)
    }
  }

  public setVolume(volume: number): void {
    this.currentVolume = Math.max(0.02, Math.min(1, volume))
    if (this.ctx && this.gainNode) {
      const now = this.ctx.currentTime
      this.gainNode.gain.cancelScheduledValues(now)
      this.gainNode.gain.setTargetAtTime(this.currentVolume, now, 0.08)
    }
    if (this.fallbackAudioEl) {
      this.fallbackAudioEl.volume = this.currentVolume
    }
  }

  public pause(): void {
    this.clearPreviewTimer()
    this.isPlaying = false
    this.stopWebSourceOnly()
    this.pauseFallbackEl()
  }

  public resume(): void {
    if (this.currentTrack === 'off') return
    this.startOrSwitch(this.currentTrack, this.currentVolume)
  }

  public stop(): void {
    this.clearPreviewTimer()
    this.isPlaying = false
    this.currentTrack = 'off'
    this.stopWebSourceOnly()
    this.pauseFallbackEl()
  }
}

export const ambientMusicEngine = new AmbientMusicPlayer()
