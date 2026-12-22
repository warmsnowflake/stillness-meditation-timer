import type {
  BellCue,
  BellSoundId,
  LivingSoulConfig,
  LivingSoulSegmentMeta,
  LivingSoulStageKind,
  MeditationPreset,
  TimelineSegment,
} from '../types/timer'

const LIVING_SOUL_STORAGE_KEY = 'stillness_living_soul_config_v1'

const VALID_BELL_SOUNDS = new Set<BellSoundId>([
  'tibetan-bowl',
  'temple-gong',
  'crystal-bowl',
  'tingsha',
  'zen-woodblock',
  'silent',
])

export const DEFAULT_LIVING_SOUL_CONFIG: LivingSoulConfig = {
  cleansingBreaths: 3,
  peakCount: 7,
  pyramidLoops: 1,
  continuousLoops: false,
  restBreaths: 10,
  secondsPerCount: 1.0,
  chimeMode: 'stage-chimes',
  bellSound: 'tibetan-bowl',
}

/** Cleansing breath counts: deep 1:2 grounding breath (3 in / 6 out) */
export const CLEANSING_INHALE_COUNTS = 3
export const CLEANSING_EXHALE_COUNTS = 6

/** Natural resting breath counts: effortless gentle rhythm (4 in / 4 out) */
export const REST_INHALE_COUNTS = 4
export const REST_EXHALE_COUNTS = 4

export function sanitizeLivingSoulConfig(
  raw?: Partial<LivingSoulConfig> | null,
): LivingSoulConfig {
  const cleansingBreaths = Math.max(
    1,
    Math.min(
      12,
      Math.round(
        raw?.cleansingBreaths ?? DEFAULT_LIVING_SOUL_CONFIG.cleansingBreaths,
      ),
    ),
  )
  const peakCount = Math.max(
    3,
    Math.min(
      10,
      Math.round(raw?.peakCount ?? DEFAULT_LIVING_SOUL_CONFIG.peakCount),
    ),
  )
  const pyramidLoops = Math.max(
    1,
    Math.min(
      12,
      Math.round(raw?.pyramidLoops ?? DEFAULT_LIVING_SOUL_CONFIG.pyramidLoops),
    ),
  )
  const continuousLoops = Boolean(raw?.continuousLoops)
  const restBreaths = Math.max(
    1,
    Math.min(
      30,
      Math.round(raw?.restBreaths ?? DEFAULT_LIVING_SOUL_CONFIG.restBreaths),
    ),
  )
  const secondsPerCount = Math.max(
    0.6,
    Math.min(
      2.5,
      Number(
        (
          raw?.secondsPerCount ?? DEFAULT_LIVING_SOUL_CONFIG.secondsPerCount
        ).toFixed(2),
      ),
    ),
  )
  const chimeMode =
    raw?.chimeMode === 'breath-turns' ||
    raw?.chimeMode === 'silent' ||
    raw?.chimeMode === 'stage-chimes'
      ? raw.chimeMode
      : DEFAULT_LIVING_SOUL_CONFIG.chimeMode

  const bellSound =
    raw?.bellSound && VALID_BELL_SOUNDS.has(raw.bellSound)
      ? raw.bellSound
      : DEFAULT_LIVING_SOUL_CONFIG.bellSound

  return {
    cleansingBreaths,
    peakCount,
    pyramidLoops,
    continuousLoops,
    restBreaths,
    secondsPerCount,
    chimeMode,
    bellSound,
  }
}

export function loadLivingSoulConfig(): LivingSoulConfig {
  if (typeof window === 'undefined') return DEFAULT_LIVING_SOUL_CONFIG
  try {
    const raw = window.localStorage.getItem(LIVING_SOUL_STORAGE_KEY)
    if (!raw) return DEFAULT_LIVING_SOUL_CONFIG
    const parsed = JSON.parse(raw) as Partial<LivingSoulConfig>
    return sanitizeLivingSoulConfig(parsed)
  } catch {
    return DEFAULT_LIVING_SOUL_CONFIG
  }
}

export function saveLivingSoulConfig(config: LivingSoulConfig): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      LIVING_SOUL_STORAGE_KEY,
      JSON.stringify(sanitizeLivingSoulConfig(config)),
    )
  } catch {
    // Ignore storage quota errors
  }
}

