import {
  buildUniformBellSettings,
  DEFAULT_BELL_SETTINGS,
} from '../engine/formulaParser'
import { toLocalCalendarSerial } from '../engine/eclipseLockout'
import { normalizePreset } from '../storage/persistence'
import type {
  BellSoundId,
  DailySigilItem,
  MeditationPreset,
  SigilCategory,
} from '../types/timer'
import rawSigilsCatalog from './stillness_daily_sigils_56.json'

export const CUSTOM_SIGILS_KEY = 'stillness_custom_daily_sigils_v1'
export const SIGIL_TIMER_PRESET_KEY = 'stillness_daily_sigil_timer_v1'
export const SIGIL_PRESETS_BY_ID_KEY = 'stillness_daily_sigil_presets_by_id_v1'

/**
 * Curated 56-item Master Mitchell Gibson Daily Sigil catalog across 5 categories:
 * Higher Consciousness (18), Solar Spells (12), Healing (9), Wealth (9), Protection (8).
 */
export const DAILY_SIGILS_CATALOG: DailySigilItem[] =
  rawSigilsCatalog as DailySigilItem[]

const CATEGORY_ROTATION_ORDER: readonly SigilCategory[] = [
  'higher_consciousness',
  'healing',
  'solar_spells',
  'wealth',
  'protection',
]

/**
 * Builds a deterministic category-interleaved ring across all 56 sigils so that
 * every day's 3 visible sigils span 3 diverse spiritual/healing/prosperity intents
 * while cycling cleanly through the entire 56-sigil collection every 19 days.
 */
function buildCategoryBalancedRing(
  catalog: readonly DailySigilItem[],
): DailySigilItem[] {
  const buckets = new Map<string, DailySigilItem[]>()
  for (const cat of CATEGORY_ROTATION_ORDER) {
    buckets.set(cat, [])
  }
  const other: DailySigilItem[] = []

  for (const item of catalog) {
    if (item.category && buckets.has(item.category)) {
      buckets.get(item.category)!.push(item)
    } else {
      other.push(item)
    }
  }

  const ring: DailySigilItem[] = []
  let remaining = catalog.length
  let round = 0
  while (remaining > 0 && round < catalog.length) {
    for (const cat of CATEGORY_ROTATION_ORDER) {
      const list = buckets.get(cat)!
      if (round < list.length) {
        ring.push(list[round])
        remaining -= 1
      }
    }
    if (round < other.length) {
      ring.push(other[round])
      remaining -= 1
    }
    round += 1
  }
  return ring
}

const BALANCED_56_RING = buildCategoryBalancedRing(DAILY_SIGILS_CATALOG)

/**
 * Deterministically selects the 3 Daily Sigils visible for a given local calendar date.
 * Rotates at local midnight so practitioners can choose & practice among 3 distinct
 * sigils each day.
 */
export function getDailyThreeSigils(
  date: Date = new Date(),
  catalog: readonly DailySigilItem[] = DAILY_SIGILS_CATALOG,
): DailySigilItem[] {
  const ring =
    catalog === DAILY_SIGILS_CATALOG
      ? BALANCED_56_RING
      : buildCategoryBalancedRing(catalog)
  if (ring.length <= 3) return [...ring]

  const daySerial = toLocalCalendarSerial(date)
  const n = ring.length
  const baseIdx = (((daySerial * 3) % n) + n) % n
  return [
    ring[baseIdx],
    ring[(baseIdx + 1) % n],
    ring[(baseIdx + 2) % n],
  ]
}

export function getSigilCategoryShortLabel(category?: SigilCategory): string {
  switch (category) {
    case 'higher_consciousness':
      return 'Consciousness'
    case 'healing':
      return 'Healing'
    case 'protection':
      return 'Protection'
    case 'wealth':
      return 'Wealth'
    case 'solar_spells':
      return 'Solar Spell'
    default:
      return 'Daily Sigil'
  }
}

export function formatSigilRecommendedSummary(sigil: DailySigilItem): string {
  const rec = sigil.recommendedTimerPreset
  const fmt = (sec: number) => {
    if (sec % 60 === 0) return `${sec / 60}m`
    if (sec < 60) return `${sec}s`
    return `${Math.floor(sec / 60)}m${sec % 60}s`
  }
  if (!rec || rec.phaseCount <= 1 || rec.interval2Seconds <= 0) {
    const s = rec?.interval1Seconds ?? sigil.defaultGazeSeconds ?? 60
    return `${fmt(s)} ${rec?.interval1Label || 'Gaze'}`
  }
  const base = `${fmt(rec.interval1Seconds)} ${rec.interval1Label} + ${fmt(rec.interval2Seconds)} ${rec.interval2Label}`
  return rec.repeatCount > 1 ? `(${base})×${rec.repeatCount}` : base
}

