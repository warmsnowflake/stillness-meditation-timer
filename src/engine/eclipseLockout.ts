export interface EclipseEvent {
  /** Official NASA GSFC Greatest-Eclipse timestamp in ISO-8601 UTC */
  peakUtc: string
  body: 'solar' | 'lunar'
  subtype: 'Total' | 'Annular' | 'Partial' | 'Hybrid' | 'Penumbral'
  label: string
}

export interface EclipseLockoutStatus {
  /** True on eclipse day, 2 days before, and 2 days after (5-day window) */
  isRestricted: boolean
  activeEclipse: EclipseEvent | null
  /** Signed calendar-day offset from eclipse day (-2..+2 when restricted) */
  dayOffset: number | null
  windowStartLocal: Date | null
  eclipseDayLocal: Date | null
  windowEndLocal: Date | null
  resumesLocal: Date | null
  nextUpcomingEclipse: EclipseEvent | null
}

/** 2 days before, day of eclipse, and 2 days after = 5 local calendar days */
export const ECLIPSE_BUFFER_DAYS = 2

/**
 * Official NASA GSFC Five Millennium Catalog of Solar and Lunar Eclipses (2025–2040).
 * Includes every Total, Annular, Hybrid, and Partial Solar Eclipse plus every
 * Total, Partial, and Penumbral Lunar Eclipse worldwide.
 */
