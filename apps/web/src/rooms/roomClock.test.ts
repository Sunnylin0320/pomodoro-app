import { createTimer, DURATIONS_MS, start } from '@pomodoro/shared'
import { describe, expect, it } from 'vitest'
import { clockOffset, msUntilEnd, roomTimerView } from './roomClock'

const MINUTE = 60_000

describe('clockOffset', () => {
  it('is how far the server clock is ahead of this device', () => {
    expect(clockOffset(10_000, 4_000)).toBe(6_000)
    expect(clockOffset(4_000, 10_000)).toBe(-6_000)
  })
})

describe('roomTimerView', () => {
  const running = start(createTimer('focus'), 0) // ends at 25 minutes, server time

  it('counts down against server time', () => {
    expect(roomTimerView(running, 10 * MINUTE)).toMatchObject({
      mode: 'focus',
      status: 'running',
      remainingMs: 15 * MINUTE,
    })
  })

  it('shows the same time on two devices whose clocks disagree', () => {
    // Device A's clock is right; device B's is 5 seconds fast.
    const serverNow = 10 * MINUTE
    const offsetA = clockOffset(serverNow, serverNow)
    const offsetB = clockOffset(serverNow, serverNow + 5000)
    const later = 3000 // both look 3 seconds later, each by its own clock

    const onA = roomTimerView(running, serverNow + later + offsetA)
    const onB = roomTimerView(running, serverNow + 5000 + later + offsetB)

    expect(onA.remainingMs).toBe(onB.remainingMs)
  })

  it('shows the break, waiting to start, once the focus session is over', () => {
    expect(roomTimerView(running, 30 * MINUTE)).toMatchObject({
      mode: 'break',
      status: 'idle',
      remainingMs: DURATIONS_MS.break,
      progress: 0,
    })
  })
})

describe('msUntilEnd', () => {
  it('is the time left on a running timer, never below zero', () => {
    const running = start(createTimer('focus'), 0)
    expect(msUntilEnd(running, 20 * MINUTE)).toBe(5 * MINUTE)
    expect(msUntilEnd(running, 40 * MINUTE)).toBe(0)
  })

  it('is null when nothing is running', () => {
    expect(msUntilEnd(createTimer('focus'), 0)).toBeNull()
  })
})
