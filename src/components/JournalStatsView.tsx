import { Flame, PlusCircle, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatHumanDuration } from '../engine/timeline'
import { computePracticeStats } from '../storage/persistence'
import type { SessionLogEntry } from '../types/timer'

interface JournalStatsViewProps {
  logs: SessionLogEntry[]
  onAddManualSession: (minutes: number, note: string) => void
  onDeleteLog: (id: string) => void
}

export function JournalStatsView({
  logs,
  onAddManualSession,
  onDeleteLog,
}: JournalStatsViewProps) {
  const [showManualForm, setShowManualForm] = useState(false)
  const [manualMinutes, setManualMinutes] = useState(20)
  const [manualNote, setManualNote] = useState('')

  const stats = useMemo(() => computePracticeStats(logs), [logs])
  const maxBarMinutes = Math.max(15, ...stats.last7Days.map((d) => d.minutes))

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (manualMinutes <= 0) return
    onAddManualSession(manualMinutes, manualNote.trim())
    setManualNote('')
    setShowManualForm(false)
  }

  return (
    <div className="space-y-5 pb-28">
      {/* KPI Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="ios-card p-3.5">
          <div
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            Streak
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <Flame className="h-4 w-4 self-center" style={{ color: 'var(--ios-amber)' }} />
            <span className="tabular-clock text-2xl font-bold">
              {stats.currentStreakDays}
            </span>
            <span
              className="text-xs"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              d
            </span>
          </div>
        </div>

        <div className="ios-card p-3.5">
          <div
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            Mindful Min
          </div>
          <div className="tabular-clock mt-1 text-2xl font-bold">
            {stats.totalMinutes}
          </div>
        </div>

        <div className="ios-card p-3.5">
          <div
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            Sessions
          </div>
          <div className="tabular-clock mt-1 text-2xl font-bold">
            {stats.totalSessions}
          </div>
        </div>
      </div>

      {/* 7-Day Practice Bar Chart */}
      <section className="ios-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Last 7 Days</h3>
          <span
            className="text-xs font-medium"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            Today: {stats.todayMinutes} min
          </span>
        </div>
        <div className="grid grid-cols-7 items-end gap-2 pt-2" style={{ height: '124px' }}>
          {stats.last7Days.map((day) => {
            const pct = Math.max(6, Math.round((day.minutes / maxBarMinutes) * 100))
            return (
              <div
                key={day.dateKey}
                className="flex h-full flex-col items-center justify-end gap-1.5"
              >
                <span
                  className="tabular-clock text-[11px]"
                  style={{ color: 'var(--ios-label-secondary)' }}
                >
                  {day.minutes > 0 ? `${day.minutes}m` : ''}
                </span>
                <div
                  className="w-full max-w-[26px] rounded-t-lg transition-all"
                  style={{
                    height: `${pct}%`,
                    backgroundColor:
                      day.minutes > 0
                        ? 'var(--ios-amber)'
                        : 'var(--ios-fill)',
                  }}
                />
                <span
                  className="text-[11px] font-medium"
                  style={{ color: 'var(--ios-label-secondary)' }}
                >
                  {day.label}
                </span>
              </div>
            )
          })}
        </div>
      </section>

      {/* Manual Log Action */}
      <section>
        <div className="mb-2 flex items-center justify-between px-2">
          <h3
            className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            Session History
          </h3>
          <button
            id="toggle-manual-log-btn"
            type="button"
            onClick={() => setShowManualForm((v) => !v)}
            className="ios-press inline-flex items-center gap-1 text-xs font-semibold"
            style={{ color: 'var(--ios-tint)' }}
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Log Manual Sit
          </button>
        </div>

        {showManualForm && (
          <form onSubmit={handleManualSubmit} className="ios-card mb-3 space-y-3 p-4">
            <div className="flex items-center justify-between">
              <label htmlFor="manual-minutes-input" className="text-sm font-medium">
                Duration (minutes)
              </label>
              <input
                id="manual-minutes-input"
                type="number"
                min={1}
                max={600}
                value={manualMinutes}
                onChange={(e) => setManualMinutes(Number(e.target.value))}
                className="tabular-clock w-20 rounded-xl px-3 py-1.5 text-right text-sm font-semibold focus:outline-none"
                style={{ backgroundColor: 'var(--ios-fill)' }}
              />
            </div>
            <input
              id="manual-note-input"
              type="text"
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              placeholder="Optional note (e.g., Morning outdoor sit)"
              className="w-full rounded-xl px-3 py-2 text-sm focus:outline-none"
              style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
            />
            <button
              id="submit-manual-log-btn"
              type="submit"
              className="ios-press w-full rounded-xl py-2.5 text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--ios-tint)' }}
            >
              Add to Mindful Log
            </button>
          </form>
        )}

        {logs.length === 0 ? (
          <div
            className="ios-card px-4 py-8 text-center text-sm"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            Completed sessions appear here automatically with your notes and mindful minutes.
          </div>
        ) : (
          <div className="ios-card overflow-hidden">
            {logs.map((entry, idx) => {
              const dateLabel = new Date(entry.completedAt).toLocaleString(
                undefined,
                {
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                },
              )
              return (
                <div
                  key={entry.id}
                  className={`flex items-start justify-between gap-3 px-4 py-3 ${
                    idx < logs.length - 1 ? 'ios-row-divider' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">{entry.presetName}</div>
                    <div
                      className="text-xs"
                      style={{ color: 'var(--ios-label-secondary)' }}
                    >
                      {dateLabel} · {formatHumanDuration(entry.actualSeconds)}
                    </div>
                    {entry.note && (
                      <p
                        className="mt-1 text-xs italic"
                        style={{ color: 'var(--ios-label-secondary)' }}
                      >
                        “{entry.note}”
                      </p>
                    )}
                  </div>
                  <button
                    id={`delete-log-${entry.id}`}
                    type="button"
                    onClick={() => onDeleteLog(entry.id)}
                    className="ios-press rounded-full p-1.5"
                    style={{ color: 'var(--ios-label-tertiary)' }}
                    aria-label="Delete log entry"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
