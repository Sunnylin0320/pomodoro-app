// The HTTP side of focus sessions. Mounted at /api/sessions, and every route
// needs a logged-in user.

import { CreateFocusSessionRequest, ListFocusSessionsQuery } from '@pomodoro/shared'
import express from 'express'
import type { Database } from '../../db/client.ts'
import type { CookieSettings } from '../../lib/cookies.ts'
import { parseBody } from '../../lib/validate.ts'
import { currentUser, requireAuth } from '../../middleware/requireAuth.ts'
import { listFocusSessions, saveFocusSession } from './service.ts'

export function focusSessionRoutes(db: Database, cookies: CookieSettings) {
  const router = express.Router()

  // One line protects every route below.
  router.use(requireAuth(db, cookies))

  // 201 Created the first time, 200 OK for a repeat of a session already saved.
  router.post('/', async (req, res) => {
    const input = parseBody(CreateFocusSessionRequest, req.body)
    const { session, created } = await saveFocusSession(db, currentUser(res).id, input)
    res.status(created ? 201 : 200).json({ session })
  })

  // GET /api/sessions?from=…&to=… (milliseconds, both optional)
  router.get('/', async (req, res) => {
    const query = parseBody(ListFocusSessionsQuery, req.query)
    const sessions = await listFocusSessions(db, currentUser(res).id, query)
    res.json({ sessions })
  })

  return router
}
