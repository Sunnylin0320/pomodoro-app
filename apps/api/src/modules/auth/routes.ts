// The HTTP side of accounts: read the request, call the service, set the
// cookie, answer. Mounted at /api/auth.

import { LoginRequest, SignupRequest } from '@pomodoro/shared'
import express from 'express'
import type { Database } from '../../db/client.ts'
import { type CookieSettings, clearSessionCookie, setSessionCookie } from '../../lib/cookies.ts'
import { createSession, deleteSession, SESSION_COOKIE } from '../../lib/sessions.ts'
import { parseBody } from '../../lib/validate.ts'
import { requireAuth } from '../../middleware/requireAuth.ts'
import { logIn, signUp } from './service.ts'

export function authRoutes(db: Database, cookies: CookieSettings) {
  const router = express.Router()

  // A new account is logged in straight away.
  router.post('/signup', async (req, res) => {
    const user = await signUp(db, parseBody(SignupRequest, req.body))
    const { token, expiresAt } = await createSession(db, user.id)
    setSessionCookie(res, token, expiresAt, cookies)
    res.status(201).json({ user })
  })

  // Always a brand-new token, never one the browser already had, so a token
  // planted before login (session fixation) is worthless.
  router.post('/login', async (req, res) => {
    const user = await logIn(db, parseBody(LoginRequest, req.body))
    const { token, expiresAt } = await createSession(db, user.id)
    setSessionCookie(res, token, expiresAt, cookies)
    res.json({ user })
  })

  // Deletes the session in the database, so the token stops working even if
  // someone copied it. Answers 204 even if there was no session.
  router.post('/logout', async (req, res) => {
    const token: unknown = req.cookies?.[SESSION_COOKIE]
    if (typeof token === 'string') await deleteSession(db, token)
    clearSessionCookie(res, cookies)
    res.status(204).end()
  })

  router.get('/me', requireAuth(db, cookies), (_req, res) => {
    res.json({ user: res.locals.user })
  })

  return router
}
