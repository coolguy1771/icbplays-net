/**
 * Shared mission clock. The countdown writes the time left on every tick;
 * telemetry reads it on its own slower interval, so nothing re-renders at the
 * countdown's 20 Hz except the countdown itself.
 */
export const clock = { msLeft: 2 * 60_000 }

/** 0 at the start of the final (berserk) minute, 1 at zero. */
export const berserkProgress = () => Math.min(1, Math.max(0, 1 - clock.msLeft / 60_000))

/** "T-01:12.4" style timestamp for the system log. */
export function stamp() {
  const ms = clock.msLeft
  const m = Math.floor(ms / 60_000)
  const s = Math.floor((ms % 60_000) / 1000)
  const d = Math.floor((ms % 1000) / 100)
  return `T-${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`
}

export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
