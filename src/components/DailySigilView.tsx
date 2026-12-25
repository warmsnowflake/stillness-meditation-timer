import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  ImagePlus,
  Maximize2,
  Moon,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Timer,
  Trash2,
  Volume2,
  X,
} from 'lucide-react'
import { useRef, useState } from 'react'
import {
  createDefaultSigilTimerPreset,
  formatSigilRecommendedSummary,
  getSigilCategoryShortLabel,
} from '../data/dailySigils'
import {
  type EclipseLockoutStatus,
  formatEclipseShortDate,
} from '../engine/eclipseLockout'
import {
  buildUniformBellSettings,
  detectUniformBellSound,
  inferPhaseCount,
  presetToCalculatorFormula,
} from '../engine/formulaParser'
import {
  computeTotalSessionSeconds,
  formatHumanDuration,
} from '../engine/timeline'
import type {
  AppSettings,
  DailySigilItem,
  MeditationPreset,
  PhaseCount,
} from '../types/timer'
import { MindscapeSelectorCard } from './MindscapeSelectorCard'
import { PhaseBellTuneSelector } from './PhaseBellTuneSelector'

interface DailySigilViewProps {
  dailySigils: DailySigilItem[]
  customSigils: DailySigilItem[]
  selectedSigil: DailySigilItem
  timerPreset: MeditationPreset
  eclipseStatus: EclipseLockoutStatus
  settings: AppSettings
  onUpdateSettings: (patch: Partial<AppSettings>) => void
  onSelectSigil: (sigilId: string) => void
  onAddCustomSigil: (sigil: DailySigilItem) => void
  onDeleteCustomSigil: (sigilId: string) => void
  onUpdateTimerPreset: (
    updater: (prev: MeditationPreset) => MeditationPreset,
  ) => void
  onResetRecommendedTimer: () => void
  onNavigateToTimer: () => void
  onStartSigilSession: (preset: MeditationPreset, sigil: DailySigilItem) => void
}

function SigilNumericBox({
  id,
  ariaLabel,
  value,
  min = 0,
  max,
  prefix,
  suffix,
  onCommit,
}: {
  id: string
  ariaLabel: string
  value: number
  min?: number
  max: number
  prefix?: string
  suffix?: string
  onCommit: (next: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)

  return (
    <label
      htmlFor={id}
      className="inline-flex items-center rounded-xl px-2.5 py-1.5 transition-colors focus-within:ring-2"
      style={{
        backgroundColor: 'var(--ios-fill)',
        ['--tw-ring-color' as string]: 'var(--ios-amber)',
      }}
    >
      {prefix && (
        <span
          className="mr-1 text-xs font-bold select-none"
          style={{ color: 'var(--ios-amber)' }}
        >
          {prefix}
        </span>
      )}
      <input
        id={id}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        placeholder={String(min)}
        value={draft !== null ? draft : String(value)}
        onFocus={(e) => {
          setDraft(value === 0 && min === 0 ? '' : String(value))
          const target = e.currentTarget
          requestAnimationFrame(() => target.select())
        }}
        onBlur={() => setDraft(null)}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '')
          if (digits === '') {
            setDraft('')
            onCommit(min)
            return
          }
          const clamped = Math.max(min, Math.min(max, Number(digits)))
          setDraft(String(clamped))
          onCommit(clamped)
        }}
        aria-label={ariaLabel}
        className="tabular-clock w-8 bg-transparent text-right text-base font-bold focus:outline-none"
      />
      {suffix && (
        <span
          className="ml-0.5 text-xs font-semibold select-none"
          style={{ color: 'var(--ios-amber)' }}
        >
          {suffix}
        </span>
      )}
    </label>
  )
}

function SigilDurationRow({
  idPrefix,
  label,
  accentColor,
  totalSeconds,
  allowZero = true,
  onChangeSeconds,
}: {
  idPrefix: string
  label: string
  accentColor?: string
  totalSeconds: number
  allowZero?: boolean
  onChangeSeconds: (nextSeconds: number) => void
}) {
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60

  const commit = (nextMin: number, nextSec: number) => {
    const combined = Math.min(3600, nextMin * 60 + nextSec)
    onChangeSeconds(allowZero ? combined : Math.max(1, combined))
  }

  return (
    <div className="flex items-center justify-between gap-2 py-1.5">
      <span
        className="text-xs font-semibold uppercase tracking-wider"
        style={{ color: accentColor ?? 'var(--ios-label-secondary)' }}
      >
        {label}
      </span>

      <div className="flex items-center gap-1.5">
        <SigilNumericBox
          id={`${idPrefix}-min`}
          ariaLabel={`${label} minutes`}
          value={mins}
          max={60}
          suffix="m"
          onCommit={(nextMin) => commit(nextMin, secs)}
        />
        <SigilNumericBox
          id={`${idPrefix}-sec`}
          ariaLabel={`${label} seconds`}
          value={secs}
          max={59}
          suffix="s"
          onCommit={(nextSec) => commit(mins, nextSec)}
        />
      </div>
    </div>
  )
}

