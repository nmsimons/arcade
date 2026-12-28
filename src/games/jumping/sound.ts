import { SoundUnlock } from '../soundUnlock.ts'
import type { SoundCue, SoundFrame, SoundLoop, Surface } from './audioState.ts'
import { AMBIENT_KINDS } from './ambience.ts'
import type { Ambience, AmbientKind } from './ambience.ts'
import { MusicChannel } from '../../music/musicChannel.ts'
import type { MusicMood } from '../../music/musicChannel.ts'
import { GAME_SONG, levelSong } from './songChoice.ts'
import { soundSteps, synthesizeSounds } from './soundSynthesis.ts'
import type { EngineSample, SampleKind, SoundSamples } from './soundSynthesis.ts'

export { soundSteps, synthesizeSounds }
export type { SoundSamples }

export const MAX_LOOP_VOICES = 6
const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n))
type Voice = { id: string | null; source: AudioBufferSourceNode; tone: OscillatorNode; texture: GainNode; body: GainNode; filter: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode }
type Shot = { source: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode; filter?: BiquadFilterNode }
/**
 * Rbot is the player's frame at 1.35 times the size: its step is the player's cushioned step, slowed to sound
 * about four semitones deeper (which also draws it out a little) and about 3 dB louder. A synthesized metal heel
 * strike of its own read as loud and strange beside the player's (Nick, December 2026).
 */
const ROBOT_STEP = { pitch: .8, level: 1.4 }
/** The cues that take the character of what they strike. */
const SURFACE_KINDS: ReadonlySet<SoundCue['kind']> = new Set(['footstep', 'robot-footstep', 'landing', 'robot-landing', 'box-impact', 'ball-impact', 'gadget-impact'])
/**
 * How each surface colours a step, a landing or a crate or ball striking it: always the stone sound with a
 * change small enough to be felt more than heard. The cue's own sound may be a little quieter (`thump`, stone
 * is 1) or a little duller (`muffle`, decibels taken off its highs by a gentle shelf), with a faint sample of
 * the surface under it (`level`, of the cue's own loudness), and steel adds a slight echo (`echoes`: seconds
 * after the cue, and level). Wood is the crate's own knock, small. A step's thump is low, where the ear is
 * dull, and a surface's sample higher, where it is keen: steel's ring at 2% of a step's loudness is about
 * 20 dB under it to the ear.
 */
interface SurfaceTone { thump: number; muffle?: number; sample?: SampleKind; level?: number; sampleRate?: number; echoes?: readonly (readonly [number, number])[] }
const SURFACES: Readonly<Record<Surface, SurfaceTone>> = {
  stone: { thump: 1 },
  earth: { thump: .9, muffle: 5 },
  grass: { thump: .88, muffle: 6, sample: 'surface-grass', level: .025 },
  metal: { thump: 1, sample: 'surface-metal', level: .02, echoes: [[.075, .08], [.15, .025]] },
  wood: { thump: 1, sample: 'box-impact', level: .08, sampleRate: 1.3 },
  rubber: { thump: .95, muffle: 4 },
}
/**
 * The loudness of the cues of the world around the robot, against `.38` for the rest. Measured A-weighted against a
 * running step at its loudest: bubbles 6 dB under it, a bird at most 10 dB under (they sing further off still), and
 * the bus's air brakes letting go about as loud as a hard landing.
 */
const CUE_LEVEL: Partial<Record<SoundCue['kind'], number>> = { relay: .08, drip: .035, bubble: .0083,
  'bird-whistle': .00207, 'bird-trill': .00355, 'bird-chirp': .00279, 'air-brake': .0288,
  // Heard over everything for ten seconds: urgent, but no louder than the pickups' chimes.
  'power-warning': .34 }
/** Where the muffling shelf starts, in hertz: above a step's thump, below a crate's knock. */
const MUFFLE_FROM = 700

/**
 * Each ambient bed's gain at full volume (ambience.ts). Measured A-weighted against a lift running beside the
 * listener (the `elevator` loop at full volume), they sit: the air handling 12 dB under it and the open air 10; a
 * machine at rest beside the listener 10, a gravity plate 9, a lamp 15 and an idle robot 12; a pool 8, and the water
 * around a head under it 6; a force field only 4, as a warning; and the bus, a big diesel, idling beside the
 * listener 5 dB over it, its clatter foremost, and revving away about 10 over. The browser check holds them there.
 */
export const AMBIENT_LEVEL: Readonly<Record<AmbientKind, number>> = { hvac: .0088, air: .0025, hum: .017, gravity: .0141, buzz: .006, field: .0106, whir: .0039, water: .0081,
  underwater: .0248, engine: .0168 }
/**
 * How an electrical bed answers its power: `down` and `up` are the seconds its machinery takes to run down and back
 * up, and `droop` how far its pitch has fallen when it stops. A fan sags a long way, slowly; a lamp just goes out.
 * The water and the air never lose power.
 */
