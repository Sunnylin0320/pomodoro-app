import request from 'supertest'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { createTestApp, TEST_ORIGIN } from './test/testApp.ts'

let app: Awaited<ReturnType<typeof createTestApp>>['app']

beforeAll(async () => {
  ;({ app } = await createTestApp())
})

describe('GET /api/health', () => {
  it('says the API is up', async () => {
    const response = await request(app).get('/api/health')

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ status: 'ok', database: 'ok' })
  })

  it('answers 503 when the database does not', async () => {
    const { app: brokenApp } = await createTestApp({
      checkDatabase: async () => {
        throw new Error('connection refused')
      },
    })
    // The handler logs the failure; keep the test output clean.
    const silence = vi.spyOn(console, 'error').mockImplementation(() => {})
    const response = await request(brokenApp).get('/api/health')
    silence.mockRestore()

    expect(response.status).toBe(503)
    expect(response.body).toEqual({ status: 'error', database: 'unreachable' })
  })

  it('sends secure headers and does not say which framework runs the API', async () => {
    const response = await request(app).get('/api/health')

    expect(response.headers['x-powered-by']).toBeUndefined()
    expect(response.headers['x-content-type-options']).toBe('nosniff')
  })
})

describe('errors', () => {
  it('answers an unknown path with 404 in the standard error shape', async () => {
    const response = await request(app).get('/api/nothing-here')

    expect(response.status).toBe(404)
    expect(response.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Not found.' } })
  })

  it('answers a broken JSON body with 400', async () => {
    const response = await request(app)
      .post('/api/health')
      .set('Origin', TEST_ORIGIN)
      .set('Content-Type', 'application/json')
      .send('{ not json')

    expect(response.status).toBe(400)
    expect(response.body.error.code).toBe('INVALID_JSON')
  })

  it('refuses a body over 10 KB with 413', async () => {
    const response = await request(app)
      .post('/api/health')
      .set('Origin', TEST_ORIGIN)
      .send({ text: 'x'.repeat(11 * 1024) })

    expect(response.status).toBe(413)
    expect(response.body.error.code).toBe('BODY_TOO_LARGE')
  })
})

describe('CSRF protection', () => {
  it('refuses a request that changes data without our Origin', async () => {
    const noOrigin = await request(app).post('/api/auth/logout')
    const otherSite = await request(app).post('/api/auth/logout').set('Origin', 'https://evil.example')

    expect(noOrigin.status).toBe(403)
    expect(otherSite.status).toBe(403)
    expect(otherSite.body.error.code).toBe('FORBIDDEN_ORIGIN')
  })

  it('lets reads through from anywhere', async () => {
    const response = await request(app).get('/api/health').set('Origin', 'https://evil.example')

    expect(response.status).toBe(200)
  })
})
