import { describe, expect, it } from 'vitest'
import {
  inviteLink,
  loadMembership,
  ROOM_STORAGE_KEY,
  type RoomMembership,
  roomCodeFromUrl,
  saveMembership,
} from './roomStorage'

function fakeStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    data,
  }
}

const sunny: RoomMembership = { code: '482916', memberId: 'm1', memberToken: 'secret', nickname: 'Sunny' }

describe('membership storage', () => {
  it('saves, loads, and forgets a membership', () => {
    const store = fakeStore()

    saveMembership(sunny, store)
    expect(loadMembership(store)).toEqual(sunny)

    saveMembership(null, store)
    expect(loadMembership(store)).toBeNull()
    expect(store.data.has(ROOM_STORAGE_KEY)).toBe(false)
  })

  it.each([
    ['nothing saved', undefined],
    ['not JSON', '{oops'],
    ['a bad code', JSON.stringify({ ...sunny, code: '12ab' })],
    ['no token', JSON.stringify({ ...sunny, memberToken: '' })],
    ['an array', '[]'],
  ])('treats %s as "not in a room"', (_, raw) => {
    const store = fakeStore(raw === undefined ? {} : { [ROOM_STORAGE_KEY]: raw })

    expect(loadMembership(store)).toBeNull()
  })

  it('keeps only the known fields', () => {
    const store = fakeStore({ [ROOM_STORAGE_KEY]: JSON.stringify({ ...sunny, extra: 'x' }) })

    expect(loadMembership(store)).toEqual(sunny)
  })

  it('does not crash when storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
      removeItem: () => {
        throw new Error('blocked')
      },
    }

    expect(loadMembership(blocked)).toBeNull()
    expect(() => saveMembership(sunny, blocked)).not.toThrow()
  })
})

describe('invite links', () => {
  it('reads a valid code from ?room=, and nothing else', () => {
    expect(roomCodeFromUrl('?room=482916')).toBe('482916')
    expect(roomCodeFromUrl('?room=48291')).toBeNull()
    expect(roomCodeFromUrl('?room=abcdef')).toBeNull()
    expect(roomCodeFromUrl('')).toBeNull()
  })

  it('builds a link on the current site', () => {
    expect(inviteLink('482916', 'https://example.com')).toBe('https://example.com/?room=482916')
  })
})