const RUN_DOWN: Readonly<Record<AmbientKind, { down: number; up: number; droop: number }>> = {
  hvac: { down: 1.1, up: 1.6, droop: .65 }, hum: { down: .35, up: .5, droop: .5 }, gravity: { down: .5, up: .8, droop: .55 }, whir: { down: .3, up: .4, droop: .6 },
  field: { down: .05, up: .12, droop: .2 }, buzz: { down: 0, up: .04, droop: 0 }, air: { down: 0, up: 0, droop: 0 }, water: { down: 0, up: 0, droop: 0 },
  underwater: { down: 0, up: 0, droop: 0 }, engine: { down: 0, up: 0, droop: 0 },
}
/**
 * How a paced bed answers its pace (0 to 1): its pitch runs from `from` to `to` times its own, and an engine gets
 * `louder` as it revs. A gravity plate pulling harder drones higher; the bus revs up to well over twice its idle.
 */
const PACE: Partial<Record<AmbientKind, { from: number; to: number; louder?: number }>> = {
  gravity: { from: .75, to: 1.25 }, engine: { from: 1, to: 1, louder: 1 },
}
/**
 * The bus's diesel: a big six-cylinder, idling at 600 rpm (30 firings a second) and revving to about 1,560 at full
 * pace. Its sound is baked at three speeds, each played a little faster or slower and crossfaded with its neighbour,
 * so the throat keeps its pitch as the revs climb rather than rising with them.
 */
const ENGINE_LAYERS: readonly { kind: EngineSample; firing: number }[] = [{ kind: 'engine-idle', firing: 30 }, { kind: 'engine-mid', firing: 50 }, { kind: 'engine-high', firing: 78 }]
type EngineVoice = { layers: { source: AudioBufferSourceNode; gain: GainNode; firing: number }[]; turbo: OscillatorNode; whistle: GainNode }
/** Under water, what is heard through the air comes dulled above this frequency and this much quieter. */
const UNDERWATER_CUTOFF = 450, UNDERWATER_LEVEL = .45
/**
 * Below this share of its full loudness a bed is silent, and a voice silent for `AMBIENT_RELEASE` seconds is let go:
 * its oscillators, noise and filters cost the audio thread as much at no volume as at full.
 */
const AMBIENT_AUDIBLE = .005, AMBIENT_RELEASE = 3
type AmbientVoice = { gain: GainNode; pan: StereoPannerNode; silent: number; tuned: { param: AudioParam; base: number }[]; nodes: AudioNode[]; sources: AudioScheduledSourceNode[]; engine?: EngineVoice }
/** How fast a bed's machinery is running (0 to 1) and how hard it works: kept apart from its voice, which may be let go. */
type AmbientMotor = { speed: number; pace: number }

function approach(param: AudioParam, value: number, now: number, seconds = .06) {
  param.cancelAndHoldAtTime(now)
  param.setTargetAtTime(value, now, seconds)
}
function fade(param: AudioParam, now: number) {
  param.cancelAndHoldAtTime(now)
  param.linearRampToValueAtTime(0, now + .04)
}

/** Dry, low-register textures. Size changes the ball's resonance; closing gates
 * have a lower, slower sound than opening gates. The level's standing sound is the ambience below. */
export function loopTone(loop: SoundLoop) {
  const pace = clamp(loop.pace), playbackRate = .65 + pace * .8
  switch (loop.kind) {
    case 'ball': {
      // Retain the default 68-unit ball's sound. Lower the dominant rolling
      // texture as well as the quiet resonance as diameter increases.
      const scale = Math.sqrt(68 / clamp(loop.size, 30, 200))
      // Small balls use the rolling texture alone; a pitched body sounds like
      // a hum at their higher frequency. Blend it back in toward default size.
      const resonance = clamp((loop.size - 30) / (68 - 30)) ** 2
      return { frequency: (105 - 68 * .28 + pace * 28) * scale, cutoff: (240 + pace * 260) * scale,
        playbackRate: playbackRate * scale, body: .12 * resonance, texture: 1, volume: .12 }
    }
    case 'box': return { frequency: 60, cutoff: 700 + pace * 900, playbackRate, body: 0, texture: 1, volume: .075 }
    case 'booster': return { frequency: 60, cutoff: 1400 + pace * 400, playbackRate: .9, body: 0, texture: 1, volume: .018 }
    case 'shovebot': return { frequency: 65 + pace * 65, cutoff: 520 + pace * 200, playbackRate: .5 + pace * .6, body: .55, texture: .35, volume: .065 }
    case 'robot-servo': return { frequency: 110 + pace * 50, cutoff: 700, playbackRate: .7 + pace * .4, body: .35, texture: .28, volume: .035 }
    case 'elevator': return { frequency: 68 + pace * 25, cutoff: 380, playbackRate, body: .65, texture: .28, volume: .045 }
    case 'gate-open': return { frequency: 110 + pace * 35, cutoff: 950, playbackRate, body: .16, texture: .85, volume: .075 }
    case 'gate-close': return { frequency: 76 + pace * 28, cutoff: 650, playbackRate, body: .2, texture: .85, volume: .075 }
    // A submerged motor and the water it moves: a low, steady drone under a wash.
    case 'pump': return { frequency: 92 + pace * 14, cutoff: 560 + pace * 240, playbackRate: .6 + pace * .25, body: .45, texture: .6, volume: .03 }
    // Feet slipping down a steep face: a gritty scrape, brighter and quicker as the slide gathers speed.
    case 'slide': return { frequency: 60, cutoff: 900 + pace * 1500, playbackRate: .8 + pace * .5, body: 0, texture: 1, volume: .05 }
    // Gliding on ice: only a thin, airy hiss, well under a scrape.
    case 'slide-ice': return { frequency: 60, cutoff: 2600 + pace * 2400, playbackRate: 1.1 + pace * .4, body: 0, texture: .7, volume: .018 }
    // Hands and feet sliding down a wall: a soft slide, a little duller than feet on a slope, with only a faint
    // metal scrape under it that comes up as the slide quickens.
    case 'wall-slide': return { frequency: 290 + pace * 140, cutoff: 650 + pace * 1000, playbackRate: .7 + pace * .35, body: .012 + pace * .018, texture: 1, volume: .045 }
  }
}


