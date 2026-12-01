import type { LoginRequest, PublicUser, SignupRequest } from '@pomodoro/shared'
import { useEffect, useState } from 'react'
import { type AuthApi, authApi, type AuthState, loadAuthState } from './authApi'

export type UseAuth = {
  state: AuthState
  /** Throw an ApiError on failure, so a form can show the message. */
  signUp: (input: SignupRequest) => Promise<PublicUser>
  logIn: (input: LoginRequest) => Promise<PublicUser>
  logOut: () => Promise<void>
}

/**
 * Who is logged in, for the whole app. Asks the API once when the app opens:
 * the session cookie survives a reload, so a returning user is still logged in.
 */
export function useAuth(api: AuthApi = authApi): UseAuth {
  const [state, setState] = useState<AuthState>({ status: 'loading' })

  useEffect(() => {
    // If the component goes away before the answer comes, ignore the answer.
    let cancelled = false
    void loadAuthState(api).then((loaded) => {
      if (!cancelled) setState(loaded)
    })
    return () => {
      cancelled = true
    }
  }, [api])

  async function signUp(input: SignupRequest) {
    const user = await api.signUp(input)
    setState({ status: 'ready', user })
    return user
  }

  async function logIn(input: LoginRequest) {
    const user = await api.logIn(input)
    setState({ status: 'ready', user })
    return user
  }

  async function logOut() {
    await api.logOut()
    setState({ status: 'ready', user: null })
  }

  return { state, signUp, logIn, logOut }
}
