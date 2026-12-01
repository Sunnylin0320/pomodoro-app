// Converts between the app's own history format and the API's.
//
// The app keeps what the "Today" list needs: when a session ended and how long
// it was, in milliseconds. The API keeps when it started, in seconds, the way
// the database stores it. Only finished focus sessions are recorded, so a
// session always ran for its whole planned length.

import type { CreateFocusSessionRequest, FocusSession } from '@pomodoro/shared'
import type { Session } from './history'

const SECOND_MS = 1000

/** The body for POST /api/sessions. */
export function toCreateRequest(session: Session): CreateFocusSessionRequest {
  // The API counts whole seconds, and a session is at least one.
  const seconds = Math.max(1, Math.round(session.durationMs / SECOND_MS))
  return {
    id: session.id,
    taskName: session.task,
    // Pauses are not counted, so after a pause this is a little later than
    // the moment Start was pressed. It is only used to pick the day.
    startedAt: session.endedAt - seconds * SECOND_MS,
    plannedSeconds: seconds,
    actualSeconds: seconds,
    completed: true,
  }
}

/** A session from the API, in the shape the "Today" list shows. */
export function fromFocusSession(focusSession: FocusSession): Session {
  const durationMs = focusSession.actualSeconds * SECOND_MS
  return {
    id: focusSession.id,
    task: focusSession.taskName,
    endedAt: focusSession.startedAt + durationMs,
    durationMs,
  }
}
