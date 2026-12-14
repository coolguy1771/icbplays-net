import { memo, useEffect, useMemo } from 'react'
import { EvaLevelBars } from '@/components/evangelion/level-bars'
import { EvaMeter } from '@/components/evangelion/meter'
import { EvaWaveform } from '@/components/evangelion/waveform'
import { EvaStatTile } from '@/components/evangelion/sync/stat-tile'
import {
  EvaSystemMap,
  type SystemMapLink,
  type SystemMapNode,
  type SystemMapStatus,
} from '@/components/evangelion/system-map'
import { blip } from './audio'
import { LEVELS, REGIONS, latencyTone, loadTone, meterTone, syncTone, uplinkTone, type Level } from './levels'
import { Panel } from './Panel'
import { useTelemetry } from './telemetry'
import { useStaggered } from './useLive'

// Every panel reads the one shared telemetry store (src/telemetry.ts), so the
// numbers on screen always agree with each other.

const pct = (v: number) => Math.round(Math.min(100, Math.max(0, v)))

export const Readouts = memo(function Readouts() {
  const sync = useTelemetry((t) => t.pilotSync)
  const latency = useTelemetry((t) => t.worstLatency)
  const worst = useTelemetry((t) => t.worstRegion)
  const up = useTelemetry((t) => t.regionsUp)
  const uplink = useTelemetry((t) => t.uplink)

  return (
    <section className="hud-readouts" aria-label="Readouts">
      <EvaStatTile label="SYNC RATIO" labelJp="同調率" value={sync.toFixed(1)} unit="%" caption="PILOT / UNIT" tone={syncTone(sync)} />
      <EvaStatTile
        label="LATENCY"
        labelJp="遅延"
        value={Number.isFinite(latency) ? Math.round(latency) : '—'}
        unit="MS"
        caption={up ? `WORST · ICB-${worst}` : 'ALL RELAYS DARK'}
        tone={Number.isFinite(latency) ? latencyTone(latency) : 'alert'}
      />
      <EvaStatTile label="REGIONS" labelJp="地域" value={`${up}/6`} caption="IN CONTACT" tone={up === 6 ? 'ok' : 'alert'} />
      <EvaStatTile label="UPLINK" labelJp="通信" value={uplink.toFixed(1)} unit="%" caption="INTEGRITY" tone={uplinkTone(uplink)} />
    </section>
  )
})

export const LoadPanel = memo(function LoadPanel() {
  const regions = useTelemetry((t) => t.regions)
  return (
    <Panel title="REGIONAL LOAD" jp="地域負荷" meta="% CAPACITY">
      <EvaLevelBars
        columns={regions.map((r) => {
          const v = pct(r.load)
          return { key: r.code, label: r.code, value: v, tone: loadTone(v) }
        })}
        segments={12}
        threshold={90}
        thresholdLabel="LIMIT 90%"
        aria-label="Load by region"
      />
    </Panel>
  )
})

export const CorePanel = memo(function CorePanel() {
  const core = useTelemetry((t) => t.core)
  const field = useTelemetry((t) => t.field)
  const contamination = useTelemetry((t) => t.contamination)
  return (
    <Panel title="CORE" jp="主機関">
      <div className="eu-stack-md">
        <EvaMeter label="CORE LOAD" value={pct(core)} showValue tone={meterTone(core)} box />
        <EvaMeter label="FIELD STRENGTH" value={pct(field)} showValue tone={meterTone(field)} box />
        <EvaMeter label="CONTAMINATION" value={pct(contamination)} showValue tone={meterTone(contamination)} box />
      </div>
    </Panel>
  )
})

/** Carrier waveform: its phase is the live regions' mean offset (same data as the sync plots). */
export const PhaseHarmonics = memo(function PhaseHarmonics() {
  const phase = useTelemetry((t) => t.carrierPhase)
  return (
    <Panel title="PHASE HARMONICS" jp="同調波形">
      <EvaWaveform title="CARRIER" subtitle="ICB-01 · MEAN OF LIVE RELAYS" phase={phase} tolerance={22} readout axis={false} />
    </Panel>
  )
})

