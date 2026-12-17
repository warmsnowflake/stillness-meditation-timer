import {
  CheckCircle2,
  Download,
  Flame,
  Pencil,
  PlusCircle,
  Trash2,
  Upload,
  WifiOff,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { formatHumanDuration } from '../engine/timeline'
import {
  type OfflineRuntimeStatus,
  getOfflineRuntimeStatus,
  subscribeOfflineStatus,
} from '../pwa/registerOfflineSw'
import { computePracticeStats } from '../storage/persistence'
import type { SessionLogEntry } from '../types/timer'

interface JournalStatsViewProps {
  logs: SessionLogEntry[]
  onAddManualSession: (minutes: number, note: string) => void
  onUpdateLogNote: (id: string, nextNote: string | undefined) => void
  onDeleteLog: (id: string) => void
  onExportBackup: () => void
  onImportBackup: (
    rawJson: string,
  ) => { ok: true; summary: string } | { ok: false; error: string }
}

export function JournalStatsView({
  logs,
  onAddManualSession,
  onUpdateLogNote,
  onDeleteLog,
  onExportBackup,
  onImportBackup,
}: JournalStatsViewProps) {
  const [showManualForm, setShowManualForm] = useState(false)
  const [manualMinutes, setManualMinutes] = useState(20)
  const [manualNote, setManualNote] = useState('')
  const [editingLogId, setEditingLogId] = useState<string | null>(null)
  const [editingDraft, setEditingDraft] = useState('')
  const [backupFeedback, setBackupFeedback] = useState<{
    tone: 'ok' | 'err'
    text: string
  } | null>(null)
  const [offlineStatus, setOfflineStatus] = useState<OfflineRuntimeStatus>(() =>
    getOfflineRuntimeStatus(),
  )
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    return subscribeOfflineStatus(setOfflineStatus)
  }, [])

  const stats = useMemo(() => computePracticeStats(logs), [logs])
  const maxBarMinutes = Math.max(15, ...stats.last7Days.map((d) => d.minutes))

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (manualMinutes <= 0) return
    onAddManualSession(manualMinutes, manualNote.trim())
    setManualNote('')
    setShowManualForm(false)
  }

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const res = onImportBackup(text)
      if (res.ok) {
        setBackupFeedback({ tone: 'ok', text: res.summary })
      } else {
        setBackupFeedback({ tone: 'err', text: res.error })
      }
    } catch {
      setBackupFeedback({
        tone: 'err',
        text: 'Could not read selected backup file.',
      })
    }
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

      {/* Offline Readiness & Local Data Backup */}
      <section className="ios-card space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Offline & Log Backup</h3>
            <p
              className="mt-0.5 text-xs"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              All sessions stay on-device and work in Airplane Mode.
            </p>
          </div>
          <span
            className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
            style={{
              backgroundColor: 'var(--ios-fill)',
              color: !offlineStatus.isOnline
                ? 'var(--ios-amber)'
                : offlineStatus.swReady
                  ? 'var(--ios-green)'
                  : 'var(--ios-label-secondary)',
            }}
          >
            {!offlineStatus.isOnline ? (
              <>
                <WifiOff className="h-3 w-3" />
                Offline Active
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3 w-3" />
                {offlineStatus.swReady ? 'Offline Ready' : 'On-Device'}
              </>
            )}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            id="export-backup-btn"
            type="button"
            onClick={() => {
              onExportBackup()
              setBackupFeedback({
                tone: 'ok',
                text: 'Downloaded Stillness JSON backup.',
              })
            }}
            className="ios-press inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--ios-fill)' }}
          >
            <Download className="h-3.5 w-3.5" />
            Export Backup
          </button>

          <button
            id="import-backup-btn"
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="ios-press inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--ios-fill)' }}
          >
            <Upload className="h-3.5 w-3.5" />
            Import Backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileSelected}
            className="hidden"
          />
        </div>

        {backupFeedback && (
          <p
            className="text-xs font-medium"
            style={{
              color:
                backupFeedback.tone === 'ok'
                  ? 'var(--ios-green)'
                  : '#ff3b30',
            }}
          >
            {backupFeedback.text}
          </p>
        )}
      </section>

      {/* Reflections & Manual Log Section */}
      <section>
        <div className="mb-2.5 flex items-start justify-between gap-2 px-2">
          <div>
            <h3
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--ios-amber)' }}
            >
              Slow Down, Collect your gems (revelations)
            </h3>
            <p
              className="mt-0.5 text-[11px]"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              Tap the edit icon on any session to add or refine your reflections.
            </p>
          </div>
          <button
            id="toggle-manual-log-btn"
            type="button"
            onClick={() => setShowManualForm((v) => !v)}
            className="ios-press inline-flex shrink-0 items-center gap-1 pt-0.5 text-xs font-semibold"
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
                className="tabular-clock w-20 rounded-xl px-3 py-1.5 text-right text-base font-semibold focus:outline-none"
                style={{ backgroundColor: 'var(--ios-fill)' }}
              />
            </div>
            <div>
              <label
                htmlFor="manual-note-input"
                className="mb-1 block text-xs font-semibold"
                style={{ color: 'var(--ios-amber)' }}
              >
                Slow Down, Collect your gems (revelations)
              </label>
              <textarea
                id="manual-note-input"
                rows={2}
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                placeholder="Write your gems, insights, or revelations..."
                className="w-full resize-none rounded-xl px-3 py-2 text-base focus:outline-none"
                style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
              />
            </div>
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
            Slow Down, Collect your gems (revelations) — completed sessions and reflections appear here automatically.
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
              const isEditing = editingLogId === entry.id

              return (
                <div
                  key={entry.id}
                  className={`px-4 py-3 ${
                    idx < logs.length - 1 ? 'ios-row-divider' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold">{entry.presetName}</div>
                      <div
                        className="text-xs"
                        style={{ color: 'var(--ios-label-secondary)' }}
                      >
                        {dateLabel} · {formatHumanDuration(entry.actualSeconds)}
                      </div>
                      {entry.sigilIntent && (
                        <div
                          className="mt-0.5 text-[11px] font-medium"
                          style={{ color: 'var(--ios-amber)' }}
                        >
                          Intent: {entry.sigilIntent}
                        </div>
                      )}
                      {!isEditing && entry.note && (
                        <p
                          className="mt-1.5 text-xs italic whitespace-pre-wrap"
                          style={{ color: 'var(--ios-label-secondary)' }}
                        >
                          “{entry.note}”
                        </p>
                      )}
                      {!isEditing && !entry.note && (
                        <button
                          id={`add-gem-${entry.id}`}
                          type="button"
                          onClick={() => {
                            setEditingLogId(entry.id)
                            setEditingDraft('')
                          }}
                          className="ios-press mt-1.5 inline-flex items-center gap-1 text-xs font-medium"
                          style={{ color: 'var(--ios-tint)' }}
                        >
                          <Pencil className="h-3 w-3" />
                          Collect your gems (revelations)
                        </button>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        id={`edit-log-${entry.id}`}
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            setEditingLogId(null)
                          } else {
                            setEditingLogId(entry.id)
                            setEditingDraft(entry.note ?? '')
                          }
                        }}
                        className="ios-press rounded-full p-1.5"
                        style={{
                          color: isEditing
                            ? 'var(--ios-amber)'
                            : 'var(--ios-label-tertiary)',
                        }}
                        aria-label="Edit reflection"
                        title="Edit reflection"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>

                      <button
                        id={`delete-log-${entry.id}`}
                        type="button"
                        onClick={() => onDeleteLog(entry.id)}
                        className="ios-press rounded-full p-1.5"
                        style={{ color: 'var(--ios-label-tertiary)' }}
                        aria-label="Delete log entry"
                        title="Delete log entry"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div
                      className="mt-2.5 space-y-2 rounded-xl p-3"
                      style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
                    >
                      <label
                        htmlFor={`edit-note-textarea-${entry.id}`}
                        className="block text-xs font-semibold"
                        style={{ color: 'var(--ios-amber)' }}
                      >
                        Slow Down, Collect your gems (revelations)
                      </label>
                      <textarea
                        id={`edit-note-textarea-${entry.id}`}
                        rows={3}
                        value={editingDraft}
                        onChange={(e) => setEditingDraft(e.target.value)}
                        placeholder="Write or refine your gems and revelations..."
                        className="w-full resize-none rounded-lg bg-transparent text-base focus:outline-none"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingLogId(null)}
                          className="ios-press rounded-lg px-3 py-1.5 text-xs font-semibold"
                          style={{ backgroundColor: 'var(--ios-fill)' }}
                        >
                          Cancel
                        </button>
                        <button
                          id={`save-edit-log-${entry.id}`}
                          type="button"
                          onClick={() => {
                            onUpdateLogNote(
                              entry.id,
                              editingDraft.trim() || undefined,
                            )
                            setEditingLogId(null)
                          }}
                          className="ios-press rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white"
                          style={{ backgroundColor: 'var(--ios-amber)' }}
                        >
                          Save Reflection
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
