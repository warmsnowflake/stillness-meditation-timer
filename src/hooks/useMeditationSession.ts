import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ambientMusicEngine } from '../engine/ambientMusic'
import { bellEngine, type SessionMediaCallbacks } from '../engine/bellSynthesizer'
import { triggerHapticCue, wakeLockAdapter } from '../engine/platformAdapters'
import {
  buildSessionTimeline,
  computeTotalSessionSeconds,
  DEFAULT_CONTINUOUS_HORIZON_SEC,
  resolveTimelinePosition,
  type TimelineSnapshot,
} from '../engine/timeline'
import type {
  AppSettings,
  DailySigilItem,
  MeditationPreset,
  SessionLogEntry,
} from '../types/timer'

/**
 * Session lifecycle:
 * - 'idle': setup screen
 * - 'running': active countdown / breathwork
 * - 'paused': temporarily paused
 * - 'lingering': scheduled countdown reached 00:00 (ending bell rang), nature soundscape
 *   continues playing uninterrupted until the user manually presses Stop!
 * - 'completed': user pressed Stop -> music stopped -> journal reflection prompt before/on Mindful Log
 */
export type SessionStatus =
  | 'idle'
  | 'running'
  | 'paused'
  | 'lingering'
  | 'completed'

interface UseMeditationSessionArgs {
  preset: MeditationPreset
  settings: AppSettings
  onRecordSession: (entry: SessionLogEntry) => void
  onNavigateToJournal?: () => void
}

