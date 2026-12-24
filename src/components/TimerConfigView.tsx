import {
  Bell,
  Calculator,
  ChevronRight,
  CopyPlus,
  Minus,
  Play,
  Plus,
  Repeat,
  Sliders,
  Sparkles,
} from 'lucide-react'
import { useState } from 'react'
import { getBellName } from '../engine/bellSynthesizer'
import {
  buildUniformBellSettings,
  DEFAULT_BELL_SETTINGS,
  detectUniformBellSound,
  inferPhaseCount,
} from '../engine/formulaParser'
import {
  computeTotalSessionSeconds,
  formatClock,
  formatHumanDuration,
  formatPresetFormula,
} from '../engine/timeline'
import type {
  AppSettings,
  BellCue,
  MeditationPreset,
  PhaseCount,
} from '../types/timer'
import { BellPickerSheet } from './BellPickerSheet'
import { CalculatorEntryView } from './CalculatorEntryView'
import { DurationPickerSheet } from './DurationPickerSheet'
import { MindscapeSelectorCard } from './MindscapeSelectorCard'
import { PhaseBellTuneSelector } from './PhaseBellTuneSelector'

interface TimerConfigViewProps {
  preset: MeditationPreset
  settings: AppSettings
  onUpdateSettings: (patch: Partial<AppSettings>) => void
  onUpdatePreset: (updater: (prev: MeditationPreset) => MeditationPreset) => void
  onDuplicateAsNew: () => void
  onStartSession: () => void
}

type EntryMode = 'calculator' | 'custom'
type ActiveBellSlot =
  | 'startBell'
  | 'interval1Bell'
  | 'interval2Bell'
  | 'interval3Bell'
  | 'interval4Bell'
  | 'endBell'
  | null
type ActiveDurationSlot =
  | 'prep'
  | 'interval1'
  | 'interval2'
  | 'interval3'
  | 'interval4'
  | 'cooldown'
  | null

function formatBellSummary(cue: BellCue): string {
  if (cue.sound === 'silent') return 'Silent'
  return `${getBellName(cue.sound)} · ${cue.strikes}×`
}

