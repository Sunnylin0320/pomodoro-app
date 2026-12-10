// Pure Pomodoro timer logic.
//
// Every function takes the current state (and the current time, `now`, in ms)
// and returns a new state. Nothing here reads the clock or touches the DOM,
// which keeps the logic easy to test.
//
// Instead of counting down one second at a time, a running timer stores the
// moment it will end (`endsAt`). The remaining time is always `endsAt - now`,
// so it stays accurate even when the browser throttles background tabs.

export type Mode = 'focus' | 'break'
export type Status = 'idle' | 'running' | 'paused'

export type TimerState = {
  readonly mode: Mode
  readonly status: Status
  /** Time left while idle or paused. Ignored while running. */
  readonly remainingMs: number
  /** Timestamp (ms) when a running timer reaches zero. Null otherwise. */
  readonly endsAt: number | null
}

const MINUTE_MS = 60_000

export const DURATIONS_MS: Readonly<Record<Mode, number>> = {
  focus: 25 * MINUTE_MS,
  break: 5 * MINUTE_MS,
}

export function createTimer(mode: Mode = 'focus'): TimerState {
  return {
    mode,
    status: 'idle',
    remainingMs: DURATIONS_MS[mode],
    endsAt: null,
  }
}

export function start(state: TimerState, now: number): TimerState {
  if (state.status === 'running') return state
  return {
    ...state,
    status: 'running',
    endsAt: now + state.remainingMs,
  }
}

export function pause(state: TimerState, now: number): TimerState {
  if (state.status !== 'running') return state
  return {
    ...state,
    status: 'paused',
    remainingMs: getRemainingMs(state, now),
    endsAt: null,
  }
}

export function reset(state: TimerState): TimerState {
  return createTimer(state.mode)
}

export function getRemainingMs(state: TimerState, now: number): number {
  if (state.status === 'running' && state.endsAt !== null) {
    return Math.max(0, state.endsAt - now)
  }
  return state.remainingMs
}

export function isFinished(state: TimerState, now: number): boolean {
  return getRemainingMs(state, now) === 0
}

/** How far through the current mode we are: 0 at the start, 1 when time is up. */
export function getProgress(state: TimerState, now: number): number {
  const total = DURATIONS_MS[state.mode]
  const elapsed = total - getRemainingMs(state, now)
  return Math.min(1, Math.max(0, elapsed / total))
}

export function nextMode(mode: Mode): Mode {
  return mode === 'focus' ? 'break' : 'focus'
}

/**
 * A running timer whose time is up becomes the next mode, idle, waiting for
 * someone to start it. Otherwise the state is returned unchanged.
 *
 * Duo mode calls this whenever it reads or changes a room. Nothing on the
 * server runs while a room waits (Lambda stops between messages), so the
 * switch happens lazily, the next time anyone looks: since `endsAt` is
 * stored, the answer is the same however late that is.
 */
export function advanceIfFinished(state: TimerState, now: number): TimerState {
  if (state.status === 'running' && isFinished(state, now)) return createTimer(nextMode(state.mode))
  return state
}
