import {
  Bell,
  BookmarkPlus,
  Minus,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Wind,
} from 'lucide-react'
import { useMemo } from 'react'
import {
  CLEANSING_EXHALE_COUNTS,
  CLEANSING_INHALE_COUNTS,
  computeLivingSoulSummary,
  DEFAULT_LIVING_SOUL_CONFIG,
  sanitizeLivingSoulConfig,
} from '../engine/livingSoul'
import { formatHumanDuration } from '../engine/timeline'
import type {
  AppSettings,
  LivingSoulChimeMode,
  LivingSoulConfig,
} from '../types/timer'
import { MindscapeSelectorCard } from './MindscapeSelectorCard'
import { PhaseBellTuneSelector } from './PhaseBellTuneSelector'

interface LivingSoulViewProps {
  config: LivingSoulConfig
  settings: AppSettings
  onChangeConfig: (next: LivingSoulConfig) => void
  onUpdateSettings: (patch: Partial<AppSettings>) => void
  onStartLivingSoul: () => void
  onSaveToRoutines: () => void
}

const LOOP_PRESETS = [1, 2, 3, 5] as const
const TEMPO_OPTIONS: Array<{ value: number; label: string; tag: string }> = [
  { value: 0.8, label: '0.8s', tag: 'Brisk' },
  { value: 1.0, label: '1.0s', tag: 'Standard' },
  { value: 1.2, label: '1.2s', tag: 'Slow' },
  { value: 1.5, label: '1.5s', tag: 'Deep' },
]

const CHIME_OPTIONS: Array<{
  id: LivingSoulChimeMode
  label: string
  hint: string
}> = [
  {
    id: 'stage-chimes',
    label: 'Stage Chimes',
    hint: 'Rings your selected bell tune at Cleansing, Ascending, Descending & Rest',
  },
  {
    id: 'breath-turns',
    label: 'Every Breath Turn',
    hint: 'Rings your selected bell tune at every Inhale/Exhale turn (eyes-closed)',
  },
  {
    id: 'silent',
    label: 'Silent Bells',
    hint: 'Visual pacer & meditative music only',
  },
]

