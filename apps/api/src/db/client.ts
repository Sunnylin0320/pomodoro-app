import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import pg from 'pg'
import * as schema from './schema.ts'

/**
 * Connects to PostgreSQL. `url` should be Neon's pooled connection string
 * (the host name ends in "-pooler"): Neon's PgBouncer shares a few real
 * connections between many Lambda instances, so each instance keeps its own
 * pool tiny, as Neon recommends for serverless code.
 */
export function createDatabase(url: string) {
  const pool = new pg.Pool({ connectionString: url, max: 2 })

  // Neon closes idle connections when the database scales to zero. The pool
  // reports that as an "error" event, and an unhandled "error" event would
  // crash the whole server. The pool replaces the connection by itself.
  pool.on('error', (error) => {
    console.error('Idle database connection closed:', error.message)
  })

  const db = drizzle({ client: pool, schema, casing: 'snake_case' })
  return { db, pool }
}

/**
 * Any Drizzle PostgreSQL database with our schema. In production it talks to
 * Neon through node-postgres; the tests use an in-memory PGlite instead.
 */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>

/** Throws if the database cannot answer a trivial query. */
export async function pingDatabase(db: Database): Promise<void> {
  await db.execute(sql`select 1`)
}