export function useMeditationSession({
  preset,
  settings,
  onRecordSession,
  onNavigateToJournal,
}: UseMeditationSessionArgs) {
  const [sessionPreset, setSessionPreset] = useState<MeditationPreset | null>(
    null,
  )
  const [sessionSigil, setSessionSigil] = useState<DailySigilItem | null>(null)
  const [continuousHorizonSec, setContinuousHorizonSec] = useState<number>(
    DEFAULT_CONTINUOUS_HORIZON_SEC,
  )
  const effectivePreset = sessionPreset ?? preset
  const isContinuousActive = Boolean(
    effectivePreset.continuousRepeat ||
      effectivePreset.livingSoul?.continuousLoops,
  )

  const segments = useMemo(
    () =>
      buildSessionTimeline(effectivePreset, {
        continuousHorizonSeconds: continuousHorizonSec,
      }),
    [effectivePreset, continuousHorizonSec],
  )
  const [status, setStatus] = useState<SessionStatus>('idle')
  const [elapsedMs, setElapsedMs] = useState(0)
  const [dimmed, setDimmed] = useState(false)
  const [loggedCurrentRun, setLoggedCurrentRun] = useState(false)

  const anchorTimeRef = useRef<number>(0)
  const accumulatedMsRef = useRef<number>(0)
  const lastSegmentIdRef = useRef<string>('')
  const statusRef = useRef<SessionStatus>('idle')

  useEffect(() => {
    statusRef.current = status
  }, [status])

  const snapshot: TimelineSnapshot = useMemo(
    () => resolveTimelinePosition(segments, elapsedMs),
    [segments, elapsedMs],
  )

  /** Extra seconds spent resting in stillness with music after the scheduled timer reached 00:00 */
  const lingeringOvertimeSeconds = useMemo(() => {
    if (status !== 'lingering') return 0
    return Math.max(0, (elapsedMs - snapshot.totalDurationMs) / 1000)
  }, [status, elapsedMs, snapshot.totalDurationMs])

  useEffect(() => {
    bellEngine.setSessionVolume(settings.volume)
  }, [settings.volume])

  // Keep nature soundscape playing across BOTH 'running' AND 'lingering' (post-timer stillness)!
  // Music ONLY stops when the user manually presses Stop (entering 'completed' / 'idle') or pauses.
  useEffect(() => {
    if (status === 'running' || status === 'lingering') {
      ambientMusicEngine.startOrSwitch(
        settings.ambientMusic ?? 'off',
        settings.musicVolume ?? 0.45,
      )
    } else if (status === 'paused') {
      ambientMusicEngine.pause()
    } else {
      ambientMusicEngine.stop()
    }
  }, [status, settings.ambientMusic, settings.musicVolume])

  const recordRun = useCallback(
    (actualElapsedMs: number, note?: string) => {
      if (loggedCurrentRun) return
      const practiceSeconds = Math.round(actualElapsedMs / 1000)
      if (practiceSeconds < 3) return
      const snap = resolveTimelinePosition(segments, actualElapsedMs)
      const plannedSeconds = Math.max(
        1,
        Math.round(computeTotalSessionSeconds(effectivePreset)),
      )
      const completedCycles = snap.isComplete
        ? Math.max(
            effectivePreset.repeatCount,
            snap.activeSegment.cycle ?? effectivePreset.repeatCount,
          )
        : Math.max(0, (snap.activeSegment.cycle ?? 1) - 1)

      onRecordSession({
        id: `log-${Date.now()}`,
        presetId: effectivePreset.id,
        presetName: effectivePreset.name,
        completedAt: new Date().toISOString(),
        plannedSeconds,
        actualSeconds: practiceSeconds,
        cyclesCompleted: completedCycles,
        totalCycles: Math.max(effectivePreset.repeatCount, completedCycles),
        note,
        sigilId: sessionSigil?.id,
        sigilIntent: sessionSigil?.intent,
      })
      setLoggedCurrentRun(true)
    },
    [
      loggedCurrentRun,
      onRecordSession,
      effectivePreset,
      segments,
      sessionSigil,
    ],
  )

  const computeCurrentElapsedMs = useCallback((): number => {
    const wallElapsed =
      accumulatedMsRef.current + (performance.now() - anchorTimeRef.current)
    const totalDurationMs =
      segments.length > 0 ? segments[segments.length - 1].endOffsetMs : 0
    const audioElapsed = bellEngine.getSessionElapsedMs()

    // Only sync to bell audio track while inside scheduled timeline; during 'lingering'
    // overtime after totalDurationMs, let wallElapsed continue counting peacefully.
    if (
      audioElapsed !== null &&
      audioElapsed > 0 &&
      wallElapsed < totalDurationMs - 150
    ) {
      if (Math.abs(audioElapsed - wallElapsed) > 250) {
        accumulatedMsRef.current = audioElapsed
        anchorTimeRef.current = performance.now()
        return audioElapsed
      }
    }
    return wallElapsed
  }, [segments])

  const syncElapsedAndCompletion = useCallback(
    (candidateMs?: number) => {
      const totalDurationMs =
        segments.length > 0 ? segments[segments.length - 1].endOffsetMs : 0
      const currentElapsed =
        candidateMs !== undefined ? candidateMs : computeCurrentElapsedMs()

      // Auto-extend continuous horizon if approaching within 5 minutes of current horizon
      if (
        isContinuousActive &&
        totalDurationMs > 0 &&
        currentElapsed >= totalDurationMs - 300_000
      ) {
        setContinuousHorizonSec((prev) => prev + 3600)
      }

      if (!isContinuousActive && currentElapsed >= totalDurationMs) {
        setElapsedMs(currentElapsed)
        if (statusRef.current === 'running') {
          // Enter post-session lingering stillness: ending bell finishes resonating,
          // nature soundscape continues until the user manually presses Stop!
          statusRef.current = 'lingering'
          setStatus('lingering')
          setDimmed(false)
        }
        return false
      }

      setElapsedMs(currentElapsed)

      const snap = resolveTimelinePosition(segments, currentElapsed)
      if (snap.activeSegment.id !== lastSegmentIdRef.current) {
        lastSegmentIdRef.current = snap.activeSegment.id
        const phaseLabel =
          snap.activeSegment.cycle !== null
            ? snap.activeSegment.isContinuous
              ? `${snap.activeSegment.label} (Round ${snap.activeSegment.cycle} · ∞)`
              : `${snap.activeSegment.label} (${snap.activeSegment.cycle}/${snap.activeSegment.totalCycles})`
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
    [
      segments,
      isContinuousActive,
      computeCurrentElapsedMs,
      effectivePreset.name,
    ],
  )

  useEffect(() => {
    if (status !== 'running' && status !== 'lingering') return

    let rafId: number | null = null
    const tickRaf = () => {
      syncElapsedAndCompletion()
      rafId = requestAnimationFrame(tickRaf)
    }
    rafId = requestAnimationFrame(tickRaf)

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
      if (prev !== 'running' && prev !== 'lingering') return prev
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
      const totalDurationMs =
        segments.length > 0 ? segments[segments.length - 1].endOffsetMs : 0
      if (accumulatedMsRef.current < totalDurationMs || isContinuousActive) {
        bellEngine.resumeSessionTrack()
        ambientMusicEngine.resume()
        void wakeLockAdapter.acquire(settings.keepAwake)
        return 'running'
      }
      ambientMusicEngine.resume()
      void wakeLockAdapter.acquire(settings.keepAwake)
      return 'lingering'
    })
  }, [segments, isContinuousActive, settings.keepAwake])

  const skipSegment = useCallback(() => {
    if (status !== 'running' && status !== 'paused') return
    let nextOffsetMs = snapshot.activeSegment.endOffsetMs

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
    if (!isContinuousActive && nextOffsetMs >= totalMs) {
      setStatus('lingering')
      setDimmed(false)
    } else if (status === 'paused') {
      ambientMusicEngine.resume()
      setStatus('running')
      void wakeLockAdapter.acquire(settings.keepAwake)
    }
  }, [
    status,
    snapshot,
    segments,
    isContinuousActive,
    settings.hapticsEnabled,
    settings.keepAwake,
  ])

  const buildMediaCallbacks = useCallback(
    (targetSegments: typeof segments, continuous: boolean): SessionMediaCallbacks => ({
      onTimeUpdate: (audioMs) => {
        if (continuous) return
        const totalMs =
          targetSegments.length > 0
            ? targetSegments[targetSegments.length - 1].endOffsetMs
            : 0
        if (audioMs >= totalMs) {
          // Enter lingering post-session state WITHOUT stopping ambient music!
          setStatus((cur) => (cur === 'running' ? 'lingering' : cur))
          setDimmed(false)
        }
      },
      onRemotePlay: () => resumeSession(),
      onRemotePause: () => pauseSession(),
      onRemoteSkip: () => skipSegment(),
    }),
    [resumeSession, pauseSession, skipSegment],
  )

  /**
   * Live mid-session (or post-round lingering!) 1-tap toggle for Continuous Repeatable Flow (∞).
   * Lets a practitioner on Round 10 seamlessly continue into Round 11, 12, 13... without
   * restarting or breaking breath rhythm, or wrap up cleanly after the current round.
   */
  const toggleContinuousRepeatLive = useCallback(() => {
    if (
      status !== 'running' &&
      status !== 'paused' &&
      status !== 'lingering'
    ) {
      return
    }

    const nextContinuous = !isContinuousActive
    const currentMs =
      status === 'running' || status === 'lingering'
        ? computeCurrentElapsedMs()
        : elapsedMs
    const curSnap = resolveTimelinePosition(segments, currentMs)
    const currentCycle =
      curSnap.activeSegment.cycle ?? effectivePreset.repeatCount

    const updatedPreset: MeditationPreset = nextContinuous
      ? {
          ...effectivePreset,
          continuousRepeat: true,
          livingSoul: effectivePreset.livingSoul
            ? { ...effectivePreset.livingSoul, continuousLoops: true }
            : undefined,
        }
      : {
          ...effectivePreset,
          // Finish gracefully at the end of the round currently in progress
          repeatCount: Math.max(1, currentCycle),
          continuousRepeat: false,
          livingSoul: effectivePreset.livingSoul
            ? {
                ...effectivePreset.livingSoul,
                pyramidLoops: Math.max(1, currentCycle),
                continuousLoops: false,
              }
            : undefined,
        }

    const horizonSec = Math.max(
      continuousHorizonSec,
      Math.ceil(currentMs / 1000) + DEFAULT_CONTINUOUS_HORIZON_SEC,
    )
    const nextSegments = buildSessionTimeline(updatedPreset, {
      continuousHorizonSeconds: horizonSec,
    })

    // Determine seamless resume offset without jumping inside an active breath phase
    let targetOffsetMs = currentMs
    if (
      nextContinuous &&
      (status === 'lingering' || curSnap.activeSegment.phase === 'cooldown')
    ) {
      // User already reached cooldown or end of Round N -> jump straight into Round N+1!
      const nextRoundSeg = nextSegments.find(
        (s) => (s.cycle ?? 0) === effectivePreset.repeatCount + 1,
      )
      if (nextRoundSeg) {
        targetOffsetMs = nextRoundSeg.startOffsetMs
      }
    }

    setContinuousHorizonSec(horizonSec)
    setSessionPreset(updatedPreset)
    accumulatedMsRef.current = targetOffsetMs
    anchorTimeRef.current = performance.now()
    setElapsedMs(targetOffsetMs)

    if (status !== 'paused') {
      bellEngine.startSessionTrack(
        nextSegments,
        updatedPreset,
        settings.volume,
        buildMediaCallbacks(nextSegments, nextContinuous),
        targetOffsetMs / 1000,
      )
      setStatus('running')
      void wakeLockAdapter.acquire(settings.keepAwake)
    }

    triggerHapticCue(settings.hapticsEnabled, [30])
  }, [
    status,
    isContinuousActive,
    computeCurrentElapsedMs,
    elapsedMs,
    segments,
    effectivePreset,
    continuousHorizonSec,
    settings.volume,
    settings.keepAwake,
    settings.hapticsEnabled,
    buildMediaCallbacks,
  ])

  const startSession = useCallback(
    (
      overridePreset?: MeditationPreset,
      sigil: DailySigilItem | null = null,
    ) => {
      const targetPreset = overridePreset ?? preset
      const continuous = Boolean(
        targetPreset.continuousRepeat ||
          targetPreset.livingSoul?.continuousLoops,
      )
      const targetSegments = buildSessionTimeline(targetPreset, {
        continuousHorizonSeconds: DEFAULT_CONTINUOUS_HORIZON_SEC,
      })

      bellEngine.stopAll()
      accumulatedMsRef.current = 0
      anchorTimeRef.current = performance.now()
      lastSegmentIdRef.current = ''

      bellEngine.startSessionTrack(
        targetSegments,
        targetPreset,
        settings.volume,
        buildMediaCallbacks(targetSegments, continuous),
        0,
      )

      ambientMusicEngine.startOrSwitch(
        settings.ambientMusic ?? 'off',
        settings.musicVolume ?? 0.45,
      )

      triggerHapticCue(settings.hapticsEnabled, [40])
      setContinuousHorizonSec(DEFAULT_CONTINUOUS_HORIZON_SEC)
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
      buildMediaCallbacks,
    ],
  )

  /**
   * Manually pressed Stop button:
   * Stops nature soundscape & session bells immediately, navigates the underlying app
   * to the Mindful Log (Journal) tab, and opens the post-session reflection journal card
   * ("Slow Down, Collect your gems (revelations)").
   */
  const stopSessionToJournal = useCallback(() => {
    const finalMs =
      status === 'running' || status === 'lingering'
        ? computeCurrentElapsedMs()
        : elapsedMs

    bellEngine.stopAll()
    bellEngine.stopSessionTrack()
    ambientMusicEngine.stop()
    void wakeLockAdapter.release()

    accumulatedMsRef.current = finalMs
    setElapsedMs(finalMs)
    setDimmed(false)

    // Brief accidental start (< 3s): close straight back to setup without empty log
    if (finalMs < 3_000) {
      setStatus('idle')
      setSessionPreset(null)
      setSessionSigil(null)
      setElapsedMs(0)
      return
    }

    onNavigateToJournal?.()
    setStatus('completed')
  }, [status, computeCurrentElapsedMs, elapsedMs, onNavigateToJournal])

  const finishAndClose = useCallback(
    (savePartial = true, note?: string) => {
      bellEngine.stopAll()
      bellEngine.stopSessionTrack()
      ambientMusicEngine.stop()
      if (savePartial && (status === 'completed' || elapsedMs >= 3_000)) {
        recordRun(elapsedMs, note)
        onNavigateToJournal?.()
      }
      setStatus('idle')
      setSessionPreset(null)
      setSessionSigil(null)
      setElapsedMs(0)
      setDimmed(false)
      void wakeLockAdapter.release()
    },
    [status, elapsedMs, recordRun, onNavigateToJournal],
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
    isContinuousActive,
    lingeringOvertimeSeconds,
    segments,
    status,
    snapshot,
    dimmed,
    setDimmed,
    startSession,
    pauseSession,
    resumeSession,
    skipSegment,
    toggleContinuousRepeatLive,
    stopSessionToJournal,
    finishAndClose,
    strikeBellManual,
  }
}