export function LivingSoulView({
  config,
  settings,
  onChangeConfig,
  onUpdateSettings,
  onStartLivingSoul,
  onSaveToRoutines,
}: LivingSoulViewProps) {
  const cfg = useMemo(() => sanitizeLivingSoulConfig(config), [config])
  const summary = useMemo(() => computeLivingSoulSummary(cfg), [cfg])

  const patchConfig = (patch: Partial<LivingSoulConfig>) => {
    onChangeConfig(sanitizeLivingSoulConfig({ ...cfg, ...patch }))
  }

  const isDefault =
    cfg.cleansingBreaths === DEFAULT_LIVING_SOUL_CONFIG.cleansingBreaths &&
    cfg.peakCount === DEFAULT_LIVING_SOUL_CONFIG.peakCount &&
    cfg.pyramidLoops === DEFAULT_LIVING_SOUL_CONFIG.pyramidLoops &&
    cfg.restBreaths === DEFAULT_LIVING_SOUL_CONFIG.restBreaths &&
    cfg.secondsPerCount === DEFAULT_LIVING_SOUL_CONFIG.secondsPerCount

  const pyramidBars = useMemo(() => {
    const asc = Array.from({ length: cfg.peakCount }, (_, i) => ({
      key: `asc-${i + 1}`,
      rung: i + 1,
      side: 'asc' as const,
    }))
    const desc = Array.from({ length: cfg.peakCount }, (_, i) => ({
      key: `desc-${cfg.peakCount - i}`,
      rung: cfg.peakCount - i,
      side: 'desc' as const,
    }))
    return [...asc, ...desc]
  }, [cfg.peakCount])

  return (
    <div className="space-y-4 pb-28">
      {/* 1. Hero Architecture Card */}
      <section className="ios-card overflow-hidden p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--ios-amber-soft)',
                color: 'var(--ios-amber)',
              }}
            >
              <Wind className="h-3.5 w-3.5" />
              1 : 2 Exhale Pyramid
            </div>
            <h2 className="mt-1.5 text-lg font-bold tracking-tight">
              Living Soul Breathwork
            </h2>
            <p
              className="mt-0.5 text-xs"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              Breathe out twice as long as you breathe in — climbing{' '}
              <span className="font-semibold">
                1:{2} → {cfg.peakCount}:{cfg.peakCount * 2}
              </span>{' '}
              and descending back to stillness.
            </p>
          </div>

          <div className="shrink-0 rounded-2xl px-3 py-2 text-right"
            style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
          >
            <div className="tabular-clock text-base font-bold">
              {formatHumanDuration(summary.totalSeconds)}
            </div>
            <div
              className="text-[11px] font-medium"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              {summary.totalBreaths} breaths
            </div>
          </div>
        </div>

        {/* Visual Pyramid Preview Silhouette */}
        <div
          className="mt-3.5 rounded-2xl p-3"
          style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
        >
          <div className="flex h-14 items-end justify-between gap-1 px-1">
            {pyramidBars.map((b) => {
              const heightPct = Math.round((b.rung / cfg.peakCount) * 100)
              return (
                <div
                  key={b.key}
                  className="flex-1 rounded-t-sm transition-all"
                  style={{
                    height: `${Math.max(18, heightPct)}%`,
                    backgroundColor:
                      b.side === 'asc'
                        ? 'var(--ios-amber)'
                        : 'var(--ios-green)',
                    opacity: 0.38 + (b.rung / cfg.peakCount) * 0.62,
                  }}
                  title={`${b.rung} in / ${b.rung * 2} out`}
                />
              )
            })}
          </div>
          <div
            className="mt-1.5 flex items-center justify-between text-[10px] font-semibold"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            <span>1 in · 2 out</span>
            <span style={{ color: 'var(--ios-amber)' }}>
              Peak {cfg.peakCount} in · {cfg.peakCount * 2} out
            </span>
            <span>1 in · 2 out</span>
          </div>
        </div>

        {/* 5-Stage Sequence Breakdown */}
        <div className="mt-3.5 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div
            className="rounded-xl p-2.5"
            style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
          >
            <div
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              1. Cleanse
            </div>
            <div className="mt-0.5 font-bold">
              {cfg.cleansingBreaths} Breaths
            </div>
            <div
              className="text-[11px]"
              style={{ color: 'var(--ios-label-tertiary)' }}
            >
              {CLEANSING_INHALE_COUNTS} in · {CLEANSING_EXHALE_COUNTS} out
            </div>
          </div>

          <div
            className="rounded-xl p-2.5"
            style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
          >
            <div
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--ios-amber)' }}
            >
              2. Ascend
            </div>
            <div className="mt-0.5 font-bold">
              1:2 → {cfg.peakCount}:{cfg.peakCount * 2}
            </div>
            <div
              className="text-[11px]"
              style={{ color: 'var(--ios-label-tertiary)' }}
            >
              {cfg.peakCount} rungs up
            </div>
          </div>

          <div
            className="rounded-xl p-2.5"
            style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
          >
            <div
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--ios-green)' }}
            >
              3. Descend
            </div>
            <div className="mt-0.5 font-bold">
              {cfg.peakCount}:{cfg.peakCount * 2} → 1:2
            </div>
            <div
              className="text-[11px]"
              style={{ color: 'var(--ios-label-tertiary)' }}
            >
              × {cfg.pyramidLoops} {cfg.pyramidLoops === 1 ? 'loop' : 'loops'}
            </div>
          </div>

          <div
            className="rounded-xl p-2.5"
            style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
          >
            <div
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--ios-tint)' }}
            >
              4. Rest
            </div>
            <div className="mt-0.5 font-bold">{cfg.restBreaths} Breaths</div>
            <div
              className="text-[11px]"
              style={{ color: 'var(--ios-label-tertiary)' }}
            >
              Natural stillness
            </div>
          </div>
        </div>
      </section>

      {/* 2. Loop Ascending-Descending & Tempo Controls */}
      <section className="ios-card space-y-3.5 p-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-sm font-semibold">
              <Repeat
                className="h-4 w-4"
                style={{ color: 'var(--ios-amber)' }}
              />
              Loop Ascending–Descending Phase
            </div>
            <p
              className="text-[11px]"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              {formatHumanDuration(summary.singleLoopSeconds)} per full 1→
              {cfg.peakCount}→1 pyramid loop
            </p>
          </div>

          {/* Stepper */}
          <div className="flex items-center gap-1.5">
            <button
              id="ls-loop-minus"
              type="button"
              onClick={() => patchConfig({ pyramidLoops: cfg.pyramidLoops - 1 })}
              disabled={cfg.pyramidLoops <= 1}
              className="ios-press flex h-8 w-8 items-center justify-center rounded-full disabled:opacity-35"
              style={{ backgroundColor: 'var(--ios-fill)' }}
              aria-label="Decrease pyramid loops"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span
              id="ls-loop-count"
              className="tabular-clock min-w-[2.4rem] text-center text-sm font-bold"
            >
              {cfg.continuousLoops ? '∞' : `${cfg.pyramidLoops}×`}
            </span>
            <button
              id="ls-loop-plus"
              type="button"
              onClick={() =>
                patchConfig({
                  continuousLoops: false,
                  pyramidLoops: cfg.pyramidLoops + 1,
                })
              }
              disabled={cfg.pyramidLoops >= 12 && !cfg.continuousLoops}
              className="ios-press flex h-8 w-8 items-center justify-center rounded-full disabled:opacity-35"
              style={{ backgroundColor: 'var(--ios-fill)' }}
              aria-label="Increase pyramid loops"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Quick Loop Pills + ∞ Keep Going */}
        <div className="flex flex-wrap items-center gap-1.5">
          {LOOP_PRESETS.map((n) => {
            const active = !cfg.continuousLoops && cfg.pyramidLoops === n
            return (
              <button
                key={n}
                id={`ls-loop-pill-${n}`}
                type="button"
                onClick={() =>
                  patchConfig({ pyramidLoops: n, continuousLoops: false })
                }
                className="ios-press flex-1 rounded-xl py-1.5 text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: active
                    ? 'var(--ios-amber)'
                    : 'var(--ios-fill)',
                  color: active ? '#ffffff' : 'var(--ios-label)',
                }}
              >
                {n} {n === 1 ? 'Loop' : 'Loops'}
              </button>
            )
          })}
          <button
            id="ls-loop-pill-continuous"
            type="button"
            onClick={() =>
              patchConfig({ continuousLoops: !cfg.continuousLoops })
            }
            className="ios-press flex-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: cfg.continuousLoops
                ? 'var(--ios-amber)'
                : 'var(--ios-fill)',
              color: cfg.continuousLoops ? '#ffffff' : 'var(--ios-label)',
            }}
            title="Keep looping Ascending-Descending until you press Stop"
          >
            ∞ Keep Going
          </button>
        </div>

        {/* Count Pace / Tempo */}
        <div
          className="border-t pt-3"
          style={{ borderColor: 'var(--ios-separator)' }}
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>Count Pace (Seconds per Count)</span>
            <span style={{ color: 'var(--ios-amber)' }}>
              {cfg.secondsPerCount.toFixed(1)}s / count
            </span>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {TEMPO_OPTIONS.map((opt) => {
              const active = Math.abs(cfg.secondsPerCount - opt.value) < 0.05
              return (
                <button
                  key={opt.value}
                  id={`ls-tempo-${opt.label}`}
                  type="button"
                  onClick={() => patchConfig({ secondsPerCount: opt.value })}
                  className="ios-press flex flex-col items-center rounded-xl py-1.5 text-xs font-semibold"
                  style={{
                    backgroundColor: active
                      ? 'var(--ios-amber)'
                      : 'var(--ios-fill)',
                    color: active ? '#ffffff' : 'var(--ios-label)',
                  }}
                >
                  <span>{opt.label}</span>
                  <span className="text-[10px] opacity-80">{opt.tag}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Fine-Tune Cleansing / Peak / Rest Counts */}
        <div
          className="space-y-2 border-t pt-3"
          style={{ borderColor: 'var(--ios-separator)' }}
        >
          <div className="flex items-center justify-between">
            <span
              className="text-xs font-semibold"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              Sequence Counts
            </span>
            {!isDefault && (
              <button
                id="ls-reset-defaults"
                type="button"
                onClick={() => onChangeConfig(DEFAULT_LIVING_SOUL_CONFIG)}
                className="ios-press inline-flex items-center gap-1 text-[11px] font-semibold"
                style={{ color: 'var(--ios-amber)' }}
              >
                <RotateCcw className="h-3 w-3" />
                Reset Classic (3 · 7 · 10)
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {/* Cleansing */}
            <div
              className="flex flex-col items-center rounded-xl p-2"
              style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
            >
              <span
                className="text-[10px] font-medium"
                style={{ color: 'var(--ios-label-secondary)' }}
              >
                Cleansing
              </span>
              <div className="mt-1 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    patchConfig({ cleansingBreaths: cfg.cleansingBreaths - 1 })
                  }
                  disabled={cfg.cleansingBreaths <= 1}
                  className="ios-press flex h-6 w-6 items-center justify-center rounded-full disabled:opacity-35"
                  style={{ backgroundColor: 'var(--ios-fill)' }}
                  aria-label="Decrease cleansing breaths"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="tabular-clock min-w-[1.3rem] text-center text-xs font-bold">
                  {cfg.cleansingBreaths}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    patchConfig({ cleansingBreaths: cfg.cleansingBreaths + 1 })
                  }
                  disabled={cfg.cleansingBreaths >= 12}
                  className="ios-press flex h-6 w-6 items-center justify-center rounded-full disabled:opacity-35"
                  style={{ backgroundColor: 'var(--ios-fill)' }}
                  aria-label="Increase cleansing breaths"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* Peak Count */}
            <div
              className="flex flex-col items-center rounded-xl p-2"
              style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
            >
              <span
                className="text-[10px] font-medium"
                style={{ color: 'var(--ios-label-secondary)' }}
              >
                Peak (1:2)
              </span>
              <div className="mt-1 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => patchConfig({ peakCount: cfg.peakCount - 1 })}
                  disabled={cfg.peakCount <= 3}
                  className="ios-press flex h-6 w-6 items-center justify-center rounded-full disabled:opacity-35"
                  style={{ backgroundColor: 'var(--ios-fill)' }}
                  aria-label="Decrease pyramid peak"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="tabular-clock min-w-[2.1rem] text-center text-xs font-bold">
                  {cfg.peakCount}:{cfg.peakCount * 2}
                </span>
                <button
                  type="button"
                  onClick={() => patchConfig({ peakCount: cfg.peakCount + 1 })}
                  disabled={cfg.peakCount >= 10}
                  className="ios-press flex h-6 w-6 items-center justify-center rounded-full disabled:opacity-35"
                  style={{ backgroundColor: 'var(--ios-fill)' }}
                  aria-label="Increase pyramid peak"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* Rest Breaths */}
            <div
              className="flex flex-col items-center rounded-xl p-2"
              style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
            >
              <span
                className="text-[10px] font-medium"
                style={{ color: 'var(--ios-label-secondary)' }}
              >
                Rest Breaths
              </span>
              <div className="mt-1 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    patchConfig({ restBreaths: cfg.restBreaths - 1 })
                  }
                  disabled={cfg.restBreaths <= 1}
                  className="ios-press flex h-6 w-6 items-center justify-center rounded-full disabled:opacity-35"
                  style={{ backgroundColor: 'var(--ios-fill)' }}
                  aria-label="Decrease rest breaths"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="tabular-clock min-w-[1.4rem] text-center text-xs font-bold">
                  {cfg.restBreaths}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    patchConfig({ restBreaths: cfg.restBreaths + 1 })
                  }
                  disabled={cfg.restBreaths >= 30}
                  className="ios-press flex h-6 w-6 items-center justify-center rounded-full disabled:opacity-35"
                  style={{ backgroundColor: 'var(--ios-fill)' }}
                  aria-label="Increase rest breaths"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Audio Bell Tune & Guidance Mode */}
        <div
          className="space-y-3 border-t pt-3"
          style={{ borderColor: 'var(--ios-separator)' }}
        >
          <PhaseBellTuneSelector
            label="Phase Bell Tune (All Phases)"
            selectedSound={cfg.chimeMode === 'silent' ? 'silent' : cfg.bellSound}
            volume={settings.volume}
            onSelectSound={(sound) => {
              if (sound === 'silent') {
                patchConfig({ chimeMode: 'silent' })
              } else {
                patchConfig({
                  bellSound: sound,
                  chimeMode:
                    cfg.chimeMode === 'silent' ? 'stage-chimes' : cfg.chimeMode,
                })
              }
            }}
          />

          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
              <Bell
                className="h-3.5 w-3.5"
                style={{ color: 'var(--ios-amber)' }}
              />
              Chime Frequency
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CHIME_OPTIONS.map((opt) => {
                const active = cfg.chimeMode === opt.id
                return (
                  <button
                    key={opt.id}
                    id={`ls-chime-${opt.id}`}
                    type="button"
                    onClick={() => patchConfig({ chimeMode: opt.id })}
                    className="ios-press rounded-full px-3 py-1.5 text-xs font-semibold"
                    style={{
                      backgroundColor: active
                        ? 'var(--ios-amber)'
                        : 'var(--ios-fill)',
                      color: active ? '#ffffff' : 'var(--ios-label)',
                    }}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
            <p
              className="mt-1 text-[11px]"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              {CHIME_OPTIONS.find((c) => c.id === cfg.chimeMode)?.hint}
            </p>
          </div>
        </div>
      </section>

      {/* 3. Breathwork Visualizer & Soft Meditative Music Selector */}
      <MindscapeSelectorCard
        settings={settings}
        onUpdateSettings={onUpdateSettings}
      />

      {/* 4. Launch & Save CTA Row */}
      <div className="flex items-center gap-2.5 pt-1">
        <button
          id="save-living-soul-routine-btn"
          type="button"
          onClick={onSaveToRoutines}
          className="ios-press flex h-14 items-center justify-center gap-1.5 rounded-2xl px-4 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--ios-fill)',
            color: 'var(--ios-label)',
          }}
          title="Save current Living Soul configuration to Routines"
        >
          <BookmarkPlus className="h-4 w-4" />
          Save
        </button>

        <button
          id="start-living-soul-btn"
          type="button"
          onClick={onStartLivingSoul}
          className="ios-press flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl text-base font-semibold text-white shadow-md"
          style={{ backgroundColor: 'var(--ios-amber)' }}
        >
          <Play className="h-5 w-5 fill-current" />
          Begin Living Soul ({formatHumanDuration(summary.totalSeconds)})
        </button>
      </div>
    </div>
  )
}
