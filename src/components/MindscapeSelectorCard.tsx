import { Activity, Music, Volume2 } from 'lucide-react'
import {
  AMBIENT_MUSIC_CATALOG,
  ambientMusicEngine,
  normalizeAmbientMusicId,
} from '../engine/ambientMusic'
import type {
  AmbientMusicId,
  AppSettings,
  BreathVisualMode,
} from '../types/timer'
import { BREATH_VISUAL_CATALOG } from '../engine/breathVisuals'

interface MindscapeSelectorCardProps {
  settings: AppSettings
  onUpdateSettings: (patch: Partial<AppSettings>) => void
  /** If true, selecting music switches live playback instead of a 5s preview */
  isLiveSession?: boolean
  darkGlass?: boolean
}

export function MindscapeSelectorCard({
  settings,
  onUpdateSettings,
  isLiveSession = false,
  darkGlass = false,
}: MindscapeSelectorCardProps) {
  const safeMusicId = normalizeAmbientMusicId(settings.ambientMusic)
  const currentVisual =
    BREATH_VISUAL_CATALOG.find((v) => v.id === (settings.breathVisual ?? 'off')) ??
    BREATH_VISUAL_CATALOG[0]
  const currentMusic =
    AMBIENT_MUSIC_CATALOG.find((m) => m.id === safeMusicId) ??
    AMBIENT_MUSIC_CATALOG[0]

  const handleSelectVisual = (mode: BreathVisualMode) => {
    onUpdateSettings({ breathVisual: mode })
  }

  const handleSelectMusic = (trackId: AmbientMusicId) => {
    onUpdateSettings({ ambientMusic: trackId })
    const vol = settings.musicVolume ?? 0.45
    if (isLiveSession) {
      ambientMusicEngine.startOrSwitch(trackId, vol)
    } else {
      ambientMusicEngine.previewSnippet(trackId, vol)
    }
  }

  const pillBgInactive = darkGlass ? 'rgba(255,255,255,0.10)' : 'var(--ios-fill)'
  const labelSecondary = darkGlass
    ? 'rgba(235,235,245,0.68)'
    : 'var(--ios-label-secondary)'

  return (
    <section
      className={
        darkGlass
          ? 'space-y-3 rounded-2xl border border-white/12 bg-zinc-900/92 p-3.5 text-white shadow-xl backdrop-blur-xl'
          : 'ios-card space-y-3 p-4'
      }
    >
      {/* 1. Breathwork Visualization Picker */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
            <Activity
              className="h-3.5 w-3.5"
              style={{ color: 'var(--ios-amber)' }}
            />
            Breathwork Visualization
          </span>
          <span
            className="truncate text-[11px]"
            style={{ color: labelSecondary }}
          >
            {currentVisual.shortLabel}
          </span>
        </div>

        <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 whitespace-nowrap">
          {BREATH_VISUAL_CATALOG.map((opt) => {
            const active = (settings.breathVisual ?? 'off') === opt.id
            return (
              <button
                key={opt.id}
                id={`select-visual-${opt.id}`}
                type="button"
                onClick={() => handleSelectVisual(opt.id)}
                className="ios-press inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: active
                    ? opt.id === 'off'
                      ? 'var(--ios-amber)'
                      : opt.swatchHex
                    : pillBgInactive,
                  color: active
                    ? '#ffffff'
                    : darkGlass
                      ? '#f5f5f7'
                      : 'var(--ios-label)',
                }}
              >
                {opt.id !== 'off' && (
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: active ? '#ffffff' : opt.swatchHex,
                    }}
                  />
                )}
                {opt.shortLabel}
              </button>
            )
          })}
        </div>

        {currentVisual.id !== 'off' && (
          <p className="mt-1 text-[11px]" style={{ color: labelSecondary }}>
            {currentVisual.subtitle}
          </p>
        )}
      </div>

      {/* 2. Soft Meditative Music Picker */}
      <div
        className="border-t pt-2.5"
        style={{
          borderColor: darkGlass
            ? 'rgba(255,255,255,0.10)'
            : 'var(--ios-separator)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
            <Music
              className="h-3.5 w-3.5"
              style={{ color: 'var(--ios-tint)' }}
            />
            Soft Meditative Music
          </span>
          <span
            className="truncate text-[11px]"
            style={{ color: labelSecondary }}
          >
            {currentMusic.shortLabel}
          </span>
        </div>

        <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 whitespace-nowrap">
          {AMBIENT_MUSIC_CATALOG.map((opt) => {
            const active = (settings.ambientMusic ?? 'off') === opt.id
            return (
              <button
                key={opt.id}
                id={`select-music-${opt.id}`}
                type="button"
                onClick={() => handleSelectMusic(opt.id)}
                className="ios-press rounded-full px-3 py-1.5 text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: active ? 'var(--ios-tint)' : pillBgInactive,
                  color: active
                    ? '#ffffff'
                    : darkGlass
                      ? '#f5f5f7'
                      : 'var(--ios-label)',
                }}
              >
                {opt.shortLabel}
              </button>
            )
          })}
        </div>

        {safeMusicId !== 'off' && (
          <div className="mt-2 space-y-1.5">
            <p className="text-[11px]" style={{ color: labelSecondary }}>
              {currentMusic.subtitle}
            </p>
            <div className="flex items-center gap-2">
              <Volume2
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--ios-tint)' }}
              />
              <span
                className="w-14 shrink-0 text-[11px] font-medium"
                style={{ color: labelSecondary }}
              >
                Music Vol
              </span>
              <input
                aria-label="Meditative music volume"
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={settings.musicVolume ?? 0.45}
                onChange={(e) => {
                  const vol = Number(e.target.value)
                  onUpdateSettings({ musicVolume: vol })
                  ambientMusicEngine.setVolume(vol)
                }}
                className="h-1.5 flex-1 accent-[var(--ios-tint)]"
              />
              <span
                className="tabular-clock w-9 text-right text-[11px] font-semibold"
                style={{ color: labelSecondary }}
              >
                {Math.round((settings.musicVolume ?? 0.45) * 100)}%
              </span>
            </div>
          </div>
        )}

        {isLiveSession && (
          <div className="mt-2 flex items-center gap-2">
            <Volume2
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: 'var(--ios-amber)' }}
            />
            <span
              className="w-14 shrink-0 text-[11px] font-medium"
              style={{ color: labelSecondary }}
            >
              Bell Vol
            </span>
            <input
              aria-label="Interval bell volume"
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={settings.volume}
              onChange={(e) => {
                const vol = Number(e.target.value)
                onUpdateSettings({ volume: vol })
              }}
              className="h-1.5 flex-1 accent-[var(--ios-amber)]"
            />
            <span
              className="tabular-clock w-9 text-right text-[11px] font-semibold"
              style={{ color: 'var(--ios-amber)' }}
            >
              {Math.round(settings.volume * 100)}%
            </span>
          </div>
        )}
      </div>
    </section>
  )
}
