// Messages on a room's WebSocket, shared by the web app and the API.
//
// Clients send intents ("start"), never results ("it ends at 10:25"). The
// server applies them to the room's timer and sends the new state to every
// member, so the server is the only source of truth.

import { z } from 'zod'
import type { RoomView } from './rooms.ts'

/** A message bigger than this is not one of ours. */
export const ROOM_MESSAGE_MAX_LENGTH = 1024

export const TIMER_ACTIONS = ['start', 'pause', 'reset', 'skip'] as const
export type TimerAction = (typeof TIMER_ACTIONS)[number]

export const ClientMessage = z.discriminatedUnion('type', [
  z.object({ type: z.enum(TIMER_ACTIONS) }),
  // Asks for the room's state. Sent right after the socket opens: the server
  // cannot send on a socket before its connection is complete.
  z.object({ type: z.literal('sync') }),
  // Keeps the socket open: API Gateway closes one after 10 idle minutes.
  z.object({ type: z.literal('ping') }),
])
export type ClientMessage = z.infer<typeof ClientMessage>

export type ServerMessage =
  /** The room as it is now, sent to every member after any change. */
  | { type: 'state'; room: RoomView }
  /** Something was wrong with a message. Sent only to whoever sent it. */
  | { type: 'error'; code: string; message: string }
