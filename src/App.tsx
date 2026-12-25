import {
  BarChart3,
  Bookmark,
  Droplets,
  Flower2,
  Leaf,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Sun,
  Timer,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActiveSessionModal } from './components/ActiveSessionModal'
import { DailySigilView } from './components/DailySigilView'
import { JournalStatsView } from './components/JournalStatsView'
import { PresetsView } from './components/PresetsView'
import { SeasonalBackdrop } from './components/SeasonalBackdrop'
import { SettingsSheet } from './components/SettingsSheet'
import { TimerConfigView } from './components/TimerConfigView'
import {
  clearDailySigilCustomPreset,
  createDefaultSigilTimerPreset,
  DAILY_SIGILS_CATALOG,
  getDailyThreeSigils,
  loadCustomDailySigils,
  loadDailySigilTimerPreset,
  saveCustomDailySigils,
  saveDailySigilTimerPreset,
} from './data/dailySigils'
import {
  getEclipseLockoutStatus,
  localDateFromSerial,
  toLocalCalendarSerial,
} from './engine/eclipseLockout'
import { detectUniformBellSound } from './engine/formulaParser'
import { resolveActiveSeason, SEASONS_CATALOG } from './engine/seasons'
import { useMeditationSession } from './hooks/useMeditationSession'
import {
  importBackupPayload,
  loadPersistedState,
  savePersistedState,
  serializeBackupPayload,
} from './storage/persistence'
import type {
  AppSettings,
  DailySigilItem,
  MeditationPreset,
  PersistedAppState,
  SeasonMode,
  SessionLogEntry,
} from './types/timer'

type ActiveTab = 'timer' | 'sigil' | 'presets' | 'journal'

const SEASON_CYCLE: SeasonMode[] = [
  'autumn',
  'winter',
  'water',
  'spring',
  'summer',
  'auto',
  'off',
]

