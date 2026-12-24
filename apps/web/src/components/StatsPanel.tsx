import { STATS_RANGE_DAYS, type StatsRange } from '@pomodoro/shared'
import { useState } from 'react'
import { formatDuration } from '../history/history'
import { toChartBars } from '../stats/chart'
import { useStats } from '../stats/useStats'
import { WeeklyReviewCard } from './WeeklyReviewCard'

type StatsPanelProps = {
  /** Changes each time a focus session is saved, so the chart catches up. */
  refreshKey: number
}

const RANGES: { value: StatsRange; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
]

/** Focus time per day, as a bar chart drawn with plain divs. Only for logged-in users. */
export function StatsPanel({ refreshKey }: StatsPanelProps) {
  const [range, setRange] = useState<StatsRange>('week')
  const { stats, loading, failed } = useStats(range, refreshKey)
  const bars = stats ? toChartBars(stats.days, range) : []

  let summary = 'Loading…'
  if (stats) {
    const { focusSeconds, completedSessions } = stats.totals
    const sessions = `${completedSessions} ${completedSessions === 1 ? 'session' : 'sessions'}`
    summary = `${formatDuration(focusSeconds * 1000)} · ${sessions}`
  } else if (failed) {
    summary = 'Could not load your stats.'
  }

  return (
    <section aria-labelledby="stats-heading" aria-busy={loading} className="w-full max-w-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="stats-heading" className="font-semibold text-slate-800">
          Last {STATS_RANGE_DAYS[range]} days
        </h2>

        {/* aria-pressed: each button says whether it is the chosen one. */}
        <div className="flex rounded-full bg-white/60 p-0.5 text-sm">
          {RANGES.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={range === option.value}
              onClick={() => setRange(option.value)}
              className="rounded-full px-3 py-1 font-medium text-slate-500 aria-pressed:bg-white aria-pressed:text-emerald-700 aria-pressed:shadow-sm focus-visible:outline-2 focus-visible:outline-emerald-700"
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl bg-white/60 px-4 pt-3 pb-2">
        <p className="mb-3 text-sm text-slate-500">
          {summary}
          {stats && failed && <span className="text-amber-700"> · Not up to date</span>}
        </p>

        <ol aria-label="Focus time per day" className="flex h-32 items-stretch gap-1 border-b border-slate-200">
          {bars.map((bar) => (
            <li key={bar.date} title={`${bar.fullLabel}: ${formatDuration(bar.focusSeconds * 1000)}`} className="flex flex-1 items-end">
              <div
                // The height is the only part that is not a fixed class, so it is an inline style.
                style={{ height: `${bar.heightPercent}%` }}
                className={`w-full rounded-t-md transition-[height] duration-500 ${bar.isToday ? 'bg-emerald-600' : 'bg-emerald-300'}`}
              />
              {/* The chart is a picture; this is what screen readers read instead. */}
              <span className="sr-only">
                {bar.fullLabel}
                {bar.isToday ? ' (today)' : ''}: {formatDuration(bar.focusSeconds * 1000)}
              </span>
            </li>
          ))}
        </ol>

        {/* Labels in their own row, hidden from screen readers, which already have the full dates. */}
        <div aria-hidden="true" className="mt-1 flex gap-1 text-center text-[11px] text-slate-400 tabular-nums">
          {bars.map((bar) => (
            <span key={bar.date} className={`flex-1 ${bar.isToday ? 'font-semibold text-emerald-700' : ''}`}>
              {bar.showLabel ? bar.label : ''}
            </span>
          ))}
        </div>
      </div>

      <WeeklyReviewCard />
    </section>
  )
}
