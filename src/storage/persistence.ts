import { DEFAULT_BELL_SETTINGS, inferPhaseCount } from '../engine/formulaParser'
import type {
  AppSettings,
  MeditationPreset,
  PersistedAppState,
  SessionLogEntry,
} from '../types/timer'

/**
 * Canonical storage keys.
 * NEVER rename PRIMARY_STATE_KEY on future updates: migrate schemas in-place so
 * existing users' mindfulness history, streaks, and custom routines never reset!
 * LOGS_BACKUP_KEY stores an independent schema-agnostic backup of all mindfulness
 * logs, and LEGACY_STATE_KEYS harvests logs from earlier v1/v2 installs automatically.
 */
export const PRIMARY_STATE_KEY = 'stillness_meditation_state_v3'
export const LOGS_BACKUP_KEY = 'stillness_mindful_logs_backup'
const LEGACY_STATE_KEYS = [
  'stillness_meditation_state_v2',
  'stillness_meditation_state_v1',
] as const

export const CURRENT_SCHEMA_VERSION = 4 as const

export const DEFAULT_PRESETS: MeditationPreset[] = [
  {
    id: 'preset-calc-default',
    name: 'Phase 1 Cycle',
    phaseCount: 1,
    prepSeconds: 80,
    startBell: { sound: 'tibetan-bowl', strikes: 1 },
    interval1Label: 'Phase 1',
    interval1Seconds: 60,
    interval1Bell: { sound: 'tingsha', strikes: 1 },
    interval2Label: 'Phase 2',
    interval2Seconds: 0,
    interval2Bell: { sound: 'crystal-bowl', strikes: 1 },
    interval3Label: 'Phase 3',
    interval3Seconds: 0,
    interval3Bell: { sound: 'zen-woodblock', strikes: 1 },
    interval4Label: 'Phase 4',
    interval4Seconds: 0,
    interval4Bell: { sound: 'tibetan-bowl', strikes: 1 },
    repeatCount: 4,
    endBell: { sound: 'tibetan-bowl', strikes: 3 },
    coolDownSeconds: 60,
    suppressFinalIntervalBell: true,
  },
  {
    id: 'preset-anulom-vilom',
    name: 'Anulom-Vilom (5s / 20s / 10s)',
    phaseCount: 3,
    prepSeconds: 5,
    startBell: { sound: 'tibetan-bowl', strikes: 1 },
    interval1Label: 'Phase 1',
    interval1Seconds: 5,
    interval1Bell: { sound: 'tingsha', strikes: 1 },
    interval2Label: 'Phase 2',
    interval2Seconds: 20,
    interval2Bell: { sound: 'crystal-bowl', strikes: 1 },
    interval3Label: 'Phase 3',
    interval3Seconds: 10,
    interval3Bell: { sound: 'zen-woodblock', strikes: 1 },
    interval4Label: 'Phase 4',
    interval4Seconds: 0,
    interval4Bell: { sound: 'tibetan-bowl', strikes: 1 },
    repeatCount: 10,
    endBell: { sound: 'tibetan-bowl', strikes: 3 },
    coolDownSeconds: 0,
    suppressFinalIntervalBell: true,
  },
  {
    id: 'preset-box-breathing',
    name: 'Box Breathing (7s / 7s / 7s / 7s)',
    phaseCount: 4,
    prepSeconds: 5,
    startBell: { sound: 'tibetan-bowl', strikes: 1 },
    interval1Label: 'Phase 1',
    interval1Seconds: 7,
    interval1Bell: { sound: 'tingsha', strikes: 1 },
    interval2Label: 'Phase 2',
    interval2Seconds: 7,
    interval2Bell: { sound: 'crystal-bowl', strikes: 1 },
    interval3Label: 'Phase 3',
    interval3Seconds: 7,
    interval3Bell: { sound: 'zen-woodblock', strikes: 1 },
    interval4Label: 'Phase 4',
    interval4Seconds: 7,
    interval4Bell: { sound: 'tibetan-bowl', strikes: 1 },
    repeatCount: 10,
    endBell: { sound: 'tibetan-bowl', strikes: 3 },
    coolDownSeconds: 0,
    suppressFinalIntervalBell: true,
  },
  {
    id: 'preset-single-phase',
    name: 'Single Focus 25m',
    phaseCount: 1,
    prepSeconds: 10,
    startBell: { sound: 'temple-gong', strikes: 1 },
    interval1Label: 'Phase 1',
    interval1Seconds: 25 * 60,
    interval1Bell: { sound: 'tingsha', strikes: 1 },
    interval2Label: 'Phase 2',
    interval2Seconds: 0,
    interval2Bell: { sound: 'silent', strikes: 1 },
    interval3Label: 'Phase 3',
    interval3Seconds: 0,
    interval3Bell: { sound: 'zen-woodblock', strikes: 1 },
    interval4Label: 'Phase 4',
    interval4Seconds: 0,
    interval4Bell: { sound: 'tibetan-bowl', strikes: 1 },
    repeatCount: 1,
    endBell: { sound: 'temple-gong', strikes: 3 },
    coolDownSeconds: 0,
    suppressFinalIntervalBell: true,
  },
  {
    id: 'preset-quick-demo',
    name: 'Quick Bell Demo',
    phaseCount: 1,
    prepSeconds: 3,
    startBell: { sound: 'tibetan-bowl', strikes: 1 },
    interval1Label: 'Phase 1',
    interval1Seconds: 10,
    interval1Bell: { sound: 'tingsha', strikes: 1 },
    interval2Label: 'Phase 2',
    interval2Seconds: 0,
    interval2Bell: { sound: 'zen-woodblock', strikes: 2 },
    interval3Label: 'Phase 3',
    interval3Seconds: 0,
    interval3Bell: { sound: 'zen-woodblock', strikes: 1 },
    interval4Label: 'Phase 4',
    interval4Seconds: 0,
    interval4Bell: { sound: 'tibetan-bowl', strikes: 1 },
    repeatCount: 2,
    endBell: { sound: 'temple-gong', strikes: 2 },
    coolDownSeconds: 5,
    suppressFinalIntervalBell: true,
  },
]

