import { useEffect, useRef, useState } from 'react'
import { AccountButton } from './components/AccountButton'
import { AppHeader } from './components/AppHeader'
import type { AccountMode } from './components/AccountDialog'
import { FinishCard } from './components/FinishCard'
import { ImportPrompt } from './components/ImportPrompt'
import { RoomBar } from './components/RoomBar'
import { RoomDialog } from './components/RoomDialog'
import { StatsPanel } from './components/StatsPanel'
import { StatsTeaser } from './components/StatsTeaser'
import { TaskInput } from './components/TaskInput'
import { TimerControls } from './components/TimerControls'
import { TodayHistory } from './components/TodayHistory'
import { getFinishMessage } from './finish/finishMessage'
import { getTodaySessions } from './history/history'
import { useSessions } from './history/useSessions'
import { useAuth } from './auth/useAuth'
import { roomCodeFromUrl } from './rooms/roomStorage'
import { useRoom } from './rooms/useRoom'
import { useRoomTimer } from './rooms/useRoomTimer'
import { UpdatePrompt } from './pwa/UpdatePrompt'
import { PandaScene } from './scene/PandaScene'
import { ScenePreview, type ScenePreviewState } from './scene/ScenePreview'
import { playChime, unlockAudio } from './sound/chime'
import { getDocumentTitle } from './timer/title'
import { loadTask, loadTimer, restoreTimer, saveTask } from './timer/timerStorage'
import { DURATIONS_MS, type Mode } from '@pomodoro/shared'
import { useTimer } from './timer/useTimer'

