import { useState } from 'react'
import type { UseAuth } from '../auth/useAuth'
import { AccountDialog, type AccountMode } from './AccountDialog'

type AccountButtonProps = {
  auth: UseAuth
}

const LINK =
  'rounded-full px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700'

/**
 * The small account corner: "Log in" when nobody is, the name and "Log out"
 * when someone is. Hidden while loading, and on a site with no API, so the
 * app looks exactly as before until accounts can work.
 */
export function AccountButton({ auth }: AccountButtonProps) {
  const [dialog, setDialog] = useState<AccountMode | null>(null)
  const { state } = auth

  if (state.status !== 'ready') return null

  return (
    <div className="absolute top-4 right-4 flex items-center gap-1">
      {state.user ? (
        <>
          <span className="px-2 text-sm text-slate-600">{state.user.displayName}</span>
          <button type="button" onClick={() => void auth.logOut()} className={`${LINK} text-slate-600 hover:bg-white/70`}>
            Log out
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setDialog('login')} className={`${LINK} text-emerald-700 hover:bg-white/70`}>
          Log in
        </button>
      )}

      {dialog && (
        <AccountDialog
          initialMode={dialog}
          onLogIn={auth.logIn}
          onSignUp={auth.signUp}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}