/** A small reusable bank bounds the cost even in a tower full of mechanisms. */
export class JumpingSound {
  private readonly ctx: BaseAudioContext
  /** Everything heard through the air; under water it reaches `master` dulled and quieter, through `muffle` and `wet`. */
  private readonly output: GainNode
  private readonly dry: GainNode
  private readonly wet: GainNode
  private readonly muffle: BiquadFilterNode
  /** What is made in the water itself, heard as it is: the water around a head under it, and its bubbles. */
  private readonly inWater: GainNode
  private readonly master: GainNode
  private readonly noise: AudioBuffer
  private readonly ambientNoise: AudioBuffer
  private readonly ambient = new Map<AmbientKind, AmbientVoice>()
  private readonly motors = new Map<AmbientKind, AmbientMotor>()
  private ambientTime = 0
  private readonly cues: Record<SampleKind, AudioBuffer>
  /** Each sample's loudness over its first 0.1 s, so a surface's sample sits at a level relative to its step. */
  private readonly loudness: Record<SampleKind, number>
  private readonly voices: Voice[] = []
  private readonly shots = new Set<Shot>()
  private disposed = false
  private variation = 0

  constructor(ctx: BaseAudioContext, prepared?: SoundSamples) {
    this.ctx = ctx
    this.master = ctx.createGain(); this.master.gain.value = .8; this.master.connect(ctx.destination)
    this.output = ctx.createGain(); this.dry = ctx.createGain(); this.wet = ctx.createGain(); this.wet.gain.value = 0
    this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = UNDERWATER_CUTOFF; this.muffle.Q.value = 1.1
    this.output.connect(this.dry).connect(this.master)
    this.output.connect(this.muffle).connect(this.wet).connect(this.master)
    this.inWater = ctx.createGain(); this.inWater.connect(this.master)
    // Samples made ahead at this context's rate are copied in; otherwise they are made here, as before.
    const samples = prepared?.rate === ctx.sampleRate ? prepared : synthesizeSounds(ctx.sampleRate)
    const buffer = (data: Float32Array) => {
      const made = ctx.createBuffer(1, data.length, ctx.sampleRate)
      made.copyToChannel(data as Float32Array<ArrayBuffer>, 0); return made
    }
    this.noise = buffer(samples.noise)
    this.ambientNoise = buffer(samples.ambientNoise)
    this.cues = Object.fromEntries(Object.entries(samples.cues).map(([kind, data]) => [kind, buffer(data)])) as Record<SampleKind, AudioBuffer>
    this.loudness = Object.fromEntries(Object.entries(samples.cues).map(([kind, data]) => {
      const length = Math.min(data.length, Math.round(samples.rate * .1))
      let sum = 0
      for (let i = 0; i < length; i++) sum += data[i] ** 2
      return [kind, Math.sqrt(sum / Math.max(1, length))]
    })) as Record<SampleKind, number>
  }

  private createVoice(loop: SoundLoop): Voice {
    const ctx = this.ctx, source = ctx.createBufferSource(), tone = ctx.createOscillator()
    const texture = ctx.createGain(), body = ctx.createGain(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), pan = ctx.createStereoPanner()
    const target = loopTone(loop)
    source.buffer = this.noise; source.loop = true; source.playbackRate.value = target.playbackRate
    tone.type = 'triangle'; tone.frequency.value = target.frequency
    texture.gain.value = target.texture; body.gain.value = target.body
    filter.type = 'lowpass'; filter.frequency.value = target.cutoff; filter.Q.value = .4
    gain.gain.value = 0; pan.pan.value = loop.pan
    source.connect(texture); tone.connect(body); texture.connect(filter); body.connect(filter)
    filter.connect(gain); gain.connect(pan); pan.connect(this.output)
    source.start(0, (this.voices.length * .317) % 2); tone.start()
    const voice = { id: null, source, tone, texture, body, filter, gain, pan }
    this.voices.push(voice)
    return voice
  }

