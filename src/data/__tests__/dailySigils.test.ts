import { describe, expect, it } from 'vitest'
import {
  DAILY_SIGILS_CATALOG,
  createDefaultSigilTimerPreset,
  loadCustomDailySigils,
  loadDailySigilTimerPreset,
  saveCustomDailySigils,
  saveDailySigilTimerPreset,
} from '../dailySigils'

function createMemStore() {
  const map = new Map<string, string>()
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v)
    },
  }
}

describe('Daily Sigil Catalog & 1-4 Phase Timer Persistence', () => {
  it('defaults to the Lord Ganesha sigil with 1m (60s) customizable gaze timer', () => {
    const ganesha = DAILY_SIGILS_CATALOG[0]
    expect(ganesha.id).toBe('sigil-lord-ganesha')
    expect(ganesha.intent).toBe('Elevate your mind to connect with Lord Ganesha.')
    expect(ganesha.defaultGazeSeconds).toBe(60)

    const preset = createDefaultSigilTimerPreset(ganesha)
    expect(preset.phaseCount).toBe(1)
    expect(preset.interval1Seconds).toBe(60)
    expect(preset.repeatCount).toBe(1)
  })

  it('persists custom daily sigils and multi-phase sigil timer settings independently', () => {
    const store = createMemStore()
    saveCustomDailySigils(
      [
        {
          id: 'sigil-day-2',
          dateLabel: 'Day 2',
          title: 'Abundance Sigil',
          intent: 'Open clarity and gratitude.',
          imageUrl: 'data:image/png;base64,iVBOR',
          defaultGazeSeconds: 90,
          isCustom: true,
        },
      ],
      store,
    )
    expect(loadCustomDailySigils(store)).toHaveLength(1)
    expect(loadCustomDailySigils(store)[0].title).toBe('Abundance Sigil')

    const customPreset = {
      ...createDefaultSigilTimerPreset(),
      phaseCount: 2 as const,
      interval1Seconds: 120,
      interval2Seconds: 30,
      repeatCount: 3,
    }
    saveDailySigilTimerPreset(customPreset, store)
    const loadedPreset = loadDailySigilTimerPreset(DAILY_SIGILS_CATALOG[0], store)
    expect(loadedPreset.phaseCount).toBe(2)
    expect(loadedPreset.interval1Seconds).toBe(120)
    expect(loadedPreset.interval2Seconds).toBe(30)
    expect(loadedPreset.repeatCount).toBe(3)
  })
})
