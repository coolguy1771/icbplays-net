import { useState } from 'react'
import { audioPreferred, disableAudio, enableAudio } from './audio'

/**
 * Audio on/off. Browsers only start audio from a user gesture, so even when
 * the visitor turned it on last time, it waits for a click here; the button
 * says so.
 */
export function SoundToggle() {
  const [on, setOn] = useState(false)
  const remembered = audioPreferred()

  const toggle = async () => {
    if (on) {
      disableAudio()
      setOn(false)
    } else if (await enableAudio()) {
      setOn(true)
    }
  }

  return (
    <button type="button" className="eu-btn sound-toggle" data-variant={on ? 'primary' : 'secondary'} aria-pressed={on} onClick={toggle}>
      <span aria-hidden="true">{on ? '◉' : '○'}</span> AUDIO {on ? 'ON' : remembered ? 'RESUME' : 'OFF'}
    </button>
  )
}
