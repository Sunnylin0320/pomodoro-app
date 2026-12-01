// Focus stats: how much the user focused on each day. Shared by the web app
// (which sends its time zone and draws the chart) and the API (which adds up
// the sessions).
//
// A "day" depends on where you are: 07:00 on 2 December in Taipei is still
// 1 December in London. So days are always counted in the user's time zone,
// by its IANA name, which also handles daylight saving time (London moves
// between UTC+0 and UTC+1 twice a year).

import { z } from 'zod'

/** How many days each range covers, ending today. */
export const STATS_RANGE_DAYS = { week: 7, month: 30 } as const
export type StatsRange = keyof typeof STATS_RANGE_DAYS

/**
 * Only names like "Europe/London" or "UTC". Offsets like "+08:00" are refused:
 * browsers accept them, but PostgreSQL reads them as POSIX offsets with the
 * sign flipped, so "+08:00" would mean UTC-8 there.
 */
const TIME_ZONE_NAME = /^(?:UTC|[A-Za-z]+(?:\/[A-Za-z0-9_+-]+)+)$/

/** True for a real IANA time zone name, such as "Asia/Taipei". */
export function isTimeZoneName(value: string): boolean {
  if (!TIME_ZONE_NAME.test(value)) return false
  try {
    // Throws a RangeError for a zone that does not exist, such as "Mars/Olympus".
    new Intl.DateTimeFormat('en', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export const StatsQuery = z.object({
  range: z.enum(['week', 'month']).default('week'),
  /** The browser's own: Intl.DateTimeFormat().resolvedOptions().timeZone */
  tz: z.string().max(64).refine(isTimeZoneName, { error: 'Must be a time zone name, such as Europe/London.' }),
})
export type StatsQuery = z.infer<typeof StatsQuery>

export type StatsDay = {
  /** The calendar day in the user's time zone, as YYYY-MM-DD. */
  date: string
  /** Time actually focused, including sessions stopped early. */
  focusSeconds: number
  /** Sessions that ran to the end. */
  completedSessions: number
}

export type StatsResponse = {
  range: StatsRange
  timeZone: string
  /** Every day in the range, oldest first, including days with no focus. */
  days: StatsDay[]
  totals: { focusSeconds: number; completedSessions: number }
}

/** Today's date in a time zone, as YYYY-MM-DD. */
export function dateIn(timeZone: string, now: Date): string {
  // The "en-CA" locale writes dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

/**
 * The `count` calendar days that end on `lastDay` (YYYY-MM-DD), oldest first.
 * Pure date counting, with no time zone: a calendar day is a calendar day.
 */
export function daysEndingOn(lastDay: string, count: number): string[] {
  const [year, month, day] = lastDay.split('-').map(Number)
  return Array.from({ length: count }, (_, index) => {
    // Date.UTC handles month and year boundaries, and leap years: day 0 is the
    // last day of the month before.
    const date = new Date(Date.UTC(year, month - 1, day - (count - 1 - index)))
    return date.toISOString().slice(0, 10)
  })
}
