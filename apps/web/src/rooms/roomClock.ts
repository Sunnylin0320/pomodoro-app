// The room's timer as this device shows it. Pure functions, so the tests need no React.
//
// Two phones' clocks can be seconds apart. Every room state carries the
// server's clock (serverNow), so each device keeps the difference and counts
// down against the server's time. Both screens then show the same seconds,
// whatever their own clocks say.

import { advanceIfFinished, getProgress, getRemainingMs, type TimerState } from '@pomodoro/shared'

/** How far the server's clock is ahead of this device's (negative: behind). */
export function clockOffset(serverNow: number, receivedAt: number): number {
  return serverNow - receivedAt
}

/** What to show at a moment of server time: a finished session already shows the next mode. */
export function roomTimerView(timer: TimerState, serverTime: number) {
  const shown = advanceIfFinished(timer, serverTime)
  return {
    mode: shown.mode,
    status: shown.status,
    remainingMs: getRemainingMs(shown, serverTime),
    progress: getProgress(shown, serverTime),
  }
}

/** Milliseconds until a running timer ends, or null when it is not running. */
export function msUntilEnd(timer: TimerState, serverTime: number): number | null {
  if (timer.status !== 'running' || timer.endsAt === null) return null
  return Math.max(0, timer.endsAt - serverTime)
}
