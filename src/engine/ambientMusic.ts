import type { AmbientMusicId } from '../types/timer'

export interface AmbientMusicOption {
  id: AmbientMusicId
  label: string
  shortLabel: string
  subtitle: string
}

/**
 * Full 30-minute (1,800 seconds) uninterrupted continuous duration for background/lock-screen
 * WAV rendering, paired with infinite zero-break real-time Web Audio procedural rendering.
 */
export const CONTINUOUS_TRACK_SECONDS = 30 * 60

export const REAL_RECORDING_URLS: Partial<
  Record<Exclude<AmbientMusicId, 'off'>, string>
> = {
  'gentle-rain': './audio/light-rain.mp3',
  handpan: './audio/handpan.mp3',
  bansuri: './audio/bansuri.mp3',
}

export const AMBIENT_MUSIC_CATALOG: AmbientMusicOption[] = [
  {
    id: 'off',
    label: 'No Soundscape (Bells Only)',
    shortLabel: 'Off',
    subtitle: 'Pure silence between meditation chimes',
  },
  {
    id: 'gentle-rain',
    label: 'Very Light Rain · Real Recording',
    shortLabel: 'Light Rain',
    subtitle:
      'Real soft garden rainfall at Shoseien Teahouse, Kyoto (OR poiesis · CC BY-SA)',
  },
  {
    id: 'handpan',
    label: 'Acoustic Handpan · Real Recording',
    shortLabel: 'Handpan',
    subtitle:
      'Real binaural acoustic cave handpan meditation (Pavel Paseka · CC BY)',
  },
  {
    id: 'bansuri',
    label: 'Bansuri Flute · Real Recording',
    shortLabel: 'Bansuri',
    subtitle:
      'Real solo E-bass Indian bamboo bansuri meditation (Public Domain)',
  },
  {
    id: 'earth-drone',
    label: 'Sacred Tanpura · 432 Hz',
    shortLabel: '432 Hz Drone',
    subtitle:
      'Steady grounding 432 Hz fifths for deep meditation & sigil focus (30m+ continuous)',
  },
  {
    id: 'ocean-waves',
    label: 'Ocean Waves · 30m Unbroken',
    shortLabel: 'Ocean Waves',
    subtitle:
      'Rolling coastal surf, gentle foamy shore wash & deep ocean tide (30m+ continuous)',
  },
  {
    id: 'water-flowing',
    label: 'Water Flowing · 30m Unbroken',
    shortLabel: 'Water Flowing',
    subtitle:
      'Tranquil mountain stream & clear brook flowing over smooth stones (30m+ continuous)',
  },
]

const VALID_AMBIENT_IDS = new Set<AmbientMusicId>([
  'off',
  'gentle-rain',
  'handpan',
  'bansuri',
  'earth-drone',
  'ocean-waves',
  'water-flowing',
])

export function normalizeAmbientMusicId(raw: unknown): AmbientMusicId {
  if (raw === 'light-rain') return 'gentle-rain'
  if (typeof raw === 'string' && VALID_AMBIENT_IDS.has(raw as AmbientMusicId)) {
    return raw as AmbientMusicId
  }
  return 'off'
}

interface NavigatorWithAudioSession extends Navigator {
  audioSession?: {
    type: 'auto' | 'playback' | 'transient' | 'ambient' | 'play-and-record'
  }
}

export function writeMonoWavHeader(
  view: DataView,
  numSamples: number,
  sampleRate: number,
): void {
  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i))
    }
  }
  const dataBytes = numSamples * 2
  writeAscii(0, 'RIFF')
  view.setUint32(4, 36 + dataBytes, true)
  writeAscii(8, 'WAVE')
  writeAscii(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // Mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeAscii(36, 'data')
  view.setUint32(40, dataBytes, true)
}

/**
 * Generates a crossfaded stationary pink-noise ring table (power-of-two length)
 * so noise texture reads are ultra-fast (<150ms for 30 minutes of audio) and free
 * of any click or spectral seam.
 */
function buildCrossfadedPinkTable(tableLen = 262144, seedInit = 0x51f3a9d1): Float32Array {
  const raw = new Float32Array(tableLen + 16384)
  let seed = seedInit | 0
  let b0 = 0
  let b1 = 0
  let b2 = 0
  let b3 = 0

  for (let i = 0; i < raw.length; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    const w = seed / 2147483648
    // Paul Kellet pink-noise approximation
    b0 = 0.99765 * b0 + w * 0.099046
    b1 = 0.96300 * b1 + w * 0.2965164
    b2 = 0.57000 * b2 + w * 1.0526913
    b3 = 0.1848 * w
    raw[i] = (b0 + b1 + b2 + b3 + w * 0.0362) * 0.22
  }

  const out = new Float32Array(tableLen)
  const fade = 16384
  for (let i = 0; i < tableLen; i += 1) {
    if (i < fade) {
      const a = i / fade
      const wIn = Math.sin(a * Math.PI * 0.5)
      const wOut = Math.cos(a * Math.PI * 0.5)
      out[i] = raw[i] * wIn + raw[tableLen + i] * wOut
    } else {
      out[i] = raw[i]
    }
  }
  return out
}

/**
 * Pure acoustic nature DSP synthesizer for Ocean Waves, Gentle Rain, and Water Flowing.
 * Can synthesize arbitrary continuous durations (including full 1,800s = 30-minute unbroken
 * tracks!) using non-commensurate multi-swell wave physics, raindrop patina, and
 * Minnaert babbling-brook water resonances.
 */
