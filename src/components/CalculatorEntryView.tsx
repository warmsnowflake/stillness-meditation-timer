import {
  Bell,
  CopyPlus,
  Delete,
  Play,
  Sliders,
} from 'lucide-react'
import { useState } from 'react'
import {
  applyFormulaWithDefaultBells,
  formatCompactUnitDuration,
  parseCalculatorFormula,
  presetToCalculatorFormula,
} from '../engine/formulaParser'
import { formatHumanDuration } from '../engine/timeline'
import type { MeditationPreset } from '../types/timer'

interface CalculatorEntryViewProps {
  preset: MeditationPreset
  onUpdatePreset: (updater: (prev: MeditationPreset) => MeditationPreset) => void
  onDuplicateAsNew: () => void
  onStartSession: () => void
  onSwitchToCustom: () => void
}

const EXAMPLE_FORMULAS = [
  '1m20s + (1m)*4 + 1m',
  '(5m)*4',
  '20m',
  '1m20s + (1m + 20s)*4 + 1m',
]

export function CalculatorEntryView({
  preset,
  onUpdatePreset,
  onDuplicateAsNew,
  onStartSession,
  onSwitchToCustom,
}: CalculatorEntryViewProps) {
  const canonicalFromPreset = presetToCalculatorFormula(preset)
  const [draft, setDraft] = useState<{ presetId: string; text: string }>(() => ({
    presetId: preset.id,
    text: canonicalFromPreset,
  }))
  const [savedPhase2Sec, setSavedPhase2Sec] = useState<number>(20)

  // Automatically sync input text when user switches to a different saved routine
  const expression =
    draft.presetId === preset.id ? draft.text : canonicalFromPreset

  const parsed = parseCalculatorFormula(expression)
  const hasPhase2 = parsed.ok
    ? parsed.value.interval2Seconds > 0
    : preset.interval2Seconds > 0

  const handleExpressionChange = (nextText: string) => {
    setDraft({ presetId: preset.id, text: nextText })
    const res = parseCalculatorFormula(nextText)
    if (res.ok) {
      if (res.value.interval2Seconds > 0) {
        setSavedPhase2Sec(res.value.interval2Seconds)
      }
      onUpdatePreset((prev) => applyFormulaWithDefaultBells(prev, res.value))
    }
  }

  const handleSetPhaseCount = (twoPhases: boolean) => {
    const base = parsed.ok
      ? parsed.value
      : {
          prepSeconds: preset.prepSeconds,
          interval1Seconds: preset.interval1Seconds,
          interval2Seconds: preset.interval2Seconds,
          repeatCount: preset.repeatCount,
          coolDownSeconds: preset.coolDownSeconds,
          totalSeconds: 0,
        }
    const nextP2 = twoPhases ? Math.max(5, savedPhase2Sec || 20) : 0
    const nextPreset = applyFormulaWithDefaultBells(preset, {
      ...base,
      interval2Seconds: nextP2,
    })
    onUpdatePreset(() => nextPreset)
    setDraft({
      presetId: preset.id,
      text: presetToCalculatorFormula(nextPreset),
    })
  }

  const appendToken = (token: string) => {
    let next = expression
    if (token === '+') {
      next = next.trimEnd()
      next = next.length > 0 ? `${next} + ` : ''
    } else if (token === '(') {
      const trimmed = next.trimEnd()
      next =
        trimmed.endsWith('+')
          ? `${trimmed} (`
          : next.length === 0
            ? '('
            : `${next}(`
    } else {
      next = `${next}${token}`
    }
    handleExpressionChange(next)
  }

  const handleBackspace = () => {
    const trimmedEnd = expression.replace(/\s+\+\s+$/, '')
    if (trimmedEnd !== expression) {
      handleExpressionChange(trimmedEnd)
      return
    }
    handleExpressionChange(expression.slice(0, -1))
  }

  const handleClear = () => {
    setDraft({ presetId: preset.id, text: '' })
  }

  return (
    <div className="space-y-4">
      {/* iOS Calculator Display Card */}
      <section className="ios-card p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <input
            id="calc-preset-name"
            type="text"
            value={preset.name}
            onChange={(e) =>
              onUpdatePreset((p) => ({ ...p, name: e.target.value }))
            }
            placeholder="Routine Name"
            className="min-w-0 flex-1 bg-transparent text-sm font-semibold focus:outline-none"
            style={{ color: 'var(--ios-label-secondary)' }}
          />
          <div className="shrink-0 text-right">
            <span
              className="text-xs font-medium"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              Total:{' '}
            </span>
            <span className="tabular-clock text-sm font-bold">
              {parsed.ok ? formatHumanDuration(parsed.value.totalSeconds) : '—'}
            </span>
          </div>
        </div>

        {/* 1-Phase (Default) vs 2-Phase Quick Selector */}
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

        {/* Formula Input Display */}
        <div
          className="mt-2.5 rounded-2xl px-3.5 py-3"
          style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
        >
          <label htmlFor="calculator-formula-input" className="sr-only">
            Meditation timer formula
          </label>
          <input
            id="calculator-formula-input"
            type="text"
            value={expression}
            onChange={(e) => handleExpressionChange(e.target.value)}
            placeholder="1m20s + (1m)*4 + 1m"
            spellCheck={false}
            autoComplete="off"
            className="tabular-clock w-full bg-transparent text-right text-xl sm:text-2xl font-bold tracking-tight focus:outline-none"
          />
        </div>

        {/* Live Decoded Sequence Breakdown or Hint */}
        {parsed.ok ? (
          <div className="mt-3 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
              {parsed.value.prepSeconds > 0 && (
                <>
                  <span
                    className="rounded-lg px-2 py-1"
                    style={{
                      backgroundColor: 'var(--ios-amber-soft)',
                      color: 'var(--ios-amber)',
                    }}
                  >
                    Start {formatCompactUnitDuration(parsed.value.prepSeconds)}
                  </span>
                  <span style={{ color: 'var(--ios-label-tertiary)' }}>+</span>
                </>
              )}

              <span
                className="rounded-lg px-2.5 py-1"
                style={{ backgroundColor: 'var(--ios-fill)' }}
              >
                Phase 1: {formatCompactUnitDuration(parsed.value.interval1Seconds)}
                {parsed.value.interval2Seconds > 0
                  ? ` + Phase 2: ${formatCompactUnitDuration(parsed.value.interval2Seconds)}`
                  : ' (Phase 2: 0s)'}
                {parsed.value.repeatCount > 1 && (
                  <span style={{ color: 'var(--ios-tint)' }}>
                    {' '}
                    × {parsed.value.repeatCount}
                  </span>
                )}
              </span>

              {parsed.value.coolDownSeconds > 0 && (
                <>
                  <span style={{ color: 'var(--ios-label-tertiary)' }}>+</span>
                  <span
                    className="rounded-lg px-2 py-1"
                    style={{ backgroundColor: 'var(--ios-fill)' }}
                  >
                    End {formatCompactUnitDuration(parsed.value.coolDownSeconds)}
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
              <span
                className="inline-flex items-center gap-1"
                style={{ color: 'var(--ios-label-secondary)' }}
              >
                <Bell className="h-3.5 w-3.5" style={{ color: 'var(--ios-amber)' }} />
                Default Bells active (Tibetan Bowl & Tingsha)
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
          </div>
        ) : (
          <p
            id="calculator-validation-hint"
            className="mt-2.5 text-xs font-medium"
            style={{ color: 'var(--ios-amber)' }}
          >
            {parsed.error}
          </p>
        )}
      </section>

      {/* Quick Formula Templates */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 whitespace-nowrap">
        {EXAMPLE_FORMULAS.map((sample) => {
          const isCurrent = expression.trim() === sample
          return (
            <button
              key={sample}
              type="button"
              onClick={() => handleExpressionChange(sample)}
              className="ios-press rounded-full px-3 py-1.5 text-xs font-semibold"
              style={{
                backgroundColor: isCurrent
                  ? 'var(--ios-amber-soft)'
                  : 'var(--ios-card)',
                color: isCurrent ? 'var(--ios-amber)' : 'var(--ios-label-secondary)',
              }}
            >
              {sample}
            </button>
          )
        })}
      </div>

      {/* Tactile iOS Calculator Keypad */}
      <section aria-label="Timer formula keypad" className="grid grid-cols-4 gap-2">
        <button
          id="key-clear"
          type="button"
          onClick={handleClear}
          className="ios-press h-12 rounded-2xl text-sm font-bold"
          style={{
            backgroundColor: 'var(--ios-fill)',
            color: 'var(--ios-danger)',
          }}
        >
          C
        </button>
        <button
          id="key-lparen"
          type="button"
          onClick={() => appendToken('(')}
          className="ios-press h-12 rounded-2xl text-base font-semibold"
          style={{ backgroundColor: 'var(--ios-fill)' }}
        >
          (
        </button>
        <button
          id="key-rparen"
          type="button"
          onClick={() => appendToken(')')}
          className="ios-press h-12 rounded-2xl text-base font-semibold"
          style={{ backgroundColor: 'var(--ios-fill)' }}
        >
          )
        </button>
        <button
          id="key-backspace"
          type="button"
          onClick={handleBackspace}
          className="ios-press flex h-12 items-center justify-center rounded-2xl"
          style={{ backgroundColor: 'var(--ios-fill)' }}
          aria-label="Backspace"
        >
          <Delete className="h-5 w-5" />
        </button>

        {['7', '8', '9'].map((d) => (
          <button
            key={d}
            id={`key-${d}`}
            type="button"
            onClick={() => appendToken(d)}
            className="ios-press ios-card h-12 text-lg font-semibold tabular-clock"
          >
            {d}
          </button>
        ))}
        <button
          id="key-plus"
          type="button"
          onClick={() => appendToken('+')}
          className="ios-press h-12 rounded-2xl text-lg font-bold text-white"
          style={{ backgroundColor: 'var(--ios-tint)' }}
        >
          +
        </button>

        {['4', '5', '6'].map((d) => (
          <button
            key={d}
            id={`key-${d}`}
            type="button"
            onClick={() => appendToken(d)}
            className="ios-press ios-card h-12 text-lg font-semibold tabular-clock"
          >
            {d}
          </button>
        ))}
        <button
          id="key-multiply"
          type="button"
          onClick={() => appendToken('*')}
          className="ios-press h-12 rounded-2xl text-lg font-bold text-white"
          style={{ backgroundColor: 'var(--ios-tint)' }}
          title="Repeat multiplier (*)"
        >
          *
        </button>

        {['1', '2', '3'].map((d) => (
          <button
            key={d}
            id={`key-${d}`}
            type="button"
            onClick={() => appendToken(d)}
            className="ios-press ios-card h-12 text-lg font-semibold tabular-clock"
          >
            {d}
          </button>
        ))}
        <button
          id="key-unit-m"
          type="button"
          onClick={() => appendToken('m')}
          className="ios-press h-12 rounded-2xl text-base font-bold"
          style={{
            backgroundColor: 'var(--ios-amber-soft)',
            color: 'var(--ios-amber)',
          }}
        >
          m
        </button>

        <button
          id="key-0"
          type="button"
          onClick={() => appendToken('0')}
          className="ios-press ios-card col-span-2 h-12 text-lg font-semibold tabular-clock"
        >
          0
        </button>
        <button
          id="key-unit-h"
          type="button"
          onClick={() => appendToken('h')}
          className="ios-press h-12 rounded-2xl text-sm font-semibold"
          style={{ backgroundColor: 'var(--ios-fill)' }}
        >
          h
        </button>
        <button
          id="key-unit-s"
          type="button"
          onClick={() => appendToken('s')}
          className="ios-press h-12 rounded-2xl text-base font-bold"
          style={{
            backgroundColor: 'var(--ios-amber-soft)',
            color: 'var(--ios-amber)',
          }}
        >
          s
        </button>
      </section>

      {/* Primary Launch & Save Bar */}
      <div className="flex items-center gap-2.5 pt-1">
        <button
          id="calc-start-session-btn"
          type="button"
          disabled={!parsed.ok}
          onClick={onStartSession}
          className="ios-press flex flex-1 items-center justify-center gap-2 rounded-2xl py-3.5 text-base font-semibold text-white shadow-sm disabled:opacity-45"
          style={{ backgroundColor: 'var(--ios-amber)' }}
        >
          <Play className="h-4 w-4 fill-current" />
          Begin Session
        </button>
        <button
          id="calc-save-copy-btn"
          type="button"
          disabled={!parsed.ok}
          onClick={onDuplicateAsNew}
          className="ios-press flex items-center justify-center gap-1.5 rounded-2xl px-4 py-3.5 text-xs font-semibold disabled:opacity-45"
          style={{ backgroundColor: 'var(--ios-fill)' }}
          title="Save as a new routine"
        >
          <CopyPlus className="h-4 w-4" />
          Save
        </button>
      </div>
    </div>
  )
}
