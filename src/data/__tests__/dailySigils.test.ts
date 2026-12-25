import { describe, expect, it } from 'vitest'
import {
  ECLIPSE_BUFFER_DAYS,
  getEclipseLockoutStatus,
  localDateFromSerial,
  NASA_ECLIPSE_CATALOG_2025_2040,
  toLocalCalendarSerial,
} from '../../engine/eclipseLockout'
import {
  clearDailySigilCustomPreset,
  createDefaultSigilTimerPreset,
  DAILY_SIGILS_CATALOG,
  formatSigilRecommendedSummary,
  getDailyThreeSigils,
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

describe('56-Sigil Curated Catalog, Daily Trio Rotation & Multi-Phase Presets', () => {
  it('loads all 56 curated Master Gibson sigils with complete gazing instructions and metadata', () => {
    expect(DAILY_SIGILS_CATALOG).toHaveLength(56)

    const ids = new Set(DAILY_SIGILS_CATALOG.map((s) => s.id))
    expect(ids.size).toBe(56)

    const counts: Record<string, number> = {}
    let wordOfPowerCount = 0

    for (const sigil of DAILY_SIGILS_CATALOG) {
      expect(sigil.imageUrl).toMatch(/^\.\/sigils\/[a-z0-9-]+\.webp$/)
      expect(sigil.title.length).toBeGreaterThan(2)
      expect(sigil.intent.length).toBeGreaterThan(5)
      expect((sigil.practiceNote ?? '').length).toBeGreaterThan(5)
      expect((sigil.moreInfoText ?? '').length).toBeGreaterThan(20)
      counts[sigil.category ?? 'unknown'] =
        (counts[sigil.category ?? 'unknown'] ?? 0) + 1
      if (sigil.wordOfPower) {
        wordOfPowerCount += 1
        expect(sigil.belowSigilPrompt).toBeTruthy()
      }

      const preset = createDefaultSigilTimerPreset(sigil)
      expect(preset.startBell.sound).not.toBe('zen-woodblock')
      expect(preset.interval1Bell.sound).not.toBe('zen-woodblock')
      expect(preset.interval2Bell.sound).not.toBe('zen-woodblock')
      expect(preset.endBell.sound).not.toBe('zen-woodblock')
    }

    expect(counts).toEqual({
      higher_consciousness: 18,
      solar_spells: 12,
      healing: 9,
      wealth: 9,
      protection: 8,
    })
    expect(wordOfPowerCount).toBe(13)
  })

  it('maps 2-phase breathing, breath-hold, and blink-closing sigils to exact timer presets', () => {
    const dragon = DAILY_SIGILS_CATALOG.find(
      (s) => s.id === 'sigil-dragon-alrion-prosperity-grid',
    )
    expect(dragon).toBeDefined()
    const dragonPreset = createDefaultSigilTimerPreset(dragon!)
    expect(dragonPreset.phaseCount).toBe(2)
    expect(dragonPreset.interval1Label).toBe('Stare')
    expect(dragonPreset.interval1Seconds).toBe(300)
    expect(dragonPreset.interval2Label).toBe('Breath Hold')
    expect(dragonPreset.interval2Seconds).toBe(60)
    expect(dragonPreset.repeatCount).toBe(1)
    expect(formatSigilRecommendedSummary(dragon!)).toBe(
      '5m Stare + 1m Breath Hold',
    )

    const devi = DAILY_SIGILS_CATALOG.find(
      (s) => s.id === 'sigil-devi-level-four-paced-breath',
    )
    expect(devi).toBeDefined()
    const deviPreset = createDefaultSigilTimerPreset(devi!)
    expect(deviPreset.phaseCount).toBe(2)
    expect(deviPreset.interval1Label).toBe('Inhale')
    expect(deviPreset.interval1Seconds).toBe(5)
    expect(deviPreset.interval2Label).toBe('Exhale')
    expect(deviPreset.interval2Seconds).toBe(10)
    expect(deviPreset.repeatCount).toBe(3)
    expect(formatSigilRecommendedSummary(devi!)).toBe(
      '(5s Inhale + 10s Exhale)×3',
    )

    const solarBlink = DAILY_SIGILS_CATALOG.find(
      (s) => s.id === 'sigil-solar-blink-activation-glyph',
    )
    expect(solarBlink?.closingAction).toBe('Blink 3 times at the end')
    expect(createDefaultSigilTimerPreset(solarBlink!).phaseCount).toBe(2)
  })

  it('rotates 3 distinct daily sigils deterministically by local calendar day and covers all 56 in 19 days', () => {
    const morning = new Date(2026, 11, 25, 7, 15, 0)
    const evening = new Date(2026, 11, 25, 22, 45, 0)
    const nextDay = new Date(2026, 11, 26, 8, 0, 0)

    const trioMorning = getDailyThreeSigils(morning)
    const trioEvening = getDailyThreeSigils(evening)
    const trioNextDay = getDailyThreeSigils(nextDay)

    expect(trioMorning).toHaveLength(3)
    expect(new Set(trioMorning.map((s) => s.id)).size).toBe(3)
    expect(trioMorning.map((s) => s.id)).toEqual(trioEvening.map((s) => s.id))
    expect(trioMorning.map((s) => s.id)).not.toEqual(
      trioNextDay.map((s) => s.id),
    )

    // Across 19 consecutive days (19 * 3 = 57 slots), every one of the 56 sigils appears
    const seenIds = new Set<string>()
    for (let d = 0; d < 19; d++) {
      const dayTrio = getDailyThreeSigils(new Date(2026, 11, 25 + d, 12, 0, 0))
      expect(dayTrio).toHaveLength(3)
      expect(new Set(dayTrio.map((s) => s.id)).size).toBe(3)
      for (const item of dayTrio) seenIds.add(item.id)
    }
    expect(seenIds.size).toBe(56)
  })

  it('persists per-sigil timer customizations independently and supports resetting to recommended defaults', () => {
    const store = createMemStore()
    const sigilA = DAILY_SIGILS_CATALOG[0] // 180s 1-phase
    const sigilB = DAILY_SIGILS_CATALOG.find(
      (s) => s.id === 'sigil-dragon-alrion-prosperity-grid',
    )!

    saveCustomDailySigils(
      [
        {
          id: 'sigil-custom-1',
          dateLabel: 'Custom',
          title: 'Personal Sigil',
          intent: 'Inner stillness.',
          imageUrl: 'data:image/png;base64,iVBOR',
          defaultGazeSeconds: 90,
          isCustom: true,
        },
      ],
      store,
    )
    expect(loadCustomDailySigils(store)).toHaveLength(1)

    const customizedA = {
      ...createDefaultSigilTimerPreset(sigilA),
      phaseCount: 2 as const,
      interval1Seconds: 120,
      interval2Seconds: 30,
      repeatCount: 4,
    }
    saveDailySigilTimerPreset(customizedA, store, sigilA.id)

    // Sigil A loads its custom 2-phase timer
    const loadedA = loadDailySigilTimerPreset(sigilA, store)
    expect(loadedA.phaseCount).toBe(2)
    expect(loadedA.interval1Seconds).toBe(120)
    expect(loadedA.interval2Seconds).toBe(30)
    expect(loadedA.repeatCount).toBe(4)

    // Sigil B remains untouched with its recommended 5m Stare + 1m Breath Hold
    const loadedB = loadDailySigilTimerPreset(sigilB, store)
    expect(loadedB.phaseCount).toBe(2)
    expect(loadedB.interval1Seconds).toBe(300)
    expect(loadedB.interval2Seconds).toBe(60)

    // Clearing Sigil A restores its 180s 1-phase recommended default
    clearDailySigilCustomPreset(sigilA.id, store)
    const resetA = loadDailySigilTimerPreset(sigilA, store)
    expect(resetA.phaseCount).toBe(1)
    expect(resetA.interval1Seconds).toBe(180)
  })
})

describe('5-Day Solar & Lunar Eclipse Lockout Engine', () => {
  it('contains valid strictly chronological NASA eclipse timestamps from 2025 through 2040', () => {
    expect(ECLIPSE_BUFFER_DAYS).toBe(2)
    expect(NASA_ECLIPSE_CATALOG_2025_2040.length).toBeGreaterThanOrEqual(70)

    let prevMs = 0
    for (const ev of NASA_ECLIPSE_CATALOG_2025_2040) {
      const ms = new Date(ev.peakUtc).getTime()
      expect(Number.isFinite(ms)).toBe(true)
      expect(ms).toBeGreaterThan(prevMs)
      prevMs = ms
    }
  })

  it('locks out sigil work 2 days before, on the day of, and 2 days after both Solar and Lunar eclipses', () => {
    // 1. Annular Solar Eclipse: 2027-02-06T16:00:47Z
    const solarPeak = new Date('2027-02-06T16:00:47Z')
    const solarSerial = toLocalCalendarSerial(solarPeak)

    for (const offset of [-2, -1, 0, 1, 2]) {
      const status = getEclipseLockoutStatus(
        localDateFromSerial(solarSerial + offset),
      )
      expect(status.isRestricted).toBe(true)
      expect(status.dayOffset).toBe(offset)
      expect(status.activeEclipse?.body).toBe('solar')
      expect(toLocalCalendarSerial(status.resumesLocal!)).toBe(solarSerial + 3)
    }

    expect(
      getEclipseLockoutStatus(localDateFromSerial(solarSerial - 3)).isRestricted,
    ).toBe(false)
    expect(
      getEclipseLockoutStatus(localDateFromSerial(solarSerial + 3)).isRestricted,
    ).toBe(false)

    // 2. Total Lunar Eclipse: 2026-03-03T11:34:52Z
    const lunarPeak = new Date('2026-03-03T11:34:52Z')
    const lunarSerial = toLocalCalendarSerial(lunarPeak)

    for (const offset of [-2, -1, 0, 1, 2]) {
      const status = getEclipseLockoutStatus(
        localDateFromSerial(lunarSerial + offset),
      )
      expect(status.isRestricted).toBe(true)
      expect(status.dayOffset).toBe(offset)
      expect(status.activeEclipse?.body).toBe('lunar')
    }

    expect(
      getEclipseLockoutStatus(localDateFromSerial(lunarSerial - 3)).isRestricted,
    ).toBe(false)
    expect(
      getEclipseLockoutStatus(localDateFromSerial(lunarSerial + 3)).isRestricted,
    ).toBe(false)
  })

  it('permits sigil practice on non-eclipse days and reports the next upcoming eclipse', () => {
    const dec25 = new Date(2026, 11, 25, 12, 0, 0)
    const status = getEclipseLockoutStatus(dec25)
    expect(status.isRestricted).toBe(false)
    expect(status.activeEclipse).toBeNull()
    expect(status.nextUpcomingEclipse?.peakUtc).toBe('2027-02-06T16:00:47Z')
  })

  it('computes analytical Meeus lunar-node eclipse lockouts beyond 2040', () => {
    // Scan days of 2042 to verify analytical fallback detects solar & lunar eclipse windows
    let restrictedDays = 0
    for (let d = 0; d < 365; d++) {
      if (getEclipseLockoutStatus(new Date(2042, 0, 1 + d, 12, 0, 0)).isRestricted) {
        restrictedDays += 1
      }
    }
    // Every year has at least 2 eclipses (10+ restricted days) and at most 7 (<= 35 days)
    expect(restrictedDays).toBeGreaterThanOrEqual(10)
    expect(restrictedDays).toBeLessThanOrEqual(40)
  })
})