export function synthesizeNatureSoundscapePcm(
  trackId: Exclude<AmbientMusicId, 'off'>,
  sampleRate = 12000,
  durationSeconds = 60,
): Int16Array {
  const totalSamples = Math.floor(sampleRate * durationSeconds)
  const pcm = new Int16Array(totalSamples)

  if (trackId === 'earth-drone') {
    // 432 Hz reference C-G-C-E continuous tanpura harmonic drone (quantized for 0-seam wrap)
    const voices = [
      { freq: 64.22, amp: 0.36, shimDepth: 0.0, shimHz: 0.03, phase: 0.0 }, // C2 (A=432Hz)
      { freq: 96.22, amp: 0.33, shimDepth: 0.0, shimHz: 0.05, phase: 1.37 }, // G2
      { freq: 128.43, amp: 0.3, shimDepth: 0.05, shimHz: 0.083, phase: 3.01 }, // C3
      { freq: 192.43, amp: 0.22, shimDepth: 0.07, shimHz: 0.117, phase: 4.66 }, // G3
      { freq: 256.87, amp: 0.14, shimDepth: 0.08, shimHz: 0.183, phase: 5.89 }, // C4
      { freq: 323.63, amp: 0.08, shimDepth: 0.08, shimHz: 0.217, phase: 2.19 }, // E4
    ]
    const safeDur = Math.max(1, durationSeconds)
    const raw = new Float32Array(totalSamples)

    for (const v of voices) {
      const fQ = Math.max(1, Math.round(v.freq * safeDur)) / safeDur
      const w = (2 * Math.PI * fQ) / sampleRate
      const fS = Math.max(1, Math.round(v.shimHz * safeDur)) / safeDur
      const wShim = (2 * Math.PI * fS) / sampleRate
      let ph = v.phase
      let sPh = v.phase * 0.71
      for (let i = 0; i < totalSamples; i += 1) {
        const mod =
          v.shimDepth > 0
            ? 1 - v.shimDepth * 0.5 + v.shimDepth * 0.5 * Math.sin(sPh)
            : 1.0
        raw[i] += Math.sin(ph) * v.amp * mod
        ph += w
        sPh += wShim
      }
    }

    let peak = 0.001
    for (let i = 0; i < totalSamples; i += 1) {
      const a = Math.abs(raw[i])
      if (a > peak) peak = a
    }
    const scale = (0.53 / peak) * 32767
    for (let i = 0; i < totalSamples; i += 1) {
      const s = Math.round(raw[i] * scale)
      pcm[i] = s > 32767 ? 32767 : s < -32767 ? -32767 : s
    }
    return pcm
  }

  const pinkA = buildCrossfadedPinkTable(262144, 0x243f6a88)
  const pinkB = buildCrossfadedPinkTable(131072, 0x85a308d3)
  const maskA = pinkA.length - 1
  const maskB = pinkB.length - 1

  if (trackId === 'ocean-waves') {
    // Rolling coastal surf: deep steady ocean undertow + 3 incommensurate asymmetric wave swells
    let undertowLp = 0
    let surfLp1 = 0
    let surfLp2 = 0
    let foamHpPrev = 0

    // Control-rate update every 32 samples (~2.6ms) for blazing-fast 30-minute rendering
    let targetSurfAlpha = 0.08
    let surfGain = 0.25
    let foamGain = 0.04
    const invSr = 1 / sampleRate
    const undertowAlpha = 1 - Math.exp((-2 * Math.PI * 165) / sampleRate)

    for (let i = 0; i < totalSamples; i += 1) {
      if ((i & 31) === 0) {
        const t = i * invSr
        // Asymmetric shoreline wave profile: steeper crest, long gentle receding shore wash
        const p1 = 2 * Math.PI * 0.0863 * t
        const p2 = 2 * Math.PI * 0.0591 * t + 1.4
        const p3 = 2 * Math.PI * 0.0347 * t + 2.9
        const w1 = Math.pow(0.5 + 0.5 * Math.sin(p1 - 0.36 * Math.cos(p1)), 1.55)
        const w2 = Math.pow(0.5 + 0.5 * Math.sin(p2 - 0.32 * Math.cos(p2)), 1.55)
        const w3 = 0.5 + 0.5 * Math.sin(p3)

        const swell = 0.16 + 0.52 * w1 + 0.24 * w2 + 0.08 * w3
        const cutoffHz = 210 + 1950 * swell * swell
        targetSurfAlpha = Math.min(0.78, (2 * Math.PI * cutoffHz) / sampleRate)
        surfGain = 0.28 + 0.68 * swell
        foamGain = 0.18 * Math.max(0, swell - 0.32)
      }

      const nDeep = pinkB[i & maskB]
      const nSurf = pinkA[i & maskA]
      undertowLp += undertowAlpha * (nDeep - undertowLp)

      surfLp1 += targetSurfAlpha * (nSurf - surfLp1)
      surfLp2 += targetSurfAlpha * (surfLp1 - surfLp2)
      const foam = nSurf - foamHpPrev
      foamHpPrev = nSurf * 0.65 + foamHpPrev * 0.35

      let s = undertowLp * 0.58 + surfLp2 * surfGain + foam * foamGain
      // Smooth 1.2s fade-in & 1.2s fade-out at extreme 30-min edges so wrap is also click-free
      const edgeSamples = Math.min(sampleRate * 1.2, totalSamples * 0.1)
      if (i < edgeSamples) s *= i / edgeSamples
      else if (i > totalSamples - edgeSamples) s *= (totalSamples - i) / edgeSamples

      const scaled = Math.round(s * 15500)
      pcm[i] = scaled > 32767 ? 32767 : scaled < -32767 ? -32767 : scaled
    }
    return pcm
  }

  if (trackId === 'gentle-rain') {
    // Velvet steady rainfall canopy + delicate distant soft raindrops (no harsh static or wave dips)
    let lpCanopy = 0
    let hpState = 0
    let breezeGain = 0.82
    let canopyAlpha = Math.min(0.85, (2 * Math.PI * 2550) / sampleRate)
    const hpAlpha = Math.min(0.3, (2 * Math.PI * 210) / sampleRate)
    const invSr = 1 / sampleRate

    // Soft resonant droplet state
    let dropEnv = 0
    let dropPhase = 0
    let dropStep = 0
    let rng = 0x9e3779b9 | 0
    const dropDecay = Math.exp(-1 / (sampleRate * 0.024))

    for (let i = 0; i < totalSamples; i += 1) {
      if ((i & 63) === 0) {
        const t = i * invSr
        const breeze =
          0.84 +
          0.09 * Math.sin(2 * Math.PI * 0.031 * t) +
          0.07 * Math.sin(2 * Math.PI * 0.049 * t + 1.7)
        breezeGain = breeze
        const fc = 2350 + 550 * Math.sin(2 * Math.PI * 0.023 * t + 0.6)
        canopyAlpha = Math.min(0.86, (2 * Math.PI * fc) / sampleRate)

        // Stochastically trigger gentle distant raindrops (~9 drops/sec)
        rng = (Math.imul(rng, 1664525) + 1013904223) | 0
        if ((rng >>> 0) < 206000000 && dropEnv < 0.02) {
          rng = (Math.imul(rng, 1664525) + 1013904223) | 0
          const freq = 950 + ((rng >>> 16) / 65536) * 1450
          dropStep = (2 * Math.PI * freq) / sampleRate
          dropPhase = 0
          dropEnv = 0.075 + ((rng & 0xffff) / 65536) * 0.065
        }
      }

      const n = pinkA[i & maskA] + 0.35 * pinkB[i & maskB]
      hpState += hpAlpha * (n - hpState)
      const band = n - hpState
      lpCanopy += canopyAlpha * (band - lpCanopy)

      let dropSample = 0
      if (dropEnv > 0.0005) {
        dropPhase += dropStep
        dropEnv *= dropDecay
        dropSample = Math.sin(dropPhase) * dropEnv
      }

      let s = lpCanopy * breezeGain * 0.72 + dropSample
      const edgeSamples = Math.min(sampleRate * 1.0, totalSamples * 0.1)
      if (i < edgeSamples) s *= i / edgeSamples
      else if (i > totalSamples - edgeSamples) s *= (totalSamples - i) / edgeSamples

      const scaled = Math.round(s * 14800)
      pcm[i] = scaled > 32767 ? 32767 : scaled < -32767 ? -32767 : scaled
    }
    return pcm
  }

  // 'water-flowing': Clear babbling mountain stream + 3 turbulent water-eddy bands + upward Minnaert water bubbles
  let streamLp = 0
  let streamHp = 0
  // 2-pole resonant bandpass filters (chamberlin SVF) for babbling water eddies
  let svfLow1 = 0
  let svfBand1 = 0
  let svfLow2 = 0
  let svfBand2 = 0
  let f1 = 2 * Math.sin((Math.PI * 460) / sampleRate)
  let f2 = 2 * Math.sin((Math.PI * 980) / sampleRate)
  const qDamp = 0.28
  const streamLpAlpha = Math.min(0.75, (2 * Math.PI * 1650) / sampleRate)
  const streamHpAlpha = Math.min(0.25, (2 * Math.PI * 190) / sampleRate)
  const invSr = 1 / sampleRate

  // Upward-chirping Minnaert stream bubble resonator
  let bubEnv = 0
  let bubPhase = 0
  let bubStep = 0
  let rng = 0x6a09e667 | 0
  const bubDecay = Math.exp(-1 / (sampleRate * 0.032))
  const bubChirp = 1 + 0.16 / (sampleRate * 0.032)

  for (let i = 0; i < totalSamples; i += 1) {
    if ((i & 31) === 0) {
      const t = i * invSr
      // Fluid eddy frequency ripples
      const fc1 =
        440 +
        130 * Math.sin(2 * Math.PI * 0.63 * t) +
        85 * Math.sin(2 * Math.PI * 1.17 * t + 1.1)
      const fc2 =
        960 +
        260 * Math.sin(2 * Math.PI * 0.89 * t + 2.0) +
        150 * Math.sin(2 * Math.PI * 1.53 * t + 0.4)
      f1 = Math.min(0.72, 2 * Math.sin((Math.PI * fc1) / sampleRate))
      f2 = Math.min(0.82, 2 * Math.sin((Math.PI * fc2) / sampleRate))

      rng = (Math.imul(rng, 1664525) + 1013904223) | 0
      if ((rng >>> 0) < 135000000 && bubEnv < 0.015) {
        rng = (Math.imul(rng, 1664525) + 1013904223) | 0
        const startFreq = 460 + ((rng >>> 16) / 65536) * 580
        bubStep = (2 * Math.PI * startFreq) / sampleRate
        bubPhase = 0
        bubEnv = 0.065 + ((rng & 0xffff) / 65536) * 0.055
      }
    }

    const nA = pinkA[i & maskA]
    const nB = pinkB[i & maskB]
    streamHp += streamHpAlpha * (nA - streamHp)
    streamLp += streamLpAlpha * (nA - streamHp - streamLp)

    // Eddy SVF 1 & 2
    svfLow1 += f1 * svfBand1
    const high1 = nB - svfLow1 - qDamp * svfBand1
    svfBand1 += f1 * high1

    svfLow2 += f2 * svfBand2
    const high2 = nA - svfLow2 - qDamp * svfBand2
    svfBand2 += f2 * high2

    let bub = 0
    if (bubEnv > 0.0005) {
      bubPhase += bubStep
      bubStep *= bubChirp
      bubEnv *= bubDecay
      bub = Math.sin(bubPhase) * bubEnv
    }

    let s = streamLp * 0.56 + svfBand1 * 0.24 + svfBand2 * 0.17 + bub
    const edgeSamples = Math.min(sampleRate * 1.0, totalSamples * 0.1)
    if (i < edgeSamples) s *= i / edgeSamples
    else if (i > totalSamples - edgeSamples) s *= (totalSamples - i) / edgeSamples

    const scaled = Math.round(s * 14500)
    pcm[i] = scaled > 32767 ? 32767 : scaled < -32767 ? -32767 : scaled
  }

  return pcm
}

