// GET /api/ai/weekly-summary?tz=Europe/London
// The logged-in user's AI review of their last 7 days of focus.

import { WeeklySummaryQuery } from '@pomodoro/shared'
import express from 'express'
import type { Database } from '../../db/client.ts'
import { AiUnavailableError, type ReviewWriter } from '../../lib/claude.ts'
import type { CookieSettings } from '../../lib/cookies.ts'
import { HttpError } from '../../lib/httpError.ts'
import { AI_REVIEW_DAILY_TOTAL, AI_REVIEW_PER_USER, countAttempt } from '../../lib/rateLimit.ts'
import { parseBody } from '../../lib/validate.ts'
import { currentUser, requireAuth } from '../../middleware/requireAuth.ts'
import { getOrCreateWeeklySummary } from './service.ts'

/** How long the web app should wait before asking again after a 503. */
const RETRY_AFTER_SECONDS = 60

export function aiRoutes(db: Database, cookies: CookieSettings, writeReview: ReviewWriter) {
  const router = express.Router()
  router.use(requireAuth(db, cookies))

  // The site-wide daily limit wraps the writer, so it is counted only when
  // Claude is really asked. The service does not need to know about it.
  const limitedWriter: ReviewWriter = async (prompt) => {
    await countAttempt(db, AI_REVIEW_DAILY_TOTAL, 'all')
    return writeReview(prompt)
  }

  router.get('/weekly-summary', async (req, res) => {
    const user = currentUser(res)
    // Guest sign-up is gone, but the column remains: keep paid features for real accounts.
    if (user.isGuest) throw new HttpError(403, 'GUESTS_NOT_ALLOWED', 'Sign up to get a weekly review.')

    const { tz } = parseBody(WeeklySummaryQuery, req.query)
    await countAttempt(db, AI_REVIEW_PER_USER, user.id)

    try {
      res.json(await getOrCreateWeeklySummary(db, limitedWriter, user.id, tz))
    } catch (error) {
      if (!(error instanceof AiUnavailableError)) throw error
      // The reason is for us only. The user just needs to know it is temporary.
      console.warn(`AI weekly review unavailable: ${error.reason}`, error.cause ?? '')
      throw new HttpError(503, 'AI_UNAVAILABLE', 'The weekly review is not available right now. Try again later.', {
        retryAfterSeconds: RETRY_AFTER_SECONDS,
      })
    }
  })

  return router
}