export function TimerConfigView({
  preset,
  settings,
  onUpdateSettings,
  onUpdatePreset,
  onDuplicateAsNew,
  onStartSession,
}: TimerConfigViewProps) {
  const [entryMode, setEntryMode] = useState<EntryMode>('calculator')
  const [bellSlot, setBellSlot] = useState<ActiveBellSlot>(null)
  const [durationSlot, setDurationSlot] = useState<ActiveDurationSlot>(null)

  const phaseCount = inferPhaseCount(preset)
  const totalSeconds = computeTotalSessionSeconds(preset)

  const handleSetCustomPhaseCount = (nextCount: PhaseCount) => {
    onUpdatePreset((p) => {
      if (nextCount === 1) {
        return {
          ...p,
          phaseCount: 1,
          interval2Seconds: 0,
          interval3Seconds: 0,
          interval4Seconds: 0,
        }
      }
      if (nextCount === 2) {
        return {
          ...p,
          phaseCount: 2,
          interval2Seconds: p.interval2Seconds > 0 ? p.interval2Seconds : 20,
          interval3Seconds: 0,
          interval4Seconds: 0,
        }
      }
      if (nextCount === 3) {
        return {
          ...p,
          phaseCount: 3,
          interval1Seconds: 5,
          interval2Seconds: 20,
          interval3Label: p.interval3Label || 'Phase 3',
          interval3Seconds: 10,
          interval3Bell: p.interval3Bell ?? p.interval1Bell,
          interval4Seconds: 0,
        }
      }
      return {
        ...p,
        phaseCount: 4,
        interval1Seconds: 7,
        interval2Seconds: 7,
        interval3Label: p.interval3Label || 'Phase 3',
        interval3Seconds: 7,
        interval3Bell: p.interval3Bell ?? p.interval1Bell,
        interval4Label: p.interval4Label || 'Phase 4',
        interval4Seconds: 7,
        interval4Bell: p.interval4Bell ?? p.interval1Bell,
      }
    })
  }

  const getCueForSlot = (slot: Exclude<ActiveBellSlot, null>): BellCue => {
    if (slot === 'interval3Bell') {
      return preset.interval3Bell ?? DEFAULT_BELL_SETTINGS.interval3Bell
    }
    if (slot === 'interval4Bell') {
      return preset.interval4Bell ?? DEFAULT_BELL_SETTINGS.interval4Bell
    }
    return preset[slot]
  }

  return (
    <div className="space-y-4 pb-28">
      {/* Mode Toggle: Default Calculator vs Custom Setup */}
      <div
        role="tablist"
        aria-label="Timer entry mode"
        className="grid grid-cols-2 gap-1 rounded-2xl p-1"
        style={{ backgroundColor: 'var(--ios-fill)' }}
      >
        <button
          id="mode-toggle-calculator"
          type="button"
          role="tab"
          aria-selected={entryMode === 'calculator'}
          onClick={() => setEntryMode('calculator')}
          className="ios-press inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-all"
          style={{
            backgroundColor:
              entryMode === 'calculator' ? 'var(--ios-card)' : 'transparent',
            color:
              entryMode === 'calculator'
                ? 'var(--ios-label)'
                : 'var(--ios-label-secondary)',
            boxShadow:
              entryMode === 'calculator'
                ? '0 1px 3px rgba(0, 0, 0, 0.1)'
                : 'none',
          }}
        >
          <Calculator className="h-3.5 w-3.5" />
          Calculator Entry
        </button>

        <button
          id="mode-toggle-custom"
          type="button"
          role="tab"
          aria-selected={entryMode === 'custom'}
          onClick={() => setEntryMode('custom')}
          className="ios-press inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-all"
          style={{
            backgroundColor:
              entryMode === 'custom' ? 'var(--ios-card)' : 'transparent',
            color:
              entryMode === 'custom'
                ? 'var(--ios-label)'
                : 'var(--ios-label-secondary)',
            boxShadow:
              entryMode === 'custom' ? '0 1px 3px rgba(0, 0, 0, 0.1)' : 'none',
          }}
        >
          <Sliders className="h-3.5 w-3.5" />
          Custom Setup
        </button>
      </div>

      {entryMode === 'calculator' ? (
        <CalculatorEntryView
          preset={preset}
          volume={settings.volume}
          onVolumeChange={(vol) => onUpdateSettings({ volume: vol })}
          onUpdatePreset={onUpdatePreset}
          onDuplicateAsNew={onDuplicateAsNew}
          onStartSession={onStartSession}
          onSwitchToCustom={() => setEntryMode('custom')}
        />
      ) : (
        <div className="space-y-5">
          {/* Hero Summary Card */}
          <section className="ios-card p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="preset-title-input"
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--ios-amber)' }}
                >
                  Custom Routine
                </label>
                <input
                  id="preset-title-input"
                  type="text"
                  value={preset.name}
                  onChange={(e) =>
                    onUpdatePreset((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="Routine Name"
                  className="mt-0.5 block w-full bg-transparent text-xl font-bold focus:outline-none"
                />
              </div>
              <div className="shrink-0 text-right">
                <div
                  className="text-[11px] font-medium uppercase tracking-wider"
                  style={{ color: 'var(--ios-label-secondary)' }}
                >
                  Total Time
                </div>
                <div className="tabular-clock text-xl font-bold">
                  {formatHumanDuration(totalSeconds)}
                </div>
              </div>
            </div>

            <div
              className="mt-3.5 rounded-xl px-3 py-2 text-xs font-semibold tabular-clock"
              style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
            >
              Formula: {formatPresetFormula(preset)}
            </div>

            <div
              className="mt-3.5 border-t pt-3"
              style={{ borderColor: 'var(--ios-separator)' }}
            >
              <PhaseBellTuneSelector
                label="Set Same Tune for All Phases"
                selectedSound={detectUniformBellSound(preset)}
                volume={settings.volume}
                onVolumeChange={(vol) => onUpdateSettings({ volume: vol })}
                onSelectSound={(sound) =>
                  onUpdatePreset((prev) => ({
                    ...prev,
                    ...buildUniformBellSettings(sound),
                  }))
                }
              />
            </div>

            <div className="mt-4 flex items-center gap-2.5">
              <button
                id="start-meditation-btn"
                type="button"
                onClick={onStartSession}
                className="ios-press flex flex-1 items-center justify-center gap-2 rounded-2xl py-3.5 text-base font-semibold text-white shadow-sm"
                style={{ backgroundColor: 'var(--ios-amber)' }}
              >
                <Play className="h-4 w-4 fill-current" />
                Begin Session
              </button>
              <button
                id="save-copy-preset-btn"
                type="button"
                onClick={onDuplicateAsNew}
                className="ios-press flex items-center justify-center gap-1.5 rounded-2xl px-3.5 py-3.5 text-xs font-semibold"
                style={{ backgroundColor: 'var(--ios-fill)' }}
                title="Duplicate as a new preset"
              >
                <CopyPlus className="h-4 w-4" />
                <span className="hidden sm:inline">Save Copy</span>
              </button>
            </div>
          </section>

          {/* Section 1: START */}
          <section>
            <h2
              className="mb-1.5 px-3 text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              1 · Start Phase
            </h2>
            <div className="ios-card overflow-hidden">
              <button
                id="row-prep-duration"
                type="button"
                onClick={() => setDurationSlot('prep')}
                className="ios-press ios-row-divider flex w-full items-center justify-between px-4 py-3.5 text-left"
              >
                <div>
                  <div className="text-sm font-medium">Start Duration</div>
                  <div
                    className="text-xs"
                    style={{ color: 'var(--ios-label-secondary)' }}
                  >
                    Opening phase before Cycle 1
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-sm font-medium">
                  <span
                    className="tabular-clock"
                    style={{ color: 'var(--ios-label-secondary)' }}
                  >
                    {preset.prepSeconds === 0
                      ? 'Off'
                      : formatClock(preset.prepSeconds)}
                  </span>
                  <ChevronRight
                    className="h-4 w-4"
                    style={{ color: 'var(--ios-label-tertiary)' }}
                  />
                </div>
              </button>

              <button
                id="row-start-bell"
                type="button"
                onClick={() => setBellSlot('startBell')}
                className="ios-press flex w-full items-center justify-between px-4 py-3.5 text-left"
              >
                <div className="flex items-center gap-2.5">
                  <Bell
                    className="h-4 w-4"
                    style={{ color: 'var(--ios-amber)' }}
                  />
                  <span className="text-sm font-medium">Start Bell</span>
                </div>
                <div className="flex items-center gap-1.5 text-sm">
                  <span style={{ color: 'var(--ios-label-secondary)' }}>
                    {formatBellSummary(preset.startBell)}
                  </span>
                  <ChevronRight
                    className="h-4 w-4"
                    style={{ color: 'var(--ios-label-tertiary)' }}
                  />
                </div>
              </button>
            </div>
          </section>

          {/* Section 2: REPEATING PHASES (1 to 4 Phases) */}
          <section>
            <div className="mb-1.5 flex items-center justify-between px-3">
              <h2
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--ios-label-secondary)' }}
              >
                2 · Repeating Cycle (1 to 4 Phases)
              </h2>
            </div>

            <div className="ios-card overflow-hidden">
              {/* Phases Per Cycle Selector */}
              <div className="ios-row-divider px-4 py-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-medium">Phases per Cycle</span>
                  <span
                    className="text-xs"
                    style={{ color: 'var(--ios-label-secondary)' }}
                  >
                    {phaseCount === 3
                      ? 'Anulom-Vilom (3)'
                      : phaseCount === 4
                        ? 'Box Breathing (4)'
                        : `${phaseCount} ${phaseCount === 1 ? 'Phase' : 'Phases'}`}
                  </span>
                </div>
                <div
                  className="grid grid-cols-4 gap-1 rounded-xl p-1 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--ios-fill)' }}
                >
                  {([1, 2, 3, 4] as const).map((cnt) => {
                    const active = phaseCount === cnt
                    return (
                      <button
                        key={cnt}
                        id={`custom-phase-count-${cnt}`}
                        type="button"
                        onClick={() => handleSetCustomPhaseCount(cnt)}
                        className="ios-press rounded-lg py-1.5 transition-all"
                        style={{
                          backgroundColor: active
                            ? 'var(--ios-card)'
                            : 'transparent',
                          color: active
                            ? 'var(--ios-label)'
                            : 'var(--ios-label-secondary)',
                        }}
                      >
                        {cnt} {cnt === 1 ? 'Phase' : 'Phases'}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Phase 1 */}
              <div className="ios-row-divider flex items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--ios-tint)' }}
                  >
                    Phase 1
                  </div>
                  <input
                    id="interval1-label-input"
                    type="text"
                    value={preset.interval1Label}
                    onChange={(e) =>
                      onUpdatePreset((p) => ({
                        ...p,
                        interval1Label: e.target.value,
                      }))
                    }
                    placeholder="Phase 1"
                    className="w-full bg-transparent text-sm font-medium focus:outline-none"
                  />
                </div>
                <button
                  id="row-interval1-duration"
                  type="button"
                  onClick={() => setDurationSlot('interval1')}
                  className="ios-press rounded-xl px-3 py-1.5 text-sm font-semibold tabular-clock"
                  style={{ backgroundColor: 'var(--ios-fill)' }}
                >
                  {formatClock(preset.interval1Seconds)}
                </button>
              </div>

              <button
                id="row-interval1-bell"
                type="button"
                onClick={() => setBellSlot('interval1Bell')}
                className="ios-press ios-row-divider flex w-full items-center justify-between px-4 py-3 text-left"
              >
                <span
                  className="text-xs font-medium"
                  style={{ color: 'var(--ios-label-secondary)' }}
                >
                  Phase 1 End Bell
                </span>
                <div className="flex items-center gap-1.5 text-xs font-medium">
                  <span>{formatBellSummary(preset.interval1Bell)}</span>
                  <ChevronRight
                    className="h-4 w-4"
                    style={{ color: 'var(--ios-label-tertiary)' }}
                  />
                </div>
              </button>

              {/* Phase 2 */}
              {phaseCount >= 2 && (
                <>
                  <div className="ios-row-divider flex items-center justify-between gap-2 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--ios-green)' }}
                      >
                        Phase 2
                      </div>
                      <input
                        id="interval2-label-input"
                        type="text"
                        value={preset.interval2Label}
                        onChange={(e) =>
                          onUpdatePreset((p) => ({
                            ...p,
                            interval2Label: e.target.value,
                          }))
                        }
                        placeholder="Phase 2"
                        className="w-full bg-transparent text-sm font-medium focus:outline-none"
                      />
                    </div>
                    <button
                      id="row-interval2-duration"
                      type="button"
                      onClick={() => setDurationSlot('interval2')}
                      className="ios-press rounded-xl px-3 py-1.5 text-sm font-semibold tabular-clock"
                      style={{ backgroundColor: 'var(--ios-fill)' }}
                    >
                      {formatClock(preset.interval2Seconds)}
                    </button>
                  </div>

                  <button
                    id="row-interval2-bell"
                    type="button"
                    onClick={() => setBellSlot('interval2Bell')}
                    className="ios-press ios-row-divider flex w-full items-center justify-between px-4 py-3 text-left"
                  >
                    <span
                      className="text-xs font-medium"
                      style={{ color: 'var(--ios-label-secondary)' }}
                    >
                      Phase 2 End Bell
                    </span>
                    <div className="flex items-center gap-1.5 text-xs font-medium">
                      <span>{formatBellSummary(preset.interval2Bell)}</span>
                      <ChevronRight
                        className="h-4 w-4"
                        style={{ color: 'var(--ios-label-tertiary)' }}
                      />
                    </div>
                  </button>
                </>
              )}

              {/* Phase 3 */}
              {phaseCount >= 3 && (
                <>
                  <div className="ios-row-divider flex items-center justify-between gap-2 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--ios-amber)' }}
                      >
                        Phase 3
                      </div>
                      <input
                        id="interval3-label-input"
                        type="text"
                        value={preset.interval3Label ?? 'Phase 3'}
                        onChange={(e) =>
                          onUpdatePreset((p) => ({
                            ...p,
                            interval3Label: e.target.value,
                          }))
                        }
                        placeholder="Phase 3"
                        className="w-full bg-transparent text-sm font-medium focus:outline-none"
                      />
                    </div>
                    <button
                      id="row-interval3-duration"
                      type="button"
                      onClick={() => setDurationSlot('interval3')}
                      className="ios-press rounded-xl px-3 py-1.5 text-sm font-semibold tabular-clock"
                      style={{ backgroundColor: 'var(--ios-fill)' }}
                    >
                      {formatClock(preset.interval3Seconds ?? 0)}
                    </button>
                  </div>

                  <button
                    id="row-interval3-bell"
                    type="button"
                    onClick={() => setBellSlot('interval3Bell')}
                    className="ios-press ios-row-divider flex w-full items-center justify-between px-4 py-3 text-left"
                  >
                    <span
                      className="text-xs font-medium"
                      style={{ color: 'var(--ios-label-secondary)' }}
                    >
                      Phase 3 End Bell
                    </span>
                    <div className="flex items-center gap-1.5 text-xs font-medium">
                      <span>
                        {formatBellSummary(
                          preset.interval3Bell ??
                            DEFAULT_BELL_SETTINGS.interval3Bell,
                        )}
                      </span>
                      <ChevronRight
                        className="h-4 w-4"
                        style={{ color: 'var(--ios-label-tertiary)' }}
                      />
                    </div>
                  </button>
                </>
              )}

              {/* Phase 4 */}
              {phaseCount >= 4 && (
                <>
                  <div className="ios-row-divider flex items-center justify-between gap-2 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--ios-tint)' }}
                      >
                        Phase 4
                      </div>
                      <input
                        id="interval4-label-input"
                        type="text"
                        value={preset.interval4Label ?? 'Phase 4'}
                        onChange={(e) =>
                          onUpdatePreset((p) => ({
                            ...p,
                            interval4Label: e.target.value,
                          }))
                        }
                        placeholder="Phase 4"
                        className="w-full bg-transparent text-sm font-medium focus:outline-none"
                      />
                    </div>
                    <button
                      id="row-interval4-duration"
                      type="button"
                      onClick={() => setDurationSlot('interval4')}
                      className="ios-press rounded-xl px-3 py-1.5 text-sm font-semibold tabular-clock"
                      style={{ backgroundColor: 'var(--ios-fill)' }}
                    >
                      {formatClock(preset.interval4Seconds ?? 0)}
                    </button>
                  </div>

                  <button
                    id="row-interval4-bell"
                    type="button"
                    onClick={() => setBellSlot('interval4Bell')}
                    className="ios-press ios-row-divider flex w-full items-center justify-between px-4 py-3 text-left"
                  >
                    <span
                      className="text-xs font-medium"
                      style={{ color: 'var(--ios-label-secondary)' }}
                    >
                      Phase 4 End Bell
                    </span>
                    <div className="flex items-center gap-1.5 text-xs font-medium">
                      <span>
                        {formatBellSummary(
                          preset.interval4Bell ??
                            DEFAULT_BELL_SETTINGS.interval4Bell,
                        )}
                      </span>
                      <ChevronRight
                        className="h-4 w-4"
                        style={{ color: 'var(--ios-label-tertiary)' }}
                      />
                    </div>
                  </button>
                </>
              )}

              {/* Repeat Count Stepper */}
              <div className="ios-row-divider flex items-center justify-between px-4 py-3.5">
                <div className="flex items-center gap-2.5">
                  <Repeat
                    className="h-4 w-4"
                    style={{ color: 'var(--ios-tint)' }}
                  />
                  <div>
                    <div className="text-sm font-medium">Repeat Cycles</div>
                    <div
                      className="text-xs"
                      style={{ color: 'var(--ios-label-secondary)' }}
                    >
                      Number of loop repetitions
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    id="repeat-minus-btn"
                    type="button"
                    onClick={() =>
                      onUpdatePreset((p) => ({
                        ...p,
                        repeatCount: Math.max(1, p.repeatCount - 1),
                      }))
                    }
                    className="ios-press flex h-8 w-8 items-center justify-center rounded-full"
                    style={{ backgroundColor: 'var(--ios-fill)' }}
                    aria-label="Decrease repeat count"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span
                    id="repeat-count-readout"
                    className="tabular-clock min-w-[2.5rem] text-center text-base font-bold"
                  >
                    *{preset.repeatCount}
                  </span>
                  <button
                    id="repeat-plus-btn"
                    type="button"
                    onClick={() =>
                      onUpdatePreset((p) => ({
                        ...p,
                        repeatCount: Math.min(99, p.repeatCount + 1),
                      }))
                    }
                    className="ios-press flex h-8 w-8 items-center justify-center rounded-full"
                    style={{ backgroundColor: 'var(--ios-fill)' }}
                    aria-label="Increase repeat count"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Continuous Open-Ended Rounds Toggle */}
              <div className="ios-row-divider flex items-center justify-between px-4 py-3.5">
                <div className="pr-3">
                  <div className="text-sm font-medium">
                    Continuous Rounds (∞ Until Stop)
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: 'var(--ios-label-secondary)' }}
                  >
                    Keep repeating phases as long as you feel good without restarting
                  </div>
                </div>
                <button
                  id="toggle-continuous-repeat"
                  type="button"
                  role="switch"
                  aria-checked={Boolean(preset.continuousRepeat)}
                  onClick={() =>
                    onUpdatePreset((p) => ({
                      ...p,
                      continuousRepeat: !p.continuousRepeat,
                    }))
                  }
                  className="relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors"
                  style={{
                    backgroundColor: preset.continuousRepeat
                      ? 'var(--ios-amber)'
                      : 'var(--ios-fill)',
                  }}
                >
                  <span
                    className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                      preset.continuousRepeat
                        ? 'translate-x-5.5'
                        : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {/* Smart Final Bell Toggle */}
              <div className="flex items-center justify-between px-4 py-3.5">
                <div className="pr-3">
                  <div className="text-sm font-medium">Clean Final Transition</div>
                  <div
                    className="text-xs"
                    style={{ color: 'var(--ios-label-secondary)' }}
                  >
                    Skip last phase bell when End Duration is 0
                  </div>
                </div>
                <button
                  id="toggle-suppress-final-bell"
                  type="button"
                  role="switch"
                  aria-checked={preset.suppressFinalIntervalBell}
                  onClick={() =>
                    onUpdatePreset((p) => ({
                      ...p,
                      suppressFinalIntervalBell: !p.suppressFinalIntervalBell,
                    }))
                  }
                  className="relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors"
                  style={{
                    backgroundColor: preset.suppressFinalIntervalBell
                      ? 'var(--ios-green)'
                      : 'var(--ios-fill)',
                  }}
                >
                  <span
                    className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                      preset.suppressFinalIntervalBell
                        ? 'translate-x-5.5'
                        : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>

          {/* Section 3: END */}
          <section>
            <h2
              className="mb-1.5 px-3 text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              3 · End Phase
            </h2>
            <div className="ios-card overflow-hidden">
              <button
                id="row-cooldown-duration"
                type="button"
                onClick={() => setDurationSlot('cooldown')}
                className="ios-press ios-row-divider flex w-full items-center justify-between px-4 py-3.5 text-left"
              >
                <div>
                  <div className="text-sm font-medium">End Duration</div>
                  <div
                    className="text-xs"
                    style={{ color: 'var(--ios-label-secondary)' }}
                  >
                    Closing duration before Ending Bell
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-sm font-medium">
                  <span
                    className="tabular-clock"
                    style={{ color: 'var(--ios-label-secondary)' }}
                  >
                    {preset.coolDownSeconds === 0
                      ? 'Off'
                      : formatClock(preset.coolDownSeconds)}
                  </span>
                  <ChevronRight
                    className="h-4 w-4"
                    style={{ color: 'var(--ios-label-tertiary)' }}
                  />
                </div>
              </button>

              <button
                id="row-end-bell"
                type="button"
                onClick={() => setBellSlot('endBell')}
                className="ios-press flex w-full items-center justify-between px-4 py-3.5 text-left"
              >
                <div className="flex items-center gap-2.5">
                  <Sparkles
                    className="h-4 w-4"
                    style={{ color: 'var(--ios-amber)' }}
                  />
                  <span className="text-sm font-medium">Ending Bell</span>
                </div>
                <div className="flex items-center gap-1.5 text-sm">
                  <span style={{ color: 'var(--ios-label-secondary)' }}>
                    {formatBellSummary(preset.endBell)}
                  </span>
                  <ChevronRight
                    className="h-4 w-4"
                    style={{ color: 'var(--ios-label-tertiary)' }}
                  />
                </div>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Pre-Session Breathwork Visualization & Soft Meditative Music */}
      <MindscapeSelectorCard
        settings={settings}
        onUpdateSettings={onUpdateSettings}
      />

      {/* Modals / Bottom Sheets for Custom Mode */}
      {bellSlot && (
        <BellPickerSheet
          title={
            bellSlot === 'startBell'
              ? 'Start Bell'
              : bellSlot === 'interval1Bell'
                ? `${preset.interval1Label || 'Phase 1'} End Bell`
                : bellSlot === 'interval2Bell'
                  ? `${preset.interval2Label || 'Phase 2'} End Bell`
                  : bellSlot === 'interval3Bell'
                    ? `${preset.interval3Label || 'Phase 3'} End Bell`
                    : bellSlot === 'interval4Bell'
                      ? `${preset.interval4Label || 'Phase 4'} End Bell`
                      : 'Ending Bell'
          }
          cue={getCueForSlot(bellSlot)}
          volume={settings.volume}
          hapticsEnabled={settings.hapticsEnabled}
          onChange={(nextCue) =>
            onUpdatePreset((p) => ({ ...p, [bellSlot]: nextCue }))
          }
          onClose={() => setBellSlot(null)}
        />
      )}

      {durationSlot === 'prep' && (
        <DurationPickerSheet
          title="Start Duration"
          subtitle="Opening phase before Cycle 1"
          seconds={preset.prepSeconds}
          allowZero
          maxMinutes={30}
          quickPresetsSeconds={[0, 5, 10, 30, 60, 80]}
          onChange={(sec) => onUpdatePreset((p) => ({ ...p, prepSeconds: sec }))}
          onClose={() => setDurationSlot(null)}
        />
      )}

      {durationSlot === 'interval1' && (
        <DurationPickerSheet
          title={preset.interval1Label || 'Phase 1 Duration'}
          subtitle="First phase inside each repeat cycle"
          seconds={preset.interval1Seconds}
          quickPresetsSeconds={[5, 7, 10, 60, 5 * 60, 15 * 60, 20 * 60, 30 * 60]}
          onChange={(sec) =>
            onUpdatePreset((p) => ({ ...p, interval1Seconds: sec }))
          }
          onClose={() => setDurationSlot(null)}
        />
      )}

      {durationSlot === 'interval2' && (
        <DurationPickerSheet
          title={preset.interval2Label || 'Phase 2 Duration'}
          subtitle="Second phase inside each repeat cycle"
          seconds={preset.interval2Seconds}
          allowZero
          quickPresetsSeconds={[0, 7, 10, 20, 30, 60, 5 * 60]}
          onChange={(sec) =>
            onUpdatePreset((p) => ({ ...p, interval2Seconds: sec }))
          }
          onClose={() => setDurationSlot(null)}
        />
      )}

      {durationSlot === 'interval3' && (
        <DurationPickerSheet
          title={preset.interval3Label || 'Phase 3 Duration'}
          subtitle="Third phase (e.g. 10s exhale in Anulom-Vilom)"
          seconds={preset.interval3Seconds ?? 0}
          allowZero
          quickPresetsSeconds={[0, 5, 7, 10, 15, 20, 30, 60]}
          onChange={(sec) =>
            onUpdatePreset((p) => ({ ...p, interval3Seconds: sec }))
          }
          onClose={() => setDurationSlot(null)}
        />
      )}

      {durationSlot === 'interval4' && (
        <DurationPickerSheet
          title={preset.interval4Label || 'Phase 4 Duration'}
          subtitle="Fourth phase (e.g. 7s hold in Box Breathing)"
          seconds={preset.interval4Seconds ?? 0}
          allowZero
          quickPresetsSeconds={[0, 5, 7, 10, 15, 20, 30, 60]}
          onChange={(sec) =>
            onUpdatePreset((p) => ({ ...p, interval4Seconds: sec }))
          }
          onClose={() => setDurationSlot(null)}
        />
      )}

      {durationSlot === 'cooldown' && (
        <DurationPickerSheet
          title="End Duration"
          subtitle="Closing phase before Ending Bell"
          seconds={preset.coolDownSeconds}
          allowZero
          maxMinutes={30}
          quickPresetsSeconds={[0, 15, 30, 60, 120, 300]}
          onChange={(sec) =>
            onUpdatePreset((p) => ({ ...p, coolDownSeconds: sec }))
          }
          onClose={() => setDurationSlot(null)}
        />
      )}
    </div>
  )
}
