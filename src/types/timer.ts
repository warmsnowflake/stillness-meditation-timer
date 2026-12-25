export type BellSoundId =
  | 'tibetan-bowl'
  | 'temple-gong'
  | 'crystal-bowl'
  | 'tingsha'
  | 'zen-woodblock'
  | 'silent'

export type StrikeCount = 1 | 2 | 3

export type PhaseCount = 1 | 2 | 3 | 4

export interface BellCue {
  sound: BellSoundId
  strikes: StrikeCount
}

export interface MeditationPreset {
  id: string
  name: string
  /** Number of active phases per repeating cycle (1 to 4; inferred if omitted on legacy presets) */
  phaseCount?: PhaseCount
  /** Opening countdown before Cycle 1 Phase 1 begins */
  prepSeconds: number
  /** Bell rung at session start and Cycle 1 Phase 1 entry */
  startBell: BellCue
  /** Phase 1 */
  interval1Label: string
  interval1Seconds: number
  interval1Bell: BellCue
  /** Phase 2 (0s skips Phase 2) */
  interval2Label: string
  interval2Seconds: number
  interval2Bell: BellCue
  /** Optional Phase 3 (e.g. Anulom-Vilom exhale: 5s / 20s / 10s) */
  interval3Label?: string
  interval3Seconds?: number
  interval3Bell?: BellCue
  /** Optional Phase 4 (e.g. Box Breathing hold: 7s / 7s / 7s / 7s) */
  interval4Label?: string
  interval4Seconds?: number
  interval4Bell?: BellCue
  /** Number of cycle repetitions (1 to 99) */
  repeatCount: number
  /** When true, the repeatable cycle phase continues indefinitely until manually stopped */
  continuousRepeat?: boolean
  /** Final closing bell when all cycles finish */
  endBell: BellCue
  /** Optional closing End Phase duration before Ending Bell */
  coolDownSeconds: number
  /** Suppresses the final phase's transition bell when coolDownSeconds === 0 so only endBell rings */
  suppressFinalIntervalBell: boolean
}

export type SessionPhaseKind =
  | 'prep'
  | 'interval1'
  | 'interval2'
  | 'interval3'
  | 'interval4'
  | 'cooldown'

export interface TimelineSegment {
  id: string
  phase: SessionPhaseKind
  label: string
  durationSeconds: number
  startOffsetMs: number
  endOffsetMs: number
  /** 1-based cycle index for interval1..interval4, null for prep/cooldown */
  cycle: number | null
  totalCycles: number
  /** True when repeating cycles run open-ended until manual Stop */
  isContinuous?: boolean
  /** Bell rung at the exact start of this segment */
  onEnterBell: BellCue | null
  /** Bell rung when this segment finishes */
  onCompleteBell: BellCue | null
}

export type SigilCategory =
  | 'higher_consciousness'
  | 'healing'
  | 'protection'
  | 'wealth'
  | 'solar_spells'

export interface SigilRecommendedTimerPreset {
  phaseCount: 1 | 2 | 3 | 4
  interval1Label: string
  interval1Seconds: number
  interval2Label: string
  interval2Seconds: number
  repeatCount: number
}

export interface DailySigilItem {
  id: string
  catalogNumber?: number
  reviewRefNumber?: number
  category?: SigilCategory
  dateLabel: string
  title: string
  intent: string
  imageUrl: string
  sourceAttribution?: string
  defaultGazeSeconds: number
  recommendedTimerPreset?: SigilRecommendedTimerPreset
  wordOfPower?: string | null
  belowSigilPrompt?: string | null
  closingAction?: string | null
  practiceNote?: string | null
  moreInfoText?: string | null
  width?: number
  height?: number
  isCustom?: boolean
  /** Reserved for future dedicated eclipse-protection sigils (regular sigils default to false) */
  allowDuringEclipse?: boolean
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
  sigilId?: string
  sigilIntent?: string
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

export type BreathVisualMode =
  | 'off'
  | 'coral-orb'
  | 'heart-coherence'
  | 'fibonacci'
  | 'phase-orbit'

export type AmbientMusicId =
  | 'off'
  | 'gentle-rain'
  | 'handpan'
  | 'bansuri'
  | 'earth-drone'
  | 'ocean-waves'
  | 'water-flowing'

export interface AppSettings {
  volume: number
  theme: ThemePreference
  season: SeasonMode
  hapticsEnabled: boolean
  keepAwake: boolean
  breathVisual: BreathVisualMode
  ambientMusic: AmbientMusicId
  musicVolume: number
}

export interface PersistedAppState {
  schemaVersion: 1 | 2 | 3 | 4 | 5
  activePresetId: string
  presets: MeditationPreset[]
  logs: SessionLogEntry[]
  settings: AppSettings
}
