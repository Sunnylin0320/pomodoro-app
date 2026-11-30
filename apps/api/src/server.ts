import { createApp } from './app.ts'
import { loadEnv } from './config/env.ts'
import { createDatabase, pingDatabase } from './db/client.ts'

const env = loadEnv()
const { db, pool } = createDatabase(env.DATABASE_URL)
const app = createApp({ checkDatabase: () => pingDatabase(db) })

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
