import type {
  BellCue,
  BellSoundId,
  MeditationPreset,
  TimelineSegment,
} from '../types/timer'
import { getFinalActivePhaseBell } from './timeline'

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

function writeWavHeader(view: DataView, numSamples: number, sampleRate: number): void {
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
}

function synthesizeInstrumentPcm(
  sound: Exclude<BellSoundId, 'silent'>,
  sampleRate: number,
): Int16Array {
  const partials = INSTRUMENT_PARTIALS[sound]
  const durationSec = sound === 'zen-woodblock' ? 0.55 : 4.8
  const totalSamples = Math.floor(sampleRate * durationSec)
  const floatBuf = new Float32Array(totalSamples)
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
        sound === 'zen-woodblock'
          ? p.freq * (1 - 0.14 * Math.min(1, t / 0.09))
          : p.freq
      val += Math.sin(2 * Math.PI * freq * t) * env
    }
    if (t < 0.012) {
      val += Math.sin(2 * Math.PI * 1680 * t) * (1 - t / 0.012) * 0.25
    }
    floatBuf[i] = val
    const abs = Math.abs(val)
    if (abs > peak) peak = abs
  }

  const norm = (0.92 / peak) * 0x7fff
  const pcm = new Int16Array(totalSamples)
  for (let i = 0; i < totalSamples; i += 1) {
    pcm[i] = Math.max(-32767, Math.min(32767, Math.round(floatBuf[i] * norm)))
  }
  return pcm
}

export interface ScheduledStrike {
  timeSec: number
  sound: Exclude<BellSoundId, 'silent'>
}

/**
 * Extracts every single bell strike timestamp across the entire session timeline
 * so all chimes can be baked directly into a single uninterrupted foreground-priority
 * iOS Media Playback audio track (plays reliably even when the iPhone screen locks!).
 */
export function extractSessionStrikes(
  segments: TimelineSegment[],
  preset: MeditationPreset,
): ScheduledStrike[] {
  const strikes: ScheduledStrike[] = []

  const pushCueAt = (baseSec: number, cue: BellCue) => {
    if (cue.sound === 'silent') return
    const spacing = cue.sound === 'zen-woodblock' ? 0.65 : 2.1
    for (let s = 0; s < cue.strikes; s += 1) {
      strikes.push({
        timeSec: baseSec + s * spacing,
        sound: cue.sound,
      })
    }
  }

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i]
    if (seg.onEnterBell) {
      pushCueAt(seg.startOffsetMs / 1000, seg.onEnterBell)
    }

    if (seg.onCompleteBell) {
      const endSec = seg.endOffsetMs / 1000
      const isVeryEndWithoutEndPhase =
        i === segments.length - 1 &&
        !preset.suppressFinalIntervalBell &&
        preset.coolDownSeconds === 0

      if (isVeryEndWithoutEndPhase) {
        const finalIntervalCue = getFinalActivePhaseBell(preset)
        pushCueAt(endSec, finalIntervalCue)
        const gap =
          finalIntervalCue.sound === 'zen-woodblock' ? 0.65 : 2.1
        const offset = Math.max(1.35, finalIntervalCue.strikes * gap * 0.75)
        pushCueAt(endSec + offset, seg.onCompleteBell)
      } else {
        pushCueAt(endSec, seg.onCompleteBell)
      }
    }
  }

  return strikes
}

interface NavigatorWithAudioSession extends Navigator {
  audioSession?: {
    type:
      | 'auto'
      | 'playback'
      | 'transient'
      | 'transient-solo'
      | 'ambient'
      | 'play-and-record'
  }
}

export interface SessionMediaCallbacks {
  onTimeUpdate?: (elapsedMs: number) => void
  onRemotePlay?: () => void
  onRemotePause?: () => void
  onRemoteSkip?: () => void
}

/**
 * Converts a 0.02..1.00 UI Bell Volume slider value into a perceptual digital
 * amplitude multiplier (x^1.65) so 20% genuinely sounds whisper-soft beneath
 * an 80%+ soundscape on iPhone (where HTMLAudioElement.volume is read-only 1.0).
 */
export function computePerceptualBellGain(volume: number): number {
  if (volume <= 0.001) return 0
  const clamped = Math.max(0.02, Math.min(1, volume))
  return Math.pow(clamped, 1.65)
}

