// The call the web app makes to /api/stats. Needs a logged-in user.

import type { StatsRange, StatsResponse } from '@pomodoro/shared'
import { apiRequest } from '../api/client'

/** The browser's time zone, such as "Asia/Taipei" or "Europe/London". */
export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

export type StatsApi = {
  /** Focus time per day for the range, counted in the user's own time zone. */
  get: (range: StatsRange) => Promise<StatsResponse>
}

/**
 * `request` is the API client and `timeZone` reads the time zone; tests pass
 * fakes. The time zone is read on every call, so a laptop that travelled from
 * Taipei to London counts days in London time.
 */
export function createStatsApi(request: typeof apiRequest = apiRequest, timeZone = browserTimeZone): StatsApi {
  return {
    get(range) {
      const query = new URLSearchParams({ range, tz: timeZone() })
      return request<StatsResponse>(`/api/stats?${query}`)
    },
  }
}

export const statsApi = createStatsApi()
