import { beforeEach, describe, expect, it } from 'vitest'
import type { Database } from '../db/client.ts'
import { createTestDatabase } from '../test/testApp.ts'
import { HttpError } from './httpError.ts'
import { countAttempt, type RateLimitRule } from './rateLimit.ts'

const rule: RateLimitRule = { name: 'test', limit: 3, windowMs: 60_000 }
const start = new Date('2026-12-10T09:00:00Z')
const later = (ms: number) => new Date(start.getTime() + ms)

let db: Database

beforeEach(async () => {
  db = await createTestDatabase()
})

/** The error the attempt threw, or undefined if it was allowed. */
async function attempt(subject = 'a', now = start): Promise<HttpError | undefined> {
  try {
    await countAttempt(db, rule, subject, now)
    return undefined
  } catch (error) {
    if (error instanceof HttpError) return error
    throw error
  }
}

describe('countAttempt', () => {
  it('allows attempts up to the limit, then refuses with 429', async () => {
    expect(await attempt()).toBeUndefined()
    expect(await attempt()).toBeUndefined()
    expect(await attempt()).toBeUndefined()

    const refused = await attempt()
    expect(refused?.status).toBe(429)
    expect(refused?.code).toBe('TOO_MANY_REQUESTS')
  })

  it('says how long to wait, counted from the start of the window', async () => {
    for (let i = 0; i < 3; i++) await attempt()

    // 20 seconds into a 60-second window: 40 seconds left.
    const refused = await attempt('a', later(20_000))

    expect(refused?.retryAfterSeconds).toBe(40)
    expect(refused?.message).toBe('Too many attempts. Try again in 1 minute.')
  })

  it('starts counting again once the window is over', async () => {
    for (let i = 0; i < 4; i++) await attempt()

    expect(await attempt('a', later(60_000))).toBeUndefined()
    expect(await attempt('a', later(60_001))).toBeUndefined()
  })

  it('counts each subject on its own', async () => {
    for (let i = 0; i < 4; i++) await attempt('a')

    expect(await attempt('b')).toBeUndefined()
  })

  it('counts each rule on its own, even for the same subject', async () => {
    for (let i = 0; i < 4; i++) await attempt('a')

    await expect(countAttempt(db, { ...rule, name: 'other' }, 'a', start)).resolves.toBeUndefined()
  })

  it('counts attempts that arrive at the same moment', async () => {
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => countAttempt(db, rule, 'a', start)))

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3)
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(2)
  })
})
