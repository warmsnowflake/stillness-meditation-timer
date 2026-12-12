import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { bellEngine } from '../engine/bellSynthesizer'
import { triggerHapticCue, wakeLockAdapter } from '../engine/platformAdapters'
import {
  buildSessionTimeline,
  collectDueBells,
  resolveTimelinePosition,
  type TimelineSnapshot,
} from '../engine/timeline'
import type {
  AppSettings,
  BellCue,
  MeditationPreset,
  SessionLogEntry,
} from '../types/timer'

export type SessionStatus = 'idle' | 'running' | 'paused' | 'completed'

interface UseMeditationSessionArgs {
  preset: MeditationPreset
  settings: AppSettings
  onRecordSession: (entry: SessionLogEntry) => void
}

export function useMeditationSession({
  preset,
  settings,
  onRecordSession,
}: UseMeditationSessionArgs) {
  const [sessionPreset, setSessionPreset] = useState<MeditationPreset | null>(null)
  const effectivePreset = sessionPreset ?? preset
  const segments = useMemo(
    () => buildSessionTimeline(effectivePreset),
    [effectivePreset],
  )
  const [status, setStatus] = useState<SessionStatus>('idle')
  const [elapsedMs, setElapsedMs] = useState(0)
  const [dimmed, setDimmed] = useState(false)
  const [loggedCurrentRun, setLoggedCurrentRun] = useState(false)

  const anchorTimeRef = useRef<number>(0)
  const accumulatedMsRef = useRef<number>(0)
  const lastBellCheckMsRef = useRef<number>(-1)
  const rafIdRef = useRef<number | null>(null)

  const snapshot: TimelineSnapshot = useMemo(
    () => resolveTimelinePosition(segments, elapsedMs),
    [segments, elapsedMs],
  )

  const playBells = useCallback(
    (cues: BellCue[]) => {
      if (cues.length === 0) return
      bellEngine.playCueSequence(cues, settings.volume, () =>
        triggerHapticCue(settings.hapticsEnabled, [40]),
      )
    },
    [settings.volume, settings.hapticsEnabled],
  )

  const recordRun = useCallback(
    (actualElapsedMs: number, note?: string) => {
      if (loggedCurrentRun) return
      const practiceSeconds = Math.round(actualElapsedMs / 1000)
      if (practiceSeconds < 3) return
      const snap = resolveTimelinePosition(segments, actualElapsedMs)
      const plannedSeconds = Math.round(snap.totalDurationMs / 1000)
      const completedCycles = snap.isComplete
        ? effectivePreset.repeatCount
        : Math.max(0, (snap.activeSegment.cycle ?? 1) - 1)

      onRecordSession({
        id: `log-${Date.now()}`,
        presetId: effectivePreset.id,
        presetName: effectivePreset.name,
        completedAt: new Date().toISOString(),
        plannedSeconds,
        actualSeconds: Math.min(practiceSeconds, plannedSeconds),
        cyclesCompleted: completedCycles,
        totalCycles: effectivePreset.repeatCount,
        note,
      })
      setLoggedCurrentRun(true)
    },
    [loggedCurrentRun, onRecordSession, effectivePreset, segments],
  )

  useEffect(() => {
    if (status !== 'running') {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
      return
    }

    const tick = () => {
      const now = performance.now()
      const currentElapsed = accumulatedMsRef.current + (now - anchorTimeRef.current)
      const totalDurationMs =
        segments.length > 0 ? segments[segments.length - 1].endOffsetMs : 0

      const dueBells = collectDueBells(
        segments,
        lastBellCheckMsRef.current,
        currentElapsed,
        effectivePreset,
      )
      if (dueBells.length > 0) {
        playBells(dueBells)
      }
      lastBellCheckMsRef.current = currentElapsed

      if (currentElapsed >= totalDurationMs) {
        setElapsedMs(totalDurationMs)
        accumulatedMsRef.current = totalDurationMs
        setStatus('completed')
        setDimmed(false)
        bellEngine.stopKeepAlive()
        void wakeLockAdapter.release()
        return
      }

      setElapsedMs(currentElapsed)
      rafIdRef.current = requestAnimationFrame(tick)
    }

    rafIdRef.current = requestAnimationFrame(tick)
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
    }
  }, [status, segments, effectivePreset, playBells])

  useEffect(() => {
    return () => {
      bellEngine.stopKeepAlive()
      void wakeLockAdapter.release()
    }
  }, [])

  const startSession = useCallback(
    (overridePreset?: MeditationPreset) => {
      const targetPreset = overridePreset ?? preset
      const targetSegments = buildSessionTimeline(targetPreset)
      bellEngine.stopAll()
      bellEngine.unlock(true)

      // Fire t=0 opening bell synchronously inside the iPhone tap gesture!
      const openingBells = collectDueBells(targetSegments, -1, 0, targetPreset)
      if (openingBells.length > 0) {
        playBells(openingBells)
      }

      setSessionPreset(targetPreset)
      accumulatedMsRef.current = 0
      lastBellCheckMsRef.current = 0
      anchorTimeRef.current = performance.now()
      setElapsedMs(0)
      setDimmed(false)
      setLoggedCurrentRun(false)
      setStatus('running')
      void wakeLockAdapter.acquire(settings.keepAwake)
    },
    [preset, settings.keepAwake, playBells],
  )

  const pauseSession = useCallback(() => {
    if (status !== 'running') return
    const now = performance.now()
    accumulatedMsRef.current += now - anchorTimeRef.current
    setElapsedMs(accumulatedMsRef.current)
    setStatus('paused')
    bellEngine.stopKeepAlive()
    void wakeLockAdapter.release()
  }, [status])

  const resumeSession = useCallback(() => {
    if (status !== 'paused') return
    bellEngine.unlock(true)
    anchorTimeRef.current = performance.now()
    setStatus('running')
    void wakeLockAdapter.acquire(settings.keepAwake)
  }, [status, settings.keepAwake])

  const skipSegment = useCallback(() => {
    if (status !== 'running' && status !== 'paused') return
    bellEngine.unlock(true)
    const nextOffsetMs = snapshot.activeSegment.endOffsetMs
    const dueBells = collectDueBells(
      segments,
      lastBellCheckMsRef.current,
      nextOffsetMs,
      effectivePreset,
    )
    if (dueBells.length > 0) {
      playBells(dueBells)
    }
    lastBellCheckMsRef.current = nextOffsetMs
    accumulatedMsRef.current = nextOffsetMs
    anchorTimeRef.current = performance.now()
    setElapsedMs(nextOffsetMs)

    const totalMs = segments[segments.length - 1]?.endOffsetMs ?? 0
    if (nextOffsetMs >= totalMs) {
      setStatus('completed')
      setDimmed(false)
      bellEngine.stopKeepAlive()
      void wakeLockAdapter.release()
    }
  }, [status, snapshot, segments, effectivePreset, playBells])

  const finishAndClose = useCallback(
    (savePartial = true, note?: string) => {
      bellEngine.stopAll()
      bellEngine.stopKeepAlive()
      if (savePartial && (status === 'completed' || elapsedMs >= 10_000)) {
        recordRun(elapsedMs, note)
      }
      setStatus('idle')
      setSessionPreset(null)
      setElapsedMs(0)
      setDimmed(false)
      void wakeLockAdapter.release()
    },
    [status, elapsedMs, recordRun],
  )

  const strikeBellManual = useCallback(() => {
    bellEngine.unlock()
    bellEngine.playCue(effectivePreset.startBell, settings.volume, () =>
      triggerHapticCue(settings.hapticsEnabled, [30]),
    )
  }, [effectivePreset.startBell, settings.volume, settings.hapticsEnabled])

  return {
    activeSessionPreset: effectivePreset,
    segments,
    status,
    snapshot,
    dimmed,
    setDimmed,
    startSession,
    pauseSession,
    resumeSession,
    skipSegment,
    finishAndClose,
    strikeBellManual,
  }
}
