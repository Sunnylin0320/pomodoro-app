import express from 'express'
import { errorHandler, notFound } from './middleware/errors.ts'

/**
 * Builds the Express app without starting it. server.ts starts it on a port,
 * and the tests send requests to it directly, without any port.
 */
export function createApp() {
  const app = express()

  // Don't announce "X-Powered-By: Express" to every client.
  app.disable('x-powered-by')

  // Parse JSON bodies. Our requests are small, so anything bigger is refused.
  app.use(express.json({ limit: '10kb' }))

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' })
  })

  // Order matters: these run only if nothing above has answered.
  app.use(notFound)
  app.use(errorHandler)

  return app
}