/** Backwards-compatible alias for unit tests */
export const synthesizeAmbientLoopPcm = synthesizeNatureSoundscapePcm

interface LiveNatureGraph {
  stop: () => void
}

/**
 * Builds an infinite, zero-break real-time hardware stereo Web Audio DSP graph
 * for Ocean Waves, Gentle Rain, or Water Flowing (starts in <5ms, runs for hours
 * without a single seam or break).
 */
function startRealtimeWebAudioNatureGraph(
  ctx: AudioContext,
  destination: AudioNode,
  trackId: Exclude<AmbientMusicId, 'off'>,
): LiveNatureGraph {
  const sr = ctx.sampleRate
  // 24-second crossfaded stereo pink-noise carrier buffer
  const tableA = buildCrossfadedPinkTable(262144, 0x243f6a88)
  const tableB = buildCrossfadedPinkTable(262144, 0x85a308d3)
  const bufFrames = tableA.length
  const noiseBuf = ctx.createBuffer(2, bufFrames, sr)
  noiseBuf.getChannelData(0).set(tableA)
  noiseBuf.getChannelData(1).set(tableB)

  const makeLoopingNoise = (rate = 1.0): AudioBufferSourceNode => {
    const src = ctx.createBufferSource()
    src.buffer = noiseBuf
    src.loop = true
    src.playbackRate.value = rate
    src.start(0)
    return src
  }

  const graphMaster = ctx.createGain()
  graphMaster.gain.value = 1
  graphMaster.connect(destination)

  const nodesToStop: Array<AudioScheduledSourceNode> = []
  const nodesToDisconnect: AudioNode[] = [graphMaster]
  let intervalTimer: number | null = null
  let stopped = false

  if (trackId === 'ocean-waves') {
    // 1. Deep distant ocean undertow (never drops out between waves)
    const deepSrc = makeLoopingNoise(0.92)
    const deepFilter = ctx.createBiquadFilter()
    deepFilter.type = 'lowpass'
    deepFilter.frequency.value = 185
    const deepGain = ctx.createGain()
    deepGain.gain.value = 0.42
    deepSrc.connect(deepFilter)
    deepFilter.connect(deepGain)
    deepGain.connect(graphMaster)

    // 2. Primary & Secondary rolling coastal surf waves (irrational periods -> never repeats)
    const surfSrcA = makeLoopingNoise(1.0)
    const surfFilterA = ctx.createBiquadFilter()
    surfFilterA.type = 'lowpass'
    surfFilterA.frequency.value = 620
    surfFilterA.Q.value = 0.85
    const surfGainA = ctx.createGain()
    surfGainA.gain.value = 0.34

    const lfoWave1 = ctx.createOscillator()
    lfoWave1.type = 'sine'
    lfoWave1.frequency.value = 0.0863 // ~11.6s ocean wave period
    const lfoFreqScale1 = ctx.createGain()
    lfoFreqScale1.gain.value = 520
    const lfoAmpScale1 = ctx.createGain()
    lfoAmpScale1.gain.value = 0.24
    lfoWave1.connect(lfoFreqScale1)
    lfoFreqScale1.connect(surfFilterA.frequency)
    lfoWave1.connect(lfoAmpScale1)
    lfoAmpScale1.connect(surfGainA.gain)
    lfoWave1.start(0)

    surfSrcA.connect(surfFilterA)
    surfFilterA.connect(surfGainA)
    surfGainA.connect(graphMaster)

    // Secondary cross-swell (~16.9s period)
    const surfSrcB = makeLoopingNoise(1.07)
    const surfFilterB = ctx.createBiquadFilter()
    surfFilterB.type = 'bandpass'
    surfFilterB.frequency.value = 1150
    surfFilterB.Q.value = 0.65
    const surfGainB = ctx.createGain()
    surfGainB.gain.value = 0.14

    const lfoWave2 = ctx.createOscillator()
    lfoWave2.type = 'sine'
    lfoWave2.frequency.value = 0.0591 // ~16.9s cross-wave period
    const lfoAmpScale2 = ctx.createGain()
    lfoAmpScale2.gain.value = 0.11
    lfoWave2.connect(lfoAmpScale2)
    lfoAmpScale2.connect(surfGainB.gain)
    lfoWave2.start(0)

    surfSrcB.connect(surfFilterB)
    surfFilterB.connect(surfGainB)
    surfGainB.connect(graphMaster)

    nodesToStop.push(deepSrc, surfSrcA, surfSrcB, lfoWave1, lfoWave2)
    nodesToDisconnect.push(deepGain, surfGainA, surfGainB)
  } else if (trackId === 'gentle-rain') {
    // Velvet canopy rainfall + slow breeze + soft scattered droplet patina
    const rainSrc = makeLoopingNoise(1.0)
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 210
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 2750
    const rainGain = ctx.createGain()
    rainGain.gain.value = 0.44

    const breezeLfo = ctx.createOscillator()
    breezeLfo.type = 'sine'
    breezeLfo.frequency.value = 0.033 // ~30.3s gentle breeze
    const breezeDepth = ctx.createGain()
    breezeDepth.gain.value = 0.05
    breezeLfo.connect(breezeDepth)
    breezeDepth.connect(rainGain.gain)
    breezeLfo.start(0)

    rainSrc.connect(hp)
    hp.connect(lp)
    lp.connect(rainGain)
    rainGain.connect(graphMaster)

    // Schedule delicate soft raindrops every 250ms ahead in hardware AudioContext time
    if (typeof window !== 'undefined') {
      intervalTimer = window.setInterval(() => {
        if (stopped || ctx.state !== 'running') return
        const now = ctx.currentTime
        const drops = 1 + Math.floor(Math.random() * 2)
        for (let d = 0; d < drops; d += 1) {
          const t0 = now + Math.random() * 0.24
          const osc = ctx.createOscillator()
          const g = ctx.createGain()
          osc.type = 'sine'
          osc.frequency.setValueAtTime(950 + Math.random() * 1400, t0)
          const peak = 0.018 + Math.random() * 0.022
          g.gain.setValueAtTime(0.0001, t0)
          g.gain.linearRampToValueAtTime(peak, t0 + 0.004)
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.038)
          osc.connect(g)
          g.connect(graphMaster)
          osc.start(t0)
          osc.stop(t0 + 0.042)
        }
      }, 240)
    }

    nodesToStop.push(rainSrc, breezeLfo)
    nodesToDisconnect.push(rainGain)
  } else if (trackId === 'earth-drone') {
    // 'earth-drone': Sacred Tanpura · 432 Hz continuous C-G-C-E harmonic drone
    const voices = [
      { freq: 64.22, amp: 0.145, shimDepth: 0.0, shimHz: 0.03 }, // C2 (A=432Hz)
      { freq: 96.22, amp: 0.132, shimDepth: 0.0, shimHz: 0.05 }, // G2
      { freq: 128.43, amp: 0.12, shimDepth: 0.012, shimHz: 0.083 }, // C3
      { freq: 192.43, amp: 0.088, shimDepth: 0.014, shimHz: 0.117 }, // G3
      { freq: 256.87, amp: 0.056, shimDepth: 0.012, shimHz: 0.183 }, // C4
      { freq: 323.63, amp: 0.032, shimDepth: 0.01, shimHz: 0.217 }, // E4
    ]

    for (const v of voices) {
      const osc = ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = v.freq

      const vGain = ctx.createGain()
      vGain.gain.value = v.amp

      if (v.shimDepth > 0) {
        const lfo = ctx.createOscillator()
        lfo.type = 'sine'
        lfo.frequency.value = v.shimHz
        const lfoGain = ctx.createGain()
        lfoGain.gain.value = v.shimDepth
        lfo.connect(lfoGain)
        lfoGain.connect(vGain.gain)
        lfo.start(0)
        nodesToStop.push(lfo)
        nodesToDisconnect.push(lfoGain)
      }

      osc.connect(vGain)
      vGain.connect(graphMaster)
      osc.start(0)
      nodesToStop.push(osc)
      nodesToDisconnect.push(vGain)
    }
  } else {
    // 'water-flowing': Clear stream bed + 3 babbling eddy bandpass formants + upward water bubbles
    const bedSrc = makeLoopingNoise(0.96)
    const bedHp = ctx.createBiquadFilter()
    bedHp.type = 'highpass'
    bedHp.frequency.value = 195
    const bedLp = ctx.createBiquadFilter()
    bedLp.type = 'lowpass'
    bedLp.frequency.value = 1650
    const bedGain = ctx.createGain()
    bedGain.gain.value = 0.34
    bedSrc.connect(bedHp)
    bedHp.connect(bedLp)
    bedLp.connect(bedGain)
    bedGain.connect(graphMaster)
    nodesToStop.push(bedSrc)
    nodesToDisconnect.push(bedGain)

    const eddySpecs = [
      { baseHz: 430, modHz: 115, lfoRate: 0.61, gain: 0.14 },
      { baseHz: 790, modHz: 190, lfoRate: 0.93, gain: 0.12 },
      { baseHz: 1280, modHz: 260, lfoRate: 1.37, gain: 0.09 },
    ]
    for (const sp of eddySpecs) {
      const eSrc = makeLoopingNoise(1.0 + sp.lfoRate * 0.04)
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = sp.baseHz
      bp.Q.value = 3.1
      const eg = ctx.createGain()
      eg.gain.value = sp.gain

      const lfo = ctx.createOscillator()
      lfo.type = 'sine'
      lfo.frequency.value = sp.lfoRate
      const lfoDepth = ctx.createGain()
      lfoDepth.gain.value = sp.modHz
      lfo.connect(lfoDepth)
      lfoDepth.connect(bp.frequency)
      lfo.start(0)

      eSrc.connect(bp)
      bp.connect(eg)
      eg.connect(graphMaster)
      nodesToStop.push(eSrc, lfo)
      nodesToDisconnect.push(eg)
    }

    // Gentle upward-chirping Minnaert stream bubbles
    if (typeof window !== 'undefined') {
      intervalTimer = window.setInterval(() => {
        if (stopped || ctx.state !== 'running') return
        if (Math.random() > 0.68) return
        const t0 = ctx.currentTime + Math.random() * 0.22
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        const fStart = 460 + Math.random() * 540
        osc.type = 'sine'
        osc.frequency.setValueAtTime(fStart, t0)
        osc.frequency.exponentialRampToValueAtTime(fStart * 1.22, t0 + 0.045)
        const peak = 0.02 + Math.random() * 0.022
        g.gain.setValueAtTime(0.0001, t0)
        g.gain.linearRampToValueAtTime(peak, t0 + 0.006)
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05)
        osc.connect(g)
        g.connect(graphMaster)
        osc.start(t0)
        osc.stop(t0 + 0.055)
      }, 220)
    }
  }

  return {
    stop: () => {
      stopped = true
      if (intervalTimer !== null && typeof window !== 'undefined') {
        window.clearInterval(intervalTimer)
        intervalTimer = null
      }
      try {
        const now = ctx.currentTime
        graphMaster.gain.cancelScheduledValues(now)
        graphMaster.gain.setValueAtTime(0, now)
        graphMaster.disconnect()
      } catch {
        // Ignore
      }
      for (const s of nodesToStop) {
        try {
          s.stop()
        } catch {
          // Ignore
        }
      }
      for (const n of nodesToDisconnect) {
        try {
          n.disconnect()
        } catch {
          // Ignore
        }
      }
    },
  }
}

