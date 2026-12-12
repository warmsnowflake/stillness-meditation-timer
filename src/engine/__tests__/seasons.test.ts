import { describe, expect, it } from 'vitest'
import { detectSeasonFromDate, resolveActiveSeason } from '../seasons'

describe('Seasonal Calendar Detection', () => {
  it('detects Winter, Spring, Summer, and Autumn from calendar month', () => {
    expect(detectSeasonFromDate(new Date('2026-12-11T12:00:00Z'))).toBe('winter')
    expect(detectSeasonFromDate(new Date('2026-01-15T12:00:00Z'))).toBe('winter')
    expect(detectSeasonFromDate(new Date('2026-04-10T12:00:00Z'))).toBe('spring')
    expect(detectSeasonFromDate(new Date('2026-07-20T12:00:00Z'))).toBe('summer')
    expect(detectSeasonFromDate(new Date('2026-10-18T12:00:00Z'))).toBe('autumn')
  })

  it('resolves auto, water, explicit overrides, and off mode cleanly', () => {
    const decDate = new Date('2026-12-11T12:00:00Z')
    expect(resolveActiveSeason('auto', decDate)).toBe('winter')
    expect(resolveActiveSeason('water', decDate)).toBe('water')
    expect(resolveActiveSeason('spring', decDate)).toBe('spring')
    expect(resolveActiveSeason('off', decDate)).toBeNull()
  })
})
