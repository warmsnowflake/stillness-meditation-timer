import { describe, expect, it } from 'vitest'
import {
  DEFAULT_BELL_SETTINGS,
  detectUniformBellSound,
} from '../../engine/formulaParser'
import { DEFAULT_LIVING_SOUL_CONFIG } from '../../engine/livingSoul'
import {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_PRESETS,
  LOGS_BACKUP_KEY,
  PRIMARY_STATE_KEY,
  createInitialState,
  importBackupPayload,
  loadPersistedState,
  savePersistedState,
  serializeBackupPayload,
} from '../persistence'

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial))
  return {
    store,
    getItem(key: string): string | null {
      return store.has(key) ? store.get(key)! : null
    },
    setItem(key: string, value: string): void {
      store.set(key, value)
    },
  }
}

describe('Zero-Loss Mindfulness Log Persistence & Schema Migration', () => {
  it('preserves existing v3 mindfulness logs, user presets, and activePresetId across schema v3 -> v4 upgrade', () => {
    const existingUserStateV3 = {
      schemaVersion: 3,
      activePresetId: 'user-custom-morning',
      presets: [
        {
          id: 'user-custom-morning',
          name: 'Morning Practice',
          prepSeconds: 30,
          startBell: { sound: 'tibetan-bowl', strikes: 1 },
          interval1Label: 'Phase 1',
          interval1Seconds: 600,
          interval1Bell: { sound: 'tingsha', strikes: 1 },
          interval2Label: 'Phase 2',
          interval2Seconds: 120,
          interval2Bell: { sound: 'crystal-bowl', strikes: 1 },
          repeatCount: 2,
          endBell: { sound: 'tibetan-bowl', strikes: 3 },
          coolDownSeconds: 60,
          suppressFinalIntervalBell: true,
        },
      ],
      logs: [
        {
          id: 'log-existing-1',
          presetId: 'user-custom-morning',
          presetName: 'Morning Practice',
          completedAt: '2026-12-14T08:15:00.000Z',
          plannedSeconds: 1530,
          actualSeconds: 1530,
          cyclesCompleted: 2,
          totalCycles: 2,
          note: 'Very calm session',
        },
        {
          id: 'log-existing-2',
          presetId: 'user-custom-morning',
          presetName: 'Morning Practice',
          completedAt: '2026-12-13T07:45:00.000Z',
          plannedSeconds: 900,
          actualSeconds: 900,
          cyclesCompleted: 1,
          totalCycles: 1,
        },
      ],
      settings: {
        volume: 0.9,
        theme: 'system',
        season: 'winter',
        hapticsEnabled: true,
        keepAwake: true,
      },
    }

    const storage = createMemoryStorage({
      [PRIMARY_STATE_KEY]: JSON.stringify(existingUserStateV3),
    })

    const migrated = loadPersistedState(storage)

    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION)
    expect(migrated.activePresetId).toBe('user-custom-morning')
    expect(migrated.settings.season).toBe('winter')

    // Mindfulness history must remain 100% intact
    expect(migrated.logs).toHaveLength(2)
    expect(migrated.logs[0].id).toBe('log-existing-1')
    expect(migrated.logs[0].note).toBe('Very calm session')
    expect(migrated.logs[1].id).toBe('log-existing-2')

    // User's custom preset is preserved & backfilled with phaseCount=2 and phases 3/4 defaults
    const userPreset = migrated.presets.find((p) => p.id === 'user-custom-morning')
    expect(userPreset).toBeDefined()
    expect(userPreset?.phaseCount).toBe(2)
    expect(userPreset?.interval3Seconds).toBe(0)
    expect(userPreset?.interval4Seconds).toBe(0)

    // Built-in Anulom-Vilom and Box Breathing presets are appended non-destructively
    expect(migrated.presets.some((p) => p.id === 'preset-anulom-vilom')).toBe(true)
    expect(migrated.presets.some((p) => p.id === 'preset-box-breathing')).toBe(true)
  })

  it('harvests and deduplicates logs across backup, v3, and legacy v2/v1 keys and mirrors backup on save', () => {
    const storage = createMemoryStorage({
      stillness_meditation_state_v2: JSON.stringify({
        logs: [
          {
            id: 'log-legacy-v2',
            presetId: 'p1',
            presetName: 'Legacy Sit',
            completedAt: '2026-12-10T10:00:00.000Z',
            plannedSeconds: 600,
            actualSeconds: 600,
            cyclesCompleted: 1,
            completedFully: true,
          },
          {
            id: 'log-shared',
            presetId: 'p1',
            presetName: 'Shared Sit',
            completedAt: '2026-12-11T10:00:00.000Z',
            plannedSeconds: 600,
            actualSeconds: 600,
            cyclesCompleted: 1,
            completedFully: true,
          },
        ],
      }),
      [PRIMARY_STATE_KEY]: JSON.stringify({
        schemaVersion: 3,
        activePresetId: 'preset-calc-default',
        presets: [],
        logs: [
          {
            id: 'log-shared',
            presetId: 'p1',
            presetName: 'Shared Sit',
            completedAt: '2026-12-11T10:00:00.000Z',
            plannedSeconds: 600,
            actualSeconds: 600,
            cyclesCompleted: 1,
            completedFully: true,
          },
          {
            id: 'log-recent-v3',
            presetId: 'p1',
            presetName: 'Recent Sit',
            completedAt: '2026-12-15T10:00:00.000Z',
            plannedSeconds: 1200,
            actualSeconds: 1200,
            cyclesCompleted: 2,
            completedFully: true,
          },
        ],
      }),
    })

    const loaded = loadPersistedState(storage)
    expect(loaded.logs.map((l) => l.id)).toEqual([
      'log-recent-v3',
      'log-shared',
      'log-legacy-v2',
    ])

    savePersistedState(loaded, storage)
    const backedUpLogs = JSON.parse(storage.getItem(LOGS_BACKUP_KEY) ?? '[]')
    expect(backedUpLogs).toHaveLength(3)
  })

  it('exports JSON backups and imports them non-destructively without losing newer local sessions', () => {
    const initial = createInitialState()
    const stateToExport = {
      ...initial,
      presets: [
        ...initial.presets,
        {
          ...initial.presets[0],
          id: 'custom-retreat-routine',
          name: 'Silent Retreat 45m',
          interval1Seconds: 2700,
        },
      ],
      logs: [
        {
          id: 'backup-log-1',
          presetId: 'custom-retreat-routine',
          presetName: 'Silent Retreat 45m',
          completedAt: '2026-12-01T07:00:00.000Z',
          plannedSeconds: 2700,
          actualSeconds: 2700,
          cyclesCompleted: 1,
          totalCycles: 1,
          note: 'Offline cabin retreat',
        },
      ],
    }

    const exportedJson = serializeBackupPayload(stateToExport)

    // Device later recorded a brand-new local session before importing the older backup
    const currentDeviceState = {
      ...initial,
      logs: [
        {
          id: 'newer-local-log',
          presetId: initial.presets[0].id,
          presetName: initial.presets[0].name,
          completedAt: '2026-12-15T20:00:00.000Z',
          plannedSeconds: 600,
          actualSeconds: 600,
          cyclesCompleted: 1,
          totalCycles: 1,
        },
      ],
    }

    const imported = importBackupPayload(currentDeviceState, exportedJson)
    expect(imported.ok).toBe(true)
    if (!imported.ok) return

    expect(imported.addedLogs).toBe(1)
    expect(imported.totalLogs).toBe(2)
    expect(imported.addedPresets).toBe(1)
    expect(imported.nextState.logs.map((l) => l.id)).toEqual([
      'newer-local-log',
      'backup-log-1',
    ])
    expect(
      imported.nextState.presets.some((p) => p.id === 'custom-retreat-routine'),
    ).toBe(true)
  })

  it('uses one uniform tune across all phases by default, never uses zen-woodblock in defaults, and migrates v4 built-in woodblock presets', () => {
    expect(DEFAULT_LIVING_SOUL_CONFIG.bellSound).toBe('tibetan-bowl')
    expect(detectUniformBellSound(DEFAULT_BELL_SETTINGS)).toBe('tibetan-bowl')

    for (const preset of DEFAULT_PRESETS) {
      const uniform = detectUniformBellSound(preset)
      expect(uniform).not.toBeNull()
      expect(uniform).not.toBe('zen-woodblock')
    }

    // Simulate a cached v4 built-in Box Breathing preset that still had zen-woodblock on Phase 3
    const legacyV4Storage = createMemoryStorage({
      [PRIMARY_STATE_KEY]: JSON.stringify({
        schemaVersion: 4,
        activePresetId: 'preset-box-breathing',
        presets: [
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
        ],
        logs: [],
        settings: {},
      }),
    })

    const upgraded = loadPersistedState(legacyV4Storage)
    const box = upgraded.presets.find((p) => p.id === 'preset-box-breathing')!
    expect(detectUniformBellSound(box)).toBe('tibetan-bowl')
    expect(box.interval3Bell?.sound).toBe('tibetan-bowl')
  })
})