/**
 * Self-contained inline Web Worker script that renders a full 30-minute (1,800s)
 * continuous WAV file off the main thread so iOS lock-screen <audio> playback runs
 * for 30 straight minutes without a single loop seam or UI stutter.
 */
const WORKER_SOURCE = `
self.onmessage = function(e) {
  const { trackId, sampleRate, durationSeconds } = e.data;
  const totalSamples = Math.floor(sampleRate * durationSeconds);
  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);
  const writeAscii = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  const dataBytes = totalSamples * 2;
  writeAscii(0, 'RIFF'); view.setUint32(4, 36 + dataBytes, true);
  writeAscii(8, 'WAVE'); writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  writeAscii(36, 'data'); view.setUint32(40, dataBytes, true);
  const pcm = new Int16Array(buffer, 44, totalSamples);
  const invSr = 1 / sampleRate;

  if (trackId === 'earth-drone') {
    const specs = [
      [64.22, 0.36, 0.0, 0.03, 0.0],
      [96.22, 0.33, 0.0, 0.05, 1.37],
      [128.43, 0.30, 0.05, 0.083, 3.01],
      [192.43, 0.22, 0.07, 0.117, 4.66],
      [256.87, 0.14, 0.08, 0.183, 5.89],
      [323.63, 0.08, 0.08, 0.217, 2.19]
    ];
    const safeDur = Math.max(1, durationSeconds);
    const nV = specs.length;
    const cRe = new Float64Array(nV), cIm = new Float64Array(nV);
    const dRe = new Float64Array(nV), dIm = new Float64Array(nV);
    const amp = new Float64Array(nV), sDep = new Float64Array(nV);
    const sW = new Float64Array(nV), sPh = new Float64Array(nV), modCur = new Float64Array(nV);
    for (let k = 0; k < nV; k++) {
      const fQ = Math.max(1, Math.round(specs[k][0] * safeDur)) / safeDur;
      const w = 6.283185307179586 * fQ / sampleRate;
      cRe[k] = Math.cos(specs[k][4]); cIm[k] = Math.sin(specs[k][4]);
      dRe[k] = Math.cos(w); dIm[k] = Math.sin(w);
      amp[k] = specs[k][1]; sDep[k] = specs[k][2];
      sW[k] = 6.283185307179586 * (Math.max(1, Math.round(specs[k][3] * safeDur)) / safeDur);
      sPh[k] = specs[k][4] * 0.71;
      modCur[k] = 1.0;
    }
    const scale = 12400;
    for (let i = 0; i < totalSamples; i++) {
      if ((i & 63) === 0) {
        const t = i * invSr;
        for (let k = 0; k < nV; k++) {
          modCur[k] = sDep[k] > 0 ? 1 - sDep[k] * 0.5 + sDep[k] * 0.5 * Math.sin(sW[k] * t + sPh[k]) : 1.0;
        }
        if ((i & 16383) === 0) {
          for (let k = 0; k < nV; k++) {
            const mag = 1 / Math.hypot(cRe[k], cIm[k]);
            cRe[k] *= mag; cIm[k] *= mag;
          }
        }
      }
      let sum = 0;
      for (let k = 0; k < nV; k++) {
        sum += cIm[k] * amp[k] * modCur[k];
        const nr = cRe[k] * dRe[k] - cIm[k] * dIm[k];
        cIm[k] = cRe[k] * dIm[k] + cIm[k] * dRe[k];
        cRe[k] = nr;
      }
      const v = sum * scale;
      pcm[i] = v > 32767 ? 32767 : v < -32767 ? -32767 : v | 0;
    }
    self.postMessage({ trackId, buffer }, [buffer]);
    return;
  }

  const makePink = (len, seedInit) => {
    const raw = new Float32Array(len + 8192);
    let seed = seedInit | 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < raw.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const w = seed / 2147483648;
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.96300 * b1 + w * 0.2965164;
      b2 = 0.57000 * b2 + w * 1.0526913;
      raw[i] = (b0 + b1 + b2 + w * 0.221) * 0.22;
    }
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      if (i < 8192) {
        const a = i / 8192;
        out[i] = raw[i] * Math.sin(a * 1.5707963) + raw[len + i] * Math.cos(a * 1.5707963);
      } else out[i] = raw[i];
    }
    return out;
  };

  const pinkA = makePink(262144, 0x243f6a88);
  const pinkB = makePink(131072, 0x85a308d3);
  const maskA = 262143, maskB = 131071;

  if (trackId === 'ocean-waves') {
    let undertowLp = 0, surfLp1 = 0, surfLp2 = 0, foamPrev = 0;
    let surfAlpha = 0.08, surfGain = 0.25, foamGain = 0.04;
    const uAlpha = 1 - Math.exp(-2 * Math.PI * 165 / sampleRate);
    for (let i = 0; i < totalSamples; i++) {
      if ((i & 63) === 0) {
        const t = i * invSr;
        const p1 = 6.283185 * 0.0863 * t, p2 = 6.283185 * 0.0591 * t + 1.4, p3 = 6.283185 * 0.0347 * t + 2.9;
        const w1 = Math.pow(0.5 + 0.5 * Math.sin(p1 - 0.36 * Math.cos(p1)), 1.55);
        const w2 = Math.pow(0.5 + 0.5 * Math.sin(p2 - 0.32 * Math.cos(p2)), 1.55);
        const swell = 0.16 + 0.52 * w1 + 0.24 * w2 + 0.08 * (0.5 + 0.5 * Math.sin(p3));
        surfAlpha = Math.min(0.78, (6.283185 * (210 + 1950 * swell * swell)) / sampleRate);
        surfGain = 0.28 + 0.68 * swell;
        foamGain = 0.18 * Math.max(0, swell - 0.32);
      }
      const nD = pinkB[i & maskB], nS = pinkA[i & maskA];
      undertowLp += uAlpha * (nD - undertowLp);
      surfLp1 += surfAlpha * (nS - surfLp1);
      surfLp2 += surfAlpha * (surfLp1 - surfLp2);
      const foam = nS - foamPrev; foamPrev = nS * 0.65 + foamPrev * 0.35;
      const v = (undertowLp * 0.58 + surfLp2 * surfGain + foam * foamGain) * 15500;
      pcm[i] = v > 32767 ? 32767 : v < -32767 ? -32767 : v | 0;
    }
  } else if (trackId === 'gentle-rain') {
    let lpC = 0, hpS = 0, bGain = 0.84, cAlpha = Math.min(0.85, 6.283185 * 2550 / sampleRate);
    const hpA = Math.min(0.3, 6.283185 * 210 / sampleRate);
    let dEnv = 0, dPhase = 0, dStep = 0, rng = 0x9e3779b9 | 0;
    const dDecay = Math.exp(-1 / (sampleRate * 0.024));
    for (let i = 0; i < totalSamples; i++) {
      if ((i & 63) === 0) {
        const t = i * invSr;
        bGain = 0.84 + 0.09 * Math.sin(6.283185 * 0.031 * t) + 0.07 * Math.sin(6.283185 * 0.049 * t + 1.7);
        cAlpha = Math.min(0.86, 6.283185 * (2350 + 550 * Math.sin(6.283185 * 0.023 * t + 0.6)) / sampleRate);
        rng = (Math.imul(rng, 1664525) + 1013904223) | 0;
        if ((rng >>> 0) < 206000000 && dEnv < 0.02) {
          rng = (Math.imul(rng, 1664525) + 1013904223) | 0;
          dStep = 6.283185 * (950 + ((rng >>> 16) / 65536) * 1450) / sampleRate;
          dPhase = 0; dEnv = 0.075 + ((rng & 0xffff) / 65536) * 0.065;
        }
      }
      const n = pinkA[i & maskA] + 0.35 * pinkB[i & maskB];
      hpS += hpA * (n - hpS);
      lpC += cAlpha * (n - hpS - lpC);
      let dr = 0;
      if (dEnv > 0.0005) { dPhase += dStep; dEnv *= dDecay; dr = Math.sin(dPhase) * dEnv; }
      const v = (lpC * bGain * 0.72 + dr) * 14800;
      pcm[i] = v > 32767 ? 32767 : v < -32767 ? -32767 : v | 0;
    }
  } else {
    let sLp = 0, sHp = 0, low1 = 0, band1 = 0, low2 = 0, band2 = 0;
    let f1 = 0.24, f2 = 0.48, bEnv = 0, bPhase = 0, bStep = 0, rng = 0x6a09e667 | 0;
    const lpA = Math.min(0.75, 6.283185 * 1650 / sampleRate), hpA = Math.min(0.25, 6.283185 * 190 / sampleRate);
    const bDec = Math.exp(-1 / (sampleRate * 0.032)), bChirp = 1 + 0.16 / (sampleRate * 0.032);
    for (let i = 0; i < totalSamples; i++) {
      if ((i & 63) === 0) {
        const t = i * invSr;
        f1 = Math.min(0.72, 2 * Math.sin(Math.PI * (440 + 130 * Math.sin(6.283185 * 0.63 * t)) / sampleRate));
        f2 = Math.min(0.82, 2 * Math.sin(Math.PI * (960 + 260 * Math.sin(6.283185 * 0.89 * t + 2.0)) / sampleRate));
        rng = (Math.imul(rng, 1664525) + 1013904223) | 0;
        if ((rng >>> 0) < 180000000 && bEnv < 0.015) {
          rng = (Math.imul(rng, 1664525) + 1013904223) | 0;
          bStep = 6.283185 * (460 + ((rng >>> 16) / 65536) * 580) / sampleRate;
          bPhase = 0; bEnv = 0.065 + ((rng & 0xffff) / 65536) * 0.055;
        }
      }
      const nA = pinkA[i & maskA], nB = pinkB[i & maskB];
      sHp += hpA * (nA - sHp); sLp += lpA * (nA - sHp - sLp);
      low1 += f1 * band1; band1 += f1 * (nB - low1 - 0.28 * band1);
      low2 += f2 * band2; band2 += f2 * (nA - low2 - 0.28 * band2);
      let bb = 0;
      if (bEnv > 0.0005) { bPhase += bStep; bStep *= bChirp; bEnv *= bDec; bb = Math.sin(bPhase) * bEnv; }
      const v = (sLp * 0.56 + band1 * 0.24 + band2 * 0.17 + bb) * 14500;
      pcm[i] = v > 32767 ? 32767 : v < -32767 ? -32767 : v | 0;
    }
  }
  self.postMessage({ trackId, buffer }, [buffer]);
};
`

