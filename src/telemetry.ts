import { useSyncExternalStore } from 'react'
import { berserkProgress, reducedMotion, stamp } from './clock'
import { ENTRY_LOG, LEVELS, REGIONS, isDown, type Level, type Relay } from './levels'

/**
 * The single source of truth for every panel. One loop simulates the whole
 * board, and everything else is derived from it, so the panels always agree:
 *
 *   level + clock -> relay status per region (baseline + transient faults)
 *   relay status  -> that region's loss, load, latency and phase offset
 *   regions       -> worst latency, regions in contact, uplink, carrier phase
 *   all of it     -> chart history and the system log (real values, real events)
 */

export interface RegionState {
  code: string
  name: string
  status: Relay
  /** Phase offset from the reference, degrees. */
  offset: number
  /** Round-trip latency, ms. NaN while the region is down. */
  latency: number
  /** Load, % of capacity. */
  load: number
  /** Packet loss, %. */
  loss: number
}

export interface LogLine {
  id: number
  at: string
  text: string
  level: Level
  entry: boolean
}

export interface Telemetry {
  level: Level
  pilotSync: number
  core: number
  field: number
  contamination: number
  regions: RegionState[]
  /** Same reference until a status changes. */
  relays: Relay[]
  worstLatency: number
  worstRegion: string
  regionsUp: number
  uplink: number
  /** Carrier phase for the waveform, -50..50; updated twice a second. */
  carrierPhase: number
  /** One sample a second; same reference between samples. */
  history: { t: number; sync: number; core: number }[]
  /** Packet loss per region, sampled once a second; same reference between samples. */
  lossSample: number[]
  /** Newest first; same reference until a line is added. */
  log: LogLine[]
}

/* ---------- maths ---------- */

const gauss = () => {
  let u = 0
  while (u === 0) u = Math.random()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random())
}
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

/** Mean-reverting random walk (Ornstein-Uhlenbeck), scaled per call. */
class Walk {
  v = 0
  step(scale: number, revert = 0.04, strength = 0.05) {
    this.v = this.v * (1 - revert) + strength * Math.sqrt(2 * revert) * scale * gauss()
    return this.v
  }
}

/** How each relay status shapes its region's metrics. */
const EFFECT: Record<string, { loss: number; lat: number; load: (base: number) => number; phase: number }> = {
  NOMINAL: { loss: 0.3, lat: 1, load: (b) => b, phase: 0 },
  RESYNC: { loss: 5, lat: 1.3, load: (b) => b * 0.8, phase: 0 },
  CONTACT: { loss: 3, lat: 1.2, load: (b) => b * 1.1, phase: 18 },
  DRIFT: { loss: 7, lat: 1.35, load: (b) => b, phase: 36 },
  CRITICAL: { loss: 22, lat: 1.4, load: (b) => Math.max(b, 92), phase: 20 },
  OVERLOAD: { loss: 38, lat: 1.6, load: () => 100, phase: 30 },
  OFFLINE: { loss: 100, lat: NaN, load: () => 0, phase: 0 },
  LOST: { loss: 100, lat: NaN, load: () => 0, phase: 0 },
}

/* ---------- simulation state ---------- */

const TICK = 100
const STAGGER = 380 // ms between regions adopting a new level's baseline

interface RegionSim {
  baseline: Relay
  adoptAt: number
  pending: Relay
  bias: number
  swing: number
  f1: number
  f2: number
  p1: number
  p2: number
  offset: number
  latency: number
  load: number
  loss: number
  walk: { offset: Walk; latency: Walk; load: Walk; loss: Walk }
}

