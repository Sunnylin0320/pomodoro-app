import { useState, type ReactNode } from 'react'
import { HelpDialog } from './HelpDialog'

type AppHeaderProps = {
  /** The account corner (Log in, or the name and Log out). */
  account: ReactNode
}

/** The bar across the top: the app's name on the left, help and the account on the right. */
export function AppHeader({ account }: AppHeaderProps) {
  const [helpOpen, setHelpOpen] = useState(false)

  return (
    <header className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 px-4 py-3">
      {/* shrink-0 keeps each side on one line on a phone. Not whitespace-nowrap:
          that would also reach the dialogs that open from here. */}
      <div className="flex shrink-0 items-center gap-2">
        <img src="/favicon.svg" alt="" className="size-8" />
        <span className="font-bold text-slate-800">Panda Pomodoro</span>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          className="rounded-full px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          Help
        </button>
        {account}
      </div>

      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
    </header>
  )
}
