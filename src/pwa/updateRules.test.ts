import { describe, expect, it } from 'vitest'
import { shouldShowUpdate } from './updateRules'

describe('shouldShowUpdate', () => {
  it('shows the prompt when a new version is waiting and the timer is idle', () => {
    expect(shouldShowUpdate(true, 'idle')).toBe(true)
  })

  it('waits while a session is running or paused, because a reload would reset it', () => {
    expect(shouldShowUpdate(true, 'running')).toBe(false)
    expect(shouldShowUpdate(true, 'paused')).toBe(false)
  })

  it('shows nothing when there is no new version', () => {
    expect(shouldShowUpdate(false, 'idle')).toBe(false)
    expect(shouldShowUpdate(false, 'running')).toBe(false)
  })
})
