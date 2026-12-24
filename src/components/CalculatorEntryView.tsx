import { CopyPlus, Play } from 'lucide-react'
import { useState } from 'react'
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
import type { MeditationPreset, PhaseCount } from '../types/timer'
import { PhaseBellTuneSelector } from './PhaseBellTuneSelector'

interface CalculatorEntryViewProps {
  preset: MeditationPreset
  volume?: number
  onVolumeChange?: (nextVolume: number) => void
  onUpdatePreset: (updater: (prev: MeditationPreset) => MeditationPreset) => void
  onDuplicateAsNew: () => void
  onStartSession: () => void
  onSwitchToCustom: () => void
}

interface QuickTemplate {
  label: string
  phaseCount: PhaseCount
  prep: number
  p1: number
  p2: number
  p3: number
  p4: number
  repeat: number
  end: number
}

const QUICK_TEMPLATES: QuickTemplate[] = [
  {
    label: '1m20s + (1m)*4 + 1m',
    phaseCount: 1,
    prep: 80,
    p1: 60,
    p2: 0,
    p3: 0,
    p4: 0,
    repeat: 4,
    end: 60,
  },
  {
    label: 'Anulom-Vilom (5s/20s/10s)×10',
    phaseCount: 3,
    prep: 5,
    p1: 5,
    p2: 20,
    p3: 10,
    p4: 0,
    repeat: 10,
    end: 0,
  },
  {
    label: 'Box Breathing (7s×4)×10',
    phaseCount: 4,
    prep: 5,
    p1: 7,
    p2: 7,
    p3: 7,
    p4: 7,
    repeat: 10,
    end: 0,
  },
  {
    label: '20m',
    phaseCount: 1,
    prep: 0,
    p1: 1200,
    p2: 0,
    p3: 0,
    p4: 0,
    repeat: 1,
    end: 0,
  },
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
  volume = 0.85,
  onVolumeChange,
  onUpdatePreset,
  onDuplicateAsNew,
  onStartSession,
  onSwitchToCustom,
}: CalculatorEntryViewProps) {
  const [savedPhase2Sec, setSavedPhase2Sec] = useState<number>(20)
  const phaseCount = inferPhaseCount(preset)
  const isMultiPhase = phaseCount >= 2
  const totalSeconds = computeTotalSessionSeconds(preset)
  const formulaPreview = presetToCalculatorFormula(preset)

  const updateWithDefaultBells = (patch: Partial<MeditationPreset>) => {
    if (patch.interval2Seconds && patch.interval2Seconds > 0 && (patch.phaseCount ?? phaseCount) === 2) {
      setSavedPhase2Sec(patch.interval2Seconds)
    }
    onUpdatePreset((prev) => {
      const baseBell = prev.interval1Bell ?? { sound: 'tibetan-bowl', strikes: 1 }
      return {
        ...prev,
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

  /**
   * Selects 1, 2, 3, or 4 phases:
   * - 1 Phase: Phase 1 only (Phase 2..4 = 0s)
   * - 2 Phases: Phase 1 + Phase 2
   * - 3 Phases: Auto-fills 5s / 20s / 10s (Anulom-Vilom)
   * - 4 Phases: Auto-fills 7s / 7s / 7s / 7s (Box Breathing)
   */
  const handleSelectPhaseCount = (nextCount: PhaseCount) => {
    if (nextCount === 1) {
      if (preset.interval2Seconds > 0 && phaseCount === 2) {
        setSavedPhase2Sec(preset.interval2Seconds)
      }
      updateWithDefaultBells({
        phaseCount: 1,
        interval2Seconds: 0,
        interval3Seconds: 0,
        interval4Seconds: 0,
      })
      return
    }

    if (nextCount === 2) {
      updateWithDefaultBells({
        phaseCount: 2,
        interval2Seconds: Math.max(5, savedPhase2Sec || 20),
        interval3Seconds: 0,
        interval4Seconds: 0,
      })
      return
    }

    if (nextCount === 3) {
      updateWithDefaultBells({
        phaseCount: 3,
        interval1Seconds: 5,
        interval2Seconds: 20,
        interval3Seconds: 10,
        interval4Seconds: 0,
      })
      return
    }

    // nextCount === 4 (Box Breathing: 7s / 7s / 7s / 7s)
    updateWithDefaultBells({
      phaseCount: 4,
      interval1Seconds: 7,
      interval2Seconds: 7,
      interval3Seconds: 7,
      interval4Seconds: 7,
    })
  }

  const applyTemplate = (tpl: QuickTemplate) => {
    updateWithDefaultBells({
      phaseCount: tpl.phaseCount,
      prepSeconds: tpl.prep,
      interval1Seconds: tpl.p1,
      interval2Seconds: tpl.p2,
      interval3Seconds: tpl.p3,
      interval4Seconds: tpl.p4,
      repeatCount: tpl.repeat,
      coolDownSeconds: tpl.end,
    })
  }

  return (
    <div className="space-y-3.5">
      {/* Compact iPhone-Friendly Numeric Formula Card */}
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

        {/* Top 2-Tab Mode: Phase 1 Only vs Phase 1 + Phase 2 (up to 4 Phases) */}
        <div
          className="mt-2.5 grid grid-cols-2 gap-1 rounded-xl p-1 text-xs font-semibold"
          style={{ backgroundColor: 'var(--ios-fill)' }}
        >
          <button
            id="calc-phase-mode-1"
            type="button"
            onClick={() => handleSelectPhaseCount(1)}
            className="ios-press rounded-lg py-1.5 transition-all"
            style={{
              backgroundColor: !isMultiPhase ? 'var(--ios-card)' : 'transparent',
              color: !isMultiPhase
                ? 'var(--ios-label)'
                : 'var(--ios-label-secondary)',
            }}
          >
            Phase 1 Only
          </button>
          <button
            id="calc-phase-mode-multi"
            type="button"
            onClick={() => {
              if (!isMultiPhase) handleSelectPhaseCount(2)
            }}
            className="ios-press rounded-lg py-1.5 transition-all"
            style={{
              backgroundColor: isMultiPhase ? 'var(--ios-card)' : 'transparent',
              color: isMultiPhase
                ? 'var(--ios-label)'
                : 'var(--ios-label-secondary)',
            }}
          >
            {phaseCount === 3
              ? 'Phases 1–3'
              : phaseCount === 4
                ? 'Phases 1–4'
                : 'Phase 1 + Phase 2'}
          </button>
        </div>

        {/* Multi-Phase Sub-Selector: 2 Phases | 3 Phases (Anulom-Vilom) | 4 Phases (Box) */}
        {isMultiPhase && (
          <div className="mt-2 space-y-1">
            <div
              className="grid grid-cols-3 gap-1 rounded-xl p-1 text-xs font-semibold"
              style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
            >
              {([2, 3, 4] as const).map((cnt) => {
                const active = phaseCount === cnt
                const subLabel =
                  cnt === 2 ? '2 Phases' : cnt === 3 ? '3 Phases' : '4 Phases'
                return (
                  <button
                    key={cnt}
                    id={`calc-subphase-${cnt}`}
                    type="button"
                    onClick={() => handleSelectPhaseCount(cnt)}
                    className="ios-press rounded-lg py-1.5 transition-all"
                    style={{
                      backgroundColor: active ? 'var(--ios-card)' : 'transparent',
                      color: active
                        ? 'var(--ios-tint)'
                        : 'var(--ios-label-secondary)',
                    }}
                  >
                    {subLabel}
                  </button>
                )
              })}
            </div>
            {phaseCount === 3 && (
              <p
                className="px-1 text-[11px] font-medium"
                style={{ color: 'var(--ios-label-secondary)' }}
              >
                Anulom-Vilom ratio auto-filled (5s / 20s / 10s)
              </p>
            )}
            {phaseCount === 4 && (
              <p
                className="px-1 text-[11px] font-medium"
                style={{ color: 'var(--ios-label-secondary)' }}
              >
                Box Breathing ratio auto-filled (7s / 7s / 7s / 7s)
              </p>
            )}
          </div>
        )}

        {/* Live Auto-Generated Formula Banner */}
        <div
          id="live-formula-banner"
          className="mt-2.5 flex items-center justify-between gap-2 rounded-xl px-3 py-2"
          style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
        >
          <span
            className="shrink-0 text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            Formula
          </span>
          <span className="tabular-clock truncate text-sm font-bold">
            {formulaPreview}
          </span>
        </div>

        {/* Auto-Filled m & s Numeric Inputs (Digits Only on iPhone) */}
        <div
          className="mt-2 divide-y"
          style={{ borderColor: 'var(--ios-separator)' }}
        >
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
              label={phaseCount === 1 ? '( Phase 1 )' : '( Phase 1 +'}
              accentColor="var(--ios-tint)"
              totalSeconds={preset.interval1Seconds}
              allowZero={false}
              onChangeSeconds={(sec) =>
                updateWithDefaultBells({ interval1Seconds: sec })
              }
            />

            {phaseCount >= 2 && (
              <MinuteSecondField
                idPrefix="calc-p2"
                label={phaseCount === 2 ? '  Phase 2 )' : '  Phase 2 +'}
                accentColor="var(--ios-green)"
                totalSeconds={preset.interval2Seconds}
                allowZero
                onChangeSeconds={(sec) =>
                  updateWithDefaultBells({ interval2Seconds: sec })
                }
              />
            )}

            {phaseCount >= 3 && (
              <MinuteSecondField
                idPrefix="calc-p3"
                label={phaseCount === 3 ? '  Phase 3 )' : '  Phase 3 +'}
                accentColor="var(--ios-amber)"
                totalSeconds={preset.interval3Seconds ?? 0}
                allowZero
                onChangeSeconds={(sec) =>
                  updateWithDefaultBells({ interval3Seconds: sec })
                }
              />
            )}

            {phaseCount >= 4 && (
              <MinuteSecondField
                idPrefix="calc-p4"
                label="  Phase 4 )"
                accentColor="var(--ios-tint)"
                totalSeconds={preset.interval4Seconds ?? 0}
                allowZero
                onChangeSeconds={(sec) =>
                  updateWithDefaultBells({ interval4Seconds: sec })
                }
              />
            )}

            {/* Repeat Multiplier (* N or ∞ Continuous) */}
            <div className="flex flex-wrap items-center justify-between gap-2 py-1">
              <span
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--ios-label-secondary)' }}
              >
                Repeat ×
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  id="calc-continuous-repeat-btn"
                  type="button"
                  onClick={() =>
                    updateWithDefaultBells({
                      continuousRepeat: !preset.continuousRepeat,
                    })
                  }
                  className="ios-press rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: preset.continuousRepeat
                      ? 'var(--ios-amber)'
                      : 'var(--ios-fill-secondary)',
                    color: preset.continuousRepeat
                      ? '#ffffff'
                      : 'var(--ios-label-secondary)',
                  }}
                  title="Continue repeating rounds until you manually press Stop"
                >
                  ∞ Keep Going
                </button>
                {!preset.continuousRepeat && (
                  <NumericUnitBox
                    id="calc-repeat"
                    ariaLabel="Repeat cycles"
                    value={preset.repeatCount}
                    min={1}
                    max={99}
                    prefix="×"
                    unitColor="var(--ios-tint)"
                    onCommit={(val) =>
                      updateWithDefaultBells({ repeatCount: val })
                    }
                  />
                )}
              </div>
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

        {/* All-Phase Uniform Bell Tune Selector + Per-Phase Custom Link */}
        <div
          className="mt-3 border-t pt-3"
          style={{ borderColor: 'var(--ios-separator)' }}
        >
          <PhaseBellTuneSelector
            selectedSound={detectUniformBellSound(preset)}
            volume={volume}
            onVolumeChange={onVolumeChange}
            onSelectSound={(sound) =>
              onUpdatePreset((prev) => ({
                ...prev,
                ...buildUniformBellSettings(sound),
              }))
            }
            onOpenPerPhaseCustom={onSwitchToCustom}
          />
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
          return (
            <button
              key={tpl.label}
              type="button"
              onClick={() => applyTemplate(tpl)}
              className="ios-press rounded-full px-3 py-1.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--ios-card)',
                color: 'var(--ios-label-secondary)',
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