export interface LivingSoulSummary {
  cleansingSeconds: number
  singleLoopSeconds: number
  allLoopsSeconds: number
  restSeconds: number
  totalSeconds: number
  totalBreaths: number
  pyramidBreathsPerLoop: number
}

export function computeLivingSoulSummary(
  rawConfig: LivingSoulConfig,
): LivingSoulSummary {
  const cfg = sanitizeLivingSoulConfig(rawConfig)
  const cleansingCounts =
    cfg.cleansingBreaths * (CLEANSING_INHALE_COUNTS + CLEANSING_EXHALE_COUNTS)

  const halfPyramidInhaleSum = (cfg.peakCount * (cfg.peakCount + 1)) / 2
  const singleAscendingCounts = halfPyramidInhaleSum * 3
  const singleDescendingCounts = halfPyramidInhaleSum * 3
  const singleLoopCounts = singleAscendingCounts + singleDescendingCounts
  const allLoopsCounts = singleLoopCounts * cfg.pyramidLoops

  const restCounts = cfg.restBreaths * (REST_INHALE_COUNTS + REST_EXHALE_COUNTS)

  const cleansingSeconds = cleansingCounts * cfg.secondsPerCount
  const singleLoopSeconds = singleLoopCounts * cfg.secondsPerCount
  const allLoopsSeconds = allLoopsCounts * cfg.secondsPerCount
  const restSeconds = restCounts * cfg.secondsPerCount
  const totalSeconds = cleansingSeconds + allLoopsSeconds + restSeconds

  const pyramidBreathsPerLoop = cfg.peakCount * 2
  const totalBreaths =
    cfg.cleansingBreaths +
    pyramidBreathsPerLoop * cfg.pyramidLoops +
    cfg.restBreaths

  return {
    cleansingSeconds,
    singleLoopSeconds,
    allLoopsSeconds,
    restSeconds,
    totalSeconds,
    totalBreaths,
    pyramidBreathsPerLoop,
  }
}

export function createLivingSoulPreset(
  rawConfig: LivingSoulConfig,
): MeditationPreset {
  const cfg = sanitizeLivingSoulConfig(rawConfig)
  const effectiveSound: BellSoundId =
    cfg.chimeMode === 'silent' ? 'silent' : cfg.bellSound

  return {
    id: 'living-soul-breathwork',
    name: cfg.continuousLoops
      ? 'Living Soul Breathwork (∞ Pyramid)'
      : cfg.pyramidLoops > 1
        ? `Living Soul Breathwork (${cfg.pyramidLoops}× Pyramid)`
        : 'Living Soul Breathwork',
    phaseCount: 2,
    prepSeconds: 0,
    startBell: { sound: effectiveSound, strikes: 1 },
    interval1Label: 'Breathe In',
    interval1Seconds: Math.max(1, Math.round(cfg.secondsPerCount)),
    interval1Bell: { sound: effectiveSound, strikes: 1 },
    interval2Label: 'Breathe Out',
    interval2Seconds: Math.max(2, Math.round(cfg.secondsPerCount * 2)),
    interval2Bell: { sound: effectiveSound, strikes: 1 },
    interval3Label: 'Phase 3',
    interval3Seconds: 0,
    interval3Bell: { sound: effectiveSound, strikes: 1 },
    interval4Label: 'Phase 4',
    interval4Seconds: 0,
    interval4Bell: { sound: effectiveSound, strikes: 1 },
    repeatCount: cfg.pyramidLoops,
    continuousRepeat: cfg.continuousLoops,
    endBell: { sound: effectiveSound, strikes: 3 },
    coolDownSeconds: 0,
    suppressFinalIntervalBell: true,
    livingSoul: cfg,
  }
}

