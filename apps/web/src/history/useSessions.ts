import { useCallback, useEffect, useRef, useState } from 'react'
import { fromFocusSession, toCreateRequest } from './convert'
import { type FocusSessionsApi, focusSessionsApi } from './focusSessionsApi'
import { addSession, createSession, mergeSessions, type Session, startOfDay } from './history'
import { addAllToOutbox, addToOutbox, loadOutbox, sendOutbox } from './outbox'
import { loadSessions, saveSessions } from './storage'

export type UseSessions = {
  sessions: Session[]
  /** Sessions that are shown but not saved on the server yet. */
  pendingIds: ReadonlySet<string>
  /** Record a finished focus session. `endedAt` defaults to now. */
  addFocusSession: (task: string, durationMs: number, endedAt?: number) => void
  /** Sessions saved on this device while nobody was logged in. Only counted while someone is. */
  deviceSessionCount: number
  /** Moves this device's sessions into the logged-in user's account. */
  importDeviceSessions: () => void
}

/**
 * Who the history belongs to:
 * - a user id: logged in, so sessions are saved on the server;
 * - null: nobody, so sessions stay on this device;
 * - undefined: not known yet, while the app asks the API.
 */
export type HistoryOwner = string | null | undefined

/** What a logged-in user sees: saved on the server, and still in the outbox. */
type AccountHistory = { userId: string; saved: Session[]; pending: Session[] }

const DAY_MS = 24 * 60 * 60 * 1000
const NO_IDS: ReadonlySet<string> = new Set()

/** The focus history, on this device or on the server, depending on who is logged in. */
export function useSessions(owner: HistoryOwner, api: FocusSessionsApi = focusSessionsApi): UseSessions {
  // This device's own history. Kept while someone is logged in, and shown again after they log out.
  // The function form reads localStorage only once, on the first render.
  const [localSessions, setLocalSessions] = useState<Session[]>(() => loadSessions())
  const [account, setAccount] = useState<AccountHistory | null>(null)
  // Refs, not state: changing them must not re-render, and every call must see the latest value.
  const sending = useRef(false)
  /** A user whose outbox was asked to be sent while a run was in progress. */
  const queued = useRef<string | null>(null)

  useEffect(() => {
    saveSessions(localSessions)
  }, [localSessions])

  /** Sends what waits in the user's outbox, then shows the result. */
  const send = useCallback(
    async (userId: string) => {
      // One run at a time. Asked again meanwhile: remember it, and run once more after this one,
      // because the run in progress may already have read the outbox.
      if (sending.current) {
        queued.current = userId
        return
      }
      sending.current = true
      let next: string | null = userId
      try {
        while (next) {
          const id: string = next
          queued.current = null
          const { sent } = await sendOutbox(id, async (session) => fromFocusSession(await api.save(toCreateRequest(session))))
          // Read the outbox now, not the list sendOutbox ended with: while it was being awaited,
          // a session may have been added, and that list would hide it.
          const pending = loadOutbox(id)
          setAccount((current) =>
            // Ignore the answer if someone else has logged in since.
            current?.userId === id ? { userId: id, saved: mergeSessions(current.saved, sent), pending } : current,
          )
          next = queued.current
        }
      } finally {
        sending.current = false
      }
    },
    [api],
  )

  // When the user changes, start from what waits in their outbox, and forget the
  // previous user's sessions. This is React's way to adjust state when a prop
  // changes: during render, so the screen never shows the old user's list.
  if (owner && account?.userId !== owner) {
    setAccount({ userId: owner, saved: [], pending: loadOutbox(owner) })
  } else if (!owner && account) {
    setAccount(null)
  }

  // When someone logs in (or the app opens logged in): send what is waiting,
  // and fetch today's sessions from the server.
  useEffect(() => {
    if (!owner) return
    const userId = owner

    let cancelled = false
    const now = Date.now()
    api.list(startOfDay(now), now + DAY_MS).then(
      (list) => {
        if (cancelled) return
        setAccount((current) =>
          current?.userId === userId ? { ...current, saved: mergeSessions(list.map(fromFocusSession), current.saved) } : current,
        )
      },
      // Offline: show what is in the outbox, and try again next time.
      () => {},
    )
    void send(userId)

    // Back online: send what waited.
    const retry = () => void send(userId)
    window.addEventListener('online', retry)
    return () => {
      cancelled = true
      window.removeEventListener('online', retry)
    }
  }, [owner, api, send])

  function addFocusSession(task: string, durationMs: number, endedAt = Date.now()) {
    // Create the id and timestamp here, not inside the updater, so the updater stays pure.
    // The id comes from the browser, so sending the session twice saves it once.
    const session = createSession(crypto.randomUUID(), task, endedAt, durationMs)

    if (!owner) {
      setLocalSessions((current) => addSession(current, session))
      return
    }
    const userId = owner
    // Into the outbox first, so it survives a closed tab, then shown at once (optimistic UI).
    addToOutbox(userId, session)
    setAccount((current) =>
      current?.userId === userId ? { ...current, pending: [...current.pending, session] } : current,
    )
    void send(userId)
  }

  function importDeviceSessions() {
    if (!owner) return
    const userId = owner
    // Into the outbox, which already knows how to send, retry, and never save one twice.
    // If that cannot be stored, keep them on the device rather than lose them.
    if (!addAllToOutbox(userId, localSessions)) return
    // Only now take them off the device. If the app closed in between, they would be in
    // both places, and importing again adds nothing: the outbox and the server skip known ids.
    setLocalSessions([])
    const pending = loadOutbox(userId)
    setAccount((current) => (current?.userId === userId ? { ...current, pending } : current))
    void send(userId)
  }

  const actions = { addFocusSession, importDeviceSessions }

  if (owner === null) return { sessions: localSessions, pendingIds: NO_IDS, deviceSessionCount: 0, ...actions }
  // Not known yet: show nothing rather than this device's history, which may not be theirs.
  if (owner === undefined || account?.userId !== owner) {
    return { sessions: [], pendingIds: NO_IDS, deviceSessionCount: 0, ...actions }
  }

  return {
    sessions: mergeSessions(account.saved, account.pending),
    pendingIds: new Set(account.pending.map((session) => session.id)),
    deviceSessionCount: localSessions.length,
    ...actions,
  }
}
