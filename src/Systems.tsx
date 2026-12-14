import { memo, useEffect, useMemo, useState } from 'react'
import { EvaFlow, planEvaFlowIntrusion } from '@/components/evangelion/flow'
import { EvaLineChart } from '@/components/evangelion/line-chart'
import { EvaBarChart } from '@/components/evangelion/bar-chart'
import { EvaProgress } from '@/components/evangelion/progress'
import { useSyncModel, syncPreset } from '@/components/evangelion/sync/model'
import { EvaPhasePlot } from '@/components/evangelion/sync/phase-plot'
import { EvaScope } from '@/components/evangelion/sync/scope'
import { EvaOffsetStrips } from '@/components/evangelion/sync/offset-strips'
import { clock } from './clock'
import { ICB_FLOW } from './flowGraph'
import { REGIONS, type Level } from './levels'
import { useTelemetry } from './telemetry'
import { Panel } from './Panel'
import { clamp } from './useLive'

/* ---------- synchronization: phase plot, scope and offset strips ---------- */

// One fixed set of channels for the whole cycle, so nothing remounts and the
// history runs continuously across level changes.
const SYNC_CHANNELS = syncPreset('contact').channels.map((c, i) => ({ ...c, label: REGIONS[i]?.code ?? c.label }))

/**
 * The phase plot, scope and offset strips all read one model, fed with each
 * region's live phase offset from the shared telemetry store: the same
 * numbers behind the carrier waveform, the relay statuses and the log.
 */
export const SyncSection = memo(function SyncSection() {
  const regions = useTelemetry((t) => t.regions)
  const offsets = Object.fromEntries(SYNC_CHANNELS.map((c, i) => [c.id, regions[i]?.offset ?? 0]))
  const model = useSyncModel(SYNC_CHANNELS, { offsets, threshold: 30, range: 180, history: 10 })
  const out = model.reading.out.length

  return (
    <Panel
      title="SYNCHRONIZATION"
      jp="同期"
      meta={`ICB-01 · 6 RELAYS · ${out ? `${out}/6 OUT OF PHASE` : 'ALL IN PHASE'}`}
      className="sync-section"
    >
      <div className="sync-grid">
        <EvaPhasePlot model={model} caption="PHASE CONVERGENCE" captionJp="位相収束" />
        <EvaScope model={model} caption="REFERENCE SCOPE" captionJp="参照波形" alarm={out >= 3 ? 'OUT OF PHASE' : null} alarmJp="位相逸脱" />
        <EvaOffsetStrips model={model} caption="OFFSET HISTORY" captionJp="位相偏差履歴" />
      </div>
    </Panel>
  )
})

/* ---------- logic flow: intrusion spreading through onboard systems ---------- */

const ORIGINS = ['net', 'lance', 'wpn']

// Each subsystem's cells (or the trace's ports), read from the graph itself.
const SUBSYSTEMS = ICB_FLOW.nodes.map((n) => ({
  id: n.id,
  name: n.type === 'stack' ? (n.name ?? n.banner?.text ?? n.id.toUpperCase()) : (n.title ?? n.id.toUpperCase()),
  ids: n.type === 'stack' ? n.cells.map((c) => c.id) : (n.ports ?? []).map((p) => p.id),
  protected: n.id === 'core',
}))
const TOTAL_CELLS = SUBSYSTEMS.reduce((sum, x) => sum + (x.protected ? 0 : x.ids.length), 0)

// The intrusion runs on the mission clock: it starts when critical begins
// (80 s left in the cycle) and has spread as far as it will 35 s into berserk.
const SPREAD_FROM_MS = 80_000
const SPREAD_TO_MS = 25_000

