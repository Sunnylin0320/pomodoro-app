import { createTimer, DURATIONS_MS, pause, start } from '@pomodoro/shared'
import { describe, expect, it } from 'vitest'
import { handleMessage } from './roomHub.ts'

const MINUTE = 60_000
const send = (type: string) => JSON.stringify({ type })

describe('handleMessage', () => {
  it('starts the timer: everyone gets the same end time', () => {
    const result = handleMessage(createTimer('focus'), send('start'), 1000)

    expect(result).toEqual({
      kind: 'state',
      changed: true,
      to: 'room',
      timer: { mode: 'focus', status: 'running', remainingMs: DURATIONS_MS.focus, endsAt: 1000 + DURATIONS_MS.focus },
    })
  })

  it('pauses with the time left, and resumes from it', () => {
    const running = start(createTimer('focus'), 0)

    const paused = handleMessage(running, send('pause'), 10 * MINUTE)
    expect(paused).toMatchObject({ kind: 'state', timer: { status: 'paused', remainingMs: 15 * MINUTE } })

    if (paused.kind !== 'state') throw new Error('expected a state')
    const resumed = handleMessage(paused.timer, send('start'), 20 * MINUTE)
    expect(resumed).toMatchObject({ timer: { status: 'running', endsAt: 35 * MINUTE } })
  })

  it('resets to the full time of the same mode', () => {
    const running = start(createTimer('break'), 0)

    expect(handleMessage(running, send('reset'), MINUTE)).toMatchObject({ timer: createTimer('break') })
  })

  it('skips to the next mode, idle', () => {
    const running = start(createTimer('focus'), 0)

    expect(handleMessage(running, send('skip'), MINUTE)).toMatchObject({ timer: createTimer('break') })
  })

  it('treats a focus that ended while nobody looked as a break, so start starts the break', () => {
    const running = start(createTimer('focus'), 0)

    const result = handleMessage(running, send('start'), 40 * MINUTE)

    expect(result).toMatchObject({
      changed: true,
      timer: { mode: 'break', status: 'running', endsAt: 40 * MINUTE + DURATIONS_MS.break },
    })
  })

  it('still answers, with nothing to save, when an action changes nothing', () => {
    const idle = createTimer('focus')

    expect(handleMessage(idle, send('pause'), 0)).toEqual({ kind: 'state', timer: idle, changed: false, to: 'sender' })
  })

  it('saves a timer that only finished, even if the action itself does nothing', () => {
    const running = start(createTimer('focus'), 0)

    expect(handleMessage(running, send('pause'), 30 * MINUTE)).toMatchObject({
      changed: true,
      timer: createTimer('break'),
    })
  })

  it('does nothing for a ping', () => {
    expect(handleMessage(pause(start(createTimer(), 0), MINUTE), send('ping'), 0)).toEqual({ kind: 'none' })
  })

  it.each([
    ['not JSON', 'start'],
    ['an unknown type', send('explode')],
    ['no type', '{}'],
    ['a JSON array', '[]'],
    ['too long', JSON.stringify({ type: 'start', padding: 'x'.repeat(2000) })],
  ])('answers the sender with an error for %s', (_, raw) => {
    expect(handleMessage(createTimer(), raw, 0)).toMatchObject({ kind: 'error', code: 'INVALID_MESSAGE' })
  })
})

describe('sync', () => {
  it('answers with the state, saving only a timer that finished meanwhile', () => {
    const idle = createTimer('focus')
    const running = start(createTimer('focus'), 0)

    expect(handleMessage(idle, send('sync'), 0)).toEqual({ kind: 'state', timer: idle, changed: false, to: 'sender' })
    expect(handleMessage(running, send('sync'), 30 * MINUTE)).toMatchObject({
      changed: true,
      to: 'room',
      timer: createTimer('break'),
    })
  })
})
