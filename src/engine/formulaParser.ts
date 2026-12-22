import type {
  BellCue,
  BellSoundId,
  MeditationPreset,
  PhaseCount,
} from '../types/timer'

export interface ParsedFormulaConfig {
  phaseCount: PhaseCount
  prepSeconds: number
  interval1Seconds: number
  interval2Seconds: number
  interval3Seconds: number
  interval4Seconds: number
  repeatCount: number
  coolDownSeconds: number
  totalSeconds: number
}

export type FormulaParseResult =
  | { ok: true; value: ParsedFormulaConfig; normalizedFormula: string }
  | { ok: false; error: string }

export interface PhaseBellBundle {
  startBell: BellCue
  interval1Bell: BellCue
  interval2Bell: BellCue
  interval3Bell: BellCue
  interval4Bell: BellCue
  endBell: BellCue
}

/**
 * Builds uniform bell cues keeping the exact same tune across every phase
 * (1 strike on start & phase transitions, 3 strikes on session completion).
 */
export function buildUniformBellSettings(
  sound: BellSoundId = 'tibetan-bowl',
): PhaseBellBundle {
  return {
    startBell: { sound, strikes: 1 },
    interval1Bell: { sound, strikes: 1 },
    interval2Bell: { sound, strikes: 1 },
    interval3Bell: { sound, strikes: 1 },
    interval4Bell: { sound, strikes: 1 },
    endBell: { sound, strikes: 3 },
  }
}

/**
 * Returns the shared BellSoundId if start, all 4 phase bells, and endBell
 * use the same instrument tune, or null if phases use mixed custom tunes.
 */
export function detectUniformBellSound(
  preset: Pick<
    MeditationPreset,
    | 'startBell'
    | 'interval1Bell'
    | 'interval2Bell'
    | 'interval3Bell'
    | 'interval4Bell'
    | 'endBell'
  >,
): BellSoundId | null {
  const s = preset.startBell.sound
  const i2 = (preset.interval2Bell ?? DEFAULT_BELL_SETTINGS.interval2Bell).sound
  const i3 = (preset.interval3Bell ?? DEFAULT_BELL_SETTINGS.interval3Bell).sound
  const i4 = (preset.interval4Bell ?? DEFAULT_BELL_SETTINGS.interval4Bell).sound
  if (
    preset.interval1Bell.sound === s &&
    i2 === s &&
    i3 === s &&
    i4 === s &&
    preset.endBell.sound === s
  ) {
    return s
  }
  return null
}

export const DEFAULT_BELL_SETTINGS: PhaseBellBundle =
  buildUniformBellSettings('tibetan-bowl')

export function inferPhaseCount(preset: MeditationPreset): PhaseCount {
  if (
    preset.phaseCount === 1 ||
    preset.phaseCount === 2 ||
    preset.phaseCount === 3 ||
    preset.phaseCount === 4
  ) {
    return preset.phaseCount
  }
  if ((preset.interval4Seconds ?? 0) > 0) return 4
  if ((preset.interval3Seconds ?? 0) > 0) return 3
  if (preset.interval2Seconds > 0) return 2
  return 1
}

export function formatCompactUnitDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds))
  if (safe === 0) return '0s'
  const m = Math.floor(safe / 60)
  const s = safe % 60
  let out = ''
  if (m > 0) out += `${m}m`
  if (s > 0) out += `${s}s`
  return out || '0s'
}

export function presetToCalculatorFormula(preset: MeditationPreset): string {
  const parts: string[] = []
  if (preset.prepSeconds > 0) {
    parts.push(formatCompactUnitDuration(preset.prepSeconds))
  }

  const count = inferPhaseCount(preset)
  const phaseDurs: number[] = [preset.interval1Seconds]
  if (count >= 2 && preset.interval2Seconds > 0) {
    phaseDurs.push(preset.interval2Seconds)
  }
  if (count >= 3 && (preset.interval3Seconds ?? 0) > 0) {
    phaseDurs.push(preset.interval3Seconds ?? 0)
  }
  if (count >= 4 && (preset.interval4Seconds ?? 0) > 0) {
    phaseDurs.push(preset.interval4Seconds ?? 0)
  }

  const formattedPhases = phaseDurs.map(formatCompactUnitDuration)
  const repeatTag = preset.continuousRepeat
    ? '∞'
    : preset.repeatCount > 1
      ? String(preset.repeatCount)
      : null
  if (formattedPhases.length > 1) {
    const joined = formattedPhases.join(' + ')
    parts.push(repeatTag ? `(${joined})*${repeatTag}` : `(${joined})`)
  } else if (repeatTag) {
    parts.push(`(${formattedPhases[0]})*${repeatTag}`)
  } else {
    parts.push(formattedPhases[0])
  }

  if (preset.coolDownSeconds > 0 && !preset.continuousRepeat) {
    parts.push(formatCompactUnitDuration(preset.coolDownSeconds))
  }

  return parts.join(' + ')
}

