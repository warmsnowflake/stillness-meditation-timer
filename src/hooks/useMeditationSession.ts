import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ambientMusicEngine } from '../engine/ambientMusic'
import { bellEngine } from '../engine/bellSynthesizer'
import { triggerHapticCue, wakeLockAdapter } from '../engine/platformAdapters'
import {
  buildSessionTimeline,
  resolveTimelinePosition,
  type TimelineSnapshot,
} from '../engine/timeline'
import type {
  AppSettings,
  DailySigilItem,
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
  const [sessionSigil, setSessionSigil] = useState<DailySigilItem | null>(null)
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
  const lastSegmentIdRef = useRef<string>('')

  const snapshot: TimelineSnapshot = useMemo(
    () => resolveTimelinePosition(segments, elapsedMs),
    [segments, elapsedMs],
  )

  useEffect(() => {
    bellEngine.setSessionVolume(settings.volume)
  }, [settings.volume])

  // Sync live meditative music switches & volume adjustments during an active session
  useEffect(() => {
    if (status === 'running') {
      ambientMusicEngine.startOrSwitch(
        settings.ambientMusic ?? 'off',
        settings.musicVolume ?? 0.45,
      )
    } else if (status === 'completed' || status === 'idle') {
      if (status === 'completed') {
        ambientMusicEngine.stop()
      }
    }
  }, [status, settings.ambientMusic, settings.musicVolume])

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
        sigilId: sessionSigil?.id,
        sigilIntent: sessionSigil?.intent,
      })
      setLoggedCurrentRun(true)
    },
    [loggedCurrentRun, onRecordSession, effectivePreset, segments, sessionSigil],
  )

  const computeCurrentElapsedMs = useCallback((): number => {
    const wallElapsed =
      accumulatedMsRef.current + (performance.now() - anchorTimeRef.current)
    const audioElapsed = bellEngine.getSessionElapsedMs()

    if (audioElapsed !== null && audioElapsed > 0) {
      // Re-anchor wall clock if screen lock or tab suspension caused >250ms drift
      if (Math.abs(audioElapsed - wallElapsed) > 250) {
        accumulatedMsRef.current = audioElapsed
        anchorTimeRef.current = performance.now()
        return audioElapsed
      }
    }
    return wallElapsed
  }, [])

  const syncElapsedAndCompletion = useCallback(
    (candidateMs?: number) => {
      const totalDurationMs =
        segments.length > 0 ? segments[segments.length - 1].endOffsetMs : 0
      const currentElapsed =
        candidateMs !== undefined ? candidateMs : computeCurrentElapsedMs()

      if (currentElapsed >= totalDurationMs) {
        setElapsedMs(totalDurationMs)
        accumulatedMsRef.current = totalDurationMs
        setStatus('completed')
        setDimmed(false)
        // Note: Do NOT stopSessionTrack() here so the 3x Ending Bell baked at
        // totalDurationMs finishes resonating naturally even if screen was locked!
        void wakeLockAdapter.release()
        return true
      }

      setElapsedMs(currentElapsed)

      const snap = resolveTimelinePosition(segments, currentElapsed)
      if (snap.activeSegment.id !== lastSegmentIdRef.current) {
        lastSegmentIdRef.current = snap.activeSegment.id
        const phaseLabel =
          snap.activeSegment.cycle !== null
            ? `${snap.activeSegment.label} (${snap.activeSegment.cycle}/${snap.activeSegment.totalCycles})`
            : snap.activeSegment.label
        bellEngine.configureMediaSession(
          effectivePreset.name,
          phaseLabel,
          totalDurationMs / 1000,
          currentElapsed / 1000,
          'playing',
        )
      }
      return false
    },
    [segments, computeCurrentElapsedMs, effectivePreset.name],
  )

  useEffect(() => {
    if (status !== 'running') return

    let rafId: number | null = null
    const tickRaf = () => {
      const finished = syncElapsedAndCompletion()
      if (!finished) {
        rafId = requestAnimationFrame(tickRaf)
      }
    }
    rafId = requestAnimationFrame(tickRaf)

    // Backup interval + visibility listener when requestAnimationFrame pauses on screen lock
    const intervalId = window.setInterval(() => {
      syncElapsedAndCompletion()
    }, 1000)

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncElapsedAndCompletion()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [status, syncElapsedAndCompletion])

  useEffect(() => {
    return () => {
      bellEngine.stopSessionTrack()
      ambientMusicEngine.stop()
      void wakeLockAdapter.release()
    }
  }, [])

  const pauseSession = useCallback(() => {
    setStatus((prev) => {
      if (prev !== 'running') return prev
      const current = computeCurrentElapsedMs()
      accumulatedMsRef.current = current
      setElapsedMs(current)
      bellEngine.pauseSessionTrack()
      ambientMusicEngine.pause()
      void wakeLockAdapter.release()
      return 'paused'
    })
  }, [computeCurrentElapsedMs])

  const resumeSession = useCallback(() => {
    setStatus((prev) => {
      if (prev !== 'paused') return prev
      anchorTimeRef.current = performance.now()
      bellEngine.resumeSessionTrack()
      ambientMusicEngine.resume()
      void wakeLockAdapter.acquire(settings.keepAwake)
      return 'running'
    })
  }, [settings.keepAwake])

  const skipSegment = useCallback(() => {
    if (status !== 'running' && status !== 'paused') return
    let nextOffsetMs = snapshot.activeSegment.endOffsetMs

    // During Living Soul pyramid breathwork, Skip jumps cleanly to the next major stage
    const lsMeta = snapshot.activeSegment.livingSoulMeta
    if (lsMeta) {
      const nextStageSeg = segments.find(
        (s) =>
          s.startOffsetMs > snapshot.activeSegment.startOffsetMs &&
          s.livingSoulMeta?.stageKey !== lsMeta.stageKey,
      )
      nextOffsetMs = nextStageSeg
        ? nextStageSeg.startOffsetMs
        : (segments[segments.length - 1]?.endOffsetMs ?? nextOffsetMs)
    }

    accumulatedMsRef.current = nextOffsetMs
    anchorTimeRef.current = performance.now()
    bellEngine.seekSessionTrack(nextOffsetMs / 1000)
    triggerHapticCue(settings.hapticsEnabled, [35])
    setElapsedMs(nextOffsetMs)

    const totalMs = segments[segments.length - 1]?.endOffsetMs ?? 0
    if (nextOffsetMs >= totalMs) {
      ambientMusicEngine.stop()
      setStatus('completed')
      setDimmed(false)
      void wakeLockAdapter.release()
    } else if (status === 'paused') {
      ambientMusicEngine.resume()
      setStatus('running')
      void wakeLockAdapter.acquire(settings.keepAwake)
    }
  }, [status, snapshot, segments, settings.hapticsEnabled, settings.keepAwake])

  const startSession = useCallback(
    (overridePreset?: MeditationPreset, sigil: DailySigilItem | null = null) => {
      const targetPreset = overridePreset ?? preset
      const targetSegments = buildSessionTimeline(targetPreset)

      bellEngine.stopAll()
      accumulatedMsRef.current = 0
      anchorTimeRef.current = performance.now()
      lastSegmentIdRef.current = ''

      bellEngine.startSessionTrack(targetSegments, targetPreset, settings.volume, {
        onTimeUpdate: (audioMs) => {
          const totalMs =
            targetSegments.length > 0
              ? targetSegments[targetSegments.length - 1].endOffsetMs
              : 0
          if (audioMs >= totalMs) {
            ambientMusicEngine.stop()
            setElapsedMs(totalMs)
            accumulatedMsRef.current = totalMs
            setStatus((cur) => (cur === 'running' ? 'completed' : cur))
            setDimmed(false)
          }
        },
        onRemotePlay: () => resumeSession(),
        onRemotePause: () => pauseSession(),
        onRemoteSkip: () => skipSegment(),
      })

      ambientMusicEngine.startOrSwitch(
        settings.ambientMusic ?? 'off',
        settings.musicVolume ?? 0.45,
      )

      triggerHapticCue(settings.hapticsEnabled, [40])
      setSessionPreset(targetPreset)
      setSessionSigil(sigil)
      setElapsedMs(0)
      setDimmed(false)
      setLoggedCurrentRun(false)
      setStatus('running')
      void wakeLockAdapter.acquire(settings.keepAwake)
    },
    [
      preset,
      settings.volume,
      settings.ambientMusic,
      settings.musicVolume,
      settings.hapticsEnabled,
      settings.keepAwake,
      resumeSession,
      pauseSession,
      skipSegment,
    ],
  )

  const finishAndClose = useCallback(
    (savePartial = true, note?: string) => {
      bellEngine.stopAll()
      bellEngine.stopSessionTrack()
      ambientMusicEngine.stop()
      if (savePartial && (status === 'completed' || elapsedMs >= 5_000)) {
        recordRun(elapsedMs, note)
      }
      setStatus('idle')
      setSessionPreset(null)
      setSessionSigil(null)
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
    activeSessionSigil: sessionSigil,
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
