import { LoginRequest, SignupRequest } from '@pomodoro/shared'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { type FieldErrors, fieldErrors } from '../auth/formErrors'

export type AccountMode = 'login' | 'signup'

type AccountDialogProps = {
  initialMode: AccountMode
  onLogIn: (input: LoginRequest) => Promise<unknown>
  onSignUp: (input: SignupRequest) => Promise<unknown>
  /** After success, Escape, or Cancel. */
  onClose: () => void
}

const TEXT = {
  login: { title: 'Log in', submit: 'Log in', busy: 'Logging in…', switchTo: 'signup', switchLabel: 'New here? Sign up' },
  signup: { title: 'Sign up', submit: 'Create account', busy: 'Creating account…', switchTo: 'login', switchLabel: 'Have an account? Log in' },
} as const

/**
 * Log in or sign up, in a modal dialog over the timer, so a running session
 * keeps counting down. The fields are checked with the same Zod schemas the
 * API uses, so the form and the server never disagree about what is valid.
 */
export function AccountDialog({ initialMode, onLogIn, onSignUp, onClose }: AccountDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [mode, setMode] = useState<AccountMode>(initialMode)
  const [values, setValues] = useState({ email: '', password: '', displayName: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  /** A problem from the server, such as a wrong password. */
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  function update(field: keyof typeof values, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    // The user is fixing it: stop showing the old message for this field.
    setErrors((current) => ({ ...current, [field]: undefined }))
    setServerError('')
  }

  function switchMode() {
    setMode(TEXT[mode].switchTo)
    setErrors({})
    setServerError('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Stop the browser's own page reload; React handles the form.
    event.preventDefault()
    if (busy) return

    const checked =
      mode === 'login'
        ? LoginRequest.safeParse({ email: values.email, password: values.password })
        : SignupRequest.safeParse(values)
    if (!checked.success) {
      setErrors(fieldErrors(checked.error))
      return
    }

    setBusy(true)
    try {
      if (mode === 'login') await onLogIn(checked.data as LoginRequest)
      else await onSignUp(checked.data as SignupRequest)
      dialogRef.current?.close()
    } catch (error) {
      setServerError(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const text = TEXT[mode]

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="account-title"
      className="m-auto w-[min(22rem,calc(100%-3rem))] rounded-3xl bg-white p-0 shadow-xl backdrop:bg-slate-900/30 backdrop:backdrop-blur-sm motion-safe:animate-pop-in"
    >
      {/* noValidate: our own checks and messages, not the browser's popups. */}
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4 px-6 pt-7 pb-6">
        <h2 id="account-title" className="text-center text-2xl font-bold text-slate-800">
          {text.title}
        </h2>

        {mode === 'signup' && (
          <Field
            id="displayName"
            label="Name"
            autoComplete="nickname"
            value={values.displayName}
            error={errors.displayName}
            onChange={(value) => update('displayName', value)}
          />
        )}
        <Field
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          value={values.email}
          error={errors.email}
          onChange={(value) => update('email', value)}
        />
        <Field
          id="password"
          label="Password"
          type="password"
          // Lets password managers fill in a saved password, or suggest a new one.
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          hint={mode === 'signup' ? 'At least 8 characters.' : undefined}
          value={values.password}
          error={errors.password}
          onChange={(value) => update('password', value)}
        />

        {serverError && (
          <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {serverError}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="rounded-full bg-emerald-600 px-6 py-3 font-semibold text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60"
        >
          {busy ? text.busy : text.submit}
        </button>

        <div className="flex justify-between text-sm">
          <button
            type="button"
            onClick={switchMode}
            className="rounded font-medium text-emerald-700 hover:underline focus-visible:outline-2 focus-visible:outline-emerald-700"
          >
            {text.switchLabel}
          </button>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="rounded text-slate-500 hover:underline focus-visible:outline-2 focus-visible:outline-slate-500"
          >
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  )
}

type FieldProps = {
  id: string
  label: string
  type?: 'text' | 'email' | 'password'
  autoComplete: string
  hint?: string
  value: string
  error?: string
  onChange: (value: string) => void
}

/** A labelled input with its hint or error underneath, linked for screen readers. */
function Field({ id, label, type = 'text', autoComplete, hint, value, error, onChange }: FieldProps) {
  const noteId = `${id}-note`
  const note = error ?? hint

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={id}
        type={type}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? noteId : undefined}
        className="rounded-xl border border-slate-300 px-3 py-2 text-slate-800 focus-visible:border-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-600 aria-invalid:border-rose-500"
      />
      {note && (
        <p id={noteId} className={error ? 'text-sm text-rose-600' : 'text-sm text-slate-500'}>
          {note}
        </p>
      )}
    </div>
  )
}