class AmbientMusicPlayer {
  private ctx: AudioContext | null = null
  private gainNode: GainNode | null = null
  private liveGraph: LiveNatureGraph | null = null
  private fallbackAudioEl: HTMLAudioElement | null = null

  /** Instant 30s starter Blob + full 30-minute (1,800s) unbroken WAV Blob per procedural track */
  private longTrackUrlCache = new Map<Exclude<AmbientMusicId, 'off'>, string>()
  private starterUrlCache = new Map<Exclude<AmbientMusicId, 'off'>, string>()
  private pendingLongBuilds = new Set<Exclude<AmbientMusicId, 'off'>>()
  private worker: Worker | null = null

  /** Decoded gapless Web Audio buffers for real acoustic recordings (Light Rain, Handpan, Bansuri) */
  private decodedBufferCache = new Map<
    Exclude<AmbientMusicId, 'off'>,
    AudioBuffer
  >()
  private pendingDecodes = new Map<
    Exclude<AmbientMusicId, 'off'>,
    Promise<AudioBuffer | null>
  >()

  private currentTrack: AmbientMusicId = 'off'
  private currentVolume = 0.45
  private isPlaying = false
  private playbackGen = 0
  private previewTimer: number | null = null
  private visibilityBound = false
  private fallbackBlessed = false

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

