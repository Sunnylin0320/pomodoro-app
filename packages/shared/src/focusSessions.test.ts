import { describe, expect, it } from 'vitest'
import { CreateFocusSessionRequest, ListFocusSessionsQuery } from './focusSessions.ts'

const valid = {
  id: '3b241101-e2bb-4255-8caf-4136c566a962',
  taskName: 'Write the README',
  startedAt: 1_795_000_000_000,
  plannedSeconds: 1500,
  actualSeconds: 1500,
  completed: true,
}

/** The field the first problem is about, or undefined if there is none. */
function problemField(result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) {
  return result.success ? undefined : result.error?.issues[0].path.join('.')
}

describe('CreateFocusSessionRequest', () => {
  it('accepts a finished session', () => {
    expect(CreateFocusSessionRequest.parse(valid)).toEqual(valid)
  })

  it('makes the task name optional and trims it', () => {
    const { taskName: _left, ...noName } = valid
    expect(CreateFocusSessionRequest.parse(noName).taskName).toBe('')
    expect(CreateFocusSessionRequest.parse({ ...valid, taskName: '  Read  ' }).taskName).toBe('Read')
  })

  it('needs an id made by the client', () => {
    const { id: _left, ...noId } = valid
    expect(problemField(CreateFocusSessionRequest.safeParse(noId))).toBe('id')
    expect(problemField(CreateFocusSessionRequest.safeParse({ ...valid, id: 'not-a-uuid' }))).toBe('id')
  })

  it('keeps the task name within 80 characters', () => {
    expect(CreateFocusSessionRequest.safeParse({ ...valid, taskName: 'x'.repeat(80) }).success).toBe(true)
    expect(problemField(CreateFocusSessionRequest.safeParse({ ...valid, taskName: 'x'.repeat(81) }))).toBe('taskName')
  })

  it('refuses impossible lengths', () => {
    expect(problemField(CreateFocusSessionRequest.safeParse({ ...valid, plannedSeconds: 0 }))).toBe('plannedSeconds')
    expect(problemField(CreateFocusSessionRequest.safeParse({ ...valid, plannedSeconds: 5 * 60 * 60 }))).toBe(
      'plannedSeconds',
    )
    expect(problemField(CreateFocusSessionRequest.safeParse({ ...valid, actualSeconds: -1 }))).toBe('actualSeconds')
    expect(problemField(CreateFocusSessionRequest.safeParse({ ...valid, actualSeconds: 1501 }))).toBe('actualSeconds')
  })

  it('wants whole numbers, not text, for times', () => {
    expect(CreateFocusSessionRequest.safeParse({ ...valid, startedAt: '1795000000000' }).success).toBe(false)
    expect(CreateFocusSessionRequest.safeParse({ ...valid, plannedSeconds: 1500.5 }).success).toBe(false)
  })
})

describe('ListFocusSessionsQuery', () => {
  it('turns query string text into numbers', () => {
    expect(ListFocusSessionsQuery.parse({ from: '1000', to: '2000' })).toEqual({ from: 1000, to: 2000 })
  })

  it('lets both ends be left out', () => {
    expect(ListFocusSessionsQuery.parse({})).toEqual({})
  })

  it('needs from before to, and at most a year between them', () => {
    expect(problemField(ListFocusSessionsQuery.safeParse({ from: '2000', to: '1000' }))).toBe('to')
    const twoYears = 2 * 366 * 24 * 60 * 60 * 1000
    expect(problemField(ListFocusSessionsQuery.safeParse({ from: '0', to: String(twoYears) }))).toBe('to')
  })
})
