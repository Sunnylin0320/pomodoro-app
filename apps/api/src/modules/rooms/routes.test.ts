import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import { createTestApp, TEST_ORIGIN } from '../../test/testApp.ts'

let app: Awaited<ReturnType<typeof createTestApp>>['app']

beforeEach(async () => {
  ;({ app } = await createTestApp())
})

/** Requests from our web app, with no cookie: rooms need no login. */
const create = (body: object) => request(app).post('/api/rooms').set('Origin', TEST_ORIGIN).send(body)
const join = (code: string, body: object, ip = '203.0.113.1') =>
  request(app)
    .post(`/api/rooms/${code}/join`)
    .set('Origin', TEST_ORIGIN)
    .set('X-Forwarded-For', ip)
    .send(body)
const read = (code: string, token?: string) => {
  const req = request(app).get(`/api/rooms/${code}`)
  return token ? req.set('Authorization', `Bearer ${token}`) : req
}

/** A code no test room has, since the real one is random. */
const otherCode = (code: string) => (code === '000000' ? '000001' : '000000')

describe('POST /api/rooms', () => {
  it('creates a room without logging in, and returns its code and a member token', async () => {
    const response = await create({ nickname: '  Sunny ' })

    expect(response.status).toBe(201)
    expect(response.body.room.code).toMatch(/^\d{6}$/)
    expect(response.body.room.members).toEqual([{ id: response.body.room.memberId, nickname: 'Sunny', online: false }])
    expect(response.body.room.memberToken).toEqual(expect.any(String))
    expect(response.headers['set-cookie']).toBeUndefined()
  })

  it('needs a nickname', async () => {
    const response = await create({ nickname: '   ' })

    expect(response.status).toBe(400)
    expect(response.body.error.code).toBe('VALIDATION_FAILED')
  })

  it('refuses another site (CSRF)', async () => {
    const response = await request(app).post('/api/rooms').set('Origin', 'https://evil.example').send({ nickname: 'x' })

    expect(response.status).toBe(403)
  })
})

describe('POST /api/rooms/:code/join', () => {
  it('lets a second person in, and refuses a third', async () => {
    const { code } = (await create({ nickname: 'Sunny' })).body.room

    const partner = await join(code, { nickname: 'Bear' })
    expect(partner.status).toBe(201)
    expect(partner.body.room.members.map((member: { nickname: string }) => member.nickname)).toEqual(['Sunny', 'Bear'])

    const stranger = await join(code, { nickname: 'Stranger' })
    expect(stranger.status).toBe(409)
    expect(stranger.body.error.code).toBe('ROOM_FULL')
  })

  it('answers 404 for a code that opens nothing', async () => {
    const { code } = (await create({ nickname: 'Sunny' })).body.room

    const response = await join(otherCode(code), { nickname: 'Bear' })

    expect(response.status).toBe(404)
    expect(response.body.error.code).toBe('ROOM_NOT_FOUND')
  })

  it('answers 400 for something that is not 6 digits', async () => {
    const response = await join('12ab56', { nickname: 'Bear' })

    expect(response.status).toBe(400)
  })

  it('stops an 11th join from one IP address within a minute, even with the right code', async () => {
    const { code } = (await create({ nickname: 'Sunny' })).body.room
    for (let i = 0; i < 10; i++) {
      expect((await join(otherCode(code), { nickname: 'Guesser' })).status).toBe(404)
    }

    const response = await join(code, { nickname: 'Guesser' })

    expect(response.status).toBe(429)
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0)
  })

  it('does not stop joins from another IP address', async () => {
    const { code } = (await create({ nickname: 'Sunny' })).body.room
    for (let i = 0; i < 11; i++) await join(otherCode(code), { nickname: 'Guesser' }, '198.51.100.7')

    const response = await join(code, { nickname: 'Bear' }, '203.0.113.9')

    expect(response.status).toBe(201)
  })
})

describe('GET /api/rooms/:code', () => {
  it('shows the room to a member', async () => {
    const host = (await create({ nickname: 'Sunny' })).body.room
    await join(host.code, { nickname: 'Bear' })

    const response = await read(host.code, host.memberToken)

    expect(response.status).toBe(200)
    expect(response.body.room.members).toHaveLength(2)
    expect(response.body.room.timer.status).toBe('idle')
    expect(response.body.room.memberToken).toBeUndefined()
  })

  it('answers 401 without a token and 404 with a token from another room', async () => {
    const mine = (await create({ nickname: 'Sunny' })).body.room
    const other = (await create({ nickname: 'Fox' })).body.room

    expect((await read(mine.code)).status).toBe(401)
    expect((await read(mine.code, other.memberToken)).status).toBe(404)
  })
})

describe('POST /api/rooms/:code/ws-ticket', () => {
  const ticketFor = (code: string, token?: string) => {
    const req = request(app).post(`/api/rooms/${code}/ws-ticket`).set('Origin', TEST_ORIGIN)
    return token ? req.set('Authorization', `Bearer ${token}`) : req
  }

  it('gives a member a ticket', async () => {
    const host = (await create({ nickname: 'Sunny' })).body.room

    const response = await ticketFor(host.code, host.memberToken)

    expect(response.status).toBe(201)
    expect(response.body).toEqual({ ticket: expect.any(String), expiresAt: expect.any(Number) })
    expect(response.body.ticket).not.toBe(host.memberToken)
  })

  it('answers 401 without a member token', async () => {
    const host = (await create({ nickname: 'Sunny' })).body.room

    expect((await ticketFor(host.code)).status).toBe(401)
  })
})