const sim = {
  now: 0,
  level: 'standby' as Level,
  requested: 'standby' as Level,
  unit: { pilotSync: 41, core: 34, field: 40, contamination: 4 },
  unitWalk: { pilotSync: new Walk(), core: new Walk(), field: new Walk(), contamination: new Walk() },
  regions: REGIONS.map<RegionSim>((_, i) => ({
    baseline: LEVELS.standby.relays[i],
    adoptAt: 0,
    pending: LEVELS.standby.relays[i],
    bias: 0,
    swing: 3,
    f1: rand(0.21, 0.46),
    f2: rand(0.55, 1.15),
    p1: rand(0, Math.PI * 2),
    p2: rand(0, Math.PI * 2),
    offset: 0,
    latency: LEVELS.standby.latency * REGIONS[i].distance,
    load: LEVELS.standby.load[i],
    loss: 0.3,
    walk: { offset: new Walk(), latency: new Walk(), load: new Walk(), loss: new Walk() },
  })),
  fault: null as { index: number; status: Relay; until: number } | null,
  nextFaultAt: 3000,
  nextRollAt: 0,
  nextReportAt: 1500,
  nextSampleAt: 0,
  nextCarrierAt: 0,
  sampleT: 0,
  logId: 0,
}

let snapshot: Telemetry = {
  level: 'standby',
  pilotSync: 41,
  core: 34,
  field: 40,
  contamination: 4,
  regions: [],
  relays: LEVELS.standby.relays,
  worstLatency: 0,
  worstRegion: 'NA',
  regionsUp: 6,
  uplink: 99.7,
  carrierPhase: 0,
  history: [],
  lossSample: REGIONS.map(() => 0.3),
  log: [],
}

function rollPhases() {
  const { bias, swing } = LEVELS[sim.level].phase
  for (const r of sim.regions) {
    r.bias = (Math.random() < 0.5 ? -1 : 1) * rand(bias[0], bias[1])
    r.swing = rand(swing[0], swing[1])
  }
  sim.nextRollAt = sim.now + rand(6000, 10000)
}

function log(text: string, entry = false) {
  const line: LogLine = { id: sim.logId++, at: stamp(), text, level: sim.level, entry }
  return [line, ...snapshot.log].slice(0, 7)
}

const fmt = (v: number, dp = 0) => (Number.isFinite(v) ? v.toFixed(dp) : '—')

/** A status change, worded from the region's actual numbers. */
function statusLine(code: string, status: string) {
  switch (status) {
    case 'LOST': return `ICB-${code} · CONTACT LOST`
    case 'OFFLINE': return `ICB-${code} · RELAY OFFLINE`
    case 'RESYNC': return `ICB-${code} · RESYNC IN PROGRESS`
    case 'DRIFT': return `ICB-${code} · PHASE DRIFT`
    case 'CONTACT': return `ICB-${code} · CONTACT REPORTED`
    case 'CRITICAL': return `ICB-${code} · CRITICAL · PACKET LOSS RISING`
    case 'OVERLOAD': return `ICB-${code} · OVERLOAD`
    default: return `ICB-${code} · LINK RESTORED`
  }
}

