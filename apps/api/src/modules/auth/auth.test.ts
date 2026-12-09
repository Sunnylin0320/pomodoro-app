import { eq } from 'drizzle-orm'
import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Database } from '../../db/client.ts'
import { users } from '../../db/schema.ts'
import { createTestApp, TEST_ORIGIN } from '../../test/testApp.ts'

const sunny = { email: 'sunny@example.com', password: 'correct horse', displayName: 'Sunny' }

let app: Awaited<ReturnType<typeof createTestApp>>['app']
let db: Database

// A fresh, empty database for every test.
beforeEach(async () => {
  ;({ app, db } = await createTestApp())
})

/** A browser: keeps cookies between requests and sends our Origin. */
function browser() {
  const agent = request.agent(app)
  return {
    get: (path: string) => agent.get(path),
    post: (path: string, body?: object) => agent.post(path).set('Origin', TEST_ORIGIN).send(body),
  }
}

/** The session cookie from a response's Set-Cookie header. */
function sessionCookie(response: request.Response): string {
  const cookies = ([] as string[]).concat(response.headers['set-cookie'] ?? [])
  const cookie = cookies.find((c) => c.startsWith('session='))
  if (!cookie) throw new Error('No session cookie was set')
  return cookie
}

describe('sign up', () => {
  it('creates the account, logs it in, and never returns the password hash', async () => {
    const me = browser()
    const response = await me.post('/api/auth/signup', sunny)

    expect(response.status).toBe(201)
    expect(response.body.user).toEqual({
      id: expect.any(String),
      email: 'sunny@example.com',
      displayName: 'Sunny',
      isGuest: false,
    })
    expect(JSON.stringify(response.body)).not.toMatch(/password|argon2/i)

    const current = await me.get('/api/auth/me')
    expect(current.status).toBe(200)
    expect(current.body.user.email).toBe('sunny@example.com')
  })

  it('sets a session cookie that page scripts cannot read', async () => {
    const response = await browser().post('/api/auth/signup', sunny)
    const cookie = sessionCookie(response)

    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/SameSite=Lax/i)
    expect(cookie).toMatch(/Path=\//)
  })

  it('stores an Argon2id hash, not the password', async () => {
    await browser().post('/api/auth/signup', sunny)
    const [row] = await db.select().from(users).where(eq(users.email, 'sunny@example.com'))

    expect(row.passwordHash).toMatch(/^\$argon2id\$/)
    expect(row.passwordHash).not.toContain(sunny.password)
  })

  it('refuses an email that is already registered, in any case', async () => {
    await browser().post('/api/auth/signup', sunny)
    const response = await browser().post('/api/auth/signup', { ...sunny, email: '  SUNNY@example.com' })

    expect(response.status).toBe(409)
    expect(response.body.error.code).toBe('EMAIL_TAKEN')
  })

  it('explains what is wrong with the input', async () => {
    const response = await browser().post('/api/auth/signup', { ...sunny, password: 'short' })

    expect(response.status).toBe(400)
    expect(response.body.error).toEqual({
      code: 'VALIDATION_FAILED',
      message: 'password: Use at least 8 characters.',
    })
  })
})

describe('log in', () => {
  beforeEach(async () => {
    await browser().post('/api/auth/signup', sunny)
  })

  it('logs in with the right password, whatever the email case', async () => {
    const me = browser()
    const response = await me.post('/api/auth/login', { email: 'Sunny@Example.com', password: sunny.password })

    expect(response.status).toBe(200)
    expect(response.body.user.displayName).toBe('Sunny')
    expect((await me.get('/api/auth/me')).status).toBe(200)
  })

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrongPassword = await browser().post('/api/auth/login', { email: sunny.email, password: 'wrong password' })
    const unknownEmail = await browser().post('/api/auth/login', { email: 'nobody@example.com', password: 'whatever' })

    expect(wrongPassword.status).toBe(401)
    expect(unknownEmail.status).toBe(401)
    expect(wrongPassword.body).toEqual(unknownEmail.body)
    expect(wrongPassword.headers['set-cookie']).toBeUndefined()
  })

  it('gives a new token on every login', async () => {
    const first = sessionCookie(await browser().post('/api/auth/login', sunny))
    const second = sessionCookie(await browser().post('/api/auth/login', sunny))

    expect(first).not.toBe(second)
  })
})

describe('log out', () => {
  it('ends the session, and the old token stops working everywhere', async () => {
    const me = browser()
    const signup = await me.post('/api/auth/signup', sunny)
    const stolenCopy = sessionCookie(signup).split(';')[0]

    const logout = await me.post('/api/auth/logout')
    expect(logout.status).toBe(204)
    expect((await me.get('/api/auth/me')).status).toBe(401)

    // Someone who copied the cookie before logout cannot use it either.
    const replay = await request(app).get('/api/auth/me').set('Cookie', stolenCopy)
    expect(replay.status).toBe(401)
  })
})

describe('GET /api/auth/me', () => {
  it('answers 401 without a session', async () => {
    const response = await request(app).get('/api/auth/me')

    expect(response.status).toBe(401)
    expect(response.body.error.code).toBe('NOT_LOGGED_IN')
  })

  it('answers 401 for a made-up token', async () => {
    const response = await request(app).get('/api/auth/me').set('Cookie', 'session=made-up')

    expect(response.status).toBe(401)
  })
})

describe('rate limits', () => {
  it('stops an 11th login attempt for one email within 15 minutes, even with the right password', async () => {
    await browser().post('/api/auth/signup', sunny)
    for (let i = 0; i < 10; i++) {
      const attempt = await browser().post('/api/auth/login', { email: sunny.email, password: 'wrong guess' })
      expect(attempt.status).toBe(401)
    }

    const response = await browser().post('/api/auth/login', { email: sunny.email, password: sunny.password })

    expect(response.status).toBe(429)
    expect(response.body.error.code).toBe('TOO_MANY_REQUESTS')
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0)
    expect(response.headers['set-cookie']).toBeUndefined()
  })

  it('counts an email the same whatever its case or spaces', async () => {
    for (let i = 0; i < 10; i++) {
      await browser().post('/api/auth/login', { email: ' SUNNY@example.com ', password: 'wrong guess' })
    }

    const response = await browser().post('/api/auth/login', { email: sunny.email, password: 'wrong guess' })

    expect(response.status).toBe(429)
  })

  it('does not stop logins to other accounts', async () => {
    for (let i = 0; i < 11; i++) {
      await browser().post('/api/auth/login', { email: 'someone@example.com', password: 'wrong guess' })
    }
    await browser().post('/api/auth/signup', sunny)

    const response = await browser().post('/api/auth/login', { email: sunny.email, password: sunny.password })

    expect(response.status).toBe(200)
  })

  it('stops a 6th sign-up from one IP address within an hour', async () => {
    for (let i = 0; i < 5; i++) {
      const signup = await browser().post('/api/auth/signup', { ...sunny, email: `person${i}@example.com` })
      expect(signup.status).toBe(201)
    }

    const response = await browser().post('/api/auth/signup', { ...sunny, email: 'person5@example.com' })

    expect(response.status).toBe(429)
    const [stored] = await db.select().from(users).where(eq(users.email, 'person5@example.com'))
    expect(stored).toBeUndefined()
  })
})