class HighPriorityIOSBellEngine {
  private pcmCache = new Map<string, Int16Array>()
  private previewPool: HTMLAudioElement[] = []
  private previewCursor = 0
  private pendingPreviewTimers = new Set<number>()

  /** Web Audio context + cached AudioBuffers for true iOS digital volume on previews & manual strikes */
  private previewCtx: AudioContext | null = null
  private previewBufferCache = new Map<Exclude<BellSoundId, 'silent'>, AudioBuffer>()
  private activePreviewSources = new Set<AudioBufferSourceNode>()

  /** Persistent DOM-attached <audio> element for high-priority iOS background/lock-screen playback */
  private sessionAudioEl: HTMLAudioElement | null = null
  private sessionBlobUrl: string | null = null
  private sessionCallbacks: SessionMediaCallbacks = {}
  private activeSessionParams: {
    segments: TimelineSegment[]
    preset: MeditationPreset
    callbacks: SessionMediaCallbacks
    volume: number
  } | null = null
  private volumeHotSwapTimer: number | null = null

  private setIOSPlaybackPriority(): void {
    if (typeof navigator === 'undefined') return
    const nav = navigator as NavigatorWithAudioSession
    if (nav.audioSession) {
      try {
        nav.audioSession.type = 'playback'
      } catch {
        // Ignore on unsupported browsers
      }
    }
  }

  private getInstrumentPcm(
    sound: Exclude<BellSoundId, 'silent'>,
    sampleRate: number,
  ): Int16Array {
    const key = `${sound}@${sampleRate}`
    let pcm = this.pcmCache.get(key)
    if (!pcm) {
      pcm = synthesizeInstrumentPcm(sound, sampleRate)
      this.pcmCache.set(key, pcm)
    }
    return pcm
  }

