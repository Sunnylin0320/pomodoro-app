import { useEffect, useRef } from 'react'
import type { FinishMessage } from '../finish/finishMessage'

type FinishCardProps = {
  message: FinishMessage
  /** Starts the next session. */
  onStart: () => void
  /** "Not yet", or the Escape key. */
  onClose: () => void
}

/**
 * The "time is up" card, shown as a modal dialog.
 *
 * It uses the browser's own <dialog>: showModal() puts it above the page, makes
 * the rest of the page unreachable by mouse and keyboard, and closes it on Escape.
 */
export function FinishCard({ message, onStart, onClose }: FinishCardProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const startRef = useRef<HTMLButtonElement>(null)

  // Open as a modal as soon as the card appears, with the start button ready for Enter.
  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    startRef.current?.focus()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      // Fires on Escape too, so the parent can forget the card.
      onClose={onClose}
      aria-labelledby="finish-title"
      aria-describedby="finish-body"
      className="m-auto w-[min(22rem,calc(100%-3rem))] rounded-3xl bg-white p-0 shadow-xl backdrop:bg-slate-900/30 backdrop:backdrop-blur-sm motion-safe:animate-pop-in"
    >
      <div className="flex flex-col items-center gap-2 px-6 pt-8 pb-6 text-center">
        <div className="relative mb-2">
          <div className="flex size-20 items-center justify-center rounded-full bg-emerald-50">
            <img src="/favicon.svg" alt="" className="size-14" />
          </div>
          <span aria-hidden="true" className="absolute -right-2 -bottom-1 text-3xl">
            {message.emoji}
          </span>
        </div>

        <h2 id="finish-title" className="text-2xl font-bold text-slate-800">
          {message.title}
        </h2>
        <p id="finish-body" className="text-slate-600">
          {message.body}
        </p>

        <div className="mt-4 flex w-full flex-col gap-2">
          <button
            ref={startRef}
            type="button"
            onClick={onStart}
            className="rounded-full bg-emerald-600 px-6 py-3 font-semibold text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            {message.startLabel}
          </button>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="rounded-full px-6 py-2 font-medium text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500"
          >
            Not yet
          </button>
        </div>
      </div>
    </dialog>
  )
}
