import type { WeeklySummaryResponse } from '@pomodoro/shared'
import { useState } from 'react'
import { type AiSummaryApi, aiSummaryApi, reviewErrorMessage, reviewPeriodLabel } from '../stats/aiSummaryApi'

/** One status at a time, so the card can never be loading and failed at once. */
type ReviewState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; response: WeeklySummaryResponse }
  | { status: 'error'; message: string }

type WeeklyReviewCardProps = {
  api?: AiSummaryApi
}

/**
 * The AI weekly review. Asked for only when the button is pressed, so opening
 * the stats never costs a call to Claude.
 */
export function WeeklyReviewCard({ api = aiSummaryApi }: WeeklyReviewCardProps) {
  const [state, setState] = useState<ReviewState>({ status: 'idle' })

  async function load() {
    setState({ status: 'loading' })
    try {
      setState({ status: 'done', response: await api.getWeekly() })
    } catch (error) {
      setState({ status: 'error', message: reviewErrorMessage(error) })
    }
  }

  const buttonLabel = { idle: 'Weekly review', loading: 'Writing…', done: 'Try again', error: 'Try again' }[state.status]
  // Once a review is shown, the same one comes back for 7 days, so the button
  // goes away. After an empty week it stays, for after the next Pomodoro.
  const showButton = !(state.status === 'done' && state.response.summary)

  return (
    <section aria-labelledby="review-heading" aria-busy={state.status === 'loading'} className="mt-6">
      {/* The same heading row as "Today" and "Last 7 days", so the three read as one set. */}
      <div className="mb-3 flex items-center justify-between">
        <h3 id="review-heading" className="flex items-center gap-2 font-semibold text-slate-800">
          <span aria-hidden="true">✨</span>
          Weekly review
          <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800">AI</span>
        </h3>
        {state.status === 'done' && state.response.summary && (
          <span className="text-sm text-slate-500">{reviewPeriodLabel(state.response.weekStart)}</span>
        )}
      </div>

      <div className="rounded-2xl bg-white/60 px-4 py-3">
        {/* Read out by screen readers when it changes: loading, the review, or the error. */}
        <div aria-live="polite">
          {state.status === 'idle' && <p className="text-sm text-slate-500">A short AI review of your last 7 days.</p>}

          {state.status === 'loading' && <p className="text-sm text-slate-500">Writing your review…</p>}

          {state.status === 'error' && <p className="text-sm text-amber-700">{state.message}</p>}

          {state.status === 'done' && state.response.summary === null && (
            <p className="text-sm text-slate-500">No focus in the last 7 days yet. Finish a Pomodoro, then try again.</p>
          )}

          {state.status === 'done' && state.response.summary && (
            <article className="text-sm text-slate-700">
              <p className="font-semibold text-slate-800">{state.response.summary.headline}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {/* The list never changes order, and two highlights could read the same. */}
                {state.response.summary.highlights.map((highlight, index) => (
                  <li key={index}>{highlight}</li>
                ))}
              </ul>
              <p className="mt-2">
                <span className="font-medium text-emerald-700">Next week: </span>
                {state.response.summary.suggestion}
              </p>
              {/* Say plainly that this text was written by AI. */}
              <p className="mt-2 text-xs text-slate-400">Written by Claude (AI)</p>
            </article>
          )}
        </div>

        {showButton && (
          <button
            type="button"
            onClick={load}
            disabled={state.status === 'loading'}
            className="mt-2 rounded-full bg-emerald-600 px-4 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            {buttonLabel}
          </button>
        )}
      </div>
    </section>
  )
}