export const FlowPanel = memo(function FlowPanel({ level }: { level: Level }) {
  // A new seed, entry point and reach every cycle, so no two intrusions match.
  const [run, setRun] = useState(() => ({ seed: 7, origin: 'net', extent: 0.85 }))
  const plan = useMemo(
    () => planEvaFlowIntrusion(ICB_FLOW, { origin: run.origin, protect: ['core'], extent: run.extent, seed: run.seed }),
    [run],
  )
  const [revealed, setRevealed] = useState(0)

  useEffect(() => {
    if (level === 'standby') {
      // The reset purges the intrusion and arms a new pattern for next cycle.
      const id = window.setTimeout(() => {
        setRevealed(0)
        setRun({
          seed: 1 + Math.floor(Math.random() * 9),
          origin: ORIGINS[Math.floor(Math.random() * ORIGINS.length)],
          extent: 0.7 + Math.random() * 0.25,
        })
      })
      return () => window.clearTimeout(id)
    }
    if (level === 'contact') return
    const id = window.setInterval(() => {
      const p = clamp((SPREAD_FROM_MS - clock.msLeft) / (SPREAD_FROM_MS - SPREAD_TO_MS), 0, 1)
      setRevealed(Math.round(p * plan.steps.length))
    }, 250)
    return () => window.clearInterval(id)
  }, [level, plan])

  const breachedList = useMemo(() => plan.steps.slice(0, revealed).flat(), [plan, revealed])
  const breached = new Set(breachedList)
  const total = plan.steps.length
  const pct = total ? Math.round((revealed / total) * 100) : 0
  const state = !breached.size ? 'CLEAR' : revealed >= total ? 'CONTAINED AT EDGE' : 'SPREADING'

  return (
    <Panel
      title="LOGIC FLOW"
      jp="論理回路"
      meta={breached.size ? `INTRUSION ${pct}% · ${state}` : 'NO INTRUSION'}
      className="flow"
    >
      <div className="flow-layout">
        <EvaFlow graph={ICB_FLOW} breached={breachedList} interactive={false} controls={false} height={460} aria-label="Onboard systems logic flow" />
        <aside className="flow-side" aria-label="Subsystem integrity">
          <p className="flow-side-head">
            SUBSYSTEM INTEGRITY <span lang="ja">系統健全性</span>
          </p>
          {SUBSYSTEMS.map((sub) => {
            const hit = sub.ids.filter((id) => breached.has(id)).length
            const integrity = Math.round(100 - (hit / sub.ids.length) * 100)
            return (
              <EvaProgress
                key={sub.id}
                label={sub.id === run.origin && breached.size ? `${sub.name} · ENTRY` : sub.name}
                value={integrity}
                showValue
                size="sm"
                tone={sub.protected ? 'mint' : integrity < 40 ? 'red' : integrity < 80 ? 'amber' : 'mint'}
                aria-label={`${sub.name} integrity`}
              />
            )
          })}
          <dl className="flow-facts">
            <div>
              <dt>ENTRY</dt>
              <dd>{breached.size ? SUBSYSTEMS.find((x) => x.id === run.origin)?.name : '—'}</dd>
            </div>
            <div>
              <dt>CELLS LOST</dt>
              <dd>{breached.size}/{TOTAL_CELLS}</dd>
            </div>
            <div>
              <dt>CORE</dt>
              <dd className={breached.size ? 'hold' : undefined}>{breached.size ? 'HOLDING' : 'NOMINAL'}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </Panel>
  )
})

/* ---------- charts ---------- */

/**
 * The line chart plots the store's once-a-second history of the same sync
 * ratio and core load shown in the readouts and core meters; the bar chart
 * plots each relay's packet loss, which its status drives.
 */
export const ChartsRow = memo(function ChartsRow() {
  const history = useTelemetry((t) => t.history)
  const loss = useTelemetry((t) => t.lossSample)
  const data = useMemo(() => history.map((p, i) => ({ t: `${i - history.length + 1}s`, sync: p.sync, core: p.core })), [history])
  const lossData = useMemo(() => REGIONS.map((r, i) => ({ region: r.code, loss: loss[i] })), [loss])

  return (
    <div className="charts-row">
      <EvaLineChart
        title="SYNC RATIO · CORE LOAD"
        titleJp="同調推移"
        description="Last 40 seconds, sampled once a second"
        data={data}
        xKey="t"
        series={[
          { key: 'sync', label: 'SYNC %', tone: 'red' },
          { key: 'core', label: 'CORE %', tone: 'amber' },
        ]}
        limit={100}
        formatY={(v) => `${Math.round(v)}`}
        height={240}
      />
      <EvaBarChart
        title="PACKET LOSS BY REGION"
        titleJp="損失率"
        description="Per relay, sampled once a second"
        data={lossData}
        xKey="region"
        series={[{ key: 'loss', label: 'LOSS %', tone: 'amber' }]}
        warn={10}
        alert={30}
        formatY={(v) => `${Math.round(v)}%`}
        height={240}
      />
    </div>
  )
})
