import { DURATIONS_MS, type ServerMessage } from '@pomodoro/shared'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Database } from '../db/client.ts'
import { roomConnections, wsTickets } from '../db/schema.ts'
import { HttpError } from '../lib/httpError.ts'
import { createRoom, createWsTicket, joinRoom, ROOM_LIFETIME_MS, WS_TICKET_LIFETIME_MS } from '../modules/rooms/service.ts'
import { createTestDatabase } from '../test/testApp.ts'
import { connect, disconnect, type Outgoing, receive } from './roomEvents.ts'

const now = new Date('2026-12-10T12:00:00Z')
const later = (ms: number) => new Date(now.getTime() + ms)
const send = (type: string) => JSON.stringify({ type })

let db: Database

beforeEach(async () => {
  db = await createTestDatabase()
})

/** A room with Sunny and Bear, each with a fresh ticket. */
async function roomForTwo() {
  const sunny = await createRoom(db, { nickname: 'Sunny' }, now)
  const bear = await joinRoom(db, sunny.code, { nickname: 'Bear' }, now)
  const ticket = async (member: { memberToken: string }) =>
    (await createWsTicket(db, sunny.code, member.memberToken, now)).ticket
  return { sunny, bear, ticketFor: ticket }
}

/** Sunny and Bear, both connected. */
async function bothConnected() {
  const room = await roomForTwo()
  await connect(db, 'sunny-socket', await room.ticketFor(room.sunny), now)
  await connect(db, 'bear-socket', await room.ticketFor(room.bear), now)
  return room
}

const recipients = (outgoing: Outgoing[]) => outgoing.map((item) => item.connectionId).sort()
const stateOf = (outgoing: Outgoing[]) => {
  const message = outgoing[0]?.message as Extract<ServerMessage, { type: 'state' }>
  return message.room
}

async function refusal(action: Promise<unknown>): Promise<HttpError> {
  const error = await action.then(
    () => undefined,
    (caught: unknown) => caught,
  )
  expect(error).toBeInstanceOf(HttpError)
  return error as HttpError
}

describe('connect', () => {
  it('uses up the ticket and adds the socket to the room', async () => {
    const { sunny, ticketFor } = await roomForTwo()
    const ticket = await ticketFor(sunny)

    await connect(db, 'sunny-socket', ticket, now)

    expect(await db.select().from(wsTickets)).toHaveLength(0)
    const [row] = await db.select().from(roomConnections)
    expect(row).toMatchObject({ connectionId: 'sunny-socket', memberId: sunny.memberId })
  })

  it('tells the others, not the new socket, which cannot be sent to yet', async () => {
    const { sunny, bear, ticketFor } = await roomForTwo()
    const first = await connect(db, 'sunny-socket', await ticketFor(sunny), now)
    const second = await connect(db, 'bear-socket', await ticketFor(bear), now)

    expect(first).toEqual([])
    expect(recipients(second)).toEqual(['sunny-socket'])
  })

  it('refuses no ticket, a used ticket, and an expired one', async () => {
    const { sunny, ticketFor } = await roomForTwo()
    const ticket = await ticketFor(sunny)
    await connect(db, 'first', ticket, now)

    expect((await refusal(connect(db, 'none', undefined, now))).status).toBe(401)
    expect((await refusal(connect(db, 'again', ticket, now))).code).toBe('INVALID_TICKET')
    const old = await ticketFor(sunny)
    expect((await refusal(connect(db, 'late', old, later(WS_TICKET_LIFETIME_MS)))).code).toBe('INVALID_TICKET')
  })
})

