import type { SoundCue } from './audioState.ts'

// Every sound's samples, worked out from their recipes (sound.ts plays them). Kept apart from the player, with
// nothing of the game's but the cues' names, so a worker can make them (soundSamples.worker.ts) without the rest.

/** A surface's own sound, played over a step or landing. */
export type SurfaceSample = 'surface-metal' | 'surface-grass'
/** The bus's diesel at three engine speeds, crossfaded as it revs (engineLoop). */
export type EngineSample = 'engine-idle' | 'engine-mid' | 'engine-high'
/** Rbot's steps and landings play the player's own, deeper and louder (ROBOT_STEP): they have no samples of their own. */
export type RobotStepKind = 'robot-footstep' | 'robot-landing'
export type SampleKind = Exclude<SoundCue['kind'], RobotStepKind> | SurfaceSample | EngineSample

function makeSamples(rate: number, seconds: number, sample: (time: number, noise: number) => number) {
  const data = new Float32Array(Math.ceil(rate * seconds))
  let seed = 18741
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[i] = sample(i / rate, seed / 2147483648 - 1)
  }
  return data
}

/**
 * How the bus's diesel is mixed, set against recordings of real ones (a Mercedes OM 67 truck and bus engine, a
 * Detroit 6.2 and an idling mine locomotive, measured for their balance and their clatter): the ringing thump of each
 * firing, the gas's roar after it, the injector's knock and the block's clack, and the rattle of the valve train and
 * gears, which never quite stops.
 */
const DIESEL = { thump: 1, roar: 5, knock: .4, clack: .3, rattle: .2 }
/** The diesel's thumps and clacks at a sample rate, made once and shared by its three speeds. */
const dieselParts = new Map<number, { thumps: Float32Array[]; clacks: Float32Array[] }>()
function dieselResonances(rate: number) {
  const made = dieselParts.get(rate)
  if (made) return made
  let seed = 4421
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  // Hertz, decay per second and share of each resonance, summed into one response from a sharp start.
  const ringing = (seconds: number, attack: number, modes: readonly (readonly [number, number, number])[], phase = 0) => {
    const sample = new Float32Array(Math.round(rate * seconds))
    for (let i = 0; i < sample.length; i++) {
      const t = i / rate
      let v = 0
      for (const [k, [f, decay, share]] of modes.entries()) v += Math.sin(2 * Math.PI * f * t + phase * (k + 1)) * Math.exp(-decay * t) * share
      sample[i] = v * Math.min(1, t / attack)
    }
    return sample
  }
  // The exhaust and the chassis, in four slightly different tunings so no two firings ring alike.
  const throat: readonly (readonly [number, number, number])[] = [[58, 22, .5], [72, 30, .4], [104, 36, 1], [148, 46, .75], [228, 70, .55], [350, 105, .45], [520, 150, .35], [760, 210, .25]]
  const thumps = Array.from({ length: 4 }, () => ringing(.15, .0008, throat.map(([f, decay, share]) => [f * (.95 + .1 * random()), decay, share] as const), random() * 6))
  // The block knocked: inharmonic and hard, from a low knock up, in three slightly different voices.
  const clacks = [.94, 1, 1.07].map((scale, i) => ringing(.035, .0003,
    [[640 * scale, 170, .55], [1090 * scale, 210, .7], [1730 * scale, 260, 1], [2490 * scale, 330, .8], [3370 * scale, 420, .5], [4610 * scale, 520, .25]], i * 1.3))
  const parts = { thumps, clacks }
  dieselParts.set(rate, parts)
  return parts
}
/**
 * A big diesel heard from beside the bus, `firing` combustions a second from six cylinders. Each firing thumps the
 * exhaust and the chassis, ringing a few resonances, never quite the same twice, that stay put whatever the revs;
 * then the gas roars out, the injector knocks and the block clacks. Under it all the valve train and gears rattle,
 * swelling at each firing. The clatter is loudest at idle. The cylinders differ a little in strength and timing,
 * which gives the idle its lope. The loop is a whole number of engine cycles, each sound wrapping round from the end
 * into the start, so it plays seamlessly: two seconds at idle, where the lope could be followed, and less at speed.
 */
