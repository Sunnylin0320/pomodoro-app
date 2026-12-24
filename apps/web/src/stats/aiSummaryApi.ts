// The call the web app makes to /api/ai/weekly-summary. Needs a logged-in user.

import type { WeeklySummaryResponse } from '@pomodoro/shared'
import { ApiError, apiRequest } from '../api/client'
import { browserTimeZone } from './statsApi'

export type AiSummaryApi = {
  /** The AI review of the last 7 days, counted in the user's own time zone. */
  getWeekly: () => Promise<WeeklySummaryResponse>
}

/** `request` and `timeZone` are the real ones by default; tests pass fakes. */
export function createAiSummaryApi(request: typeof apiRequest = apiRequest, timeZone = browserTimeZone): AiSummaryApi {
  return {
    getWeekly() {
      const query = new URLSearchParams({ tz: timeZone() })
      return request<WeeklySummaryResponse>(`/api/ai/weekly-summary?${query}`)
    },
  }
}

export const aiSummaryApi = createAiSummaryApi()

/** What to tell the user when the review could not be loaded. */
export function reviewErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'NETWORK_ERROR') return "You're offline. Try again when you're back online."
    // 503: Claude is unavailable for now. 429: asked too often, or the daily limit is used up.
    if (error.status === 503 || error.status === 429) return "The review isn't available right now. Try again later."
    if (error.status === 401) return 'Log in again to see your review.'
  }
  return 'Something went wrong. Try again later.'
}

const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** The 7 days a review covers, such as "18 Dec – 24 Dec". A calendar date needs no time zone. */
export function reviewPeriodLabel(weekStart: string): string {
  const [year, month, day] = weekStart.split('-').map(Number)
  const first = new Date(Date.UTC(year, month - 1, day))
  const last = new Date(Date.UTC(year, month - 1, day + 6))
  return `${dayMonth.format(first)} – ${dayMonth.format(last)}`
}