function App() {
  // Where the last visit left off. Read once, when the app opens.
  const [restored] = useState(() => restoreTimer(loadTimer(), Date.now()))
  const [task, setTask] = useState(loadTask)
  useEffect(() => {
    saveTask(task)
  }, [task])

  const auth = useAuth()
  // Which account dialog is open, if any. Here, so both the account corner and the hint under Today can open it.
  const [accountDialog, setAccountDialog] = useState<AccountMode | null>(null)
  // While the app is still asking who is logged in, the owner is not known yet (undefined).
  const owner = auth.state.status === 'loading' ? undefined : auth.state.status === 'ready' ? (auth.state.user?.id ?? null) : null
  const { sessions, pendingIds, addFocusSession, deviceSessionCount, importDeviceSessions } = useSessions(owner)
  const room = useRoom()
  // An invite link (?room=482916) opens the room dialog with the code filled in,
  // unless this device is already in a room.
  const [inviteCode] = useState(() => roomCodeFromUrl(window.location.search))
  const [roomDialogOpen, setRoomDialogOpen] = useState(() => inviteCode !== null && room.membership === null)
  useEffect(() => {
    // Take the code out of the address bar, so a reload does not ask again.
    if (inviteCode) window.history.replaceState(null, '', window.location.pathname)
  }, [inviteCode])

  // "Not now" hides the offer until the app opens again.
  const [importDismissed, setImportDismissed] = useState(false)
  // Goes up each time a session reaches the server, so the stats ask again.
  const savedCount = sessions.length - pendingIds.size
  // The session that just ended, shown on the "time is up" card until the user moves on.
  // A session that ran out while the app was closed gets its card too, just without the chime:
  // browsers only play sound after a click.
  const [finished, setFinished] = useState<{ mode: Mode; task: string } | null>(() =>
    restored.finished ? { mode: restored.finished.mode, task } : null,
  )

  // ...and is recorded at its real end time, once the app knows whose history it goes into.
  // The ref makes sure that happens once, even though this effect runs again.
  const awayRecorded = useRef(false)
  useEffect(() => {
    const away = restored.finished
    if (!away || away.mode !== 'focus' || owner === undefined || awayRecorded.current) return
    awayRecorded.current = true
    addFocusSession(task, DURATIONS_MS.focus, away.endedAt)
  }, [restored, owner, task, addFocusSession])

  function handleFinish(finishedMode: Mode) {
    playChime(finishedMode)
    setFinished({ mode: finishedMode, task })
    // Only finished focus sessions go into the history. The task name is kept for the next one.
    if (finishedMode === 'focus') addFocusSession(task, DURATIONS_MS.focus)
  }

  // Two timers: your own, and the room's. Both hooks always run (React needs
  // the same hooks on every render); the screen shows the room's while in one.
  const solo = useTimer({ initial: restored.timer, onFinish: handleFinish })
  const roomTimer = useRoomTimer({ room: room.room, offsetMs: room.offsetMs, send: room.send, onFinish: handleFinish })
  const inRoom = room.membership !== null
  const timer = inRoom ? roomTimer : solo

  // Your own timer waits while you are in a room, so it does not chime in the
  // middle of a shared session. It is still there, paused, after leaving.
  const soloRunning = solo.status === 'running'
  const pauseSolo = solo.pause
  useEffect(() => {
    if (inRoom && soloRunning) pauseSolo()
  }, [inRoom, soloRunning, pauseSolo])

  // Show the countdown in the browser tab. Only touches the page when the text changes.
  const title = getDocumentTitle(timer.mode, timer.status, timer.remainingMs)
  useEffect(() => {
    document.title = title
  }, [title])

  function handleStart() {
    // Browsers only allow sound after a click, so get audio ready now for the chime later.
    unlockAudio()
    timer.start()
    // Starting the next session, from the card or the timer, puts the card away.
    setFinished(null)
  }

  const [preview, setPreview] = useState<ScenePreviewState>({
    enabled: false,
    mode: 'focus',
    progress: 0,
  })

  // In development, the preview panel can take over the scene.
  const isPreviewing = import.meta.env.DEV && preview.enabled
  // Your partner's panda appears once they have joined, faded while they are away.
  const partnerMember = room.membership ? room.room?.members.find((m) => m.id !== room.membership?.memberId) : undefined
  const partner = partnerMember ? (partnerMember.online ? 'online' : 'away') : undefined

  const scene = isPreviewing
    ? { mode: preview.mode, status: 'running' as const, progress: preview.progress }
    : { mode: timer.mode, status: timer.status, progress: timer.progress }

  return (
    // pt-20 leaves room for the header. On a phone everything is one column;
    // from `lg` up, the timer sits on the left and the day's stats on the right.
    <main className="relative flex min-h-dvh flex-col items-center justify-center gap-8 bg-emerald-50 px-6 pt-20 pb-10 lg:flex-row lg:items-start lg:gap-16 lg:pt-24">
      <AppHeader account={<AccountButton auth={auth} dialog={accountDialog} onDialogChange={setAccountDialog} />} />

      <div className="flex w-full max-w-sm flex-col items-center gap-8">
        <div className="w-full max-w-sm overflow-hidden rounded-3xl shadow-md">
          <PandaScene mode={scene.mode} status={scene.status} progress={scene.progress} partner={partner} />
        </div>

        {/* The task name belongs to focus sessions, so breaks don't ask for one.
            It can still be typed or changed while a focus session runs. */}
        {timer.mode === 'focus' ? (
          <TaskInput value={task} onChange={setTask} />
        ) : (
          // Same size as the input, so nothing below jumps when it swaps.
          <p className="w-full max-w-sm rounded-full border border-transparent px-5 py-3 text-center text-slate-500">
            Enjoy your break 🍔
          </p>
        )}

        <TimerControls
          mode={timer.mode}
          status={timer.status}
          remainingMs={timer.remainingMs}
          onStart={handleStart}
          onPause={timer.pause}
          onReset={timer.reset}
          onSkip={timer.skip}
          disabled={inRoom && room.socketStatus !== 'open'}
        />

        {/* Rooms need the API, like accounts: hidden on a site without one. */}
        {auth.state.status === 'ready' &&
          (room.membership ? (
            <RoomBar membership={room.membership} room={room.room} socketStatus={room.socketStatus} onLeave={room.leave} />
          ) : (
            <button
              type="button"
              onClick={() => setRoomDialogOpen(true)}
              className="rounded-full px-4 py-2 font-medium text-emerald-700 hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              👥 Focus together
            </button>
          ))}
      </div>

      {roomDialogOpen && (
        <RoomDialog
          defaultNickname={(auth.state.status === 'ready' && auth.state.user?.displayName) || ''}
          inviteCode={inviteCode ?? undefined}
          onCreate={room.create}
          onJoin={room.join}
          onClose={() => setRoomDialogOpen(false)}
        />
      )}

      {/* sticky: on a wide screen the stats stay in view while the page scrolls. */}
      <div className="flex w-full max-w-sm flex-col items-center gap-8 lg:sticky lg:top-24">
        {deviceSessionCount > 0 && !importDismissed && (
          <ImportPrompt count={deviceSessionCount} onImport={importDeviceSessions} onDismiss={() => setImportDismissed(true)} />
        )}

        <TodayHistory
          sessions={getTodaySessions(sessions, timer.now)}
          pendingIds={pendingIds}
          // Only when logging in is possible and nobody is: the sessions then live on this device only.
          onLogIn={auth.state.status === 'ready' && !auth.state.user ? () => setAccountDialog('login') : undefined}
        />

        {/* key: a different user gets a fresh panel, with none of the previous user's numbers. */}
        {owner && <StatsPanel key={owner} refreshKey={savedCount} />}
        {auth.state.status === 'ready' && !auth.state.user && <StatsTeaser onLogIn={() => setAccountDialog('login')} />}
      </div>

      {import.meta.env.DEV && <ScenePreview value={preview} onChange={setPreview} />}

      <UpdatePrompt timerStatus={timer.status} />

      {finished && (
        <FinishCard
          message={getFinishMessage(finished.mode, finished.task)}
          onStart={handleStart}
          onClose={() => setFinished(null)}
        />
      )}
    </main>
  )
}

export default App
