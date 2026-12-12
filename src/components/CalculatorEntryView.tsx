import { Bell, CopyPlus, Play, Sliders } from 'lucide-react'
import { useState } from 'react'
import {
  DEFAULT_BELL_SETTINGS,
  presetToCalculatorFormula,
} from '../engine/formulaParser'
import { computeTotalSessionSeconds, formatHumanDuration } from '../engine/timeline'
import type { MeditationPreset } from '../types/timer'

interface CalculatorEntryViewProps {
  preset: MeditationPreset
  onUpdatePreset: (updater: (prev: MeditationPreset) => MeditationPreset) => void
  onDuplicateAsNew: () => void
  onStartSession: () => void
  onSwitchToCustom: () => void
}

interface QuickTemplate {
  label: string
  prep: number
  p1: number
  p2: number
  repeat: number
  end: number
}

const QUICK_TEMPLATES: QuickTemplate[] = [
  { label: '1m20s + (1m)*4 + 1m', prep: 80, p1: 60, p2: 0, repeat: 4, end: 60 },
  { label: '(5m)*4', prep: 0, p1: 300, p2: 0, repeat: 4, end: 0 },
  { label: '20m', prep: 0, p1: 1200, p2: 0, repeat: 1, end: 0 },
  { label: '1m20s + (1m + 20s)*4 + 1m', prep: 80, p1: 60, p2: 20, repeat: 4, end: 60 },
]

interface MinuteSecondFieldProps {
  idPrefix: string
  label: string
  accentColor?: string
  totalSeconds: number
  allowZero?: boolean
  onChangeSeconds: (nextSeconds: number) => void
}

interface NumericUnitBoxProps {
  id: string
  ariaLabel: string
  value: number
  max: number
  min?: number
  prefix?: string
  suffix?: string
  unitColor: string
  onCommit: (next: number) => void
}

function NumericUnitBox({
  id,
  ariaLabel,
  value,
  max,
  min = 0,
  prefix,
  suffix,
  unitColor,
  onCommit,
}: NumericUnitBoxProps) {
  const [draft, setDraft] = useState<string | null>(null)

  return (
    <label
      className="inline-flex items-center rounded-xl px-2.5 py-1.5"
      style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
    >
      {prefix && (
        <span
          className="mr-1 text-xs font-bold select-none"
          style={{ color: unitColor }}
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
          style={{ color: unitColor }}
        >
          {suffix}
        </span>
      )}
    </label>
  )
}

function MinuteSecondField({
  idPrefix,
  label,
  accentColor,
  totalSeconds,
  allowZero = true,
  onChangeSeconds,
}: MinuteSecondFieldProps) {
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
        <NumericUnitBox
          id={`${idPrefix}-min`}
          ariaLabel={`${label} minutes`}
          value={mins}
          max={60}
          suffix="m"
          unitColor="var(--ios-amber)"
          onCommit={(nextMin) => commit(nextMin, secs)}
        />
        <NumericUnitBox
          id={`${idPrefix}-sec`}
          ariaLabel={`${label} seconds`}
          value={secs}
          max={59}
          suffix="s"
          unitColor="var(--ios-amber)"
          onCommit={(nextSec) => commit(mins, nextSec)}
        />
      </div>
    </div>
  )
}

