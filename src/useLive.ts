import { useEffect, useState } from 'react'
import { reducedMotion } from './clock'

/**
 * Steps a list toward a new state one index at a time, so changes ripple
 * through rows instead of landing all at once.
 */
export function useStaggered<T>(next: T[], stepMs = 380) {
  const [shown, setShown] = useState(next)
  const key = JSON.stringify(next)
  useEffect(() => {
    const step = reducedMotion() ? 0 : stepMs
    const items = JSON.parse(key) as T[]
    const timers = items.map((item, i) =>
      window.setTimeout(() => setShown((cur) => cur.map((c, j) => (j === i ? item : c))), i * step),
    )
    return () => timers.forEach(window.clearTimeout)
  }, [key, stepMs])
  return shown
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
