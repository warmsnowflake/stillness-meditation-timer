import type { BellCue, MeditationPreset } from '../types/timer'

export interface ParsedFormulaConfig {
  prepSeconds: number
  interval1Seconds: number
  interval2Seconds: number
  repeatCount: number
  coolDownSeconds: number
  totalSeconds: number
}

export type FormulaParseResult =
  | { ok: true; value: ParsedFormulaConfig; normalizedFormula: string }
  | { ok: false; error: string }

export const DEFAULT_BELL_SETTINGS: {
  startBell: BellCue
  interval1Bell: BellCue
  interval2Bell: BellCue
  endBell: BellCue
} = {
  startBell: { sound: 'tibetan-bowl', strikes: 1 },
  interval1Bell: { sound: 'tingsha', strikes: 1 },
  interval2Bell: { sound: 'tibetan-bowl', strikes: 1 },
  endBell: { sound: 'tibetan-bowl', strikes: 3 },
}

export function formatCompactUnitDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds))
  if (safe === 0) return '0s'
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = safe % 60
  let out = ''
  if (h > 0) out += `${h}h`
  if (m > 0) out += `${m}m`
  if (s > 0) out += `${s}s`
  return out || '0s'
}

export function presetToCalculatorFormula(preset: MeditationPreset): string {
  const parts: string[] = []
  if (preset.prepSeconds > 0) {
    parts.push(formatCompactUnitDuration(preset.prepSeconds))
  }

  const p1 = formatCompactUnitDuration(preset.interval1Seconds)
  const hasP2 = preset.interval2Seconds > 0
  const p2 = hasP2 ? formatCompactUnitDuration(preset.interval2Seconds) : ''

  if (hasP2) {
    parts.push(
      preset.repeatCount > 1 ? `(${p1} + ${p2})*${preset.repeatCount}` : `(${p1} + ${p2})`,
    )
  } else if (preset.repeatCount > 1) {
    parts.push(`(${p1})*${preset.repeatCount}`)
  } else {
    parts.push(p1)
  }

  if (preset.coolDownSeconds > 0) {
    parts.push(formatCompactUnitDuration(preset.coolDownSeconds))
  }

  return parts.join(' + ')
}

/** Parses tokens like "1m20s", "1h5m", "20s", "1.5m", or "1:20" into whole seconds */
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
  p1: number
  p2: number
  repeat: number
}

function parseLoopOrGroupTerm(term: string): LoopTerm | { error: string } {
  const trimmed = term.trim()
  let inner = trimmed
  let repeat = 1

  // Support "(...)*4", "4*(...)", "5m*4", "4*5m"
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
    // Verify outer parens enclose the whole inner string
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
    return { error: 'Enter at least one phase duration inside parentheses, e.g. (1m + 20s)*4.' }
  }
  if (subTerms.length > 2) {
    return { error: 'Repeating group supports up to 2 phases: (Phase 1 + Phase 2)*Repeat.' }
  }

  const p1 = parseDurationToken(subTerms[0])
  if (p1 === null || p1 <= 0) {
    return {
      error: `Invalid Phase 1 duration "${subTerms[0]}" — include m or s (e.g. 1m or 20s).`,
    }
  }

  let p2 = 0
  if (subTerms.length === 2) {
    const parsedP2 = parseDurationToken(subTerms[1])
    if (parsedP2 === null || parsedP2 < 0) {
      return {
        error: `Invalid Phase 2 duration "${subTerms[1]}" — include m or s (e.g. 20s).`,
      }
    }
    p2 = parsedP2
  }

  return { p1, p2, repeat }
}

export function parseCalculatorFormula(rawFormula: string): FormulaParseResult {
  const normalized = rawFormula
    .trim()
    .replace(/[×✕]/g, '*')
    .replace(/\)\s*x\s*(\d+)/gi, ')*$1')

  if (!normalized) {
    return {
      ok: false,
      error: 'Enter a timer formula, e.g. 1m20s + (1m + 20s)*4 + 1m',
    }
  }

  const topTerms = splitTopLevelPlus(normalized)
  if (!topTerms) {
    return {
      ok: false,
      error: 'Check parentheses and + signs — e.g. 1m20s + (1m + 20s)*4 + 1m',
    }
  }

  const loopIndices = topTerms
    .map((t, idx) => (t.includes('(') || t.includes(')') || t.includes('*') ? idx : -1))
    .filter((idx) => idx !== -1)

  if (loopIndices.length > 1) {
    return {
      ok: false,
      error: 'Use one repeating (Phase 1 + Phase 2)*Repeat block per formula.',
    }
  }

  let prepSeconds = 0
  let interval1Seconds = 0
  let interval2Seconds = 0
  let repeatCount = 1
  let coolDownSeconds = 0

  if (loopIndices.length === 1) {
    const loopIdx = loopIndices[0]
    const loopParsed = parseLoopOrGroupTerm(topTerms[loopIdx])
    if ('error' in loopParsed) {
      return { ok: false, error: loopParsed.error }
    }
    interval1Seconds = loopParsed.p1
    interval2Seconds = loopParsed.p2
    repeatCount = loopParsed.repeat

    for (let i = 0; i < loopIdx; i += 1) {
      const d = parseDurationToken(topTerms[i])
      if (d === null) {
        return {
          ok: false,
          error: `Invalid Start duration "${topTerms[i]}" — add m or s (e.g. 1m20s).`,
        }
      }
      prepSeconds += d
    }

    for (let i = loopIdx + 1; i < topTerms.length; i += 1) {
      const d = parseDurationToken(topTerms[i])
      if (d === null) {
        return {
          ok: false,
          error: `Invalid End duration "${topTerms[i]}" — add m or s (e.g. 1m).`,
        }
      }
      coolDownSeconds += d
    }
  } else {
    // Plain "+" terms without parentheses or *
    const durations: number[] = []
    for (const term of topTerms) {
      const d = parseDurationToken(term)
      if (d === null) {
        return {
          ok: false,
          error: `Invalid duration "${term}" — include m or s (e.g. 1m20s, 1m, 20s).`,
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
        error: 'Wrap repeating phases in parentheses, e.g. 1m20s + (1m + 20s)*4 + 1m.',
      }
    }

    if (interval1Seconds <= 0) {
      return { ok: false, error: 'Phase 1 duration must be at least 1s.' }
    }
  }

  const totalSeconds =
    prepSeconds + (interval1Seconds + interval2Seconds) * repeatCount + coolDownSeconds

  const canonical = presetToCalculatorFormula({
    id: 'preview',
    name: 'Preview',
    prepSeconds,
    interval1Label: 'Phase 1',
    interval1Seconds,
    interval2Label: 'Phase 2',
    interval2Seconds,
    repeatCount,
    coolDownSeconds,
    suppressFinalIntervalBell: true,
    ...DEFAULT_BELL_SETTINGS,
  })

  return {
    ok: true,
    value: {
      prepSeconds,
      interval1Seconds,
      interval2Seconds,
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
    prepSeconds: parsed.prepSeconds,
    interval1Label: 'Phase 1',
    interval1Seconds: parsed.interval1Seconds,
    interval2Label: 'Phase 2',
    interval2Seconds: parsed.interval2Seconds,
    repeatCount: parsed.repeatCount,
    coolDownSeconds: parsed.coolDownSeconds,
    suppressFinalIntervalBell: true,
    ...DEFAULT_BELL_SETTINGS,
  }
}
