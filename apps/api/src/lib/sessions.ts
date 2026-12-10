// Server-side sessions, like Django's django_session table: the cookie holds a
// random token, and the database says whose it is and until when.

import { createHash, randomBytes } from 'node:crypto'
import type { PublicUser } from '@pomodoro/shared'
import { eq } from 'drizzle-orm'
import type { Database } from '../db/client.ts'
import { users, userSessions } from '../db/schema.ts'

export const SESSION_COOKIE = 'session'

const DAY_MS = 24 * 60 * 60 * 1000
/** A session lasts 30 days... */
export const SESSION_LIFETIME_MS = 30 * DAY_MS
/** ...and is extended when it is used with less than 15 days left. */
const RENEW_BELOW_MS = 15 * DAY_MS

/** 32 random bytes: far too many to guess. Base64url is safe in a cookie. */
export function newToken(): string {
  return randomBytes(32).toString('base64url')
}

/** The database keeps only this hash. A fast hash is fine: the token is random, not a password. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function toPublicUser(user: typeof users.$inferSelect): PublicUser {
  return { id: user.id, email: user.email, displayName: user.displayName, isGuest: user.isGuest }
}

/** Starts a session and returns the token for the cookie. */
export async function createSession(db: Database, userId: string, now = new Date()) {
  const token = newToken()
  const expiresAt = new Date(now.getTime() + SESSION_LIFETIME_MS)
  await db.insert(userSessions).values({ id: hashToken(token), userId, expiresAt })
  return { token, expiresAt }
}

/**
 * Finds who a token belongs to. Returns null for an unknown or expired token.
 * A session that is still in use is extended, so active users stay logged in.
 */
export async function validateSession(db: Database, token: string, now = new Date()) {
  const id = hashToken(token)
  const [row] = await db
    .select({ user: users, expiresAt: userSessions.expiresAt })
    .from(userSessions)
    .innerJoin(users, eq(userSessions.userId, users.id))
    .where(eq(userSessions.id, id))

  if (!row) return null

  if (row.expiresAt.getTime() <= now.getTime()) {
    await db.delete(userSessions).where(eq(userSessions.id, id))
    return null
  }

  let expiresAt = row.expiresAt
  const renewed = expiresAt.getTime() - now.getTime() < RENEW_BELOW_MS
  if (renewed) {
    expiresAt = new Date(now.getTime() + SESSION_LIFETIME_MS)
    await db.update(userSessions).set({ expiresAt }).where(eq(userSessions.id, id))
  }

  // `renewed` tells the caller to send the cookie again with the new end date.
  return { user: toPublicUser(row.user), expiresAt, renewed }
}

/** Logs this one device out. */
export async function deleteSession(db: Database, token: string): Promise<void> {
  await db.delete(userSessions).where(eq(userSessions.id, hashToken(token)))
}
