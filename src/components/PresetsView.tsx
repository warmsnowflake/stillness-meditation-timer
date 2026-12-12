import { Check, Play, Plus, Trash2 } from 'lucide-react'
import { getBellName } from '../engine/bellSynthesizer'
import {
  computeTotalSessionSeconds,
  formatHumanDuration,
  formatPresetFormula,
} from '../engine/timeline'
import type { MeditationPreset } from '../types/timer'

interface PresetsViewProps {
  presets: MeditationPreset[]
  activePresetId: string
  onSelectPreset: (id: string) => void
  onStartPreset: (id: string) => void
  onCreateNewPreset: () => void
  onDeletePreset: (id: string) => void
}

export function PresetsView({
  presets,
  activePresetId,
  onSelectPreset,
  onStartPreset,
  onCreateNewPreset,
  onDeletePreset,
}: PresetsViewProps) {
  return (
    <div className="space-y-4 pb-28">
      <div className="flex items-center justify-between px-1">
        <div>
          <h2 className="text-lg font-bold">Saved Routines</h2>
          <p
            className="text-xs"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            Tap a routine to configure, or press play to sit immediately
          </p>
        </div>
        <button
          id="create-new-preset-btn"
          type="button"
          onClick={onCreateNewPreset}
          className="ios-press inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-white"
          style={{ backgroundColor: 'var(--ios-tint)' }}
        >
          <Plus className="h-3.5 w-3.5" />
          New Routine
        </button>
      </div>

      <div className="space-y-3">
        {presets.map((item) => {
          const isSelected = item.id === activePresetId
          const totalSec = computeTotalSessionSeconds(item)
          return (
            <div
              key={item.id}
              className="ios-card p-4 transition-all"
              style={{
                outline: isSelected
                  ? '1.5px solid var(--ios-amber)'
                  : 'none',
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  id={`select-preset-${item.id}`}
                  type="button"
                  onClick={() => onSelectPreset(item.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-2">
                    <span className="truncate text-base font-semibold">
                      {item.name}
                    </span>
                    {isSelected && (
                      <span
                        className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--ios-amber-soft)',
                          color: 'var(--ios-amber)',
                        }}
                      >
                        <Check className="h-3 w-3" /> Active
                      </span>
                    )}
                  </div>
                  <div
                    className="mt-1 text-xs font-medium"
                    style={{ color: 'var(--ios-label-secondary)' }}
                  >
                    {formatPresetFormula(item)}
                  </div>
                  <div
                    className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
                    style={{ color: 'var(--ios-label-tertiary)' }}
                  >
                    <span>Total: {formatHumanDuration(totalSec)}</span>
                    <span>Start: {getBellName(item.startBell.sound)}</span>
                    <span>End: {getBellName(item.endBell.sound)} ({item.endBell.strikes}×)</span>
                  </div>
                </button>

                <div className="flex shrink-0 items-center gap-2">
                  {presets.length > 1 && (
                    <button
                      id={`delete-preset-${item.id}`}
                      type="button"
                      onClick={() => onDeletePreset(item.id)}
                      className="ios-press flex h-9 w-9 items-center justify-center rounded-full"
                      style={{
                        backgroundColor: 'var(--ios-fill-secondary)',
                        color: 'var(--ios-danger)',
                      }}
                      aria-label={`Delete ${item.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    id={`launch-preset-${item.id}`}
                    type="button"
                    onClick={() => onStartPreset(item.id)}
                    className="ios-press flex h-10 w-10 items-center justify-center rounded-full text-white"
                    style={{ backgroundColor: 'var(--ios-amber)' }}
                    aria-label={`Start ${item.name}`}
                  >
                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
