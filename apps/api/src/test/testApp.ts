// Builds the real app on a real, in-memory PostgreSQL (PGlite: Postgres
// compiled to WebAssembly). Each call gets an empty database with every
// migration applied, so tests are isolated and need no server, Docker, or
// password, locally or in CI.

import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { createApp } from '../app.ts'
import type { Database } from '../db/client.ts'
import type { ReviewWriter } from '../lib/claude.ts'
import * as schema from '../db/schema.ts'

/** The origin tests send requests from. */
export const TEST_ORIGIN = 'http://localhost:5173'

const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url))

export async function createTestDatabase(): Promise<Database> {
  const db = drizzle({ client: new PGlite(), schema, casing: 'snake_case' })
  await migrate(db, { migrationsFolder })
  return db
}

/** A stand-in for Claude, so no test ever calls the real API. */
export const fakeReviewWriter: ReviewWriter = async () => ({
  headline: 'A steady week of focus.',
  highlights: ['You focused on most days.'],
  suggestion: 'Try one short session on the weekend.',
})

export async function createTestApp(
  options: { checkDatabase?: () => Promise<void>; writeReview?: ReviewWriter } = {},
) {
  const db = await createTestDatabase()
  const app = createApp({
    db,
    checkDatabase: options.checkDatabase ?? (async () => {}),
    appOrigin: TEST_ORIGIN,
    cookies: { secure: false },
    writeReview: options.writeReview ?? fakeReviewWriter,
  })
  return { app, db }
}
