import { existsSync } from 'node:fs'
import { defineConfig } from 'drizzle-kit'

// Drizzle Kit does not read .env by itself. Node.js can, with no extra package.
if (existsSync('.env')) process.loadEnvFile('.env')

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  // Generated SQL migrations. They are committed, and applied in order.
  out: './drizzle',
  casing: 'snake_case',
  dbCredentials: {
    // The direct connection (no "-pooler"): Neon advises against running
    // migrations through the pooler. Only `db:migrate` needs it; generating
    // migrations works offline.
    url: process.env.DATABASE_URL_DIRECT ?? '',
  },
  // Ask before running a statement that could lose data.
  strict: true,
})
