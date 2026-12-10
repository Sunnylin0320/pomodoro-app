import { JoinRoomRequest, NICKNAME_MAX_LENGTH, ROOM_CODE_LENGTH, RoomCode } from '@pomodoro/shared'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'

type RoomDialogProps = {
  /** A logged-in user's name, or the last nickname used here. */
  defaultNickname: string
  /** From an invite link: the code is filled in, ready to join. */
  inviteCode?: string
  onCreate: (nickname: string) => Promise<void>
  onJoin: (code: string, nickname: string) => Promise<void>
  /** After success, Escape, or Cancel. */
  onClose: () => void
}

type Busy = 'create' | 'join' | null

/** What the API's room errors mean to the person typing. */
function roomErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.'
  if (error.code === 'ROOM_NOT_FOUND') return 'No open room has this code. Check it, or ask for a new one.'
  if (error.code === 'ROOM_FULL') return 'That room already has two people in it.'
  return error.message
}

/**
 * Start or join a room to focus with someone, in a modal dialog over the
 * timer. One nickname field serves both: create a room, or type a code and join.
 */
export function RoomDialog({ defaultNickname, inviteCode, onCreate, onJoin, onClose }: RoomDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [nickname, setNickname] = useState(defaultNickname)
  const [code, setCode] = useState(inviteCode ?? '')
  const [nicknameError, setNicknameError] = useState('')
  const [codeError, setCodeError] = useState('')
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState<Busy>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  /** The trimmed nickname, or null after showing what is wrong with it. */
  function checkedNickname(): string | null {
    const result = JoinRoomRequest.safeParse({ nickname })
    if (result.success) return result.data.nickname
    setNicknameError(result.error.issues[0]?.message ?? 'Enter a nickname.')
    return null
  }

  async function run(kind: Exclude<Busy, null>, action: () => Promise<void>) {
    setBusy(kind)
    setServerError('')
    try {
      await action()
      dialogRef.current?.close()
    } catch (error) {
      setServerError(roomErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  function handleCreate() {
    if (busy) return
    const name = checkedNickname()
    if (name) void run('create', () => onCreate(name))
  }

  function handleJoin(event: FormEvent<HTMLFormElement>) {
    // Stop the browser's own page reload; React handles the form.
    event.preventDefault()
    if (busy) return
    const name = checkedNickname()
    const codeResult = RoomCode.safeParse(code)
    if (!codeResult.success) setCodeError('Enter the 6-digit room code.')
    if (name && codeResult.success) void run('join', () => onJoin(codeResult.data, name))
  }

  const nicknameNote = nicknameError || undefined

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="room-title"
      className="m-auto w-[min(22rem,calc(100%-3rem))] rounded-3xl bg-white p-0 shadow-xl backdrop:bg-slate-900/30 backdrop:backdrop-blur-sm motion-safe:animate-pop-in"
    >
      {/* noValidate: our own checks and messages, not the browser's popups. */}
      <form noValidate onSubmit={handleJoin} className="flex flex-col gap-4 px-6 pt-7 pb-6">
        <div className="text-center">
          <h2 id="room-title" className="text-2xl font-bold text-slate-800">
            Focus together
          </h2>
          <p className="mt-1 text-sm text-slate-500">Two pandas, one timer. No account needed.</p>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="room-nickname" className="text-sm font-medium text-slate-700">
            Your nickname
          </label>
          <input
            id="room-nickname"
            autoComplete="nickname"
            maxLength={NICKNAME_MAX_LENGTH}
            value={nickname}
            onChange={(event) => {
              setNickname(event.target.value)
              setNicknameError('')
              setServerError('')
            }}
            aria-invalid={nicknameNote ? true : undefined}
            aria-describedby={nicknameNote ? 'room-nickname-note' : undefined}
            className="rounded-xl border border-slate-300 px-3 py-2 text-slate-800 focus-visible:border-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-600 aria-invalid:border-rose-500"
          />
          {nicknameNote && (
            <p id="room-nickname-note" className="text-sm text-rose-600">
              {nicknameNote}
            </p>
          )}
        </div>

        {/* An invite link already says which room, so joining comes first. */}
        {!inviteCode && (
          <>
            <button
              type="button"
              onClick={handleCreate}
              disabled={busy !== null}
              className="rounded-full bg-emerald-600 px-6 py-3 font-semibold text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60"
            >
              {busy === 'create' ? 'Creating room…' : 'Create a room'}
            </button>
            <p className="flex items-center gap-3 text-sm text-slate-400 before:h-px before:flex-1 before:bg-slate-200 after:h-px after:flex-1 after:bg-slate-200">
              or join with a code
            </p>
          </>
        )}

        <div className="flex flex-col gap-1">
          <label htmlFor="room-code" className={inviteCode ? 'text-sm font-medium text-slate-700' : 'sr-only'}>
            Room code
          </label>
          <div className="flex gap-2">
            <input
              id="room-code"
              // A number pad on phones, without the quirks of type="number"
              // (no spinner, and a leading 0 is kept).
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              placeholder="6-digit code"
              maxLength={ROOM_CODE_LENGTH}
              value={code}
              onChange={(event) => {
                // Digits only, so a pasted "482 916" still works.
                setCode(event.target.value.replace(/\D/g, '').slice(0, ROOM_CODE_LENGTH))
                setCodeError('')
                setServerError('')
              }}
              aria-invalid={codeError ? true : undefined}
              aria-describedby={codeError ? 'room-code-note' : undefined}
              className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-center font-mono text-lg tracking-[0.3em] text-slate-800 tabular-nums placeholder:font-sans placeholder:text-base placeholder:tracking-normal focus-visible:border-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-600 aria-invalid:border-rose-500"
            />
            <button
              type="submit"
              disabled={busy !== null}
              className={
                inviteCode
                  ? 'rounded-full bg-emerald-600 px-5 py-2 font-semibold text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60'
                  : 'rounded-full border border-emerald-600 px-5 py-2 font-semibold text-emerald-700 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60'
              }
            >
              {busy === 'join' ? 'Joining…' : 'Join'}
            </button>
          </div>
          {codeError && (
            <p id="room-code-note" className="text-sm text-rose-600">
              {codeError}
            </p>
          )}
        </div>

        {serverError && (
          <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {serverError}
          </p>
        )}

        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          className="self-end rounded text-sm text-slate-500 hover:underline focus-visible:outline-2 focus-visible:outline-slate-500"
        >
          Cancel
        </button>
      </form>
    </dialog>
  )
}