  private ensurePreviewAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext
    if (!Ctor) return null
    if (!this.previewCtx) {
      try {
        this.previewCtx = new Ctor()
      } catch {
        return null
      }
    }
    if (this.previewCtx.state === 'suspended') {
      void this.previewCtx.resume().catch(() => {})
    }
    return this.previewCtx
  }

  private getPreviewAudioBuffer(
    ctx: AudioContext,
    sound: Exclude<BellSoundId, 'silent'>,
  ): AudioBuffer {
    let buf = this.previewBufferCache.get(sound)
    if (!buf) {
      const sampleRate = 22050
      const pcm = this.getInstrumentPcm(sound, sampleRate)
      buf = ctx.createBuffer(1, pcm.length, sampleRate)
      const ch = buf.getChannelData(0)
      for (let i = 0; i < pcm.length; i += 1) {
        ch[i] = pcm[i] / 32768
      }
      this.previewBufferCache.set(sound, buf)
    }
    return buf
  }

  private buildScaledPreviewWavUrl(
    sound: Exclude<BellSoundId, 'silent'>,
    gain: number,
  ): string {
    const sampleRate = 22050
    const pcm = this.getInstrumentPcm(sound, sampleRate)
    const buf = new ArrayBuffer(44 + pcm.length * 2)
    writeWavHeader(new DataView(buf), pcm.length, sampleRate)
    const out = new Int16Array(buf, 44, pcm.length)
    for (let i = 0; i < pcm.length; i += 1) {
      const s = Math.round(pcm[i] * gain)
      out[i] = s > 32767 ? 32767 : s < -32767 ? -32767 : s
    }
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }))
  }

  private ensureSessionAudioElement(): HTMLAudioElement | null {
    if (typeof document === 'undefined') return null
    if (!this.sessionAudioEl) {
      const el = document.createElement('audio')
      el.id = 'stillness-foreground-session-audio'
      el.setAttribute('playsinline', 'true')
      el.preload = 'auto'
      el.style.display = 'none'
      el.addEventListener('timeupdate', () => {
        this.sessionCallbacks.onTimeUpdate?.(el.currentTime * 1000)
      })
      document.body.appendChild(el)
      this.sessionAudioEl = el
    }
    return this.sessionAudioEl
  }

  private ensurePreviewPool(): HTMLAudioElement[] {
    if (this.previewPool.length === 0 && typeof document !== 'undefined') {
      for (let i = 0; i < 3; i += 1) {
        const el = new Audio()
        el.setAttribute('playsinline', 'true')
        el.preload = 'auto'
        this.previewPool.push(el)
      }
    }
    return this.previewPool
  }

  public unlock(): void {
    if (typeof window === 'undefined') return
    this.setIOSPlaybackPriority()
    this.ensureSessionAudioElement()
    this.ensurePreviewAudioContext()
    this.ensurePreviewPool()
  }

  /**
   * Synthesizes the continuous foreground-priority session WAV buffer with digital
   * perceptual bell gain baked directly into every chime strike (so iPhone hardware,
   * which ignores HTMLAudioElement.volume, honors 5%..100% bell volume independently
   * of the soundscape even while the screen is locked!).
   */
  public buildSessionWavBuffer(
    segments: TimelineSegment[],
    preset: MeditationPreset,
    volume: number,
    initialOffsetSec = 0,
  ): { buffer: ArrayBuffer; maxAudioSec: number; sessionDurationSec: number } {
    const sessionDurationSec =
      segments.length > 0 ? segments[segments.length - 1].endOffsetMs / 1000 : 60
    const strikes = extractSessionStrikes(segments, preset)

    let maxAudioSec = sessionDurationSec + 1
    for (const st of strikes) {
      const tail = st.sound === 'zen-woodblock' ? 0.8 : 5.0
      if (st.timeSec + tail > maxAudioSec) {
        maxAudioSec = st.timeSec + tail
      }
    }

    const sampleRate =
      maxAudioSec <= 1200 ? 16000 : maxAudioSec <= 2700 ? 11025 : 8000
    const totalSamples = Math.ceil(maxAudioSec * sampleRate)
    const buffer = new ArrayBuffer(44 + totalSamples * 2)
    writeWavHeader(new DataView(buffer), totalSamples, sampleRate)
    const pcm = new Int16Array(buffer, 44, totalSamples)

    // Keep -72 dBFS (amplitude ±8) smooth 32 Hz wake-priority carrier unscaled so iOS
    // mediaserverd never drops lock-screen wake priority even at very soft 5% bell volume.
    const carrierSec = new Int16Array(sampleRate)
    for (let i = 0; i < sampleRate; i += 1) {
      carrierSec[i] = Math.round(Math.sin((2 * Math.PI * 32 * i) / sampleRate) * 8)
    }
    for (let offset = 0; offset < totalSamples; offset += sampleRate) {
      const remaining = totalSamples - offset
      if (remaining >= sampleRate) {
        pcm.set(carrierSec, offset)
      } else {
        pcm.set(carrierSec.subarray(0, remaining), offset)
      }
    }

    const bellGain = computePerceptualBellGain(volume)
    const minStrikeSec = initialOffsetSec > 0.15 ? initialOffsetSec + 0.02 : 0
    for (const st of strikes) {
      if (st.timeSec < minStrikeSec) continue
      const instPcm = this.getInstrumentPcm(st.sound, sampleRate)
      const startIdx = Math.max(0, Math.floor(st.timeSec * sampleRate))
      const endIdx = Math.min(totalSamples, startIdx + instPcm.length)
      for (let idx = startIdx; idx < endIdx; idx += 1) {
        const scaledSample = Math.round(instPcm[idx - startIdx] * bellGain)
        const mixed = pcm[idx] + scaledSample
        pcm[idx] = mixed > 32767 ? 32767 : mixed < -32767 ? -32767 : mixed
      }
    }

    return { buffer, maxAudioSec, sessionDurationSec }
  }

  public startSessionTrack(
    segments: TimelineSegment[],
    preset: MeditationPreset,
    volume: number,
    callbacks: SessionMediaCallbacks,
    initialOffsetSec = 0,
    keepPaused = false,
  ): void {
    if (typeof window === 'undefined') return
    if (this.volumeHotSwapTimer !== null) {
      window.clearTimeout(this.volumeHotSwapTimer)
      this.volumeHotSwapTimer = null
    }
    this.setIOSPlaybackPriority()
    this.sessionCallbacks = callbacks
    const clampedVolume = Math.max(0.02, Math.min(1, volume))
    this.activeSessionParams = {
      segments,
      preset,
      callbacks,
      volume: clampedVolume,
    }

    const audioEl = this.ensureSessionAudioElement()
    if (!audioEl) return

    const { buffer, maxAudioSec, sessionDurationSec } = this.buildSessionWavBuffer(
      segments,
      preset,
      clampedVolume,
      initialOffsetSec,
    )

    if (this.sessionBlobUrl) {
      URL.revokeObjectURL(this.sessionBlobUrl)
    }
    this.sessionBlobUrl = URL.createObjectURL(
      new Blob([buffer], { type: 'audio/wav' }),
    )

    const clampedStart = Math.max(0, Math.min(initialOffsetSec, maxAudioSec - 0.5))
    audioEl.pause()
    audioEl.src = this.sessionBlobUrl
    // Keep HTMLAudioElement.volume at 1.0 on all platforms because perceptual gain
    // is baked directly into the WAV PCM samples (works on iOS + avoids double-scaling on desktop)
    audioEl.volume = 1.0
    audioEl.currentTime = clampedStart
    if (!keepPaused) {
      void audioEl.play().catch(() => {
        // Fallback if autoplay blocked
      })
    }

    this.configureMediaSession(
      preset.name,
      'Phase 1',
      sessionDurationSec,
      clampedStart,
      keepPaused ? 'paused' : 'playing',
    )
  }

  public setSessionVolume(volume: number): void {
    const clampedVolume = Math.max(0.02, Math.min(1, volume))
    if (
      !this.activeSessionParams ||
      !this.sessionAudioEl ||
      !this.sessionBlobUrl ||
      typeof window === 'undefined'
    ) {
      return
    }
    if (Math.abs(this.activeSessionParams.volume - clampedVolume) < 0.005) {
      return
    }
    if (this.volumeHotSwapTimer !== null) {
      window.clearTimeout(this.volumeHotSwapTimer)
    }
    // Debounce live mid-session slider drags so WAV hot-swap is instant & glitch-free
    this.volumeHotSwapTimer = window.setTimeout(() => {
      this.volumeHotSwapTimer = null
      const params = this.activeSessionParams
      const el = this.sessionAudioEl
      if (!params || !el || !this.sessionBlobUrl) return
      const wasPaused = el.paused
      const curSec = Number.isFinite(el.currentTime) ? el.currentTime : 0
      this.startSessionTrack(
        params.segments,
        params.preset,
        clampedVolume,
        params.callbacks,
        curSec,
        wasPaused,
      )
    }, 120)
  }

  public pauseSessionTrack(): void {
    if (this.sessionAudioEl && !this.sessionAudioEl.paused) {
      this.sessionAudioEl.pause()
    }
    this.updateMediaPlaybackState('paused')
  }

  public resumeSessionTrack(): void {
    this.setIOSPlaybackPriority()
    if (this.sessionAudioEl && this.sessionAudioEl.paused) {
      void this.sessionAudioEl.play().catch(() => {})
    }
    this.updateMediaPlaybackState('playing')
  }

  public seekSessionTrack(targetSeconds: number): void {
    if (!this.sessionAudioEl) return
    try {
      this.sessionAudioEl.currentTime = Math.max(0, targetSeconds)
      if (this.sessionAudioEl.paused) {
        void this.sessionAudioEl.play().catch(() => {})
      }
    } catch {
      // Ignore seek before metadata ready
    }
  }

  /** Returns current hardware audio playback position in ms, or null if inactive */
  public getSessionElapsedMs(): number | null {
    if (!this.sessionAudioEl || !this.sessionBlobUrl) return null
    if (Number.isNaN(this.sessionAudioEl.currentTime)) return null
    return this.sessionAudioEl.currentTime * 1000
  }

  public stopSessionTrack(): void {
    if (this.volumeHotSwapTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.volumeHotSwapTimer)
      this.volumeHotSwapTimer = null
    }
    this.activeSessionParams = null
    if (this.sessionAudioEl) {
      try {
        this.sessionAudioEl.pause()
        this.sessionAudioEl.removeAttribute('src')
        this.sessionAudioEl.load()
      } catch {
        // Ignore cleanup errors
      }
    }
    if (this.sessionBlobUrl) {
      URL.revokeObjectURL(this.sessionBlobUrl)
      this.sessionBlobUrl = null
    }
    this.clearMediaSession()
  }

  public configureMediaSession(
    title: string,
    phaseLabel: string,
    durationSec: number,
    positionSec: number,
    state: MediaSessionPlaybackState,
  ): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    try {
      if (typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title,
          artist: `Stillness · ${phaseLabel}`,
          album: 'Meditation Timer',
        })
      }
      navigator.mediaSession.playbackState = state
      navigator.mediaSession.setActionHandler('play', () => {
        this.sessionCallbacks.onRemotePlay?.()
      })
      navigator.mediaSession.setActionHandler('pause', () => {
        this.sessionCallbacks.onRemotePause?.()
      })
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        this.sessionCallbacks.onRemoteSkip?.()
      })
      if (typeof navigator.mediaSession.setPositionState === 'function' && durationSec > 0) {
        navigator.mediaSession.setPositionState({
          duration: Math.max(1, durationSec),
          playbackRate: 1,
          position: Math.max(0, Math.min(durationSec, positionSec)),
        })
      }
    } catch {
      // Ignore partial MediaSession support
    }
  }

  private updateMediaPlaybackState(state: MediaSessionPlaybackState): void {
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = state
      } catch {
        // Ignore
      }
    }
  }

  private clearMediaSession(): void {
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'none'
        navigator.mediaSession.setActionHandler('play', null)
        navigator.mediaSession.setActionHandler('pause', null)
        navigator.mediaSession.setActionHandler('nexttrack', null)
      } catch {
        // Ignore
      }
    }
  }

  public stopAll(): void {
    for (const id of this.pendingPreviewTimers) {
      window.clearTimeout(id)
    }
    this.pendingPreviewTimers.clear()
    for (const src of this.activePreviewSources) {
      try {
        src.stop()
        src.disconnect()
      } catch {
        // Ignore
      }
    }
    this.activePreviewSources.clear()
    for (const el of this.previewPool) {
      try {
        el.pause()
        el.currentTime = 0
      } catch {
        // Ignore
      }
    }
  }

  /** Used for instant Bell Picker previews, Test Bowl, and manual Strike Bell */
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
    this.setIOSPlaybackPriority()

    const spacingSec = sound === 'zen-woodblock' ? 0.65 : 2.1
    for (let strike = 0; strike < cue.strikes; strike += 1) {
      const delayMs = Math.round((initialDelaySec + strike * spacingSec) * 1000)
      if (delayMs <= 0) {
        this.playPreviewStrike(sound, volume)
      } else {
        const id = window.setTimeout(() => {
          this.pendingPreviewTimers.delete(id)
          this.playPreviewStrike(sound, volume)
        }, delayMs)
        this.pendingPreviewTimers.add(id)
      }
    }
  }

  private playPreviewStrike(
    sound: Exclude<BellSoundId, 'silent'>,
    volume: number,
  ): void {
    const bellGain = computePerceptualBellGain(volume)
    const ctx = this.ensurePreviewAudioContext()
    if (ctx) {
      try {
        const buf = this.getPreviewAudioBuffer(ctx, sound)
        const src = ctx.createBufferSource()
        const gainNode = ctx.createGain()
        src.buffer = buf
        gainNode.gain.value = bellGain
        src.connect(gainNode)
        gainNode.connect(ctx.destination)
        this.activePreviewSources.add(src)
        src.onended = () => {
          this.activePreviewSources.delete(src)
          try {
            gainNode.disconnect()
          } catch {
            // Ignore
          }
        }
        src.start(0)
        return
      } catch {
        // Fall through to PCM-scaled WAV element
      }
    }

    const pool = this.ensurePreviewPool()
    const player = pool[this.previewCursor % pool.length]
    this.previewCursor = (this.previewCursor + 1) % pool.length
    if (!player) return
    try {
      const scaledUrl = this.buildScaledPreviewWavUrl(sound, bellGain)
      player.pause()
      player.src = scaledUrl
      player.currentTime = 0
      player.volume = 1.0
      player.onended = () => URL.revokeObjectURL(scaledUrl)
      void player.play().catch(() => {
        URL.revokeObjectURL(scaledUrl)
      })
    } catch {
      // Ignore preview playback errors
    }
  }
}

export const bellEngine = new HighPriorityIOSBellEngine()

export function getBellName(id: BellSoundId): string {
  return BELL_INSTRUMENTS.find((b) => b.id === id)?.name ?? 'Bell'
}
