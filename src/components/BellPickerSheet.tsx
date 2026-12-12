import { Check, Volume2, X } from 'lucide-react'
import { BELL_INSTRUMENTS, bellEngine } from '../engine/bellSynthesizer'
import { triggerHapticCue } from '../engine/platformAdapters'
import type { BellCue, BellSoundId, StrikeCount } from '../types/timer'

interface BellPickerSheetProps {
  title: string
  cue: BellCue
  volume: number
  hapticsEnabled: boolean
  onChange: (next: BellCue) => void
  onClose: () => void
}

const STRIKE_OPTIONS: StrikeCount[] = [1, 2, 3]

export function BellPickerSheet({
  title,
  cue,
  volume,
  hapticsEnabled,
  onChange,
  onClose,
}: BellPickerSheetProps) {
  const handleSelectSound = (sound: BellSoundId) => {
    const updated: BellCue = { ...cue, sound }
    onChange(updated)
    bellEngine.unlock()
    bellEngine.stopAll()
    bellEngine.playCue({ sound, strikes: 1 }, volume, () =>
      triggerHapticCue(hapticsEnabled, [25]),
    )
  }

  const handlePreviewFullCue = () => {
    bellEngine.unlock()
    bellEngine.stopAll()
    bellEngine.playCue(cue, volume, () => triggerHapticCue(hapticsEnabled, [35]))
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
            <p
              className="text-xs font-medium uppercase tracking-wider"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              Acoustic Cue
            </p>
            <h2 className="text-lg font-semibold">{title}</h2>
          </div>
          <button
            id="bell-sheet-close"
            type="button"
            onClick={onClose}
            className="ios-press flex h-8 w-8 items-center justify-center rounded-full"
            style={{ backgroundColor: 'var(--ios-fill)' }}
            aria-label="Close bell picker"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Strike Count Segmented Control */}
        <div className="mb-4">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span
              className="text-xs font-medium"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              Bell Strikes
            </span>
            <button
              id="bell-preview-cadence"
              type="button"
              onClick={handlePreviewFullCue}
              className="ios-press inline-flex items-center gap-1.5 text-xs font-semibold"
              style={{ color: 'var(--ios-amber)' }}
            >
              <Volume2 className="h-3.5 w-3.5" />
              Preview {cue.strikes}× Cadence
            </button>
          </div>
          <div
            className="grid grid-cols-3 gap-1 rounded-xl p-1"
            style={{ backgroundColor: 'var(--ios-fill)' }}
          >
            {STRIKE_OPTIONS.map((count) => {
              const active = cue.strikes === count
              return (
                <button
                  key={count}
                  id={`strike-option-${count}`}
                  type="button"
                  onClick={() => onChange({ ...cue, strikes: count })}
                  className="ios-press rounded-lg py-1.5 text-sm font-semibold transition-all"
                  style={{
                    backgroundColor: active ? 'var(--ios-card)' : 'transparent',
                    color: active
                      ? 'var(--ios-label)'
                      : 'var(--ios-label-secondary)',
                    boxShadow: active ? '0 1px 3px rgba(0,0,0,0.12)' : 'none',
                  }}
                >
                  {count} {count === 1 ? 'Strike' : 'Strikes'}
                </button>
              )
            })}
          </div>
        </div>

        {/* Instrument List */}
        <div className="ios-card overflow-hidden">
          {BELL_INSTRUMENTS.map((inst, index) => {
            const selected = cue.sound === inst.id
            const isLast = index === BELL_INSTRUMENTS.length - 1
            return (
              <button
                key={inst.id}
                id={`bell-sound-${inst.id}`}
                type="button"
                onClick={() => handleSelectSound(inst.id)}
                className={`ios-press flex w-full items-center justify-between px-4 py-3 text-left ${
                  !isLast ? 'ios-row-divider' : ''
                }`}
              >
                <div className="min-w-0 pr-3">
                  <div className="text-sm font-medium">{inst.name}</div>
                  <div
                    className="truncate text-xs"
                    style={{ color: 'var(--ios-label-secondary)' }}
                  >
                    {inst.subtitle}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {selected && (
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-full"
                      style={{
                        backgroundColor: 'var(--ios-amber-soft)',
                        color: 'var(--ios-amber)',
                      }}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
