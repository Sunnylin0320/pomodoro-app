import { DURATIONS_MS } from '@pomodoro/shared'
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Database } from '../../db/client.ts'
import { roomMembers, rooms, wsTickets } from '../../db/schema.ts'
import { HttpError } from '../../lib/httpError.ts'
import { createTestDatabase } from '../../test/testApp.ts'
import {
  createRoom,
  createWsTicket,
  getRoom,
  JOIN_WINDOW_MS,
  joinRoom,
  ROOM_LIFETIME_MS,
  WS_TICKET_LIFETIME_MS,
} from './service.ts'

/** A fixed "now", so the tests do not depend on today's date. */
const now = new Date('2026-12-10T12:00:00Z')
const later = (ms: number) => new Date(now.getTime() + ms)

let db: Database

beforeEach(async () => {
  db = await createTestDatabase()
})

/** Runs `action` and returns the HttpError it throws. */
async function httpErrorFrom(action: Promise<unknown>): Promise<HttpError> {
  const error = await action.then(
    () => undefined,
    (caught: unknown) => caught,
  )
  expect(error).toBeInstanceOf(HttpError)
  return error as HttpError
}

describe('createRoom', () => {
  it('opens a room with a 6-digit code, an idle focus timer, and its creator', async () => {
    const room = await createRoom(db, { nickname: 'Sunny' }, now)

    expect(room.code).toMatch(/^\d{6}$/)
    expect(room.timer).toEqual({ mode: 'focus', status: 'idle', remainingMs: DURATIONS_MS.focus, endsAt: null })
    expect(room.members).toEqual([{ id: room.memberId, nickname: 'Sunny', online: false }])
    expect(room.expiresAt).toBe(now.getTime() + ROOM_LIFETIME_MS)
    expect(room.serverNow).toBe(now.getTime())
    expect(room.memberToken.length).toBeGreaterThan(30)
  })

  it('keeps only a hash of the member token', async () => {
    const room = await createRoom(db, { nickname: 'Sunny' }, now)
    const [member] = await db.select().from(roomMembers).where(eq(roomMembers.id, room.memberId))

    expect(member.tokenHash).not.toContain(room.memberToken)
    expect(member.tokenHash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('deletes expired rooms, and their members, along the way', async () => {
    await createRoom(db, { nickname: 'Old' }, now)
    await createRoom(db, { nickname: 'New' }, later(ROOM_LIFETIME_MS))

    expect(await db.select().from(rooms)).toHaveLength(1)
    const members = await db.select().from(roomMembers)
    expect(members.map((member) => member.nickname)).toEqual(['New'])
  })
})

describe('joinRoom', () => {
  it('adds the partner, who sees both members', async () => {
    const host = await createRoom(db, { nickname: 'Sunny' }, now)
    const partner = await joinRoom(db, host.code, { nickname: 'Bear' }, later(60_000))

    expect(partner.code).toBe(host.code)
    expect(partner.members.map((member) => member.nickname)).toEqual(['Sunny', 'Bear'])
    expect(partner.memberId).not.toBe(host.memberId)
    expect(partner.memberToken).not.toBe(host.memberToken)
  })

  it('refuses a third person: the room is closed once two are in', async () => {
    const host = await createRoom(db, { nickname: 'Sunny' }, now)
    await joinRoom(db, host.code, { nickname: 'Bear' }, now)

    const error = await httpErrorFrom(joinRoom(db, host.code, { nickname: 'Stranger' }, now))
    expect(error.status).toBe(409)
    expect(error.code).toBe('ROOM_FULL')
  })

  it('lets only one of two people joining at the same moment in', async () => {
    const host = await createRoom(db, { nickname: 'Sunny' }, now)

    const results = await Promise.allSettled([
      joinRoom(db, host.code, { nickname: 'Bear' }, now),
      joinRoom(db, host.code, { nickname: 'Fox' }, now),
    ])

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(await db.select().from(roomMembers)).toHaveLength(2)
  })

  it('gives the same 404 for an unknown code and for a room past its join window', async () => {
    const host = await createRoom(db, { nickname: 'Sunny' }, now)
    const unknownCode = host.code === '000000' ? '000001' : '000000'

    const unknown = await httpErrorFrom(joinRoom(db, unknownCode, { nickname: 'Bear' }, now))
    const tooLate = await httpErrorFrom(joinRoom(db, host.code, { nickname: 'Bear' }, later(JOIN_WINDOW_MS)))

    for (const error of [unknown, tooLate]) {
      expect(error.status).toBe(404)
      expect(error.code).toBe('ROOM_NOT_FOUND')
    }
  })
})

describe('getRoom', () => {
  it('shows the room to its members', async () => {
    const host = await createRoom(db, { nickname: 'Sunny' }, now)
    await joinRoom(db, host.code, { nickname: 'Bear' }, now)

    const room = await getRoom(db, host.code, host.memberToken, later(1000))
    expect(room.members.map((member) => member.nickname)).toEqual(['Sunny', 'Bear'])
    expect(room.serverNow).toBe(now.getTime() + 1000)
  })

  it('hides a room from a token of another room, and after it expires', async () => {
    const mine = await createRoom(db, { nickname: 'Sunny' }, now)
    const other = await createRoom(db, { nickname: 'Fox' }, now)

    const wrongRoom = await httpErrorFrom(getRoom(db, mine.code, other.memberToken, now))
    const expired = await httpErrorFrom(getRoom(db, mine.code, mine.memberToken, later(ROOM_LIFETIME_MS)))

    for (const error of [wrongRoom, expired]) {
      expect(error.status).toBe(404)
      expect(error.code).toBe('ROOM_NOT_FOUND')
    }
  })
})

describe('the room timer', () => {
  it('shows a focus that has run out as the break it has become', async () => {
    const host = await createRoom(db, { nickname: 'Sunny' }, now)
    await db
      .update(rooms)
      .set({ timerStatus: 'running', timerEndsAt: later(DURATIONS_MS.focus), timerRemainingMs: DURATIONS_MS.focus })

    const during = await getRoom(db, host.code, host.memberToken, later(60_000))
    const after = await getRoom(db, host.code, host.memberToken, later(DURATIONS_MS.focus + 60_000))

    expect(during.timer).toMatchObject({ mode: 'focus', status: 'running' })
    expect(after.timer).toEqual({ mode: 'break', status: 'idle', remainingMs: DURATIONS_MS.break, endsAt: null })
  })
})

describe('createWsTicket', () => {
  it('gives a member a one-minute ticket, keeping only its hash', async () => {
    const host = await createRoom(db, { nickname: 'Sunny' }, now)

    const { ticket, expiresAt } = await createWsTicket(db, host.code, host.memberToken, now)

    expect(expiresAt).toBe(now.getTime() + WS_TICKET_LIFETIME_MS)
    const [row] = await db.select().from(wsTickets)
    expect(row.memberId).toBe(host.memberId)
    expect(row.id).not.toContain(ticket)
    expect(row.id).toMatch(/^[0-9a-f]{64}$/)
  })

  it('refuses a token from another room', async () => {
    const mine = await createRoom(db, { nickname: 'Sunny' }, now)
    const other = await createRoom(db, { nickname: 'Fox' }, now)

    const error = await httpErrorFrom(createWsTicket(db, mine.code, other.memberToken, now))
    expect(error.status).toBe(404)
  })

  it('deletes expired tickets along the way', async () => {
    const host = await createRoom(db, { nickname: 'Sunny' }, now)
    await createWsTicket(db, host.code, host.memberToken, now)

    await createWsTicket(db, host.code, host.memberToken, later(WS_TICKET_LIFETIME_MS))

    expect(await db.select().from(wsTickets)).toHaveLength(1)
  })
})