export function createDefaultSigilTimerPreset(
  sigil: DailySigilItem = DAILY_SIGILS_CATALOG[0],
  preferredUniformBell?: BellSoundId | null,
): MeditationPreset {
  const rec = sigil.recommendedTimerPreset
  const phaseCount = rec && rec.phaseCount >= 2 && rec.interval2Seconds > 0 ? 2 : 1
  const p1Sec = Math.max(
    5,
    rec?.interval1Seconds ?? sigil.defaultGazeSeconds ?? 60,
  )
  const p2Sec = phaseCount >= 2 ? Math.max(5, rec?.interval2Seconds ?? 60) : 0
  const bells = preferredUniformBell
    ? buildUniformBellSettings(preferredUniformBell)
    : DEFAULT_BELL_SETTINGS

  return {
    id: `preset-${sigil.id}`,
    name: `Daily Sigil · ${sigil.title}`,
    phaseCount,
    prepSeconds: 0,
    interval1Label: rec?.interval1Label || 'Phase 1',
    interval1Seconds: p1Sec,
    interval2Label: rec?.interval2Label || 'Phase 2',
    interval2Seconds: p2Sec,
    interval3Label: 'Phase 3',
    interval3Seconds: 0,
    interval4Label: 'Phase 4',
    interval4Seconds: 0,
    repeatCount: Math.max(1, rec?.repeatCount ?? 1),
    continuousRepeat: false,
    coolDownSeconds: 0,
    suppressFinalIntervalBell: true,
    ...bells,
  }
}

export function loadCustomDailySigils(
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
): DailySigilItem[] {
  if (!storage) return []
  try {
    const raw = storage.getItem(CUSTOM_SIGILS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is DailySigilItem =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as DailySigilItem).id === 'string' &&
            typeof (item as DailySigilItem).title === 'string' &&
            typeof (item as DailySigilItem).intent === 'string' &&
            typeof (item as DailySigilItem).imageUrl === 'string',
        ),
    )
  } catch {
    return []
  }
}

export function saveCustomDailySigils(
  sigils: DailySigilItem[],
  storage: Pick<Storage, 'setItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
): void {
  if (!storage) return
  try {
    storage.setItem(CUSTOM_SIGILS_KEY, JSON.stringify(sigils))
  } catch {
    // Ignore storage quota errors
  }
}

function loadPerSigilPresetMap(
  storage: Pick<Storage, 'getItem'> | undefined,
): Record<string, Partial<MeditationPreset>> {
  if (!storage) return {}
  try {
    const raw = storage.getItem(SIGIL_PRESETS_BY_ID_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed as Record<string, Partial<MeditationPreset>>
  } catch {
    return {}
  }
}

export function loadDailySigilTimerPreset(
  sigil: DailySigilItem = DAILY_SIGILS_CATALOG[0],
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
  preferredUniformBell?: BellSoundId | null,
): MeditationPreset {
  const fallback = createDefaultSigilTimerPreset(sigil, preferredUniformBell)
  if (!storage) return fallback
  try {
    const byId = loadPerSigilPresetMap(storage)
    const saved = byId[sigil.id]
    if (!saved || typeof saved.interval1Seconds !== 'number') {
      return fallback
    }
    const hadLegacyMixedDefaults =
      saved.interval1Bell?.sound === 'tingsha' &&
      saved.interval2Bell?.sound === 'crystal-bowl' &&
      saved.interval3Bell?.sound === 'zen-woodblock'
    return normalizePreset({
      ...fallback,
      ...saved,
      ...(hadLegacyMixedDefaults ? DEFAULT_BELL_SETTINGS : {}),
      name: `Daily Sigil · ${sigil.title}`,
    })
  } catch {
    return fallback
  }
}

export function saveDailySigilTimerPreset(
  preset: MeditationPreset,
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = typeof window !==
  'undefined'
    ? window.localStorage
    : undefined,
  sigilId?: string,
): void {
  if (!storage) return
  try {
    storage.setItem(SIGIL_TIMER_PRESET_KEY, JSON.stringify(preset))
    const keyId =
      sigilId ??
      (preset.id.startsWith('preset-') ? preset.id.slice('preset-'.length) : '')
    if (keyId) {
      const byId = loadPerSigilPresetMap(storage)
      byId[keyId] = preset
      storage.setItem(SIGIL_PRESETS_BY_ID_KEY, JSON.stringify(byId))
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearDailySigilCustomPreset(
  sigilId: string,
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = typeof window !==
  'undefined'
    ? window.localStorage
    : undefined,
): void {
  if (!storage) return
  try {
    const byId = loadPerSigilPresetMap(storage)
    if (sigilId in byId) {
      delete byId[sigilId]
      storage.setItem(SIGIL_PRESETS_BY_ID_KEY, JSON.stringify(byId))
    }
  } catch {
    // Ignore
  }
}
