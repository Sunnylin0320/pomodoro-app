import type { StatsRange, StatsResponse } from '@pomodoro/shared'
import { useEffect, useState } from 'react'
import { type StatsApi, statsApi } from './statsApi'

export type UseStats = {
  /** The latest stats for this range, kept on screen while newer ones load. */
  stats: StatsResponse | null
  loading: boolean
  /** The latest request failed, for example while offline. */
  failed: boolean
}

/** The answer to one request, and which request it answers. */
type Result = { request: string; stats: StatsResponse | null; failed: boolean }

/**
 * The logged-in user's stats. Asks again when the range changes or when
 * `refreshKey` does, which the app changes each time a session is saved.
 */
export function useStats(range: StatsRange, refreshKey: number, api: StatsApi = statsApi): UseStats {
  const [result, setResult] = useState<Result | null>(null)
  // Names the request this render needs. "Loading" is not stored: it is
  // worked out from whether the latest answer is for this request.
  const request = `${range}:${refreshKey}`

  useEffect(() => {
    let cancelled = false
    api.get(range).then(
      (stats) => {
        if (!cancelled) setResult({ request, stats, failed: false })
      },
      // Keep showing what we had, and say the update failed.
      () => {
        if (!cancelled) setResult((current) => ({ request, stats: current?.stats ?? null, failed: true }))
      },
    )
    // An answer that arrives after the range changed again is ignored.
    return () => {
      cancelled = true
    }
  }, [api, range, request])

  // Never show a week's numbers under "Month", or the other way round.
  const stats = result?.stats?.range === range ? result.stats : null
  return {
    stats,
    loading: result?.request !== request,
    failed: result?.request === request && result.failed,
  }
}
