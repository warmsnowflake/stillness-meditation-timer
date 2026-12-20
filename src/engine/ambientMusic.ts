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
    subtitle: 'Warm F-Lydian harmonic pad with 6-breath/min coherence swell',
  },
  {
    id: 'vagal-calm',
    label: 'Heart-Rate Slowing · Vagal Drift',
    shortLabel: 'Heart Slowing',
    subtitle: 'Deep 0.1 Hz parasympathetic wave to gently slow pulse',
  },
  {
    id: 'earth-drone',
    label: 'Sacred Tanpura · 432 Hz',
    shortLabel: '432 Hz Drone',
    subtitle: 'Grounding warm harmonic fifths for sigil & breath focus',
  },
  {
    id: 'singing-bowls',
    label: 'Singing Bowl Halo',
    shortLabel: 'Bowl Halo',
    subtitle: 'Soft sustained Tibetan & crystal singing-bowl resonance',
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
 * `loopSeconds` so `t = 0` and `t = loopSeconds` match in phase and derivative,
 * producing a mathematically seamless zero-click loop.
 */
function quantizeLoopFreq(freqHz: number, loopSeconds: number): number {
  const cycles = Math.max(1, Math.round(freqHz * loopSeconds))
  return cycles / loopSeconds
}

interface VoiceSpec {
  freq: number
  amp: number
  pan: number // -1 left .. +1 right
  lfoCycles: number
  lfoPhase: number
  detuneCycles?: number
}

/**
 * Synthesizes a 20-second stereo 16-bit PCM buffer for a given meditative soundscape.
 * All frequencies and LFOs complete an exact integer number of cycles in 20.0s.
 */
export function synthesizeAmbientLoopPcm(
  trackId: Exclude<AmbientMusicId, 'off'>,
  sampleRate = 22050,
  loopSeconds = 20,
): Int16Array {
  const frames = Math.floor(sampleRate * loopSeconds)
  const out = new Int16Array(frames * 2)
  const left = new Float32Array(frames)
  const right = new Float32Array(frames)

  let voices: VoiceSpec[] = []
  let breathDepth = 0.22
  let breathCycles = 2 // 2 cycles per 20s = 0.10 Hz (6 breaths/min HeartMath coherence!)

  if (trackId === 'heart-opening') {
    // Warm F-Lydian / Major-9th Anahata pad + gentle 528/639 Hz upper shimmer
    breathDepth = 0.28
    breathCycles = 2
    voices = [
      { freq: 87.31, amp: 0.34, pan: 0.0, lfoCycles: 1, lfoPhase: 0.0, detuneCycles: 1 }, // F2
      { freq: 130.81, amp: 0.26, pan: -0.25, lfoCycles: 2, lfoPhase: 0.8, detuneCycles: 1 }, // C3
      { freq: 174.61, amp: 0.32, pan: 0.22, lfoCycles: 2, lfoPhase: 1.7, detuneCycles: 2 }, // F3
      { freq: 220.0, amp: 0.26, pan: -0.35, lfoCycles: 3, lfoPhase: 2.4, detuneCycles: 2 }, // A3 (warm major 3rd)
      { freq: 261.63, amp: 0.20, pan: 0.35, lfoCycles: 2, lfoPhase: 3.6, detuneCycles: 1 }, // C4
      { freq: 392.0, amp: 0.13, pan: -0.2, lfoCycles: 3, lfoPhase: 4.5, detuneCycles: 2 }, // G4 (add9 warmth)
      { freq: 528.0, amp: 0.06, pan: 0.3, lfoCycles: 4, lfoPhase: 1.1, detuneCycles: 3 }, // Gentle 528 Hz shimmer
      { freq: 639.0, amp: 0.04, pan: -0.3, lfoCycles: 3, lfoPhase: 2.9, detuneCycles: 2 }, // Heart-connection overtone
    ]
  } else if (trackId === 'vagal-calm') {
    // Deep Dmaj9 low-pass parasympathetic wave (slows heart rate)
    breathDepth = 0.35
    breathCycles = 2 // 10s slow vagal breath swell
    voices = [
      { freq: 73.42, amp: 0.38, pan: 0.0, lfoCycles: 1, lfoPhase: 0.0, detuneCycles: 1 }, // D2
      { freq: 110.0, amp: 0.30, pan: -0.28, lfoCycles: 2, lfoPhase: 1.2, detuneCycles: 1 }, // A2
      { freq: 146.83, amp: 0.28, pan: 0.28, lfoCycles: 2, lfoPhase: 2.4, detuneCycles: 1 }, // D3
      { freq: 185.0, amp: 0.21, pan: -0.35, lfoCycles: 1, lfoPhase: 3.8, detuneCycles: 2 }, // F#3
      { freq: 246.94, amp: 0.13, pan: 0.32, lfoCycles: 2, lfoPhase: 0.7, detuneCycles: 1 }, // B3 (warm 6th)
      { freq: 329.63, amp: 0.08, pan: -0.18, lfoCycles: 3, lfoPhase: 2.1, detuneCycles: 2 }, // E4 (9th)
    ]
  } else if (trackId === 'earth-drone') {
    // 432 Hz reference C-G-C-E grounding shruti/tanpura fifths
    breathDepth = 0.16
    breathCycles = 1
    voices = [
      { freq: 64.22, amp: 0.36, pan: 0.0, lfoCycles: 1, lfoPhase: 0.0, detuneCycles: 1 }, // C2 (432)
      { freq: 96.22, amp: 0.32, pan: -0.22, lfoCycles: 2, lfoPhase: 1.0, detuneCycles: 1 }, // G2
      { freq: 128.43, amp: 0.30, pan: 0.22, lfoCycles: 2, lfoPhase: 2.1, detuneCycles: 2 }, // C3
      { freq: 192.43, amp: 0.22, pan: -0.32, lfoCycles: 3, lfoPhase: 3.3, detuneCycles: 2 }, // G3
      { freq: 256.87, amp: 0.14, pan: 0.30, lfoCycles: 3, lfoPhase: 4.2, detuneCycles: 2 }, // C4
      { freq: 323.63, amp: 0.09, pan: -0.15, lfoCycles: 4, lfoPhase: 1.6, detuneCycles: 3 }, // E4
    ]
  } else {
    // singing-bowls: Distant sustained Tibetan & Crystal bowl halo
    breathDepth = 0.24
    breathCycles = 2
    voices = [
      { freq: 110.0, amp: 0.26, pan: 0.0, lfoCycles: 1, lfoPhase: 0.2, detuneCycles: 1 },
      { freq: 220.0, amp: 0.32, pan: -0.3, lfoCycles: 2, lfoPhase: 1.1, detuneCycles: 2 },
      { freq: 330.0, amp: 0.22, pan: 0.3, lfoCycles: 3, lfoPhase: 2.3, detuneCycles: 2 },
      { freq: 432.0, amp: 0.18, pan: -0.36, lfoCycles: 2, lfoPhase: 3.7, detuneCycles: 3 },
      { freq: 606.0, amp: 0.08, pan: 0.36, lfoCycles: 4, lfoPhase: 0.9, detuneCycles: 3 },
      { freq: 864.0, amp: 0.04, pan: -0.22, lfoCycles: 3, lfoPhase: 2.8, detuneCycles: 4 },
    ]
  }

  for (const v of voices) {
    const fL = quantizeLoopFreq(v.freq, loopSeconds)
    const fR = quantizeLoopFreq(
      v.freq + (v.detuneCycles ?? 1) / loopSeconds,
      loopSeconds,
    )
    const wL = 2 * Math.PI * fL
    const wR = 2 * Math.PI * fR
    const wLfo = (2 * Math.PI * v.lfoCycles) / loopSeconds
    const gainL = v.amp * Math.sqrt(0.5 * (1 - v.pan))
    const gainR = v.amp * Math.sqrt(0.5 * (1 + v.pan))

    for (let i = 0; i < frames; i += 1) {
      const t = i / sampleRate
      const mod = 0.78 + 0.22 * Math.sin(wLfo * t + v.lfoPhase)
      left[i] += Math.sin(wL * t) * gainL * mod
      right[i] += Math.sin(wR * t) * gainR * mod
    }
  }

  // Add soft periodic harmonic droplets for 'heart-opening' and 'singing-bowls'
  if (trackId === 'heart-opening' || trackId === 'singing-bowls') {
    const notes =
      trackId === 'heart-opening'
        ? [
            { t0: 2.0, freq: 523.25, pan: -0.35 },
            { t0: 7.0, freq: 659.25, pan: 0.35 },
            { t0: 12.0, freq: 587.33, pan: -0.25 },
            { t0: 16.5, freq: 783.99, pan: 0.25 },
          ]
        : [
            { t0: 3.0, freq: 440.0, pan: -0.3 },
            { t0: 13.0, freq: 659.25, pan: 0.3 },
          ]

    for (const note of notes) {
      const dur = 3.2
      if (note.t0 + dur >= loopSeconds) continue
      const nSamp = Math.floor(dur * sampleRate)
      const startFrame = Math.floor(note.t0 * sampleRate)
      const fQ = quantizeLoopFreq(note.freq, loopSeconds)
      const gL = 0.055 * Math.sqrt(0.5 * (1 - note.pan))
      const gR = 0.055 * Math.sqrt(0.5 * (1 + note.pan))
      for (let k = 0; k < nSamp; k += 1) {
        const dt = k / sampleRate
        // Smooth raised-cosine attack (0.35s) + exponential decay -> zero click
        const att = dt < 0.35 ? 0.5 - 0.5 * Math.cos((Math.PI * dt) / 0.35) : 1
        const dec = Math.exp(-1.45 * dt)
        // Smooth zero fade at end of droplet
        const endFade = k > nSamp - 400 ? (nSamp - k) / 400 : 1
        const env = att * dec * endFade
        const idx = (startFrame + k) % frames
        const tAbs = idx / sampleRate
        const s = Math.sin(2 * Math.PI * fQ * tAbs) * env
        left[idx] += s * gL
        right[idx] += s * gR
      }
    }
  }

  // Global breath-coherence envelope & peak normalization
  const wBreath = (2 * Math.PI * breathCycles) / loopSeconds
  let peak = 0.001
  for (let i = 0; i < frames; i += 1) {
    const t = i / sampleRate
    const swell = 1 - breathDepth * 0.5 + breathDepth * 0.5 * Math.sin(wBreath * t - Math.PI / 2)
    left[i] *= swell
    right[i] *= swell
    const m = Math.max(Math.abs(left[i]), Math.abs(right[i]))
    if (m > peak) peak = m
  }

  const scale = (0.72 / peak) * 32767
  for (let i = 0; i < frames; i += 1) {
    out[i * 2] = Math.max(-32767, Math.min(32767, Math.round(left[i] * scale)))
    out[i * 2 + 1] = Math.max(-32767, Math.min(32767, Math.round(right[i] * scale)))
  }

  return out
}

class AmbientMusicPlayer {
  private audioEl: HTMLAudioElement | null = null
  private blobUrlCache = new Map<Exclude<AmbientMusicId, 'off'>, string>()
  private currentTrack: AmbientMusicId = 'off'
  private previewTimer: number | null = null

  private ensureAudioEl(): HTMLAudioElement | null {
    if (typeof document === 'undefined') return null
    if (!this.audioEl) {
      const el = document.createElement('audio')
      el.id = 'stillness-ambient-music-audio'
      el.loop = true
      el.preload = 'auto'
      el.setAttribute('playsinline', 'true')
      el.style.display = 'none'
      document.body.appendChild(el)
      this.audioEl = el
    }
    return this.audioEl
  }

  private getTrackBlobUrl(trackId: Exclude<AmbientMusicId, 'off'>): string {
    let url = this.blobUrlCache.get(trackId)
    if (!url) {
      const sampleRate = 22050
      const loopSeconds = 20
      const pcm = synthesizeAmbientLoopPcm(trackId, sampleRate, loopSeconds)
      const frames = pcm.length / 2
      const buffer = new ArrayBuffer(44 + pcm.byteLength)
      writeStereoWavHeader(new DataView(buffer), frames, sampleRate)
      new Int16Array(buffer, 44, pcm.length).set(pcm)
      url = URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }))
      this.blobUrlCache.set(trackId, url)
    }
    return url
  }

  private clearPreviewTimer(): void {
    if (this.previewTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.previewTimer)
      this.previewTimer = null
    }
  }

  public startOrSwitch(trackId: AmbientMusicId, volume: number): void {
    this.clearPreviewTimer()
    this.currentTrack = trackId
    const el = this.ensureAudioEl()
    if (!el) return

    if (trackId === 'off') {
      el.pause()
      return
    }

    if (typeof navigator !== 'undefined') {
      const nav = navigator as NavigatorWithAudioSession
      if (nav.audioSession) {
        try {
          nav.audioSession.type = 'playback'
        } catch {
          // Ignore
        }
      }
    }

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

  /** Plays a gentle 4.5-second preview when selecting music before starting a session */
  public previewSnippet(trackId: AmbientMusicId, volume: number): void {
    this.clearPreviewTimer()
    if (trackId === 'off') {
      this.stop()
      return
    }
    this.startOrSwitch(trackId, volume)
    if (typeof window !== 'undefined') {
      this.previewTimer = window.setTimeout(() => {
        this.stop()
      }, 4500)
    }
  }

  public setVolume(volume: number): void {
    if (this.audioEl) {
      this.audioEl.volume = Math.max(0.02, Math.min(1, volume))
    }
  }

  public pause(): void {
    this.clearPreviewTimer()
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause()
    }
  }

  public resume(): void {
    if (this.currentTrack === 'off') return
    if (this.audioEl && this.audioEl.paused) {
      void this.audioEl.play().catch(() => {})
    }
  }

  public stop(): void {
    this.clearPreviewTimer()
    this.currentTrack = 'off'
    if (this.audioEl) {
      this.audioEl.pause()
    }
  }
}

export const ambientMusicEngine = new AmbientMusicPlayer()
