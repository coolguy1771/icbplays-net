import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { Countdown } from './Countdown'
import { SoundToggle } from './SoundToggle'
import { klaxon, ping, setAudioLevel } from './audio'
import { useReplay } from './useReplay'
import { setTelemetryLevel } from './telemetry'
import { LEVELS, type Level } from './levels'
import { CorePanel, LoadPanel, LogPanel, PhaseHarmonics, Readouts, RelayNetwork, SequencePanel } from './Live'

// Below-the-fold systems (logic flow pulls in xyflow) load after first paint.
const FlowPanel = lazy(() => import('./Systems').then((m) => ({ default: m.FlowPanel })))
const SyncSection = lazy(() => import('./Systems').then((m) => ({ default: m.SyncSection })))
const ChartsRow = lazy(() => import('./Systems').then((m) => ({ default: m.ChartsRow })))

const YEAR = new Date().getFullYear()

export default function App() {
  // Driven by the countdown: the board escalates as time runs out. App only
  // re-renders on a level change; nothing remounts, live panels tick on their own.
  const [level, setLevel] = useState<Level>('standby')
  const L = LEVELS[level]

  // Audio follows the level: the hum shifts, and escalation sounds an alarm.
  const firstLevel = useRef(true)
  useEffect(() => {
    setTelemetryLevel(level) // one store feeds every panel
    setAudioLevel(level)
    if (firstLevel.current) {
      firstLevel.current = false
      return
    }
    if (level === 'contact') ping()
    else if (level === 'critical') klaxon(3)
    else if (level === 'berserk') klaxon(5)
  }, [level])

  // Two pulses on the kit's 500 ms alarm beat (2 flashes/s, under the 3/s limit)
  // when the board escalates into critical or berserk.
  const flashRef = useReplay<HTMLDivElement>(
    level,
    [{ opacity: 1 }, { opacity: 0, offset: 0.25 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.75 }, { opacity: 0 }],
    { duration: 1000, easing: 'steps(1, end)' },
    level === 'critical' || level === 'berserk',
  )
  const alertRef = useReplay<HTMLDivElement>(
    level,
    [{ opacity: 0.2 }, { opacity: 1 }],
    { duration: 420, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
  )

  return (
    <div className="cockpit" data-level={level}>
      <div ref={flashRef} className="level-flash" aria-hidden="true" />

      <header className="hud-top">
        <div className="hud-brand">
          <h1>
            ICB<span>PLAYS</span>
          </h1>
          <p>
            INTERCONTINENTAL BUFFOONERY <span lang="ja">大陸間道化</span>
          </p>
        </div>
        <SoundToggle />
      </header>

      <div ref={alertRef} className="eu-alert" data-variant={L.alert.variant} role="status">
        <div className="eu-alert-rail" aria-hidden="true" />
        <div className="eu-alert-body">
          <div className="eu-alert-head">
            <span className="eu-alert-jp" lang="ja">{L.alert.jp}</span>
            <span className="eu-alert-title">{L.alert.title}</span>
          </div>
        </div>
      </div>

      <Readouts />

      {/* Unit status | relay network | clock column */}
      <div className="hud-grid">
        <aside className="hud-col">
          <LoadPanel />
          <CorePanel />
          <SequencePanel level={level} />
        </aside>

        <main className="hud-center">
          <RelayNetwork level={level} />
        </main>

        <aside className="hud-col">
          <Countdown level={level} onLevel={setLevel} />
          <LogPanel />
          <PhaseHarmonics />
        </aside>
      </div>

      <Suspense fallback={<div className="lazy-slot flow-slot" />}>
        <FlowPanel level={level} />
      </Suspense>

      <Suspense fallback={<div className="lazy-slot sync-slot" />}>
        <SyncSection />
      </Suspense>

      <Suspense fallback={<div className="lazy-slot charts-slot" />}>
        <ChartsRow />
      </Suspense>

      <footer className="hud-foot">
        <span>© {YEAR} ICBPLAYS · INTERCONTINENTAL BUFFOONERY</span>
        <span lang="ja">大陸間道化</span>
      </footer>
    </div>
  )
}
