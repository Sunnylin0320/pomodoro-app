// The database tables, written in TypeScript. Drizzle Kit compares this file
// with the previous migrations and writes the SQL for what changed:
//   npm run db:generate -w @pomodoro/api
//
// Columns are named in camelCase here and snake_case in the database
// (`casing: 'snake_case'` in drizzle.config.ts and client.ts).

import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'

/** A timestamp with a time zone. Postgres stores it in UTC. */
const timestamptz = () => timestamp({ withTimezone: true })

export const users = pgTable(
  'users',
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Null for guests. Unique regardless of case (see the index below). */
    email: text(),
    /** Null for guests. Never the password itself. */
    passwordHash: text(),
    displayName: text().notNull(),
    isGuest: boolean().notNull().default(false),
    /** When a guest account is deleted. Null for real accounts. */
    expiresAt: timestamptz(),
    createdAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    // "A@b.com" and "a@b.com" are the same person, so compare in lower case.
    uniqueIndex('users_email_lower_unique').on(sql`lower(${t.email})`),
    // A real account signs in with an email and a password.
    check('users_account_has_login', sql`${t.isGuest} or (${t.email} is not null and ${t.passwordHash} is not null)`),
    // A guest account always has an end date.
    check('users_guest_expires', sql`not ${t.isGuest} or ${t.expiresAt} is not null`),
  ],
)

export const focusSessions = pgTable(
  'focus_sessions',
  {
    id: uuid().primaryKey().defaultRandom(),
    // Deleting a user deletes their sessions too.
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    taskName: text().notNull().default(''),
    startedAt: timestamptz().notNull(),
    plannedSeconds: integer().notNull(),
    actualSeconds: integer().notNull(),
    completed: boolean().notNull(),
    createdAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    // Stats ask "this user's sessions between two dates", so index exactly that.
    index('focus_sessions_user_started_idx').on(t.userId, t.startedAt),
    // Same limit as the task input in the web app.
    check('focus_sessions_task_name_length', sql`char_length(${t.taskName}) <= 80`),
    check('focus_sessions_seconds_valid', sql`${t.plannedSeconds} > 0 and ${t.actualSeconds} >= 0`),
  ],
)

/**
 * Logged-in sessions. The browser keeps a random token in an HttpOnly cookie;
 * this table keeps only the token's SHA-256 hash, so a leaked copy of the
 * table cannot be used to log in. Deleting a row logs that device out.
 */
export const userSessions = pgTable(
  'user_sessions',
  {
    /** SHA-256 of the cookie token, as hex. */
    id: text().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamptz().notNull(),
    createdAt: timestamptz().notNull().defaultNow(),
  },
  // "Log out everywhere" deletes all of one user's sessions.
  (t) => [index('user_sessions_user_idx').on(t.userId)],
)

/**
 * Rate limit counters: how many times something happened in the current time
 * window. In the database, not in memory, because AWS Lambda runs several
 * copies of the API at once and starts new ones at any time; a counter in
 * memory would be split between them and reset by each fresh start.
 */
export const rateLimits = pgTable('rate_limits', {
  /** What is counted, for example "login-email:sunny@example.com". */
  key: text().primaryKey(),
  /** When the current window began. The count starts again once it is over. */
  windowStart: timestamptz().notNull(),
  count: integer().notNull(),
})
