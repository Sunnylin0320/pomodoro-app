import cookieParser from 'cookie-parser'
import express from 'express'
import helmet from 'helmet'
import type { Database } from './db/client.ts'
import type { ReviewWriter } from './lib/claude.ts'
import type { CookieSettings } from './lib/cookies.ts'
import { checkOrigin } from './middleware/checkOrigin.ts'
import { errorHandler, notFound } from './middleware/errors.ts'
import { aiRoutes } from './modules/ai/routes.ts'
import { authRoutes } from './modules/auth/routes.ts'
import { focusSessionRoutes } from './modules/focus-sessions/routes.ts'
import { roomRoutes } from './modules/rooms/routes.ts'
import { statsRoutes } from './modules/stats/routes.ts'

/** What the app needs from the outside world. Tests pass their own. */
export type AppDependencies = {
  db: Database
  /** Resolves if the database answers, rejects if it does not. */
  checkDatabase: () => Promise<void>
  /** The web app's origin, for example http://localhost:5173. Other origins cannot change data. */
  appOrigin: string
  cookies: CookieSettings
  /** Writes the AI weekly review: Claude in production, a fake in tests. */
  writeReview: ReviewWriter
}

/**
 * Builds the Express app without starting it. server.ts starts it on a port,
 * and the tests send requests to it directly, without any port.
 */
export function createApp({ db, checkDatabase, appOrigin, cookies, writeReview }: AppDependencies) {
  const app = express()

  // Secure HTTP headers (no sniffing, no framing, and more), and no
  // "X-Powered-By: Express" announcing the framework.
  app.use(helmet())

  // Parse JSON bodies. Our requests are small, so anything bigger is refused.
  app.use(express.json({ limit: '10kb' }))
  // Puts the request's cookies in req.cookies.
  app.use(cookieParser())
  // CSRF protection for every request that can change data.
  app.use(checkOrigin(appOrigin))

  // Is the API up, and can it reach the database? Used by monitoring and deploys.
  app.get('/api/health', async (_req, res) => {
    try {
      await checkDatabase()
      res.json({ status: 'ok', database: 'ok' })
    } catch (error) {
      console.error('Health check: the database did not answer.', error)
      // 503 Service Unavailable: up, but not able to do its job right now.
      res.status(503).json({ status: 'error', database: 'unreachable' })
    }
  })

  app.use('/api/auth', authRoutes(db, cookies))
  app.use('/api/sessions', focusSessionRoutes(db, cookies))
  app.use('/api/stats', statsRoutes(db, cookies))
  app.use('/api/rooms', roomRoutes(db))
  app.use('/api/ai', aiRoutes(db, cookies, writeReview))

  // Order matters: these run only if nothing above has answered.
  app.use(notFound)
  app.use(errorHandler)

  return app
}