describe('receive', () => {
  it('starts the timer, saves it, and tells both members the same end time', async () => {
    await bothConnected()

    const outgoing = await receive(db, 'bear-socket', send('start'), later(1000))

    expect(recipients(outgoing)).toEqual(['bear-socket', 'sunny-socket'])
    expect(stateOf(outgoing).timer).toEqual({
      mode: 'focus',
      status: 'running',
      remainingMs: DURATIONS_MS.focus,
      endsAt: now.getTime() + 1000 + DURATIONS_MS.focus,
    })
    // Saved: the next message sees a running timer.
    const paused = await receive(db, 'sunny-socket', send('pause'), later(61_000))
    expect(stateOf(paused).timer).toMatchObject({ status: 'paused', remainingMs: DURATIONS_MS.focus - 60_000 })
  })

  it('answers a sync to the sender only', async () => {
    await bothConnected()

    const outgoing = await receive(db, 'bear-socket', send('sync'), now)

    expect(recipients(outgoing)).toEqual(['bear-socket'])
    expect(stateOf(outgoing).members.map((member) => member.nickname)).toEqual(['Sunny', 'Bear'])
  })

  it('sends an error back to the sender only', async () => {
    await bothConnected()

    const outgoing = await receive(db, 'bear-socket', 'not json', now)

    expect(outgoing).toEqual([
      { connectionId: 'bear-socket', message: { type: 'error', code: 'INVALID_MESSAGE', message: expect.any(String) } },
    ])
  })

  it('sends nothing for a ping', async () => {
    await bothConnected()

    expect(await receive(db, 'bear-socket', send('ping'), now)).toEqual([])
  })

  it('tells an unknown socket, and one in a closed room, to stop', async () => {
    await bothConnected()

    const unknown = await receive(db, 'stranger', send('start'), now)
    const closed = await receive(db, 'bear-socket', send('start'), later(ROOM_LIFETIME_MS))

    expect(unknown[0].message).toMatchObject({ type: 'error', code: 'NOT_CONNECTED' })
    expect(closed[0].message).toMatchObject({ type: 'error', code: 'ROOM_CLOSED' })
  })
})

describe('presence', () => {
  it('shows who has a socket open', async () => {
    const { sunny, bear, ticketFor } = await roomForTwo()

    // Bear connects while Sunny is already in: Sunny hears that Bear is here.
    await connect(db, 'sunny-socket', await ticketFor(sunny), now)
    const toSunny = await connect(db, 'bear-socket', await ticketFor(bear), now)

    expect(recipients(toSunny)).toEqual(['sunny-socket'])
    expect(stateOf(toSunny).members.map((m) => [m.nickname, m.online])).toEqual([
      ['Sunny', true],
      ['Bear', true],
    ])
  })

  it('counts a member with two sockets (two tabs) once, and online until both close', async () => {
    const { sunny, bear, ticketFor } = await roomForTwo()
    await connect(db, 'sunny-socket', await ticketFor(sunny), now)
    await connect(db, 'bear-phone', await ticketFor(bear), now)
    await connect(db, 'bear-laptop', await ticketFor(bear), now)

    const afterOne = await disconnect(db, 'bear-phone', now)
    expect(stateOf(afterOne).members.find((m) => m.nickname === 'Bear')?.online).toBe(true)

    const afterBoth = await disconnect(db, 'bear-laptop', now)
    expect(stateOf(afterBoth).members.find((m) => m.nickname === 'Bear')?.online).toBe(false)
  })
})

describe('disconnect', () => {
  it('tells whoever is still in the room that the partner went away', async () => {
    await bothConnected()

    const outgoing = await disconnect(db, 'bear-socket', now)

    expect(recipients(outgoing)).toEqual(['sunny-socket'])
    expect(stateOf(outgoing).members.map((m) => m.online)).toEqual([true, false])
  })

  it('sends nothing for a socket it never knew, or a room that has closed', async () => {
    await bothConnected()

    expect(await disconnect(db, 'unknown-socket', now)).toEqual([])
    expect(await disconnect(db, 'bear-socket', later(25 * 60 * 60 * 1000))).toEqual([])
  })

  it('forgets the socket, so the partner alone hears about changes', async () => {
    await bothConnected()

    await disconnect(db, 'bear-socket')
    const outgoing = await receive(db, 'sunny-socket', send('start'), now)

    expect(recipients(outgoing)).toEqual(['sunny-socket'])
  })
})
