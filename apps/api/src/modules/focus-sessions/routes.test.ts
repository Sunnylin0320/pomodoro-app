import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import { createTestApp, TEST_ORIGIN } from '../../test/testApp.ts'

let app: Awaited<ReturnType<typeof createTestApp>>['app']

beforeEach(async () => {
  ;({ app } = await createTestApp())
})

/** A logged-in browser: keeps its cookie and sends our Origin. */
async function loggedIn(name: string) {
  const agent = request.agent(app)
  const signup = await agent
    .post('/api/auth/signup')
    .set('Origin', TEST_ORIGIN)
    .send({ email: `${name}@example.com`, password: 'correct horse', displayName: name })
  expect(signup.status).toBe(201)
  return {
    id: signup.body.user.id as string,
    save: (body: object) => agent.post('/api/sessions').set('Origin', TEST_ORIGIN).send(body),
    list: (query = '') => agent.get(`/api/sessions${query}`),
  }
}

/** A 25-minute session that started half an hour ago. */
function finished(taskName = 'Write the README') {
  return {
    id: randomUUID(),
    taskName,
    startedAt: Date.now() - 30 * 60 * 1000,
    plannedSeconds: 1500,
    actualSeconds: 1500,
    completed: true,
  }
}

describe('POST /api/sessions', () => {
  it('saves a session: 201 the first time, 200 for a repeat', async () => {
    const sunny = await loggedIn('sunny')
    const body = finished()

    const first = await sunny.save(body)
    expect(first.status).toBe(201)
    expect(first.body.session).toEqual(body)

    const repeat = await sunny.save(body)
    expect(repeat.status).toBe(200)
    expect((await sunny.list()).body.sessions).toHaveLength(1)
  })

  it('explains what is wrong with the body', async () => {
    const sunny = await loggedIn('sunny')
    const response = await sunny.save({ ...finished(), actualSeconds: 9999 })

    expect(response.status).toBe(400)
    expect(response.body.error).toEqual({
      code: 'VALIDATION_FAILED',
      message: 'actualSeconds: Cannot be longer than plannedSeconds.',
    })
  })

  it('ignores a userId in the body: the session always belongs to whoever is logged in', async () => {
    const sunny = await loggedIn('sunny')
    const partner = await loggedIn('partner')

    // Partner tries to file a session under Sunny's real id.
    await partner.save({ ...finished('Sneaky'), userId: sunny.id })

    expect((await sunny.list()).body.sessions).toEqual([])
    expect((await partner.list()).body.sessions).toHaveLength(1)
  })

  it('answers 401 without a login', async () => {
    const response = await request(app).post('/api/sessions').set('Origin', TEST_ORIGIN).send(finished())

    expect(response.status).toBe(401)
  })
})

describe('GET /api/sessions', () => {
  it("shows each person only their own sessions", async () => {
    const sunny = await loggedIn('sunny')
    const partner = await loggedIn('partner')
    await sunny.save(finished('Sunny task'))
    await partner.save(finished('Partner task'))

    const sunnyList = await sunny.list()
    expect(sunnyList.status).toBe(200)
    expect(sunnyList.body.sessions.map((s: { taskName: string }) => s.taskName)).toEqual(['Sunny task'])
  })

  it('reads from and to from the query string', async () => {
    const sunny = await loggedIn('sunny')
    const body = finished()
    await sunny.save(body)

    const inside = await sunny.list(`?from=${body.startedAt}&to=${Date.now()}`)
    const before = await sunny.list(`?from=${body.startedAt - 60_000}&to=${body.startedAt}`)
    expect(inside.body.sessions).toHaveLength(1)
    expect(before.body.sessions).toHaveLength(0)
  })

  it('refuses a broken query string', async () => {
    const sunny = await loggedIn('sunny')

    expect((await sunny.list('?from=yesterday')).status).toBe(400)
    expect((await sunny.list('?from=2000&to=1000')).status).toBe(400)
  })

  it('answers 401 without a login', async () => {
    expect((await request(app).get('/api/sessions')).status).toBe(401)
  })
})
