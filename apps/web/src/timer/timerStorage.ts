// Keeps the timer (and the task name) in localStorage, so closing the tab,
// reloading, or the phone shutting the app down does not lose a session.
//
// A running timer is saved as the moment it ends (`endsAt`), not as the time
// left, so when the app opens again the time it was closed is already counted.
// As with the history, anything read back is untrusted and checked first.

import { createTimer, DURATIONS_MS, type Mode, nextMode, type TimerState } from '@pomodoro/shared'
import type { KeyValueStore } from '../history/storage'

export const TIMER_KEY = 'panda-pomodoro:timer:v1'
export const TASK_KEY = 'panda-pomodoro:task:v1'

export function saveTimer(timer: TimerState, store: KeyValueStore = localStorage): void {
  try {
    store.setItem(TIMER_KEY, JSON.stringify(timer))
  } catch {
    // Storage full or blocked: the timer still works, it just will not survive a reload.
  }
}

export function loadTimer(store: KeyValueStore = localStorage): TimerState | null {
  try {
    const raw = store.getItem(TIMER_KEY)
    if (raw === null) return null
    const data: unknown = JSON.parse(raw)
    return isTimerState(data) ? data : null
  } catch {
    return null
  }
}

export function saveTask(task: string, store: KeyValueStore = localStorage): void {
  try {
    store.setItem(TASK_KEY, task)
  } catch {
    // Same as above: not worth bothering the user about.
  }
}

export function loadTask(store: KeyValueStore = localStorage): string {
  try {
    return store.getItem(TASK_KEY) ?? ''
  } catch {
    return ''
  }
}

/** A session that reached zero while the app was closed. */
export type FinishedWhileAway = {
  mode: Mode
  /** When it reached zero: the session's real end, not the moment the app opened. */
  endedAt: number
}

export type RestoredTimer = {
  timer: TimerState
  finished: FinishedWhileAway | null
}

/**
 * The timer to start with when the app opens. A timer that ran out while the
 * app was closed ends the way it would have with the tab open: the next mode
 * is ready, and the finished session is reported so it can be recorded.
 */
export function restoreTimer(saved: TimerState | null, now: number): RestoredTimer {
  const fresh = { timer: createTimer('focus'), finished: null }
  if (saved === null) return fresh
  // Idle or paused: time does not pass, so it is exactly as it was.
  if (saved.status !== 'running' || saved.endsAt === null) return { timer: saved, finished: null }

  // Ends further away than a whole session: the device clock was changed. Start over.
  if (saved.endsAt - now > DURATIONS_MS[saved.mode]) return fresh

  if (saved.endsAt <= now) {
    return {
      timer: createTimer(nextMode(saved.mode)),
      finished: { mode: saved.mode, endedAt: saved.endsAt },
    }
  }

  // Still running: endsAt is unchanged, so the countdown carries on from now.
  return { timer: saved, finished: null }
}

function isTimerState(value: unknown): value is TimerState {
  if (typeof value !== 'object' || value === null) return false
  const { mode, status, remainingMs, endsAt } = value as Record<string, unknown>

  if (mode !== 'focus' && mode !== 'break') return false
  if (status !== 'idle' && status !== 'running' && status !== 'paused') return false
  // Longer than the mode allows: saved by a version with other durations.
  if (typeof remainingMs !== 'number' || !(remainingMs >= 0 && remainingMs <= DURATIONS_MS[mode])) return false
  // Only a running timer has an end time.
  return status === 'running' ? typeof endsAt === 'number' && Number.isFinite(endsAt) : endsAt === null
}