export function buildLivingSoulTimeline(
  preset: MeditationPreset,
  rawConfig: LivingSoulConfig,
  continuousHorizonSeconds = 3600,
): TimelineSegment[] {
  const cfg = sanitizeLivingSoulConfig(rawConfig)
  const isContinuous = Boolean(cfg.continuousLoops || preset.continuousRepeat)
  const segments: TimelineSegment[] = []
  let cursorMs = 0

  const tuneSound: BellSoundId =
    cfg.chimeMode === 'silent' ? 'silent' : cfg.bellSound
  const isSilent = tuneSound === 'silent'
  const withBreathTurnTicks = !isSilent && cfg.chimeMode === 'breath-turns'

  const stageCue: BellCue | null = isSilent
    ? null
    : { sound: tuneSound, strikes: 1 }
  const openingCue: BellCue | null = isSilent
    ? null
    : preset.startBell.sound === 'silent'
      ? null
      : { sound: tuneSound, strikes: preset.startBell.strikes }
  const turnTickCue: BellCue | null = withBreathTurnTicks
    ? { sound: tuneSound, strikes: 1 }
    : null
  const closingCue: BellCue | null = isSilent
    ? null
    : preset.endBell.sound === 'silent'
      ? null
      : { sound: tuneSound, strikes: preset.endBell.strikes }

  const summary = computeLivingSoulSummary(cfg)
  const horizonSec = Math.max(1800, continuousHorizonSeconds)
  const effectiveLoops = isContinuous
    ? Math.min(
        400,
        Math.max(
          cfg.pyramidLoops * 2,
          20,
          Math.ceil(horizonSec / Math.max(5, summary.singleLoopSeconds)),
        ),
      )
    : cfg.pyramidLoops

  const pushBreathPair = (opts: {
    idPrefix: string
    stage: LivingSoulStageKind
    stageKey: string
    stageLabel: string
    inhaleCounts: number
    exhaleCounts: number
    stepIndexInStage: number
    totalStepsInStage: number
    loopIndex: number | null
    stageStartCue: BellCue | null
    isVeryLastBreath: boolean
  }) => {
    const inhaleMs = Math.max(
      200,
      Math.round(opts.inhaleCounts * cfg.secondsPerCount * 1000),
    )
    const exhaleMs = Math.max(
      200,
      Math.round(opts.exhaleCounts * cfg.secondsPerCount * 1000),
    )

    const baseMeta: Omit<LivingSoulSegmentMeta, 'direction' | 'targetCounts'> =
      {
        stage: opts.stage,
        stageKey: opts.stageKey,
        stageLabel: opts.stageLabel,
        inhaleCounts: opts.inhaleCounts,
        exhaleCounts: opts.exhaleCounts,
        secondsPerCount: cfg.secondsPerCount,
        stepIndexInStage: opts.stepIndexInStage,
        totalStepsInStage: opts.totalStepsInStage,
        peakCount: cfg.peakCount,
        loopIndex: opts.loopIndex,
        totalLoops: cfg.pyramidLoops,
        isContinuous,
      }

    const inhaleLabel =
      opts.stage === 'cleansing'
        ? `Cleansing Breath ${opts.stepIndexInStage}/${opts.totalStepsInStage} · In (${opts.inhaleCounts})`
        : opts.stage === 'rest'
          ? `Rest Breath ${opts.stepIndexInStage}/${opts.totalStepsInStage} · In`
          : `${opts.stage === 'ascending' ? 'Ascending' : 'Descending'} · In ${opts.inhaleCounts} (Out ${opts.exhaleCounts})`

    const exhaleLabel =
      opts.stage === 'cleansing'
        ? `Cleansing Breath ${opts.stepIndexInStage}/${opts.totalStepsInStage} · Out (${opts.exhaleCounts})`
        : opts.stage === 'rest'
          ? `Rest Breath ${opts.stepIndexInStage}/${opts.totalStepsInStage} · Out`
          : `${opts.stage === 'ascending' ? 'Ascending' : 'Descending'} · Out ${opts.exhaleCounts} (In ${opts.inhaleCounts})`

    const inStart = cursorMs
    const inEnd = inStart + inhaleMs
    cursorMs = inEnd
    segments.push({
      id: `${opts.idPrefix}-in`,
      phase: 'interval1',
      label: inhaleLabel,
      durationSeconds: inhaleMs / 1000,
      startOffsetMs: inStart,
      endOffsetMs: inEnd,
      cycle: opts.loopIndex,
      totalCycles: cfg.pyramidLoops,
      isContinuous,
      onEnterBell: opts.stageStartCue ?? turnTickCue,
      onCompleteBell: null,
      livingSoulMeta: {
        ...baseMeta,
        direction: 'inhale',
        targetCounts: opts.inhaleCounts,
      },
    })

    const outStart = cursorMs
    const outEnd = outStart + exhaleMs
    cursorMs = outEnd
    segments.push({
      id: `${opts.idPrefix}-out`,
      phase: 'interval2',
      label: exhaleLabel,
      durationSeconds: exhaleMs / 1000,
      startOffsetMs: outStart,
      endOffsetMs: outEnd,
      cycle: opts.loopIndex,
      totalCycles: cfg.pyramidLoops,
      isContinuous,
      onEnterBell: turnTickCue,
      onCompleteBell: opts.isVeryLastBreath ? closingCue : null,
      livingSoulMeta: {
        ...baseMeta,
        direction: 'exhale',
        targetCounts: opts.exhaleCounts,
      },
    })
  }

  // 1. Cleansing Breaths
  for (let b = 1; b <= cfg.cleansingBreaths; b += 1) {
    pushBreathPair({
      idPrefix: `ls-clean-${b}`,
      stage: 'cleansing',
      stageKey: 'cleansing',
      stageLabel: 'Cleansing Breaths',
      inhaleCounts: CLEANSING_INHALE_COUNTS,
      exhaleCounts: CLEANSING_EXHALE_COUNTS,
      stepIndexInStage: b,
      totalStepsInStage: cfg.cleansingBreaths,
      loopIndex: null,
      stageStartCue: b === 1 ? openingCue : null,
      isVeryLastBreath: false,
    })
  }

  // 2, 3, 4. Ascending + Descending × effectiveLoops
  for (let loop = 1; loop <= effectiveLoops; loop += 1) {
    for (let n = 1; n <= cfg.peakCount; n += 1) {
      pushBreathPair({
        idPrefix: `ls-L${loop}-asc-${n}`,
        stage: 'ascending',
        stageKey: `asc-${loop}`,
        stageLabel: 'Ascending Phase',
        inhaleCounts: n,
        exhaleCounts: n * 2,
        stepIndexInStage: n,
        totalStepsInStage: cfg.peakCount,
        loopIndex: loop,
        stageStartCue: n === 1 ? stageCue : null,
        isVeryLastBreath: false,
      })
    }

    for (let n = cfg.peakCount; n >= 1; n -= 1) {
      const stepIdx = cfg.peakCount - n + 1
      pushBreathPair({
        idPrefix: `ls-L${loop}-desc-${n}`,
        stage: 'descending',
        stageKey: `desc-${loop}`,
        stageLabel: 'Descending Phase',
        inhaleCounts: n,
        exhaleCounts: n * 2,
        stepIndexInStage: stepIdx,
        totalStepsInStage: cfg.peakCount,
        loopIndex: loop,
        stageStartCue: stepIdx === 1 ? stageCue : null,
        isVeryLastBreath: false,
      })
    }
  }

  // 5. Rest Breaths (skipped while in open-ended continuous pyramid flow)
  if (!isContinuous) {
    for (let r = 1; r <= cfg.restBreaths; r += 1) {
      pushBreathPair({
        idPrefix: `ls-rest-${r}`,
        stage: 'rest',
        stageKey: 'rest',
        stageLabel: `Rest · ${cfg.restBreaths} Breaths`,
        inhaleCounts: REST_INHALE_COUNTS,
        exhaleCounts: REST_EXHALE_COUNTS,
        stepIndexInStage: r,
        totalStepsInStage: cfg.restBreaths,
        loopIndex: null,
        stageStartCue: r === 1 ? stageCue : null,
        isVeryLastBreath: r === cfg.restBreaths,
      })
    }
  }

  return segments
}

export function computeLiveBreathCount(
  segmentProgress: number,
  targetCounts: number,
): { currentCount: number; intraCountProgress: number } {
  const safeTargets = Math.max(1, targetCounts)
  const p = Math.max(0, Math.min(0.999999, segmentProgress))
  const exact = p * safeTargets
  const zeroBased = Math.floor(exact)
  return {
    currentCount: Math.min(safeTargets, zeroBased + 1),
    intraCountProgress: exact - zeroBased,
  }
}
