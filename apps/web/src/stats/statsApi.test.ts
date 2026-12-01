import type { StatsResponse } from '@pomodoro/shared'
import { describe, expect, it } from 'vitest'
import { browserTimeZone, createStatsApi } from './statsApi'

const answer: StatsResponse = {
  range: 'week',
  timeZone: 'Asia/Taipei',
  days: [],
  totals: { focusSeconds: 0, completedSessions: 0 },
}

describe('createStatsApi', () => {
  it('asks for the range in the given time zone', async () => {
    const paths: string[] = []
    const request = async <T>(path: string): Promise<T> => {
      paths.push(path)
      return answer as T
    }
    const api = createStatsApi(request, () => 'Asia/Taipei')

    expect(await api.get('month')).toEqual(answer)
    // The "/" in the zone name is encoded, so it stays one query value.
    expect(paths).toEqual(['/api/stats?range=month&tz=Asia%2FTaipei'])
  })
})

describe('browserTimeZone', () => {
  it('gives a zone name the API accepts', () => {
    expect(browserTimeZone()).toMatch(/^(UTC|[A-Za-z]+\/.+)$/)
  })
})
