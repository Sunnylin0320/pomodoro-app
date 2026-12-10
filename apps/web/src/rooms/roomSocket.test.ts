import type { RoomView } from '@pomodoro/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { connectRoomSocket, PING_INTERVAL_MS, retryDelay, type RoomSocketOptions, type WebSocketLike } from './roomSocket'

/** A WebSocket the test opens, feeds, and closes by hand. */
class FakeSocket implements WebSocketLike {
  readyState = 0
  sent: string[] = []
  closed = false
  private listeners: Record<string, ((event: { data?: unknown }) => void)[]> = {}

  readonly url: string

  constructor(url: string) {
    this.url = url
  }

  addEventListener(type: string, listener: (event: { data?: unknown }) => void) {
    ;(this.listeners[type] ??= []).push(listener)
  }
  send(data: string) {
    this.sent.push(data)
  }
  close() {
    if (this.closed) return
    this.closed = true
    this.readyState = 3
    this.emit('close')
  }

  // Test controls.
  serverOpens() {
    this.readyState = 1
    this.emit('open')
  }
  serverSends(message: unknown) {
    this.emit('message', { data: typeof message === 'string' ? message : JSON.stringify(message) })
  }
  private emit(type: string, event: { data?: unknown } = {}) {
    for (const listener of this.listeners[type] ?? []) listener(event)
  }
}

const room = { code: '482916', members: [] } as unknown as RoomView

function setup(overrides: Partial<RoomSocketOptions> = {}) {
  const sockets: FakeSocket[] = []
  let ticketCount = 0
  const options = {
    url: 'wss://example.test/production',
    getTicket: vi.fn(async () => `ticket-${++ticketCount}`),
    onState: vi.fn(),
    onStatus: vi.fn(),
    onGone: vi.fn(),
    createSocket: (url: string) => {
      const socket = new FakeSocket(url)
      sockets.push(socket)
      return socket
    },
    now: () => 1000,
    ...overrides,
  }
  const connection = connectRoomSocket(options)
  const latest = () => sockets[sockets.length - 1]
  return { connection, options, sockets, latest }
}

/** Lets pending promises (the ticket request) finish. */
const settle = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('retryDelay', () => {
  it('doubles from 1 second up to 30 seconds', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(retryDelay)).toEqual([1000, 2000, 4000, 8000, 16_000, 30_000, 30_000])
  })
})

describe('connectRoomSocket', () => {
  it('connects with a fresh ticket in the URL, then asks for the room with sync', async () => {
    const { latest, options } = setup()
    await settle()

    expect(latest().url).toBe('wss://example.test/production?ticket=ticket-1')
    latest().serverOpens()

    expect(latest().sent).toEqual(['{"type":"sync"}'])
    expect(options.onStatus).toHaveBeenLastCalledWith('open')
  })

  it('passes each room state on, with when it arrived', async () => {
    const { latest, options } = setup()
    await settle()
    latest().serverOpens()

    latest().serverSends({ type: 'state', room })
    latest().serverSends('not json')

    expect(options.onState).toHaveBeenCalledTimes(1)
    expect(options.onState).toHaveBeenCalledWith(room, 1000)
  })

  it('sends timer actions only while open', async () => {
    const { connection, latest } = setup()
    await settle()

    expect(connection.send('start')).toBe(false)
    latest().serverOpens()
    expect(connection.send('start')).toBe(true)
    expect(latest().sent).toContain('{"type":"start"}')
  })

  it('pings every 5 minutes so API Gateway keeps the socket', async () => {
    const { latest } = setup()
    await settle()
    latest().serverOpens()

    await vi.advanceTimersByTimeAsync(PING_INTERVAL_MS)

    expect(latest().sent).toEqual(['{"type":"sync"}', '{"type":"ping"}'])
  })

  it('reconnects after a drop, waiting longer each time, with a new ticket each time', async () => {
    const { sockets, latest, options } = setup()
    await settle()
    latest().serverOpens()

    latest().close() // dropped
    expect(options.onStatus).toHaveBeenLastCalledWith('reconnecting')
    await vi.advanceTimersByTimeAsync(999)
    expect(sockets).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(sockets).toHaveLength(2)
    expect(latest().url).toContain('ticket=ticket-2')

    latest().close() // fails again before opening
    await vi.advanceTimersByTimeAsync(1999)
    expect(sockets).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(sockets).toHaveLength(3)

    // Once open again, the wait starts over at 1 second.
    latest().serverOpens()
    latest().close()
    await vi.advanceTimersByTimeAsync(1000)
    expect(sockets).toHaveLength(4)
  })

  it('reconnects at once when asked, instead of waiting', async () => {
    const { connection, sockets, latest } = setup()
    await settle()
    latest().serverOpens()
    latest().close()

    connection.reconnectNow()
    await settle()

    expect(sockets).toHaveLength(2)
  })

  it('starts over when the server no longer knows the socket', async () => {
    const { sockets, latest } = setup()
    await settle()
    latest().serverOpens()

    latest().serverSends({ type: 'error', code: 'NOT_CONNECTED', message: 'Reconnect.' })
    await vi.advanceTimersByTimeAsync(1000)

    expect(sockets[0].closed).toBe(true)
    expect(sockets).toHaveLength(2)
  })

  it('gives up for good when the ticket request says the room is gone', async () => {
    const { sockets, options } = setup({
      getTicket: async () => {
        throw new ApiError(404, 'ROOM_NOT_FOUND', 'No open room has this code.')
      },
    })
    await settle()
    await vi.advanceTimersByTimeAsync(60_000)

    expect(options.onGone).toHaveBeenCalledTimes(1)
    expect(sockets).toHaveLength(0)
  })

  it('keeps trying when the ticket request fails for another reason, like being offline', async () => {
    let calls = 0
    const { sockets } = setup({
      getTicket: async () => {
        calls += 1
        if (calls === 1) throw new ApiError(0, 'NETWORK_ERROR', 'Offline.')
        return 'ticket'
      },
    })
    await settle()
    expect(sockets).toHaveLength(0)

    await vi.advanceTimersByTimeAsync(1000)
    expect(sockets).toHaveLength(1)
  })

  it('stops for good when closed: no reconnecting, no pings', async () => {
    const { connection, sockets, latest } = setup()
    await settle()
    latest().serverOpens()

    connection.close()
    await vi.advanceTimersByTimeAsync(PING_INTERVAL_MS * 2)

    expect(sockets).toHaveLength(1)
    expect(latest().sent).toEqual(['{"type":"sync"}'])
  })
})
