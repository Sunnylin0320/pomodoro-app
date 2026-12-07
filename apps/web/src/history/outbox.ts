// The outbox: finished focus sessions waiting to be saved on the server.
//
// When someone is logged in, a finished session goes into the outbox first and
// is shown straight away. Then the app tries to send it. If the phone is
// offline or the API is down, it stays in the outbox, in localStorage, and is
// sent next time: when the connection comes back or the app opens again.
// Sending twice is safe, because the server keeps one copy per session id.
//
// Each user has their own outbox, so after someone logs out, nothing they left
// behind is ever sent to the next person's account.

import { ApiError } from '../api/client'
import type { Session } from './history'
import { type KeyValueStore, loadSessions, saveSessions } from './storage'

export function outboxKey(userId: string): string {
  return `panda-pomodoro:outbox:v1:${userId}`
}

export function loadOutbox(userId: string, store: KeyValueStore = localStorage): Session[] {
  return loadSessions(store, outboxKey(userId))
}

/** Returns false if it could not be stored, for example when storage is full. */
export function addToOutbox(userId: string, session: Session, store: KeyValueStore = localStorage): boolean {
  return saveSessions([...loadOutbox(userId, store), session], store, outboxKey(userId))
}

/**
 * Adds several sessions at once, for example this device's history when its
 * owner logs in. A session already waiting is not added twice. Returns false
 * if it could not be stored.
 */
export function addAllToOutbox(userId: string, sessions: readonly Session[], store: KeyValueStore = localStorage): boolean {
  const waiting = loadOutbox(userId, store)
  const waitingIds = new Set(waiting.map((session) => session.id))
  const added = sessions.filter((session) => !waitingIds.has(session.id))
  return saveSessions([...waiting, ...added], store, outboxKey(userId))
}

function removeFromOutbox(userId: string, id: string, store: KeyValueStore) {
  const left = loadOutbox(userId, store).filter((session) => session.id !== id)
  saveSessions(left, store, outboxKey(userId))
}

/**
 * Whether trying again could ever work. Offline, a server error or an expired
 * login can pass; a session the server rejects as invalid (400) or as someone
 * else's (409) never will, and would block everything behind it.
 */
export function isWorthRetrying(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true
  const { status } = error
  return status === 0 || status === 401 || status === 408 || status === 429 || status >= 500
}

export type SendResult = {
  /** The server's copies of the sessions that were saved. */
  sent: Session[]
  /** What is still waiting. */
  pending: Session[]
}

/**
 * Sends the sessions in the outbox one by one, oldest first, and takes each
 * one out once the server has it. Stops at the first failure worth retrying,
 * so the rest wait for next time. A session added while this runs is sent too.
 *
 * Reads the outbox from storage every time, never from a copy, so it always
 * works on the latest list.
 */
export async function sendOutbox(
  userId: string,
  save: (session: Session) => Promise<Session>,
  store: KeyValueStore = localStorage,
): Promise<SendResult> {
  const sent: Session[] = []
  // Each session is tried once per call, even if taking it out failed.
  const tried = new Set<string>()

  for (;;) {
    const next = loadOutbox(userId, store).find((session) => !tried.has(session.id))
    if (!next) break
    tried.add(next.id)

    try {
      sent.push(await save(next))
    } catch (error) {
      if (isWorthRetrying(error)) break
      // Keeping it would block the outbox for good. Leave a trace for debugging.
      console.warn('The server refused a focus session; it will not be sent again.', error)
    }
    removeFromOutbox(userId, next.id, store)
  }

  return { sent, pending: loadOutbox(userId, store) }
}
