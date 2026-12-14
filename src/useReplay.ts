import { useEffect, useRef } from 'react'
import { reducedMotion } from './clock'

/**
 * Replays a Web Animations API animation on an element whenever `trigger`
 * changes (skipping the first render and reduced motion). Keeps one DOM node
 * instead of remounting by key.
 */
export function useReplay<T extends HTMLElement>(
  trigger: unknown,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
  when: boolean = true,
) {
  const ref = useRef<T>(null)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (!when || !ref.current || reducedMotion() || typeof ref.current.animate !== 'function') return
    const anim = ref.current.animate(keyframes, options)
    return () => anim.cancel()
    // keyframes/options are static per call site
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger])
  return ref
}
