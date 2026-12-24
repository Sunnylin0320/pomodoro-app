// The AI weekly review: add up the user's last 7 days, ask Claude once, and
// keep the answer. Claude is asked at most once per user per 7 days; every
// other request in that time reads the saved review, so it costs nothing.

import { dateIn, daysEndingOn, SUMMARY_REFRESH_DAYS, type WeeklySummaryResponse } from '@pomodoro/shared'
import { and, desc, eq, gte, lt, sql } from 'drizzle-orm'
import type { Database } from '../../db/client.ts'
import { aiSummaries, focusSessions } from '../../db/schema.ts'
import { REVIEW_MODEL, type ReviewWriter } from '../../lib/claude.ts'
import { buildWeeklyReviewPrompt, type WeeklyFocusDigest } from './prompt.ts'

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * The user's last 7 days (ending today in their time zone), added up by day
 * and by task name. Only numbers and task names: nothing that names the user.
 */
export async function getWeeklyDigest(
  db: Database,
  userId: string,
  timeZone: string,
  now = new Date(),
): Promise<{ weekStart: string; digest: WeeklyFocusDigest }> {
  const today = dateIn(timeZone, now)
  const dates = daysEndingOn(today, 7)

  // The same time zone handling as the stats (see modules/stats/service.ts):
  // the local day a session started on, and the 7 days as two instants.
  const day = sql<string>`to_char(${focusSessions.startedAt} AT TIME ZONE ${timeZone}, 'YYYY-MM-DD')`
  const inRange = and(
    eq(focusSessions.userId, userId),
    gte(focusSessions.startedAt, sql`(${dates[0]}::date)::timestamp AT TIME ZONE ${timeZone}`),
    lt(focusSessions.startedAt, sql`((${today}::date) + 1)::timestamp AT TIME ZONE ${timeZone}`),
  )
  const focusSeconds = sql<number>`coalesce(sum(${focusSessions.actualSeconds}), 0)::int`

  const [dayRows, taskRows] = await Promise.all([
    db
      .select({
        day,
        focusSeconds,
        completedSessions: sql<number>`(count(*) filter (where ${focusSessions.completed}))::int`,
        stoppedSessions: sql<number>`(count(*) filter (where not ${focusSessions.completed}))::int`,
      })
      .from(focusSessions)
      .where(inRange)
      // By the first column, as in the stats: see the note there.
      .groupBy(sql`1`),
    db
      .select({ name: focusSessions.taskName, focusSeconds, sessions: sql<number>`count(*)::int` })
      .from(focusSessions)
      .where(inRange)
      .groupBy(focusSessions.taskName),
  ])

  const byDay = new Map(dayRows.map((row) => [row.day, row]))
  return {
    weekStart: dates[0],
    digest: {
      // Every day, including days with no focus, so Claude sees the gaps too.
      days: dates.map((date) => ({
        date,
        focusSeconds: byDay.get(date)?.focusSeconds ?? 0,
        completedSessions: byDay.get(date)?.completedSessions ?? 0,
        stoppedSessions: byDay.get(date)?.stoppedSessions ?? 0,
      })),
      tasks: taskRows,
    },
  }
}

/**
 * The user's weekly review: the saved one if it is less than 7 days old,
 * otherwise a new one from Claude. Errors from `writeReview` (such as
 * AiUnavailableError) are passed on, and nothing is saved.
 */
export async function getOrCreateWeeklySummary(
  db: Database,
  writeReview: ReviewWriter,
  userId: string,
  timeZone: string,
  now = new Date(),
): Promise<WeeklySummaryResponse> {
  // 1. A recent review: return it, without asking Claude.
  const [latest] = await db
    .select()
    .from(aiSummaries)
    .where(eq(aiSummaries.userId, userId))
    .orderBy(desc(aiSummaries.createdAt))
    .limit(1)
  if (latest && now.getTime() - latest.createdAt.getTime() < SUMMARY_REFRESH_DAYS * DAY_MS) {
    return toResponse(latest)
  }

  // 2. No focus at all: nothing to review. Not saved, so a review can be
  // written as soon as there is some focus.
  const { weekStart, digest } = await getWeeklyDigest(db, userId, timeZone, now)
  if (digest.tasks.length === 0) {
    return { weekStart, summary: null, createdAt: null }
  }

  // 3. Ask Claude.
  const summary = await writeReview(buildWeeklyReviewPrompt(digest))

  // 4. Save it. If another request saved the same 7 days a moment ago, the
  // unique index refuses this copy, and both requests return the saved one.
  const [saved] = await db
    .insert(aiSummaries)
    .values({ userId, weekStart, content: summary, model: REVIEW_MODEL, createdAt: now })
    .onConflictDoNothing({ target: [aiSummaries.userId, aiSummaries.weekStart] })
    .returning()
  if (saved) return toResponse(saved)

  const [existing] = await db
    .select()
    .from(aiSummaries)
    .where(and(eq(aiSummaries.userId, userId), eq(aiSummaries.weekStart, weekStart)))
  return toResponse(existing)
}

function toResponse(row: typeof aiSummaries.$inferSelect): WeeklySummaryResponse {
  return { weekStart: row.weekStart, summary: row.content, createdAt: row.createdAt.toISOString() }
}