export const NASA_ECLIPSE_CATALOG_2025_2040: readonly EclipseEvent[] = [
  { peakUtc: '2025-03-14T06:59:56Z', body: 'lunar', subtype: 'Total', label: 'Total Lunar Eclipse' },
  { peakUtc: '2025-03-29T10:48:36Z', body: 'solar', subtype: 'Partial', label: 'Partial Solar Eclipse' },
  { peakUtc: '2025-09-07T18:12:58Z', body: 'lunar', subtype: 'Total', label: 'Total Lunar Eclipse' },
  { peakUtc: '2025-09-21T19:43:04Z', body: 'solar', subtype: 'Partial', label: 'Partial Solar Eclipse' },
  { peakUtc: '2026-02-17T12:13:05Z', body: 'solar', subtype: 'Annular', label: 'Annular Solar Eclipse' },
  { peakUtc: '2026-03-03T11:34:52Z', body: 'lunar', subtype: 'Total', label: 'Total Lunar Eclipse' },
  { peakUtc: '2026-08-12T17:47:05Z', body: 'solar', subtype: 'Total', label: 'Total Solar Eclipse' },
  { peakUtc: '2026-08-28T04:14:04Z', body: 'lunar', subtype: 'Partial', label: 'Partial Lunar Eclipse' },
  { peakUtc: '2027-02-06T16:00:47Z', body: 'solar', subtype: 'Annular', label: 'Annular Solar Eclipse' },
  { peakUtc: '2027-02-20T23:14:06Z', body: 'lunar', subtype: 'Penumbral', label: 'Penumbral Lunar Eclipse' },
  { peakUtc: '2027-07-18T16:04:09Z', body: 'lunar', subtype: 'Penumbral', label: 'Penumbral Lunar Eclipse' },
  { peakUtc: '2027-08-02T10:07:49Z', body: 'solar', subtype: 'Total', label: 'Total Solar Eclipse' },
  { peakUtc: '2027-08-17T07:14:59Z', body: 'lunar', subtype: 'Penumbral', label: 'Penumbral Lunar Eclipse' },
  { peakUtc: '2028-01-12T04:14:13Z', body: 'lunar', subtype: 'Partial', label: 'Partial Lunar Eclipse' },
  { peakUtc: '2028-01-26T15:08:58Z', body: 'solar', subtype: 'Annular', label: 'Annular Solar Eclipse' },
  { peakUtc: '2028-07-06T18:20:57Z', body: 'lunar', subtype: 'Partial', label: 'Partial Lunar Eclipse' },
  { peakUtc: '2028-07-22T02:56:39Z', body: 'solar', subtype: 'Total', label: 'Total Solar Eclipse' },
  { peakUtc: '2028-12-31T16:53:15Z', body: 'lunar', subtype: 'Total', label: 'Total Lunar Eclipse' },
  { peakUtc: '2029-01-14T17:13:47Z', body: 'solar', subtype: 'Partial', label: 'Partial Solar Eclipse' },
  { peakUtc: '2029-06-12T04:06:13Z', body: 'solar', subtype: 'Partial', label: 'Partial Solar Eclipse' },
  { peakUtc: '2029-06-26T03:23:22Z', body: 'lunar', subtype: 'Total', label: 'Total Lunar Eclipse' },
  { peakUtc: '2029-07-11T15:37:18Z', body: 'solar', subtype: 'Partial', label: 'Partial Solar Eclipse' },
  { peakUtc: '2029-12-05T15:03:57Z', body: 'solar', subtype: 'Partial', label: 'Partial Solar Eclipse' },
  { peakUtc: '2029-12-20T22:43:12Z', body: 'lunar', subtype: 'Total', label: 'Total Lunar Eclipse' },
  { peakUtc: '2030-06-01T06:29:13Z', body: 'solar', subtype: 'Annular', label: 'Annular Solar Eclipse' },
  { peakUtc: '2030-06-15T18:34:34Z', body: 'lunar', subtype: 'Partial', label: 'Partial Lunar Eclipse' },
  { peakUtc: '2030-11-25T06:51:37Z', body: 'solar', subtype: 'Total', label: 'Total Solar Eclipse' },
  { peakUtc: '2030-12-09T22:28:51Z', body: 'lunar', subtype: 'Penumbral', label: 'Penumbral Lunar Eclipse' },
  { peakUtc: '2031-05-07T03:52:02Z', body: 'lunar', subtype: 'Penumbral', label: 'Penumbral Lunar Eclipse' },
  { peakUtc: '2031-05-21T07:16:04Z', body: 'solar', subtype: 'Annular', label: 'Annular Solar Eclipse' },
  { peakUtc: '2031-06-05T11:45:17Z', body: 'lunar', subtype: 'Penumbral', label: 'Penumbral Lunar Eclipse' },
  { peakUtc: '2031-10-30T07:46:45Z', body: 'lunar', subtype: 'Penumbral', label: 'Penumbral Lunar Eclipse' },
  { peakUtc: '2031-11-14T21:07:30Z', body: 'solar', subtype: 'Hybrid', label: 'Hybrid Solar Eclipse' },
  { peakUtc: '2032-04-25T15:14:51Z', body: 'lunar', subtype: 'Total', label: 'Total Lunar Eclipse' },
  { peakUtc: '2032-05-09T13:26:42Z', body: 'solar', subtype: 'Annular', label: 'Annular Solar Eclipse' },
  { peakUtc: '2032-10-18T19:03:40Z', body: 'lunar', subtype: 'Total', label: 'Total Lunar Eclipse' },
  { peakUtc: '2032-11-03T05:34:12Z', body: 'solar', subtype: 'Partial', label: 'Partial Solar Eclipse' },
  { peakUtc: '2033-03-30T18:02:35Z', body: 'solar', subtype: 'Total', label: 'Total Solar Eclipse' },
  { peakUtc: '2033-04-14T19:13:51Z', body: 'lunar', subtype: 'Total', label: 'Total Lunar Eclipse' },
  { peakUtc: '2033-09-23T13:54:31Z', body: 'solar', subtype: 'Partial', label: 'Partial Solar Eclipse' },
  { peakUtc: '2033-10-08T10:56:23Z', body: 'lunar', subtype: 'Total', label: 'Total Lunar Eclipse' },
  { peakUtc: '2034-03-20T10:18:45Z', body: 'solar', subtype: 'Total', label: 'Total Solar Eclipse' },
  { peakUtc: '2034-04-03T19:06:59Z', body: 'lunar', subtype: 'Penumbral', label: 'Penumbral Lunar Eclipse' },
  { peakUtc: '2034-09-12T16:19:27Z', body: 'solar', subtype: 'Annular', label: 'Annular Solar Eclipse' },
  { peakUtc: '2034-09-28T02:47:37Z', body: 'lunar', subtype: 'Partial', label: 'Partial Lunar Eclipse' },
  { peakUtc: '2035-02-22T09:06:12Z', body: 'lunar', subtype: 'Penumbral', label: 'Penumbral Lunar Eclipse' },
  { peakUtc: '2035-03-09T23:05:53Z', body: 'solar', subtype: 'Annular', label: 'Annular Solar Eclipse' },
  { peakUtc: '2035-08-19T01:12:15Z', body: 'lunar', subtype: 'Partial', label: 'Partial Lunar Eclipse' },
  { peakUtc: '2035-09-02T01:56:46Z', body: 'solar', subtype: 'Total', label: 'Total Solar Eclipse' },
  { peakUtc: '2036-02-11T22:13:06Z', body: 'lunar', subtype: 'Total', label: 'Total Lunar Eclipse' },
  { peakUtc: '2036-02-27T04:46:49Z', body: 'solar', subtype: 'Partial', label: 'Partial Solar Eclipse' },
  { peakUtc: '2036-07-23T10:32:06Z', body: 'solar', subtype: 'Partial', label: 'Partial Solar Eclipse' },
  { peakUtc: '2036-08-07T02:52:32Z', body: 'lunar', subtype: 'Total', label: 'Total Lunar Eclipse' },
  { peakUtc: '2036-08-21T17:25:45Z', body: 'solar', subtype: 'Partial', label: 'Partial Solar Eclipse' },
  { peakUtc: '2037-01-16T09:48:55Z', body: 'solar', subtype: 'Partial', label: 'Partial Solar Eclipse' },
  { peakUtc: '2037-01-31T14:01:38Z', body: 'lunar', subtype: 'Total', label: 'Total Lunar Eclipse' },
  { peakUtc: '2037-07-13T02:40:35Z', body: 'solar', subtype: 'Total', label: 'Total Solar Eclipse' },
  { peakUtc: '2037-07-27T04:09:53Z', body: 'lunar', subtype: 'Partial', label: 'Partial Lunar Eclipse' },
  { peakUtc: '2038-01-05T13:47:10Z', body: 'solar', subtype: 'Annular', label: 'Annular Solar Eclipse' },
  { peakUtc: '2038-01-21T03:49:52Z', body: 'lunar', subtype: 'Penumbral', label: 'Penumbral Lunar Eclipse' },
  { peakUtc: '2038-06-17T02:45:02Z', body: 'lunar', subtype: 'Penumbral', label: 'Penumbral Lunar Eclipse' },
  { peakUtc: '2038-07-02T13:32:54Z', body: 'solar', subtype: 'Annular', label: 'Annular Solar Eclipse' },
  { peakUtc: '2038-07-16T11:35:56Z', body: 'lunar', subtype: 'Penumbral', label: 'Penumbral Lunar Eclipse' },
  { peakUtc: '2038-12-11T17:45:00Z', body: 'lunar', subtype: 'Penumbral', label: 'Penumbral Lunar Eclipse' },
  { peakUtc: '2038-12-26T01:00:10Z', body: 'solar', subtype: 'Total', label: 'Total Solar Eclipse' },
  { peakUtc: '2039-06-06T18:54:25Z', body: 'lunar', subtype: 'Partial', label: 'Partial Lunar Eclipse' },
  { peakUtc: '2039-06-21T17:12:53Z', body: 'solar', subtype: 'Annular', label: 'Annular Solar Eclipse' },
  { peakUtc: '2039-11-30T16:56:28Z', body: 'lunar', subtype: 'Partial', label: 'Partial Lunar Eclipse' },
  { peakUtc: '2039-12-15T16:23:46Z', body: 'solar', subtype: 'Total', label: 'Total Solar Eclipse' },
  { peakUtc: '2040-05-11T03:43:02Z', body: 'solar', subtype: 'Partial', label: 'Partial Solar Eclipse' },
  { peakUtc: '2040-05-26T11:46:22Z', body: 'lunar', subtype: 'Total', label: 'Total Lunar Eclipse' },
  { peakUtc: '2040-11-04T19:09:01Z', body: 'solar', subtype: 'Partial', label: 'Partial Solar Eclipse' },
  { peakUtc: '2040-11-18T19:04:41Z', body: 'lunar', subtype: 'Total', label: 'Total Lunar Eclipse' },
]

