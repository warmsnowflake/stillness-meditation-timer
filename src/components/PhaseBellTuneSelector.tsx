import { Bell, Sliders } from 'lucide-react'
import { BELL_INSTRUMENTS, bellEngine, getBellName } from '../engine/bellSynthesizer'
import type { BellSoundId } from '../types/timer'

const SHORT_BELL_LABELS: Record<BellSoundId, string> = {
  'tibetan-bowl': 'Tibetan Bowl',
  'temple-gong': 'Temple Gong',
  'crystal-bowl': 'Crystal Bowl',
  tingsha: 'Tingsha',
  'zen-woodblock': 'Woodblock',
  silent: 'Silent',
}

interface PhaseBellTuneSelectorProps {
  /** Currently shared BellSoundId across all phases, or null if phases use mixed custom tunes */
  selectedSound: BellSoundId | null
  volume?: number
  onSelectSound: (sound: BellSoundId) => void
  /** Optional link to open per-phase Custom Bells editor */
  onOpenPerPhaseCustom?: () => void
  label?: string
}

/**
 * Compact pill selector that sets one uniform bell tune across all phases
 * (and previews the instrument on tap), while supporting all existing bell options.
 */
export function PhaseBellTuneSelector({
  selectedSound,
  volume = 0.85,
  onSelectSound,
  onOpenPerPhaseCustom,
  label = 'Phase Bell Tune (All Phases)',
}: PhaseBellTuneSelectorProps) {
  const handlePick = (sound: BellSoundId) => {
    onSelectSound(sound)
    if (sound !== 'silent') {
      bellEngine.unlock()
      bellEngine.playCue({ sound, strikes: 1 }, volume)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <Bell className="h-3.5 w-3.5" style={{ color: 'var(--ios-amber)' }} />
          {label}
        </span>

        {onOpenPerPhaseCustom ? (
          <button
            type="button"
            onClick={onOpenPerPhaseCustom}
            className="ios-press inline-flex items-center gap-1 font-semibold"
            style={{ color: 'var(--ios-tint)' }}
          >
            <Sliders className="h-3 w-3" />
            {selectedSound === null ? 'Mixed Custom Bells' : 'Per-Phase Bells'}
          </button>
        ) : (
          <span
            className="text-[11px]"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            {selectedSound ? getBellName(selectedSound) : 'Custom per phase'}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 whitespace-nowrap">
        {BELL_INSTRUMENTS.map((inst) => {
          const active = selectedSound === inst.id
          return (
            <button
              key={inst.id}
              type="button"
              onClick={() => handlePick(inst.id)}
              className="ios-press rounded-full px-3 py-1.5 text-xs font-semibold transition-colors"
              style={{
                backgroundColor: active
                  ? 'var(--ios-amber)'
                  : 'var(--ios-fill)',
                color: active ? '#ffffff' : 'var(--ios-label)',
              }}
            >
              {SHORT_BELL_LABELS[inst.id]}
            </button>
          )
        })}
      </div>
    </div>
  )
}
