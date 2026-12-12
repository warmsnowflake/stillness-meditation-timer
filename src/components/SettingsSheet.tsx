import { Smartphone, Volume2, X } from 'lucide-react'
import { bellEngine } from '../engine/bellSynthesizer'
import { triggerHapticCue } from '../engine/platformAdapters'
import { detectSeasonFromDate, SEASONS_CATALOG } from '../engine/seasons'
import type { AppSettings, SeasonMode, ThemePreference } from '../types/timer'

interface SettingsSheetProps {
  settings: AppSettings
  onChange: (updater: (prev: AppSettings) => AppSettings) => void
  onClose: () => void
}

const THEMES: { id: ThemePreference; label: string }[] = [
  { id: 'system', label: 'Auto' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
]

export function SettingsSheet({
  settings,
  onChange,
  onClose,
}: SettingsSheetProps) {
  const detected = SEASONS_CATALOG[detectSeasonFromDate()]
  const SEASON_OPTIONS: { id: SeasonMode; label: string; sub: string }[] = [
    { id: 'auto', label: 'Auto', sub: `${detected.label}` },
    { id: 'winter', label: 'Winter', sub: 'Gentle Snow' },
    { id: 'water', label: 'Water', sub: 'Soft Droplets' },
    { id: 'spring', label: 'Spring', sub: 'Soft Petals' },
    { id: 'summer', label: 'Summer', sub: 'Warm Motes' },
    { id: 'autumn', label: 'Autumn', sub: 'Drifting Leaves' },
    { id: 'off', label: 'Off', sub: 'Solid Minimal' },
  ]

  const handleTestVolume = () => {
    bellEngine.unlock()
    bellEngine.stopAll()
    bellEngine.playCue(
      { sound: 'tibetan-bowl', strikes: 1 },
      settings.volume,
      () => triggerHapticCue(settings.hapticsEnabled, [30]),
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Preferences"
    >
      <div
        className="animate-sheet-up max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 pb-8 sm:pb-5"
        style={{ backgroundColor: 'var(--ios-bg)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-gray-400/40 sm:hidden" />

        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Preferences</h2>
          <button
            id="settings-close-btn"
            type="button"
            onClick={onClose}
            className="ios-press flex h-8 w-8 items-center justify-center rounded-full"
            style={{ backgroundColor: 'var(--ios-fill)' }}
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Seasonal Ambience */}
          <div>
            <p
              className="mb-1.5 px-1 text-xs font-medium uppercase tracking-wider"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              Seasonal Background
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {SEASON_OPTIONS.map((opt) => {
                const active = settings.season === opt.id
                return (
                  <button
                    key={opt.id}
                    id={`season-btn-${opt.id}`}
                    type="button"
                    onClick={() => onChange((s) => ({ ...s, season: opt.id }))}
                    className="ios-press rounded-xl px-2.5 py-2 text-left transition-all"
                    style={{
                      backgroundColor: active
                        ? 'var(--ios-amber-soft)'
                        : 'var(--ios-card)',
                      outline: active
                        ? '1.5px solid var(--ios-amber)'
                        : '0.5px solid var(--ios-separator)',
                    }}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div
                      className="truncate text-[11px]"
                      style={{ color: 'var(--ios-label-secondary)' }}
                    >
                      {opt.sub}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Appearance */}
          <div>
            <p
              className="mb-1.5 px-1 text-xs font-medium uppercase tracking-wider"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              Appearance
            </p>
            <div
              className="grid grid-cols-3 gap-1 rounded-xl p-1"
              style={{ backgroundColor: 'var(--ios-fill)' }}
            >
              {THEMES.map((t) => {
                const active = settings.theme === t.id
                return (
                  <button
                    key={t.id}
                    id={`theme-btn-${t.id}`}
                    type="button"
                    onClick={() => onChange((s) => ({ ...s, theme: t.id }))}
                    className="ios-press rounded-lg py-1.5 text-sm font-semibold"
                    style={{
                      backgroundColor: active ? 'var(--ios-card)' : 'transparent',
                      color: active
                        ? 'var(--ios-label)'
                        : 'var(--ios-label-secondary)',
                    }}
                  >
                    {t.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Bell Volume & Device Switches */}
          <div className="ios-card overflow-hidden">
            <div className="ios-row-divider px-4 py-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium">Bell Volume</span>
                <button
                  id="test-volume-bell-btn"
                  type="button"
                  onClick={handleTestVolume}
                  className="ios-press inline-flex items-center gap-1 text-xs font-semibold"
                  style={{ color: 'var(--ios-amber)' }}
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Test Bowl ({Math.round(settings.volume * 100)}%)
                </button>
              </div>
              <input
                id="volume-range-slider"
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={settings.volume}
                onChange={(e) =>
                  onChange((s) => ({ ...s, volume: Number(e.target.value) }))
                }
                className="w-full accent-amber-600"
              />
            </div>

            <div className="ios-row-divider flex items-center justify-between px-4 py-3.5">
              <div>
                <div className="text-sm font-medium">Keep Screen Awake</div>
                <div
                  className="text-xs"
                  style={{ color: 'var(--ios-label-secondary)' }}
                >
                  Prevent display sleep while timer runs
                </div>
              </div>
              <button
                id="toggle-keep-awake"
                type="button"
                role="switch"
                aria-checked={settings.keepAwake}
                onClick={() =>
                  onChange((s) => ({ ...s, keepAwake: !s.keepAwake }))
                }
                className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors"
                style={{
                  backgroundColor: settings.keepAwake
                    ? 'var(--ios-green)'
                    : 'var(--ios-fill)',
                }}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                    settings.keepAwake ? 'translate-x-5.5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between px-4 py-3.5">
              <div>
                <div className="text-sm font-medium">Haptic Cues</div>
                <div
                  className="text-xs"
                  style={{ color: 'var(--ios-label-secondary)' }}
                >
                  Subtle vibration alongside bell strikes
                </div>
              </div>
              <button
                id="toggle-haptics"
                type="button"
                role="switch"
                aria-checked={settings.hapticsEnabled}
                onClick={() =>
                  onChange((s) => ({
                    ...s,
                    hapticsEnabled: !s.hapticsEnabled,
                  }))
                }
                className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors"
                style={{
                  backgroundColor: settings.hapticsEnabled
                    ? 'var(--ios-green)'
                    : 'var(--ios-fill)',
                }}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                    settings.hapticsEnabled
                      ? 'translate-x-5.5'
                      : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Install on iPhone Helper */}
          <div className="ios-card flex items-start gap-3 p-3.5">
            <Smartphone
              className="mt-0.5 h-4 w-4 shrink-0"
              style={{ color: 'var(--ios-tint)' }}
            />
            <div className="text-xs">
              <div className="font-semibold">Add to iPhone Home Screen</div>
              <p
                className="mt-0.5 leading-relaxed"
                style={{ color: 'var(--ios-label-secondary)' }}
              >
                When opened in iPhone Safari via your hosted HTTPS link, tap{' '}
                <strong>Share</strong> → <strong>Add to Home Screen</strong> to
                install Stillness fullscreen without browser bars.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