export function toLocalCalendarSerial(d: Date): number {
  return Math.floor(
    Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000,
  )
}

export function localDateFromSerial(serial: number): Date {
  const utc = new Date(serial * 86_400_000)
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate(), 12, 0, 0)
}

/**
 * Analytical Jean Meeus (Astronomical Algorithms, Ch. 49 & 54) lunar-node syzygy
 * fallback for dates outside the 2025–2040 NASA GSFC catalog so offline eclipse
 * protection remains operational in any future decade.
 */
function approximateMeeusEclipsesNearYear(year: number): EclipseEvent[] {
  const results: EclipseEvent[] = []
  const kCenter = Math.round((year - 2000) * 12.3685)
  for (let dk = -16; dk <= 16; dk += 1) {
    for (const half of [0, 0.5] as const) {
      const k = kCenter + dk + half
      const T = k / 1236.85
      // Mean JDE of New (half=0) or Full (half=0.5) Moon
      const jde =
        2451550.09766 +
        29.530588861 * k +
        0.00015437 * T * T -
        0.00000015 * T * T * T
      // Moon's argument of latitude F (degrees) at syzygy
      const Fdeg =
        160.7108 +
        390.67050284 * k -
        0.0016118 * T * T -
        0.00000227 * T * T * T
      const sinF = Math.abs(Math.sin((Fdeg * Math.PI) / 180))
      // Eclipse limit: |sin F| < 0.36 (~21 deg from ascending/descending lunar node)
      if (sinF < 0.36) {
        const unixMs = (jde - 2440587.5) * 86_400_000
        const d = new Date(unixMs)
        const body = half === 0 ? 'solar' : 'lunar'
        const subtype = sinF < 0.16 ? 'Total' : 'Partial'
        results.push({
          peakUtc: d.toISOString(),
          body,
          subtype,
          label: `${subtype} ${body === 'solar' ? 'Solar' : 'Lunar'} Eclipse`,
        })
      }
    }
  }
  return results
}

