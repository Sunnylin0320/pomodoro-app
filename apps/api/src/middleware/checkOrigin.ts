import type { RequestHandler } from 'express'
import { HttpError } from '../lib/httpError.ts'

/** Requests that only read. Everything else can change data. */
const READ_ONLY = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * CSRF protection. Browsers add an Origin header to every request that can
 * change data, and a page cannot fake it. So a POST that does not come from
 * our own web app, for example a form on another site, is refused. This works
 * together with the SameSite=Lax cookie.
 */
export function checkOrigin(appOrigin: string): RequestHandler {
  return (req, _res, next) => {
    if (READ_ONLY.has(req.method)) return next()
    if (req.get('origin') !== appOrigin) {
      throw new HttpError(403, 'FORBIDDEN_ORIGIN', 'This request did not come from the app.')
    }
    next()
  }
}
