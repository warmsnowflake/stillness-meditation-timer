export type BellSoundId =
  | 'tibetan-bowl'
  | 'temple-gong'
  | 'crystal-bowl'
  | 'tingsha'
  | 'zen-woodblock'
  | 'silent'

export type StrikeCount = 1 | 2 | 3

export interface BellCue {
  sound: BellSoundId
  strikes: StrikeCount
}

export interface MeditationPreset {
  id: string
  name: string
  /** Preparation countdown before Start Bell rings (0 to 300s) */
  prepSeconds: number
  /** Bell rung at end of preparation / start of Cycle 1 Interval 1 */
  startBell: BellCue
  /** Primary interval in the repeating pair */
  interval1Label: string
  interval1Seconds: number
  interval1Bell: BellCue
  /** Secondary interval in the repeating pair (0s skips Interval 2) */
  interval2Label: string
  interval2Seconds: number
  interval2Bell: BellCue
  /** Number of (Interval 1 -> Interval 2) repetitions (1 to 99) */
  repeatCount: number
  /** Final closing bell when all cycles finish */
  endBell: BellCue
  /** Optional post-end-bell quiet resonance / cool-down timer (0 to 300s) */
  coolDownSeconds: number
  /** Suppresses the final interval's transition bell so only endBell rings */
  suppressFinalIntervalBell: boolean
}

export type SessionPhaseKind = 'prep' | 'interval1' | 'interval2' | 'cooldown'

export interface TimelineSegment {
  id: string
  phase: SessionPhaseKind
  label: string
  durationSeconds: number
  startOffsetMs: number
  endOffsetMs: number
  /** 1-based cycle index for interval1/interval2, null for prep/cooldown */
  cycle: number | null
  totalCycles: number
  /** Bell rung at the exact start of this segment */
  onEnterBell: BellCue | null
  /** Bell rung when this segment finishes (used on the final active segment if no cooldown follows) */
  onCompleteBell: BellCue | null
}

export interface SessionLogEntry {
  id: string
  presetId: string
  presetName: string
  completedAt: string
  plannedSeconds: number
  actualSeconds: number
  cyclesCompleted: number
  totalCycles: number
  note?: string
}

export type ThemePreference = 'system' | 'light' | 'dark'

export type SeasonMode =
  | 'auto'
  | 'winter'
  | 'water'
  | 'spring'
  | 'summer'
  | 'autumn'
  | 'off'

export interface AppSettings {
  volume: number
  theme: ThemePreference
  season: SeasonMode
  hapticsEnabled: boolean
  keepAwake: boolean
}

export interface PersistedAppState {
  schemaVersion: 1 | 2 | 3
  activePresetId: string
  presets: MeditationPreset[]
  logs: SessionLogEntry[]
  settings: AppSettings
}