function engineLoop(rate: number, firing: number) {
  const seconds = Math.min(2, Math.max(1.2, 60 / firing))
  const cycles = Math.max(1, Math.round(seconds * firing / 6)), pulses = cycles * 6, length = Math.round(rate * pulses / firing)
  const data = new Float32Array(length), period = rate / firing, burst = Math.round(rate * .09)
  const { thumps, clacks } = dieselResonances(rate)
  let seed = 9127
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  const smoothing = (hz: number) => 1 - Math.exp(-2 * Math.PI * hz / rate)
  const add = (at: number, sample: Float32Array, amount: number) => {
    at %= length
    const split = Math.min(sample.length, length - at)
    for (let i = 0; i < split; i++) data[at + i] += sample[i] * amount
    for (let i = split; i < sample.length; i++) data[(at + i) % length] += sample[i] * amount
  }
  const clatter = (30 / firing) ** .3
  const strength = [1, .78, .95, .72, 1.08, .86], lag = [0, .06, -.04, .07, -.02, .05]
  const roarHigh = smoothing(1700), roarLow = smoothing(110), knockHigh = smoothing(3800), knockLow = smoothing(900)
  const roarFade = Math.exp(-35 / rate), knockFade = Math.exp(-170 / rate), knockAt = Math.round(rate * .0015), attack = rate * .001
  for (let pulse = 0; pulse < pulses; pulse++) {
    const cylinder = pulse % 6, amount = strength[cylinder] * (.85 + .3 * random())
    const start = Math.round((pulse + lag[cylinder] * (.7 + .6 * random())) * period + length) % length
    add(start, thumps[Math.floor(random() * thumps.length)], amount * DIESEL.thump)
    // The gas's roar, from about 110 to 1,700 Hz (cut twice below, so it adds no rumble), and the injector's
    // knock, from 900 to 3,800 Hz.
    let a1 = 0, a = 0, b = 0, b2 = 0, c1 = 0, c = 0, d = 0, roar = DIESEL.roar * amount, knock = DIESEL.knock * clatter * amount
    for (let i = 0; i < burst; i++) {
      const n = random() * 2 - 1
      a1 += (n - a1) * roarHigh; a += (a1 - a) * roarHigh; b += (a - b) * roarLow; b2 += (a - b - b2) * roarLow
      c1 += (n - c1) * knockHigh; c += (c1 - c) * knockHigh; d += (c - d) * knockLow
      data[(start + i) % length] += ((a - b - b2) * roar + (i > knockAt ? (c - d) * knock : 0)) * Math.min(1, i / attack)
      roar *= roarFade; if (i > knockAt) knock *= knockFade
    }
    const clack = () => clacks[Math.floor(random() * clacks.length)]
    add(start + knockAt, clack(), DIESEL.clack * clatter * (.75 + .5 * random()))
    add(start + Math.round(rate * (.0045 + .002 * random())), clack(), DIESEL.clack * clatter * .4 * (.6 + .8 * random()))
  }
  // The valve train and gears: a rattle from 700 to 3,000 Hz all the way round, swelling at each firing.
  let e1 = 0, e = 0, g = 0
  const rattleHigh = smoothing(3000), rattleLow = smoothing(700)
  for (let i = 0; i < length; i++) {
    const n = random() * 2 - 1
    e1 += (n - e1) * rattleHigh; e += (e1 - e) * rattleHigh; g += (e - g) * rattleLow
    data[i] += (e - g) * DIESEL.rattle * clatter * (.4 + .6 * Math.exp(-5 * (i % period) / period))
  }
  // Nothing under about 40 Hz, where a pulse train piles up rumble no exhaust makes: cut twice, round the loop
  // twice so the cut runs on from its own end.
  let h1 = 0, h2 = 0
  const sub = smoothing(40)
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < length; i++) {
    const v = data[i]
    h1 += (v - h1) * sub; const once = v - h1
    h2 += (once - h2) * sub
    if (pass) data[i] = once - h2
  }
  let sum = 0
  for (const v of data) sum += v * v
  const scale = .3 / Math.sqrt(sum / length)
  for (let i = 0; i < length; i++) data[i] *= scale
  return data
}

