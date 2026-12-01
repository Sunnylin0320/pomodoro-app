// The calls the web app makes to /api/sessions. Both need a logged-in user.

import type { CreateFocusSessionRequest, FocusSession } from '@pomodoro/shared'
import { apiRequest } from '../api/client'

export type FocusSessionsApi = {
  /**
   * Save a finished focus session. Safe to send again with the same id: the
   * server keeps one copy, so a retry after a dropped connection is harmless.
   */
  save: (input: CreateFocusSessionRequest) => Promise<FocusSession>
  /** Sessions that started from `from` up to (not including) `to`, in milliseconds, oldest first. */
  list: (from: number, to: number) => Promise<FocusSession[]>
}

/** `request` is the API client; tests pass a fake one. */
export function createFocusSessionsApi(request: typeof apiRequest = apiRequest): FocusSessionsApi {
  return {
    async save(input) {
      const { session } = await request<{ session: FocusSession }>('/api/sessions', { method: 'POST', body: input })
      return session
    },

    async list(from, to) {
      // URLSearchParams writes the query string safely, like Django's urlencode.
      const query = new URLSearchParams({ from: String(from), to: String(to) })
      const { sessions } = await request<{ sessions: FocusSession[] }>(`/api/sessions?${query}`)
      return sessions
    },
  }
}

export const focusSessionsApi = createFocusSessionsApi()