export const DEFAULT_SETTINGS: AppSettings = {
  volume: 0.85,
  theme: 'system',
  season: 'autumn',
  hapticsEnabled: true,
  keepAwake: true,
  breathVisual: 'off',
  ambientMusic: 'off',
  musicVolume: 0.45,
}

export function normalizePreset(raw: MeditationPreset): MeditationPreset {
  const phaseCount = inferPhaseCount(raw)
  return {
    ...raw,
    phaseCount,
    interval1Label: raw.interval1Label || 'Phase 1',
    interval2Label: raw.interval2Label || 'Phase 2',
    interval2Seconds: raw.interval2Seconds ?? 0,
    interval2Bell: raw.interval2Bell ?? DEFAULT_BELL_SETTINGS.interval2Bell,
    interval3Label: raw.interval3Label || 'Phase 3',
    interval3Seconds: raw.interval3Seconds ?? 0,
    interval3Bell: raw.interval3Bell ?? DEFAULT_BELL_SETTINGS.interval3Bell,
    interval4Label: raw.interval4Label || 'Phase 4',
    interval4Seconds: raw.interval4Seconds ?? 0,
    interval4Bell: raw.interval4Bell ?? DEFAULT_BELL_SETTINGS.interval4Bell,
  }
}

function isValidLogEntry(item: unknown): item is SessionLogEntry {
  if (!item || typeof item !== 'object') return false
  const e = item as Partial<SessionLogEntry>
  return (
    typeof e.id === 'string' &&
    typeof e.completedAt === 'string' &&
    typeof e.actualSeconds === 'number'
  )
}

