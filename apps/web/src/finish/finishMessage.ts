import { formatDuration } from '../history/history'
import { DURATIONS_MS, type Mode } from '@pomodoro/shared'

/** What the "time is up" card says. */
export type FinishMessage = {
  emoji: string
  title: string
  body: string
  /** The button that starts the next session. */
  startLabel: string
}

/** The card for the mode that just finished. `task` is the task name at that moment. */
export function getFinishMessage(finishedMode: Mode, task: string): FinishMessage {
  if (finishedMode === 'break') {
    return {
      emoji: '☀️',
      title: 'Break is over',
      body: 'The panda is awake. Ready for another round?',
      startLabel: 'Start focus',
    }
  }

  const name = task.trim()
  const duration = formatDuration(DURATIONS_MS.focus)
  return {
    emoji: '🍔',
    title: 'Focus done!',
    body: name ? `${name} · ${duration}` : `${duration} of focus. Nice work.`,
    startLabel: 'Start break',
  }
}