/** Every sound's samples at one rate. They depend on nothing else, so they can be made ahead of the first key press. */
export interface SoundSamples { rate: number; noise: Float32Array; ambientNoise: Float32Array; cues: Record<SampleKind, Float32Array> }
/** Makes the samples one sound per step, so idle time can spread the work. */
export function* soundSteps(rate: number): Generator<void, SoundSamples> {
  const noise = makeSamples(rate, 2, (t, noise) => noise * (.8 + .2 * Math.sin(t * Math.PI * 13)))
  yield
  // Plain and long, for the ambience: a steady bed must neither flutter nor repeat itself where the ear can follow.
  const ambientNoise = makeSamples(rate, 7.3, (_, noise) => noise)
  yield
  // The diesel's resonances, shared by its three speeds below.
  dieselResonances(rate)
  yield
  const make = (seconds: number, sample: (time: number, noise: number) => number) => () => makeSamples(rate, seconds, sample)
  let tool = 0, clunkBody = 0, whistle = 0, trill = 0, chirp = 0, hissLow = 0, hissBody = 0, click = 0, grain = 0, sole = 0, cushion = 0, grassHigh = 0, grassLow = 0, landGrain = 0, landSole = 0, landBody = 0, grit = 0, wood = 0, ballSurface = 0, ballBody = 0, waterSurface = 0, waterBody = 0
  const softening = 1 - Math.exp(-2 * Math.PI * 500 / rate)
  const cushioning = 1 - Math.exp(-2 * Math.PI * 130 / rate)
  const landCushioning = 1 - Math.exp(-2 * Math.PI * 95 / rate)
  const gritSoftening = 1 - Math.exp(-2 * Math.PI * 1800 / rate)
  const grassSoftening = 1 - Math.exp(-2 * Math.PI * 6000 / rate)
  const grassDamping = 1 - Math.exp(-2 * Math.PI * 1500 / rate)
  const woodSoftening = 1 - Math.exp(-2 * Math.PI * 850 / rate)
  const ballSoftening = 1 - Math.exp(-2 * Math.PI * 650 / rate)
  const ballDamping = 1 - Math.exp(-2 * Math.PI * 140 / rate)
  const waterSoftening = 1 - Math.exp(-2 * Math.PI * 1600 / rate)
  const waterDamping = 1 - Math.exp(-2 * Math.PI * 220 / rate)
  const hissDamping = 1 - Math.exp(-2 * Math.PI * 2000 / rate)
  const hissSoftening = 1 - Math.exp(-2 * Math.PI * 7000 / rate)
  const recipes: Record<SampleKind, () => Float32Array> = {
    'engine-idle': () => engineLoop(rate, 30),
    'engine-mid': () => engineLoop(rate, 50),
    'engine-high': () => engineLoop(rate, 78),
    'surface-metal': make(.2, t => {
      // Steel's faint overtones: a few inharmonic partials ringing briefly over the step. They sit low in the
      // range the ear is keenest to (2 to 5 kHz), so a pure tone this faint is not picked out of the step.
      const attack = Math.min(1, t / .003)
      return attack * (Math.sin(2 * Math.PI * 740 * t) * .5 + Math.sin(2 * Math.PI * 1155 * t) * .3 + Math.sin(2 * Math.PI * 1635 * t) * .2)
        * Math.exp(-t * 34) * Math.min(1, (.2 - t) / .04)
    }),
    'surface-grass': make(.16, (t, noise) => {
      // Blades brushing the foot: a soft, airy swish with no knock of its own.
      grassHigh += (noise - grassHigh) * grassSoftening
      grassLow += (grassHigh - grassLow) * grassDamping
      const attack = Math.sin(Math.min(1, t / .02) * Math.PI / 2) ** 2
      return attack * (grassHigh - grassLow) * Math.exp(-t * 22) * Math.min(1, (.16 - t) / .03)
    }),
    footstep: make(.17, (t, noise) => {
      // A cushioned rubber sole: a rounded low thump and a faint, soft scuff.
      grain += (noise - grain) * softening
      sole += (grain - sole) * softening
      cushion += (sole - cushion) * cushioning
      const attack = Math.sin(Math.min(1, t / .022) * Math.PI / 2) ** 2
      return attack * (cushion * 1.8 * Math.exp(-t * 26)
        + sole * .18 * Math.exp(-t * 38)) * Math.min(1, (.17 - t) / .035)
    }),
    landing: make(.32, (t, noise) => {
      // Both feet and the body's weight: a deeper, longer cushioned thump than a step, and a short dry
      // scuff of grit as the dust kicks up.
      landGrain += (noise - landGrain) * softening
      landSole += (landGrain - landSole) * softening
      landBody += (landSole - landBody) * landCushioning
      grit += (noise - grit) * gritSoftening
      const attack = Math.sin(Math.min(1, t / .012) * Math.PI / 2) ** 2
      return attack * (landBody * 2.6 * Math.exp(-t * 15)
        + landSole * .3 * Math.exp(-t * 30)
        + (grit - landGrain) * .05 * Math.exp(-t * 45)) * Math.min(1, (.32 - t) / .05)
    }),
    'box-impact': make(.18, (t, noise) => {
      // A short, dry wooden knock with a rounded attack and no metallic ring.
      wood += (noise - wood) * woodSoftening
      const attack = Math.sin(Math.min(1, t / .005) * Math.PI / 2) ** 2
      return attack * (wood * .7 * Math.exp(-t * 55)
        + Math.sin(2 * Math.PI * (145 * t - 60 * t * t)) * .38 * Math.exp(-t * 40)) * Math.min(1, (.18 - t) / .03)
    }),
    // A carried tool dropped or knocked: a light, hollow clack of its metal casing with a short, bright rattle.
    'gadget-impact': make(.16, (t, noise) => {
      tool += (noise - tool) * woodSoftening
      const attack = Math.min(1, t / .002)
      return attack * ((noise - tool) * .22 * Math.exp(-t * 90)
        + (Math.sin(2 * Math.PI * 1270 * t) * .14 + Math.sin(2 * Math.PI * 2015 * t) * .09 + Math.sin(2 * Math.PI * 2890 * t) * .05) * Math.exp(-t * 46)
        + Math.sin(2 * Math.PI * (230 * t - 120 * t * t)) * .22 * Math.exp(-t * 60)) * Math.min(1, (.16 - t) / .03)
    }),
    // A gate or lift stopping dead at the end of its travel: a heavy, low clunk of steel on its stop, ringing briefly.
    clunk: make(.3, (t, noise) => {
      clunkBody += (noise - clunkBody) * softening
      const attack = Math.min(1, t / .003)
      return attack * (Math.sin(2 * Math.PI * (82 * t - 30 * t * t)) * .45 * Math.exp(-t * 26)
        + clunkBody * .4 * Math.exp(-t * 55)
        + Math.sin(2 * Math.PI * 415 * t) * .05 * Math.exp(-t * 30)) * Math.min(1, (.3 - t) / .05)
    }),
    'ball-impact': make(.24, (t, noise) => {
      // A rounded, damped thud. Filtered noise gives it body without a hum.
      ballSurface += (noise - ballSurface) * ballSoftening
      ballBody += (ballSurface - ballBody) * ballDamping
      const attack = Math.sin(Math.min(1, t / .008) * Math.PI / 2) ** 2
      return attack * (ballBody * 1.4 * Math.exp(-t * 24)
        + ballSurface * .35 * Math.exp(-t * 48)) * Math.min(1, (.24 - t) / .035)
    }),
    'water-entry': make(.62, (t, noise) => {
      // A rounded splash followed by a spreading wash, without pitched bubbles.
      waterSurface += (noise - waterSurface) * waterSoftening
      waterBody += (waterSurface - waterBody) * waterDamping
      const attack = Math.sin(Math.min(1, t / .012) * Math.PI / 2) ** 2
      return attack * (waterBody * 1.6 * Math.exp(-t * 19)
        + (waterSurface - waterBody) * .65 * Math.exp(-t * 7)) * Math.min(1, (.62 - t) / .09)
    }),
    // A relay pulling in behind a panel: a small, dry tick with a brief metal ring, well under a pressure plate's.
    relay: make(.07, (t, noise) => {
      click += (noise - click) * softening
      const attack = Math.min(1, t / .001)
      return attack * ((noise - click) * .5 * Math.exp(-t * 160) + Math.sin(2 * Math.PI * 2350 * t) * .12 * Math.exp(-t * 75))
        * Math.min(1, (.07 - t) / .01)
    }),
    // A drop falling into still water: a round plink rising in pitch as the bubble closes.
    drip: make(.16, t => {
      const plink = Math.sin(2 * Math.PI * (950 * t + 9000 * t * t)) * Math.exp(-t * 48)
      return Math.min(1, t / .002) * plink * .3 * Math.min(1, (.16 - t) / .03)
    }),
    // Bubbles rising past the head: three small ones, each a round blip rising in pitch as it grows and goes.
    bubble: make(.4, t => {
      let sum = 0
      for (const [start, base, size] of [[0, 360, 1], [.085, 520, .7], [.21, 290, .85]] as const) {
        const age = t - start
        if (age < 0 || age > .12) continue
        // A tone rising to 2.2 times its pitch over about 40 ms, from the integral of its frequency.
        const phase = 2 * Math.PI * base * (2.2 * age - 1.2 * .04 * (1 - Math.exp(-age / .04)))
        sum += Math.sin(phase) * Math.min(1, age / .002) * Math.exp(-age * 38) * size
      }
      return sum * .4 * Math.min(1, (.4 - t) / .03)
    }),
    // Birds, far off: a two-note whistle, the second lower and warbling; a run of quick falling chirps; and two bright
    // rising chirps. Each is a pure tone gliding, as birdsong is.
    'bird-whistle': make(.62, t => {
      const first = t < .2, second = t >= .26 && t < .58
      whistle += 2 * Math.PI * (first ? 3500 - 900 * t / .2 : 2700 - 300 * (t - .26) / .32 + 90 * Math.sin(2 * Math.PI * 28 * t)) / rate
      const age = first ? t : t - .26, length = first ? .2 : .32
      return first || second ? Math.sin(whistle) * Math.sin(Math.PI * Math.min(1, age / length)) ** 1.5 * .3 : 0
    }),
    'bird-trill': make(.75, t => {
      const n = Math.floor(t / .068), age = t - n * .068
      trill += 2 * Math.PI * (4300 - 1500 * Math.min(1, age / .04)) / rate
      return n < 10 && age < .045 ? Math.sin(trill) * Math.sin(Math.PI * age / .045) * (1 - n * .07) * .25 : 0
    }),
    'bird-chirp': make(.4, t => {
      const age = t < .14 ? t : t - .17
      chirp += 2 * Math.PI * (2700 + 2100 * Math.min(1, Math.max(0, age) / .055)) / rate
      return age >= 0 && age < .07 ? Math.sin(chirp) * Math.sin(Math.PI * age / .07) ** 2 * .3 : 0
    }),
    // The bus's doors and brakes letting go of their air: a sharp hiss falling away.
    'air-brake': make(.9, (t, noise) => {
      hissLow += (noise - hissLow) * hissDamping
      hissBody += (noise - hissLow - hissBody) * hissSoftening
      return Math.min(1, t / .008) * hissBody * (.6 * Math.exp(-t * 4.5) + .4 * Math.exp(-t * 18)) * Math.min(1, (.9 - t) / .1)
    }),
    switch: make(.16, (t, noise) => Math.min(1, t / .002) *
      (noise * .16 * Math.exp(-t * 90) + Math.sin(t * Math.PI * 2 * 480) * .2 * Math.exp(-t * 55)) * Math.min(1, (.16 - t) / .01)),
    coin: make(.28, t => Math.min(1, t / .004) *
      (Math.sin(t * Math.PI * 2 * 1046.5) + .3 * Math.sin(t * Math.PI * 2 * 1568)) * .13 * Math.exp(-t * 19) * Math.min(1, (.28 - t) / .025)),
    repulsor: make(.22, (t, noise) => Math.min(1, t / .003) *
      (Math.sin(Math.PI * 2 * (240 * t - 300 * t * t)) * .24 + noise * .06) * Math.exp(-t * 24)),
    // The repulsor's falling sweep run upward: the same pulse, drawn in.
    tractor: make(.22, (t, noise) => Math.min(1, t / .003) *
      (Math.sin(Math.PI * 2 * (150 * t + 300 * t * t)) * .24 + noise * .05) * Math.exp(-t * 24)),
    // A breakaway rope anchor letting go: a sharp crack over the thud of the rope's weight dropping.
    'rope-snap': make(.3, (t, noise) => Math.min(1, t / .001) *
      (noise * .5 * Math.exp(-t * 70) + Math.sin(Math.PI * 2 * (170 * t - 120 * t * t)) * .3 * Math.exp(-t * 22)) * Math.min(1, (.3 - t) / .03)),
    shove: make(.2, (t, noise) => Math.min(1, t / .006) *
      (Math.sin(Math.PI * 2 * (110 * t - 90 * t * t)) * .4 + noise * .045) * Math.exp(-t * 28) * Math.min(1, (.2 - t) / .03)),
    'emp-shot': make(.18, (t, noise) => Math.min(1, t / .002) *
      (noise * .22 + Math.sin(t * Math.PI * 2 * 1450) * .08) * Math.exp(-t * 32)),
    'timer-paused': make(.46, t => {
      const note = (start: number, frequency: number) => {
        const age = t - start
        return age < 0 ? 0 : Math.sin(age * Math.PI * 2 * frequency) * Math.min(1, age / .006) * Math.exp(-age * 18)
      }
      return (note(0, 660) + note(.14, 440)) * .18 * Math.min(1, (.46 - t) / .03)
    }),
    'time-penalty': make(.46, t => {
      const note = (start: number, frequency: number) => {
        const age = t - start
        return age < 0 ? 0 : Math.sin(age * Math.PI * 2 * frequency) * Math.min(1, age / .006) * Math.exp(-age * 18)
      }
      return (note(0, 330) + note(.14, 220)) * .18 * Math.min(1, (.46 - t) / .03)
    }),
    // The power-down warning: an urgent double pip, bright with odd harmonics like an alarm's buzzer, each one short and clipped.
    'power-warning': make(.24, t => {
      const pip = (start: number) => {
        const age = t - start
        if (age < 0 || age > .07) return 0
        const phase = age * Math.PI * 2 * 1175
        return (Math.sin(phase) + .3 * Math.sin(phase * 3) + .12 * Math.sin(phase * 5)) * Math.min(1, age / .004) * Math.min(1, (.07 - age) / .012)
      }
      return (pip(0) + pip(.11)) * .2
    }),
    // The whole level losing power: a breaker clunk, a second as the lights cut,
    // and a mains hum winding down to nothing.
    'power-down': make(1.7, (t, noise) => {
      const clunk = (start: number, level: number) => {
        const age = t - start
        return age < 0 ? 0 : (Math.sin(age * Math.PI * 2 * 68) * .5 + noise * .3 * Math.exp(-age * 60)) * Math.exp(-age * 34) * Math.min(1, age / .002) * level
      }
      const phase = Math.PI * 2 * (24 * t + 116 * (1 - Math.exp(-t * 2.4)) / 2.4)
      const hum = (Math.sin(phase) + .35 * Math.sin(phase * 2) + .15 * Math.sin(phase * 3))
        * Math.min(1, t / .015) * Math.exp(-t * 1.5) * .2
      return (clunk(0, 1) + clunk(.3, .55) + hum) * Math.min(1, (1.7 - t) / .15)
    }),
    // A soft electrical power-down, with a rounded attack and no crackle.
    emp: make(.42, t => {
      const phase = Math.PI * 2 * (110 * t + 420 * (1 - Math.exp(-t * 12)) / 12)
      const envelope = Math.min(1, t / .008) * Math.exp(-t * 9) * Math.min(1, (.42 - t) / .04)
      return (Math.sin(phase) + .18 * Math.sin(phase * 2)) * envelope * .2
    }),
  }
  const cues = {} as Record<SampleKind, Float32Array>
  for (const kind of Object.keys(recipes) as SampleKind[]) { cues[kind] = recipes[kind](); yield }
  return { rate, noise, ambientNoise, cues }
}
/** All of them at once. */
export function synthesizeSounds(rate: number) {
  const steps = soundSteps(rate)
  for (let step = steps.next(); ; step = steps.next()) if (step.done) return step.value
}
