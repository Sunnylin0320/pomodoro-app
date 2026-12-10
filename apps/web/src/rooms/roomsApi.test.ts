import { describe, expect, it } from 'vitest'
import { createRoomsApi } from './roomsApi'

/** A fake API client that remembers the calls and answers with `room`. */
function fakeRequest() {
  const calls: { path: string; options: unknown }[] = []
  const request = async <T>(path: string, options: unknown = {}): Promise<T> => {
    calls.push({ path, options })
    return { room: { code: '482916' } } as T
  }
  return { calls, api: createRoomsApi(request) }
}

describe('createRoomsApi', () => {
  it('creates a room with a nickname', async () => {
    const { calls, api } = fakeRequest()

    expect(await api.create('Sunny')).toEqual({ code: '482916' })
    expect(calls).toEqual([{ path: '/api/rooms', options: { method: 'POST', body: { nickname: 'Sunny' } } }])
  })

  it('joins by code', async () => {
    const { calls, api } = fakeRequest()

    await api.join('482916', 'Bear')

    expect(calls[0]).toEqual({ path: '/api/rooms/482916/join', options: { method: 'POST', body: { nickname: 'Bear' } } })
  })

  it('reads a room with the member token', async () => {
    const { calls, api } = fakeRequest()

    await api.get('482916', 'secret')

    expect(calls[0]).toEqual({ path: '/api/rooms/482916', options: { headers: { Authorization: 'Bearer secret' } } })
  })
})
