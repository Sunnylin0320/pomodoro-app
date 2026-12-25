import { useEffect, useRef } from 'react'
import { DURATIONS_MS } from '@pomodoro/shared'

type HelpDialogProps = {
  /** "Got it", or the Escape key. */
  onClose: () => void
}

const MINUTE_MS = 60_000
const focusMinutes = DURATIONS_MS.focus / MINUTE_MS
const breakMinutes = DURATIONS_MS.break / MINUTE_MS

// One line per part of the app, in the order they appear on the page.
const TOPICS = [
  {
    icon: '⏱️',
    title: 'Timer',
    text: `Focus for ${focusMinutes} minutes, then take a ${breakMinutes}-minute break. Type a task first if you like: it is saved with the session.`,
  },
  {
    icon: '📊',
    title: 'Your stats',
    text: 'Log in to keep your history on every device and to see your last 7 days or 30 days.',
  },
  {
    icon: '👥',
    title: 'Focus together',
    text: 'Start a room and share its 6-digit code. You both see one timer and each other’s panda.',
  },
  {
    icon: '✨',
    title: 'Weekly review',
    text: 'Claude (AI) reads the totals of your last 7 days and writes a short review. You get one new review every 7 days.',
  },
  {
    icon: '📱',
    title: 'Install',
    text: 'Add Panda Pomodoro to your home screen to use it like an app, even offline.',
  },
] as const

/**
 * "How it works": a short guide to the app, as a modal dialog.
 * Uses the browser's own <dialog>, like the "time is up" card.
 */
export function HelpDialog({ onClose }: HelpDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    closeRef.current?.focus()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="help-title"
      className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-3xl bg-white p-0 shadow-xl backdrop:bg-slate-900/30 backdrop:backdrop-blur-sm motion-safe:animate-pop-in"
    >
      <div className="flex flex-col gap-4 px-6 pt-6 pb-5">
        <div className="flex items-center gap-3">
          <img src="/favicon.svg" alt="" className="size-10" />
          <h2 id="help-title" className="text-xl font-bold text-slate-800">
            How it works
          </h2>
        </div>

        <ul className="flex flex-col gap-3">
          {TOPICS.map((topic) => (
            <li key={topic.title} className="flex gap-3">
              <span aria-hidden="true" className="text-xl leading-6">
                {topic.icon}
              </span>
              <p className="text-sm text-slate-600">
                <span className="font-semibold text-slate-800">{topic.title}.</span> {topic.text}
              </p>
            </li>
          ))}
        </ul>

        <button
          ref={closeRef}
          type="button"
          onClick={() => dialogRef.current?.close()}
          className="self-end rounded-full bg-emerald-600 px-6 py-2 font-semibold text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          Got it
        </button>
      </div>
    </dialog>
  )
}
