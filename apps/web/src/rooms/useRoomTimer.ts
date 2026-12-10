import { createTimer, type Mode, type RoomView, type TimerAction } from '@pomodoro/shared'
import { useEffect, useRef, useState } from 'react'
import type { UseTimer } from '../timer/useTimer'
import { msUntilEnd, roomTimerView } from './roomClock'

/** How often the screen refreshes while the timer runs, as in useTimer. */
const TICK_MS = 250
const WAITING = createTimer('focus')

export type UseRoomTimerOptions = {
  /** The room as last heard from the server; null until it answers. */
  room: RoomView | null
  /** How far the server's clock is ahead of this device's. */
  offsetMs: number
  /** Sends an action to the room. False when the socket is not open. */
  send: (action: TimerAction) => boolean
  /** Called once when a running session reaches zero, on each device in the room. */
  onFinish?: (finishedMode: Mode) => void
}

/**
 * The room's timer, in the same shape as useTimer, so the controls, the
 * panda and the finish card work the same alone or together.
 *
 * The buttons only send: the server applies the action and tells both
 * devices, and the screen changes when that answer arrives (about a tenth of
 * a second). Guessing the result first could show two different timers.
 *
 * The end of a session needs no message: both devices know the same endsAt,
 * so each one chimes and saves its own focus session on time, even while its
 * socket is reconnecting.
 */
export function useRoomTimer({ room, offsetMs, send, onFinish }: UseRoomTimerOptions): UseTimer {
  const timer = room?.timer ?? WAITING
  const [now, setNow] = useState(() => Date.now())
  const serverTime = now + offsetMs

  const onFinishRef = useRef(onFinish)
  useEffect(() => {
    onFinishRef.current = onFinish
  })

  // The endsAt already chimed for. A small change in the clock offset sets the
  // timeout again, and it must not chime twice for one session.
  const finishedEndsAt = useRef<number | null>(null)

  const isRunning = timer.status === 'running'
  const { endsAt, mode } = timer

  // Refresh the screen while running.
  useEffect(() => {
    if (!isRunning) return
    const id = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(id)
  }, [isRunning])

  // Chime and record exactly when the session ends. A new endsAt (the
  // partner paused, reset or skipped) cancels the old timeout.
  useEffect(() => {
    if (endsAt === null) return
    const wait = msUntilEnd({ mode, status: 'running', endsAt, remainingMs: 0 }, Date.now() + offsetMs)
    if (wait === null) return
    const id = setTimeout(() => {
      setNow(Date.now())
      if (finishedEndsAt.current === endsAt) return
      finishedEndsAt.current = endsAt
      onFinishRef.current?.(mode)
    }, wait)
    return () => clearTimeout(id)
  }, [endsAt, mode, offsetMs])

  function act(action: TimerAction) {
    setNow(Date.now())
    send(action)
  }

  return {
    ...roomTimerView(timer, serverTime),
    now,
    start: () => act('start'),
    pause: () => act('pause'),
    reset: () => act('reset'),
    skip: () => act('skip'),
  }
}
