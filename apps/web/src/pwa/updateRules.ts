import type { Status } from '@pomodoro/shared'

/** How often an open app asks the server for a new version. */
export const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000

/**
 * Whether to offer the new version now.
 *
 * Reloading the page resets the timer, so the prompt waits while a session is
 * running or paused, and shows up once the timer is idle again.
 */
export function shouldShowUpdate(needRefresh: boolean, timerStatus: Status): boolean {
  return needRefresh && timerStatus === 'idle'
}
