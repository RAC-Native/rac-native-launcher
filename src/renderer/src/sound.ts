// The launcher's sounds, made on the fly with Web Audio (no sound files): a spaceship's console. Short electronic
// bleeps (FM tones, filtered square and saw waves) through a small echo, over a quiet ambience of space: a low engine
// hum, a slow breathing noise, now and then a far sonar ping. On / off and the two volumes are the launcher's
// preferences (the speaker button in the top bar, the launcher's settings); the ambience fades out while the window is
// hidden (a game running).

export type Sfx = 'move' | 'select' | 'back' | 'tick' | 'course' | 'launch' | 'done' | 'error'

let on = true
// the two volumes (0..1), from the launcher's preferences
let fxVol = 0.8
let ambVol = 0.6

interface Bus {
  c: AudioContext
  fx: GainNode // the effects (dry, and into the echo)
  amb: GainNode // the ambience
}
let bus: Bus | null = null

export function soundsOn(): boolean {
  return on
}

/** The preferences' sound settings: on / off and the volumes (0..100). */
export function applySound(p: { sounds: boolean; sfxVolume: number; ambienceVolume: number }): void {
  on = p.sounds
  fxVol = Math.max(0, Math.min(1, p.sfxVolume / 100))
  ambVol = Math.max(0, Math.min(1, p.ambienceVolume / 100))
  if (bus) bus.fx.gain.setTargetAtTime(FX_LEVEL * fxVol, bus.c.currentTime, 0.05)
  ambience(on && !document.hidden)
}

function audio(): Bus | null {
  if (!bus) {
    try {
      const c = new AudioContext()
      const out = c.createDynamicsCompressor()
      out.connect(c.destination)
      // the echo: a dark feedback delay, as in a metal corridor
      const delay = c.createDelay(1)
      delay.delayTime.value = 0.19
      const fb = c.createGain()
      fb.gain.value = 0.32
      const dark = c.createBiquadFilter()
      dark.type = 'lowpass'
      dark.frequency.value = 2200
      delay.connect(dark).connect(fb).connect(delay)
      const wet = c.createGain()
      wet.gain.value = 0.35
      dark.connect(wet).connect(out)
      const fx = c.createGain()
      fx.gain.value = FX_LEVEL * fxVol
      fx.connect(out)
      fx.connect(delay)
      const amb = c.createGain()
      amb.gain.value = 0
      amb.connect(out)
      bus = { c, fx, amb }
    } catch {
      return null
    }
  }
  if (bus.c.state === 'suspended') void bus.c.resume()
  return bus
}

function env(g: GainNode, t: number, vol: number, dur: number, attack = 0.006): void {
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
}

/** An FM bleep: a sine carrier from f0 to f1 Hz, its frequency shaken by a modulator at `ratio` times it. */
function fm(f0: number, f1: number, at: number, dur: number, vol: number, ratio = 2, depth = 0.8): void {
  const a = audio()
  if (!a) return
  const t = a.c.currentTime + at
  const car = a.c.createOscillator()
  const mod = a.c.createOscillator()
  const modGain = a.c.createGain()
  car.frequency.setValueAtTime(f0, t)
  mod.frequency.setValueAtTime(f0 * ratio, t)
  if (f1 !== f0) {
    car.frequency.exponentialRampToValueAtTime(f1, t + dur)
    mod.frequency.exponentialRampToValueAtTime(f1 * ratio, t + dur)
  }
  modGain.gain.setValueAtTime(f0 * depth, t)
  modGain.gain.exponentialRampToValueAtTime(Math.max(1, f0 * depth * 0.1), t + dur)
  mod.connect(modGain).connect(car.frequency)
  const g = a.c.createGain()
  env(g, t, vol, dur)
  car.connect(g).connect(a.fx)
  car.start(t)
  mod.start(t)
  car.stop(t + dur + 0.05)
  mod.stop(t + dur + 0.05)
}

/** A square or saw wave through a resonant low-pass whose cutoff sweeps from c0 to c1 Hz. */
function synth(type: OscillatorType, f0: number, f1: number, c0: number, c1: number, at: number, dur: number, vol: number): void {
  const a = audio()
  if (!a) return
  const t = a.c.currentTime + at
  const o = a.c.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f0, t)
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur)
  const lp = a.c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.Q.value = 9
  lp.frequency.setValueAtTime(c0, t)
  lp.frequency.exponentialRampToValueAtTime(c1, t + dur)
  const g = a.c.createGain()
  env(g, t, vol, dur)
  o.connect(lp).connect(g).connect(a.fx)
  o.start(t)
  o.stop(t + dur + 0.05)
}

function noise(c: AudioContext, seconds: number): AudioBuffer {
  const len = Math.ceil(c.sampleRate * seconds)
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  return buf
}

/** Noise through a band-pass sweeping from f0 to f1 Hz: a thruster's whoosh. */
function whoosh(f0: number, f1: number, at: number, dur: number, vol: number): void {
  const a = audio()
  if (!a) return
  const t = a.c.currentTime + at
  const src = a.c.createBufferSource()
  src.buffer = noise(a.c, dur)
  const bp = a.c.createBiquadFilter()
  bp.type = 'bandpass'
  bp.Q.value = 4
  bp.frequency.setValueAtTime(f0, t)
  bp.frequency.exponentialRampToValueAtTime(f1, t + dur)
  const g = a.c.createGain()
  env(g, t, vol, dur, dur * 0.45)
  src.connect(bp).connect(g).connect(a.fx)
  src.start(t)
}

