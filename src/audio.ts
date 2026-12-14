import type { Level } from './levels'

/**
 * Cockpit audio, synthesized with Web Audio: no files to load, nothing for the
 * CSP to allow. Off until the visitor turns it on (browsers only start audio
 * after a user gesture). Every call is a no-op while it's off.
 */

const STORE_KEY = 'icb-audio'

let ctx: AudioContext | null = null
let master: GainNode | null = null
let hum: { osc: OscillatorNode[]; filter: BiquadFilterNode; gain: GainNode; lfo: OscillatorNode; lfoGain: GainNode; noiseGain: GainNode } | null = null
let enabled = false
let level: Level = 'standby'

const HUM: Record<Level, { freq: number; cutoff: number; gain: number; tremolo: number; noise: number }> = {
  standby: { freq: 48, cutoff: 140, gain: 0.05, tremolo: 0, noise: 0.012 },
  contact: { freq: 52, cutoff: 190, gain: 0.06, tremolo: 0.15, noise: 0.016 },
  critical: { freq: 58, cutoff: 260, gain: 0.075, tremolo: 0.35, noise: 0.022 },
  berserk: { freq: 66, cutoff: 380, gain: 0.09, tremolo: 0.6, noise: 0.03 },
}

export const audioPreferred = () => {
  try {
    return localStorage.getItem(STORE_KEY) === 'on'
  } catch {
    return false
  }
}

function noiseBuffer(c: AudioContext) {
  const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buf
}

function startHum(c: AudioContext, out: GainNode) {
  const gain = c.createGain()
  gain.gain.value = 0
  const filter = c.createBiquadFilter()
  filter.type = 'lowpass'
  filter.Q.value = 6
  filter.connect(gain)
  gain.connect(out)

  // Two detuned saws a fifth apart for the reactor drone.
  const osc = [0, 7].map((semis, i) => {
    const o = c.createOscillator()
    o.type = 'sawtooth'
    o.detune.value = semis * 100 + (i ? 6 : -6)
    o.connect(filter)
    o.start()
    return o
  })

  // Tremolo LFO on the drone, deepening as the level rises.
  const lfo = c.createOscillator()
  lfo.frequency.value = 2 // on the 500 ms alarm beat
  const lfoGain = c.createGain()
  lfoGain.gain.value = 0
  lfo.connect(lfoGain)
  lfoGain.connect(gain.gain)
  lfo.start()

  // Fans: looped noise through a band-pass.
  const noise = c.createBufferSource()
  noise.buffer = noiseBuffer(c)
  noise.loop = true
  const band = c.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 900
  band.Q.value = 0.7
  const noiseGain = c.createGain()
  noiseGain.gain.value = 0
  noise.connect(band)
  band.connect(noiseGain)
  noiseGain.connect(out)
  noise.start()

  hum = { osc, filter, gain, lfo, lfoGain, noiseGain }
}

function applyLevel(fade = 1.2) {
  if (!ctx || !hum) return
  const h = HUM[level]
  const t = ctx.currentTime
  for (const o of hum.osc) o.frequency.setTargetAtTime(h.freq, t, fade / 3)
  hum.filter.frequency.setTargetAtTime(h.cutoff, t, fade / 3)
  hum.gain.gain.setTargetAtTime(h.gain, t, fade / 3)
  hum.lfoGain.gain.setTargetAtTime(h.gain * h.tremolo, t, fade / 3)
  hum.noiseGain.gain.setTargetAtTime(h.noise, t, fade / 3)
}

export async function enableAudio() {
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return false
  if (!ctx) {
    ctx = new Ctor()
    master = ctx.createGain()
    master.gain.value = 0
    master.connect(ctx.destination)
    startHum(ctx, master)
  }
  await ctx.resume()
  master!.gain.setTargetAtTime(0.9, ctx.currentTime, 0.4)
  enabled = true
  applyLevel(0.3)
  try {
    localStorage.setItem(STORE_KEY, 'on')
  } catch {
    /* storage blocked: the toggle still works for this visit */
  }
  return true
}

export function disableAudio() {
  enabled = false
  if (ctx && master) master.gain.setTargetAtTime(0, ctx.currentTime, 0.15)
  try {
    localStorage.setItem(STORE_KEY, 'off')
  } catch {
    /* ignore */
  }
}

export function setAudioLevel(next: Level) {
  level = next
  applyLevel()
}

/** A short enveloped tone. */
function tone(type: OscillatorType, freqs: [number, number][], peak: number, length: number, at = 0) {
  if (!enabled || !ctx || !master) return
  const t = ctx.currentTime + at
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  for (const [f, when] of freqs) o.frequency.setValueAtTime(f, t + when)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + length)
  o.connect(g)
  g.connect(master)
  o.start(t)
  o.stop(t + length + 0.02)
}

/** Two-tone klaxon, on the 500 ms beat. Three cycles for critical, five for berserk. */
export function klaxon(cycles: number) {
  for (let i = 0; i < cycles; i++) {
    tone('sawtooth', [[660, 0], [495, 0.25]], 0.09, 0.48, i * 0.5)
  }
}

/** Sonar-style ping for Pattern Blue. */
export function ping() {
  tone('sine', [[1320, 0]], 0.08, 1.4)
  tone('sine', [[1320, 0]], 0.03, 1.2, 0.35)
}

/** Countdown tick. */
export function tick(urgent: boolean) {
  tone('square', [[urgent ? 1560 : 1180, 0]], 0.03, 0.05)
}

/** System-log line. */
export function blip() {
  tone('triangle', [[2200, 0], [1700, 0.02]], 0.015, 0.06)
}
