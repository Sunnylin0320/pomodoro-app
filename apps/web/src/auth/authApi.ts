// The account calls the web app makes, and how it works out who is logged in
// when it starts.

import type { LoginRequest, PublicUser, SignupRequest } from '@pomodoro/shared'
import { ApiError, apiRequest, isApiAvailable } from '../api/client'

type UserBody = { user: PublicUser }

/** The account calls, around an API client (the real one, or a fake in tests). */
export function createAuthApi(request = apiRequest) {
  return {
    /** Who the session cookie belongs to, or null if nobody is logged in. */
    async currentUser(): Promise<PublicUser | null> {
      try {
        return (await request<UserBody>('/api/auth/me')).user
      } catch (error) {
        // 401 is an answer, not a failure: nobody is logged in.
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      }
    },

    async signUp(input: SignupRequest): Promise<PublicUser> {
      return (await request<UserBody>('/api/auth/signup', { method: 'POST', body: input })).user
    },

    async logIn(input: LoginRequest): Promise<PublicUser> {
      return (await request<UserBody>('/api/auth/login', { method: 'POST', body: input })).user
    },

    async logOut(): Promise<void> {
      await request('/api/auth/logout', { method: 'POST' })
    },

    isAvailable: () => isApiAvailable(request),
  }
}

export type AuthApi = ReturnType<typeof createAuthApi>

export const authApi = createAuthApi()

/**
 * What the app knows about accounts:
 * - loading: still asking the API
 * - unavailable: this site has no API (the live site until phase 4), so the
 *   app hides everything about accounts and works as before
 * - ready: the API answered; `user` is null when nobody is logged in
 */
export type AuthState =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'ready'; user: PublicUser | null }

/** Works out the starting state: is there an API, and is someone logged in? */
export async function loadAuthState(api: AuthApi): Promise<AuthState> {
  if (!(await api.isAvailable())) return { status: 'unavailable' }
  try {
    return { status: 'ready', user: await api.currentUser() }
  } catch {
    // The API was there a moment ago but did not answer this time. Treat it
    // as logged out rather than blocking the timer; the user can log in again.
    return { status: 'ready', user: null }
  }
}
