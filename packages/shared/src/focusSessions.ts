// Request and response shapes for focus sessions (finished Pomodoros), shared
// by the web app and the API. "Focus session" is never shortened to "session"
// in code, because a login session is something else.

import { z } from 'zod'

/** Same limit as the database constraint on focus_sessions.task_name. */
export const TASK_NAME_MAX_LENGTH = 80
/** Longer than any sensible Pomodoro, short enough to catch a broken clock. */
export const FOCUS_SESSION_MAX_SECONDS = 4 * 60 * 60
/** The longest range one list request may ask for. */
export const FOCUS_SESSION_MAX_RANGE_MS = 366 * 24 * 60 * 60 * 1000

/**
 * Saving a finished focus session.
 *
 * The client makes the id (crypto.randomUUID()). If a save is sent twice, for
 * example after a dropped connection, the server sees the same id and keeps
 * one copy, so retrying is always safe (the request is idempotent).
 */
export const CreateFocusSessionRequest = z
  .object({
    id: z.uuid({ error: 'Must be a UUID.' }),
    taskName: z
      .string()
      .trim()
      .max(TASK_NAME_MAX_LENGTH, { error: `Use at most ${TASK_NAME_MAX_LENGTH} characters.` })
      .default(''),
    /** When the session started, in milliseconds since 1970 (Date.now()). */
    startedAt: z.number().int().positive(),
    plannedSeconds: z.number().int().min(1).max(FOCUS_SESSION_MAX_SECONDS),
    actualSeconds: z.number().int().min(0).max(FOCUS_SESSION_MAX_SECONDS),
    completed: z.boolean(),
  })
  .refine((session) => session.actualSeconds <= session.plannedSeconds, {
    path: ['actualSeconds'],
    error: 'Cannot be longer than plannedSeconds.',
  })
export type CreateFocusSessionRequest = z.infer<typeof CreateFocusSessionRequest>

/**
 * Listing focus sessions between two moments, both in milliseconds. Query
 * strings are text, so the numbers are coerced. Both are optional: the API
 * fills in the last 7 days.
 */
export const ListFocusSessionsQuery = z
  .object({
    from: z.coerce.number().int().nonnegative().optional(),
    to: z.coerce.number().int().positive().optional(),
  })
  .refine(({ from, to }) => from === undefined || to === undefined || from < to, {
    path: ['to'],
    error: 'Must be after from.',
  })
  .refine(({ from, to }) => from === undefined || to === undefined || to - from <= FOCUS_SESSION_MAX_RANGE_MS, {
    path: ['to'],
    error: 'Ask for at most one year at a time.',
  })
export type ListFocusSessionsQuery = z.infer<typeof ListFocusSessionsQuery>

/** A saved focus session, as the API returns it. Times are in milliseconds. */
export type FocusSession = {
  id: string
  taskName: string
  startedAt: number
  plannedSeconds: number
  actualSeconds: number
  completed: boolean
}
