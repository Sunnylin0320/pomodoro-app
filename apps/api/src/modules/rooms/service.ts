// Creating, joining, and reading duo mode rooms, with no HTTP in sight.
//
// A room is joined by its 6-digit code, with no account. That is only a
// million codes, so the rules below keep guessing useless: a room takes two
// people and then nobody else, and it can only be joined in its first
// 30 minutes. (The HTTP layer adds rate limits on failed joins.)

import { randomInt } from 'node:crypto'
import {
  advanceIfFinished,
  createTimer,
  type JoinedRoom,
  type JoinRoomRequest,
  ROOM_MAX_MEMBERS,
  type RoomView,
  type TimerState,
  type WsTicket,
} from '@pomodoro/shared'
import { and, asc, eq, gt, lte } from 'drizzle-orm'
import type { Database } from '../../db/client.ts'
import { isUniqueViolation } from '../../db/errors.ts'
import { roomConnections, roomMembers, rooms, wsTickets } from '../../db/schema.ts'
import { HttpError } from '../../lib/httpError.ts'
import { hashToken, newToken } from '../../lib/sessions.ts'

const MINUTE_MS = 60 * 1000
/** How long the partner has to join. After that, the code opens nothing. */
export const JOIN_WINDOW_MS = 30 * MINUTE_MS
/** A room closes for good a day after it was made. */
export const ROOM_LIFETIME_MS = 24 * 60 * MINUTE_MS
/** Long enough to open a socket right after asking, short enough to be useless if logged. */
export const WS_TICKET_LIFETIME_MS = 60 * 1000
/** Tries before giving up on finding a free code. One retry is already rare. */
const CODE_ATTEMPTS = 5

type Room = typeof rooms.$inferSelect
type Member = typeof roomMembers.$inferSelect

/** 000000 to 999999, from the cryptographic random generator, so codes cannot be predicted. */
function newRoomCode(): string {
  return randomInt(0, 10 ** 6)
    .toString()
    .padStart(6, '0')
}

/** One answer for "no such code", "expired", and "too late to join", so a guesser learns nothing. */
function roomNotFound(): HttpError {
  return new HttpError(404, 'ROOM_NOT_FOUND', 'No open room has this code.')
}

/** The timer as stored. It may have finished since: see toRoomView. */
export function storedTimer(room: Room): TimerState {
  return {
    mode: room.timerMode,
    status: room.timerStatus,
    remainingMs: room.timerRemainingMs,
    endsAt: room.timerEndsAt?.getTime() ?? null,
  }
}

/** `online`: the members with a socket open to the room (none for a room just made or joined). */
export function toRoomView(room: Room, members: Member[], now: Date, online: ReadonlySet<string> = new Set()): RoomView {
  return {
    code: room.code,
    // A focus that ended since the last message is shown as the break it has
    // become. Nothing is saved here: the next action saves it (see roomHub.ts).
    timer: advanceIfFinished(storedTimer(room), now.getTime()),
    members: members.map((member) => ({ id: member.id, nickname: member.nickname, online: online.has(member.id) })),
    expiresAt: room.expiresAt.getTime(),
    serverNow: now.getTime(),
  }
}

/** Opens a new room with its creator as the first member. */
export async function createRoom(db: Database, input: JoinRoomRequest, now = new Date()): Promise<JoinedRoom> {
  // Tidy up as we go, instead of a scheduled job: this frees the codes of
  // expired rooms, and deleting a room deletes its members (ON DELETE CASCADE).
  await db.delete(rooms).where(lte(rooms.expiresAt, now))

  const timer = createTimer()
  const token = newToken()

  for (let attempt = 1; ; attempt++) {
    try {
      // Both rows or neither: a room never exists without its creator.
      return await db.transaction(async (tx) => {
        const [room] = await tx
          .insert(rooms)
          .values({
            code: newRoomCode(),
            timerMode: timer.mode,
            timerStatus: timer.status,
            timerRemainingMs: timer.remainingMs,
            joinBefore: new Date(now.getTime() + JOIN_WINDOW_MS),
            expiresAt: new Date(now.getTime() + ROOM_LIFETIME_MS),
          })
          .returning()
        const [member] = await tx
          .insert(roomMembers)
          .values({ roomId: room.id, nickname: input.nickname, tokenHash: hashToken(token) })
          .returning()
        return { ...toRoomView(room, [member], now), memberId: member.id, memberToken: token }
      })
    } catch (error) {
      // The unique index on the code decides. If an open room already has this
      // code, try another one.
      if (isUniqueViolation(error) && attempt < CODE_ATTEMPTS) continue
      throw error
    }
  }
}