  update(frame: SoundFrame) {
    if (this.disposed) return
    const now = this.ctx.currentTime
    const loops = frame.loops.filter(l => l.volume > .005).sort((a, b) => b.volume - a.volume).slice(0, MAX_LOOP_VOICES)
    const wanted = new Set(loops.map(l => l.id))
    for (const voice of this.voices) if (voice.id !== null && !wanted.has(voice.id)) {
      fade(voice.gain.gain, now); voice.id = null
    }
    for (const loop of loops) {
      const voice = this.voices.find(v => v.id === loop.id) ?? this.voices.find(v => v.id === null) ?? this.createVoice(loop)
      voice.id = loop.id
      const tone = loopTone(loop)
      approach(voice.tone.frequency, tone.frequency, now)
      approach(voice.source.playbackRate, tone.playbackRate, now)
      approach(voice.body.gain, tone.body, now); approach(voice.texture.gain, tone.texture, now)
      approach(voice.filter.frequency, tone.cutoff, now)
      approach(voice.pan.pan, loop.pan, now)
      approach(voice.gain.gain, tone.volume * clamp(loop.volume), now, .035)
    }
    for (const cue of frame.cues) this.cue(cue)
    this.updateAmbience(frame.ambience ?? {}, now)
    const under = clamp(frame.underwater ?? 0)
    approach(this.dry.gain, 1 - under, now, .05); approach(this.wet.gain, UNDERWATER_LEVEL * under, now, .05)
  }

  /**
   * Bring each bed to the frame's loudness and bearing. A bed that loses power runs down at its own pace, its pitch
   * and loudness falling together, and runs back up when power returns; one the listener walks away from just fades.
   * A voice is built as its bed becomes audible and let go once it has been silent a while, so the audio thread only
   * works on what can be heard. Its machinery's speed outlives it: a voice rebuilt in an outage still runs back up.
   */
  private updateAmbience(ambience: Ambience, now: number) {
    const elapsed = Math.min(.5, Math.max(0, now - this.ambientTime)); this.ambientTime = now
    for (const kind of AMBIENT_KINDS) {
      const bed = ambience[kind], run = RUN_DOWN[kind]
      let motor = this.motors.get(kind)
      if (bed) {
        if (!motor) { motor = { speed: bed.power, pace: bed.pace ?? 0 }; this.motors.set(kind, motor) }
        const seconds = bed.power < motor.speed ? run.down : run.up
        motor.speed += (bed.power - motor.speed) * (seconds > 0 ? 1 - Math.exp(-elapsed / seconds) : 1)
        motor.pace = bed.pace ?? motor.pace
      }
      if (!motor) continue
      const paced = PACE[kind]
      const loudness = bed ? clamp(bed.volume) * (run.droop ? motor.speed ** 1.5 : motor.speed) * (1 + (paced?.louder ?? 0) * motor.pace) : 0
      let voice = this.ambient.get(kind)
      if (!voice) {
        if (loudness < AMBIENT_AUDIBLE) continue
        voice = this.ambientVoice(kind); this.ambient.set(kind, voice)
      }
      voice.silent = loudness < AMBIENT_AUDIBLE ? voice.silent + elapsed : 0
      if (voice.silent >= AMBIENT_RELEASE) { this.release(voice, now); this.ambient.delete(kind); continue }
      const pitch = (1 - run.droop * (1 - motor.speed)) * (paced ? paced.from + (paced.to - paced.from) * motor.pace : 1)
      for (const { param, base } of voice.tuned) approach(param, base * pitch, now, .05)
      if (voice.engine) this.driveEngine(voice.engine, motor.pace, now)
      approach(voice.gain.gain, AMBIENT_LEVEL[kind] * loudness, now, .25)
      if (bed) approach(voice.pan.pan, bed.pan, now, .15)
    }
  }

