import type { RoomView } from '@pomodoro/shared'
import { useState } from 'react'
import type { SocketStatus } from '../rooms/roomSocket'
import { inviteLink, type RoomMembership } from '../rooms/roomStorage'

type RoomBarProps = {
  membership: RoomMembership
  /** Null until the server has answered. */
  room: RoomView | null
  socketStatus: SocketStatus
  onLeave: () => void
}

const SMALL_BUTTON =
  'rounded-full border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500'

/** The room this device is in: its code, who is in it, and a way to invite or leave. */
export function RoomBar({ membership, room, socketStatus, onLeave }: RoomBarProps) {
  const [copied, setCopied] = useState(false)
  const members = room?.members ?? []
  const waiting = room !== null && members.length < 2

  async function copyInvite() {
    const link = inviteLink(membership.code, window.location.origin)
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // No clipboard (an old browser, or not allowed): show the link to copy by hand.
      window.prompt('Copy this invite link:', link)
    }
  }

  function leave() {
    // The room takes two people and then nobody else, so leaving is for good.
    if (window.confirm('Leave this room? You cannot come back to it.')) onLeave()
  }

  return (
    <section
      aria-label="Your room"
      className="flex w-full max-w-sm flex-col gap-3 rounded-3xl bg-white/70 px-5 py-4 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          Room{' '}
          <span className="font-mono text-lg font-semibold tracking-widest text-slate-800 tabular-nums">
            {membership.code}
          </span>
          {socketStatus !== 'open' && (
            // aria-live: a screen reader hears when the connection drops or comes back.
            <span aria-live="polite" className="ml-2 text-xs text-amber-700">
              {socketStatus === 'connecting' ? 'Connecting…' : 'Reconnecting…'}
            </span>
          )}
        </p>
        <button type="button" onClick={() => void copyInvite()} className={SMALL_BUTTON}>
          {/* aria-live: a screen reader hears that the copy worked. */}
          <span aria-live="polite">{copied ? 'Copied!' : 'Copy invite link'}</span>
        </button>
      </div>

      <div className="flex items-center justify-between gap-2">
        <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-700">
          {members.map((member) => (
            <li key={member.id} className="flex items-center gap-1.5">
              {/* A dot, and words for screen readers: color alone says nothing to them. */}
              <span
                aria-hidden="true"
                className={`size-2 rounded-full ${member.online ? 'bg-emerald-500' : 'bg-slate-300'}`}
              />
              {member.nickname}
              {member.id === membership.memberId ? (
                <span className="text-slate-400">(you)</span>
              ) : (
                !member.online && <span className="text-slate-400">(away)</span>
              )}
              <span className="sr-only">{member.online ? ', online' : ', away'}</span>
            </li>
          ))}
          {waiting && <li className="text-slate-400">Waiting for your partner…</li>}
          {room === null && <li className="text-slate-400">Loading the room…</li>}
        </ul>
        <button type="button" onClick={leave} className={`${SMALL_BUTTON} text-slate-500`}>
          Leave
        </button>
      </div>
    </section>
  )
}
