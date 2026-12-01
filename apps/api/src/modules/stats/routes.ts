// GET /api/stats?range=week&tz=Europe/London
// The web app sends the browser's time zone, so "today" is the user's today.

import { StatsQuery } from '@pomodoro/shared'
import express from 'express'
import type { Database } from '../../db/client.ts'
import type { CookieSettings } from '../../lib/cookies.ts'
import { parseBody } from '../../lib/validate.ts'
import { currentUser, requireAuth } from '../../middleware/requireAuth.ts'
import { getStats } from './service.ts'

export function statsRoutes(db: Database, cookies: CookieSettings) {
  const router = express.Router()
  router.use(requireAuth(db, cookies))

  router.get('/', async (req, res) => {
    const query = parseBody(StatsQuery, req.query)
    res.json(await getStats(db, currentUser(res).id, query))
  })

  return router
}
