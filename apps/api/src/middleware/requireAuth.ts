import type { PublicUser } from '@pomodoro/shared'
import type { RequestHandler, Response } from 'express'
import type { Database } from '../db/client.ts'
import { type CookieSettings, setSessionCookie } from '../lib/cookies.ts'
import { HttpError } from '../lib/httpError.ts'
import { SESSION_COOKIE, validateSession } from '../lib/sessions.ts'

/**
 * Lets a request through only with a valid session cookie, and puts the
 * user in `res.locals.user` for the route. Like Django's @login_required,
 * but an API answers 401 instead of redirecting to a login page.
 */
export function requireAuth(db: Database, cookies: CookieSettings): RequestHandler {
  return async (req, res, next) => {
    const token: unknown = req.cookies?.[SESSION_COOKIE]
    const session = typeof token === 'string' ? await validateSession(db, token) : null
    if (!session) throw new HttpError(401, 'NOT_LOGGED_IN', 'Log in first.')

    if (session.renewed) setSessionCookie(res, token as string, session.expiresAt, cookies)
    res.locals.user = session.user
    next()
  }
}

/**
 * The logged-in user, for routes behind requireAuth. Throws if requireAuth did
 * not run, so a route that forgot it fails loudly instead of acting as nobody.
 */
export function currentUser(res: Response): PublicUser {
  const { user } = res.locals
  if (!user) throw new Error('currentUser() needs requireAuth to run first.')
  return user
}
