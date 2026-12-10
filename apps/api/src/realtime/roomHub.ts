// What a room does with one WebSocket message, with no WebSocket in sight.
//
// The caller (the room Lambda behind API Gateway, or a local `ws` server in
// development) reads the room's timer, passes it in with the raw message, then
// does what the result says: save and send the new state to every member, or
// send an error back to the sender only. Keeping the transport out makes this
// easy to unit test, and lets both transports share it.

import {
  advanceIfFinished,
  ClientMessage,
  createTimer,
  nextMode,
  pause,
  reset,
  ROOM_MESSAGE_MAX_LENGTH,
  start,
  type TimerAction,
  type TimerState,
} from '@pomodoro/shared'

export type HubResult =
  /**
   * Save `timer` if `changed`, then send the room's state to `to`: everyone,
   * or only the sender when nothing changed that the others need to see.
   */
  | { kind: 'state'; timer: TimerState; changed: boolean; to: 'room' | 'sender' }
  /** Nothing to save or send (a ping). */
  | { kind: 'none' }
  /** Send this back to the sender only. */
  | { kind: 'error'; code: string; message: string }

const ACTIONS: Record<TimerAction, (timer: TimerState, now: number) => TimerState> = {
  start,
  pause,
  reset: (timer) => reset(timer),
  skip: (timer) => createTimer(nextMode(timer.mode)),
}

function invalid(message: string): HubResult {
  return { kind: 'error', code: 'INVALID_MESSAGE', message }
}

/** Reads one raw message and works out the room's next timer state. */
export function handleMessage(timer: TimerState, raw: string, now: number): HubResult {
  if (raw.length > ROOM_MESSAGE_MAX_LENGTH) return invalid('The message is too long.')

  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return invalid('The message is not JSON.')
  }
  const parsed = ClientMessage.safeParse(json)
  if (!parsed.success) return invalid('Unknown message type.')

  const message = parsed.data
  if (message.type === 'ping') return { kind: 'none' }

  // A focus that ended while nobody was looking becomes a break first, so
  // "start" after the bell starts the break, as it would on one device.
  const settled = advanceIfFinished(timer, now)
  const next = message.type === 'sync' ? settled : ACTIONS[message.type](settled, now)
  // The timer functions return the same object when nothing happens (pause
  // while idle), so comparing references says whether there is anything to save.
  // The state is still sent: a client that pressed a button gets an answer.
  const changed = next !== timer
  return { kind: 'state', timer: next, changed, to: changed ? 'room' : 'sender' }
}