/**
 * Evaluates whether `now` falls within an active 5-day Eclipse Lockout Window:
 * - 2 calendar days before the eclipse (`dayOffset = -2, -1`)
 * - The local calendar day of the eclipse (`dayOffset = 0`)
 * - 2 calendar days after the eclipse (`dayOffset = +1, +2`)
 */
export function getEclipseLockoutStatus(
  now: Date = new Date(),
): EclipseLockoutStatus {
  const year = now.getFullYear()
  const events: readonly EclipseEvent[] =
    year >= 2025 && year <= 2040
      ? NASA_ECLIPSE_CATALOG_2025_2040
      : approximateMeeusEclipsesNearYear(year)

  const todaySerial = toLocalCalendarSerial(now)
  let activeEclipse: EclipseEvent | null = null
  let activeDayOffset: number | null = null
  let activeEclipseSerial: number | null = null
  let nextUpcomingEclipse: EclipseEvent | null = null

  for (const ev of events) {
    const peakDate = new Date(ev.peakUtc)
    const evSerial = toLocalCalendarSerial(peakDate)
    const diff = todaySerial - evSerial

    if (Math.abs(diff) <= ECLIPSE_BUFFER_DAYS) {
      if (
        activeDayOffset === null ||
        Math.abs(diff) < Math.abs(activeDayOffset)
      ) {
        activeEclipse = ev
        activeDayOffset = diff
        activeEclipseSerial = evSerial
      }
    }

    if (nextUpcomingEclipse === null && evSerial > todaySerial + ECLIPSE_BUFFER_DAYS) {
      nextUpcomingEclipse = ev
    }
  }

  if (activeEclipse && activeDayOffset !== null && activeEclipseSerial !== null) {
    return {
      isRestricted: true,
      activeEclipse,
      dayOffset: activeDayOffset,
      windowStartLocal: localDateFromSerial(
        activeEclipseSerial - ECLIPSE_BUFFER_DAYS,
      ),
      eclipseDayLocal: localDateFromSerial(activeEclipseSerial),
      windowEndLocal: localDateFromSerial(
        activeEclipseSerial + ECLIPSE_BUFFER_DAYS,
      ),
      resumesLocal: localDateFromSerial(
        activeEclipseSerial + ECLIPSE_BUFFER_DAYS + 1,
      ),
      nextUpcomingEclipse,
    }
  }

  return {
    isRestricted: false,
    activeEclipse: null,
    dayOffset: null,
    windowStartLocal: null,
    eclipseDayLocal: null,
    windowEndLocal: null,
    resumesLocal: null,
    nextUpcomingEclipse,
  }
}

export function formatEclipseShortDate(d: Date): string {
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}
