import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import type { Session } from './history'
import { addAllToOutbox, addToOutbox, isWorthRetrying, loadOutbox, sendOutbox } from './outbox'
import type { KeyValueStore } from './storage'

/** An in-memory stand-in for localStorage. */
function fakeStore(): KeyValueStore {
  const data = new Map<string, string>()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
  }
}

const session = (id: string): Session => ({ id, task: `Task ${id}`, endedAt: 1_000, durationMs: 1_500_000 })
const failWith = (status: number) => new ApiError(status, 'FAILED', 'failed')

/** A store with sessions a, b and c waiting for Sunny. */
function outboxWithThree() {
  const store = fakeStore()
  for (const id of ['a', 'b', 'c']) addToOutbox('sunny', session(id), store)
  return store
}

describe('the outbox', () => {
  it('keeps a separate list for each user', () => {
    const store = fakeStore()
    addToOutbox('sunny', session('a'), store)

    expect(loadOutbox('sunny', store)).toEqual([session('a')])
    expect(loadOutbox('someone-else', store)).toEqual([])
  })
})

describe('addAllToOutbox', () => {
  it('adds several sessions after the ones already waiting', () => {
    const store = fakeStore()
    addToOutbox('sunny', session('a'), store)

    expect(addAllToOutbox('sunny', [session('b'), session('c')], store)).toBe(true)
    expect(loadOutbox('sunny', store).map((s) => s.id)).toEqual(['a', 'b', 'c'])
  })

  it('does not add a session twice, so importing again is harmless', () => {
    const store = fakeStore()
    addAllToOutbox('sunny', [session('a'), session('b')], store)
    addAllToOutbox('sunny', [session('a'), session('b')], store)

    expect(loadOutbox('sunny', store).map((s) => s.id)).toEqual(['a', 'b'])
  })
})

describe('sendOutbox', () => {
  it('sends everything, oldest first, and empties the outbox', async () => {
    const store = outboxWithThree()
    const save = vi.fn(async (s: Session) => s)

    const result = await sendOutbox('sunny', save, store)

    expect(save.mock.calls.map(([s]) => s.id)).toEqual(['a', 'b', 'c'])
    expect(result).toEqual({ sent: [session('a'), session('b'), session('c')], pending: [] })
    expect(loadOutbox('sunny', store)).toEqual([])
  })

  it('stops when offline, and keeps the rest for next time', async () => {
    const store = outboxWithThree()
    const save = vi.fn(async (s: Session) => {
      if (s.id === 'b') throw failWith(0)
      return s
    })

    const result = await sendOutbox('sunny', save, store)

    // c is not even tried: the connection is gone.
    expect(save).toHaveBeenCalledTimes(2)
    expect(result.sent).toEqual([session('a')])
    expect(result.pending).toEqual([session('b'), session('c')])
  })

  it('drops a session the server will never accept, so it does not block the rest', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const store = outboxWithThree()
    const save = async (s: Session) => {
      if (s.id === 'b') throw failWith(400)
      return s
    }

    const result = await sendOutbox('sunny', save, store)

    expect(result).toEqual({ sent: [session('a'), session('c')], pending: [] })
  })

  it('also sends a session that arrives while it is sending', async () => {
    const store = fakeStore()
    addToOutbox('sunny', session('a'), store)
    const save = async (s: Session) => {
      if (s.id === 'a') addToOutbox('sunny', session('b'), store)
      return s
    }

    const result = await sendOutbox('sunny', save, store)

    expect(result.sent.map((s) => s.id)).toEqual(['a', 'b'])
  })

  it('has nothing to do when the outbox is empty', async () => {
    const save = vi.fn()

    expect(await sendOutbox('sunny', save, fakeStore())).toEqual({ sent: [], pending: [] })
    expect(save).not.toHaveBeenCalled()
  })
})

describe('isWorthRetrying', () => {
  it.each([0, 401, 408, 429, 500, 503])('retries after %i', (status) => {
    expect(isWorthRetrying(failWith(status))).toBe(true)
  })

  it.each([400, 403, 409])('gives up after %i', (status) => {
    expect(isWorthRetrying(failWith(status))).toBe(false)
  })
})
