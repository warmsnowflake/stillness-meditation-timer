import {
  Bell,
  CheckCircle2,
  Moon,
  Pause,
  Play,
  SkipForward,
  Square,
} from 'lucide-react'
import { useState } from 'react'
import {
  formatClock,
  formatHumanDuration,
  type TimelineSnapshot,
} from '../engine/timeline'
import type { SessionStatus } from '../hooks/useMeditationSession'
import type { MeditationPreset } from '../types/timer'

interface ActiveSessionModalProps {
  preset: MeditationPreset
  status: SessionStatus
  snapshot: TimelineSnapshot
  dimmed: boolean
  hasSeasonalBackdrop?: boolean
  onToggleDim: (next: boolean) => void
  onPause: () => void
  onResume: () => void
  onSkip: () => void
  onStrikeBell: () => void
  onFinish: (saveSession: boolean, note?: string) => void
}

export function ActiveSessionModal({
  preset,
  status,
  snapshot,
  dimmed,
  hasSeasonalBackdrop = false,
  onToggleDim,
  onPause,
  onResume,
  onSkip,
  onStrikeBell,
  onFinish,
}: ActiveSessionModalProps) {
  const [reflectionNote, setReflectionNote] = useState('')

  if (status === 'idle') return null

  const radius = 122
  const circumference = 2 * Math.PI * radius
  const strokeOffset = circumference * (1 - snapshot.segmentProgress)
  const remainingSeconds = snapshot.segmentRemainingMs / 1000
  const totalRemainingSeconds = snapshot.totalRemainingMs / 1000
  const seg = snapshot.activeSegment

  if (dimmed && status === 'running') {
    return (
      <button
        id="zen-dim-overlay"
        type="button"
        onClick={() => onToggleDim(false)}
        className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black text-white/35 focus:outline-none"
      >
        <div className="tabular-clock text-4xl font-light tracking-tight">
          {formatClock(remainingSeconds)}
        </div>
        <div className="mt-2 text-xs">
          {seg.label} · Tap anywhere to wake screen
        </div>
      </button>
    )
  }

  return (
    <>
      <div
        aria-hidden="true"
        className="fixed inset-0 z-[35]"
        style={{
          backgroundColor: 'var(--ios-bg)',
          opacity: hasSeasonalBackdrop ? 0.98 : 1,
        }}
      />
      <div className="fixed inset-0 z-[45] flex flex-col justify-between px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))]">
        {/* Top Bar */}
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <div>
          <div
            className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            {preset.name}
          </div>
          <div className="text-xs" style={{ color: 'var(--ios-label-tertiary)' }}>
            {status === 'completed'
              ? 'Session Finished'
              : `Total Remaining · ${formatClock(totalRemainingSeconds)}`}
          </div>
        </div>

        {status !== 'completed' && (
          <div className="flex items-center gap-2">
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
      </div>

      {/* Center Ring or Completion Reflection */}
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
            {formatHumanDuration(snapshot.totalDurationMs / 1000)} across{' '}
            {preset.repeatCount}{' '}
            {preset.repeatCount === 1 ? 'cycle' : 'cycles'}
          </p>

          <div className="ios-card mt-6 p-4 text-left">
            <label
              htmlFor="session-reflection-input"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              Post-Session Reflection (Optional)
            </label>
            <textarea
              id="session-reflection-input"
              rows={3}
              value={reflectionNote}
              onChange={(e) => setReflectionNote(e.target.value)}
              placeholder="How was your stillness, posture, or breath today?"
              className="w-full resize-none bg-transparent text-sm focus:outline-none"
            />
          </div>

          <button
            id="complete-save-btn"
            type="button"
            onClick={() => onFinish(true, reflectionNote.trim() || undefined)}
            className="ios-press mt-5 w-full rounded-2xl py-3.5 text-base font-semibold text-white"
            style={{ backgroundColor: 'var(--ios-amber)' }}
          >
            Save to Mindful Log
          </button>
        </div>
      ) : (
        <div className="mx-auto my-auto flex w-full max-w-md flex-col items-center">
          {/* Cycle & Phase Badge */}
          <div className="mb-5 flex items-center gap-2">
            <span
              className="rounded-full px-3 py-1 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--ios-amber-soft)',
                color: 'var(--ios-amber)',
              }}
            >
              {seg.label}
            </span>
            {seg.cycle !== null && (
              <span
                className="rounded-full px-3 py-1 text-xs font-semibold"
                style={{ backgroundColor: 'var(--ios-fill)' }}
              >
                Cycle {seg.cycle} of {seg.totalCycles}
              </span>
            )}
          </div>

          {/* Circular Progress Dial */}
          <div className="relative flex h-72 w-72 items-center justify-center">
            <svg className="h-full w-full -rotate-90" viewBox="0 0 280 280">
              <circle
                cx="140"
                cy="140"
                r={radius}
                fill="none"
                stroke="var(--ios-fill)"
                strokeWidth="10"
              />
              <circle
                cx="140"
                cy="140"
                r={radius}
                fill="none"
                stroke={
                  seg.phase === 'interval2'
                    ? 'var(--ios-green)'
                    : seg.phase === 'interval3'
                      ? 'var(--ios-tint)'
                      : seg.phase === 'interval4'
                        ? '#32ade6'
                        : seg.phase === 'prep'
                          ? 'var(--ios-tint)'
                          : 'var(--ios-amber)'
                }
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeOffset}
                style={{ transition: 'stroke-dashoffset 120ms linear' }}
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <div
                id="active-countdown-clock"
                className="tabular-clock text-5xl font-semibold tracking-tight"
              >
                {formatClock(remainingSeconds)}
              </div>
              <div
                className="mt-1.5 text-xs font-medium"
                style={{ color: 'var(--ios-label-secondary)' }}
              >
                {status === 'paused' ? 'Paused' : 'In Stillness'}
              </div>
            </div>
          </div>

          {/* Up Next Pill */}
          <div
            className="mt-5 rounded-2xl px-4 py-2 text-xs font-medium"
            style={{
              backgroundColor: 'var(--ios-fill-secondary)',
              color: 'var(--ios-label-secondary)',
            }}
          >
            {snapshot.nextSegment
              ? `Up Next: ${snapshot.nextSegment.label} (${formatClock(snapshot.nextSegment.durationSeconds)})`
              : 'Final stage — Ending Bell at 00:00'}
          </div>
        </div>
      )}

      {/* Bottom Transport Controls */}
      {status !== 'completed' && (
        <div className="mx-auto flex w-full max-w-xs items-center justify-around pb-4">
          <button
            id="end-session-btn"
            type="button"
            onClick={() => onFinish(true)}
            className="ios-press flex h-14 w-14 items-center justify-center rounded-full"
            style={{ backgroundColor: 'var(--ios-fill)' }}
            aria-label="End session"
            title="End session"
          >
            <Square className="h-5 w-5 fill-current" />
          </button>

          {status === 'running' ? (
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
            className="ios-press flex h-14 w-14 items-center justify-center rounded-full"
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