  /**
   * Run the diesel at this pace: the firing rate climbs from idle to well over twice it, each baked speed playing at
   * the rate that matches and fading in and out with its neighbours (equal power), so the throat stays where it is. At
   * idle the governor hunts a little; under load the turbo whistles.
   */
  private driveEngine(engine: EngineVoice, pace: number, now: number) {
    const idle = ENGINE_LAYERS[0].firing, top = ENGINE_LAYERS[ENGINE_LAYERS.length - 1].firing
    const firing = idle * (top / idle) ** clamp(pace) * (1 + .012 * Math.sin(2 * Math.PI * .6 * now) * (1 - clamp(pace)))
    engine.layers.forEach((layer, i) => {
      const lower = engine.layers[i - 1], upper = engine.layers[i + 1]
      let weight = 0
      if (firing <= layer.firing) weight = lower ? Math.sin(Math.PI / 2 * clamp(Math.log(firing / lower.firing) / Math.log(layer.firing / lower.firing))) : 1
      else weight = upper ? Math.cos(Math.PI / 2 * clamp(Math.log(firing / layer.firing) / Math.log(upper.firing / layer.firing))) : 1
      approach(layer.source.playbackRate, firing / layer.firing, now, .08)
      approach(layer.gain.gain, weight, now, .08)
    })
    approach(engine.turbo.frequency, 1300 + 2600 * clamp(pace), now, .3)
    approach(engine.whistle.gain, .05 * clamp(pace) ** 2, now, .3)
  }

  /** Fade a voice out, stop it and, once stopped, take it apart. */
  private release(voice: AmbientVoice, now: number) {
    fade(voice.gain.gain, now)
    voice.sources[0].onended = () => { for (const node of voice.nodes) node.disconnect() }
    for (const source of voice.sources) source.stop(now + .05)
  }