export function parseDurationToken(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, '')
  if (!cleaned) return null

  if (/^\d+:\d{1,2}$/.test(cleaned)) {
    const [mStr, sStr] = cleaned.split(':')
    return Number(mStr) * 60 + Number(sStr)
  }

  if (/^\d+$/.test(cleaned)) {
    return null
  }

  const unitRegex = /(\d+(?:\.\d+)?)(h|m|s)/g
  let total = 0
  let matchedLength = 0
  let match: RegExpExecArray | null = unitRegex.exec(cleaned)

  while (match !== null) {
    const amount = Number(match[1])
    const unit = match[2]
    if (!Number.isFinite(amount)) return null
    if (unit === 'h') total += amount * 3600
    else if (unit === 'm') total += amount * 60
    else if (unit === 's') total += amount
    matchedLength += match[0].length
    match = unitRegex.exec(cleaned)
  }

  if (matchedLength !== cleaned.length) {
    return null
  }

  return Math.round(total)
}

function splitTopLevelPlus(expr: string): string[] | null {
  const terms: string[] = []
  let depth = 0
  let current = ''

  for (let i = 0; i < expr.length; i += 1) {
    const ch = expr[i]
    if (ch === '(') {
      depth += 1
      current += ch
    } else if (ch === ')') {
      depth -= 1
      if (depth < 0) return null
      current += ch
    } else if (ch === '+' && depth === 0) {
      terms.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }

  if (depth !== 0) return null
  terms.push(current.trim())
  if (terms.some((t) => t.length === 0)) return null
  return terms
}

interface LoopTerm {
  phases: number[]
  repeat: number
}

function parseLoopOrGroupTerm(term: string): LoopTerm | { error: string } {
  const trimmed = term.trim()
  let inner = trimmed
  let repeat = 1

  const suffixMult = trimmed.match(/^(.*)\*\s*(\d+)$/)
  const prefixMult = !suffixMult ? trimmed.match(/^(\d+)\s*\*(.*)$/) : null

  if (suffixMult) {
    inner = suffixMult[1].trim()
    repeat = Number(suffixMult[2])
  } else if (prefixMult) {
    repeat = Number(prefixMult[1])
    inner = prefixMult[2].trim()
  } else if (trimmed.includes('*')) {
    return { error: 'Repeat multiplier after * must be a whole number (e.g. *4).' }
  }

  if (!Number.isInteger(repeat) || repeat < 1 || repeat > 99) {
    return { error: 'Repeat count must be between 1 and 99.' }
  }

  if (inner.startsWith('(') && inner.endsWith(')')) {
    let depth = 0
    let wrapsAll = true
    for (let i = 0; i < inner.length; i += 1) {
      if (inner[i] === '(') depth += 1
      else if (inner[i] === ')') depth -= 1
      if (depth === 0 && i < inner.length - 1) {
        wrapsAll = false
        break
      }
    }
    if (wrapsAll) {
      inner = inner.slice(1, -1).trim()
    }
  }

  const subTerms = splitTopLevelPlus(inner)
  if (!subTerms || subTerms.length === 0) {
    return { error: 'Enter at least one phase duration inside parentheses.' }
  }
  if (subTerms.length > 4) {
    return { error: 'Repeating group supports up to 4 phases: (P1 + P2 + P3 + P4)*Repeat.' }
  }

  const phases: number[] = []
  for (let idx = 0; idx < subTerms.length; idx += 1) {
    const parsed = parseDurationToken(subTerms[idx])
    if (parsed === null || (idx === 0 ? parsed <= 0 : parsed < 0)) {
      return {
        error: `Invalid Phase ${idx + 1} duration "${subTerms[idx]}" — include m or s.`,
      }
    }
    phases.push(parsed)
  }

  return { phases, repeat }
}

export function parseCalculatorFormula(rawFormula: string): FormulaParseResult {
  const normalized = rawFormula
    .trim()
    .replace(/[×✕]/g, '*')
    .replace(/\)\s*x\s*(\d+)/gi, ')*$1')

  if (!normalized) {
    return {
      ok: false,
      error: 'Enter a timer formula, e.g. 1m20s + (1m)*4 + 1m',
    }
  }

  const topTerms = splitTopLevelPlus(normalized)
  if (!topTerms) {
    return {
      ok: false,
      error: 'Check parentheses and + signs.',
    }
  }

  const loopIndices = topTerms
    .map((t, idx) => (t.includes('(') || t.includes(')') || t.includes('*') ? idx : -1))
    .filter((idx) => idx !== -1)

  if (loopIndices.length > 1) {
    return {
      ok: false,
      error: 'Use one repeating (...)*Repeat block per formula.',
    }
  }

  let prepSeconds = 0
  let interval1Seconds = 0
  let interval2Seconds = 0
  let interval3Seconds = 0
  let interval4Seconds = 0
  let phaseCount: PhaseCount = 1
  let repeatCount = 1
  let coolDownSeconds = 0

  if (loopIndices.length === 1) {
    const loopIdx = loopIndices[0]
    const loopParsed = parseLoopOrGroupTerm(topTerms[loopIdx])
    if ('error' in loopParsed) {
      return { ok: false, error: loopParsed.error }
    }
    interval1Seconds = loopParsed.phases[0] ?? 60
    interval2Seconds = loopParsed.phases[1] ?? 0
    interval3Seconds = loopParsed.phases[2] ?? 0
    interval4Seconds = loopParsed.phases[3] ?? 0
    phaseCount =
      interval4Seconds > 0
        ? 4
        : interval3Seconds > 0
          ? 3
          : interval2Seconds > 0
            ? 2
            : 1
    repeatCount = loopParsed.repeat

    for (let i = 0; i < loopIdx; i += 1) {
      const d = parseDurationToken(topTerms[i])
      if (d === null) {
        return {
          ok: false,
          error: `Invalid Start duration "${topTerms[i]}" — add m or s.`,
        }
      }
      prepSeconds += d
    }

    for (let i = loopIdx + 1; i < topTerms.length; i += 1) {
      const d = parseDurationToken(topTerms[i])
      if (d === null) {
        return {
          ok: false,
          error: `Invalid End duration "${topTerms[i]}" — add m or s.`,
        }
      }
      coolDownSeconds += d
    }
  } else {
    const durations: number[] = []
    for (const term of topTerms) {
      const d = parseDurationToken(term)
      if (d === null) {
        return {
          ok: false,
          error: `Invalid duration "${term}" — include m or s.`,
        }
      }
      durations.push(d)
    }

    if (durations.length === 1) {
      if (durations[0] <= 0) {
        return { ok: false, error: 'Duration must be greater than 0s.' }
      }
      interval1Seconds = durations[0]
    } else if (durations.length === 2) {
      prepSeconds = durations[0]
      interval1Seconds = durations[1]
    } else if (durations.length === 3) {
      prepSeconds = durations[0]
      interval1Seconds = durations[1]
      coolDownSeconds = durations[2]
    } else {
      return {
        ok: false,
        error: 'Wrap repeating phases in parentheses, e.g. (7s + 7s + 7s + 7s)*4.',
      }
    }

    if (interval1Seconds <= 0) {
      return { ok: false, error: 'Phase 1 duration must be at least 1s.' }
    }
  }

  const totalSeconds =
    prepSeconds +
    (interval1Seconds + interval2Seconds + interval3Seconds + interval4Seconds) *
      repeatCount +
    coolDownSeconds

  const canonical = presetToCalculatorFormula({
    id: 'preview',
    name: 'Preview',
    phaseCount,
    prepSeconds,
    interval1Label: 'Phase 1',
    interval1Seconds,
    interval2Label: 'Phase 2',
    interval2Seconds,
    interval3Label: 'Phase 3',
    interval3Seconds,
    interval4Label: 'Phase 4',
    interval4Seconds,
    repeatCount,
    coolDownSeconds,
    suppressFinalIntervalBell: true,
    ...DEFAULT_BELL_SETTINGS,
  })

  return {
    ok: true,
    value: {
      phaseCount,
      prepSeconds,
      interval1Seconds,
      interval2Seconds,
      interval3Seconds,
      interval4Seconds,
      repeatCount,
      coolDownSeconds,
      totalSeconds,
    },
    normalizedFormula: canonical,
  }
}

export function applyFormulaWithDefaultBells(
  prev: MeditationPreset,
  parsed: ParsedFormulaConfig,
): MeditationPreset {
  return {
    ...prev,
    phaseCount: parsed.phaseCount,
    prepSeconds: parsed.prepSeconds,
    interval1Label: 'Phase 1',
    interval1Seconds: parsed.interval1Seconds,
    interval2Label: 'Phase 2',
    interval2Seconds: parsed.interval2Seconds,
    interval3Label: 'Phase 3',
    interval3Seconds: parsed.interval3Seconds,
    interval4Label: 'Phase 4',
    interval4Seconds: parsed.interval4Seconds,
    repeatCount: parsed.repeatCount,
    coolDownSeconds: parsed.coolDownSeconds,
    suppressFinalIntervalBell: true,
    ...DEFAULT_BELL_SETTINGS,
  }
}