function describeEclipseDayOffset(dayOffset: number | null): string {
  if (dayOffset === 0) return 'Day of Eclipse'
  if (dayOffset === -1) return '1 Day Before Eclipse'
  if (dayOffset === -2) return '2 Days Before Eclipse'
  if (dayOffset === 1) return '1 Day After Eclipse'
  if (dayOffset === 2) return '2 Days After Eclipse'
  return 'Eclipse Window'
}

export function DailySigilView({
  dailySigils,
  customSigils,
  selectedSigil,
  timerPreset,
  eclipseStatus,
  settings,
  onUpdateSettings,
  onSelectSigil,
  onAddCustomSigil,
  onDeleteCustomSigil,
  onUpdateTimerPreset,
  onResetRecommendedTimer,
  onNavigateToTimer,
  onStartSigilSession,
}: DailySigilViewProps) {
  const [savedPhase2Sec, setSavedPhase2Sec] = useState(60)
  const [showFullPreview, setShowFullPreview] = useState(false)
  const [openInfoSigilId, setOpenInfoSigilId] = useState<string | null>(null)
  const [showAddForm, setShowAddForm] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newIntent, setNewIntent] = useState('')
  const [newDateLabel, setNewDateLabel] = useState('Daily Sigil')
  const [newGazeSec, setNewGazeSec] = useState(60)
  const [newImageDataUrl, setNewImageDataUrl] = useState<string | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const eclipsePermittedSigils = [...dailySigils, ...customSigils].filter(
    (s) => s.allowDuringEclipse,
  )
  const isLockedForEclipse =
    eclipseStatus.isRestricted && eclipsePermittedSigils.length === 0

  if (isLockedForEclipse && eclipseStatus.activeEclipse) {
    const {
      activeEclipse,
      dayOffset,
      windowStartLocal,
      eclipseDayLocal,
      windowEndLocal,
      resumesLocal,
    } = eclipseStatus

    return (
      <div className="space-y-4 pb-28">
        <section
          id="eclipse-lockout-card"
          className="ios-card overflow-hidden p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--ios-amber-soft)',
                color: 'var(--ios-amber)',
              }}
            >
              <Moon className="h-3.5 w-3.5" />
              {describeEclipseDayOffset(dayOffset)}
            </span>

            <span
              className="text-[11px] font-semibold"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              5-Day Eclipse Pause
            </span>
          </div>

          <div className="mt-4 flex flex-col items-center text-center">
            <div
              className="flex h-16 w-16 items-center justify-center rounded-full border"
              style={{
                backgroundColor: '#0b0b0d',
                borderColor: 'rgba(217, 119, 6, 0.45)',
              }}
            >
              <ShieldAlert
                className="h-7 w-7"
                style={{ color: 'var(--ios-amber)' }}
              />
            </div>

            <h2 className="mt-3.5 text-lg font-bold tracking-tight">
              Sigil work is not permitted during eclipses
            </h2>

            <p
              className="mt-1.5 max-w-sm text-sm leading-relaxed"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              Daily sigil gazing is paused for{' '}
              <strong style={{ color: 'var(--ios-label)' }}>
                2 days before, the day of, and 2 days after
              </strong>{' '}
              every solar or lunar eclipse.
            </p>
          </div>

          <div
            className="mt-4 space-y-2 rounded-2xl p-3.5 text-xs"
            style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span style={{ color: 'var(--ios-label-secondary)' }}>
                Active Eclipse
              </span>
              <span className="font-semibold">
                {activeEclipse.label}
                {eclipseDayLocal
                  ? ` · ${formatEclipseShortDate(eclipseDayLocal)}`
                  : ''}
              </span>
            </div>

            {windowStartLocal && windowEndLocal && (
              <div className="flex items-center justify-between gap-2">
                <span style={{ color: 'var(--ios-label-secondary)' }}>
                  Pause Window
                </span>
                <span className="font-semibold">
                  {formatEclipseShortDate(windowStartLocal)} –{' '}
                  {formatEclipseShortDate(windowEndLocal)}
                </span>
              </div>
            )}

            {resumesLocal && (
              <div className="flex items-center justify-between gap-2">
                <span style={{ color: 'var(--ios-label-secondary)' }}>
                  Sigil Practice Resumes
                </span>
                <span
                  className="font-bold"
                  style={{ color: 'var(--ios-amber)' }}
                >
                  {formatEclipseShortDate(resumesLocal)}
                </span>
              </div>
            )}
          </div>

          <p
            className="mt-3.5 rounded-xl px-3 py-2.5 text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--ios-fill)',
              color: 'var(--ios-label-secondary)',
            }}
          >
            Special eclipse protection sigils permitted during eclipse windows
            will be integrated in an upcoming release. Until then, quiet breath
            meditation and silent stillness remain available.
          </p>

          <button
            id="eclipse-open-breath-timer-btn"
            type="button"
            onClick={onNavigateToTimer}
            className="ios-press mt-4 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold text-white shadow-sm"
            style={{ backgroundColor: 'var(--ios-tint)' }}
          >
            <Timer className="h-4 w-4" />
            Open Breath & Meditation Timer
          </button>
        </section>
      </div>
    )
  }

  const phaseCount = inferPhaseCount(timerPreset)
  const totalSeconds = computeTotalSessionSeconds(timerPreset)
  const formulaPreview = presetToCalculatorFormula(timerPreset)
  const recommendedDefault = createDefaultSigilTimerPreset(selectedSigil)
  const isTimerCustomized =
    phaseCount !== recommendedDefault.phaseCount ||
    timerPreset.prepSeconds !== recommendedDefault.prepSeconds ||
    timerPreset.interval1Seconds !== recommendedDefault.interval1Seconds ||
    timerPreset.interval2Seconds !== recommendedDefault.interval2Seconds ||
    (timerPreset.interval3Seconds ?? 0) !==
      (recommendedDefault.interval3Seconds ?? 0) ||
    (timerPreset.interval4Seconds ?? 0) !==
      (recommendedDefault.interval4Seconds ?? 0) ||
    timerPreset.repeatCount !== recommendedDefault.repeatCount ||
    Boolean(timerPreset.continuousRepeat) !==
      Boolean(recommendedDefault.continuousRepeat) ||
    timerPreset.coolDownSeconds !== recommendedDefault.coolDownSeconds

  const isMoreInfoOpen = openInfoSigilId === selectedSigil.id
  const moreInfoParagraphs = selectedSigil.moreInfoText
    ? selectedSigil.moreInfoText
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
    : []

  const patchTimer = (patch: Partial<MeditationPreset>) => {
    if (
      patch.interval2Seconds &&
      patch.interval2Seconds > 0 &&
      (patch.phaseCount ?? phaseCount) === 2
    ) {
      setSavedPhase2Sec(patch.interval2Seconds)
    }
    onUpdateTimerPreset((prev) => {
      const baseBell = prev.interval1Bell ?? {
        sound: 'tibetan-bowl',
        strikes: 1,
      }
      return {
        ...prev,
        id: `preset-${selectedSigil.id}`,
        name: `Daily Sigil · ${selectedSigil.title}`,
        interval1Label: prev.interval1Label || 'Phase 1',
        interval2Label: prev.interval2Label || 'Phase 2',
        interval3Label: prev.interval3Label || 'Phase 3',
        interval4Label: prev.interval4Label || 'Phase 4',
        interval2Bell: prev.interval2Bell ?? baseBell,
        interval3Bell: prev.interval3Bell ?? baseBell,
        interval4Bell: prev.interval4Bell ?? baseBell,
        suppressFinalIntervalBell: true,
        ...patch,
      }
    })
  }

  const handleSelectPhaseCount = (nextCount: PhaseCount) => {
    const rec = selectedSigil.recommendedTimerPreset
    if (nextCount === 1) {
      if (timerPreset.interval2Seconds > 0 && phaseCount === 2) {
        setSavedPhase2Sec(timerPreset.interval2Seconds)
      }
      patchTimer({
        phaseCount: 1,
        interval1Label: rec?.interval1Label || 'Gaze',
        interval1Seconds:
          timerPreset.interval1Seconds > 0
            ? timerPreset.interval1Seconds
            : selectedSigil.defaultGazeSeconds || 60,
        interval2Seconds: 0,
        interval3Seconds: 0,
        interval4Seconds: 0,
      })
      return
    }

    if (nextCount === 2) {
      const useRecTwoPhase = rec && rec.phaseCount >= 2 && rec.interval2Seconds > 0
      patchTimer({
        phaseCount: 2,
        interval1Label: useRecTwoPhase ? rec.interval1Label : 'Stare',
        interval1Seconds: useRecTwoPhase
          ? rec.interval1Seconds
          : timerPreset.interval1Seconds >= 15
            ? timerPreset.interval1Seconds
            : selectedSigil.defaultGazeSeconds || 60,
        interval2Label: useRecTwoPhase ? rec.interval2Label : 'Breath Hold',
        interval2Seconds: useRecTwoPhase
          ? rec.interval2Seconds
          : Math.max(5, savedPhase2Sec || 60),
        interval3Seconds: 0,
        interval4Seconds: 0,
        repeatCount: useRecTwoPhase ? rec.repeatCount : timerPreset.repeatCount,
      })
      return
    }

    if (nextCount === 3) {
      patchTimer({
        phaseCount: 3,
        interval1Label: 'Phase 1',
        interval1Seconds: 5,
        interval2Label: 'Phase 2',
        interval2Seconds: 20,
        interval3Label: 'Phase 3',
        interval3Seconds: 10,
        interval4Seconds: 0,
      })
      return
    }

    patchTimer({
      phaseCount: 4,
      interval1Label: 'Phase 1',
      interval1Seconds: 7,
      interval2Label: 'Phase 2',
      interval2Seconds: 7,
      interval3Label: 'Phase 3',
      interval3Seconds: 7,
      interval4Label: 'Phase 4',
      interval4Seconds: 7,
    })
  }

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploadError(null)

    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const maxDim = 800
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h)
          setNewImageDataUrl(canvas.toDataURL('image/jpeg', 0.88))
        }
      }
      img.onerror = () => setUploadError('Could not load selected image.')
      img.src = String(reader.result)
    }
    reader.onerror = () => setUploadError('Could not read selected image file.')
    reader.readAsDataURL(file)
  }

  const handleCreateCustomSigil = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newImageDataUrl || !newTitle.trim() || !newIntent.trim()) {
      setUploadError('Please provide a sigil image, title, and intent.')
      return
    }
    const created: DailySigilItem = {
      id: `sigil-custom-${Date.now()}`,
      dateLabel: newDateLabel.trim() || 'Daily Sigil',
      title: newTitle.trim(),
      intent: newIntent.trim(),
      imageUrl: newImageDataUrl,
      sourceAttribution: 'Daily Sigil Practice',
      defaultGazeSeconds: Math.max(5, newGazeSec || 60),
      isCustom: true,
    }
    onAddCustomSigil(created)
    setNewTitle('')
    setNewIntent('')
    setNewImageDataUrl(null)
    setUploadError(null)
    setShowAddForm(false)
  }

  const p1RawLabel =
    timerPreset.interval1Label && timerPreset.interval1Label !== 'Phase 1'
      ? `Phase 1 · ${timerPreset.interval1Label}`
      : 'Phase 1 · Gaze'
  const p2RawLabel =
    timerPreset.interval2Label && timerPreset.interval2Label !== 'Phase 2'
      ? `Phase 2 · ${timerPreset.interval2Label}`
      : 'Phase 2'

  return (
    <div className="space-y-4 pb-28">
      {/* Today's 3 Daily Sigils Chooser Header */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold tracking-tight">
              Today&apos;s 3 Daily Sigils
            </h2>
            <p
              className="text-[11px]"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              Choose 1 of today&apos;s 3 rotating sigils to practice
            </p>
          </div>

          <button
            id="toggle-add-daily-sigil-btn"
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="ios-press inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--ios-fill)',
              color: 'var(--ios-tint)',
            }}
          >
            <ImagePlus className="h-3.5 w-3.5" />
            {showAddForm ? 'Close' : 'Add Sigil'}
          </button>
        </div>

        {/* 3-Card Daily Sigil Grid */}
        <div
          id="daily-three-sigils-grid"
          className="grid grid-cols-3 gap-2"
        >
          {dailySigils.map((item, idx) => {
            const active = item.id === selectedSigil.id
            return (
              <button
                key={item.id}
                id={`select-sigil-${item.id}`}
                type="button"
                onClick={() => onSelectSigil(item.id)}
                className="ios-press flex flex-col overflow-hidden rounded-2xl border p-2 text-left transition-all"
                style={{
                  backgroundColor: 'var(--ios-card)',
                  borderColor: active
                    ? 'var(--ios-amber)'
                    : 'var(--ios-separator)',
                  boxShadow: active
                    ? '0 0 0 1.5px var(--ios-amber)'
                    : undefined,
                }}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span
                    className="truncate text-[9px] font-bold uppercase tracking-wider"
                    style={{
                      color: active
                        ? 'var(--ios-amber)'
                        : 'var(--ios-label-secondary)',
                    }}
                  >
                    {getSigilCategoryShortLabel(item.category)}
                  </span>
                  <span
                    className="shrink-0 rounded-full px-1.5 py-0.2 text-[9px] font-bold"
                    style={{
                      backgroundColor: active
                        ? 'var(--ios-amber)'
                        : 'var(--ios-fill)',
                      color: active ? '#ffffff' : 'var(--ios-label-secondary)',
                    }}
                  >
                    #{idx + 1}
                  </span>
                </div>

                <div
                  className="mt-1.5 flex h-20 w-full items-center justify-center overflow-hidden rounded-xl p-1"
                  style={{ backgroundColor: '#0b0b0d' }}
                >
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    loading="lazy"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>

                <span className="mt-1.5 line-clamp-2 text-[11px] font-semibold leading-tight">
                  {item.title}
                </span>

                <span
                  className="mt-auto pt-1 text-[10px] font-medium truncate"
                  style={{ color: 'var(--ios-amber)' }}
                >
                  {formatSigilRecommendedSummary(item)}
                </span>
              </button>
            )
          })}
        </div>

        {/* Optional User-Added Custom Sigils Strip */}
        {customSigils.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5 pb-0.5 whitespace-nowrap">
            <span
              className="text-[10px] font-semibold uppercase tracking-wider pr-1"
              style={{ color: 'var(--ios-label-tertiary)' }}
            >
              Saved:
            </span>
            {customSigils.map((item) => {
              const active = item.id === selectedSigil.id
              return (
                <button
                  key={item.id}
                  id={`select-sigil-${item.id}`}
                  type="button"
                  onClick={() => onSelectSigil(item.id)}
                  className="ios-press rounded-full px-3 py-1 text-xs font-semibold"
                  style={{
                    backgroundColor: active
                      ? 'var(--ios-amber)'
                      : 'var(--ios-card)',
                    color: active ? '#ffffff' : 'var(--ios-label)',
                  }}
                >
                  {item.title}
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* Add New Custom Daily Sigil Sheet */}
      {showAddForm && (
        <form
          onSubmit={handleCreateCustomSigil}
          className="ios-card space-y-3 p-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Add Custom Sigil</h3>
            <span
              className="text-[11px]"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              Saved on-device
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={newDateLabel}
              onChange={(e) => setNewDateLabel(e.target.value)}
              placeholder="Badge (e.g. Custom Sigil)"
              className="rounded-xl px-3 py-2 text-base focus:outline-none"
              style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
            />
            <div
              className="flex items-center justify-between rounded-xl px-3 py-2 text-xs"
              style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
            >
              <span style={{ color: 'var(--ios-label-secondary)' }}>
                Default (s)
              </span>
              <input
                type="number"
                min={5}
                max={3600}
                value={newGazeSec}
                onChange={(e) => setNewGazeSec(Number(e.target.value))}
                className="tabular-clock w-14 bg-transparent text-right text-base font-semibold focus:outline-none"
              />
            </div>
          </div>

          <input
            id="new-sigil-title-input"
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Sigil Name"
            className="w-full rounded-xl px-3 py-2 text-base focus:outline-none"
            style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
          />

          <textarea
            id="new-sigil-intent-input"
            rows={2}
            value={newIntent}
            onChange={(e) => setNewIntent(e.target.value)}
            placeholder="Sigil Intent"
            className="w-full resize-none rounded-xl px-3 py-2 text-base focus:outline-none"
            style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="ios-press inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
              style={{ backgroundColor: 'var(--ios-fill)' }}
            >
              <ImagePlus className="h-3.5 w-3.5" />
              {newImageDataUrl ? 'Change Sigil Image' : 'Choose Sigil Image'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            <button
              id="save-new-sigil-btn"
              type="submit"
              className="ios-press flex-1 rounded-xl py-2.5 text-xs font-semibold text-white"
              style={{ backgroundColor: 'var(--ios-amber)' }}
            >
              Save Daily Sigil
            </button>
          </div>

          {newImageDataUrl && (
            <img
              src={newImageDataUrl}
              alt="New sigil preview"
              className="mx-auto h-28 w-28 rounded-xl object-contain"
            />
          )}

          {uploadError && (
            <p
              className="text-xs font-medium"
              style={{ color: 'var(--ios-danger)' }}
            >
              {uploadError}
            </p>
          )}
        </form>
      )}

      {/* Featured Selected Sigil Artwork, Word of Power & Gazing Instructions */}
      <section className="ios-card overflow-hidden p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--ios-amber-soft)',
                color: 'var(--ios-amber)',
              }}
            >
              <Sparkles className="h-3 w-3" />
              {selectedSigil.dateLabel}
            </div>
            <h2 className="mt-1.5 text-lg font-bold tracking-tight">
              {selectedSigil.title}
            </h2>
            {selectedSigil.sourceAttribution && (
              <p
                className="text-[11px]"
                style={{ color: 'var(--ios-label-tertiary)' }}
              >
                {selectedSigil.sourceAttribution}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              id="expand-sigil-preview-btn"
              type="button"
              onClick={() => setShowFullPreview(true)}
              className="ios-press rounded-full p-2"
              style={{ backgroundColor: 'var(--ios-fill)' }}
              aria-label="Preview sigil full screen"
              title="Preview sigil full screen"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            {selectedSigil.isCustom && (
              <button
                type="button"
                onClick={() => onDeleteCustomSigil(selectedSigil.id)}
                className="ios-press rounded-full p-2"
                style={{
                  backgroundColor: 'var(--ios-fill)',
                  color: 'var(--ios-danger)',
                }}
                aria-label="Delete custom sigil"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Sigil Intent Banner */}
        <div
          className="mt-3 rounded-xl px-3.5 py-2.5"
          style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
        >
          <div
            className="text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ios-amber)' }}
          >
            Sigil Intent
          </div>
          <p className="mt-0.5 text-sm font-medium leading-snug">
            {selectedSigil.intent}
          </p>
        </div>

        {/* Uncropped Full-Plate Sigil Artwork Frame */}
        <div className="mt-3.5 flex flex-col items-center">
          <button
            type="button"
            onClick={() => setShowFullPreview(true)}
            className="group relative mx-auto flex w-full max-w-[320px] items-center justify-center overflow-hidden rounded-2xl border p-2 shadow-sm focus:outline-none"
            style={{
              borderColor: 'var(--ios-separator)',
              backgroundColor: '#0b0b0d',
            }}
          >
            <img
              id="daily-sigil-artwork"
              src={selectedSigil.imageUrl}
              alt={selectedSigil.title}
              className="max-h-[320px] w-full rounded-xl object-contain"
            />
          </button>

          {/* Word of Power / Below-Sigil Chant Prompt */}
          {(selectedSigil.belowSigilPrompt || selectedSigil.wordOfPower) && (
            <div
              id="sigil-word-of-power-banner"
              className="mt-3 w-full rounded-xl border px-3.5 py-2.5 text-center"
              style={{
                backgroundColor: 'var(--ios-amber-soft)',
                borderColor: 'rgba(217, 119, 6, 0.32)',
              }}
            >
              <div
                className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--ios-amber)' }}
              >
                <Volume2 className="h-3 w-3" />
                Word of Power
              </div>
              <p className="mt-0.5 text-sm font-bold tracking-wide">
                {selectedSigil.belowSigilPrompt ?? selectedSigil.wordOfPower}
              </p>
            </div>
          )}

          {/* Gazing, Breathing & Blinking Instructions */}
          <div
            className="mt-3 w-full space-y-2 rounded-xl px-3.5 py-2.5"
            style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
          >
            <div className="flex items-start gap-2 text-xs leading-relaxed">
              <Eye
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--ios-amber)' }}
              />
              <span>
                {selectedSigil.practiceNote ? (
                  selectedSigil.practiceNote
                ) : (
                  <>
                    Gaze softly at the sigil for{' '}
                    <strong style={{ color: 'var(--ios-label)' }}>
                      {formatHumanDuration(timerPreset.interval1Seconds)}
                    </strong>{' '}
                    (customizable below).
                  </>
                )}
              </span>
            </div>

            {selectedSigil.closingAction && (
              <div
                id="sigil-closing-action-pill"
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--ios-card)',
                  color: 'var(--ios-amber)',
                }}
              >
                <Sparkles className="h-3 w-3 shrink-0" />
                <span>Closing Cue: {selectedSigil.closingAction}</span>
              </div>
            )}
          </div>

          {/* Collapsible Teaching / More Info Drawer */}
          {moreInfoParagraphs.length > 0 && (
            <div
              className="mt-2.5 w-full overflow-hidden rounded-xl border"
              style={{ borderColor: 'var(--ios-separator)' }}
            >
              <button
                id="toggle-sigil-more-info-btn"
                type="button"
                onClick={() =>
                  setOpenInfoSigilId((prev) =>
                    prev === selectedSigil.id ? null : selectedSigil.id,
                  )
                }
                className="ios-press flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold"
                style={{ backgroundColor: 'var(--ios-fill)' }}
                aria-expanded={isMoreInfoOpen}
              >
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen
                    className="h-3.5 w-3.5"
                    style={{ color: 'var(--ios-amber)' }}
                  />
                  Sigil Teaching &amp; Instructions
                </span>
                {isMoreInfoOpen ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>

              {isMoreInfoOpen && (
                <div
                  id="sigil-more-info-drawer"
                  className="max-h-72 space-y-2.5 overflow-y-auto px-3.5 py-3 text-xs leading-relaxed"
                  style={{
                    backgroundColor: 'var(--ios-fill-secondary)',
                    color: 'var(--ios-label-secondary)',
                  }}
                >
                  {moreInfoParagraphs.map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Customizable 1–4 Phase Sigil Timer Card */}
      <section className="ios-card p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">Sigil Gaze &amp; Phase Timer</h3>
            <p
              className="text-[11px]"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              Recommended: {formatSigilRecommendedSummary(selectedSigil)}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isTimerCustomized && (
              <button
                id="reset-sigil-timer-btn"
                type="button"
                onClick={onResetRecommendedTimer}
                className="ios-press inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--ios-fill)',
                  color: 'var(--ios-amber)',
                }}
                title="Restore recommended timer for this sigil"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
            <div className="text-right">
              <span
                className="text-xs font-medium"
                style={{ color: 'var(--ios-label-secondary)' }}
              >
                Total:{' '}
              </span>
              <span className="tabular-clock text-sm font-bold">
                {formatHumanDuration(totalSeconds)}
              </span>
            </div>
          </div>
        </div>

        {/* 1 to 4 Phase Segmented Selector */}
        <div
          className="mt-3 grid grid-cols-4 gap-1 rounded-xl p-1 text-xs font-semibold"
          style={{ backgroundColor: 'var(--ios-fill)' }}
        >
          {([1, 2, 3, 4] as PhaseCount[]).map((count) => {
            const active = phaseCount === count
            return (
              <button
                key={count}
                id={`sigil-phase-count-${count}`}
                type="button"
                onClick={() => handleSelectPhaseCount(count)}
                className="ios-press rounded-lg py-1.5 transition-all"
                style={{
                  backgroundColor: active ? 'var(--ios-card)' : 'transparent',
                  color: active
                    ? 'var(--ios-label)'
                    : 'var(--ios-label-secondary)',
                }}
              >
                {count === 1 ? '1 Phase' : `${count} Phases`}
              </button>
            )
          })}
        </div>

        {/* Live Formula Summary */}
        <div
          className="mt-2.5 flex items-center justify-between rounded-xl px-3 py-2"
          style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
        >
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            Formula
          </span>
          <span
            id="sigil-formula-readout"
            className="tabular-clock text-sm font-bold"
          >
            {formulaPreview}
          </span>
        </div>

        {/* Numeric m / s Inputs for Phases 1..4 */}
        <div className="mt-2 divide-y divide-[var(--ios-separator)]">
          <SigilDurationRow
            idPrefix="sigil-start"
            label="Start +"
            totalSeconds={timerPreset.prepSeconds}
            allowZero
            onChangeSeconds={(sec) => patchTimer({ prepSeconds: sec })}
          />

          <div className="py-1">
            <SigilDurationRow
              idPrefix="sigil-p1"
              label={phaseCount >= 2 ? `( ${p1RawLabel} +` : `( ${p1RawLabel} )`}
              accentColor="var(--ios-amber)"
              totalSeconds={timerPreset.interval1Seconds}
              allowZero={false}
              onChangeSeconds={(sec) => patchTimer({ interval1Seconds: sec })}
            />

            {phaseCount >= 2 && (
              <SigilDurationRow
                idPrefix="sigil-p2"
                label={phaseCount === 2 ? `${p2RawLabel} )` : `${p2RawLabel} +`}
                accentColor="var(--ios-green)"
                totalSeconds={timerPreset.interval2Seconds}
                allowZero={false}
                onChangeSeconds={(sec) => patchTimer({ interval2Seconds: sec })}
              />
            )}

            {phaseCount >= 3 && (
              <SigilDurationRow
                idPrefix="sigil-p3"
                label={phaseCount === 3 ? 'Phase 3 )' : 'Phase 3 +'}
                accentColor="var(--ios-tint)"
                totalSeconds={timerPreset.interval3Seconds ?? 10}
                allowZero={false}
                onChangeSeconds={(sec) => patchTimer({ interval3Seconds: sec })}
              />
            )}

            {phaseCount >= 4 && (
              <SigilDurationRow
                idPrefix="sigil-p4"
                label="Phase 4 )"
                accentColor="#32ade6"
                totalSeconds={timerPreset.interval4Seconds ?? 7}
                allowZero={false}
                onChangeSeconds={(sec) => patchTimer({ interval4Seconds: sec })}
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 py-1.5">
              <span
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--ios-label-secondary)' }}
              >
                Repeat ×
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  id="sigil-continuous-repeat-btn"
                  type="button"
                  onClick={() =>
                    patchTimer({
                      continuousRepeat: !timerPreset.continuousRepeat,
                    })
                  }
                  className="ios-press rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: timerPreset.continuousRepeat
                      ? 'var(--ios-amber)'
                      : 'var(--ios-fill-secondary)',
                    color: timerPreset.continuousRepeat
                      ? '#ffffff'
                      : 'var(--ios-label-secondary)',
                  }}
                >
                  ∞ Keep Going
                </button>
                {!timerPreset.continuousRepeat && (
                  <SigilNumericBox
                    id="sigil-repeat-count"
                    ariaLabel="Repeat cycles"
                    value={timerPreset.repeatCount}
                    min={1}
                    max={99}
                    prefix="×"
                    onCommit={(nextRepeat) =>
                      patchTimer({ repeatCount: nextRepeat })
                    }
                  />
                )}
              </div>
            </div>
          </div>

          <SigilDurationRow
            idPrefix="sigil-end"
            label="+ End"
            totalSeconds={timerPreset.coolDownSeconds}
            allowZero
            onChangeSeconds={(sec) => patchTimer({ coolDownSeconds: sec })}
          />
        </div>

        <div
          className="mt-3 border-t pt-3"
          style={{ borderColor: 'var(--ios-separator)' }}
        >
          <PhaseBellTuneSelector
            selectedSound={detectUniformBellSound(timerPreset)}
            volume={settings.volume}
            onVolumeChange={(vol) => onUpdateSettings({ volume: vol })}
            onSelectSound={(sound) => patchTimer(buildUniformBellSettings(sound))}
          />
        </div>

        <button
          id="begin-sigil-session-btn"
          type="button"
          onClick={() =>
            onStartSigilSession(
              {
                ...timerPreset,
                name: `Daily Sigil · ${selectedSigil.title}`,
              },
              selectedSigil,
            )
          }
          className="ios-press mt-3.5 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold text-white shadow-sm"
          style={{ backgroundColor: 'var(--ios-amber)' }}
        >
          <Play className="h-4 w-4 fill-current" />
          Begin Sigil Meditation
        </button>
      </section>

      {/* Pre-Session Breathwork Visualization & Soft Meditative Music */}
      <MindscapeSelectorCard
        settings={settings}
        onUpdateSettings={onUpdateSettings}
      />

      {/* Upcoming Eclipse Awareness Footer */}
      {eclipseStatus.nextUpcomingEclipse && (
        <div
          className="flex items-center justify-center gap-1.5 px-2 text-center text-[11px]"
          style={{ color: 'var(--ios-label-tertiary)' }}
        >
          <Moon className="h-3 w-3 shrink-0" />
          <span>
            Next eclipse pause: {eclipseStatus.nextUpcomingEclipse.label} (
            {formatEclipseShortDate(
              new Date(eclipseStatus.nextUpcomingEclipse.peakUtc),
            )}{' '}
            ± 2 days)
          </span>
        </div>
      )}

      {/* Full-Screen Sigil Preview Lightbox */}
      {showFullPreview && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/95 p-5"
          onClick={() => setShowFullPreview(false)}
        >
          <button
            type="button"
            onClick={() => setShowFullPreview(false)}
            className="absolute top-6 right-5 rounded-full bg-white/15 p-2.5 text-white"
            aria-label="Close sigil preview"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={selectedSigil.imageUrl}
            alt={selectedSigil.title}
            className="max-h-[72vh] w-full max-w-md rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          {(selectedSigil.belowSigilPrompt || selectedSigil.wordOfPower) && (
            <p
              className="mt-3 text-center text-xs font-bold tracking-wider uppercase"
              style={{ color: 'var(--ios-amber)' }}
            >
              {selectedSigil.belowSigilPrompt ?? selectedSigil.wordOfPower}
            </p>
          )}
          <p className="mt-2 max-w-sm text-center text-sm font-medium text-white/85">
            {selectedSigil.intent}
          </p>
        </div>
      )}
    </div>
  )
}