  /** One bed's sound, built from the long noise and a few oscillators. It starts silent and fades in. */
  private ambientVoice(kind: AmbientKind): AmbientVoice {
    const ctx = this.ctx, nodes: AudioNode[] = [], sources: AudioScheduledSourceNode[] = [], tuned: AmbientVoice['tuned'] = []
    const add = <T extends AudioNode>(node: T) => { nodes.push(node); return node }
    const level = (value: number) => { const node = add(ctx.createGain()); node.gain.value = value; return node }
    const gain = level(0), pan = add(ctx.createStereoPanner()), bed = level(1)
    bed.connect(gain); gain.connect(pan); pan.connect(kind === 'underwater' ? this.inWater : this.output)
    const length = this.ambientNoise.duration, start = AMBIENT_KINDS.indexOf(kind) * 1.37
    // Noise read from its own place in the buffer, at its own rate, so no two beds share a texture.
    const noise = (rate = 1, at = 0) => {
      const source = add(ctx.createBufferSource()); source.buffer = this.ambientNoise; source.loop = true; source.playbackRate.value = rate
      source.start(0, (start + at) % length); sources.push(source); tuned.push({ param: source.playbackRate, base: rate }); return source
    }
    const tone = (type: OscillatorType, frequency: number) => {
      const osc = add(ctx.createOscillator()); osc.type = type; osc.frequency.value = frequency
      osc.start(); sources.push(osc); tuned.push({ param: osc.frequency, base: frequency }); return osc
    }
    const filter = (type: BiquadFilterType, frequency: number, q = .7, tune = true) => {
      const node = add(ctx.createBiquadFilter()); node.type = type; node.frequency.value = frequency; node.Q.value = q
      if (tune) tuned.push({ param: node.frequency, base: frequency })
      return node
    }
    // A slow sine moving a parameter either side of its value.
    const sway = (param: AudioParam, rate: number, depth: number) => {
      const osc = add(ctx.createOscillator()); osc.frequency.value = rate; osc.start(); sources.push(osc)
      osc.connect(level(depth)).connect(param)
    }
    const chain = (...path: AudioNode[]) => { for (let i = 1; i < path.length; i++) path[i - 1].connect(path[i]) }
    let engine: EngineVoice | undefined
    switch (kind) {
      case 'hvac': {
        // Air handling: a fan's rumble in its duct, the hiss of air at the vents and the motor's hum, swelling slowly.
        const air = noise()
        chain(air, filter('lowpass', 240, .6), level(1.6), bed)
        chain(air, filter('bandpass', 620, .8), level(.35), bed)
        chain(tone('sine', 59), level(.05), bed)
        chain(tone('triangle', 118), level(.025), bed)
        sway(bed.gain, .085, .15)
        break
      }
      case 'air': {
        // Open air: a soft wind whose colour and strength drift, and a faint hiss of it over the ground.
        const wind = filter('bandpass', 380, .5, false)
        chain(noise(.9), wind, level(1.2), bed)
        sway(wind.frequency, .07, 140)
        chain(noise(1.1, 3), filter('highpass', 2400, .5, false), level(.08), bed)
        sway(bed.gain, .045, .4)
        break
      }
      case 'hum': {
        // Transformers and motors held ready: mains hum, strongest at twice the mains, with a little mechanical grit.
        const mains = tone('sine', 60)
        mains.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(11), Float32Array.from([0, .3, 1, .35, .5, 0, .25, 0, .12, 0, .06])))
        chain(mains, filter('lowpass', 900, .5), level(.25), bed)
        chain(noise(.7, 2), filter('bandpass', 240, 1.5), level(.25), bed)
        sway(bed.gain, .6, .06)
        break
      }
      case 'gravity': {
        // A field generator: two low tones beating slowly, their overtones, and air turning through a slow, narrow sweep.
        chain(tone('sine', 70), level(.4), bed); chain(tone('sine', 70.9), level(.4), bed)
        chain(tone('triangle', 140), level(.14), bed)
        chain(tone('sine', 211), level(.07), bed)
        const swirl = filter('bandpass', 330, 6)
        chain(noise(.9, 3.3), swirl, level(1.4), bed)
        sway(swirl.frequency, .16, 110)
        break
      }
      case 'buzz': {
        // Ballasts and displays: a bright, thin buzz and the faint hiss of electronics.
        chain(tone('sawtooth', 120), filter('bandpass', 1800, 1.1), level(.4), bed)
        chain(tone('sine', 120), level(.12), bed)
        chain(noise(1, 4), filter('highpass', 5000, .5), level(.05), bed)
        break
      }
      case 'field': {
        // Two detuned emitters beating under a resonant filter, and a sizzle pulsing over them.
        const body = filter('lowpass', 1300, 3)
        chain(tone('sawtooth', 82), level(.2), body); chain(tone('sawtooth', 83.3), level(.2), body); chain(body, bed)
        const sizzle = level(.35)
        chain(noise(1, 5), filter('bandpass', 3200, 1.3), sizzle, bed)
        sway(sizzle.gain, 9.5, .25)
        break
      }
      case 'whir': {
        // A robot standing ready: its cooling fan and a faint servo whine.
        const fan = filter('bandpass', 1400, 4)
        chain(noise(1, 1), fan, level(1.2), bed)
        sway(fan.frequency, .23, 60)
        chain(tone('sine', 233), level(.05), bed)
        break
      }
      case 'underwater': {
        // Water all round: a deep, slow pressure, and the water moving past the head.
        chain(noise(.7, 1.9), filter('lowpass', 150, .7, false), level(1.6), bed)
        const flow = filter('bandpass', 300, 2.5, false)
        chain(noise(.8, 4.9), flow, level(.5), bed)
        sway(flow.frequency, .13, 90)
        sway(bed.gain, .09, .25)
        break
      }
      case 'engine': {
        // A big diesel (engineLoop) at three speeds, idling on the first, and its turbo, silent until it works.
        const layers = ENGINE_LAYERS.map(({ kind, firing }, i) => {
          const source = add(ctx.createBufferSource()); source.buffer = this.cues[kind]; source.loop = true
          const gain = level(i ? 0 : 1)
          source.connect(gain).connect(bed); source.start(); sources.push(source)
          return { source, gain, firing }
        })
        const turbo = add(ctx.createOscillator()); turbo.frequency.value = 1300; turbo.start(); sources.push(turbo)
        const whistle = level(0)
        turbo.connect(whistle).connect(bed)
        engine = { layers, turbo, whistle }
        break
      }
      case 'water': {
        // Water against its walls: slow, overlapping laps, a higher trickle and the body of the pool.
        const lap = level(.9), trickle = level(.35)
        chain(noise(.8, 2.5), filter('bandpass', 420, .9, false), lap, bed)
        sway(lap.gain, .31, .5); sway(lap.gain, .19, .3)
        chain(noise(1.2, 6), filter('bandpass', 1300, 2, false), trickle, bed)
        sway(trickle.gain, .53, .3)
        chain(noise(.6, 4.4), filter('lowpass', 170, .7, false), level(.6), bed)
        break
      }
    }
    return { gain, pan, silent: 0, tuned, nodes, sources, ...engine ? { engine } : {} }
  }

  cue(cue: SoundCue) {
    if (this.disposed || cue.volume <= .005 || this.shots.size >= 12) return
    const robotStep = cue.kind === 'robot-footstep', footstep = cue.kind === 'footstep' || robotStep
    const landing = cue.kind === 'landing', robotLanding = cue.kind === 'robot-landing'
    const box = cue.kind === 'box-impact', ball = cue.kind === 'ball-impact', water = cue.kind === 'water-entry'
    const tool = cue.kind === 'gadget-impact', clunk = cue.kind === 'clunk'
    const defaultSize = water ? 60 : ball ? 68 : tool ? 40 : clunk ? 100 : 50
    const robot = robotStep || robotLanding, sample: SampleKind = robotStep ? 'footstep' : robotLanding ? 'landing' : cue.kind as SampleKind
    const rate = footstep || landing || robotLanding ? (.94 + (++this.variation % 5) * .03) * (robot ? ROBOT_STEP.pitch : 1)
      : box || ball || water || tool || clunk ? clamp((defaultSize / (cue.size ?? defaultSize)) ** .25, .75, 1.2)
      : cue.kind === 'drip' ? .8 + (++this.variation % 7) * .07 : cue.pitch ?? 1
    // A hard landing is an impact, clearly louder than any step: from about 5 dB over a running step at the
    // softest that raises dust to about 12 dB at the hardest. Rbot's are the player's, louder (ROBOT_STEP).
    const level = clamp(cue.volume) * clamp(cue.strength) * (robot ? ROBOT_STEP.level : 1) * (footstep ? .22 : landing || robotLanding ? .33
      : box ? .28 : ball ? .32 : tool ? .24 : clunk ? .3 : water ? .5 : CUE_LEVEL[cue.kind] ?? .38)
    const surface = cue.surface && SURFACE_KINDS.has(cue.kind) ? SURFACES[cue.surface] : null
    const thump = level * (surface?.thump ?? 1), muffle = surface?.muffle
    this.shoot(sample, thump, rate, cue.pan, 0, muffle)
    for (const [delay, echo] of surface?.echoes ?? []) this.shoot(sample, thump * echo, rate, cue.pan, delay, muffle)
    if (!surface?.sample || !surface.level) return
    // The surface struck, at its level of the cue's own loudness, a little lower for a landing's weight. It
    // rings at its own pitch, not the step's: one that changed with every step would play a tune.
    const relative = this.loudness[sample] / (this.loudness[surface.sample] || 1)
    this.shoot(surface.sample, level * surface.level * relative, (surface.sampleRate ?? 1) * (landing || robotLanding ? .88 : 1), cue.pan)
  }

  private shoot(kind: SampleKind, level: number, rate: number, panning: number, delay = 0, muffle?: number) {
    if (this.shots.size >= 12) return
    const ctx = this.ctx, source = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner()
    source.buffer = this.cues[kind]; source.playbackRate.value = rate
    gain.gain.value = level; pan.pan.value = panning
    let filter: BiquadFilterNode | undefined
    if (muffle) {
      filter = ctx.createBiquadFilter(); filter.type = 'highshelf'; filter.frequency.value = MUFFLE_FROM; filter.gain.value = -muffle
      source.connect(filter); filter.connect(gain)
    } else source.connect(gain)
    gain.connect(pan); pan.connect(kind === 'bubble' ? this.inWater : this.output)
    const shot: Shot = { source, gain, pan, filter }; this.shots.add(shot)
    source.onended = () => { source.disconnect(); filter?.disconnect(); gain.disconnect(); pan.disconnect(); this.shots.delete(shot) }
    source.start(ctx.currentTime + delay)
  }

  silence() {
    if (this.disposed) return
    for (const voice of this.voices) { fade(voice.gain.gain, this.ctx.currentTime); voice.id = null }
    // Nothing updates the beds while the game is paused: let them go now, and they fade back in on resuming.
    for (const voice of this.ambient.values()) this.release(voice, this.ctx.currentTime)
    this.ambient.clear()
    for (const shot of this.shots) { fade(shot.gain.gain, this.ctx.currentTime); shot.source.stop(this.ctx.currentTime + .045) }
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    for (const voice of this.voices) {
      voice.source.stop(); voice.tone.stop()
      for (const node of [voice.source, voice.tone, voice.texture, voice.body, voice.filter, voice.gain, voice.pan]) node.disconnect()
    }
    for (const shot of this.shots) { shot.source.stop(); shot.source.disconnect(); shot.filter?.disconnect(); shot.gain.disconnect(); shot.pan.disconnect() }
    for (const voice of this.ambient.values()) {
      for (const source of voice.sources) source.stop()
      for (const node of voice.nodes) node.disconnect()
    }
    this.shots.clear(); this.ambient.clear()
    for (const node of [this.output, this.dry, this.wet, this.muffle, this.inWater, this.master]) node.disconnect()
  }
}

