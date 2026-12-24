// The AI weekly focus review: the shape of what Claude writes about a user's
// last 7 days of focus, shared by the API (which asks Claude for it) and the
// web app (which shows it).
//
// WeeklySummary is also the output schema sent to Claude. The API's
// structured outputs feature then only lets Claude write JSON of this shape.
// Length limits (max) are not part of what the API can enforce: the SDK
// removes them from the schema it sends and checks them here, after the
// reply arrives. So the limits are generous, and the prompt asks for less.
// Only standard JSON Schema keywords may be used (.describe() is fine,
// custom .meta() keys are refused by the API).

import { z } from 'zod'
import { isTimeZoneName } from './stats.ts'

export const SUMMARY_HEADLINE_MAX_LENGTH = 120
export const SUMMARY_HIGHLIGHTS_MAX_COUNT = 3
export const SUMMARY_HIGHLIGHT_MAX_LENGTH = 200
export const SUMMARY_SUGGESTION_MAX_LENGTH = 300

export const WeeklySummary = z.object({
  headline: z
    .string()
    .min(1)
    .max(SUMMARY_HEADLINE_MAX_LENGTH)
    .describe('One short, friendly sentence that sums up the week of focus.'),
  highlights: z
    .array(z.string().min(1).max(SUMMARY_HIGHLIGHT_MAX_LENGTH))
    .min(1)
    .max(SUMMARY_HIGHLIGHTS_MAX_COUNT)
    .describe('One to three specific things that went well, each one sentence.'),
  suggestion: z
    .string()
    .min(1)
    .max(SUMMARY_SUGGESTION_MAX_LENGTH)
    .describe('One concrete, kind suggestion for next week.'),
})
export type WeeklySummary = z.infer<typeof WeeklySummary>

/** GET /api/ai/weekly-summary?tz=Europe/London: the days are counted in the user's time zone. */
export const WeeklySummaryQuery = z.object({
  /** The browser's own: Intl.DateTimeFormat().resolvedOptions().timeZone */
  tz: z.string().max(64).refine(isTimeZoneName, { error: 'Must be a time zone name, such as Europe/London.' }),
})
export type WeeklySummaryQuery = z.infer<typeof WeeklySummaryQuery>

/** A review is written at most once per this many days; until then the same one is returned. */
export const SUMMARY_REFRESH_DAYS = 7

/** What GET /api/ai/weekly-summary returns. */
export type WeeklySummaryResponse = {
  /** The first day of the 7 days reviewed, in the user's time zone, as YYYY-MM-DD. */
  weekStart: string
  /** Null when there was no focus in those 7 days: nothing to review, and Claude is not asked. */
  summary: WeeklySummary | null
  /** When Claude wrote it, as an ISO 8601 string. Null with no summary. */
  createdAt: string | null
}
