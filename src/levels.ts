import type { EvaGaugeTone } from '@/components/evangelion/progress'
import { berserkProgress } from './clock'

/** Alert levels. The countdown escalates through them; each themes the whole board. */
export type Level = 'standby' | 'contact' | 'critical' | 'berserk'
export const LEVEL_ORDER: Level[] = ['standby', 'contact', 'critical', 'berserk']

export type BadgeVariant = 'amber' | 'blue' | 'mint' | 'emergency' | 'red-plate'
/** A relay's status word and its badge colour. */
export type Relay = [string, BadgeVariant]
export type StatTone = 'default' | 'ok' | 'warn' | 'alert'

/**
 * Per-level configuration. The telemetry store (src/telemetry.ts) turns this
 * into one shared, consistent state that every panel reads.
 */
export interface LevelSpec {
  label: string
  jp: string
  alert: { variant: 'nominal' | 'warning' | 'emergency'; jp: string; title: string }
  /** Baseline relay status per region; transient faults are layered on top. */
  relays: Relay[]
  /** Unit-level targets. Berserk ramps with the final minute's progress. */
  unit: () => { pilotSync: number; core: number; field: number; contamination: number }
  /** Region load baseline, % (before status effects). */
  load: number[]
  /** Base round-trip latency for the closest region, ms. */
  latency: number
  /** Phase offset range per region: bias magnitude and wander swing, degrees. */
  phase: { bias: [number, number]; swing: [number, number] }
  /** Transient faults this level can throw at one relay. */
  transients: Relay[]
  /** Mean time between transient faults, ms. */
  faultEvery: number
  /** How many activation-sequence steps are complete. */
  sequence: number
  power: 'internal' | 'external'
  /** What the countdown is counting toward while at this level. */
  next: { en: string; jp: string }
}

export const REGIONS = [
  { code: 'NA', name: 'NORTH AMERICA', distance: 0.6 },
  { code: 'EU', name: 'EUROPE', distance: 0.9 },
  { code: 'AP', name: 'ASIA-PACIFIC', distance: 1.4 },
  { code: 'OC', name: 'OCEANIA', distance: 1.6 },
  { code: 'SA', name: 'SOUTH AMERICA', distance: 1.1 },
  { code: 'AF', name: 'AFRICA', distance: 1.3 },
]

export const LEVELS: Record<Level, LevelSpec> = {
  standby: {
    label: 'STANDBY',
    jp: '待機',
    alert: { variant: 'nominal', jp: '異常なし', title: 'ALL REGIONS NOMINAL' },
    relays: REGIONS.map(() => ['NOMINAL', 'mint']),
    unit: () => ({ pilotSync: 41, core: 34, field: 40, contamination: 4 }),
    load: [38, 44, 31, 26, 35, 29],
    latency: 30,
    phase: { bias: [0, 5], swing: [2, 6] },
    transients: [['DRIFT', 'amber'], ['RESYNC', 'blue']],
    faultEvery: 4200,
    sequence: 0,
    power: 'external',
    next: { en: 'UNTIL CONTACT', jp: '接触まで' },
  },
  contact: {
    label: 'PATTERN BLUE',
    jp: '青',
    alert: { variant: 'warning', jp: '警戒態勢', title: 'PATTERN BLUE · CONTACT CONFIRMED' },
    relays: [['NOMINAL', 'mint'], ['CONTACT', 'blue'], ['CONTACT', 'blue'], ['NOMINAL', 'mint'], ['DRIFT', 'amber'], ['NOMINAL', 'mint']],
    unit: () => ({ pilotSync: 68, core: 58, field: 63, contamination: 22 }),
    load: [61, 72, 48, 40, 55, 44],
    latency: 80,
    phase: { bias: [4, 24], swing: [5, 14] },
    transients: [['DRIFT', 'amber'], ['CONTACT', 'blue'], ['RESYNC', 'blue']],
    faultEvery: 2800,
    sequence: 1,
    power: 'external',
    next: { en: 'UNTIL CRITICAL', jp: '危険域まで' },
  },
  critical: {
    label: 'CRITICAL',
    jp: '危険',
    alert: { variant: 'emergency', jp: '緊急事態', title: 'CRITICAL · FIELD INTEGRITY FAILING' },
    relays: [['DRIFT', 'amber'], ['CRITICAL', 'emergency'], ['DRIFT', 'amber'], ['OFFLINE', 'red-plate'], ['CRITICAL', 'emergency'], ['DRIFT', 'amber']],
    unit: () => ({ pilotSync: 112, core: 86, field: 91, contamination: 58 }),
    load: [84, 91, 72, 0, 78, 66],
    latency: 170,
    phase: { bias: [12, 68], swing: [10, 28] },
    transients: [['CRITICAL', 'emergency'], ['OFFLINE', 'red-plate'], ['DRIFT', 'amber'], ['RESYNC', 'blue']],
    faultEvery: 1800,
    sequence: 3,
    power: 'internal',
    next: { en: 'UNTIL LIMITER RELEASE', jp: '制限解除まで' },
  },
  berserk: {
    label: 'BERSERK 400%',
    jp: '暴走',
    alert: { variant: 'emergency', jp: '暴走', title: 'LIMITER RELEASED' },
    relays: [['OVERLOAD', 'emergency'], ['OVERLOAD', 'emergency'], ['LOST', 'red-plate'], ['LOST', 'red-plate'], ['OVERLOAD', 'emergency'], ['LOST', 'red-plate']],
    unit: () => {
      const p = berserkProgress()
      return { pilotSync: 140 + 260 * p, core: 100, field: 100, contamination: 70 + 30 * p }
    },
    load: [100, 100, 0, 0, 100, 0],
    latency: 220,
    phase: { bias: [60, 170], swing: [22, 55] },
    transients: [['OVERLOAD', 'emergency'], ['LOST', 'red-plate'], ['RESYNC', 'blue']],
    faultEvery: 1200,
    sequence: 4,
    power: 'internal',
    next: { en: 'ACTIVE TIME REMAINING', jp: '活動限界まで' },
  },
}

/** Log line emitted when the board enters a level. */
export const ENTRY_LOG: Record<Level, string> = {
  standby: 'SYSTEM RESET · ALL REGIONS STANDING BY',
  contact: 'ALERT LEVEL RAISED · PATTERN BLUE',
  critical: 'ALERT LEVEL RAISED · CRITICAL',
  berserk: 'LIMITER RELEASED · BERSERK',
}

export const isDown = (status: string) => status === 'LOST' || status === 'OFFLINE'

export const loadTone = (v: number): EvaGaugeTone => (v >= 90 ? 'red' : v >= 60 ? 'amber' : v < 1 ? 'grey' : 'mint')
export const meterTone = (v: number): EvaGaugeTone => (v >= 85 ? 'red' : v >= 55 ? 'amber' : 'mint')
export const syncTone = (v: number): StatTone => (v < 60 ? 'ok' : v < 100 ? 'default' : v < 150 ? 'warn' : 'alert')
export const latencyTone = (v: number): StatTone => (v < 80 ? 'ok' : v < 160 ? 'warn' : 'alert')
export const uplinkTone = (v: number): StatTone => (v > 95 ? 'ok' : v > 75 ? 'warn' : 'alert')