  private releaseIOSPlaybackPriority(): void {
    if (typeof navigator === 'undefined') return
    const nav = navigator as NavigatorWithAudioSession
    if (nav.audioSession) {
      try {
        nav.audioSession.type = 'auto'
      } catch {
        // Ignore
      }
    }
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
        this.gainNode.gain.value = 0
        this.gainNode.connect(this.ctx.destination)
      } catch {
        return null
      }
    }
    return this.ctx
  }

  private getStarterOrLongUrl(trackId: Exclude<AmbientMusicId, 'off'>): string {
    const realUrl = REAL_RECORDING_URLS[trackId]
    if (realUrl) return realUrl

    const longUrl = this.longTrackUrlCache.get(trackId)
    if (longUrl) return longUrl

    // Kick off non-blocking background build of the full 30-minute unbroken WAV
    this.scheduleLong30MinBuild(trackId)

    let starter = this.starterUrlCache.get(trackId)
    if (!starter) {
      const sr = 12000
      const pcm = synthesizeNatureSoundscapePcm(trackId, sr, 45)
      const buf = new ArrayBuffer(44 + pcm.byteLength)
      writeMonoWavHeader(new DataView(buf), pcm.length, sr)
      new Int16Array(buf, 44, pcm.length).set(pcm)
      starter = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }))
      this.starterUrlCache.set(trackId, starter)
    }
    return starter
  }

  private loadRealAudioBuffer(
    trackId: Exclude<AmbientMusicId, 'off'>,
  ): Promise<AudioBuffer | null> {
    const realUrl = REAL_RECORDING_URLS[trackId]
    if (!realUrl || typeof window === 'undefined' || typeof fetch === 'undefined') {
      return Promise.resolve(null)
    }
    const cached = this.decodedBufferCache.get(trackId)
    if (cached) return Promise.resolve(cached)
    const inflight = this.pendingDecodes.get(trackId)
    if (inflight) return inflight

    const ctx = this.ensureWebAudio()
    if (!ctx || typeof ctx.decodeAudioData !== 'function') {
      return Promise.resolve(null)
    }

    const job = fetch(realUrl)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error('HTTP error'))))
      .then((ab) => ctx.decodeAudioData(ab))
      .then((decoded) => {
        this.decodedBufferCache.set(trackId, decoded)
        this.pendingDecodes.delete(trackId)
        return decoded
      })
      .catch(() => {
        this.pendingDecodes.delete(trackId)
        return null
      })

    this.pendingDecodes.set(trackId, job)
    return job
  }

  private startDecodedBufferGraph(
    ctx: AudioContext,
    destination: AudioNode,
    buf: AudioBuffer,
    initialOffsetSec = 0,
  ): LiveNatureGraph {
    const graphMaster = ctx.createGain()
    graphMaster.gain.value = 1
    graphMaster.connect(destination)

    const src = ctx.createBufferSource()
    src.buffer = buf
    src.loop = true
    // Trim MP3 LAME encoder delay/padding (~26ms) at both ends for sample-exact gapless looping
    const pad = Math.min(0.045, buf.duration * 0.05)
    const loopEnd = Math.max(pad + 0.1, buf.duration - pad)
    const loopSpan = Math.max(0.1, loopEnd - pad)
    src.loopStart = pad
    src.loopEnd = loopEnd
    src.connect(graphMaster)
    const startOffset = pad + (Math.max(0, initialOffsetSec) % loopSpan)
    src.start(0, startOffset)

    return {
      stop: () => {
        try {
          const now = ctx.currentTime
          graphMaster.gain.cancelScheduledValues(now)
          graphMaster.gain.setValueAtTime(0, now)
          graphMaster.disconnect()
        } catch {
          // Ignore
        }
        try {
          src.stop()
          src.disconnect()
        } catch {
          // Ignore
        }
      },
    }
  }

  private scheduleLong30MinBuild(trackId: Exclude<AmbientMusicId, 'off'>): void {
    if (REAL_RECORDING_URLS[trackId]) {
      void this.loadRealAudioBuffer(trackId)
      return
    }
    if (
      typeof window === 'undefined' ||
      typeof Worker === 'undefined' ||
      this.longTrackUrlCache.has(trackId) ||
      this.pendingLongBuilds.has(trackId)
    ) {
      return
    }
    this.pendingLongBuilds.add(trackId)
    try {
      if (!this.worker) {
        const wBlob = new Blob([WORKER_SOURCE], {
          type: 'application/javascript',
        })
        this.worker = new Worker(URL.createObjectURL(wBlob))
        this.worker.onmessage = (
          ev: MessageEvent<{
            trackId: Exclude<AmbientMusicId, 'off'>
            buffer: ArrayBuffer
          }>,
        ) => {
          const { trackId: builtId, buffer } = ev.data
          this.pendingLongBuilds.delete(builtId)
          const url = URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }))
          this.longTrackUrlCache.set(builtId, url)

          // Only upgrade <audio> if actively playing this track while screen is hidden
          if (
            this.isPlaying &&
            this.currentTrack === builtId &&
            typeof document !== 'undefined' &&
            document.visibilityState === 'hidden' &&
            this.fallbackAudioEl
          ) {
            const gen = this.playbackGen
            this.fallbackAudioEl.src = url
            this.fallbackAudioEl.loop = true
            this.fallbackAudioEl.muted = false
            void this.fallbackAudioEl.play().then(() => {
              if (gen !== this.playbackGen || !this.isPlaying) {
                this.hardStopFallbackEl()
              }
            }).catch(() => {})
          }
        }
      }
      this.worker.postMessage({
        trackId,
        sampleRate: 12000,
        durationSeconds: CONTINUOUS_TRACK_SECONDS,
      })
    } catch {
      this.pendingLongBuilds.delete(trackId)
    }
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
        if (!this.isPlaying || this.currentTrack === 'off') {
          this.pauseFallbackEl()
          return
        }
        if (document.visibilityState === 'hidden') {
          this.stopWebGraphOnly()
          this.startFallbackEl(this.currentTrack, this.currentVolume)
        } else {
          this.pauseFallbackEl()
          if (!this.startWebGraph(this.currentTrack, this.currentVolume)) {
            this.startFallbackEl(this.currentTrack, this.currentVolume)
          }
        }
      })
      if (typeof window !== 'undefined') {
        window.addEventListener('pagehide', () => {
          this.stop()
        })
      }
    }
    return this.fallbackAudioEl
  }

  private startFallbackEl(
    trackId: Exclude<AmbientMusicId, 'off'>,
    volume: number,
  ): void {
    if (!this.isPlaying) return
    const el = this.ensureFallbackAudioEl()
    if (!el) return
    this.fallbackBlessed = true
    const gen = this.playbackGen
    const nextUrl = this.getStarterOrLongUrl(trackId)
    if (el.getAttribute('src') !== nextUrl && el.src !== nextUrl) {
      el.src = nextUrl
    }
    el.loop = true
    el.muted = false
    el.volume = Math.max(0.02, Math.min(1, volume))
    void el
      .play()
      .then(() => {
        if (gen !== this.playbackGen || !this.isPlaying) {
          this.hardStopFallbackEl()
        }
      })
      .catch(() => {})
  }

  /** Unconditionally mute & pause fallback <audio> even if a play() promise is still pending */
  private pauseFallbackEl(): void {
    if (this.fallbackAudioEl) {
      try {
        this.fallbackAudioEl.muted = true
        this.fallbackAudioEl.pause()
      } catch {
        // Ignore
      }
    }
  }

  /** Completely halt, mute, and unload fallback <audio> so zero audio can leak after Stop */
  private hardStopFallbackEl(): void {
    const stopOne = (el: HTMLAudioElement) => {
      try {
        el.muted = true
        el.pause()
        el.currentTime = 0
        el.removeAttribute('src')
        el.load()
      } catch {
        // Ignore in headless/jsdom environments
      }
    }

    if (this.fallbackAudioEl) {
      stopOne(this.fallbackAudioEl)
    }
    if (typeof document !== 'undefined') {
      const nodes = document.querySelectorAll<HTMLAudioElement>(
        'audio#stillness-ambient-music-audio',
      )
      for (const node of nodes) {
        if (node !== this.fallbackAudioEl) {
          stopOne(node)
        }
      }
    }
    this.fallbackBlessed = false
  }

  private stopWebGraphOnly(): void {
    if (this.liveGraph) {
      this.liveGraph.stop()
      this.liveGraph = null
    }
  }

  private muteAndSuspendWebAudio(): void {
    this.stopWebGraphOnly()
    if (this.ctx && this.gainNode) {
      try {
        const now = this.ctx.currentTime
        this.gainNode.gain.cancelScheduledValues(now)
        this.gainNode.gain.setValueAtTime(0, now)
      } catch {
        // Ignore
      }
    }
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {})
    }
  }

  private startWebGraph(
    trackId: Exclude<AmbientMusicId, 'off'>,
    volume: number,
  ): boolean {
    const ctx = this.ensureWebAudio()
    if (!ctx || !this.gainNode) return false
    const masterGain = this.gainNode

    if (REAL_RECORDING_URLS[trackId]) {
      const cachedBuf = this.decodedBufferCache.get(trackId)
      if (!cachedBuf) {
        const gen = this.playbackGen
        void this.loadRealAudioBuffer(trackId).then((buf) => {
          if (
            !buf ||
            gen !== this.playbackGen ||
            !this.isPlaying ||
            this.currentTrack !== trackId ||
            (typeof document !== 'undefined' &&
              document.visibilityState === 'hidden')
          ) {
            return
          }
          if (ctx.state === 'suspended') {
            void ctx.resume().catch(() => {})
          }
          const curOffset = this.fallbackAudioEl?.currentTime ?? 0
          this.pauseFallbackEl()
          this.stopWebGraphOnly()
          this.liveGraph = this.startDecodedBufferGraph(
            ctx,
            masterGain,
            buf,
            curOffset,
          )
          const safeV = Math.max(0.02, Math.min(1, this.currentVolume))
          const tNow = ctx.currentTime
          masterGain.gain.cancelScheduledValues(tNow)
          masterGain.gain.setValueAtTime(safeV, tNow)
        })
        return false
      }

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {})
      }
      this.stopWebGraphOnly()
      this.liveGraph = this.startDecodedBufferGraph(ctx, masterGain, cachedBuf, 0)
      const safeVol = Math.max(0.02, Math.min(1, volume))
      const now = ctx.currentTime
      masterGain.gain.cancelScheduledValues(now)
      masterGain.gain.setValueAtTime(0.001, now)
      masterGain.gain.linearRampToValueAtTime(safeVol, now + 0.45)
      return true
    }

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {})
    }

    this.stopWebGraphOnly()
    this.liveGraph = startRealtimeWebAudioNatureGraph(ctx, masterGain, trackId)

    const safeVol = Math.max(0.02, Math.min(1, volume))
    const now = ctx.currentTime
    masterGain.gain.cancelScheduledValues(now)
    masterGain.gain.setValueAtTime(0.001, now)
    masterGain.gain.linearRampToValueAtTime(safeVol, now + 0.45)
    return true
  }

  private clearPreviewTimer(): void {
    if (this.previewTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.previewTimer)
      this.previewTimer = null
    }
  }

  public startOrSwitch(rawTrackId: AmbientMusicId, volume: number): void {
    const trackId = normalizeAmbientMusicId(rawTrackId)
    this.clearPreviewTimer()
    this.currentVolume = Math.max(0.02, Math.min(1, volume))

    if (trackId === 'off') {
      this.stop()
      return
    }

    if (this.isPlaying && this.currentTrack === trackId) {
      this.setVolume(this.currentVolume)
      return
    }

    this.playbackGen += 1
    const gen = this.playbackGen
    this.currentTrack = trackId
    this.isPlaying = true
    this.setIOSPlaybackPriority()
    this.scheduleLong30MinBuild(trackId)

    const fallbackEl = this.ensureFallbackAudioEl()
    if (
      typeof document !== 'undefined' &&
      document.visibilityState === 'hidden'
    ) {
      this.stopWebGraphOnly()
      this.startFallbackEl(trackId, this.currentVolume)
      return
    }

    this.pauseFallbackEl()
    const startedWeb = this.startWebGraph(trackId, this.currentVolume)
    if (!startedWeb) {
      this.startFallbackEl(trackId, this.currentVolume)
    } else if (!this.fallbackBlessed && fallbackEl) {
      this.fallbackBlessed = true
      fallbackEl.src = this.getStarterOrLongUrl(trackId)
      fallbackEl.muted = true
      void fallbackEl
        .play()
        .then(() => {
          // If session was stopped/paused or generation moved on before play() resolved,
          // hard-stop immediately and NEVER unmute!
          if (gen !== this.playbackGen || !this.isPlaying) {
            this.hardStopFallbackEl()
            return
          }
          if (
            typeof document !== 'undefined' &&
            document.visibilityState === 'hidden'
          ) {
            fallbackEl.muted = false
            fallbackEl.volume = this.currentVolume
            return
          }
          // Foreground Web Audio graph is active: keep fallback <audio> paused & muted
          fallbackEl.muted = true
          fallbackEl.pause()
          fallbackEl.currentTime = 0
        })
        .catch(() => {
          fallbackEl.muted = true
          this.fallbackBlessed = false
        })
    }
  }

  /** Plays a gentle 5-second preview when selecting a soundscape before starting */
  public previewSnippet(rawTrackId: AmbientMusicId, volume: number): void {
    const trackId = normalizeAmbientMusicId(rawTrackId)
    this.clearPreviewTimer()
    if (trackId === 'off') {
      this.stop()
      return
    }
    this.isPlaying = false
    this.startOrSwitch(trackId, volume)
    if (typeof window !== 'undefined') {
      this.previewTimer = window.setTimeout(() => {
        this.stop()
      }, 5000)
    }
  }

  public setVolume(volume: number): void {
    this.currentVolume = Math.max(0.02, Math.min(1, volume))
    if (!this.isPlaying) return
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
    this.playbackGen += 1
    this.clearPreviewTimer()
    this.isPlaying = false
    this.muteAndSuspendWebAudio()
    this.pauseFallbackEl()
  }

  public resume(): void {
    if (this.currentTrack === 'off') return
    this.startOrSwitch(this.currentTrack, this.currentVolume)
  }

  public stop(): void {
    this.playbackGen += 1
    this.clearPreviewTimer()
    this.isPlaying = false
    this.currentTrack = 'off'
    this.muteAndSuspendWebAudio()
    this.hardStopFallbackEl()
    this.releaseIOSPlaybackPriority()
  }
}

export const ambientMusicEngine = new AmbientMusicPlayer()
