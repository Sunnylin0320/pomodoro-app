// The database tables, written in TypeScript. Drizzle Kit compares this file
// with the previous migrations and writes the SQL for what changed:
//   npm run db:generate -w @pomodoro/api
//
// Columns are named in camelCase here and snake_case in the database
// (`casing: 'snake_case'` in drizzle.config.ts and client.ts).

import type { WeeklySummary } from '@pomodoro/shared'
import { sql } from 'drizzle-orm'
import { boolean, check, date, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'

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

/**
 * A duo mode room: two people sharing one timer. Anyone with the code can
 * join, logged in or not, so the room holds no one's history, only the
 * shared timer. The timer columns mirror `TimerState` in packages/shared.
 */
export const rooms = pgTable(
  'rooms',
  {
    id: uuid().primaryKey().defaultRandom(),
    /** 6 digits. Unique, and expired rooms are deleted so codes come free again. */
    code: text().notNull(),
    timerMode: text({ enum: ['focus', 'break'] }).notNull().default('focus'),
    timerStatus: text({ enum: ['idle', 'running', 'paused'] }).notNull().default('idle'),
    /** Time left while idle or paused. */
    timerRemainingMs: integer().notNull(),
    /** When a running timer reaches zero. Null unless running. */
    timerEndsAt: timestamptz(),
    /** Nobody can join after this, so a code is only worth guessing briefly. */
    joinBefore: timestamptz().notNull(),
    /** The room closes for good. */
    expiresAt: timestamptz().notNull(),
    createdAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('rooms_code_unique').on(t.code),
    check('rooms_code_format', sql`${t.code} ~ '^[0-9]{6}$'`),
    check('rooms_timer_mode_valid', sql`${t.timerMode} in ('focus', 'break')`),
    check('rooms_timer_status_valid', sql`${t.timerStatus} in ('idle', 'running', 'paused')`),
  ],
)

/**
 * Someone in a room. Not tied to an account: joining returns a random token,
 * and, like `user_sessions`, only its hash is kept.
 */
export const roomMembers = pgTable(
  'room_members',
  {
    id: uuid().primaryKey().defaultRandom(),
    // Deleting a room deletes its members too.
    roomId: uuid()
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    nickname: text().notNull(),
    /** SHA-256 of the member token, as hex. */
    tokenHash: text().notNull(),
    joinedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    index('room_members_room_idx').on(t.roomId),
    uniqueIndex('room_members_token_unique').on(t.tokenHash),
    check('room_members_nickname_length', sql`char_length(${t.nickname}) between 1 and 30`),
  ],
)

/**
 * One-time tickets to open a room's WebSocket. A browser cannot put a header
 * on a WebSocket, so the ticket goes in the URL, where it may be logged. So it
 * is not the member token itself, it works once, and only for a minute.
 */
export const wsTickets = pgTable(
  'ws_tickets',
  {
    /** SHA-256 of the ticket, as hex. */
    id: text().primaryKey(),
    memberId: uuid()
      .notNull()
      .references(() => roomMembers.id, { onDelete: 'cascade' }),
    expiresAt: timestamptz().notNull(),
  },
  (t) => [index('ws_tickets_member_idx').on(t.memberId)],
)

/**
 * Open WebSockets. API Gateway holds the sockets and gives each an id; to send
 * a room's state, the room Lambda reads the ids here. Lambda keeps nothing in
 * memory between messages, so this table is the list of who is listening.
 */
export const roomConnections = pgTable(
  'room_connections',
  {
    /** API Gateway's connection id. */
    connectionId: text().primaryKey(),
    roomId: uuid()
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    memberId: uuid()
      .notNull()
      .references(() => roomMembers.id, { onDelete: 'cascade' }),
    connectedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [index('room_connections_room_idx').on(t.roomId)],
)

/**
 * AI weekly reviews, kept so Claude is asked at most once per user per 7 days
 * (each call costs money). A later request in those 7 days reads the row.
 */
export const aiSummaries = pgTable(
  'ai_summaries',
  {
    id: uuid().primaryKey().defaultRandom(),
    // Deleting a user deletes their reviews too.
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The first of the 7 days reviewed, in the user's time zone. */
    weekStart: date({ mode: 'string' }).notNull(),
    /** What Claude wrote, already checked against the WeeklySummary schema. */
    content: jsonb().$type<WeeklySummary>().notNull(),
    /** Which model wrote it, so reviews from an old model can be told apart. */
    model: text().notNull(),
    createdAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    // One review per user for the same 7 days, even if two requests race.
    // Also the index for "this user's latest review".
    uniqueIndex('ai_summaries_user_week_unique').on(t.userId, t.weekStart),
  ],
)
