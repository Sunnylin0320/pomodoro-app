// A room's WebSocket events, against the database: a socket connects, sends a
// message, or goes away. Each returns what to send to whom, and sends nothing
// itself, so the same code runs behind API Gateway (lambda.ts) and behind the
// local `ws` server (devServer.ts), and the tests need neither.

import type { ServerMessage } from '@pomodoro/shared'
import { and, eq, gt } from 'drizzle-orm'
import type { Database } from '../db/client.ts'
import { roomConnections, roomMembers, rooms, wsTickets } from '../db/schema.ts'
import { HttpError } from '../lib/httpError.ts'
import { hashToken } from '../lib/sessions.ts'
import { listMembers, onlineMemberIds, storedTimer, toRoomView } from '../modules/rooms/service.ts'
import { handleMessage } from './roomHub.ts'

/** One message for one socket. */
export type Outgoing = { connectionId: string; message: ServerMessage }

type Room = typeof rooms.$inferSelect

/** The room's state for each of `connectionIds`. */
async function stateFor(db: Database, room: Room, connectionIds: string[], now: Date): Promise<Outgoing[]> {
  const [members, online] = await Promise.all([listMembers(db, room.id), onlineMemberIds(db, room.id)])
  const message: ServerMessage = { type: 'state', room: toRoomView(room, members, now, online) }
  return connectionIds.map((connectionId) => ({ connectionId, message }))
}

async function connectionIdsIn(db: Database, roomId: string): Promise<string[]> {
  const rows = await db
    .select({ id: roomConnections.connectionId })
    .from(roomConnections)
    .where(eq(roomConnections.roomId, roomId))
  return rows.map((row) => row.id)
}

/**
 * A socket opens with `?ticket=…`. The ticket is used up, and the socket is
 * added to the member's room. Throws an HttpError to refuse the socket.
 *
 * The new socket gets nothing yet: API Gateway cannot send on a connection
 * until it is complete, so the client asks with "sync" once it is open. The
 * others hear that someone connected: the room state now shows them online.
 */
export async function connect(
  db: Database,
  connectionId: string,
  ticket: string | undefined,
  now = new Date(),
): Promise<Outgoing[]> {
  if (!ticket) throw new HttpError(401, 'NO_TICKET', 'Ask for a ticket before opening the socket.')

  // Delete and read in one statement: if the same ticket arrives twice at the
  // same moment, only one DELETE gets the row back, so it works only once.
  const [used] = await db
    .delete(wsTickets)
    .where(and(eq(wsTickets.id, hashToken(ticket)), gt(wsTickets.expiresAt, now)))
    .returning()
  if (!used) throw new HttpError(401, 'INVALID_TICKET', 'This ticket is unknown, used, or expired.')

  const [found] = await db
    .select({ room: rooms })
    .from(roomMembers)
    .innerJoin(rooms, eq(roomMembers.roomId, rooms.id))
    .where(and(eq(roomMembers.id, used.memberId), gt(rooms.expiresAt, now)))
  if (!found) throw new HttpError(404, 'ROOM_NOT_FOUND', 'This room has closed.')

  await db.insert(roomConnections).values({ connectionId, roomId: found.room.id, memberId: used.memberId })
  const others = (await connectionIdsIn(db, found.room.id)).filter((id) => id !== connectionId)
  return stateFor(db, found.room, others, now)
}

/** A socket sent a message: apply it to the room's timer, and say who hears about it. */
export async function receive(db: Database, connectionId: string, raw: string, now = new Date()): Promise<Outgoing[]> {
  return db.transaction(async (tx) => {
    // Lock the room's row, so two messages at the same moment (both pressing
    // start) are applied one after the other, each to the other's result.
    const [found] = await tx
      .select({ room: rooms })
      .from(roomConnections)
      .innerJoin(rooms, eq(roomConnections.roomId, rooms.id))
      .where(eq(roomConnections.connectionId, connectionId))
      .for('update', { of: rooms })
    const fail = (code: string, message: string): Outgoing[] => [
      { connectionId, message: { type: 'error', code, message } },
    ]
    if (!found) return fail('NOT_CONNECTED', 'This socket is not in a room. Reconnect with a new ticket.')
    if (found.room.expiresAt <= now) return fail('ROOM_CLOSED', 'This room has closed.')

    const result = handleMessage(storedTimer(found.room), raw, now.getTime())
    if (result.kind === 'none') return []
    if (result.kind === 'error') return fail(result.code, result.message)

    let room = found.room
    if (result.changed) {
      const { timer } = result
      ;[room] = await tx
        .update(rooms)
        .set({
          timerMode: timer.mode,
          timerStatus: timer.status,
          timerRemainingMs: timer.remainingMs,
          timerEndsAt: timer.endsAt === null ? null : new Date(timer.endsAt),
        })
        .where(eq(rooms.id, room.id))
        .returning()
    }
    const to = result.to === 'room' ? await connectionIdsIn(tx, room.id) : [connectionId]
    return stateFor(tx, room, to, now)
  })
}

/**
 * A socket closed, or turned out to be gone when we sent to it. Forget it,
 * and tell whoever is still in the room, so they see their partner go away.
 */
export async function disconnect(db: Database, connectionId: string, now = new Date()): Promise<Outgoing[]> {
  const [gone] = await db
    .delete(roomConnections)
    .where(eq(roomConnections.connectionId, connectionId))
    .returning({ roomId: roomConnections.roomId })
  if (!gone) return []

  const [room] = await db.select().from(rooms).where(and(eq(rooms.id, gone.roomId), gt(rooms.expiresAt, now)))
  if (!room) return []
  return stateFor(db, room, await connectionIdsIn(db, room.id), now)
}
