import type { WeeklySummary } from '@pomodoro/shared'
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Database } from '../../db/client.ts'
import { aiSummaries, focusSessions, users } from '../../db/schema.ts'
import { AiUnavailableError, REVIEW_MODEL, type ReviewWriter } from '../../lib/claude.ts'
import { createTestDatabase } from '../../test/testApp.ts'
import { getOrCreateWeeklySummary, getWeeklyDigest } from './service.ts'

const TZ = 'Europe/London'
/** Thursday 24 December 2026, midday in London. */
const NOW = new Date('2026-12-24T12:00:00Z')
const DAY_MS = 24 * 60 * 60 * 1000

const SUMMARY: WeeklySummary = {
  headline: 'A steady week.',
  highlights: ['Most of your time went to Thesis.'],
  suggestion: 'Try a short session on Sunday.',
}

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

/** Saves a focus session that started at an exact moment (UTC). */
async function focus(userId: string, startedAt: string, taskName = 'Thesis', actualSeconds = 1500, completed = true) {
  await db.insert(focusSessions).values({
    userId,
    taskName,
    startedAt: new Date(startedAt),
    plannedSeconds: 1500,
    actualSeconds,
    completed,
  })
}

/** A fake Claude that always writes SUMMARY, and counts how often it is asked. */
function fakeWriter() {
  return vi.fn<ReviewWriter>(async () => SUMMARY)
}

describe('getWeeklyDigest', () => {
  it('adds up the last 7 days by day and by task, oldest day first', async () => {
    await focus(sunny, '2026-12-21T09:00:00Z', 'Thesis')
    await focus(sunny, '2026-12-21T10:00:00Z', 'Thesis', 600, false)
    await focus(sunny, '2026-12-24T09:00:00Z', 'Reading')

    const { weekStart, digest } = await getWeeklyDigest(db, sunny, TZ, NOW)

    expect(weekStart).toBe('2026-12-18')
    expect(digest.days.map((d) => d.date)).toEqual([
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
    ])
    expect(digest.days[3]).toEqual({ date: '2026-12-21', focusSeconds: 2100, completedSessions: 1, stoppedSessions: 1 })
    expect(digest.days[0]).toEqual({ date: '2026-12-18', focusSeconds: 0, completedSessions: 0, stoppedSessions: 0 })
    expect(digest.tasks).toHaveLength(2)
    expect(digest.tasks).toEqual(
      expect.arrayContaining([
        { name: 'Thesis', focusSeconds: 2100, sessions: 2 },
        { name: 'Reading', focusSeconds: 1500, sessions: 1 },
      ]),
    )
  })

  it("leaves out sessions before the 7 days, and other people's sessions", async () => {
    await focus(sunny, '2026-12-17T12:00:00Z') // 8 days ago
    await focus(partner, '2026-12-23T12:00:00Z')

    const { digest } = await getWeeklyDigest(db, sunny, TZ, NOW)

    expect(digest.tasks).toEqual([])
  })

  it("counts days in the user's time zone", async () => {
    // 23:30 on 23 December in London is already 24 December in Taipei.
    await focus(sunny, '2026-12-23T23:30:00Z')

    const london = await getWeeklyDigest(db, sunny, 'Europe/London', NOW)
    const taipei = await getWeeklyDigest(db, sunny, 'Asia/Taipei', NOW)

    expect(london.digest.days.find((d) => d.focusSeconds > 0)?.date).toBe('2026-12-23')
    expect(taipei.digest.days.find((d) => d.focusSeconds > 0)?.date).toBe('2026-12-24')
  })
})

