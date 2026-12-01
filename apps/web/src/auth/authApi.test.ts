import type { PublicUser } from '@pomodoro/shared'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/client'
import { type AuthApi, createAuthApi, loadAuthState } from './authApi'

const sunny: PublicUser = { id: 'u1', email: 'sunny@example.com', displayName: 'Sunny', isGuest: false }

/** A fake API client: answers each path from a table, and remembers the calls. */
function fakeRequest(answers: Record<string, () => unknown>) {
  const calls: { path: string; method?: string; body?: unknown }[] = []
  const request = async <T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> => {
    calls.push({ path, ...options })
    const answer = answers[path]
    if (!answer) throw new Error(`No fake answer for ${path}`)
    return answer() as T
  }
  return { calls, api: createAuthApi(request) }
}

const fail = (status: number, code: string) => () => {
  throw new ApiError(status, code, 'failed')
}

describe('createAuthApi', () => {
  it('returns the logged-in user', async () => {
    const { api } = fakeRequest({ '/api/auth/me': () => ({ user: sunny }) })

    expect(await api.currentUser()).toEqual(sunny)
  })

  it('treats 401 as "nobody is logged in", not as a failure', async () => {
    const { api } = fakeRequest({ '/api/auth/me': fail(401, 'NOT_LOGGED_IN') })

    expect(await api.currentUser()).toBeNull()
  })

  it('passes other failures on', async () => {
    const { api } = fakeRequest({ '/api/auth/me': fail(0, 'NETWORK_ERROR') })

    await expect(api.currentUser()).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
  })

  it('posts sign-up and login details, and returns the user', async () => {
    const { api, calls } = fakeRequest({
      '/api/auth/signup': () => ({ user: sunny }),
      '/api/auth/login': () => ({ user: sunny }),
    })
    const details = { email: 'sunny@example.com', password: 'correct horse' }

    expect(await api.signUp({ ...details, displayName: 'Sunny' })).toEqual(sunny)
    expect(await api.logIn(details)).toEqual(sunny)
    expect(calls.map((call) => [call.method, call.path])).toEqual([
      ['POST', '/api/auth/signup'],
      ['POST', '/api/auth/login'],
    ])
  })

  it('lets a wrong password reach the form as an ApiError with its code', async () => {
    const { api } = fakeRequest({ '/api/auth/login': fail(401, 'INVALID_CREDENTIALS') })

    await expect(api.logIn({ email: 'sunny@example.com', password: 'nope' })).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
    })
  })
})

describe('loadAuthState', () => {
  /** A fake AuthApi with only the two calls loadAuthState makes. */
  const fakeApi = (available: boolean, currentUser: () => Promise<PublicUser | null>) =>
    ({ isAvailable: async () => available, currentUser }) as AuthApi

  it('is "unavailable" on a site without an API, and asks nothing else', async () => {
    let asked = false
    const api = fakeApi(false, async () => {
      asked = true
      return null
    })

    expect(await loadAuthState(api)).toEqual({ status: 'unavailable' })
    expect(asked).toBe(false)
  })

  it('is "ready" with the user when someone is logged in', async () => {
    expect(await loadAuthState(fakeApi(true, async () => sunny))).toEqual({ status: 'ready', user: sunny })
  })

  it('is "ready" with no user when nobody is', async () => {
    expect(await loadAuthState(fakeApi(true, async () => null))).toEqual({ status: 'ready', user: null })
  })

  it('does not block the app if asking about the user fails', async () => {
    const api = fakeApi(true, async () => {
      throw new ApiError(0, 'NETWORK_ERROR', 'offline')
    })

    expect(await loadAuthState(api)).toEqual({ status: 'ready', user: null })
  })
})