/** Samples made this visit, by rate. Every game uses the same ones. */
const preparedSounds = new Map<number, SoundSamples>()
/** The output rate the first context this visit gave, which says for certain; until then, the one the last visit
 *  remembered (RATE_KEY), or 48 kHz, which most devices use. */
let likelyRate: number | null = null
/** Where the device's output rate is kept between visits: a 96 kHz laptop would otherwise have its samples made at
 *  48 kHz, find them the wrong rate, and make them all again on the first key press. */
const RATE_KEY = 'jumping:audio-rate'
function rememberedRate() {
  try { const rate = Number(localStorage.getItem(RATE_KEY)); return rate >= 8000 && rate <= 768000 ? rate : null } catch { return null }
}
function rememberRate(rate: number) { try { localStorage.setItem(RATE_KEY, String(rate)) } catch { /* Made again next visit. */ } }
/** Rates being made in a worker this visit: one worker each, whichever game asked. */
const preparingRates = new Set<number>()

/** Own one context per mounted game. Browsers may decline autoplay; discard
 * unheard events instead of playing a backlog when a gesture unlocks audio. */
export class JumpingSoundSession {
  private ctx: AudioContext | null = null
  private sound: JumpingSound | null = null
  /** The music (src/music/musicChannel.ts), on its own channel: silence() leaves it playing. It holds the level's song
   * (songChoice.ts), the mood, the player's volume and the water until the music loads, then passes them on. */
  private readonly music: MusicChannel
  /** The song the level plays, or null for none. */
  private song: string | null = GAME_SONG
  private underwater = false
  private readonly playback: SoundUnlock
  private disposed = false
  private cancelPreparation = () => {}
  /** `musicBase` is the site's base URL, to load the music from once audio unlocks; without it the game has none. */
  constructor(musicBase: string | null = null, playback = new SoundUnlock()) {
    this.playback = playback
    this.music = new MusicChannel(musicBase, this.song)
    this.prepare(likelyRate ?? rememberedRate() ?? 48000)
  }

