import {
  Activity,
  Bell,
  CheckCircle2,
  Infinity as InfinityIcon,
  Moon,
  Music,
  Pause,
  Play,
  SkipForward,
  Square,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { inferPhaseCount } from '../engine/formulaParser'
import {
  formatClock,
  formatHumanDuration,
  resolveActiveCyclePhases,
  type TimelineSnapshot,
} from '../engine/timeline'
import type { SessionStatus } from '../hooks/useMeditationSession'
import type {
  AppSettings,
  DailySigilItem,
  MeditationPreset,
  SessionPhaseKind,
} from '../types/timer'
import {
  computeBreathKinematics,
  getVisualizerPalette,
} from '../engine/breathVisuals'
import { BreathworkVisualizerCanvas } from './BreathworkVisualizerCanvas'
import { MindscapeSelectorCard } from './MindscapeSelectorCard'

interface ActiveSessionModalProps {
  preset: MeditationPreset
  activeSigil?: DailySigilItem | null
  settings: AppSettings
  onUpdateSettings: (patch: Partial<AppSettings>) => void
  status: SessionStatus
  snapshot: TimelineSnapshot
  isContinuousActive?: boolean
  lingeringOvertimeSeconds?: number
  dimmed: boolean
  hasSeasonalBackdrop?: boolean
  onToggleDim: (next: boolean) => void
  onPause: () => void
  onResume: () => void
  onSkip: () => void
  onToggleContinuousRepeat: () => void
  onStopSession: () => void
  onStrikeBell: () => void
  onFinish: (saveSession: boolean, note?: string) => void
}

interface PhasePalette {
  strokeLight: string
  strokeDark: string
  softBgLight: string
  softBgDark: string
}

function getPhasePalette(phase: SessionPhaseKind): PhasePalette {
  switch (phase) {
    case 'interval2':
      return {
        strokeLight: '#34c759',
        strokeDark: '#30d158',
        softBgLight: 'rgba(52, 199, 89, 0.14)',
        softBgDark: 'rgba(48, 209, 88, 0.18)',
      }
    case 'interval3':
    case 'prep':
      return {
        strokeLight: '#007aff',
        strokeDark: '#0a84ff',
        softBgLight: 'rgba(0, 122, 255, 0.13)',
        softBgDark: 'rgba(10, 132, 255, 0.18)',
      }
    case 'interval4':
      return {
        strokeLight: '#0284c7',
        strokeDark: '#32ade6',
        softBgLight: 'rgba(2, 132, 199, 0.14)',
        softBgDark: 'rgba(50, 173, 230, 0.18)',
      }
    case 'interval1':
    case 'cooldown':
    default:
      return {
        strokeLight: '#c87d20',
        strokeDark: '#f5b041',
        softBgLight: 'rgba(200, 125, 32, 0.14)',
        softBgDark: 'rgba(245, 176, 65, 0.18)',
      }
  }
}

/**
 * Hardware-accelerated HiDPI Canvas 2D analog countdown ring.
 * Bypasses iOS Safari / WebKit bugs where rapid 60/120Hz SVG stroke-dashoffset
 * presentation-attribute updates conflict with CSS transitions and rotated SVG
 * GPU layer caching. Starts 100% full and drains clockwise like an analog clock.
 */
function CountdownRingCanvas({
  progress,
  phase,
  size = 288,
}: {
  progress: number
  phase: SessionPhaseKind
  size?: number
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const cssSize = size
    const scaleRatio = cssSize / 288
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const pixelSize = Math.round(cssSize * dpr)
    if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
      canvas.width = pixelSize
      canvas.height = pixelSize
    }

    const isDark = document.documentElement.classList.contains('dark')
    const palette = getPhasePalette(phase)
    const activeColor = isDark ? palette.strokeDark : palette.strokeLight
    const trackColor = isDark
      ? 'rgba(120, 120, 128, 0.28)'
      : 'rgba(120, 120, 128, 0.16)'

    ctx.save()
    ctx.scale(dpr, dpr)
    ctx.clearRect(0, 0, cssSize, cssSize)

    const cx = cssSize / 2
    const cy = cssSize / 2
    const isMini = cssSize < 64
    const strokeWidth = isMini ? 2.8 : Math.max(6, 10 * scaleRatio)
    const radius = isMini ? cssSize / 2 - 2.5 : 124 * scaleRatio

    // 1. Subtle 12-hour tick marks inside track (full-size dial only)
    if (!isMini) {
      for (let i = 0; i < 12; i += 1) {
        const angle = -Math.PI / 2 + (i * Math.PI * 2) / 12
        const innerR = radius - (i % 3 === 0 ? 14 : 11.5) * scaleRatio
        const outerR = radius - 8.5 * scaleRatio
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR)
        ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR)
        ctx.strokeStyle = isDark
          ? 'rgba(235, 235, 245, 0.16)'
          : 'rgba(60, 60, 67, 0.14)'
        ctx.lineWidth = Math.max(0.8, (i % 3 === 0 ? 1.6 : 1) * scaleRatio)
        ctx.lineCap = 'round'
        ctx.stroke()
      }
    }

    // 2. Full background ring track
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.strokeStyle = isMini ? 'rgba(255, 255, 255, 0.24)' : trackColor
    ctx.lineWidth = strokeWidth
    ctx.stroke()

    // 3. Remaining countdown arc: starts 100% full at t=0 and drains clockwise to 12 o'clock
    const clampedProgress = Math.max(0, Math.min(1, progress))
    const remaining = 1 - clampedProgress
    const topAngle = -Math.PI / 2
    const endAngle = topAngle + Math.PI * 2
    const headAngle = topAngle + clampedProgress * Math.PI * 2

    if (remaining > 0.002) {
      ctx.beginPath()
      ctx.arc(cx, cy, radius, headAngle, endAngle, false)
      ctx.strokeStyle = activeColor
      ctx.lineWidth = strokeWidth
      ctx.lineCap = 'round'
      ctx.stroke()

      if (!isMini) {
        // 4. Crisp analog leading hand dot on the moving tip of the countdown arc
        const tipX = cx + Math.cos(headAngle) * radius
        const tipY = cy + Math.sin(headAngle) * radius

        ctx.beginPath()
        ctx.arc(tipX, tipY, Math.max(4.5, 6.5 * scaleRatio), 0, Math.PI * 2)
        ctx.fillStyle = activeColor
        ctx.fill()

        ctx.beginPath()
        ctx.arc(tipX, tipY, Math.max(1.8, 2.6 * scaleRatio), 0, Math.PI * 2)
        ctx.fillStyle = '#ffffff'
        ctx.fill()
      }
    }

    ctx.restore()
  }, [progress, phase, size])

  return (
    <canvas
      id="active-countdown-ring-canvas"
      ref={canvasRef}
      width={size}
      height={size}
      style={{ width: `${size}px`, height: `${size}px` }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round((1 - Math.max(0, Math.min(1, progress))) * 100)}
      className="select-none"
    />
  )
}

