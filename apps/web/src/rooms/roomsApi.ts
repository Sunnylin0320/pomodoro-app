// The duo mode room calls. No login needed: creating or joining a room gives a
// member token, and the token goes with every later call about that room.

import type { JoinedRoom, RoomView, WsTicket } from '@pomodoro/shared'
import { apiRequest } from '../api/client'

type RoomBody<T> = { room: T }

/** The room calls, around an API client (the real one, or a fake in tests). */
export function createRoomsApi(request = apiRequest) {
  return {
    async create(nickname: string): Promise<JoinedRoom> {
      return (await request<RoomBody<JoinedRoom>>('/api/rooms', { method: 'POST', body: { nickname } })).room
    },

    async join(code: string, nickname: string): Promise<JoinedRoom> {
      const path = `/api/rooms/${encodeURIComponent(code)}/join`
      return (await request<RoomBody<JoinedRoom>>(path, { method: 'POST', body: { nickname } })).room
    },

    /** The room as it is now. 404 means it has closed (or the token is not a member's). */
    async get(code: string, memberToken: string): Promise<RoomView> {
      const path = `/api/rooms/${encodeURIComponent(code)}`
      return (await request<RoomBody<RoomView>>(path, { headers: { Authorization: `Bearer ${memberToken}` } })).room
    },

    /** A one-time ticket to open the room's WebSocket, good for a minute. */
    async ticket(code: string, memberToken: string): Promise<WsTicket> {
      const path = `/api/rooms/${encodeURIComponent(code)}/ws-ticket`
      return request<WsTicket>(path, { method: 'POST', headers: { Authorization: `Bearer ${memberToken}` } })
    },
  }
}

export type RoomsApi = ReturnType<typeof createRoomsApi>

export const roomsApi = createRoomsApi()
