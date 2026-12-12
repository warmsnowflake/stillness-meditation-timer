import type { SeasonMode } from '../types/timer'

export type ConcreteSeason = 'winter' | 'water' | 'spring' | 'summer' | 'autumn'

export interface SeasonInfo {
  id: ConcreteSeason
  label: string
  ambience: string
}

export const SEASONS_CATALOG: Record<ConcreteSeason, SeasonInfo> = {
  winter: {
    id: 'winter',
    label: 'Winter',
    ambience: 'Gentle Snow',
  },
  water: {
    id: 'water',
    label: 'Water',
    ambience: 'Soft Droplets',
  },
  spring: {
    id: 'spring',
    label: 'Spring',
    ambience: 'Soft Petals',
  },
  summer: {
    id: 'summer',
    label: 'Summer',
    ambience: 'Warm Motes',
  },
  autumn: {
    id: 'autumn',
    label: 'Autumn',
    ambience: 'Drifting Leaves',
  },
}

/** Detects meteorological season from local calendar month (Northern Hemisphere default) */
export function detectSeasonFromDate(date = new Date()): ConcreteSeason {
  const month = date.getMonth() // 0 = Jan .. 11 = Dec
  if (month === 11 || month === 0 || month === 1) return 'winter'
  if (month >= 2 && month <= 4) return 'spring'
  if (month >= 5 && month <= 7) return 'summer'
  return 'autumn'
}

export function resolveActiveSeason(
  mode: SeasonMode,
  date = new Date(),
): ConcreteSeason | null {
  if (mode === 'off') return null
  if (mode === 'auto') return detectSeasonFromDate(date)
  return mode
}
