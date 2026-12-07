import { createTimer, DURATIONS_MS, pause, start } from '@pomodoro/shared'
import { describe, expect, it } from 'vitest'
import type { KeyValueStore } from '../history/storage'
import { loadTask, loadTimer, restoreTimer, saveTask, saveTimer, TIMER_KEY } from './timerStorage'

/** An in-memory stand-in for localStorage. */
function fakeStore(initial: Record<string, string> = {}): KeyValueStore {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
  }
}

const MINUTE_MS = 60_000
const T0 = Date.UTC(2026, 11, 7, 10, 0)
/** A focus session started at 10:00, ending at 10:25. */
const running = start(createTimer('focus'), T0)

describe('saveTimer and loadTimer', () => {
  it('reads back what was saved', () => {
    const store = fakeStore()
    saveTimer(running, store)

    expect(loadTimer(store)).toEqual(running)
  })

  it('returns null when nothing is saved', () => {
    expect(loadTimer(fakeStore())).toBeNull()
  })

  it.each<[string, string]>([
    ['invalid JSON', '{not json'],
    ['an unknown mode', JSON.stringify({ ...running, mode: 'nap' })],
    ['a running timer with no end', JSON.stringify({ ...running, endsAt: null })],
    ['a paused timer with an end', JSON.stringify({ ...pause(running, T0 + MINUTE_MS), endsAt: T0 })],
    ['more time left than the mode has', JSON.stringify({ ...createTimer('break'), remainingMs: DURATIONS_MS.focus })],
  ])('ignores %s', (_, raw) => {
    expect(loadTimer(fakeStore({ [TIMER_KEY]: raw }))).toBeNull()
  })
})

describe('saveTask and loadTask', () => {
  it('reads back the task name, or an empty one', () => {
    const store = fakeStore()
    expect(loadTask(store)).toBe('')

    saveTask('Write README', store)
    expect(loadTask(store)).toBe('Write README')
  })
})

describe('restoreTimer', () => {
  it('starts a fresh focus timer when nothing was saved', () => {
    expect(restoreTimer(null, T0)).toEqual({ timer: createTimer('focus'), finished: null })
  })

  it('keeps counting down a timer that is still running', () => {
    // Closed at 10:10, opened again at 10:18: 7 minutes left, the closed time counted.
    const { timer, finished } = restoreTimer(running, T0 + 18 * MINUTE_MS)

    expect(timer).toEqual(running)
    expect(finished).toBeNull()
  })

  it('keeps a paused or idle timer as it was', () => {
    const paused = pause(running, T0 + 13 * MINUTE_MS)
    const onBreak = createTimer('break')

    expect(restoreTimer(paused, T0 + 60 * MINUTE_MS).timer).toEqual(paused)
    expect(restoreTimer(onBreak, T0 + 60 * MINUTE_MS).timer).toEqual(onBreak)
  })

  it('finishes a session that ran out while the app was closed, at its real end', () => {
    // Opened again at 10:40; the session ended at 10:25.
    const { timer, finished } = restoreTimer(running, T0 + 40 * MINUTE_MS)

    expect(timer).toEqual(createTimer('break'))
    expect(finished).toEqual({ mode: 'focus', endedAt: T0 + 25 * MINUTE_MS })
  })

  it('starts over if the device clock went back, so the end is too far away', () => {
    expect(restoreTimer(running, T0 - 60 * MINUTE_MS)).toEqual({ timer: createTimer('focus'), finished: null })
  })
})
