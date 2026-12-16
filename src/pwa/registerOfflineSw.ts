export interface OfflineRuntimeStatus {
  isOnline: boolean
  swReady: boolean
  storagePersisted: boolean
}

type StatusListener = (status: OfflineRuntimeStatus) => void

let currentStatus: OfflineRuntimeStatus = {
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  swReady: false,
  storagePersisted: false,
}

const listeners = new Set<StatusListener>()

function notify() {
  for (const listener of listeners) {
    listener(currentStatus)
  }
}

function patchStatus(partial: Partial<OfflineRuntimeStatus>) {
  currentStatus = { ...currentStatus, ...partial }
  notify()
}

export function getOfflineRuntimeStatus(): OfflineRuntimeStatus {
  return currentStatus
}

export function subscribeOfflineStatus(listener: StatusListener): () => void {
  listeners.add(listener)
  listener(currentStatus)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * Requests durable browser storage (protects localStorage + offline cache
 * against automatic eviction) and registers ./sw.js for Airplane-Mode use.
 */
export async function initOfflineCapabilities(): Promise<void> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return

  window.addEventListener('online', () => patchStatus({ isOnline: true }))
  window.addEventListener('offline', () => patchStatus({ isOnline: false }))

  // 1. Request persistent storage from browser / OS
  try {
    if (navigator.storage?.persist) {
      const already = await navigator.storage.persisted?.()
      const granted = already || (await navigator.storage.persist())
      patchStatus({ storagePersisted: Boolean(granted) })
    }
  } catch {
    // Non-fatal in private browsing or restricted contexts
  }

  // 2. Register offline Service Worker in production builds
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

  try {
    const registration = await navigator.serviceWorker.register('./sw.js', {
      scope: './',
    })

    if (registration.active) {
      patchStatus({ swReady: true })
    }

    navigator.serviceWorker.ready
      .then(() => patchStatus({ swReady: true }))
      .catch(() => {})

    // Silently check for app updates whenever network reconnects or app returns to foreground
    const checkForUpdates = () => {
      if (navigator.onLine) {
        registration.update().catch(() => {})
      }
    }
    window.addEventListener('online', checkForUpdates)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkForUpdates()
      }
    })
  } catch {
    // Service worker registration skipped (e.g. file:// or unsupported webview)
  }
}
