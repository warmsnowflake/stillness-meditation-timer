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
    subtitle: 'Warm brass fundamental with gentle beating harmonics',
    decaySeconds: 6.2,
  },
  {
    id: 'temple-gong',
    name: 'Japanese Temple Gong',
    subtitle: 'Deep resonant Bonshō bronze tone with long sustain',
    decaySeconds: 7.5,
  },
  {
    id: 'crystal-bowl',
    name: 'Crystal Singing Bowl',
    subtitle: 'Pure quartz 432 Hz bloom with luminous overtone',
    decaySeconds: 6.5,
  },
  {
    id: 'tingsha',
    name: 'Tingsha Cymbals',
    subtitle: 'Bright crystalline high-frequency mindfulness chime',
    decaySeconds: 4.6,
  },
  {
    id: 'zen-woodblock',
    name: 'Zen Woodblock',
    subtitle: 'Crisp hardwood strike for Phase 1 / Phase 2 transitions',
    decaySeconds: 0.9,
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
  type?: OscillatorType
}

const INSTRUMENT_PARTIALS: Record<Exclude<BellSoundId, 'silent'>, PartialSpec[]> = {
  'tibetan-bowl': [
    { freq: 216.0, gain: 0.52, decay: 6.2 },
    { freq: 217.3, gain: 0.34, decay: 5.8 },
    { freq: 596.0, gain: 0.22, decay: 4.4 },
    { freq: 598.1, gain: 0.14, decay: 4.1 },
    { freq: 1126.0, gain: 0.09, decay: 2.9 },
    { freq: 1812.0, gain: 0.04, decay: 1.8 },
  ],
  'temple-gong': [
    { freq: 68.05, gain: 0.36, decay: 7.6 },
    { freq: 136.1, gain: 0.55, decay: 7.2 },
    { freq: 137.0, gain: 0.28, decay: 6.8 },
    { freq: 204.4, gain: 0.24, decay: 5.2 },
    { freq: 341.2, gain: 0.16, decay: 4.0 },
    { freq: 518.5, gain: 0.09, decay: 2.8 },
    { freq: 784.0, gain: 0.05, decay: 1.9 },
  ],
  'crystal-bowl': [
    { freq: 432.0, gain: 0.54, decay: 6.6 },
    { freq: 432.75, gain: 0.34, decay: 6.3 },
    { freq: 1296.0, gain: 0.14, decay: 4.2 },
    { freq: 2160.0, gain: 0.05, decay: 2.4 },
  ],
  tingsha: [
    { freq: 2080.0, gain: 0.38, decay: 4.6 },
    { freq: 2086.5, gain: 0.32, decay: 4.4 },
    { freq: 3418.0, gain: 0.18, decay: 3.1 },
    { freq: 4892.0, gain: 0.11, decay: 2.1 },
  ],
  'zen-woodblock': [
    { freq: 690.0, gain: 0.65, decay: 0.28, type: 'triangle' },
    { freq: 1115.0, gain: 0.35, decay: 0.16, type: 'sine' },
    { freq: 1740.0, gain: 0.18, decay: 0.09, type: 'sine' },
  ],
}

class WebAudioBellEngine {
  private ctx: AudioContext | null = null
  private activeNodes: Set<AudioNode> = new Set()

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      if (!AudioCtx) return null
      this.ctx = new AudioCtx()
    }
    return this.ctx
  }

  /** Call inside direct user tap handler to unlock iOS Safari/WebView audio */
  public unlock(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      void ctx.resume()
    }
    // Play a 1-sample silent buffer to satisfy strict iOS WebKit unlock policy
    const buffer = ctx.createBuffer(1, 1, 22050)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(ctx.destination)
    source.start(0)
  }

  public stopAll(): void {
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          ;(node as OscillatorNode).stop()
        }
        node.disconnect()
      } catch {
        // Ignore already-stopped oscillators
      }
    }
    this.activeNodes.clear()
  }

  public playCue(
    cue: BellCue,
    volume = 0.85,
    onHaptic?: () => void,
    initialDelaySec = 0,
  ): void {
    onHaptic?.()
    if (cue.sound === 'silent' || volume <= 0.001) return

    const ctx = this.ensureContext()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      void ctx.resume()
    }

    const spacingSec = cue.sound === 'zen-woodblock' ? 0.65 : 2.35
    for (let strike = 0; strike < cue.strikes; strike += 1) {
      const startAt = ctx.currentTime + initialDelaySec + strike * spacingSec
      this.scheduleSingleStrike(ctx, cue.sound, startAt, volume)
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
      const spacing = cue.sound === 'zen-woodblock' ? 0.65 : 2.35
      offsetSec += Math.max(1.4, cue.strikes * spacing * 0.75)
    }
  }

  private scheduleSingleStrike(
    ctx: AudioContext,
    sound: Exclude<BellSoundId, 'silent'>,
    startTime: number,
    volume: number,
  ): void {
    const partials = INSTRUMENT_PARTIALS[sound]
    const master = ctx.createGain()
    const safeVolume = Math.max(0.01, Math.min(1, volume)) * 0.55
    master.gain.setValueAtTime(safeVolume, startTime)
    master.connect(ctx.destination)
    this.activeNodes.add(master)

    const attackSec =
      sound === 'crystal-bowl' ? 0.065 : sound === 'zen-woodblock' ? 0.004 : 0.016

    let maxDecay = 0.4
    for (const p of partials) {
      maxDecay = Math.max(maxDecay, p.decay)
      const osc = ctx.createOscillator()
      const env = ctx.createGain()

      osc.type = p.type ?? 'sine'
      osc.frequency.setValueAtTime(p.freq, startTime)
      if (sound === 'zen-woodblock') {
        osc.frequency.exponentialRampToValueAtTime(p.freq * 0.86, startTime + 0.09)
      }

      env.gain.setValueAtTime(0.0001, startTime)
      env.gain.linearRampToValueAtTime(p.gain, startTime + attackSec)
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + p.decay)

      osc.connect(env)
      env.connect(master)

      osc.start(startTime)
      osc.stop(startTime + p.decay + 0.05)

      this.activeNodes.add(osc)
      osc.onended = () => {
        this.activeNodes.delete(osc)
        env.disconnect()
      }
    }

    setTimeout(() => {
      master.disconnect()
      this.activeNodes.delete(master)
    }, (maxDecay + 2.5) * 1000)
  }
}

export const bellEngine = new WebAudioBellEngine()

export function getBellName(id: BellSoundId): string {
  return BELL_INSTRUMENTS.find((b) => b.id === id)?.name ?? 'Bell'
}
