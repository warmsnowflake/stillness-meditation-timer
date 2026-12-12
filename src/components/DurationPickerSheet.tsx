import { Minus, Plus, X } from 'lucide-react'
import { formatClock } from '../engine/timeline'

interface DurationPickerSheetProps {
  title: string
  subtitle?: string
  seconds: number
  allowZero?: boolean
  quickPresetsSeconds: number[]
  maxMinutes?: number
  onChange: (nextSeconds: number) => void
  onClose: () => void
}

export function DurationPickerSheet({
  title,
  subtitle,
  seconds,
  allowZero = false,
  quickPresetsSeconds,
  maxMinutes = 180,
  onChange,
  onClose,
}: DurationPickerSheetProps) {
  const minAllowed = allowZero ? 0 : 5
  const maxAllowed = maxMinutes * 60
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60

  const clamp = (val: number) => Math.max(minAllowed, Math.min(maxAllowed, val))

  const adjustMinutes = (deltaMin: number) => {
    onChange(clamp(seconds + deltaMin * 60))
  }

  const adjustSeconds = (deltaSec: number) => {
    onChange(clamp(seconds + deltaSec))
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="animate-sheet-up w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-8 sm:pb-5"
        style={{ backgroundColor: 'var(--ios-bg)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-gray-400/40 sm:hidden" />

        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            {subtitle && (
              <p
                className="text-xs"
                style={{ color: 'var(--ios-label-secondary)' }}
              >
                {subtitle}
              </p>
            )}
          </div>
          <button
            id="duration-sheet-close"
            type="button"
            onClick={onClose}
            className="ios-press flex h-8 w-8 items-center justify-center rounded-full"
            style={{ backgroundColor: 'var(--ios-fill)' }}
            aria-label="Close duration picker"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Large Tabular Readout */}
        <div className="ios-card mb-4 px-5 py-5 text-center">
          <div className="tabular-clock text-4xl font-semibold">
            {seconds === 0 && allowZero ? 'Skipped (00:00)' : formatClock(seconds)}
          </div>
          <div
            className="mt-1 text-xs"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            {mins} min · {secs} sec
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <div
              className="flex items-center justify-between rounded-2xl px-3 py-2"
              style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
            >
              <button
                id="duration-min-minus"
                type="button"
                onClick={() => adjustMinutes(-1)}
                className="ios-press flex h-8 w-8 items-center justify-center rounded-full"
                style={{ backgroundColor: 'var(--ios-card)' }}
                aria-label="Decrease minutes"
              >
                <Minus className="h-4 w-4" />
              </button>
              <div className="text-center">
                <div className="tabular-clock text-base font-semibold">{mins}</div>
                <div
                  className="text-[11px]"
                  style={{ color: 'var(--ios-label-secondary)' }}
                >
                  min
                </div>
              </div>
              <button
                id="duration-min-plus"
                type="button"
                onClick={() => adjustMinutes(1)}
                className="ios-press flex h-8 w-8 items-center justify-center rounded-full"
                style={{ backgroundColor: 'var(--ios-card)' }}
                aria-label="Increase minutes"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <div
              className="flex items-center justify-between rounded-2xl px-3 py-2"
              style={{ backgroundColor: 'var(--ios-fill-secondary)' }}
            >
              <button
                id="duration-sec-minus"
                type="button"
                onClick={() => adjustSeconds(-5)}
                className="ios-press flex h-8 w-8 items-center justify-center rounded-full"
                style={{ backgroundColor: 'var(--ios-card)' }}
                aria-label="Decrease 5 seconds"
              >
                <Minus className="h-4 w-4" />
              </button>
              <div className="text-center">
                <div className="tabular-clock text-base font-semibold">{secs}</div>
                <div
                  className="text-[11px]"
                  style={{ color: 'var(--ios-label-secondary)' }}
                >
                  sec (±5)
                </div>
              </div>
              <button
                id="duration-sec-plus"
                type="button"
                onClick={() => adjustSeconds(5)}
                className="ios-press flex h-8 w-8 items-center justify-center rounded-full"
                style={{ backgroundColor: 'var(--ios-card)' }}
                aria-label="Increase 5 seconds"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Quick Preset Chips */}
        <div className="mb-5">
          <p
            className="mb-2 px-1 text-xs font-medium"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            Quick Select
          </p>
          <div className="flex flex-wrap gap-2">
            {quickPresetsSeconds.map((presetSec) => {
              const active = seconds === presetSec
              const label =
                presetSec === 0
                  ? 'Off'
                  : presetSec < 60
                    ? `${presetSec}s`
                    : presetSec % 60 === 0
                      ? `${presetSec / 60}m`
                      : `${Math.floor(presetSec / 60)}m ${presetSec % 60}s`
              return (
                <button
                  key={presetSec}
                  id={`quick-dur-${presetSec}`}
                  type="button"
                  onClick={() => onChange(presetSec)}
                  className="ios-press rounded-full px-3.5 py-1.5 text-xs font-semibold"
                  style={{
                    backgroundColor: active
                      ? 'var(--ios-amber)'
                      : 'var(--ios-card)',
                    color: active ? '#ffffff' : 'var(--ios-label)',
                  }}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>

        <button
          id="duration-sheet-done"
          type="button"
          onClick={onClose}
          className="ios-press w-full rounded-2xl py-3 text-sm font-semibold text-white"
          style={{ backgroundColor: 'var(--ios-tint)' }}
        >
          Done
        </button>
      </div>
    </div>
  )
}
