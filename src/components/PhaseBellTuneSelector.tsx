import { Bell, Sliders, Volume2 } from 'lucide-react'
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
  onVolumeChange?: (nextVolume: number) => void
  onSelectSound: (sound: BellSoundId) => void
  /** Optional link to open per-phase Custom Bells editor */
  onOpenPerPhaseCustom?: () => void
  label?: string
}

/**
 * Compact pill selector that sets one uniform bell tune across all phases,
 * with an independent digital Bell Volume slider (works on iOS independently
 * of device volume & soundscape volume).
 */
export function PhaseBellTuneSelector({
  selectedSound,
  volume = 0.85,
  onVolumeChange,
  onSelectSound,
  onOpenPerPhaseCustom,
  label = 'Phase Bell Tune (All Phases)',
}: PhaseBellTuneSelectorProps) {
  const previewSound: Exclude<BellSoundId, 'silent'> =
    selectedSound && selectedSound !== 'silent' ? selectedSound : 'tibetan-bowl'

  const handlePick = (sound: BellSoundId) => {
    onSelectSound(sound)
    if (sound !== 'silent') {
      bellEngine.unlock()
      bellEngine.playCue({ sound, strikes: 1 }, volume)
    }
  }

  const handlePreviewCurrentVolume = (targetVolume = volume) => {
    if (selectedSound === 'silent') return
    bellEngine.unlock()
    bellEngine.stopAll()
    bellEngine.playCue({ sound: previewSound, strikes: 1 }, targetVolume)
  }

  return (
    <div className="space-y-2.5">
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

      {onVolumeChange && selectedSound !== 'silent' && (
        <div className="flex items-center gap-2 pt-0.5">
          <Volume2
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: 'var(--ios-amber)' }}
          />
          <span
            className="shrink-0 text-[11px] font-medium"
            style={{ color: 'var(--ios-label-secondary)' }}
          >
            Bell Vol
          </span>
          <input
            aria-label="Interval bell volume"
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            onPointerUp={() => handlePreviewCurrentVolume(volume)}
            className="h-1.5 flex-1 accent-[var(--ios-amber)]"
          />
          <button
            type="button"
            onClick={() => handlePreviewCurrentVolume(volume)}
            className="ios-press tabular-clock shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor: 'var(--ios-fill)',
              color: 'var(--ios-amber)',
            }}
            title="Tap to preview bell loudness"
          >
            {Math.round(volume * 100)}%
          </button>
        </div>
      )}
    </div>
  )
}
