// The room's WebSocket, kept open for as long as the room is on screen.
//
// Sockets drop: API Gateway closes every one after 2 hours, phones sleep,
// networks change. So dropping is the normal case here. After any drop it
// waits (1 s, 2 s, 4 s… up to 30 s), asks for a new ticket, connects again,
// and asks for the whole room state with "sync". Nothing depends on messages
// missed while it was away.
//
// No React in here: the hook in useRoom.ts drives it, and the tests drive it
// with a fake WebSocket and fake timers.

import { ROOM_MESSAGE_MAX_LENGTH, type RoomView, type ServerMessage, type TimerAction } from '@pomodoro/shared'
import { ApiError } from '../api/client'

export type SocketStatus = 'connecting' | 'open' | 'reconnecting'

/** The part of the browser's WebSocket we use, so tests can pass a fake. */
export type WebSocketLike = {
  readonly readyState: number
  send: (data: string) => void
  close: () => void
  addEventListener: (type: 'open' | 'message' | 'close', listener: (event: { data?: unknown }) => void) => void
}

export type RoomSocketOptions = {
  url: string
  /** A fresh one-time ticket. An ApiError 401/404 means this device is not in the room any more. */
  getTicket: () => Promise<string>
  /** The room as the server has it, and when (Date.now()) it arrived. */
  onState: (room: RoomView, receivedAt: number) => void
  onStatus: (status: SocketStatus) => void
  /** The room has closed, or this device's membership is gone. The socket has stopped for good. */
  onGone: () => void
  createSocket?: (url: string) => WebSocketLike
  now?: () => number
}

export type RoomSocket = {
  /** Sends a timer action. False if the socket is not open; the caller can say so. */
  send: (type: TimerAction) => boolean
  /** Try again now instead of waiting, e.g. when the page comes back into view. */
  reconnectNow: () => void
  /** Stop for good: on leaving the room, or when the page closes. */
  close: () => void
}

const OPEN = 1
const FIRST_RETRY_MS = 1000
const MAX_RETRY_MS = 30_000
/** API Gateway closes a socket after 10 idle minutes. */
export const PING_INTERVAL_MS = 5 * 60_000

/** 1 s, 2 s, 4 s, … at most 30 s. */
export function retryDelay(attempt: number): number {
  return Math.min(MAX_RETRY_MS, FIRST_RETRY_MS * 2 ** attempt)
}

function parse(data: unknown): ServerMessage | null {
  if (typeof data !== 'string' || data.length > 128 * ROOM_MESSAGE_MAX_LENGTH) return null
  try {
    const message: unknown = JSON.parse(data)
    if (typeof message !== 'object' || message === null || !('type' in message)) return null
    return message as ServerMessage
  } catch {
    return null
  }
}

export function connectRoomSocket({
  url,
  getTicket,
  onState,
  onStatus,
  onGone,
  createSocket = (socketUrl) => new WebSocket(socketUrl),
  now = Date.now,
}: RoomSocketOptions): RoomSocket {
  let stopped = false
  let socket: WebSocketLike | null = null
  /** Failed tries in a row, for the back-off. */
  let attempt = 0
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let pingTimer: ReturnType<typeof setInterval> | undefined
  /** True while a ticket is being fetched or a socket is opening. */
  let connecting = false

  function stop() {
    stopped = true
    clearTimeout(retryTimer)
    clearInterval(pingTimer)
    socket?.close()
    socket = null
  }

  function scheduleRetry() {
    if (stopped) return
    onStatus('reconnecting')
    clearTimeout(retryTimer)
    retryTimer = setTimeout(() => void open(), retryDelay(attempt))
    attempt += 1
  }

  async function open() {
    if (stopped || connecting || socket) return
    connecting = true
    retryTimer = undefined
    onStatus(attempt === 0 ? 'connecting' : 'reconnecting')

    let ticket: string
    try {
      ticket = await getTicket()
    } catch (error) {
      connecting = false
      if (stopped) return
      if (error instanceof ApiError && (error.status === 401 || error.status === 404)) {
        stop()
        onGone()
      } else {
        scheduleRetry()
      }
      return
    }
    if (stopped) {
      connecting = false
      return
    }

    const current = createSocket(`${url}?ticket=${encodeURIComponent(ticket)}`)
    socket = current

    current.addEventListener('open', () => {
      connecting = false
      attempt = 0
      onStatus('open')
      // The server cannot send on a socket until it is open, so ask.
      current.send(JSON.stringify({ type: 'sync' }))
      clearInterval(pingTimer)
      pingTimer = setInterval(() => {
        if (current.readyState === OPEN) current.send(JSON.stringify({ type: 'ping' }))
      }, PING_INTERVAL_MS)
    })

    current.addEventListener('message', (event) => {
      const message = parse(event.data)
      if (message?.type === 'state') onState(message.room, now())
      // The server no longer knows this socket (or the room closed): start
      // over. A closed room then answers the ticket request with 404.
      else if (message?.type === 'error' && (message.code === 'NOT_CONNECTED' || message.code === 'ROOM_CLOSED')) {
        current.close()
      }
    })

    current.addEventListener('close', () => {
      // An old socket closing late must not touch the current one.
      if (socket !== current) return
      connecting = false
      socket = null
      clearInterval(pingTimer)
      scheduleRetry()
    })
  }

  void open()

  return {
    send(type) {
      if (!socket || socket.readyState !== OPEN) return false
      socket.send(JSON.stringify({ type }))
      return true
    },
    reconnectNow() {
      if (stopped || socket || connecting) return
      clearTimeout(retryTimer)
      void open()
    },
    close: stop,
  }
}
