import { describe, expect, it } from 'vitest'
import { dateIn, daysEndingOn, isTimeZoneName, StatsQuery } from './stats.ts'

describe('isTimeZoneName', () => {
  it('accepts real IANA names', () => {
    expect(isTimeZoneName('Asia/Taipei')).toBe(true)
    expect(isTimeZoneName('Europe/London')).toBe(true)
    expect(isTimeZoneName('America/Argentina/Buenos_Aires')).toBe(true)
    expect(isTimeZoneName('UTC')).toBe(true)
  })

  it('refuses names that do not exist', () => {
    expect(isTimeZoneName('Mars/Olympus')).toBe(false)
    expect(isTimeZoneName('Taipei')).toBe(false)
  })

  it('refuses offsets, which PostgreSQL would read with the sign flipped', () => {
    expect(isTimeZoneName('+08:00')).toBe(false)
    expect(isTimeZoneName('-05:00')).toBe(false)
  })

  it('refuses anything that could be more than a name', () => {
    expect(isTimeZoneName("UTC'; drop table users; --")).toBe(false)
    expect(isTimeZoneName('')).toBe(false)
  })
})

describe('StatsQuery', () => {
  it('defaults to a week', () => {
    expect(StatsQuery.parse({ tz: 'Asia/Taipei' })).toEqual({ range: 'week', tz: 'Asia/Taipei' })
  })

  it('needs a time zone, and only knows week and month', () => {
    expect(StatsQuery.safeParse({ range: 'week' }).success).toBe(false)
    expect(StatsQuery.safeParse({ range: 'year', tz: 'UTC' }).success).toBe(false)
  })
})

describe('dateIn', () => {
  it('gives the date where the user is, not where the server is', () => {
    // 23:30 UTC on 1 December is already 07:30 on 2 December in Taipei.
    const moment = new Date('2026-12-01T23:30:00Z')

    expect(dateIn('Asia/Taipei', moment)).toBe('2026-12-02')
    expect(dateIn('Europe/London', moment)).toBe('2026-12-01')
  })

  it('follows daylight saving time', () => {
    // London is UTC+1 in summer, so 23:30 UTC is already the next day there.
    expect(dateIn('Europe/London', new Date('2026-07-01T23:30:00Z'))).toBe('2026-07-02')
    // ...and UTC+0 in winter, so it is not.
    expect(dateIn('Europe/London', new Date('2026-12-01T23:30:00Z'))).toBe('2026-12-01')
  })
})

describe('daysEndingOn', () => {
  it('lists the days up to and including the last one, oldest first', () => {
    expect(daysEndingOn('2026-12-03', 3)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03'])
  })

  it('crosses month and year boundaries', () => {
    expect(daysEndingOn('2027-01-02', 4)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
  })

  it('knows leap years', () => {
    expect(daysEndingOn('2028-03-01', 2)).toEqual(['2028-02-29', '2028-03-01'])
    expect(daysEndingOn('2027-03-01', 2)).toEqual(['2027-02-28', '2027-03-01'])
  })

  it('gives 7 days for a week', () => {
    expect(daysEndingOn('2026-12-01', 7)).toHaveLength(7)
  })
})
