import { beforeEach, describe, expect, it } from 'vitest'
import type { Database } from '../db/client.ts'
import { users, userSessions } from '../db/schema.ts'
import { createTestDatabase } from '../test/testApp.ts'
import { createSession, SESSION_LIFETIME_MS, validateSession } from './sessions.ts'

const DAY_MS = 24 * 60 * 60 * 1000
const start = new Date('2026-12-01T09:00:00Z')
const after = (days: number) => new Date(start.getTime() + days * DAY_MS)

let db: Database
let userId: string

beforeEach(async () => {
  db = await createTestDatabase()
  const [user] = await db
    .insert(users)
    .values({ email: 'sunny@example.com', passwordHash: 'x', displayName: 'Sunny' })
    .returning()
  userId = user.id
})

describe('sessions', () => {
  it('keeps only a hash of the token in the database', async () => {
    const { token } = await createSession(db, userId, start)
    const [row] = await db.select().from(userSessions)

    expect(row.id).toMatch(/^[0-9a-f]{64}$/)
    expect(row.id).not.toBe(token)
  })

  it('lasts 30 days if it is not used', async () => {
    // Two separate sessions: using one also extends it (see the renewal test).
    const unused = await createSession(db, userId, start)
    const other = await createSession(db, userId, start)

    expect(unused.expiresAt.getTime() - start.getTime()).toBe(SESSION_LIFETIME_MS)
    expect(await validateSession(db, other.token, after(29))).not.toBeNull()
    expect(await validateSession(db, unused.token, after(31))).toBeNull()
  })

  it('deletes an expired session when it is used', async () => {
    const { token } = await createSession(db, userId, start)
    await validateSession(db, token, after(31))

    expect(await db.select().from(userSessions)).toHaveLength(0)
  })

  it('is extended while in use, so active users stay logged in', async () => {
    const { token } = await createSession(db, userId, start)

    const early = await validateSession(db, token, after(5))
    expect(early?.renewed).toBe(false)

    const late = await validateSession(db, token, after(20))
    expect(late?.renewed).toBe(true)
    // Day 20 + 30 days: still valid on day 45, long after the first 30 days.
    expect(await validateSession(db, token, after(45))).not.toBeNull()
  })
})
