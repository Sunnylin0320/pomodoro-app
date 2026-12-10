import type { JoinedRoom, RoomView, TimerAction } from '@pomodoro/shared'
import { useEffect, useRef, useState } from 'react'
import { clockOffset } from './roomClock'
import { ROOM_SOCKET_URL } from './config'
import { type RoomsApi, roomsApi } from './roomsApi'
import { connectRoomSocket, type RoomSocket, type SocketStatus } from './roomSocket'
import { loadMembership, type RoomMembership, saveMembership } from './roomStorage'

export type UseRoom = {
  /** This device's place in a room, or null when focusing alone. */
  membership: RoomMembership | null
  /** The room as last heard from the server. Null until it answers. */
  room: RoomView | null
  /** How far the server's clock is ahead of this device's. */
  offsetMs: number
  /** The live connection to the room. */
  socketStatus: SocketStatus
  /** Sends a timer action to the room. False when not connected right now. */
  send: (action: TimerAction) => boolean
  /** Throw an ApiError on failure, so the dialog can show the message. */
  create: (nickname: string) => Promise<void>
  join: (code: string, nickname: string) => Promise<void>
  /** Forget the room on this device. The room itself closes on its own. */
  leave: () => void
}

function toMembership(joined: JoinedRoom, nickname: string): RoomMembership {
  return { code: joined.code, memberId: joined.memberId, memberToken: joined.memberToken, nickname }
}

/**
 * Which room this device is in, kept across reloads, and the live connection
 * to it. While in a room, a WebSocket stays open and every change either
 * person makes arrives here. A room that has closed is forgotten, so the app
 * goes back to focusing alone instead of showing a room that is gone.
 */
export function useRoom(api: RoomsApi = roomsApi): UseRoom {
  const [membership, setMembership] = useState(loadMembership)
  const [room, setRoom] = useState<RoomView | null>(null)
  const [offsetMs, setOffsetMs] = useState(0)
  const [socketStatus, setSocketStatus] = useState<SocketStatus>('connecting')
  const socketRef = useRef<RoomSocket | null>(null)

  useEffect(() => {
    saveMembership(membership)
  }, [membership])

  function forget() {
    setMembership(null)
    setRoom(null)
  }

  // One socket for each membership: opened on entering (or after a reload),
  // closed on leaving. The socket's first "sync" brings the room state.
  const code = membership?.code
  const token = membership?.memberToken
  useEffect(() => {
    if (!code || !token) return
    const socket = connectRoomSocket({
      url: ROOM_SOCKET_URL,
      getTicket: async () => (await api.ticket(code, token)).ticket,
      onState: (next, receivedAt) => {
        setRoom(next)
        setOffsetMs(clockOffset(next.serverNow, receivedAt))
      },
      onStatus: setSocketStatus,
      // The room closed, or this token is no member's. Nothing to go back to.
      onGone: forget,
    })
    socketRef.current = socket

    // Phones pause pages in the background and drop sockets. Coming back
    // into view or online should not wait for the next retry.
    const retry = () => {
      if (document.visibilityState === 'visible') socket.reconnectNow()
    }
    document.addEventListener('visibilitychange', retry)
    window.addEventListener('online', retry)

    return () => {
      document.removeEventListener('visibilitychange', retry)
      window.removeEventListener('online', retry)
      socket.close()
      socketRef.current = null
    }
  }, [api, code, token])

  function enter(joined: JoinedRoom, nickname: string) {
    setMembership(toMembership(joined, nickname))
    setRoom(joined)
    setOffsetMs(clockOffset(joined.serverNow, Date.now()))
  }

  return {
    membership,
    room,
    offsetMs,
    socketStatus,
    send: (action) => socketRef.current?.send(action) ?? false,
    create: async (nickname) => enter(await api.create(nickname), nickname),
    join: async (joinCode, nickname) => enter(await api.join(joinCode, nickname), nickname),
    leave: forget,
  }
}
