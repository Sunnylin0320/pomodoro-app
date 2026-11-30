import { describe, expect, it } from 'vitest'
import { getFinishMessage } from './finishMessage'

describe('getFinishMessage', () => {
  it('names the task and the session length when focus ends', () => {
    expect(getFinishMessage('focus', 'Write the README')).toEqual({
      emoji: '🍔',
      title: 'Focus done!',
      body: 'Write the README · 25m',
      startLabel: 'Start break',
    })
  })

  it('still has something to say when there is no task name', () => {
    expect(getFinishMessage('focus', '').body).toBe('25m of focus. Nice work.')
    expect(getFinishMessage('focus', '   ').body).toBe('25m of focus. Nice work.')
  })

  it('invites the user back to focus when a break ends', () => {
    const message = getFinishMessage('break', 'Write the README')
    expect(message.title).toBe('Break is over')
    expect(message.startLabel).toBe('Start focus')
  })
})
