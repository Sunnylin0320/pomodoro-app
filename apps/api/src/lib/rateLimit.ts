// Rate limiting: at most `limit` attempts per time window, counted in
// PostgreSQL so that every copy of the API on Lambda shares one count.
//
// It is a fixed window: the first attempt starts a window, and once the window
// is over the next attempt starts a new one at 1. Simple, and enough to stop
// someone trying thousands of passwords.

import type { Request } from 'express'
import { sql } from 'drizzle-orm'
import type { Database } from '../db/client.ts'
import { rateLimits } from '../db/schema.ts'
import { HttpError } from './httpError.ts'

const MINUTE_MS = 60 * 1000
const HOUR_MS = 60 * MINUTE_MS

export type RateLimitRule = {
  /** Goes first in the key, so different rules never share a count. */
  name: string
  /** Attempts allowed in one window. */
  limit: number
  windowMs: number
}

/**
 * Login attempts per email address. Changing IP address does not help
 * someone guessing one account's password. The cost: anyone can lock an
 * account out for 15 minutes by failing on purpose. That is why this is a
 * short pause and not a lock that needs an admin.
 */
export const LOGIN_PER_EMAIL: RateLimitRule = { name: 'login-email', limit: 10, windowMs: 15 * MINUTE_MS }

/** Sign-ups per IP address. Only a best effort: see clientIp. */
export const SIGNUP_PER_IP: RateLimitRule = { name: 'signup-ip', limit: 5, windowMs: HOUR_MS }

/** Sign-ups across the whole site, which no fake IP address gets around. */
export const SIGNUP_TOTAL: RateLimitRule = { name: 'signup-all', limit: 100, windowMs: HOUR_MS }

/**
 * Room joins per IP address, and across the whole site. A room code is only
 * 6 digits, so these are what keep guessing useless: at 300 tries an hour,
 * finding one open room among a million codes takes years. Every join is
 * counted, not only failed ones: a real join happens once per room, so it
 * barely uses the limit, and nobody can learn anything by staying under it.
 */
export const ROOM_JOIN_PER_IP: RateLimitRule = { name: 'room-join-ip', limit: 10, windowMs: MINUTE_MS }
export const ROOM_JOIN_TOTAL: RateLimitRule = { name: 'room-join-all', limit: 300, windowMs: HOUR_MS }

/** New rooms per IP address, and across the whole site, so nobody can fill the table. */
export const ROOM_CREATE_PER_IP: RateLimitRule = { name: 'room-create-ip', limit: 10, windowMs: HOUR_MS }
export const ROOM_CREATE_TOTAL: RateLimitRule = { name: 'room-create-all', limit: 300, windowMs: HOUR_MS }

/**
 * AI weekly review requests per user. Most are answered from the saved
 * review, which is cheap; this only stops a script asking nonstop.
 */
export const AI_REVIEW_PER_USER: RateLimitRule = { name: 'ai-review-user', limit: 20, windowMs: HOUR_MS }

/**
 * Calls to Claude across the whole site, per day. Each user gets at most one
 * a week, but accounts can be made (up to SIGNUP_TOTAL an hour), so this caps
 * what many new accounts could spend. Counted only when Claude is really
 * asked, not for saved reviews.
 */
export const AI_REVIEW_DAILY_TOTAL: RateLimitRule = { name: 'ai-review-claude-all', limit: 20, windowMs: 24 * HOUR_MS }

/**
 * Counts one attempt for `subject` (an email, an IP address, or "all"), and
 * throws a 429 error if that is more than the rule allows.
 */
export async function countAttempt(db: Database, rule: RateLimitRule, subject: string, now = new Date()) {
  const key = `${rule.name}:${subject}`
  // A window that began at or before this moment is over.
  const expired = sql`${rateLimits.windowStart} <= ${new Date(now.getTime() - rule.windowMs).toISOString()}::timestamptz`

  // One statement: create the counter, or add one to it, or start a new window.
  // PostgreSQL runs it atomically, so two requests at the same moment are both
  // counted, even when they reach two different copies of the API.
  const [counter] = await db
    .insert(rateLimits)
    .values({ key, windowStart: now, count: 1 })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        // Both lines read the row as it was before this update.
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        windowStart: sql`case when ${expired} then ${now.toISOString()}::timestamptz else ${rateLimits.windowStart} end`,
      },
    })
    .returning({ count: rateLimits.count, windowStart: rateLimits.windowStart })

  if (counter.count <= rule.limit) return

  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((counter.windowStart.getTime() + rule.windowMs - now.getTime()) / 1000),
  )
  const minutes = Math.ceil(retryAfterSeconds / 60)
  throw new HttpError(
    429,
    'TOO_MANY_REQUESTS',
    `Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
    { retryAfterSeconds },
  )
}

/**
 * The visitor's IP address, as well as it can be known. Through the live
 * site, Vercel sets X-Forwarded-For to the visitor's address and does not let
 * the visitor choose it. But the Lambda function URL is public, and a request
 * sent to it directly can carry any X-Forwarded-For it likes. So use this
 * only where a wrong answer is harmless, and pair it with a limit that does
 * not depend on it (like SIGNUP_TOTAL).
 */
export function clientIp(req: Request): string {
  const forwarded = req.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || req.socket.remoteAddress || 'unknown'
}
