// Saving and listing focus sessions, with no HTTP in sight. Every function
// takes the user's id from the caller (the logged-in session), never from the
// request body, so a user can only touch their own sessions.

import {
  type CreateFocusSessionRequest,
  FOCUS_SESSION_MAX_RANGE_MS,
  type FocusSession,
  type ListFocusSessionsQuery,
} from '@pomodoro/shared'
import { and, asc, eq, gte, lt } from 'drizzle-orm'
import type { Database } from '../../db/client.ts'
import { focusSessions } from '../../db/schema.ts'
import { HttpError } from '../../lib/httpError.ts'

/** Phone and server clocks disagree a little. More than this is a mistake. */
const ALLOWED_CLOCK_SKEW_MS = 5 * 60 * 1000
/** What a list returns when the client does not say. */
const DEFAULT_RANGE_MS = 7 * 24 * 60 * 60 * 1000

/** A database row as the API shows it: Date becomes milliseconds, and no user id. */
function toFocusSession(row: typeof focusSessions.$inferSelect): FocusSession {
  return {
    id: row.id,
    taskName: row.taskName,
    startedAt: row.startedAt.getTime(),
    plannedSeconds: row.plannedSeconds,
    actualSeconds: row.actualSeconds,
    completed: row.completed,
  }
}

/**
 * Saves a finished focus session. Saving the same id again changes nothing and
 * returns the session that is already there (`created: false`), so the web app
 * can safely retry a save that may or may not have arrived.
 */
export async function saveFocusSession(
  db: Database,
  userId: string,
  input: CreateFocusSessionRequest,
  now = new Date(),
): Promise<{ session: FocusSession; created: boolean }> {
  if (input.startedAt > now.getTime() + ALLOWED_CLOCK_SKEW_MS) {
    throw new HttpError(400, 'VALIDATION_FAILED', 'startedAt: Cannot be in the future.')
  }

  // ON CONFLICT DO NOTHING: if the id exists, insert nothing and return no row.
  // The database decides, so two copies arriving at the same moment still
  // give one row.
  const [inserted] = await db
    .insert(focusSessions)
    .values({
      id: input.id,
      userId,
      taskName: input.taskName,
      startedAt: new Date(input.startedAt),
      plannedSeconds: input.plannedSeconds,
      actualSeconds: input.actualSeconds,
      completed: input.completed,
    })
    .onConflictDoNothing({ target: focusSessions.id })
    .returning()

  if (inserted) return { session: toFocusSession(inserted), created: true }

  // A repeat. Return it only if it is this user's: someone else's session must
  // stay invisible, even to a client that somehow sends the same id.
  const [existing] = await db
    .select()
    .from(focusSessions)
    .where(and(eq(focusSessions.id, input.id), eq(focusSessions.userId, userId)))

  if (!existing) throw new HttpError(409, 'ID_CONFLICT', 'This id is already in use. Make a new one.')
  return { session: toFocusSession(existing), created: false }
}

/**
 * This user's focus sessions that started in [from, to), oldest first. Without
 * `to` it is now; without `from` it is 7 days before `to`.
 */
export async function listFocusSessions(
  db: Database,
  userId: string,
  query: ListFocusSessionsQuery,
  now = new Date(),
): Promise<FocusSession[]> {
  const to = query.to ?? now.getTime()
  const from = query.from ?? to - DEFAULT_RANGE_MS

  // The schema checks the range when both ends are given; with one end filled
  // in here, check again.
  if (from >= to) throw new HttpError(400, 'VALIDATION_FAILED', 'to: Must be after from.')
  if (to - from > FOCUS_SESSION_MAX_RANGE_MS) {
    throw new HttpError(400, 'VALIDATION_FAILED', 'to: Ask for at most one year at a time.')
  }

  // Matches the (user_id, started_at) index, so this stays fast as data grows.
  const rows = await db
    .select()
    .from(focusSessions)
    .where(
      and(
        eq(focusSessions.userId, userId),
        gte(focusSessions.startedAt, new Date(from)),
        lt(focusSessions.startedAt, new Date(to)),
      ),
    )
    .orderBy(asc(focusSessions.startedAt))

  return rows.map(toFocusSession)
}
