type ImportPromptProps = {
  /** Focus sessions saved on this device while nobody was logged in. */
  count: number
  onImport: () => void
  onDismiss: () => void
}

/**
 * Offered after logging in, when this device has sessions from before. It asks
 * instead of moving them by itself, because a shared phone or laptop may hold
 * someone else's sessions.
 */
export function ImportPrompt({ count, onImport, onDismiss }: ImportPromptProps) {
  const sessions = `${count} focus ${count === 1 ? 'session' : 'sessions'}`

  return (
    <section
      aria-labelledby="import-heading"
      className="flex w-full max-w-sm flex-col gap-3 rounded-2xl bg-white px-5 py-4 shadow-sm ring-1 ring-emerald-100"
    >
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="text-2xl">
          🐼
        </span>
        <div>
          <h2 id="import-heading" className="font-semibold text-slate-800">
            Add your earlier sessions?
          </h2>
          <p className="text-sm text-slate-600">
            This device has {sessions} from before you logged in. Add them to your account to keep them and see them in
            your stats.
          </p>
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-full px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500"
        >
          Not now
        </button>
        <button
          type="button"
          onClick={onImport}
          className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          Add to my account
        </button>
      </div>
    </section>
  )
}
