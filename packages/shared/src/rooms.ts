// Request and response shapes for duo mode rooms, shared by the web app and
// the API. A room is joined with its code; no account is needed.

import { z } from 'zod'
import type { TimerState } from './timer.ts'

/** A room code is 6 digits, easy to type on a phone and to read out loud. */
export const ROOM_CODE_LENGTH = 6
/** At most two people focus together. */
export const ROOM_MAX_MEMBERS = 2
export const NICKNAME_MAX_LENGTH = 30

export const RoomCode = z.string().regex(/^\d{6}$/, { error: 'A room code is 6 digits.' })

const nickname = z
  .string()
  .trim()
  .min(1, { error: 'Enter a nickname.' })
  .max(NICKNAME_MAX_LENGTH, { error: `Use at most ${NICKNAME_MAX_LENGTH} characters.` })

/** Creating a room and joining one ask for the same thing: what to call you. */
export const JoinRoomRequest = z.object({ nickname })
export type JoinRoomRequest = z.infer<typeof JoinRoomRequest>

export type RoomMember = {
  id: string
  nickname: string
  /** Has a socket open to the room right now. */
  online: boolean
}

/** What a member sees of a room. */
export type RoomView = {
  code: string
  timer: TimerState
  members: RoomMember[]
  /** When the room closes, in milliseconds since 1970. */
  expiresAt: number
  /** The server's clock when this was sent, so a client can correct for its own. */
  serverNow: number
}

/** The answer to creating or joining a room. The token proves membership later. */
export type JoinedRoom = RoomView & {
  memberId: string
  memberToken: string
}

/** A one-time pass to open the room's WebSocket: `wss://…?ticket=…`. */
export type WsTicket = {
  ticket: string
  /** Milliseconds since 1970. Open the socket before this. */
  expiresAt: number
}
