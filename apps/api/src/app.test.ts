import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from './app.ts'

const databaseUp = async () => {}
const databaseDown = async () => {
  throw new Error('connection refused')
}

const app = createApp({ checkDatabase: databaseUp })

describe('GET /api/health', () => {
  it('says the API is up', async () => {
    const response = await request(app).get('/api/health')

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ status: 'ok', database: 'ok' })
  })

  it('answers 503 when the database does not', async () => {
    // The handler logs the failure; keep the test output clean.
    const silence = vi.spyOn(console, 'error').mockImplementation(() => {})
    const response = await request(createApp({ checkDatabase: databaseDown })).get('/api/health')
    silence.mockRestore()

    expect(response.status).toBe(503)
    expect(response.body).toEqual({ status: 'error', database: 'unreachable' })
  })

  it('does not say which framework runs the API', async () => {
    const response = await request(app).get('/api/health')

    expect(response.headers['x-powered-by']).toBeUndefined()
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
      .set('Content-Type', 'application/json')
      .send('{ not json')

    expect(response.status).toBe(400)
    expect(response.body.error.code).toBe('INVALID_JSON')
  })

  it('refuses a body over 10 KB with 413', async () => {
    const response = await request(app)
      .post('/api/health')
      .send({ text: 'x'.repeat(11 * 1024) })

    expect(response.status).toBe(413)
    expect(response.body.error.code).toBe('BODY_TOO_LARGE')
  })
})
