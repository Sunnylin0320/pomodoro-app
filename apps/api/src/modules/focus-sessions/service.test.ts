import { randomUUID } from 'node:crypto'
import type { CreateFocusSessionRequest } from '@pomodoro/shared'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Database } from '../../db/client.ts'
import { focusSessions, users } from '../../db/schema.ts'
import { createTestDatabase } from '../../test/testApp.ts'
import { listFocusSessions, saveFocusSession } from './service.ts'

const MINUTE_MS = 60 * 1000
const DAY_MS = 24 * 60 * MINUTE_MS
/** A fixed "now", so the tests do not depend on today's date. */
const now = new Date('2026-12-01T12:00:00Z')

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

/** A 25-minute session that started `minutesAgo` before now. */
function finished(minutesAgo: number, overrides: Partial<CreateFocusSessionRequest> = {}): CreateFocusSessionRequest {
  return {
    id: randomUUID(),
    taskName: 'Write the README',
    startedAt: now.getTime() - minutesAgo * MINUTE_MS,
    plannedSeconds: 1500,
    actualSeconds: 1500,
    completed: true,
    ...overrides,
  }
}

describe('saveFocusSession', () => {
  it('saves a session and returns it with times in milliseconds', async () => {
    const input = finished(30)
    const { session, created } = await saveFocusSession(db, sunny, input, now)

    expect(created).toBe(true)
    expect(session).toEqual({
      id: input.id,
      taskName: 'Write the README',
      startedAt: input.startedAt,
      plannedSeconds: 1500,
      actualSeconds: 1500,
      completed: true,
    })
  })

  it('keeps one copy when the same save arrives twice', async () => {
    const input = finished(30)
    await saveFocusSession(db, sunny, input, now)
    const again = await saveFocusSession(db, sunny, input, now)

    expect(again.created).toBe(false)
    expect(again.session.id).toBe(input.id)
    expect(await db.select().from(focusSessions)).toHaveLength(1)
  })

  it('keeps one copy even when both copies arrive at the same moment', async () => {
    const input = finished(30)
    const results = await Promise.all([
      saveFocusSession(db, sunny, input, now),
      saveFocusSession(db, sunny, input, now),
    ])

    expect(results.filter((result) => result.created)).toHaveLength(1)
    expect(await db.select().from(focusSessions)).toHaveLength(1)
  })

  it("never shows someone else's session, even for the same id", async () => {
    const input = finished(30, { taskName: 'Secret plans' })
    await saveFocusSession(db, sunny, input, now)

    await expect(saveFocusSession(db, partner, input, now)).rejects.toMatchObject({
      status: 409,
      code: 'ID_CONFLICT',
    })
  })

  it('allows a few minutes of clock difference, but not a session from the future', async () => {
    await expect(saveFocusSession(db, sunny, finished(-4), now)).resolves.toMatchObject({ created: true })
    await expect(saveFocusSession(db, sunny, finished(-10), now)).rejects.toMatchObject({ status: 400 })
  })
})

describe('listFocusSessions', () => {
  it("lists only this user's sessions, oldest first", async () => {
    const later = finished(30, { taskName: 'Later' })
    const earlier = finished(90, { taskName: 'Earlier' })
    await saveFocusSession(db, sunny, later, now)
    await saveFocusSession(db, sunny, earlier, now)
    await saveFocusSession(db, partner, finished(60, { taskName: "Partner's" }), now)

    const list = await listFocusSessions(db, sunny, {}, now)

    expect(list.map((session) => session.taskName)).toEqual(['Earlier', 'Later'])
  })

  it('returns the last 7 days by default', async () => {
    await saveFocusSession(db, sunny, finished((6 * DAY_MS) / MINUTE_MS, { taskName: '6 days ago' }), now)
    await saveFocusSession(db, sunny, finished((8 * DAY_MS) / MINUTE_MS, { taskName: '8 days ago' }), now)

    const list = await listFocusSessions(db, sunny, {}, now)

    expect(list.map((session) => session.taskName)).toEqual(['6 days ago'])
  })

  it('includes from and excludes to, so back-to-back ranges never count a session twice', async () => {
    const input = finished(60)
    await saveFocusSession(db, sunny, input, now)

    expect(await listFocusSessions(db, sunny, { from: input.startedAt, to: now.getTime() }, now)).toHaveLength(1)
    expect(await listFocusSessions(db, sunny, { from: input.startedAt - DAY_MS, to: input.startedAt }, now)).toHaveLength(0)
  })

  it('refuses a range longer than a year, even when one end is left out', async () => {
    await expect(listFocusSessions(db, sunny, { from: now.getTime() - 400 * DAY_MS }, now)).rejects.toMatchObject({
      status: 400,
    })
  })
})