export function ActiveSessionModal({
  preset,
  activeSigil = null,
  settings,
  onUpdateSettings,
  status,
  snapshot,
  isContinuousActive = false,
  lingeringOvertimeSeconds = 0,
  dimmed,
  hasSeasonalBackdrop = false,
  onToggleDim,
  onPause,
  onResume,
  onSkip,
  onToggleContinuousRepeat,
  onStopSession,
  onStrikeBell,
  onFinish,
}: ActiveSessionModalProps) {
  const [reflectionNote, setReflectionNote] = useState('')
  const [showLiveMindscape, setShowLiveMindscape] = useState(false)
  const cyclePhases = useMemo(() => resolveActiveCyclePhases(preset), [preset])
  const cycleDurationsSec = useMemo(
    () => cyclePhases.map((c) => c.durationSeconds),
    [cyclePhases],
  )
  const phaseCount = useMemo(() => inferPhaseCount(preset), [preset])

  if (status === 'idle') return null

  const isLingering = status === 'lingering'
  const remainingSeconds = snapshot.segmentRemainingMs / 1000
  const totalRemainingSeconds = snapshot.totalRemainingMs / 1000
  const seg = snapshot.activeSegment
  const visualMode = settings.breathVisual ?? 'off'
  const visualPalette =
    visualMode !== 'off' ? getVisualizerPalette(visualMode) : null
  const musicActive = (settings.ambientMusic ?? 'off') !== 'off'
  const effectiveVisualPhase: SessionPhaseKind = isLingering
    ? 'cooldown'
    : seg.phase
  const breathKin = computeBreathKinematics(
    effectiveVisualPhase,
    phaseCount,
    snapshot.segmentProgress,
    snapshot.totalElapsedMs + lingeringOvertimeSeconds * 1000,
    cycleDurationsSec,
  )
  const activeCueLabel = isLingering
    ? musicActive
      ? 'Soundscape Playing · Press Stop to Journal'
      : 'Resting in Stillness · Press Stop to Journal'
    : breathKin.cueLabel
  const isDark =
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('dark')
  const phasePalette = getPhasePalette(effectiveVisualPhase)
  const badgeColor = visualPalette
    ? visualPalette.orbHex
    : isDark
      ? phasePalette.strokeDark
      : phasePalette.strokeLight
  const badgeBg = visualPalette
    ? `rgba(${visualPalette.rgb[0]}, ${visualPalette.rgb[1]}, ${visualPalette.rgb[2]}, ${isDark ? 0.2 : 0.13})`
    : isDark
      ? phasePalette.softBgDark
      : phasePalette.softBgLight

  const totalPracticedSeconds = Math.round(
    snapshot.totalElapsedMs / 1000 + lingeringOvertimeSeconds,
  )
  const completedRoundsCount = snapshot.isComplete
    ? Math.max(preset.repeatCount, seg.cycle ?? preset.repeatCount)
    : Math.max(1, seg.cycle ?? 1)

  if (dimmed && (status === 'running' || isLingering)) {
    return (
      <button
        id="zen-dim-overlay"
        type="button"
        onClick={() => onToggleDim(false)}
        className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black p-1 text-white/40 focus:outline-none"
      >
        {activeSigil ? (
          <>
            <div className="flex min-h-0 w-full flex-1 items-center justify-center">
              <img
                src={activeSigil.imageUrl}
                alt={activeSigil.title}
                className="h-full max-h-full w-full max-w-full object-contain select-none"
              />
            </div>
            <div className="tabular-clock shrink-0 px-3 pb-[max(0.35rem,env(safe-area-inset-bottom))] text-center text-xs font-medium text-white/45">
              {(activeSigil.belowSigilPrompt || activeSigil.wordOfPower) && (
                <span className="mr-2 font-semibold text-amber-300/65">
                  {activeSigil.belowSigilPrompt ?? activeSigil.wordOfPower} ·
                </span>
              )}
              {isLingering
                ? `${activeSigil.closingAction ? `${activeSigil.closingAction} · ` : ''}+${formatClock(lingeringOvertimeSeconds)} · Tap to show controls`
                : `${formatClock(remainingSeconds)} · Tap to show controls`}
            </div>
          </>
        ) : (
          <>
            <div className="tabular-clock text-4xl font-light tracking-tight">
              {isLingering
                ? `+${formatClock(lingeringOvertimeSeconds)}`
                : formatClock(remainingSeconds)}
            </div>
            <div className="mt-2 text-xs">
              {activeCueLabel} · Tap anywhere to show controls
            </div>
          </>
        )}
      </button>
    )
  }

  // Dedicated Full-Viewport Sigil Gazing View: Sigil fills the screen, minimal bottom bar
  if (activeSigil && status !== 'completed') {
    const liveWordPrompt =
      activeSigil.belowSigilPrompt ?? activeSigil.wordOfPower ?? null
    const liveClosingCue = activeSigil.closingAction ?? null
    const emphasizeClosingCue =
      Boolean(liveClosingCue) &&
      (isLingering || (!isContinuousActive && totalRemainingSeconds <= 15))

    return (
      <div className="fixed inset-0 z-[45] flex flex-col bg-black text-white">
        {/* Full-Bleed Sigil Viewing Area */}
        <div className="relative flex min-h-0 w-full flex-1 items-center justify-center px-1 pt-[max(0.35rem,env(safe-area-inset-top))] pb-1">
          <img
            id="active-session-sigil-img"
            src={activeSigil.imageUrl}
            alt={activeSigil.title}
            className="h-full max-h-full w-full max-w-full object-contain select-none"
          />

          {/* Peripheral Breathwork Visualizer Badge when enabled during Sigil Gazing */}
          {visualMode !== 'off' && (
            <div className="pointer-events-none absolute bottom-2 left-2.5 flex items-center gap-2 rounded-2xl border border-white/12 bg-black/70 px-2.5 py-1.5 backdrop-blur-md">
              <BreathworkVisualizerCanvas
                mode={visualMode}
                phase={effectiveVisualPhase}
                phaseCount={phaseCount}
                segmentProgress={snapshot.segmentProgress}
                totalElapsedMs={
                  snapshot.totalElapsedMs + lingeringOvertimeSeconds * 1000
                }
                size={68}
                forceDark
              />
              <div className="pr-1">
                <div
                  className="text-[11px] font-bold"
                  style={{ color: phasePalette.strokeDark }}
                >
                  {activeCueLabel}
                </div>
                <div className="text-[10px] text-white/60">
                  {phaseCount === 1
                    ? 'Coherence Pacer'
                    : `${phaseCount}-Phase Breath`}
                </div>
              </div>
            </div>
          )}

          {/* Floating Mid-Session Visual & Music Picker Popover */}
          {showLiveMindscape && (
            <div className="absolute inset-x-3 bottom-2 z-20 mx-auto max-w-md">
              <div className="mb-1.5 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowLiveMindscape(false)}
                  className="ios-press inline-flex items-center gap-1 rounded-full bg-zinc-800/95 px-3 py-1 text-xs font-semibold text-white"
                >
                  <X className="h-3.5 w-3.5" />
                  Done
                </button>
              </div>
              <MindscapeSelectorCard
                settings={settings}
                onUpdateSettings={onUpdateSettings}
                isLiveSession={status === 'running' || isLingering}
                darkGlass
              />
            </div>
          )}
        </div>

        {/* Slim Word of Power / Closing Blink Cue Strip (only when sigil has chant or blink cue) */}
        {(liveWordPrompt || liveClosingCue) && (
          <div
            id="active-sigil-cue-strip"
            className="shrink-0 px-3 pb-1 text-center"
          >
            <div className="mx-auto inline-flex max-w-lg flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-full border border-amber-400/25 bg-white/[0.08] px-3 py-0.5 text-[11px] font-semibold tracking-wide text-amber-200 backdrop-blur-md">
              {liveWordPrompt && <span>{liveWordPrompt}</span>}
              {liveWordPrompt && liveClosingCue && (
                <span className="text-white/35">·</span>
              )}
              {liveClosingCue && (
                <span
                  className={
                    emphasizeClosingCue
                      ? 'font-bold text-amber-300'
                      : 'text-white/80'
                  }
                >
                  {liveClosingCue}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Minimal Single-Row Bottom Timer & Transport Strip */}
        <div className="shrink-0 px-2.5 pb-[max(0.45rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto flex h-11 max-w-lg items-center justify-between gap-1.5 rounded-full bg-white/12 px-2.5 backdrop-blur-md">
            {/* Compact Ring + Countdown + Phase */}
            <div className="flex min-w-0 items-center gap-2">
              <CountdownRingCanvas
                progress={isLingering ? 0 : snapshot.segmentProgress}
                phase={effectiveVisualPhase}
                size={28}
              />
              <span
                id="active-countdown-clock"
                className="tabular-clock text-base font-bold tracking-tight text-white"
              >
                {isLingering
                  ? `+${formatClock(lingeringOvertimeSeconds)}`
                  : formatClock(remainingSeconds)}
              </span>
              <span
                className="truncate rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: phasePalette.softBgDark,
                  color: phasePalette.strokeDark,
                }}
              >
                {isLingering
                  ? 'Stillness'
                  : `${seg.label}${
                      seg.cycle !== null
                        ? isContinuousActive
                          ? ` ${seg.cycle}·∞`
                          : seg.totalCycles > 1
                            ? ` ${seg.cycle}/${seg.totalCycles}`
                            : ''
                        : ''
                    }`}
              </span>
            </div>

            {/* Minimal Icon Controls */}
            <div className="flex shrink-0 items-center gap-1">
              <button
                id="live-sigil-continuous-btn"
                type="button"
                onClick={onToggleContinuousRepeat}
                className="ios-press flex h-8 w-8 items-center justify-center rounded-full"
                style={{
                  backgroundColor: isContinuousActive
                    ? 'rgba(245, 176, 65, 0.34)'
                    : 'rgba(255, 255, 255, 0.12)',
                  color: isContinuousActive
                    ? '#f5b041'
                    : 'rgba(255, 255, 255, 0.85)',
                }}
                aria-label="Toggle continuous rounds"
                title={
                  isContinuousActive
                    ? 'Continuous rounds ON (tap to finish after current round)'
                    : 'Keep repeating rounds continuously'
                }
              >
                <InfinityIcon className="h-3.5 w-3.5" />
              </button>

              <button
                id="live-sigil-mindscape-btn"
                type="button"
                onClick={() => setShowLiveMindscape((v) => !v)}
                className="ios-press flex h-8 w-8 items-center justify-center rounded-full"
                style={{
                  backgroundColor:
                    showLiveMindscape || visualMode !== 'off' || musicActive
                      ? 'rgba(10, 132, 255, 0.32)'
                      : 'rgba(255, 255, 255, 0.12)',
                  color:
                    showLiveMindscape || visualMode !== 'off' || musicActive
                      ? '#60a5fa'
                      : 'rgba(255, 255, 255, 0.85)',
                }}
                aria-label="Breath visual and soundscape options"
                title="Breath visual & soundscape"
              >
                <Music className="h-3.5 w-3.5" />
              </button>

              <button
                id="manual-strike-bell-btn"
                type="button"
                onClick={onStrikeBell}
                className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-white/12 text-amber-400"
                aria-label="Strike bell manually"
                title="Strike bell"
              >
                <Bell className="h-3.5 w-3.5" />
              </button>

              <button
                id="zen-dim-btn"
                type="button"
                onClick={() => onToggleDim(true)}
                className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-white/12 text-white/85"
                aria-label="Hide controls"
                title="Hide controls"
              >
                <Moon className="h-3.5 w-3.5" />
              </button>

              {!isLingering &&
                (cyclePhases.length > 1 ||
                  preset.repeatCount > 1 ||
                  isContinuousActive) && (
                  <button
                    id="skip-phase-btn"
                    type="button"
                    onClick={onSkip}
                    className="ios-press flex h-8 w-8 items-center justify-center rounded-full bg-white/12 text-white/85"
                    aria-label="Skip phase"
                    title="Skip phase"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                )}

              {status === 'running' || isLingering ? (
                <button
                  id="pause-session-btn"
                  type="button"
                  onClick={onPause}
                  className="ios-press flex h-8 w-9 items-center justify-center rounded-full text-white"
                  style={{ backgroundColor: 'var(--ios-amber)' }}
                  aria-label="Pause session"
                >
                  <Pause className="h-4 w-4 fill-current" />
                </button>
              ) : (
                <button
                  id="resume-session-btn"
                  type="button"
                  onClick={onResume}
                  className="ios-press flex h-8 w-9 items-center justify-center rounded-full text-white"
                  style={{ backgroundColor: 'var(--ios-green)' }}
                  aria-label="Resume session"
                >
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                </button>
              )}

              <button
                id="end-session-btn"
                type="button"
                onClick={() => {
                  setShowLiveMindscape(false)
                  onStopSession()
                }}
                className="ios-press flex h-8 w-8 items-center justify-center rounded-full text-white"
                style={{
                  backgroundColor: isLingering
                    ? 'var(--ios-danger)'
                    : 'rgba(255, 255, 255, 0.16)',
                }}
                aria-label="Stop session and open journal"
                title="Stop session & open Mindful Log"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <>
      <div
        aria-hidden="true"
        className="fixed inset-0 z-[35] transition-colors duration-500"
        style={{
          backgroundColor:
            visualPalette && status !== 'completed'
              ? isDark
                ? visualPalette.darkBgHex
                : visualPalette.lightBgHex
              : 'var(--ios-bg)',
          opacity: hasSeasonalBackdrop ? 0.96 : 1,
        }}
      />
      <div className="fixed inset-0 z-[45] flex flex-col justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {/* Top Bar */}
        <div className="relative mx-auto flex w-full max-w-md items-center justify-between gap-2">
          <div className="min-w-0">
            <div
              className="truncate text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              {preset.name}
            </div>
            <div
              className="text-xs"
              style={{ color: 'var(--ios-label-tertiary)' }}
            >
              {status === 'completed'
                ? 'Stopped · Ready for Mindful Log'
                : isLingering
                  ? musicActive
                    ? `Timer Complete · Soundscape Playing (+${formatClock(lingeringOvertimeSeconds)})`
                    : `Timer Complete · Resting in Stillness (+${formatClock(lingeringOvertimeSeconds)})`
                  : isContinuousActive
                    ? `Continuous Flow (∞) · Elapsed ${formatClock(snapshot.totalElapsedMs / 1000)}`
                    : `Total Remaining · ${formatClock(totalRemainingSeconds)}`}
            </div>
          </div>

          {status !== 'completed' && (
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                id="live-mindscape-btn"
                type="button"
                onClick={() => setShowLiveMindscape((v) => !v)}
                className="ios-press flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold"
                style={{
                  backgroundColor:
                    showLiveMindscape || visualMode !== 'off' || musicActive
                      ? 'var(--ios-amber-soft)'
                      : 'var(--ios-fill)',
                  color:
                    showLiveMindscape || visualMode !== 'off' || musicActive
                      ? 'var(--ios-amber)'
                      : 'var(--ios-label)',
                }}
                aria-label="Choose breathwork visual or nature soundscape"
              >
                <Activity className="h-3.5 w-3.5" />
                <Music className="h-3.5 w-3.5" />
              </button>

              <button
                id="manual-strike-bell-btn"
                type="button"
                onClick={onStrikeBell}
                className="ios-press flex h-9 w-9 items-center justify-center rounded-full"
                style={{ backgroundColor: 'var(--ios-fill)' }}
                title="Strike bell manually"
                aria-label="Strike bell manually"
              >
                <Bell className="h-4 w-4" style={{ color: 'var(--ios-amber)' }} />
              </button>
              <button
                id="zen-dim-btn"
                type="button"
                onClick={() => onToggleDim(true)}
                className="ios-press flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium"
                style={{ backgroundColor: 'var(--ios-fill)' }}
              >
                <Moon className="h-3.5 w-3.5" />
                Dim
              </button>
            </div>
          )}

          {/* Floating Mid-Session Breath Visual & Soundscape Popover */}
          {showLiveMindscape && status !== 'completed' && (
            <div className="absolute inset-x-0 top-11 z-30">
              <div className="mb-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowLiveMindscape(false)}
                  className="ios-press inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--ios-fill)' }}
                >
                  <X className="h-3.5 w-3.5" />
                  Close
                </button>
              </div>
              <MindscapeSelectorCard
                settings={settings}
                onUpdateSettings={onUpdateSettings}
                isLiveSession={status === 'running' || isLingering}
              />
            </div>
          )}
        </div>

        {/* Center Ring, Breathwork Visualization, or Journal Reflection (only after user presses Stop) */}
        {status === 'completed' ? (
          <div className="mx-auto my-auto w-full max-w-sm text-center">
            <div
              className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full"
              style={{
                backgroundColor: 'var(--ios-amber-soft)',
                color: 'var(--ios-amber)',
              }}
            >
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h2 className="text-2xl font-bold">Practice Complete</h2>
            <p
              className="mt-1 text-sm"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              {formatHumanDuration(Math.max(1, totalPracticedSeconds))} across{' '}
              {completedRoundsCount}{' '}
              {completedRoundsCount === 1 ? 'round' : 'rounds'}
            </p>

            <div className="ios-card mt-6 p-4 text-left">
              <label
                htmlFor="session-reflection-input"
                className="mb-1.5 block text-xs font-semibold"
                style={{ color: 'var(--ios-amber)' }}
              >
                Slow Down, Collect your gems (revelations)
              </label>
              <textarea
                id="session-reflection-input"
                rows={3}
                value={reflectionNote}
                onChange={(e) => setReflectionNote(e.target.value)}
                placeholder="Write your gems, insights, or revelations..."
                className="w-full resize-none bg-transparent text-base focus:outline-none"
              />
            </div>

            <button
              id="complete-save-btn"
              type="button"
              onClick={() => {
                const trimmed = reflectionNote.trim() || undefined
                setReflectionNote('')
                onFinish(true, trimmed)
              }}
              className="ios-press mt-5 w-full rounded-2xl py-3.5 text-base font-semibold text-white"
              style={{ backgroundColor: 'var(--ios-amber)' }}
            >
              Save to Mindful Log
            </button>

            <button
              id="discard-session-btn"
              type="button"
              onClick={() => {
                setReflectionNote('')
                onFinish(false)
              }}
              className="ios-press mt-2.5 inline-block px-3 py-1.5 text-xs font-medium"
              style={{ color: 'var(--ios-label-tertiary)' }}
            >
              Discard without saving
            </button>
          </div>
        ) : (
          <div className="mx-auto my-auto flex w-full max-w-md flex-col items-center">
            {/* Cycle, Phase & Live "∞ Keep Going" Flow Badge Row */}
            <div className="mb-2.5 flex flex-wrap items-center justify-center gap-2">
              {isLingering ? (
                <>
                  <span
                    className="rounded-full px-3 py-1 text-xs font-semibold"
                    style={{
                      backgroundColor: badgeBg,
                      color: badgeColor,
                    }}
                  >
                    {musicActive
                      ? 'Timer Finished · Soundscape Continuing'
                      : 'Timer Finished · Resting in Stillness'}
                  </span>
                  <button
                    id="live-continue-rounds-btn"
                    type="button"
                    onClick={onToggleContinuousRepeat}
                    className="ios-press inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold text-white"
                    style={{ backgroundColor: 'var(--ios-amber)' }}
                  >
                    <InfinityIcon className="h-3.5 w-3.5" />
                    Continue Rounds
                  </button>
                </>
              ) : (
                <>
                  <span
                    className="rounded-full px-3 py-1 text-xs font-semibold"
                    style={{
                      backgroundColor: badgeBg,
                      color: badgeColor,
                    }}
                  >
                    {seg.label}
                  </span>
                  {seg.cycle !== null && (
                    <span
                      className="rounded-full px-3 py-1 text-xs font-semibold"
                      style={{ backgroundColor: 'var(--ios-fill)' }}
                    >
                      {isContinuousActive
                        ? `Round ${seg.cycle} · ∞`
                        : `Cycle ${seg.cycle} of ${seg.totalCycles}`}
                    </span>
                  )}

                  {/* 1-Tap Mid-Session "∞ Keep Going" Flow Toggle */}
                  <button
                    id="live-toggle-continuous-btn"
                    type="button"
                    onClick={onToggleContinuousRepeat}
                    className="ios-press inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: isContinuousActive
                        ? 'var(--ios-amber)'
                        : 'var(--ios-fill)',
                      color: isContinuousActive
                        ? '#ffffff'
                        : 'var(--ios-label-secondary)',
                    }}
                    title={
                      isContinuousActive
                        ? 'Continuous rounds active — tap to finish after current round'
                        : 'Feeling good? Tap to keep repeating rounds past your target without restarting'
                    }
                  >
                    <InfinityIcon className="h-3.5 w-3.5" />
                    {isContinuousActive ? 'Flowing' : 'Keep Going'}
                  </button>
                </>
              )}
            </div>

            {visualMode !== 'off' ? (
              /* Zen Organic Morphing Breathing Orb Stage */
              <div className="my-2 flex flex-col items-center">
                <BreathworkVisualizerCanvas
                  mode={visualMode}
                  phase={effectiveVisualPhase}
                  phaseCount={phaseCount}
                  segmentProgress={snapshot.segmentProgress}
                  totalElapsedMs={
                    snapshot.totalElapsedMs + lingeringOvertimeSeconds * 1000
                  }
                  phaseDurationsSec={cycleDurationsSec}
                  isPaused={status === 'paused'}
                  onTogglePlayPause={
                    status === 'running' || isLingering ? onPause : onResume
                  }
                  size={312}
                />

                <div
                  id="active-countdown-clock"
                  className="tabular-clock mt-2 text-xs font-medium tracking-wide"
                  style={{ color: 'var(--ios-label-tertiary)' }}
                >
                  {isLingering
                    ? `+${formatClock(lingeringOvertimeSeconds)} · Press Stop when ready for Journal`
                    : formatClock(remainingSeconds)}
                </div>
              </div>
            ) : (
              /* Standard Hardware-Accelerated Analog Countdown Dial */
              <>
                <div className="relative mt-2 flex h-72 w-72 items-center justify-center">
                  <CountdownRingCanvas
                    progress={isLingering ? 0 : snapshot.segmentProgress}
                    phase={effectiveVisualPhase}
                  />

                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <div
                      id="active-countdown-clock"
                      className="tabular-clock text-5xl font-semibold tracking-tight"
                    >
                      {isLingering
                        ? `+${formatClock(lingeringOvertimeSeconds)}`
                        : formatClock(remainingSeconds)}
                    </div>
                    <div
                      className="mt-1.5 px-6 text-xs font-medium"
                      style={{ color: 'var(--ios-label-secondary)' }}
                    >
                      {status === 'paused'
                        ? 'Paused'
                        : isLingering
                          ? 'Press Stop to open Journal'
                          : 'In Stillness'}
                    </div>

                    {/* Multi-Phase Step Indicator Dots (Phases 1..4) */}
                    {!isLingering &&
                      cyclePhases.length >= 2 &&
                      seg.cycle !== null && (
                        <div
                          aria-label="Current phase in cycle"
                          className="mt-2.5 flex items-center gap-1.5"
                        >
                          {cyclePhases.map((cp) => {
                            const isCurrent = cp.kind === seg.phase
                            const cpPal = getPhasePalette(cp.kind)
                            const dotColor = isDark
                              ? cpPal.strokeDark
                              : cpPal.strokeLight
                            return (
                              <span
                                key={cp.kind}
                                className="h-1.5 rounded-full transition-all"
                                style={{
                                  width: isCurrent ? '16px' : '6px',
                                  backgroundColor: isCurrent
                                    ? dotColor
                                    : 'var(--ios-fill)',
                                }}
                              />
                            )
                          })}
                        </div>
                      )}
                  </div>
                </div>

                {/* Up Next Pill (Dial mode only) */}
                <div
                  className="mt-2.5 rounded-2xl px-4 py-1.5 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--ios-fill-secondary)',
                    color: 'var(--ios-label-secondary)',
                  }}
                >
                  {isLingering
                    ? musicActive
                      ? 'Soundscape playing continuously — press Stop below to end & journal'
                      : 'Session complete — press Stop below to open Mindful Log'
                    : isContinuousActive && snapshot.nextSegment
                      ? `Up Next: ${snapshot.nextSegment.label} (${formatClock(snapshot.nextSegment.durationSeconds)}) · ∞`
                      : snapshot.nextSegment
                        ? `Up Next: ${snapshot.nextSegment.label} (${formatClock(snapshot.nextSegment.durationSeconds)})`
                        : 'Final stage — Ending Bell at 00:00'}
                </div>
              </>
            )}
          </div>
        )}

        {/* Bottom Transport Controls */}
        {status !== 'completed' && (
          <div className="mx-auto flex w-full max-w-xs items-center justify-around pb-4">
            <button
              id="end-session-btn"
              type="button"
              onClick={() => {
                setShowLiveMindscape(false)
                onStopSession()
              }}
              className="ios-press flex h-14 w-14 items-center justify-center rounded-full transition-colors"
              style={{
                backgroundColor: isLingering
                  ? 'var(--ios-danger)'
                  : 'var(--ios-fill)',
                color: isLingering ? '#ffffff' : 'var(--ios-label)',
              }}
              aria-label="Stop session and open journal"
              title="Stop session & open Mindful Log"
            >
              <Square className="h-5 w-5 fill-current" />
            </button>

            {status === 'running' || isLingering ? (
              <button
                id="pause-session-btn"
                type="button"
                onClick={onPause}
                className="ios-press flex h-20 w-20 items-center justify-center rounded-full text-white shadow-md"
                style={{ backgroundColor: 'var(--ios-amber)' }}
                aria-label="Pause session"
              >
                <Pause className="h-8 w-8 fill-current" />
              </button>
            ) : (
              <button
                id="resume-session-btn"
                type="button"
                onClick={onResume}
                className="ios-press flex h-20 w-20 items-center justify-center rounded-full text-white shadow-md"
                style={{ backgroundColor: 'var(--ios-green)' }}
                aria-label="Resume session"
              >
                <Play className="ml-0.5 h-8 w-8 fill-current" />
              </button>
            )}

            <button
              id="skip-phase-btn"
              type="button"
              onClick={onSkip}
              disabled={isLingering}
              className="ios-press flex h-14 w-14 items-center justify-center rounded-full disabled:opacity-30"
              style={{ backgroundColor: 'var(--ios-fill)' }}
              aria-label="Skip current phase"
              title="Skip current phase"
            >
              <SkipForward className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>
    </>
  )
}
