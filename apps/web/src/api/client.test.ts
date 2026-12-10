import { describe, expect, it } from 'vitest'
import { ApiError, createApiClient, isApiAvailable } from './client'

/** A fake fetch that answers every call with one response, and remembers the calls. */
function fakeFetch(respond: () => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit | undefined }[] = []
  const fetchFn = async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init })
    return respond()
  }
  return { calls, request: createApiClient(fetchFn as typeof fetch) }
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('apiRequest', () => {
  it('returns the JSON body of a successful answer', async () => {
    const { request } = fakeFetch(() => json(200, { user: { displayName: 'Sunny' } }))

    expect(await request('/api/auth/me')).toEqual({ user: { displayName: 'Sunny' } })
  })

  it('sends a body as JSON, and keeps the cookie on our own origin only', async () => {
    const { calls, request } = fakeFetch(() => json(201, {}))
    await request('/api/sessions', { method: 'POST', body: { taskName: 'Read' } })

    const [{ url, init }] = calls
    expect(url).toBe('/api/sessions')
    expect(init?.method).toBe('POST')
    expect(init?.credentials).toBe('same-origin')
    expect(init?.headers).toEqual({ 'Content-Type': 'application/json' })
    expect(init?.body).toBe('{"taskName":"Read"}')
  })

  it('sends extra headers alongside the JSON one', async () => {
    const { calls, request } = fakeFetch(() => json(200, {}))
    await request('/api/rooms/123456', { headers: { Authorization: 'Bearer abc' } })
    await request('/api/rooms', { method: 'POST', body: {}, headers: { Authorization: 'Bearer abc' } })

    expect(calls[0].init?.headers).toEqual({ Authorization: 'Bearer abc' })
    expect(calls[1].init?.headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer abc' })
  })

  it("turns the API's error shape into an ApiError with its code", async () => {
    const { request } = fakeFetch(() => json(401, { error: { code: 'NOT_LOGGED_IN', message: 'Log in first.' } }))

    const error = await request('/api/auth/me').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 401, code: 'NOT_LOGGED_IN', message: 'Log in first.' })
  })

  it('still gives an ApiError when the answer is not our JSON, like an HTML 404 page', async () => {
    const { request } = fakeFetch(() => new Response('<html>Not found</html>', { status: 404 }))

    await expect(request('/api/auth/me')).rejects.toMatchObject({ status: 404, code: 'HTTP_404' })
  })

  it('reports a dropped connection as NETWORK_ERROR with status 0', async () => {
    const { request } = fakeFetch(() => Promise.reject(new TypeError('Failed to fetch')))

    await expect(request('/api/auth/me')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' })
  })

  it('returns nothing for 204 No Content', async () => {
    const { request } = fakeFetch(() => new Response(null, { status: 204 }))

    expect(await request('/api/auth/logout', { method: 'POST' })).toBeUndefined()
  })
})

describe('isApiAvailable', () => {
  it('is true when the health check answers', async () => {
    expect(await isApiAvailable(fakeFetch(() => json(200, { status: 'ok' })).request)).toBe(true)
  })

  it('is still true when the API is up but its database is not', async () => {
    expect(await isApiAvailable(fakeFetch(() => json(503, { status: 'error' })).request)).toBe(true)
  })

  it('is false on a site with no API behind it, or with no connection', async () => {
    const noApi = fakeFetch(() => new Response('<html>Not found</html>', { status: 404 }))
    const offline = fakeFetch(() => Promise.reject(new TypeError('Failed to fetch')))

    expect(await isApiAvailable(noApi.request)).toBe(false)
    expect(await isApiAvailable(offline.request)).toBe(false)
  })
})
