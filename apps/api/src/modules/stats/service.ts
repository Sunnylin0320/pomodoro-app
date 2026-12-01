// Focus totals per day, counted in the user's time zone.

import { dateIn, daysEndingOn, STATS_RANGE_DAYS, type StatsDay, type StatsQuery, type StatsResponse } from '@pomodoro/shared'
import { and, eq, gte, lt, sql } from 'drizzle-orm'
import type { Database } from '../../db/client.ts'
import { focusSessions } from '../../db/schema.ts'

/**
 * Adds up the user's focus sessions for each day of the range, ending today
 * in their time zone. Every day is in the answer, with 0 for days without
 * focus, so the web app can draw the chart as it is.
 */
export async function getStats(
  db: Database,
  userId: string,
  { range, tz }: StatsQuery,
  now = new Date(),
): Promise<StatsResponse> {
  const today = dateIn(tz, now)
  const dates = daysEndingOn(today, STATS_RANGE_DAYS[range])

  // The calendar day a session started on, where the user is. `timestamptz AT
  // TIME ZONE 'Asia/Taipei'` gives the local wall-clock time there, with
  // daylight saving time applied for that date.
  const day = sql<string>`to_char(${focusSessions.startedAt} AT TIME ZONE ${tz}, 'YYYY-MM-DD')`

  // The range as two instants: midnight at the start of the first day, and
  // midnight after today, both in the user's time zone. The other way round,
  // `timestamp AT TIME ZONE` reads a wall-clock time as local to that zone.
  const rangeStart = sql`(${dates[0]}::date)::timestamp AT TIME ZONE ${tz}`
  const rangeEnd = sql`((${today}::date) + 1)::timestamp AT TIME ZONE ${tz}`

  const rows = await db
    .select({
      day,
      // SUM gives a bigint, which the driver returns as text; cast to int.
      focusSeconds: sql<number>`coalesce(sum(${focusSessions.actualSeconds}), 0)::int`,
      // FILTER counts only the rows that match, inside one GROUP BY.
      completedSessions: sql<number>`(count(*) filter (where ${focusSessions.completed}))::int`,
    })
    .from(focusSessions)
    .where(
      and(
        eq(focusSessions.userId, userId),
        // A range on started_at, so the (user_id, started_at) index is used.
        gte(focusSessions.startedAt, rangeStart),
        lt(focusSessions.startedAt, rangeEnd),
      ),
    )
    // "Group by the first column". Writing the expression again would not work:
    // each copy gets its own query parameter for the time zone ($2, $5...),
    // and PostgreSQL would not see them as the same expression.
    .groupBy(sql`1`)

  const byDay = new Map(rows.map((row) => [row.day, row]))
  const days: StatsDay[] = dates.map((date) => ({
    date,
    focusSeconds: byDay.get(date)?.focusSeconds ?? 0,
    completedSessions: byDay.get(date)?.completedSessions ?? 0,
  }))

  return {
    range,
    timeZone: tz,
    days,
    totals: {
      focusSeconds: days.reduce((sum, d) => sum + d.focusSeconds, 0),
      completedSessions: days.reduce((sum, d) => sum + d.completedSessions, 0),
    },
  }
}