export function CalculatorEntryView({
  preset,
  onUpdatePreset,
  onDuplicateAsNew,
  onStartSession,
  onSwitchToCustom,
}: CalculatorEntryViewProps) {
  const [savedPhase2Sec, setSavedPhase2Sec] = useState<number>(20)
  const hasPhase2 = preset.interval2Seconds > 0
  const totalSeconds = computeTotalSessionSeconds(preset)
  const formulaPreview = presetToCalculatorFormula(preset)

  const updateWithDefaultBells = (
    patch: Partial<
      Pick<
        MeditationPreset,
        | 'prepSeconds'
        | 'interval1Seconds'
        | 'interval2Seconds'
        | 'repeatCount'
        | 'coolDownSeconds'
      >
    >,
  ) => {
    if (patch.interval2Seconds && patch.interval2Seconds > 0) {
      setSavedPhase2Sec(patch.interval2Seconds)
    }
    onUpdatePreset((prev) => ({
      ...prev,
      ...patch,
      interval1Label: 'Phase 1',
      interval2Label: 'Phase 2',
      suppressFinalIntervalBell: true,
      ...DEFAULT_BELL_SETTINGS,
    }))
  }

  const handleSetPhaseCount = (twoPhases: boolean) => {
    if (twoPhases) {
      updateWithDefaultBells({
        interval2Seconds: Math.max(5, savedPhase2Sec || 20),
      })
    } else {
      if (preset.interval2Seconds > 0) {
        setSavedPhase2Sec(preset.interval2Seconds)
      }
      updateWithDefaultBells({ interval2Seconds: 0 })
    }
  }

  const applyTemplate = (tpl: QuickTemplate) => {
    if (tpl.p2 > 0) setSavedPhase2Sec(tpl.p2)
    updateWithDefaultBells({
      prepSeconds: tpl.prep,
      interval1Seconds: tpl.p1,
      interval2Seconds: tpl.p2,
      repeatCount: tpl.repeat,
      coolDownSeconds: tpl.end,
    })
  }

  return (
    <div className="space-y-3.5">
      {/* Compact iPhone-Friendly Numeric Formula Card (fits above iOS keyboard) */}
      <section className="ios-card p-4">
        <div className="flex items-center justify-between gap-2">
          <input
            id="calc-preset-name"
            type="text"
            value={preset.name}
            onChange={(e) =>
              onUpdatePreset((p) => ({ ...p, name: e.target.value }))
            }
            placeholder="Routine Name"
            className="min-w-0 flex-1 bg-transparent text-base font-semibold focus:outline-none"
          />
          <div className="shrink-0 text-right">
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

        {/* Phase 1 Only (Default) vs Phase 1 + Phase 2 Selector */}
        <div
          className="mt-2.5 grid grid-cols-2 gap-1 rounded-xl p-1 text-xs font-semibold"
          style={{ backgroundColor: 'var(--ios-fill)' }}
        >
          <button
            id="calc-phase-mode-1"
            type="button"
            onClick={() => handleSetPhaseCount(false)}
            className="ios-press rounded-lg py-1.5 transition-all"
            style={{
              backgroundColor: !hasPhase2 ? 'var(--ios-card)' : 'transparent',
              color: !hasPhase2
                ? 'var(--ios-label)'
                : 'var(--ios-label-secondary)',
            }}
          >
            Phase 1 Only
          </button>
          <button
            id="calc-phase-mode-2"
            type="button"
            onClick={() => handleSetPhaseCount(true)}
            className="ios-press rounded-lg py-1.5 transition-all"
            style={{
              backgroundColor: hasPhase2 ? 'var(--ios-card)' : 'transparent',
              color: hasPhase2
                ? 'var(--ios-label)'
                : 'var(--ios-label-secondary)',
            }}
          >
            Phase 1 + Phase 2
          </button>
        </div>

        {/* Live Auto-Generated Formula Banner */}
        <div
          id="live-formula-banner"
          className="mt-2.5 flex items-center justify-between rounded-xl px-3 py-2"
          style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
        >
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            Formula
          </span>
          <span className="tabular-clock text-sm font-bold">
            {formulaPreview}
          </span>
        </div>

        {/* Auto-Filled m & s Numeric Inputs (Digits Only on iPhone) */}
        <div className="mt-2 divide-y" style={{ borderColor: 'var(--ios-separator)' }}>
          <MinuteSecondField
            idPrefix="calc-start"
            label="Start +"
            accentColor="var(--ios-amber)"
            totalSeconds={preset.prepSeconds}
            allowZero
            onChangeSeconds={(sec) =>
              updateWithDefaultBells({ prepSeconds: sec })
            }
          />

          <div className="py-1.5">
            <MinuteSecondField
              idPrefix="calc-p1"
              label={hasPhase2 ? '( Phase 1 +' : '( Phase 1 )'}
              accentColor="var(--ios-tint)"
              totalSeconds={preset.interval1Seconds}
              allowZero={false}
              onChangeSeconds={(sec) =>
                updateWithDefaultBells({ interval1Seconds: sec })
              }
            />

            {hasPhase2 && (
              <MinuteSecondField
                idPrefix="calc-p2"
                label="  Phase 2 )"
                accentColor="var(--ios-green)"
                totalSeconds={preset.interval2Seconds}
                allowZero
                onChangeSeconds={(sec) =>
                  updateWithDefaultBells({ interval2Seconds: sec })
                }
              />
            )}

            {/* Repeat Multiplier (* N) */}
            <div className="flex items-center justify-between gap-2 py-1">
              <span
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--ios-label-secondary)' }}
              >
                Repeat ×
              </span>
              <NumericUnitBox
                id="calc-repeat"
                ariaLabel="Repeat cycles"
                value={preset.repeatCount}
                min={1}
                max={99}
                prefix="×"
                unitColor="var(--ios-tint)"
                onCommit={(val) => updateWithDefaultBells({ repeatCount: val })}
              />
            </div>
          </div>

          <MinuteSecondField
            idPrefix="calc-end"
            label="+ End"
            accentColor="var(--ios-label-secondary)"
            totalSeconds={preset.coolDownSeconds}
            allowZero
            onChangeSeconds={(sec) =>
              updateWithDefaultBells({ coolDownSeconds: sec })
            }
          />
        </div>

        {/* Default Bells Status + Custom Link */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <span
            className="inline-flex items-center gap-1"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            <Bell className="h-3.5 w-3.5" style={{ color: 'var(--ios-amber)' }} />
            Default Bells · Tibetan Bowl & Tingsha
          </span>
          <button
            id="calc-customize-bells-link"
            type="button"
            onClick={onSwitchToCustom}
            className="ios-press inline-flex items-center gap-1 font-semibold"
            style={{ color: 'var(--ios-tint)' }}
          >
            <Sliders className="h-3 w-3" />
            Custom Bells
          </button>
        </div>

        {/* Primary Launch & Save Bar */}
        <div className="mt-3.5 flex items-center gap-2">
          <button
            id="calc-start-session-btn"
            type="button"
            onClick={onStartSession}
            className="ios-press flex flex-1 items-center justify-center gap-2 rounded-2xl py-3 text-base font-semibold text-white shadow-sm"
            style={{ backgroundColor: 'var(--ios-amber)' }}
          >
            <Play className="h-4 w-4 fill-current" />
            Begin Session
          </button>
          <button
            id="calc-save-copy-btn"
            type="button"
            onClick={onDuplicateAsNew}
            className="ios-press flex items-center justify-center gap-1.5 rounded-2xl px-3.5 py-3 text-xs font-semibold"
            style={{ backgroundColor: 'var(--ios-fill)' }}
            title="Save as a new routine"
          >
            <CopyPlus className="h-4 w-4" />
            Save
          </button>
        </div>
      </section>

      {/* Quick Presets Row */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 whitespace-nowrap">
        {QUICK_TEMPLATES.map((tpl) => {
          const isCurrent = formulaPreview === tpl.label
          return (
            <button
              key={tpl.label}
              type="button"
              onClick={() => applyTemplate(tpl)}
              className="ios-press rounded-full px-3 py-1.5 text-xs font-semibold"
              style={{
                backgroundColor: isCurrent
                  ? 'var(--ios-amber-soft)'
                  : 'var(--ios-card)',
                color: isCurrent
                  ? 'var(--ios-amber)'
                  : 'var(--ios-label-secondary)',
              }}
            >
              {tpl.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
