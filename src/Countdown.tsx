import { useEffect, useState } from 'react'
import { EvaCountdownDigits } from '@/components/evangelion/seven-seg'
import { LEVELS, type Level } from './levels'
import { clock } from './clock'
import { tick } from './audio'

/** One cycle: two minutes, then it starts over at standby. */
const CYCLE_MS = 2 * 60_000 - 10

/** Each level's window in the cycle, as [ms-left at start, ms-left at end). */
const STAGES: [Level, number, number][] = [
  ['standby', CYCLE_MS, 100_000],
  ['contact', 100_000, 80_000],
  ['critical', 80_000, 60_000],
  ['berserk', 60_000, 0],
]

export function levelAt(msLeft: number): Level {
  return (STAGES.find(([, , end]) => msLeft > end) ?? STAGES[3])[0]
}

function split(ms: number) {
  const mins = Math.floor(ms / 60_000)
  const secs = Math.floor((ms % 60_000) / 1000)
  const centis = Math.floor((ms % 1000) / 10)
  return {
    mins: String(Math.min(mins, 9)),
    secs: String(secs).padStart(2, '0'),
    centis: String(centis).padStart(2, '0'),
  }
}

/**
 * The board's clock. It counts down to the next alert level, and in the final
 * stage the active time left before the system resets. It owns the fast tick
 * (every 50 ms, or once a second under reduced motion) and calls `onLevel`
 * only when the level changes.
 */
export function Countdown({ level, onLevel }: { level: Level; onLevel: (l: Level) => void }) {
  const [left, setLeft] = useState(CYCLE_MS)

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const t0 = performance.now()
    let lastSec = -1
    const id = window.setInterval(
      () => {
        const ms = CYCLE_MS - ((performance.now() - t0) % CYCLE_MS)
        clock.msLeft = ms
        setLeft(ms)
        // Tick through the last five seconds of every stage.
        const stageEnd = STAGES.find(([l]) => l === levelAt(ms))![2]
        const sec = Math.ceil((ms - stageEnd) / 1000)
        if (sec !== lastSec && sec <= 5 && sec > 0) tick(sec <= 2)
        lastSec = sec
      },
      reduced ? 1000 : 50,
    )
    return () => window.clearInterval(id)
  }, [])

  const next = levelAt(left)
  useEffect(() => {
    if (next !== level) onLevel(next)
  }, [next, level, onLevel])

  const stageEnd = STAGES.find(([l]) => l === next)![2]
  const { mins, secs, centis } = split(Math.max(0, left - stageEnd))
  const { power, next: target } = LEVELS[level]

  return (
    <div className="eu-countdown-chassis countdown" data-power={power}>
      <div className="eu-cd-beam-top" />
      <div className="eu-cd-grid">
        <div className="eu-cd-left">
          <div className="eu-cd-head">
            <span className="eu-cd-jp" lang="ja">{target.jp}</span>
            <span className="eu-cd-en">{target.en}</span>
          </div>
          <div role="timer" aria-label={`${target.en.toLowerCase()}: ${Number(mins)} minutes ${Number(secs)} seconds`}>
            <EvaCountdownDigits mins={mins} secs={secs} centis={centis} className="eu-cd-svg" />
          </div>
        </div>
        <div className="eu-cd-right" aria-hidden="true">
          <div className="cd-source">
            <span>{power === 'internal' ? 'INTERNAL POWER' : 'EXTERNAL POWER'}</span>
            <span className="cd-source-jp" lang="ja">{power === 'internal' ? '内部電源' : '外部電源'}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
