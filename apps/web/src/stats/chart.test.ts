import { daysEndingOn, type StatsDay } from '@pomodoro/shared'
import { describe, expect, it } from 'vitest'
import { MIN_VISIBLE_PERCENT, toChartBars } from './chart'

/** Days ending on Tuesday 1 December 2026, with the given focus minutes. */
function days(minutes: number[]): StatsDay[] {
  return daysEndingOn('2026-12-01', minutes.length).map((date, index) => ({
    date,
    focusSeconds: minutes[index] * 60,
    completedSessions: 0,
  }))
}

describe('toChartBars', () => {
  it('makes the busiest day full height and the rest a share of it', () => {
    const bars = toChartBars(days([0, 25, 50, 100, 75, 0, 50]), 'week')

    expect(bars.map((bar) => bar.heightPercent)).toEqual([0, 25, 50, 100, 75, 0, 50])
  })

  it('keeps a short day visible', () => {
    const [short] = toChartBars(days([1, 600]), 'week')

    expect(short.heightPercent).toBe(MIN_VISIBLE_PERCENT)
  })

  it('draws nothing, without dividing by zero, when there was no focus', () => {
    expect(toChartBars(days([0, 0, 0]), 'week').map((bar) => bar.heightPercent)).toEqual([0, 0, 0])
  })

  it('labels a week by weekday, and marks the last day as today', () => {
    const bars = toChartBars(days([0, 0, 0, 0, 0, 0, 0]), 'week')

    expect(bars.map((bar) => bar.label)).toEqual(['Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue'])
    expect(bars.every((bar) => bar.showLabel)).toBe(true)
    expect(bars.map((bar) => bar.isToday)).toEqual([false, false, false, false, false, false, true])
  })

  it('labels a month by date, every 5th day back from today', () => {
    const bars = toChartBars(days(Array<number>(30).fill(0)), 'month')

    expect(bars.filter((bar) => bar.showLabel).map((bar) => bar.label)).toEqual(['6', '11', '16', '21', '26', '1'])
  })

  it('gives each bar a full date for screen readers', () => {
    const [today] = toChartBars(days([0]), 'week')

    expect(today.fullLabel).toBe('Tue 1 Dec')
  })
})
