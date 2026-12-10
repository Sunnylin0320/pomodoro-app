// Remembers which room this device is in, so a reload stays in it. The member
// token is the only way back in: the room takes two people and then nobody
// else, so a lost token cannot be replaced by joining again.
//
// Like the history storage, anything read back is untrusted: bad data means
// "not in a room", never a crash.

import { RoomCode } from '@pomodoro/shared'
import type { KeyValueStore } from '../history/storage'

export const ROOM_STORAGE_KEY = 'panda-pomodoro:room:v1'

/** This device's membership of a room. */
export type RoomMembership = {
  code: string
  memberId: string
  memberToken: string
  nickname: string
}

type Store = KeyValueStore & Pick<Storage, 'removeItem'>

function isMembership(value: unknown): value is RoomMembership {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return (
    RoomCode.safeParse(v.code).success &&
    typeof v.memberId === 'string' &&
    typeof v.memberToken === 'string' &&
    v.memberToken.length > 0 &&
    typeof v.nickname === 'string'
  )
}

export function loadMembership(store: Store = localStorage): RoomMembership | null {
  try {
    const raw = store.getItem(ROOM_STORAGE_KEY)
    if (raw === null) return null
    const data: unknown = JSON.parse(raw)
    if (!isMembership(data)) return null
    const { code, memberId, memberToken, nickname } = data
    return { code, memberId, memberToken, nickname }
  } catch {
    return null
  }
}

export function saveMembership(membership: RoomMembership | null, store: Store = localStorage): void {
  try {
    if (membership) store.setItem(ROOM_STORAGE_KEY, JSON.stringify(membership))
    else store.removeItem(ROOM_STORAGE_KEY)
  } catch {
    // Storage is full or blocked: the room still works until the page reloads.
  }
}

/** The code in an invite link (`?room=482916`), if it is a valid one. */
export function roomCodeFromUrl(search: string): string | null {
  const code = new URLSearchParams(search).get('room')
  return RoomCode.safeParse(code).success ? code : null
}

/** An invite link to this room, on the current site. */
export function inviteLink(code: string, origin: string): string {
  return `${origin}/?room=${code}`
}
