# AGENTS.md — Stillness Meditation Timer Architecture & Invariants

## 1. Directory & Module Boundaries (4-Layer Architecture)
Keep files under 220 lines and strictly respect layer boundaries so parallel agents can edit without conflicts:
- `src/types/timer.ts` — Canonical TypeScript interfaces for `Start / (Interval 1 - Interval 2) × Repeat / End` presets, timeline segments, bell cues, and `schemaVersion: 1` persisted state.
- `src/engine/timeline.ts` — Pure deterministic timeline compiler & wall-clock position resolver (zero DOM/React imports).
- `src/engine/bellSynthesizer.ts` — Web Audio API modal/additive acoustic synthesizer (`AudioEngineAdapter`).
- `src/engine/platformAdapters.ts` — Capacitor-ready adapters for Screen Wake Lock and Haptics.
- `src/storage/persistence.ts` — Versioned `localStorage` persistence, schema migration, and streak math.
- `src/hooks/useMeditationSession.ts` — Drift-free `performance.now()` React session controller.
- `src/components/` — Modern iOS Native (Apple HIG) presentational views & sheets.

## 2. Critical Engineering Invariants
1. **iOS Audio Unlock:** `bellEngine.unlock()` MUST be called synchronously inside the user's direct pointer/click handler (`Start` or `Preview`) so iOS Safari/WebView resumes `AudioContext`.
2. **Drift-Free Timing:** Never decrement counters via `setInterval` ticks; compute elapsed time against `performance.now()` wall-clock anchors.
3. **Final-Cycle Boundary:** When `suppressFinalIntervalBell` is enabled, the last phase of the final repeat cycle omits its interval transition bell so only `endBell` rings.
4. **Storage Compatibility:** Bump `SCHEMA_VERSION` and add a migration branch in `src/storage/persistence.ts` whenever `PersistedAppState` changes.

## 3. Verification & Capacitor iOS App Store Path
- Run `npm test` (Vitest timeline & boundary tests) and `npm run build` (`tsc -b && vite build`) after changes.
- To wrap for iOS App Store: `npm install @capacitor/core @capacitor/ios @capacitor/local-notifications @capacitor/haptics @capacitor-community/keep-awake && npx cap init && npm run build && npx cap add ios`, then wire native plugins inside `src/engine/platformAdapters.ts`.
