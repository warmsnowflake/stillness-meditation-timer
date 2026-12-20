import { DEFAULT_BELL_SETTINGS } from '../engine/formulaParser'
import { normalizePreset } from '../storage/persistence'
import type { DailySigilItem, MeditationPreset } from '../types/timer'

export const CUSTOM_SIGILS_KEY = 'stillness_custom_daily_sigils_v1'
export const SIGIL_TIMER_PRESET_KEY = 'stillness_daily_sigil_timer_v1'

/**
 * Built-in Daily Sigil catalog sourced from Master Mitchell Gibson's
 * free public teachings / user-curated daily releases.
 * Add new daily sigils at the top of this array (and place artwork in public/sigils/).
 */
export const DAILY_SIGILS_CATALOG: DailySigilItem[] = [
  {
    id: 'sigil-lord-ganesha',
    dateLabel: 'Daily Sigil',
    title: 'Connect with Lord Ganesha',
    intent: 'Elevate your mind to connect with Lord Ganesha.',
    imageUrl: './sigils/lord-ganesha.png',
    sourceAttribution: 'Master Mitchell Gibson · Free Public Meditation',
    defaultGazeSeconds: 60,
  },
]

export function createDefaultSigilTimerPreset(
  sigil: DailySigilItem = DAILY_SIGILS_CATALOG[0],
): MeditationPreset {
  return {
    id: 'preset-daily-sigil',
    name: `Daily Sigil · ${sigil.title}`,
    phaseCount: 1,
    prepSeconds: 0,
    interval1Label: 'Phase 1',
    interval1Seconds: Math.max(5, sigil.defaultGazeSeconds || 60),
    interval2Label: 'Phase 2',
    interval2Seconds: 0,
    interval3Label: 'Phase 3',
    interval3Seconds: 0,
    interval4Label: 'Phase 4',
    interval4Seconds: 0,
    repeatCount: 1,
    coolDownSeconds: 0,
    suppressFinalIntervalBell: true,
    ...DEFAULT_BELL_SETTINGS,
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

export function loadDailySigilTimerPreset(
  sigil: DailySigilItem = DAILY_SIGILS_CATALOG[0],
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
): MeditationPreset {
  const fallback = createDefaultSigilTimerPreset(sigil)
  if (!storage) return fallback
  try {
    const raw = storage.getItem(SIGIL_TIMER_PRESET_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<MeditationPreset>
    if (!parsed || typeof parsed.interval1Seconds !== 'number') return fallback
    const hadLegacyMixedDefaults =
      parsed.interval1Bell?.sound === 'tingsha' &&
      parsed.interval2Bell?.sound === 'crystal-bowl' &&
      parsed.interval3Bell?.sound === 'zen-woodblock'
    return normalizePreset({
      ...fallback,
      ...parsed,
      ...(hadLegacyMixedDefaults ? DEFAULT_BELL_SETTINGS : {}),
      name: `Daily Sigil · ${sigil.title}`,
    })
  } catch {
    return fallback
  }
}

export function saveDailySigilTimerPreset(
  preset: MeditationPreset,
  storage: Pick<Storage, 'setItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
): void {
  if (!storage) return
  try {
    storage.setItem(SIGIL_TIMER_PRESET_KEY, JSON.stringify(preset))
  } catch {
    // Ignore storage quota errors
  }
}