export function App() {
  const [appState, setAppState] = useState<PersistedAppState>(() =>
    loadPersistedState(),
  )
  const [todaySerial, setTodaySerial] = useState<number>(() =>
    toLocalCalendarSerial(new Date()),
  )
  const todayDate = useMemo(
    () => localDateFromSerial(todaySerial),
    [todaySerial],
  )
  const todayThreeSigils = useMemo(
    () => getDailyThreeSigils(todayDate),
    [todayDate],
  )
  const eclipseStatus = useMemo(
    () => getEclipseLockoutStatus(todayDate),
    [todayDate],
  )
  const [customSigils, setCustomSigils] = useState<DailySigilItem[]>(() =>
    loadCustomDailySigils(),
  )
  const visibleSigils = useMemo(
    () => [...todayThreeSigils, ...customSigils],
    [todayThreeSigils, customSigils],
  )
  const [selectedSigilId, setSelectedSigilId] = useState<string>(
    () => todayThreeSigils[0]?.id ?? DAILY_SIGILS_CATALOG[0].id,
  )
  const selectedSigil = useMemo(
    () =>
      visibleSigils.find((s) => s.id === selectedSigilId) ??
      todayThreeSigils[0] ??
      DAILY_SIGILS_CATALOG[0],
    [visibleSigils, selectedSigilId, todayThreeSigils],
  )
  const [sigilTimerPreset, setSigilTimerPreset] = useState<MeditationPreset>(
    () =>
      loadDailySigilTimerPreset(
        todayThreeSigils[0] ?? DAILY_SIGILS_CATALOG[0],
      ),
  )
  const [activeTab, setActiveTab] = useState<ActiveTab>('timer')
  const [showSettings, setShowSettings] = useState(false)
  const [isDarkTheme, setIsDarkTheme] = useState(false)

  useEffect(() => {
    savePersistedState(appState)
  }, [appState])

  useEffect(() => {
    saveCustomDailySigils(customSigils)
  }, [customSigils])

  useEffect(() => {
    saveDailySigilTimerPreset(sigilTimerPreset, undefined, selectedSigil.id)
  }, [sigilTimerPreset, selectedSigil.id])

  // Refresh daily 3-sigil rotation & eclipse lockout across local midnight
  useEffect(() => {
    const syncCalendarDay = () => {
      const nextSerial = toLocalCalendarSerial(new Date())
      setTodaySerial((prevSerial) => {
        if (prevSerial === nextSerial) return prevSerial
        const nextThree = getDailyThreeSigils(localDateFromSerial(nextSerial))
        const first = nextThree[0]
        if (first) {
          setSelectedSigilId((currId) => {
            const stillVisible =
              nextThree.some((s) => s.id === currId) ||
              customSigils.some((s) => s.id === currId)
            if (!stillVisible) {
              setSigilTimerPreset((prevPreset) =>
                loadDailySigilTimerPreset(
                  first,
                  undefined,
                  detectUniformBellSound(prevPreset),
                ),
              )
              return first.id
            }
            return currId
          })
        }
        return nextSerial
      })
    }
    const onVis = () => {
      if (document.visibilityState === 'visible') syncCalendarDay()
    }
    window.addEventListener('focus', syncCalendarDay)
    document.addEventListener('visibilitychange', onVis)
    const timer = window.setInterval(syncCalendarDay, 60_000)
    return () => {
      window.removeEventListener('focus', syncCalendarDay)
      document.removeEventListener('visibilitychange', onVis)
      window.clearInterval(timer)
    }
  }, [customSigils])

  // Sync light/dark class on <html>
  useEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia('(prefers-color-scheme: dark)')

    const applyTheme = () => {
      const isDark =
        appState.settings.theme === 'dark' ||
        (appState.settings.theme === 'system' && media.matches)
      root.classList.toggle('dark', isDark)
      setIsDarkTheme(isDark)
    }

    applyTheme()
    media.addEventListener('change', applyTheme)
    return () => media.removeEventListener('change', applyTheme)
  }, [appState.settings.theme])

  const activeSeason = useMemo(
    () => resolveActiveSeason(appState.settings.season),
    [appState.settings.season],
  )

  const activePreset = useMemo(() => {
    return (
      appState.presets.find((p) => p.id === appState.activePresetId) ??
      appState.presets[0]
    )
  }, [appState.presets, appState.activePresetId])

  const handleRecordSession = useCallback((entry: SessionLogEntry) => {
    setAppState((prev) => ({
      ...prev,
      logs: [entry, ...prev.logs],
    }))
  }, [])

  const session = useMeditationSession({
    preset: activePreset,
    settings: appState.settings,
    onRecordSession: handleRecordSession,
    onNavigateToJournal: () => setActiveTab('journal'),
  })

  const handleUpdateActivePreset = useCallback(
    (updater: (prev: MeditationPreset) => MeditationPreset) => {
      setAppState((prev) => ({
        ...prev,
        presets: prev.presets.map((p) =>
          p.id === activePreset.id ? updater(p) : p,
        ),
      }))
    },
    [activePreset.id],
  )

  const handleDuplicatePreset = useCallback(() => {
    const newId = `preset-${Date.now()}`
    const copy: MeditationPreset = {
      ...activePreset,
      id: newId,
      name: `${activePreset.name} Copy`,
    }
    setAppState((prev) => ({
      ...prev,
      activePresetId: newId,
      presets: [copy, ...prev.presets],
    }))
  }, [activePreset])

  const handleCreateNewPreset = useCallback(() => {
    const newId = `preset-${Date.now()}`
    const fresh: MeditationPreset = {
      id: newId,
      name: 'Custom Routine',
      prepSeconds: 80,
      startBell: { sound: 'tibetan-bowl', strikes: 1 },
      interval1Label: 'Phase 1',
      interval1Seconds: 60,
      interval1Bell: { sound: 'tibetan-bowl', strikes: 1 },
      interval2Label: 'Phase 2',
      interval2Seconds: 0,
      interval2Bell: { sound: 'tibetan-bowl', strikes: 1 },
      interval3Label: 'Phase 3',
      interval3Seconds: 0,
      interval3Bell: { sound: 'tibetan-bowl', strikes: 1 },
      interval4Label: 'Phase 4',
      interval4Seconds: 0,
      interval4Bell: { sound: 'tibetan-bowl', strikes: 1 },
      repeatCount: 4,
      endBell: { sound: 'tibetan-bowl', strikes: 3 },
      coolDownSeconds: 60,
      suppressFinalIntervalBell: true,
    }
    setAppState((prev) => ({
      ...prev,
      activePresetId: newId,
      presets: [fresh, ...prev.presets],
    }))
    setActiveTab('timer')
  }, [])

  const handleDeletePreset = useCallback((id: string) => {
    setAppState((prev) => {
      if (prev.presets.length <= 1) return prev
      const remaining = prev.presets.filter((p) => p.id !== id)
      return {
        ...prev,
        presets: remaining,
        activePresetId:
          prev.activePresetId === id ? remaining[0].id : prev.activePresetId,
      }
    })
  }, [])

  const handleUpdateSettings = useCallback(
    (updater: (prev: AppSettings) => AppSettings) => {
      setAppState((prev) => ({
        ...prev,
        settings: updater(prev.settings),
      }))
    },
    [],
  )

  const handleCycleSeason = useCallback(() => {
    setAppState((prev) => {
      const idx = SEASON_CYCLE.indexOf(prev.settings.season)
      const next = SEASON_CYCLE[(idx + 1) % SEASON_CYCLE.length]
      return {
        ...prev,
        settings: { ...prev.settings, season: next },
      }
    })
  }, [])

  const handleAddManualSession = useCallback(
    (minutes: number, note: string) => {
      const secs = Math.round(minutes * 60)
      const entry: SessionLogEntry = {
        id: `log-${Date.now()}`,
        presetId: 'manual',
        presetName: 'Manual Entry',
        completedAt: new Date().toISOString(),
        plannedSeconds: secs,
        actualSeconds: secs,
        cyclesCompleted: 1,
        totalCycles: 1,
        note: note || undefined,
      }
      setAppState((prev) => ({
        ...prev,
        logs: [entry, ...prev.logs],
      }))
    },
    [],
  )

  const handleUpdateLogNote = useCallback(
    (id: string, nextNote: string | undefined) => {
      setAppState((prev) => ({
        ...prev,
        logs: prev.logs.map((l) => (l.id === id ? { ...l, note: nextNote } : l)),
      }))
    },
    [],
  )

  const handleDeleteLog = useCallback((id: string) => {
    setAppState((prev) => ({
      ...prev,
      logs: prev.logs.filter((l) => l.id !== id),
    }))
  }, [])

  const handleSelectSigil = useCallback(
    (sigilId: string) => {
      setSelectedSigilId(sigilId)
      const found =
        visibleSigils.find((s) => s.id === sigilId) ??
        DAILY_SIGILS_CATALOG.find((s) => s.id === sigilId)
      if (found) {
        setSigilTimerPreset((prev) =>
          loadDailySigilTimerPreset(
            found,
            undefined,
            detectUniformBellSound(prev),
          ),
        )
      }
    },
    [visibleSigils],
  )

  const handleAddCustomSigil = useCallback((sigil: DailySigilItem) => {
    setCustomSigils((prev) => [sigil, ...prev])
    setSelectedSigilId(sigil.id)
    setSigilTimerPreset((prev) =>
      createDefaultSigilTimerPreset(sigil, detectUniformBellSound(prev)),
    )
  }, [])

  const handleDeleteCustomSigil = useCallback(
    (sigilId: string) => {
      clearDailySigilCustomPreset(sigilId)
      setCustomSigils((prev) => prev.filter((s) => s.id !== sigilId))
      const fallbackSigil = todayThreeSigils[0] ?? DAILY_SIGILS_CATALOG[0]
      setSelectedSigilId(fallbackSigil.id)
      setSigilTimerPreset((prev) =>
        loadDailySigilTimerPreset(
          fallbackSigil,
          undefined,
          detectUniformBellSound(prev),
        ),
      )
    },
    [todayThreeSigils],
  )

  const handleResetSigilRecommendedTimer = useCallback(() => {
    clearDailySigilCustomPreset(selectedSigil.id)
    setSigilTimerPreset((prev) =>
      createDefaultSigilTimerPreset(
        selectedSigil,
        detectUniformBellSound(prev),
      ),
    )
  }, [selectedSigil])

  const handleExportBackup = useCallback(() => {
    const json = serializeBackupPayload(appState)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const stamp = new Date().toISOString().slice(0, 10)
    const link = document.createElement('a')
    link.href = url
    link.download = `stillness-backup-${stamp}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
  }, [appState])

  const handleImportBackup = useCallback(
    (
      rawJson: string,
    ): { ok: true; summary: string } | { ok: false; error: string } => {
      const res = importBackupPayload(appState, rawJson)
      if (!res.ok) return res
      setAppState(res.nextState)
      const routineNote =
        res.addedPresets > 0
          ? ` and ${res.addedPresets} custom routine${res.addedPresets === 1 ? '' : 's'}`
          : ''
      return {
        ok: true,
        summary: `Restored backup (${res.addedLogs} new session${res.addedLogs === 1 ? '' : 's'} merged · ${res.totalLogs} total${routineNote}).`,
      }
    },
    [appState],
  )

  const SeasonIcon =
    activeSeason === 'winter'
      ? Snowflake
      : activeSeason === 'water'
        ? Droplets
        : activeSeason === 'spring'
          ? Flower2
          : activeSeason === 'summer'
            ? Sun
            : activeSeason === 'autumn'
              ? Leaf
              : Snowflake

  const seasonPillLabel =
    appState.settings.season === 'off'
      ? 'Season Off'
      : appState.settings.season === 'auto' && activeSeason
        ? `Auto · ${SEASONS_CATALOG[activeSeason].label}`
        : activeSeason
          ? SEASONS_CATALOG[activeSeason].label
          : 'Auto'

  return (
    <div className="relative min-h-screen">
      {/* Ambient Seasonal Particle Canvas (Snow in Winter, Petals, Fireflies, Leaves) */}
      <SeasonalBackdrop season={activeSeason} isDark={isDarkTheme} />

      {/* Translucent iOS Navigation Header */}
      <header
        className="ios-glass sticky top-0 z-30 border-b px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3"
        style={{ borderColor: 'var(--ios-separator)' }}
      >
        <div className="mx-auto flex max-w-lg items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Stillness</h1>
            <p
              className="text-[11px] font-medium"
              style={{ color: 'var(--ios-label-secondary)' }}
            >
              Meditation Timer & Bell
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="cycle-season-btn"
              type="button"
              onClick={handleCycleSeason}
              className="ios-press inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold"
              style={{ backgroundColor: 'var(--ios-fill)' }}
              title="Tap to preview seasonal backgrounds"
            >
              <SeasonIcon className="h-3.5 w-3.5" style={{ color: 'var(--ios-tint)' }} />
              <span>{seasonPillLabel}</span>
            </button>

            <button
              id="open-settings-btn"
              type="button"
              onClick={() => setShowSettings(true)}
              className="ios-press flex h-9 w-9 items-center justify-center rounded-full"
              style={{ backgroundColor: 'var(--ios-fill)' }}
              aria-label="Open preferences"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-lg px-4 pt-4">
        {activeTab === 'timer' && (
          <TimerConfigView
            preset={activePreset}
            settings={appState.settings}
            onUpdateSettings={(patch) =>
              handleUpdateSettings((s) => ({ ...s, ...patch }))
            }
            onUpdatePreset={handleUpdateActivePreset}
            onDuplicateAsNew={handleDuplicatePreset}
            onStartSession={() => session.startSession(activePreset, null)}
          />
        )}

        {activeTab === 'sigil' && (
          <DailySigilView
            dailySigils={todayThreeSigils}
            customSigils={customSigils}
            selectedSigil={selectedSigil}
            timerPreset={sigilTimerPreset}
            eclipseStatus={eclipseStatus}
            settings={appState.settings}
            onUpdateSettings={(patch) =>
              handleUpdateSettings((s) => ({ ...s, ...patch }))
            }
            onSelectSigil={handleSelectSigil}
            onAddCustomSigil={handleAddCustomSigil}
            onDeleteCustomSigil={handleDeleteCustomSigil}
            onUpdateTimerPreset={(updater) =>
              setSigilTimerPreset((prev) => updater(prev))
            }
            onResetRecommendedTimer={handleResetSigilRecommendedTimer}
            onNavigateToTimer={() => setActiveTab('timer')}
            onStartSigilSession={(presetToRun, sigilToRun) => {
              if (eclipseStatus.isRestricted && !sigilToRun.allowDuringEclipse) {
                return
              }
              session.startSession(presetToRun, sigilToRun)
            }}
          />
        )}

        {activeTab === 'presets' && (
          <PresetsView
            presets={appState.presets}
            activePresetId={activePreset.id}
            onSelectPreset={(id) => {
              setAppState((p) => ({ ...p, activePresetId: id }))
              setActiveTab('timer')
            }}
            onStartPreset={(id) => {
              const target = appState.presets.find((p) => p.id === id)
              setAppState((p) => ({ ...p, activePresetId: id }))
              if (target) {
                session.startSession(target, null)
              }
            }}
            onCreateNewPreset={handleCreateNewPreset}
            onDeletePreset={handleDeletePreset}
          />
        )}

        {activeTab === 'journal' && (
          <JournalStatsView
            logs={appState.logs}
            onAddManualSession={handleAddManualSession}
            onUpdateLogNote={handleUpdateLogNote}
            onDeleteLog={handleDeleteLog}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
          />
        )}
      </main>

      {/* Translucent iOS Bottom Tab Bar */}
      <nav
        aria-label="Primary navigation"
        className="ios-glass fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)]"
        style={{ borderColor: 'var(--ios-separator)' }}
      >
        <div className="mx-auto grid max-w-lg grid-cols-4 px-2 py-2">
          <button
            id="tab-timer"
            type="button"
            onClick={() => setActiveTab('timer')}
            className="ios-press flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold"
            style={{
              color:
                activeTab === 'timer'
                  ? 'var(--ios-amber)'
                  : 'var(--ios-label-secondary)',
            }}
          >
            <Timer className="h-5 w-5" />
            Timer
          </button>

          <button
            id="tab-sigil"
            type="button"
            onClick={() => setActiveTab('sigil')}
            className="ios-press flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold"
            style={{
              color:
                activeTab === 'sigil'
                  ? 'var(--ios-amber)'
                  : 'var(--ios-label-secondary)',
            }}
          >
            <Sparkles className="h-5 w-5" />
            Daily Sigil
          </button>

          <button
            id="tab-presets"
            type="button"
            onClick={() => setActiveTab('presets')}
            className="ios-press flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold"
            style={{
              color:
                activeTab === 'presets'
                  ? 'var(--ios-amber)'
                  : 'var(--ios-label-secondary)',
            }}
          >
            <Bookmark className="h-5 w-5" />
            Routines
          </button>

          <button
            id="tab-journal"
            type="button"
            onClick={() => setActiveTab('journal')}
            className="ios-press flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold"
            style={{
              color:
                activeTab === 'journal'
                  ? 'var(--ios-amber)'
                  : 'var(--ios-label-secondary)',
            }}
          >
            <BarChart3 className="h-5 w-5" />
            Mindful Log
          </button>
        </div>
      </nav>

      {/* Full-Screen Active Session Player */}
      <ActiveSessionModal
        preset={session.activeSessionPreset}
        activeSigil={session.activeSessionSigil}
        settings={appState.settings}
        onUpdateSettings={(patch) =>
          handleUpdateSettings((s) => ({ ...s, ...patch }))
        }
        status={session.status}
        snapshot={session.snapshot}
        isContinuousActive={session.isContinuousActive}
        lingeringOvertimeSeconds={session.lingeringOvertimeSeconds}
        dimmed={session.dimmed}
        hasSeasonalBackdrop={activeSeason !== null}
        onToggleDim={session.setDimmed}
        onPause={session.pauseSession}
        onResume={session.resumeSession}
        onSkip={session.skipSegment}
        onToggleContinuousRepeat={session.toggleContinuousRepeatLive}
        onStopSession={session.stopSessionToJournal}
        onStrikeBell={session.strikeBellManual}
        onFinish={session.finishAndClose}
      />

      {showSettings && (
        <SettingsSheet
          settings={appState.settings}
          onChange={handleUpdateSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  )
}

export default App