describe('getOrCreateWeeklySummary', () => {
  it('asks Claude the first time, and saves the review with the model', async () => {
    await focus(sunny, '2026-12-23T12:00:00Z')
    const writer = fakeWriter()

    const response = await getOrCreateWeeklySummary(db, writer, sunny, TZ, NOW)

    expect(response).toEqual({ weekStart: '2026-12-18', summary: SUMMARY, createdAt: NOW.toISOString() })
    expect(writer).toHaveBeenCalledTimes(1)
    // The prompt holds the task name, but nothing that names the user.
    const prompt = writer.mock.calls[0][0]
    expect(prompt.user).toContain('Thesis')
    expect(prompt.user).not.toContain(sunny)
    expect(prompt.user).not.toContain('sunny@example.com')

    const rows = await db.select().from(aiSummaries)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ userId: sunny, weekStart: '2026-12-18', model: REVIEW_MODEL })
  })

  it('returns the saved review for 7 days, without asking Claude again', async () => {
    await focus(sunny, '2026-12-23T12:00:00Z')
    const writer = fakeWriter()

    const first = await getOrCreateWeeklySummary(db, writer, sunny, TZ, NOW)
    const later = new Date(NOW.getTime() + 6 * DAY_MS)
    await focus(sunny, '2026-12-29T12:00:00Z') // new focus does not matter yet
    const second = await getOrCreateWeeklySummary(db, writer, sunny, TZ, later)

    expect(second).toEqual(first)
    expect(writer).toHaveBeenCalledTimes(1)
  })

  it('writes a new review once 7 days have passed', async () => {
    await focus(sunny, '2026-12-23T12:00:00Z')
    await focus(sunny, '2026-12-30T12:00:00Z')
    const writer = fakeWriter()

    await getOrCreateWeeklySummary(db, writer, sunny, TZ, NOW)
    const response = await getOrCreateWeeklySummary(db, writer, sunny, TZ, new Date(NOW.getTime() + 7 * DAY_MS))

    expect(writer).toHaveBeenCalledTimes(2)
    expect(response.weekStart).toBe('2026-12-25')
    expect(await db.select().from(aiSummaries)).toHaveLength(2)
  })

  it('does not ask Claude, or save anything, for a week with no focus', async () => {
    const writer = fakeWriter()

    const response = await getOrCreateWeeklySummary(db, writer, sunny, TZ, NOW)

    expect(response).toEqual({ weekStart: '2026-12-18', summary: null, createdAt: null })
    expect(writer).not.toHaveBeenCalled()
    expect(await db.select().from(aiSummaries)).toEqual([])
  })

  it("keeps each user's review to themselves", async () => {
    await focus(sunny, '2026-12-23T12:00:00Z')
    await focus(partner, '2026-12-23T12:00:00Z', 'Gym')
    const writer = fakeWriter()

    await getOrCreateWeeklySummary(db, writer, sunny, TZ, NOW)
    await getOrCreateWeeklySummary(db, writer, partner, TZ, NOW)

    // The partner's review is their own, not Sunny's saved one.
    expect(writer).toHaveBeenCalledTimes(2)
    expect(writer.mock.calls[1][0].user).toContain('Gym')
    expect(writer.mock.calls[1][0].user).not.toContain('Thesis')
  })

  it('saves nothing when Claude is unavailable, so the next request tries again', async () => {
    await focus(sunny, '2026-12-23T12:00:00Z')
    const failing = vi.fn<ReviewWriter>(async () => {
      throw new AiUnavailableError('overloaded')
    })

    await expect(getOrCreateWeeklySummary(db, failing, sunny, TZ, NOW)).rejects.toBeInstanceOf(AiUnavailableError)
    expect(await db.select().from(aiSummaries)).toEqual([])

    const writer = fakeWriter()
    expect((await getOrCreateWeeklySummary(db, writer, sunny, TZ, NOW)).summary).toEqual(SUMMARY)
  })

  it('returns the saved copy when another request saved the same 7 days first', async () => {
    await focus(sunny, '2026-12-23T12:00:00Z')
    // As if a second request finished while this one waited for Claude.
    const writer = vi.fn<ReviewWriter>(async () => {
      await db.insert(aiSummaries).values({
        userId: sunny,
        weekStart: '2026-12-18',
        content: { ...SUMMARY, headline: 'Saved first.' },
        model: REVIEW_MODEL,
        createdAt: NOW,
      })
      return SUMMARY
    })

    const response = await getOrCreateWeeklySummary(db, writer, sunny, TZ, NOW)

    expect(response.summary?.headline).toBe('Saved first.')
    expect(await db.select().from(aiSummaries).where(eq(aiSummaries.userId, sunny))).toHaveLength(1)
  })
})
