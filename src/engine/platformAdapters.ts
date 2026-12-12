/**
 * Capacitor-ready Platform Adapters (Wake Lock & Haptics).
 * When wrapping for the Apple App Store with Capacitor, replace the web
 * implementations inside these adapters with `@capacitor-community/keep-awake`
 * and `@capacitor/haptics` without changing any React UI components.
 */

class ScreenWakeAdapter {
  private sentinel: WakeLockSentinel | null = null

  public async acquire(enabled: boolean): Promise<boolean> {
    if (!enabled) {
      await this.release()
      return false
    }
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return false
    }
    try {
      if (this.sentinel && !this.sentinel.released) return true
      this.sentinel = await navigator.wakeLock.request('screen')
      return true
    } catch {
      return false
    }
  }

  public async release(): Promise<void> {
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
      // Unsupported on desktop/iOS Safari WebKit (works via @capacitor/haptics in native shell)
    }
  }
}