  /**
   * Make the samples ahead, so the first key press only copies them in: in a worker, off the main thread, which then
   * keeps them for every game this visit; without one, in idle time here, a sound at a time.
   */
  private prepare(rate: number) {
    if (preparedSounds.has(rate) || preparingRates.has(rate) || typeof window === 'undefined') return
    if (typeof Worker !== 'undefined') {
      try {
        const worker = new Worker(new URL('./soundSamples.worker.ts', import.meta.url), { type: 'module' })
        preparingRates.add(rate)
        const failed = () => { worker.terminate(); preparingRates.delete(rate); if (!this.disposed && !this.ctx) this.prepareIdle(rate) }
        worker.onmessage = (event: MessageEvent<{ samples?: SoundSamples }>) => {
          if (!event.data.samples) { failed(); return }
          worker.terminate(); preparingRates.delete(rate); preparedSounds.set(rate, event.data.samples)
        }
        worker.onerror = failed
        worker.onmessageerror = failed
        worker.postMessage({ rate })
        return
      } catch { /* Made here instead. */ }
    }
    this.prepareIdle(rate)
  }
  private prepareIdle(rate: number) {
    if (preparedSounds.has(rate)) return
    const steps = soundSteps(rate)
    const idle = (callback: IdleRequestCallback) => window.requestIdleCallback
      ? window.requestIdleCallback(callback, { timeout: 1000 })
      : window.setTimeout(() => callback({ didTimeout: true, timeRemaining: () => 0 }), 50)
    const cancelIdle = (handle: number) => window.cancelIdleCallback ? window.cancelIdleCallback(handle) : window.clearTimeout(handle)
    let handle = 0, cancelled = false
    const slice = (deadline: IdleDeadline) => {
      if (cancelled) return
      // A sound takes up to about 16 ms to make: take one while the browser has
      // time to spare, or one now that it has waited long enough.
      for (let budget = deadline.didTimeout ? 1 : Infinity; budget > 0 && (deadline.didTimeout || deadline.timeRemaining() > 8); budget--) {
        const step = steps.next()
        if (step.done) { preparedSounds.set(rate, step.value); return }
      }
      handle = idle(slice)
    }
    handle = idle(slice)
    this.cancelPreparation = () => { cancelled = true; cancelIdle(handle) }
  }

  unlock() {
    if (this.disposed) return
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext(); likelyRate = this.ctx.sampleRate; this.cancelPreparation()
        if (rememberedRate() !== likelyRate) rememberRate(likelyRate)
        this.sound = new JumpingSound(this.ctx, preparedSounds.get(this.ctx.sampleRate))
        // The synth loads with the song, after the first unlock, so it adds nothing to starting the game.
        this.music.attach(this.ctx)
      }
      this.playback.resume(this.ctx)
    } catch { /* Audio is optional; unsupported devices can still play. */ }
  }

  update(frame: SoundFrame) {
    if (this.ctx?.state === 'running') this.sound?.update(frame)
    const underwater = (frame.underwater ?? 0) > .5
    if (underwater !== this.underwater) { this.underwater = underwater; this.music.setUnderwater(underwater) }
  }

  /** Whether this session plays music at all (without `?music=0`). */
  get hasMusic() { return this.music.hasMusic }

  /** The player's music volume, 0 (muted) to 1. */
  setMusicVolume(volume: number) { this.music.setVolume(volume) }

  /** How loud the music is for the screen the game is on. */
  setMusicMood(mood: MusicMood) { this.music.setMood(mood) }

  /** The level's `music` (songChoice.ts): its own song, the game's, or none. A change crossfades. */
  setLevelMusic(music: string | undefined) {
    const song = levelSong(music)
    if (song === this.song) return
    this.song = song; this.music.setSong(song)
  }

  pauseCue() {
    if (this.ctx?.state === 'running') this.sound?.cue({ kind: 'timer-paused', volume: 1, pan: 0, strength: .65 })
  }

  silence() { this.sound?.silence() }

  dispose() {
    this.disposed = true; this.playback.reset(); this.cancelPreparation(); this.sound?.dispose(); this.music.dispose()
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close().catch(() => {})
    this.ctx = null; this.sound = null
  }
}
