import { createApp } from './app.ts'
import { loadEnv } from './config/env.ts'
import { resolveSecrets } from './config/secrets.ts'
import { createDatabase, pingDatabase } from './db/client.ts'
import { createReviewWriter } from './lib/claude.ts'

// In production, fetch the secrets first; then check every setting at once.
const env = loadEnv(await resolveSecrets(process.env))
const { db, pool } = createDatabase(env.DATABASE_URL)
const app = createApp({
  db,
  checkDatabase: () => pingDatabase(db),
  appOrigin: env.APP_ORIGIN,
  // Browsers only send Secure cookies over HTTPS, which local development does not use.
  cookies: { secure: env.NODE_ENV === 'production' },
  // Without ANTHROPIC_API_KEY, the review answers 503 and everything else works.
  writeReview: createReviewWriter(env.ANTHROPIC_API_KEY),
})

const server = app.listen(env.PORT, (error) => {
  if (error) throw error
  console.log(`API listening on http://localhost:${env.PORT}`)
})

// Lambda and Docker send SIGTERM before stopping the process, and Ctrl+C sends
// SIGINT. Finish the requests in progress, then close the database connections.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    server.close(async () => {
      await pool.end()
      process.exit(0)
    })
  })
}
