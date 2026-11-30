import { useRegisterSW } from 'virtual:pwa-register/react'
import type { Status } from '@pomodoro/shared'
import { shouldShowUpdate, UPDATE_CHECK_INTERVAL_MS } from './updateRules'

type UpdatePromptProps = {
  timerStatus: Status
}

/**
 * Registers the service worker, and offers a reload when a new version of the
 * app has been downloaded. The new version only takes over after "Reload".
 */
export function UpdatePrompt({ timerStatus }: UpdatePromptProps) {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return
      // Browsers only look for a new version when a page is opened. An installed
      // app can stay open all day, so check every hour as well.
      setInterval(() => {
        if (!navigator.onLine) return
        registration.update().catch(() => {
          // The network dropped during the check. The next check will try again.
        })
      }, UPDATE_CHECK_INTERVAL_MS)
    },
    // The plugin reloads by itself only for some updates: Workbox treats a version
    // found more than a minute after the page opened (like the hourly check) as
    // "external", and then nothing reloads. reload() below handles every case, so
    // turn the plugin's own reload off to avoid reloading twice.
    onNeedReload() {},
  })

  function reload() {
    // The browser fires "controllerchange" once the new service worker controls
    // this page. Reloading then loads the new version from its cache.
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), {
      once: true,
    })
    // Tells the waiting service worker to take over.
    void updateServiceWorker()
  }

  if (!shouldShowUpdate(needRefresh, timerStatus)) return null

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-4 mx-auto flex max-w-sm items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-lg ring-1 ring-slate-200"
    >
      <p className="flex-1 text-sm text-slate-700">A new version is ready.</p>
      <button
        type="button"
        onClick={() => setNeedRefresh(false)}
        className="rounded-full px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500"
      >
        Later
      </button>
      <button
        type="button"
        onClick={reload}
        className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
      >
        Reload
      </button>
    </div>
  )
}