function mergeAndDedupeLogs(logArrays: unknown[][]): SessionLogEntry[] {
  const byId = new Map<string, SessionLogEntry>()
  for (const list of logArrays) {
    for (const item of list) {
      if (isValidLogEntry(item) && !byId.has(item.id)) {
        byId.set(item.id, item)
      }
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime(),
  )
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

export function loadPersistedState(
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
): PersistedAppState {
  if (!storage) return createInitialState()

  const harvestedLogLists: unknown[][] = []

  // 1. Harvest independent mindfulness log backup if present
  try {
    const backupRaw = storage.getItem(LOGS_BACKUP_KEY)
    if (backupRaw) {
      const parsedBackup = JSON.parse(backupRaw) as unknown
      if (Array.isArray(parsedBackup)) {
        harvestedLogLists.push(parsedBackup)
      }
    }
  } catch {
    // Ignore corrupt backup JSON
  }

  // 2. Read primary state + harvest any logs across primary & legacy v1/v2 keys
  let primaryParsed: Partial<PersistedAppState> | null = null
  const allStateKeys = [PRIMARY_STATE_KEY, ...LEGACY_STATE_KEYS]
  for (const key of allStateKeys) {
    try {
      const raw = storage.getItem(key)
      if (!raw) continue
      const candidate = JSON.parse(raw) as Partial<PersistedAppState>
      if (candidate && Array.isArray(candidate.logs)) {
        harvestedLogLists.push(candidate.logs)
      }
      if (
        !primaryParsed &&
        candidate &&
        Array.isArray(candidate.presets) &&
        candidate.presets.length > 0
      ) {
        primaryParsed = candidate
      }
    } catch {
      // Continue checking remaining keys so logs are never lost
    }
  }

  const mergedLogs = mergeAndDedupeLogs(harvestedLogLists)

  if (!primaryParsed || !Array.isArray(primaryParsed.presets) || primaryParsed.presets.length === 0) {
    return {
      ...createInitialState(),
      logs: mergedLogs,
    }
  }

  // Migrate user's existing presets in-place and append new built-in breathing presets
  // (Anulom-Vilom & Box Breathing) if missing, without altering activePresetId or user presets!
  const migratedPresets = primaryParsed.presets.map(normalizePreset)
  const existingIds = new Set(migratedPresets.map((p) => p.id))
  for (const builtin of DEFAULT_PRESETS) {
    if (
      (builtin.id === 'preset-anulom-vilom' || builtin.id === 'preset-box-breathing') &&
      !existingIds.has(builtin.id)
    ) {
      migratedPresets.push(builtin)
    }
  }

  const activeExists = migratedPresets.some((p) => p.id === primaryParsed?.activePresetId)

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    activePresetId: activeExists
      ? (primaryParsed.activePresetId as string)
      : migratedPresets[0].id,
    presets: migratedPresets,
    logs: mergedLogs,
    settings: {
      ...DEFAULT_SETTINGS,
      ...(primaryParsed.settings ?? {}),
    },
  }
}

export function savePersistedState(
  state: PersistedAppState,
  storage: Pick<Storage, 'setItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
): void {
  if (!storage) return
  try {
    storage.setItem(PRIMARY_STATE_KEY, JSON.stringify(state))
    storage.setItem(LOGS_BACKUP_KEY, JSON.stringify(state.logs))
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

export interface StillnessBackupFile {
  app: 'stillness-meditation-timer'
  exportedAt: string
  schemaVersion: PersistedAppState['schemaVersion']
  activePresetId: string
  presets: MeditationPreset[]
  logs: SessionLogEntry[]
  settings: AppSettings
}

export function serializeBackupPayload(
  state: PersistedAppState,
  now = new Date(),
): string {
  const payload: StillnessBackupFile = {
    app: 'stillness-meditation-timer',
    exportedAt: now.toISOString(),
    schemaVersion: CURRENT_SCHEMA_VERSION,
    activePresetId: state.activePresetId,
    presets: state.presets,
    logs: state.logs,
    settings: state.settings,
  }
  return JSON.stringify(payload, null, 2)
}

export type BackupImportResult =
  | {
      ok: true
      nextState: PersistedAppState
      addedLogs: number
      totalLogs: number
      addedPresets: number
    }
  | {
      ok: false
      error: string
    }

/**
 * Non-destructively imports a JSON backup file (or raw SessionLogEntry[] array)
 * into currentState: deduplicates logs by ID so newer local sessions are never lost,
 * and appends any missing custom routines.
 */
export function importBackupPayload(
  currentState: PersistedAppState,
  rawJson: string,
): BackupImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    return { ok: false, error: 'Invalid JSON backup file.' }
  }

  let incomingLogs: unknown[] = []
  let incomingPresets: MeditationPreset[] = []

  if (Array.isArray(parsed)) {
    incomingLogs = parsed
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Partial<StillnessBackupFile>
    if (Array.isArray(obj.logs)) {
      incomingLogs = obj.logs
    }
    if (Array.isArray(obj.presets)) {
      incomingPresets = obj.presets.filter(
        (p): p is MeditationPreset =>
          Boolean(
            p &&
              typeof p === 'object' &&
              typeof p.id === 'string' &&
              typeof p.name === 'string' &&
              typeof p.interval1Seconds === 'number',
          ),
      )
    }
    if (!Array.isArray(obj.logs) && !Array.isArray(obj.presets)) {
      return {
        ok: false,
        error: 'Backup file does not contain Stillness logs or routines.',
      }
    }
  } else {
    return { ok: false, error: 'Unrecognized backup file format.' }
  }

  const mergedLogs = mergeAndDedupeLogs([currentState.logs, incomingLogs])
  const addedLogs = Math.max(0, mergedLogs.length - currentState.logs.length)

  const existingIds = new Set(currentState.presets.map((p) => p.id))
  const newPresets: MeditationPreset[] = []
  for (const preset of incomingPresets) {
    if (!existingIds.has(preset.id)) {
      existingIds.add(preset.id)
      newPresets.push(normalizePreset(preset))
    }
  }

  return {
    ok: true,
    nextState: {
      ...currentState,
      presets: [...currentState.presets, ...newPresets],
      logs: mergedLogs,
    },
    addedLogs,
    totalLogs: mergedLogs.length,
    addedPresets: newPresets.length,
  }
}