const STATUS: Record<string, SystemMapStatus> = {
  mint: 'ok',
  blue: 'warn',
  amber: 'warn',
  emergency: 'fail',
  'red-plate': 'offline',
}

/** Relay network: the hub, one relay per region, two lances per relay. */
export const RelayNetwork = memo(function RelayNetwork({ level }: { level: Level }) {
  const relays = useTelemetry((t) => t.relays)
  const data = useMemo(() => {
    const nodes: SystemMapNode[] = [{ id: 'hub', label: 'ICB-01', code: 'HUB', kind: 'hub', hub: true, status: 'ok' }]
    const links: SystemMapLink[] = []
    REGIONS.forEach((r, i) => {
      const status = STATUS[relays[i][1]]
      nodes.push({ id: r.code, label: r.code, code: 'RELAY', kind: 'relay', group: r.code, status, value: relays[i][0] })
      links.push({ from: 'hub', to: r.code, status, weight: 2 })
      for (const n of [1, 2]) {
        const id = `${r.code}${n}`
        nodes.push({ id, label: `L${n}`, code: `${r.code}·${n}`, kind: 'lance', group: r.code, status: status === 'offline' ? 'offline' : status === 'fail' && n === 2 ? 'fail' : status })
        links.push({ from: r.code, to: id, status: status === 'offline' ? 'offline' : status })
      }
    })
    return {
      nodes,
      links,
      groups: REGIONS.map((r) => ({ id: r.code, label: r.name, code: `ICB-${r.code}` })),
      center: 'hub',
      layout: 'clusters' as const,
    }
  }, [relays])

  return (
    <Panel title="RELAY NETWORK" jp="中継網" meta={LEVELS[level].label} className="network">
      <EvaSystemMap {...data} compact animate aria-label="Relay network status" />
    </Panel>
  )
})

const SEQUENCE = [
  { label: 'Synapse Bridge Online', jp: '神経接続' },
  { label: 'Restraints Released', jp: '拘束解除' },
  { label: 'Umbilical Disconnected', jp: '電源切離' },
  { label: 'Limiter Released', jp: '制限解除' },
]

export const SequencePanel = memo(function SequencePanel({ level }: { level: Level }) {
  const done = LEVELS[level].sequence
  const checked = useStaggered(SEQUENCE.map((_, i) => i < done), 450)
  const count = checked.filter(Boolean).length
  return (
    <Panel title="ACTIVATION SEQUENCE" jp="起動手順" meta={`${count}/${SEQUENCE.length}`}>
      <ol className="eu-check-group sequence">
        {SEQUENCE.map((s, i) => (
          <li key={s.label} className="eu-check-row" data-done={checked[i] ? '' : undefined}>
            <span className="eu-check-box" aria-hidden="true">
              {checked[i] && <span className="eu-check-ind">■</span>}
            </span>
            <span className="eu-check-label">
              {s.label}
              <span className="visually-hidden">{checked[i] ? ', complete' : ', pending'}</span>
            </span>
            <span className="eu-check-jp" lang="ja">{s.jp}</span>
          </li>
        ))}
      </ol>
    </Panel>
  )
})

/** The system log: written by the telemetry store from real events and real values. */
export const LogPanel = memo(function LogPanel() {
  const lines = useTelemetry((t) => t.log)
  const newest = lines[0]?.id
  useEffect(() => {
    if (newest !== undefined) blip()
  }, [newest])

  return (
    <Panel title="SYSTEM LOG" jp="記録" meta="LIVE">
      <ol className="syslog" aria-label="System log">
        {lines.map((l) => (
          <li key={l.id} data-level={l.level} data-entry={l.entry ? '' : undefined}>
            <span className="syslog-at">{l.at}</span>
            <span className="syslog-text">{l.text}</span>
          </li>
        ))}
      </ol>
    </Panel>
  )
})