function tick(dt: number, calm: boolean) {
  sim.now += dt * 1000
  const now = sim.now
  let nextLog = snapshot.log

  // Level change: re-roll phase biases, stagger the new baselines in, log it.
  if (sim.requested !== sim.level) {
    sim.level = sim.requested
    rollPhases()
    sim.fault = null
    sim.nextFaultAt = now + LEVELS[sim.level].faultEvery * rand(0.5, 1)
    sim.regions.forEach((r, i) => {
      r.pending = LEVELS[sim.level].relays[i]
      r.adoptAt = now + i * STAGGER
    })
    nextLog = log(ENTRY_LOG[sim.level], true)
    snapshot = { ...snapshot, log: nextLog }
  }
  const spec = LEVELS[sim.level]
  if (now >= sim.nextRollAt) rollPhases()

  // Transient faults: one relay at a time, a few seconds each.
  if (sim.fault && now >= sim.fault.until) {
    sim.fault = null
    sim.nextFaultAt = now + spec.faultEvery * rand(0.4, 1.4)
  } else if (!sim.fault && now >= sim.nextFaultAt && !calm) {
    // Faults only hit live relays: a relay that is already down stays down.
    const live = sim.regions.map((r, i) => (isDown(r.baseline[0]) ? -1 : i)).filter((i) => i >= 0)
    if (live.length) sim.fault = { index: pick(live), status: pick(spec.transients), until: now + rand(1200, 3800) }
    else sim.nextFaultAt = now + spec.faultEvery
  }

  // Per region: status first, then metrics follow the status.
  const t = now / 1000
  const ramp = sim.level === 'berserk' ? 1 + berserkProgress() * 0.6 : 1
  const prevRelays = snapshot.relays
  const relays: Relay[] = []
  const regions: RegionState[] = sim.regions.map((r, i) => {
    if (now >= r.adoptAt) r.baseline = r.pending
    const status = sim.fault?.index === i ? sim.fault.status : r.baseline
    relays.push(status)
    const fx = EFFECT[status[0]] ?? EFFECT.NOMINAL
    const down = isDown(status[0])
    const k = calm ? 1 : 0.1 // ease per tick

    const wander = 0.65 * Math.sin(r.f1 * t * Math.PI * 2 + r.p1) + 0.35 * Math.sin(r.f2 * t * Math.PI * 2 + r.p2)
    const phaseTarget = status[0] === 'RESYNC' ? 0 : (r.bias + Math.sign(r.bias || 1) * fx.phase) * ramp + r.swing * ramp * wander
    const latTarget = spec.latency * REGIONS[i].distance * fx.lat * (1 + (ramp - 1) * 0.5)
    const loadTarget = fx.load(spec.load[i] || 40)
    const lossTarget = fx.loss

    const n = calm ? 0 : 1
    r.offset += (phaseTarget - r.offset) * (calm ? 1 : 0.15) + n * r.walk.offset.step(Math.max(Math.abs(phaseTarget), 6), 0.05, 0.12)
    r.load = clamp(r.load + (loadTarget - r.load) * k + n * r.walk.load.step(12, 0.04, 0.12), 0, 100)
    r.loss = clamp(r.loss + (lossTarget - r.loss) * k + n * r.walk.loss.step(Math.max(lossTarget, 1), 0.06, 0.2), 0, 100)
    if (down) r.load = Math.min(r.load, 2)
    if (!down) {
      const base = Number.isFinite(r.latency) ? r.latency : latTarget
      const spike = !calm && Math.random() < 0.004 ? latTarget * rand(0.4, 0.9) : 0
      r.latency = Math.max(8, base + (latTarget - base) * k + n * r.walk.latency.step(latTarget, 0.05, 0.08) + spike)
    } else {
      r.latency = NaN
    }

    return { code: REGIONS[i].code, name: REGIONS[i].name, status, offset: r.offset, latency: r.latency, load: r.load, loss: r.loss }
  })

  // Relay status changes: keep the array reference unless something changed, and log each change.
  const changed = relays.some((s, i) => s[0] !== prevRelays[i]?.[0])
  if (changed) {
    relays.forEach((s, i) => {
      if (s[0] !== prevRelays[i]?.[0]) nextLog = [{ ...log(statusLine(REGIONS[i].code, s[0]))[0] }, ...nextLog].slice(0, 7)
    })
  }

  // Unit: level targets plus walks; core load also tracks the regions' load.
  const u = spec.unit()
  const meanLoad = regions.reduce((s, r) => s + r.load, 0) / 6
  const meanBase = spec.load.reduce((s, v) => s + (v || 40), 0) / 6
  const nn = calm ? 0 : 1
  const ease = calm ? 1 : 0.08
  sim.unit.pilotSync += (u.pilotSync - sim.unit.pilotSync) * ease + nn * sim.unitWalk.pilotSync.step(u.pilotSync, 0.04, 0.05)
  sim.unit.core = clamp(sim.unit.core + (u.core + 0.25 * (meanLoad - meanBase) - sim.unit.core) * ease + nn * sim.unitWalk.core.step(Math.max(u.core, 10), 0.04, 0.05), 0, 100)
  sim.unit.field = clamp(sim.unit.field + (u.field - sim.unit.field) * ease + nn * sim.unitWalk.field.step(Math.max(u.field, 10), 0.04, 0.04), 0, 100)
  sim.unit.contamination = clamp(
    sim.unit.contamination + (u.contamination - sim.unit.contamination) * ease + nn * sim.unitWalk.contamination.step(Math.max(u.contamination, 8), 0.04, 0.06),
    0,
    100,
  )

  // Aggregates, all derived from the regions.
  const up = regions.filter((r) => !isDown(r.status[0]))
  const worst = up.reduce<RegionState | null>((w, r) => (!w || r.latency > w.latency ? r : w), null)
  const uplink = clamp(100 - regions.reduce((s, r) => s + r.loss, 0) / 6, 0, 100)

  let carrierPhase = snapshot.carrierPhase
  if (now >= sim.nextCarrierAt) {
    const live = up.filter((r) => Number.isFinite(r.offset))
    const mean = live.length ? live.reduce((s, r) => s + r.offset, 0) / live.length : 0
    // Never NaN: with every relay down the carrier just centres on zero.
    carrierPhase = Number.isFinite(mean) ? Math.round(clamp(mean / 3, -50, 50)) : 0
    sim.nextCarrierAt = now + 500
  }

  let { history, lossSample } = snapshot
  if (now >= sim.nextSampleAt) {
    sim.sampleT += 1
    const sample = { t: sim.sampleT, sync: Math.round(sim.unit.pilotSync), core: Math.round(sim.unit.core) }
    history = history.length ? [...history.slice(-39), sample] : Array.from({ length: 40 }, (_, j) => ({ ...sample, t: sim.sampleT - 39 + j }))
    lossSample = regions.map((r) => +r.loss.toFixed(1))
    sim.nextSampleAt = now + 1000
  }

  // Periodic reports quoting the numbers on screen.
  if (now >= sim.nextReportAt && !calm) {
    const lockRegion = pick(up.length ? up : regions)
    const locked = regions.filter((r) => !isDown(r.status[0]) && Math.abs(r.offset) < 30).length
    const reports: (() => string)[] = [
      () => `SYNC RATIO ${fmt(sim.unit.pilotSync, 1)}%`,
      () => (worst ? `ICB-${worst.code} · LATENCY ${fmt(worst.latency)} MS` : 'ALL RELAYS DARK'),
      () => `CORE LOAD ${fmt(sim.unit.core)}%`,
      () => `UPLINK INTEGRITY ${fmt(uplink, 1)}%`,
      () => `SYNC CHECK · ${locked}/6 IN PHASE`,
      () => `ICB-${lockRegion.code} · OFFSET ${lockRegion.offset >= 0 ? '+' : ''}${fmt(lockRegion.offset, 1)}°`,
    ]
    if (sim.level === 'critical' || sim.level === 'berserk') reports.push(() => `CONTAMINATION ${fmt(sim.unit.contamination)}%`)
    nextLog = [{ ...log(pick(reports)())[0] }, ...nextLog].slice(0, 7)
    const every = { standby: 2600, contact: 2000, critical: 1400, berserk: 900 }[sim.level]
    sim.nextReportAt = now + every * rand(0.6, 1.4)
  }

  snapshot = {
    level: sim.level,
    pilotSync: sim.unit.pilotSync,
    core: sim.unit.core,
    field: sim.unit.field,
    contamination: sim.unit.contamination,
    regions,
    relays: changed ? relays : prevRelays,
    worstLatency: worst?.latency ?? NaN,
    worstRegion: worst?.code ?? '—',
    regionsUp: up.length,
    uplink,
    carrierPhase,
    history,
    lossSample,
    log: nextLog,
  }
}

/* ---------- store plumbing ---------- */

const listeners = new Set<() => void>()
let timer = 0

function start() {
  const calm = reducedMotion()
  let last = performance.now()
  timer = window.setInterval(
    () => {
      const now = performance.now()
      tick(Math.min(0.5, (now - last) / 1000), calm)
      last = now
      listeners.forEach((l) => l())
    },
    calm ? 1000 : TICK,
  )
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) start()
  return () => {
    listeners.delete(listener)
    if (!listeners.size) window.clearInterval(timer)
  }
}

// Prime the first state so the first paint already shows real numbers.
tick(0, true)

/** Set by App when the countdown changes the level. */
export function setTelemetryLevel(level: Level) {
  sim.requested = level
}

/**
 * Read the shared telemetry. The selector must return a primitive or a
 * reference the store keeps stable (e.g. `s => s.relays`), so the panel only
 * re-renders when that value changes.
 */
export function useTelemetry<T>(select: (t: Telemetry) => T): T {
  return useSyncExternalStore(subscribe, () => select(snapshot), () => select(snapshot))
}
