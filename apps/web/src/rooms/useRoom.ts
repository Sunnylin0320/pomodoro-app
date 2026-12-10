import type { JoinedRoom, RoomView } from '@pomodoro/shared'
import { useEffect, useState } from 'react'
import { ApiError } from '../api/client'
import { type RoomsApi, roomsApi } from './roomsApi'
import { loadMembership, type RoomMembership, saveMembership } from './roomStorage'

export type UseRoom = {
  /** This device's place in a room, or null when focusing alone. */
  membership: RoomMembership | null
  /** The room as last heard from the server. Null until it answers. */
  room: RoomView | null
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
 * Which room this device is in, kept across reloads. On opening, it asks the
 * server for the room; a room that has closed is forgotten, so the app goes
 * back to focusing alone instead of showing a room that is gone.
 */
export function useRoom(api: RoomsApi = roomsApi): UseRoom {
  const [membership, setMembership] = useState(loadMembership)
  const [room, setRoom] = useState<RoomView | null>(null)

  useEffect(() => {
    saveMembership(membership)
  }, [membership])

  // Read the room once for each membership, e.g. after a reload.
  const code = membership?.code
  const token = membership?.memberToken
  useEffect(() => {
    if (!code || !token) return
    let cancelled = false
    api.get(code, token).then(
      (loaded) => {
        if (!cancelled) setRoom(loaded)
      },
      (error: unknown) => {
        if (cancelled) return
        // 404: the room closed, or this token is no member's. Nothing to go back to.
        if (error instanceof ApiError && error.status === 404) {
          setMembership(null)
          setRoom(null)
        }
        // Anything else (offline, say) keeps the membership for the next try.
      },
    )
    return () => {
      cancelled = true
    }
  }, [api, code, token])

  function enter(joined: JoinedRoom, nickname: string) {
    setMembership(toMembership(joined, nickname))
    setRoom(joined)
  }

  return {
    membership,
    room,
    create: async (nickname) => enter(await api.create(nickname), nickname),
    join: async (joinCode, nickname) => enter(await api.join(joinCode, nickname), nickname),
    leave: () => {
      setMembership(null)
      setRoom(null)
    },
  }
}
