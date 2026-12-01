import type { FocusSession } from '@pomodoro/shared'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/client'
import { createFocusSessionsApi } from './focusSessionsApi'

const saved: FocusSession = {
  id: '0b6f1c3e-6d2a-4f57-9a43-2f1d8c9e7b10',
  taskName: 'Write README',
  startedAt: 1_764_579_600_000,
  plannedSeconds: 1500,
  actualSeconds: 1500,
  completed: true,
}

/** A fake API client that gives one answer and remembers what it was asked. */
function fakeRequest(answer: () => unknown) {
  const calls: { path: string; method?: string; body?: unknown }[] = []
  const request = async <T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> => {
    calls.push({ path, ...options })
    return answer() as T
  }
  return { calls, api: createFocusSessionsApi(request) }
}

describe('createFocusSessionsApi', () => {
  it('posts a session and returns the saved copy', async () => {
    const { api, calls } = fakeRequest(() => ({ session: saved }))
    const { id, taskName, startedAt, plannedSeconds, actualSeconds, completed } = saved
    const input = { id, taskName, startedAt, plannedSeconds, actualSeconds, completed }

    expect(await api.save(input)).toEqual(saved)
    expect(calls).toEqual([{ path: '/api/sessions', method: 'POST', body: input }])
  })

  it('asks for a time range and returns the list', async () => {
    const { api, calls } = fakeRequest(() => ({ sessions: [saved] }))

    expect(await api.list(1000, 2000)).toEqual([saved])
    expect(calls).toEqual([{ path: '/api/sessions?from=1000&to=2000' }])
  })

  it('passes failures on, so the caller can keep the session to send later', async () => {
    const { api } = fakeRequest(() => {
      throw new ApiError(0, 'NETWORK_ERROR', 'offline')
    })

    await expect(api.list(1000, 2000)).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
  })
})
