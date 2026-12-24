import type { WeeklySummaryResponse } from '@pomodoro/shared'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/client'
import { createAiSummaryApi, reviewErrorMessage, reviewPeriodLabel } from './aiSummaryApi'

const answer: WeeklySummaryResponse = {
  weekStart: '2026-12-18',
  summary: { headline: 'A steady week.', highlights: ['Five days of focus.'], suggestion: 'Rest on Sunday.' },
  createdAt: '2026-12-24T12:00:00.000Z',
}

describe('createAiSummaryApi', () => {
  it('asks for the review in the given time zone', async () => {
    const paths: string[] = []
    const request = async <T>(path: string): Promise<T> => {
      paths.push(path)
      return answer as T
    }
    const api = createAiSummaryApi(request, () => 'Asia/Taipei')

    expect(await api.getWeekly()).toEqual(answer)
    expect(paths).toEqual(['/api/ai/weekly-summary?tz=Asia%2FTaipei'])
  })
})

describe('reviewErrorMessage', () => {
  it('says "try again later" when the review is unavailable or limited', () => {
    const unavailable = new ApiError(503, 'AI_UNAVAILABLE', 'The weekly review is not available right now.')
    const limited = new ApiError(429, 'TOO_MANY_REQUESTS', 'Too many attempts.')
    expect(reviewErrorMessage(unavailable)).toMatch(/Try again later/)
    expect(reviewErrorMessage(limited)).toMatch(/Try again later/)
  })

  it('says when the browser is offline', () => {
    expect(reviewErrorMessage(new ApiError(0, 'NETWORK_ERROR', 'Failed to fetch'))).toMatch(/offline/)
  })

  it('asks to log in again when the session ended', () => {
    expect(reviewErrorMessage(new ApiError(401, 'NOT_LOGGED_IN', 'Log in first.'))).toMatch(/Log in/)
  })

  it('gives a plain message for anything else, never the raw error', () => {
    const message = reviewErrorMessage(new Error('TypeError: x is undefined'))
    expect(message).toBe('Something went wrong. Try again later.')
  })
})

describe('reviewPeriodLabel', () => {
  it('names the first and last of the 7 days', () => {
    expect(reviewPeriodLabel('2026-12-18')).toBe('18 Dec – 24 Dec')
  })

  it('crosses a month and a year', () => {
    expect(reviewPeriodLabel('2026-12-29')).toBe('29 Dec – 4 Jan')
  })
})
