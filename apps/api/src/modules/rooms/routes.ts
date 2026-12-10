// The HTTP side of duo mode rooms. Mounted at /api/rooms. No login needed:
// a member proves who they are with the member token from creating or joining,
// sent as "Authorization: Bearer <token>".

import { JoinRoomRequest, RoomCode } from '@pomodoro/shared'
import express, { type Request } from 'express'
import type { Database } from '../../db/client.ts'
import { HttpError } from '../../lib/httpError.ts'
import {
  clientIp,
  countAttempt,
  ROOM_CREATE_PER_IP,
  ROOM_CREATE_TOTAL,
  ROOM_JOIN_PER_IP,
  ROOM_JOIN_TOTAL,
} from '../../lib/rateLimit.ts'
import { parseBody } from '../../lib/validate.ts'
import { createRoom, createWsTicket, getRoom, joinRoom } from './service.ts'

/** The token from "Authorization: Bearer <token>", or a 401. */
function memberToken(req: Request): string {
  const match = /^Bearer (\S+)$/.exec(req.get('Authorization') ?? '')
  if (!match) throw new HttpError(401, 'NOT_A_MEMBER', 'Send your member token to see this room.')
  return match[1]
}

export function roomRoutes(db: Database) {
  const router = express.Router()

  router.post('/', async (req, res) => {
    const input = parseBody(JoinRoomRequest, req.body)
    await countAttempt(db, ROOM_CREATE_PER_IP, clientIp(req))
    await countAttempt(db, ROOM_CREATE_TOTAL, 'all')
    res.status(201).json({ room: await createRoom(db, input) })
  })

  // The limits come before the lookup, so a guess over the limit learns
  // nothing, not even whether the code exists.
  router.post('/:code/join', async (req, res) => {
    const code = parseBody(RoomCode, req.params.code)
    const input = parseBody(JoinRoomRequest, req.body)
    await countAttempt(db, ROOM_JOIN_PER_IP, clientIp(req))
    await countAttempt(db, ROOM_JOIN_TOTAL, 'all')
    res.status(201).json({ room: await joinRoom(db, code, input) })
  })

  // A 256-bit token cannot be guessed, so reading a room needs no rate limit.
  router.get('/:code', async (req, res) => {
    const code = parseBody(RoomCode, req.params.code)
    res.json({ room: await getRoom(db, code, memberToken(req)) })
  })

  // Asked right before opening the room's WebSocket, and again on every reconnect.
  router.post('/:code/ws-ticket', async (req, res) => {
    const code = parseBody(RoomCode, req.params.code)
    res.status(201).json(await createWsTicket(db, code, memberToken(req)))
  })

  return router
}