let lastMove = 0

export function sfx(s: Sfx): void {
  if (!on) return
  switch (s) {
    case 'move': {
      const now = performance.now()
      if (now - lastMove < 40) return // (a held direction repeats: not a buzz)
      lastMove = now
      fm(2093, 1568, 0, 0.05, 0.05, 3, 0.4)
      return
    }
    case 'tick':
      synth('square', 1400, 1400, 3000, 900, 0, 0.035, 0.035)
      return
    case 'select':
      fm(784, 784, 0, 0.06, 0.07, 2, 1.2)
      fm(1568, 1568, 0.06, 0.12, 0.06, 2, 1.2)
      return
    case 'back':
      fm(1175, 1175, 0, 0.06, 0.06, 2, 1)
      fm(587, 523, 0.06, 0.12, 0.06, 2, 1)
      return
    case 'course':
      whoosh(300, 3200, 0, 0.42, 0.16)
      synth('sawtooth', 110, 330, 400, 2400, 0, 0.4, 0.04)
      fm(1320, 1760, 0.3, 0.12, 0.04, 3, 0.6)
      return
    case 'launch':
      // the engines spin up, the thrusters fire, the console confirms
      synth('sawtooth', 55, 220, 200, 3000, 0, 1.1, 0.07)
      synth('square', 82, 330, 300, 2500, 0.05, 1.0, 0.03)
      whoosh(200, 5000, 0.15, 1.0, 0.2)
      fm(1047, 1047, 0.0, 0.08, 0.05, 2, 1)
      fm(1568, 1568, 0.09, 0.08, 0.05, 2, 1)
      fm(2093, 2093, 0.18, 0.3, 0.05, 2, 1)
      return
    case 'done':
      ;[523, 784, 1047, 1568].forEach((f, i) => fm(f, f, i * 0.09, 0.22, 0.06, 2, 0.9))
      return
    case 'error':
      synth('square', 196, 185, 900, 500, 0, 0.14, 0.06)
      synth('square', 147, 139, 900, 400, 0.16, 0.22, 0.06)
      return
  }
}

// --- the ambience ---------------------------------------------------------------------------------------------------

let ambNodes: AudioScheduledSourceNode[] = []
const AMB_LEVEL = 0.22
const FX_LEVEL = 0.55

function startAmbience(a: Bus): void {
  const { c, amb } = a
  // the engine: two detuned saws, low, under a slowly opening and closing low-pass
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 220
  lp.Q.value = 2
  const lfo = c.createOscillator()
  lfo.frequency.value = 0.05
  const lfoGain = c.createGain()
  lfoGain.gain.value = 90
  lfo.connect(lfoGain).connect(lp.frequency)
  const hum = c.createGain()
  hum.gain.value = 0.09
  lp.connect(hum).connect(amb)
  for (const f of [55, 55.4, 82.6]) {
    const o = c.createOscillator()
    o.type = 'sawtooth'
    o.frequency.value = f
    o.connect(lp)
    ambNodes.push(o)
  }
  // the hull's air: looping noise through a narrow band that drifts
  const src = c.createBufferSource()
  src.buffer = noise(c, 4)
  src.loop = true
  const bp = c.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = 500
  bp.Q.value = 1.2
  const drift = c.createOscillator()
  drift.frequency.value = 0.07
  const driftGain = c.createGain()
  driftGain.gain.value = 260
  drift.connect(driftGain).connect(bp.frequency)
  const air = c.createGain()
  air.gain.value = 0.035
  src.connect(bp).connect(air).connect(amb)
  ambNodes.push(lfo, src, drift)
  for (const n of ambNodes) n.start()
  // a far sonar ping every 7 to 15 s, through the echo
  const ping = (): void => {
    if (bus && on && !playing && !document.hidden) {
      const t = c.currentTime
      const o = c.createOscillator()
      o.frequency.setValueAtTime(1760, t)
      o.frequency.exponentialRampToValueAtTime(1700, t + 1.4)
      const g = c.createGain()
      env(g, t, 0.025, 1.4, 0.01)
      o.connect(g).connect(bus.fx)
      o.start(t)
      o.stop(t + 1.5)
    }
    window.setTimeout(ping, 7000 + Math.random() * 8000)
  }
  window.setTimeout(ping, 4000)
}

let playing = false

/** A game is running (or none is): the ambience fades out while one runs, and back in after. */
export function gameRunning(yes: boolean): void {
  if (playing === yes) return
  playing = yes
  ambience(on && !document.hidden)
}

/** Fades the ambience in or out (started the first time it is wanted; never while a game runs). */
export function ambience(want: boolean): void {
  if (want && (ambVol === 0 || playing)) want = false
  if (!want && !bus) return
  const a = audio()
  if (!a) return
  if (want && ambNodes.length === 0) startAmbience(a)
  const t = a.c.currentTime
  a.amb.gain.cancelScheduledValues(t)
  a.amb.gain.setValueAtTime(a.amb.gain.value, t)
  a.amb.gain.linearRampToValueAtTime(want ? AMB_LEVEL * ambVol : 0, t + (want ? 2.5 : 0.6))
}

document.addEventListener('visibilitychange', () => ambience(on && !document.hidden))