/** Joins a room by its code. Throws 404 for a code that opens nothing, 409 when the room is full. */
export async function joinRoom(
  db: Database,
  code: string,
  input: JoinRoomRequest,
  now = new Date(),
): Promise<JoinedRoom> {
  const token = newToken()

  return db.transaction(async (tx) => {
    // FOR UPDATE locks the room's row until this transaction ends. Two people
    // joining at the same moment take turns here, so the second one counts the
    // first one's row and the room never ends up with three members.
    const [room] = await tx
      .select()
      .from(rooms)
      .where(and(eq(rooms.code, code), gt(rooms.joinBefore, now), gt(rooms.expiresAt, now)))
      .for('update')
    if (!room) throw roomNotFound()

    const members = await tx
      .select()
      .from(roomMembers)
      .where(eq(roomMembers.roomId, room.id))
      .orderBy(asc(roomMembers.joinedAt), asc(roomMembers.id))
    if (members.length >= ROOM_MAX_MEMBERS) {
      throw new HttpError(409, 'ROOM_FULL', 'This room already has two people in it.')
    }

    const [member] = await tx
      .insert(roomMembers)
      .values({ roomId: room.id, nickname: input.nickname, tokenHash: hashToken(token) })
      .returning()
    return { ...toRoomView(room, [...members, member], now), memberId: member.id, memberToken: token }
  })
}

/**
 * The room and member a member token belongs to. The token must belong to a
 * room with this code that is still open; anything else is the same 404 as a
 * wrong code.
 */
async function findMember(db: Database, code: string, memberToken: string, now: Date) {
  const [found] = await db
    .select({ room: rooms, member: roomMembers })
    .from(roomMembers)
    .innerJoin(rooms, eq(roomMembers.roomId, rooms.id))
    .where(and(eq(roomMembers.tokenHash, hashToken(memberToken)), eq(rooms.code, code), gt(rooms.expiresAt, now)))
  if (!found) throw roomNotFound()
  return found
}

/** A room's members, first to join first. */
export function listMembers(db: Database, roomId: string): Promise<Member[]> {
  return db
    .select()
    .from(roomMembers)
    .where(eq(roomMembers.roomId, roomId))
    .orderBy(asc(roomMembers.joinedAt), asc(roomMembers.id))
}

/**
 * The members with at least one socket open to the room. Presence needs no
 * table of its own: the open sockets already say who is here.
 */
export async function onlineMemberIds(db: Database, roomId: string): Promise<Set<string>> {
  const rows = await db
    .selectDistinct({ memberId: roomConnections.memberId })
    .from(roomConnections)
    .where(eq(roomConnections.roomId, roomId))
  return new Set(rows.map((row) => row.memberId))
}

/** A room as one of its members sees it. */
export async function getRoom(db: Database, code: string, memberToken: string, now = new Date()): Promise<RoomView> {
  const { room } = await findMember(db, code, memberToken, now)
  return toRoomView(room, await listMembers(db, room.id), now, await onlineMemberIds(db, room.id))
}

/**
 * A one-time ticket to open the room's WebSocket, for a member. The member
 * token stays out of the URL; the ticket goes in it, and is useless a minute
 * later or once used.
 */
export async function createWsTicket(
  db: Database,
  code: string,
  memberToken: string,
  now = new Date(),
): Promise<WsTicket> {
  const { member } = await findMember(db, code, memberToken, now)
  // Tidy up as we go, like expired rooms in createRoom.
  await db.delete(wsTickets).where(lte(wsTickets.expiresAt, now))

  const ticket = newToken()
  const expiresAt = new Date(now.getTime() + WS_TICKET_LIFETIME_MS)
  await db.insert(wsTickets).values({ id: hashToken(ticket), memberId: member.id, expiresAt })
  return { ticket, expiresAt: expiresAt.getTime() }
}
