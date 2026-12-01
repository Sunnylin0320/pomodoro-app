// Pure logic for the stats bar chart: how tall each bar is and what it says.
// The bars themselves are plain divs, sized with CSS, so no chart library is needed.

import type { StatsDay, StatsRange } from '@pomodoro/shared'

export type ChartBar = {
  date: string
  focusSeconds: number
  /** 0 to 100: the share of the busiest day. */
  heightPercent: number
  /** Under the bar: "Mon" for a week, "1" for a month. */
  label: string
  /** Whether to print the label. A month has too many bars to label them all. */
  showLabel: boolean
  /** For screen readers and the tooltip: "Mon 1 Dec". */
  fullLabel: string
  isToday: boolean
}

/** A day with some focus is always at least this tall, so it never looks like zero. */
export const MIN_VISIBLE_PERCENT = 4
/** In a month, every 5th bar has a label, counted back from today. */
const MONTH_LABEL_EVERY = 5

// The dates are calendar days (YYYY-MM-DD) with no time zone. Reading and
// writing them in UTC keeps them from moving to the day before or after.
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

function utcDate(date: string): Date {
  return new Date(`${date}T00:00:00Z`)
}

/**
 * One bar per day, oldest first. The API sends every day in the range, ending
 * today in the user's time zone, so the last day is today.
 */
export function toChartBars(days: readonly StatsDay[], range: StatsRange): ChartBar[] {
  const busiest = Math.max(0, ...days.map((day) => day.focusSeconds))
  const last = days.length - 1

  return days.map((day, index) => {
    const date = utcDate(day.date)
    const share = busiest === 0 ? 0 : (day.focusSeconds / busiest) * 100
    return {
      date: day.date,
      focusSeconds: day.focusSeconds,
      heightPercent: day.focusSeconds === 0 ? 0 : Math.max(MIN_VISIBLE_PERCENT, Math.round(share)),
      label: range === 'week' ? weekday.format(date) : String(date.getUTCDate()),
      showLabel: range === 'week' || (last - index) % MONTH_LABEL_EVERY === 0,
      fullLabel: fullDate.format(date).replace(',', ''),
      isToday: index === last,
    }
  })
}
