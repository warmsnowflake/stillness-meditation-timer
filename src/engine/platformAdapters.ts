/**
 * Capacitor-ready Platform Adapters (Wake Lock & Haptics).
 * Automatically re-acquires the Screen Wake Lock when returning to visibility
 * so iOS Safari keeps the screen awake as long as permitted by system settings.
 */

class ScreenWakeAdapter {
  private sentinel: WakeLockSentinel | null = null
  private desired = false
  private boundVisibility = false

  private ensureVisibilityListener(): void {
    if (this.boundVisibility || typeof document === 'undefined') return
    this.boundVisibility = true
    document.addEventListener('visibilitychange', () => {
      if (this.desired && document.visibilityState === 'visible') {
        void this.requestSentinel()
      }
    })
  }

  private async requestSentinel(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return false
    }
    try {
      if (this.sentinel && !this.sentinel.released) return true
      this.sentinel = await navigator.wakeLock.request('screen')
      this.sentinel.addEventListener('release', () => {
        this.sentinel = null
      })
      return true
    } catch {
      return false
    }
  }

  public async acquire(enabled: boolean): Promise<boolean> {
    this.desired = enabled
    if (!enabled) {
      await this.release()
      return false
    }
    this.ensureVisibilityListener()
    return this.requestSentinel()
  }

  public async release(): Promise<void> {
    this.desired = false
    if (!this.sentinel) return
    try {
      await this.sentinel.release()
    } catch {
      // Ignore release errors when tab hidden
    } finally {
      this.sentinel = null
    }
  }
}

export const wakeLockAdapter = new ScreenWakeAdapter()

export function triggerHapticCue(
  enabled: boolean,
  pattern: number | number[] = [35],
): void {
  if (!enabled) return
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern)
    } catch {
      // Unsupported on desktop/iOS Safari WebKit
    }
  }
}
