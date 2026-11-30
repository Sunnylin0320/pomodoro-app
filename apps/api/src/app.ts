import express from 'express'
import { errorHandler, notFound } from './middleware/errors.ts'

/** What the app needs from the outside world. Tests pass fakes. */
export type AppDependencies = {
  /** Resolves if the database answers, rejects if it does not. */
  checkDatabase: () => Promise<void>
}

/**
 * Builds the Express app without starting it. server.ts starts it on a port,
 * and the tests send requests to it directly, without any port.
 */
export function createApp({ checkDatabase }: AppDependencies) {
  const app = express()

  // Don't announce "X-Powered-By: Express" to every client.
  app.disable('x-powered-by')

  // Parse JSON bodies. Our requests are small, so anything bigger is refused.
  app.use(express.json({ limit: '10kb' }))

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

  // Order matters: these run only if nothing above has answered.
  app.use(notFound)
  app.use(errorHandler)

  return app
}
