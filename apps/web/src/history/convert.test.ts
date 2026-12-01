import { CreateFocusSessionRequest, type FocusSession } from '@pomodoro/shared'
import { describe, expect, it } from 'vitest'
import { fromFocusSession, toCreateRequest } from './convert'
import type { Session } from './history'

const MINUTE_MS = 60_000
const ID = '0b6f1c3e-6d2a-4f57-9a43-2f1d8c9e7b10'
const endedAt = Date.UTC(2026, 11, 1, 9, 25)

const session: Session = { id: ID, task: 'Write README', endedAt, durationMs: 25 * MINUTE_MS }

describe('toCreateRequest', () => {
  it('turns a finished session into the body the API expects', () => {
    expect(toCreateRequest(session)).toEqual({
      id: ID,
      taskName: 'Write README',
      startedAt: Date.UTC(2026, 11, 1, 9, 0),
      plannedSeconds: 1500,
      actualSeconds: 1500,
      completed: true,
    })
  })

  it('passes the same check the API runs', () => {
    expect(CreateFocusSessionRequest.safeParse(toCreateRequest(session)).success).toBe(true)
  })

  it('sends at least one second, which the API requires', () => {
    expect(toCreateRequest({ ...session, durationMs: 0 }).plannedSeconds).toBe(1)
  })
})

describe('fromFocusSession', () => {
  it('turns a saved session into what the "Today" list shows', () => {
    const saved: FocusSession = {
      id: ID,
      taskName: 'Write README',
      startedAt: Date.UTC(2026, 11, 1, 9, 0),
      plannedSeconds: 1500,
      actualSeconds: 1500,
      completed: true,
    }

    expect(fromFocusSession(saved)).toEqual(session)
  })

  it('gets back the same session after a round trip', () => {
    const { id, taskName, startedAt, plannedSeconds, actualSeconds, completed } = toCreateRequest(session)

    expect(fromFocusSession({ id, taskName, startedAt, plannedSeconds, actualSeconds, completed })).toEqual(session)
  })
})
