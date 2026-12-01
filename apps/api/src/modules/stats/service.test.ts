import { beforeEach, describe, expect, it } from 'vitest'
import type { Database } from '../../db/client.ts'
import { focusSessions, users } from '../../db/schema.ts'
import { createTestDatabase } from '../../test/testApp.ts'
import { getStats } from './service.ts'

let db: Database
let sunny: string
let partner: string

beforeEach(async () => {
  db = await createTestDatabase()
  const created = await db
    .insert(users)
    .values([
      { email: 'sunny@example.com', passwordHash: 'x', displayName: 'Sunny' },
      { email: 'partner@example.com', passwordHash: 'x', displayName: 'Partner' },
    ])
    .returning()
  ;[sunny, partner] = created.map((user) => user.id)
})

/** Saves a session that started at an exact moment (UTC). */
async function sessionAt(userId: string, startedAt: string, actualSeconds = 1500, completed = true) {
  await db.insert(focusSessions).values({
    userId,
    startedAt: new Date(startedAt),
    plannedSeconds: 1500,
    actualSeconds,
    completed,
  })
}

/** A day's numbers, picked out of the answer. */
function dayOf(stats: Awaited<ReturnType<typeof getStats>>, date: string) {
  return stats.days.find((day) => day.date === date)
}

describe('getStats', () => {
  it('lists every day of the week, oldest first, with 0 for empty days', async () => {
    const stats = await getStats(db, sunny, { range: 'week', tz: 'UTC' }, new Date('2026-12-07T12:00:00Z'))

    expect(stats.days.map((day) => day.date)).toEqual([
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
    ])
    expect(stats.days.every((day) => day.focusSeconds === 0)).toBe(true)
    expect(stats.totals).toEqual({ focusSeconds: 0, completedSessions: 0 })
  })

  it('adds up focus time and completed sessions per day', async () => {
    await sessionAt(sunny, '2026-12-07T09:00:00Z')
    await sessionAt(sunny, '2026-12-07T10:00:00Z')
    // Stopped after 10 minutes: the time counts, the session is not "completed".
    await sessionAt(sunny, '2026-12-07T11:00:00Z', 600, false)
    await sessionAt(sunny, '2026-12-05T09:00:00Z')

    const stats = await getStats(db, sunny, { range: 'week', tz: 'UTC' }, new Date('2026-12-07T12:00:00Z'))

    expect(dayOf(stats, '2026-12-07')).toEqual({ date: '2026-12-07', focusSeconds: 3600, completedSessions: 2 })
    expect(dayOf(stats, '2026-12-05')).toEqual({ date: '2026-12-05', focusSeconds: 1500, completedSessions: 1 })
    expect(stats.totals).toEqual({ focusSeconds: 5100, completedSessions: 3 })
  })

  it("counts only this user's sessions", async () => {
    await sessionAt(partner, '2026-12-07T09:00:00Z')

    const stats = await getStats(db, sunny, { range: 'week', tz: 'UTC' }, new Date('2026-12-07T12:00:00Z'))

    expect(stats.totals.completedSessions).toBe(0)
  })

  it('puts a session on the day it was where the user is', async () => {
    // 23:30 UTC on 1 December is 07:30 on 2 December in Taipei.
    await sessionAt(sunny, '2026-12-01T23:30:00Z')
    const now = new Date('2026-12-03T12:00:00Z')

    const taipei = await getStats(db, sunny, { range: 'week', tz: 'Asia/Taipei' }, now)
    const london = await getStats(db, sunny, { range: 'week', tz: 'Europe/London' }, now)

    expect(dayOf(taipei, '2026-12-02')?.completedSessions).toBe(1)
    expect(dayOf(taipei, '2026-12-01')?.completedSessions).toBe(0)
    expect(dayOf(london, '2026-12-01')?.completedSessions).toBe(1)
  })

  it('uses the daylight saving time of each day, not of today', async () => {
    // London leaves summer time on 25 October 2026. On 24 October it was still
    // UTC+1, so 23:30 UTC was already 00:30 on the 25th there. A fixed winter
    // offset (UTC+0) would wrongly put it on the 24th.
    await sessionAt(sunny, '2026-10-24T23:30:00Z')

    const stats = await getStats(db, sunny, { range: 'week', tz: 'Europe/London' }, new Date('2026-10-28T12:00:00Z'))

    expect(dayOf(stats, '2026-10-25')?.completedSessions).toBe(1)
    expect(dayOf(stats, '2026-10-24')?.completedSessions).toBe(0)
  })

  it('starts the range at local midnight of the first day', async () => {
    const now = new Date('2026-12-07T12:00:00Z')
    // In Taipei (UTC+8) the week starts at 2026-12-01 00:00 local = 2026-11-30 16:00 UTC.
    await sessionAt(sunny, '2026-11-30T15:59:00Z')
    await sessionAt(sunny, '2026-11-30T16:00:00Z')

    const stats = await getStats(db, sunny, { range: 'week', tz: 'Asia/Taipei' }, now)

    expect(stats.totals.completedSessions).toBe(1)
    expect(dayOf(stats, '2026-12-01')?.completedSessions).toBe(1)
  })

  it('covers 30 days for a month', async () => {
    await sessionAt(sunny, '2026-11-08T09:00:00Z')
    await sessionAt(sunny, '2026-11-07T09:00:00Z')

    const stats = await getStats(db, sunny, { range: 'month', tz: 'UTC' }, new Date('2026-12-07T12:00:00Z'))

    expect(stats.days).toHaveLength(30)
    expect(stats.days[0].date).toBe('2026-11-08')
    expect(stats.totals.completedSessions).toBe(1)
  })
})
