import type { CookieOptions, Response } from 'express'
import { SESSION_COOKIE } from './sessions.ts'

export type CookieSettings = {
  /** HTTPS only. On in production; off for http://localhost in development. */
  secure: boolean
}

function options({ secure }: CookieSettings): CookieOptions {
  return {
    // JavaScript in the page cannot read it, so a script injected by an
    // attacker (XSS) cannot steal the session.
    httpOnly: true,
    secure,
    // Sent when the user follows a link to the app, but not with requests
    // that other sites make in the background, which blocks most CSRF.
    sameSite: 'lax',
    path: '/',
  }
}

export function setSessionCookie(res: Response, token: string, expiresAt: Date, settings: CookieSettings) {
  res.cookie(SESSION_COOKIE, token, { ...options(settings), expires: expiresAt })
}

export function clearSessionCookie(res: Response, settings: CookieSettings) {
  res.clearCookie(SESSION_COOKIE, options(settings))
}
