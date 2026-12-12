import type {
  AppSettings,
  MeditationPreset,
  PersistedAppState,
  SessionLogEntry,
} from '../types/timer'

const STORAGE_KEY = 'stillness_meditation_state_v2'
export const CURRENT_SCHEMA_VERSION = 2 as const

export const DEFAULT_PRESETS: MeditationPreset[] = [
  {
    id: 'preset-calc-default',
    name: 'Phase 1 & Phase 2 Cycle',
    prepSeconds: 80,
    startBell: { sound: 'tibetan-bowl', strikes: 1 },
    interval1Label: 'Phase 1',
    interval1Seconds: 60,
    interval1Bell: { sound: 'tingsha', strikes: 1 },
    interval2Label: 'Phase 2',
    interval2Seconds: 20,
    interval2Bell: { sound: 'tibetan-bowl', strikes: 1 },
    repeatCount: 4,
    endBell: { sound: 'tibetan-bowl', strikes: 3 },
    coolDownSeconds: 60,
    suppressFinalIntervalBell: true,
  },
  {
    id: 'preset-deep-cycle',
    name: 'Extended Cycle (20m + 5m)*2',
    prepSeconds: 10,
    startBell: { sound: 'tibetan-bowl', strikes: 1 },
    interval1Label: 'Phase 1',
    interval1Seconds: 20 * 60,
    interval1Bell: { sound: 'tingsha', strikes: 1 },
    interval2Label: 'Phase 2',
    interval2Seconds: 5 * 60,
    interval2Bell: { sound: 'tibetan-bowl', strikes: 1 },
    repeatCount: 2,
    endBell: { sound: 'tibetan-bowl', strikes: 3 },
    coolDownSeconds: 60,
    suppressFinalIntervalBell: true,
  },
  {
    id: 'preset-single-phase',
    name: 'Single Focus 25m',
    prepSeconds: 10,
    startBell: { sound: 'temple-gong', strikes: 1 },
    interval1Label: 'Phase 1',
    interval1Seconds: 25 * 60,
    interval1Bell: { sound: 'tingsha', strikes: 1 },
    interval2Label: 'Phase 2',
    interval2Seconds: 0,
    interval2Bell: { sound: 'silent', strikes: 1 },
    repeatCount: 1,
    endBell: { sound: 'temple-gong', strikes: 3 },
    coolDownSeconds: 0,
    suppressFinalIntervalBell: true,
  },
  {
    id: 'preset-quick-demo',
    name: 'Quick Bell Demo',
    prepSeconds: 3,
    startBell: { sound: 'tibetan-bowl', strikes: 1 },
    interval1Label: 'Phase 1',
    interval1Seconds: 10,
    interval1Bell: { sound: 'tingsha', strikes: 1 },
    interval2Label: 'Phase 2',
    interval2Seconds: 5,
    interval2Bell: { sound: 'zen-woodblock', strikes: 2 },
    repeatCount: 2,
    endBell: { sound: 'temple-gong', strikes: 2 },
    coolDownSeconds: 5,
    suppressFinalIntervalBell: true,
  },
]

export const DEFAULT_SETTINGS: AppSettings = {
  volume: 0.85,
  theme: 'system',
  season: 'auto',
  hapticsEnabled: true,
  keepAwake: true,
}

export function createInitialState(): PersistedAppState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    activePresetId: DEFAULT_PRESETS[0].id,
    presets: DEFAULT_PRESETS,
    logs: [],
    settings: DEFAULT_SETTINGS,
  }
}

export function loadPersistedState(): PersistedAppState {
  if (typeof window === 'undefined') return createInitialState()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return createInitialState()
    const parsed = JSON.parse(raw) as Partial<PersistedAppState>
    if (!parsed || !Array.isArray(parsed.presets) || parsed.presets.length === 0) {
      return createInitialState()
    }
    const activeExists = parsed.presets.some((p) => p.id === parsed.activePresetId)
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      activePresetId: activeExists
        ? (parsed.activePresetId as string)
        : parsed.presets[0].id,
      presets: parsed.presets,
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
      },
    }
  } catch {
    return createInitialState()
  }
}

export function savePersistedState(state: PersistedAppState): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore quota errors in private browsing
  }
}

function toLocalDayKey(isoDate: string): string {
  const d = new Date(isoDate)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export interface PracticeStats {
  totalMinutes: number
  totalSessions: number
  currentStreakDays: number
  todayMinutes: number
  last7Days: { label: string; dateKey: string; minutes: number }[]
}

export function computePracticeStats(
  logs: SessionLogEntry[],
  now = new Date(),
): PracticeStats {
  const totalSeconds = logs.reduce((acc, item) => acc + item.actualSeconds, 0)
  const byDay = new Map<string, number>()

  for (const entry of logs) {
    const key = toLocalDayKey(entry.completedAt)
    byDay.set(key, (byDay.get(key) ?? 0) + entry.actualSeconds)
  }

  const todayKey = toLocalDayKey(now.toISOString())
  const todayMinutes = Math.round((byDay.get(todayKey) ?? 0) / 60)

  let streak = 0
  const cursor = new Date(now)
  if (!byDay.has(toLocalDayKey(cursor.toISOString()))) {
    cursor.setDate(cursor.getDate() - 1)
  }
  while (byDay.has(toLocalDayKey(cursor.toISOString()))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const last7Days: PracticeStats['last7Days'] = []
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(now)
    d.setDate(d.getDate() - offset)
    const key = toLocalDayKey(d.toISOString())
    last7Days.push({
      label: offset === 0 ? 'Today' : dayNames[d.getDay()],
      dateKey: key,
      minutes: Math.round((byDay.get(key) ?? 0) / 60),
    })
  }

  return {
    totalMinutes: Math.round(totalSeconds / 60),
    totalSessions: logs.length,
    currentStreakDays: streak,
    todayMinutes,
    last7Days,
  }
}
