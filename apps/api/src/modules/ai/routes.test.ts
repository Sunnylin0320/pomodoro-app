import { randomUUID } from 'node:crypto'
import type { WeeklySummary } from '@pomodoro/shared'
import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Database } from '../../db/client.ts'
import { rateLimits, users } from '../../db/schema.ts'
import { AiUnavailableError, type ReviewWriter } from '../../lib/claude.ts'
import { AI_REVIEW_DAILY_TOTAL, AI_REVIEW_PER_USER } from '../../lib/rateLimit.ts'
import { createSession, SESSION_COOKIE } from '../../lib/sessions.ts'
import { createTestApp, TEST_ORIGIN } from '../../test/testApp.ts'

const URL = '/api/ai/weekly-summary?tz=Europe/London'
const SUMMARY: WeeklySummary = {
  headline: 'A steady week.',
  highlights: ['Most of your time went to Thesis.'],
  suggestion: 'Try a short session on Sunday.',
}

let app: Awaited<ReturnType<typeof createTestApp>>['app']
let db: Database
let writer: ReturnType<typeof vi.fn<ReviewWriter>>

beforeEach(async () => {
  writer = vi.fn<ReviewWriter>(async () => SUMMARY)
  ;({ app, db } = await createTestApp({ writeReview: writer }))
  // Keep the warnings for unavailable reviews out of the test output.
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

/** A logged-in browser that can save focus sessions and ask for the review. */
async function loggedIn(name: string) {
  const agent = request.agent(app)
  await agent
    .post('/api/auth/signup')
    .set('Origin', TEST_ORIGIN)
    .send({ email: `${name}@example.com`, password: 'correct horse', displayName: name })
  return {
    focus: (taskName: string, minutesAgo = 30) =>
      agent
        .post('/api/sessions')
        .set('Origin', TEST_ORIGIN)
        .send({
          id: randomUUID(),
          taskName,
          startedAt: Date.now() - minutesAgo * 60 * 1000,
          plannedSeconds: 1500,
          actualSeconds: 1500,
          completed: true,
        }),
    review: (url = URL) => agent.get(url),
  }
}

describe('GET /api/ai/weekly-summary', () => {
  it('needs a login', async () => {
    const res = await request(app).get(URL)
    expect(res.status).toBe(401)
    expect(writer).not.toHaveBeenCalled()
  })

  it('refuses guest accounts', async () => {
    const [guest] = await db
      .insert(users)
      .values({ displayName: 'Guest', isGuest: true, expiresAt: new Date(Date.now() + 86_400_000) })
      .returning()
    const { token } = await createSession(db, guest.id)

    const res = await request(app).get(URL).set('Cookie', `${SESSION_COOKIE}=${token}`)

    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('GUESTS_NOT_ALLOWED')
    expect(writer).not.toHaveBeenCalled()
  })

  it('needs a real time zone', async () => {
    const sunny = await loggedIn('sunny')
    expect((await sunny.review('/api/ai/weekly-summary')).status).toBe(400)
    expect((await sunny.review('/api/ai/weekly-summary?tz=%2B08:00')).status).toBe(400)
  })

  it('returns the review, then the same saved one without asking Claude again', async () => {
    const sunny = await loggedIn('sunny')
    await sunny.focus('Thesis')

    const first = await sunny.review()
    const second = await sunny.review()

    expect(first.status).toBe(200)
    expect(first.body).toMatchObject({ summary: SUMMARY, weekStart: expect.any(String), createdAt: expect.any(String) })
    expect(second.body).toEqual(first.body)
    expect(writer).toHaveBeenCalledTimes(1)
  })

  it('answers with no summary for a week with no focus, without asking Claude', async () => {
    const sunny = await loggedIn('sunny')

    const res = await sunny.review()

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ summary: null, createdAt: null })
    expect(writer).not.toHaveBeenCalled()
  })

  it("gives each user a review of their own focus only", async () => {
    const sunny = await loggedIn('sunny')
    const partner = await loggedIn('partner')
    await sunny.focus('Thesis')
    await partner.focus('Gym')

    await sunny.review()
    await partner.review()

    expect(writer).toHaveBeenCalledTimes(2)
    expect(writer.mock.calls[0][0].user).toContain('Thesis')
    expect(writer.mock.calls[0][0].user).not.toContain('Gym')
    expect(writer.mock.calls[1][0].user).toContain('Gym')
    expect(writer.mock.calls[1][0].user).not.toContain('Thesis')
  })

  it('answers 503 "try again later" when Claude is unavailable, without the reason', async () => {
    writer.mockRejectedValueOnce(new AiUnavailableError('overloaded'))
    const sunny = await loggedIn('sunny')
    await sunny.focus('Thesis')

    const res = await sunny.review()

    expect(res.status).toBe(503)
    expect(res.headers['retry-after']).toBe('60')
    expect(res.body.error.code).toBe('AI_UNAVAILABLE')
    expect(JSON.stringify(res.body)).not.toContain('overloaded')

    // Nothing was saved, so the next request asks Claude again and succeeds.
    expect((await sunny.review()).body.summary).toEqual(SUMMARY)
  })

  it('answers 500 for our own mistakes, such as a wrong API key', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    writer.mockRejectedValueOnce(new Error('401 invalid x-api-key'))
    const sunny = await loggedIn('sunny')
    await sunny.focus('Thesis')

    const res = await sunny.review()

    expect(res.status).toBe(500)
    expect(JSON.stringify(res.body)).not.toContain('api-key')
  })

  it('limits how often one user can ask', async () => {
    const sunny = await loggedIn('sunny')
    for (let i = 0; i < AI_REVIEW_PER_USER.limit; i++) {
      expect((await sunny.review()).status).toBe(200)
    }

    const res = await sunny.review()

    expect(res.status).toBe(429)
    expect(res.headers['retry-after']).toBeDefined()
  })

  it('stops asking Claude for anyone once the site-wide daily limit is used up', async () => {
    // As if many accounts had already been reviewed today.
    await db.insert(rateLimits).values({
      key: `${AI_REVIEW_DAILY_TOTAL.name}:all`,
      windowStart: new Date(),
      count: AI_REVIEW_DAILY_TOTAL.limit,
    })
    const sunny = await loggedIn('sunny')
    await sunny.focus('Thesis')

    const res = await sunny.review()

    expect(res.status).toBe(429)
    expect(writer).not.toHaveBeenCalled()
  })

  it('still returns a saved review when the daily limit is used up', async () => {
    const sunny = await loggedIn('sunny')
    await sunny.focus('Thesis')
    const first = await sunny.review()
    await db
      .insert(rateLimits)
      .values({ key: `${AI_REVIEW_DAILY_TOTAL.name}:all`, windowStart: new Date(), count: AI_REVIEW_DAILY_TOTAL.limit })
      .onConflictDoUpdate({ target: rateLimits.key, set: { count: AI_REVIEW_DAILY_TOTAL.limit } })

    const second = await sunny.review()

    expect(second.status).toBe(200)
    expect(second.body).toEqual(first.body)
  })
})
