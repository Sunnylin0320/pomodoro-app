import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import { createTestApp, TEST_ORIGIN } from '../../test/testApp.ts'

let app: Awaited<ReturnType<typeof createTestApp>>['app']

beforeEach(async () => {
  ;({ app } = await createTestApp())
})

/** A logged-in browser that can save sessions and read stats. */
async function loggedIn(name: string) {
  const agent = request.agent(app)
  await agent
    .post('/api/auth/signup')
    .set('Origin', TEST_ORIGIN)
    .send({ email: `${name}@example.com`, password: 'correct horse', displayName: name })
  return {
    save: (minutesAgo: number) =>
      agent
        .post('/api/sessions')
        .set('Origin', TEST_ORIGIN)
        .send({
          id: randomUUID(),
          taskName: '',
          startedAt: Date.now() - minutesAgo * 60 * 1000,
          plannedSeconds: 1500,
          actualSeconds: 1500,
          completed: true,
        }),
    stats: (query: string) => agent.get(`/api/stats${query}`),
  }
}

describe('GET /api/stats', () => {
  it("adds up this user's sessions for the week", async () => {
    const sunny = await loggedIn('sunny')
    const partner = await loggedIn('partner')
    await sunny.save(30)
    await sunny.save(60)
    await partner.save(30)

    const response = await sunny.stats('?range=week&tz=UTC')

    expect(response.status).toBe(200)
    expect(response.body.range).toBe('week')
    expect(response.body.timeZone).toBe('UTC')
    expect(response.body.days).toHaveLength(7)
    expect(response.body.totals).toEqual({ focusSeconds: 3000, completedSessions: 2 })
  })

  it('defaults to a week, and knows a month', async () => {
    const sunny = await loggedIn('sunny')

    expect((await sunny.stats('?tz=Europe/London')).body.days).toHaveLength(7)
    expect((await sunny.stats('?range=month&tz=Europe/London')).body.days).toHaveLength(30)
  })

  it('needs a real time zone name', async () => {
    const sunny = await loggedIn('sunny')

    const missing = await sunny.stats('?range=week')
    const offset = await sunny.stats(`?tz=${encodeURIComponent('+08:00')}`)
    const unknown = await sunny.stats('?tz=Mars/Olympus')

    expect(missing.status).toBe(400)
    expect(offset.status).toBe(400)
    expect(unknown.status).toBe(400)
    expect(unknown.body.error.message).toBe('tz: Must be a time zone name, such as Europe/London.')
  })

  it('answers 401 without a login', async () => {
    expect((await request(app).get('/api/stats?tz=UTC')).status).toBe(401)
  })
})
