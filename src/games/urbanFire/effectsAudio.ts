// Mono source material. Web Audio resamples these clips at playback and
// places them relative to the listener. No audio work runs in the simulation.
export const effectRate = 24000
export const durations = {
  engine: 1,
  gravel: 1.5,
  rotor: 1,
  workshop: 1.6,
  shoot: 0.48,
  tankShoot: 0.86,
  tankLanding: 0.65,
  tankHit: 0.45,
  ricochet: 0.38,
  debris: 0.28,
  explosion: 1.45,
  death: 1.8,
  repairPickup: 0.58,
  armorPickup: 0.75,
  waveSecured: 0.76,
  departure: 2.1,
  victory: 3.1,
}
export type Effect = keyof typeof durations
export type Loop = 'engine' | 'gravel' | 'rotor' | 'workshop'
export type OneShot = Exclude<Effect, Loop>

export function renderEffect(name: Effect) {
  const rate = effectRate,
    data = new Float32Array(Math.round(rate * durations[name]))
  let seed = 5381
  for (const c of name) seed = Math.imul(seed, 33) ^ c.charCodeAt(0)
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const looping = name === 'engine' || name === 'rotor' || name === 'gravel' || name === 'workshop'
  // Wrap tails of periodic events into the start of each loop so even slow
  // playback has a continuous idle instead of a dip once per revolution.
  function layer(start: number, decay: number, gain: number, signal: (t: number) => number, attack = 0.001) {
    const first = Math.round(rate * start)
    const count = Math.min(Math.ceil(decay * 6 * rate), looping ? data.length : data.length - first)
    for (let i = 0; i < count; i++) {
      const t = i / rate
      data[(first + i) % data.length] += gain * Math.min(1, t / attack) * Math.exp(-t / decay) * signal(t)
    }
  }
  function tone(start: number, hz: number, decay: number, gain: number, sweep = 0, attack = 0.001) {
    layer(
      start,
      decay,
      gain,
      (t) => Math.sin(2 * Math.PI * (hz * t + sweep * 0.032 * (1 - Math.exp(-t / 0.032)))),
      attack,
    )
  }
  // Difference of two low passes isolates the desired texture band.
  function noise(start: number, lo: number, hi: number, decay: number, gain: number, attack = 0.001) {
    let low = 0,
      high = 0
    const a = 1 - Math.exp((-2 * Math.PI * lo) / rate),
      b = 1 - Math.exp((-2 * Math.PI * hi) / rate)
    layer(
      start,
      decay,
      gain,
      () => {
        const n = random() * 2 - 1
        low += (n - low) * a
        high += (n - high) * b
        return high - low
      },
      attack,
    )
  }
  function clang(start: number, gain: number, ratio = 1) {
    noise(start, 750, 8100, 0.019, gain)
    for (const [hz, decay, g] of [
      [318, 0.078, 0.38],
      [729, 0.055, 0.29],
      [1217, 0.043, 0.19],
      [2561, 0.027, 0.1],
    ])
      tone(start, hz * ratio, decay, gain * g)
  }
  function radio(notes: number[]) {
    for (const t of [0, 0.13 * notes.length + 0.08]) {
      noise(t, 450, 3700, 0.034, 0.39)
      tone(t, 1370, 0.013, 0.07, -130)
    }
    notes.forEach((hz, i) => {
      tone(0.055 + i * 0.13, hz, 0.084, 0.28, 0, 0.009)
      tone(0.055 + i * 0.13, hz * 2.01, 0.047, 0.08, 0, 0.009)
    })
  }
  switch (name) {
    case 'engine':
      // A four-cylinder at 960 rpm. Stagger ignition and valve ticks a little
      // so the exhaust pulses don't collapse into a pure note.
      for (let i = 0; i < 32; i++) {
        const t = i / 32 + random() * 0.0015,
          g = [1, 0.82, 0.94, 0.86][i % 4] + random() * 0.07
        tone(t, 63, 0.016, g, 22)
        tone(t, 123, 0.011, g * 0.28, 43)
        noise(t, 56, 520, 0.012, 1.6 * g)
        noise(t + 0.011, 460, 2300, 0.004, 0.23 * g)
      }
      break
    case 'gravel':
      for (let i = 0; i < 92; i++) {
        const t = random() * 1.5
        noise(t, 115, 1800, 0.041, 0.46, 0.006)
        noise(t, 1100, 7600, 0.005, 0.6 * random())
        tone(t, 150 + random() * 230, 0.009, 0.15 * random(), 55)
      }
      break
    case 'rotor':
      for (let i = 0; i < 10; i++) {
        const t = i / 10,
          g = i % 2 ? 0.72 : 1
        noise(t, 48, 420, 0.039, g * 2, 0.01)
        noise(t + 0.008, 500, 3300, 0.029, 0.3 * g, 0.01)
        tone(t, 49, 0.027, 0.6 * g, 48, 0.006)
        tone(t, 1120, 0.064, 0.032, 0, 0.023)
      }
      break
    case 'workshop':
      for (const t of [0, 0.62, 1.06]) {
        noise(t, 900, 8500, 0.099, 0.52, 0.012)
        for (let j = 0; j < 6; j++) clang(t + j * 0.031, 0.3 + random() * 0.17, 1.3 + random() * 0.14)
      }
      break
    case 'shoot':
    case 'tankShoot': {
      const heavy = name === 'tankShoot'
      noise(0, 460, 9200, 0.012, 1.75, 0.0003)
      noise(0.003, 60, heavy ? 960 : 1940, heavy ? 0.092 : 0.048, 2.5)
      tone(0.001, heavy ? 49 : 96, heavy ? 0.112 : 0.054, 0.91, heavy ? 108 : 154)
      tone(0.006, heavy ? 95 : 177, 0.042, 0.34, 80)
      clang(heavy ? 0.16 : 0.072, 0.21, heavy ? 0.68 : 1.34)
      // Staggered, muffled reports reflected off nearby buildings.
      for (const [t, g] of [
        [0.069, 0.46],
        [0.126, 0.31],
        [0.19, 0.19],
      ])
        noise(t, 110, 1700, heavy ? 0.15 : 0.071, g, 0.009)
      break
    }
    case 'tankLanding':
      tone(0, 39, 0.125, 0.84, 60, 0.009)
      noise(0, 50, 720, 0.13, 2, 0.01)
      for (const t of [0.025, 0.092, 0.17, 0.26]) clang(t, 0.54 - t, 0.55)
      break
    case 'tankHit':
      clang(0, 1, 0.88)
      tone(0, 83, 0.084, 0.72, 65)
      noise(0, 200, 960, 0.059, 1.4)
      clang(0.046, 0.39, 1.3)
      break
    case 'ricochet':
      clang(0, 0.63, 1.75)
      tone(0.003, 780, 0.063, 0.39, 1430)
      break
    case 'debris':
      noise(0, 95, 2100, 0.036, 1.62)
      for (let i = 0; i < 10; i++) noise(random() * 0.15, 430, 7400, 0.013, 0.38)
      break
    case 'explosion':
    case 'death': {
      const close = name === 'death'
      noise(0, 250, 7600, 0.036, 1.46)
      tone(0.004, close ? 36 : 46, 0.18, 0.82, 121, 0.006)
      noise(0.006, 28, 480, 0.28, 3.8, 0.012)
      noise(0.035, 130, 1880, 0.19, 1.12, 0.026)
      noise(0.18, 55, 350, 0.31, 1.35, 0.078)
      for (let i = 0; i < 16; i++) {
        const t = 0.11 + random() * 0.84
        if (i % 3 === 0) clang(t, 0.29 * (1 - t), 0.7 + random())
        else noise(t, 380, 6400, 0.023, 0.46 * (1 - t))
      }
      if (close) tone(0.14, 1920, 0.45, 0.065, 12, 0.1)
      break
    }
    case 'armorPickup':
    case 'repairPickup':
      clang(0, 0.64, 0.64)
      clang(0.083, 0.44, 0.84)
      radio(name === 'armorPickup' ? [440, 554, 740] : [554, 740])
      break
    case 'waveSecured':
      radio([392, 523])
      break
    case 'victory':
      // Rising brass over a short snare roll, resolving on a sustained chord.
      for (let i = 0; i < 7; i++) noise(i * 0.058, 480, 6200, 0.045, 0.09 + i * 0.028)
      for (const [t, hz, length] of [
        [0, 294, 0.16],
        [0.23, 370, 0.16],
        [0.46, 440, 0.16],
        [0.69, 587, 0.27],
        [1.14, 494, 0.16],
        [1.38, 587, 0.56],
      ]) {
        tone(t, hz, length, 0.37, 0, 0.026)
        tone(t, hz * 2.003, length * 0.83, 0.21, 0, 0.019)
        tone(t, hz * 3, length * 0.72, 0.09, 0, 0.016)
        tone(t, hz * 0.5, length, 0.25, 0, 0.024)
      }
      for (const hz of [147, 370, 440]) tone(1.38, hz, 0.53, 0.26, 0, 0.039)
      noise(1.38, 2000, 9000, 0.42, 0.23)
      break
    case 'departure':
      for (const t of [0, 0.67]) {
        for (const f of [147, 185, 220]) {
          tone(t, f, 0.44, 0.29, 0, 0.085)
          tone(t, 2 * f, 0.31, 0.09, 0, 0.11)
        }
        noise(t, 210, 1650, 0.27, 0.23, 0.055)
      }
      break
  }
  let peak = 0.001
  for (let i = 0; i < data.length; i++) {
    const envelope = looping ? 1 : Math.min(1, (data.length - i - 1) / (0.04 * rate))
    data[i] = Math.tanh(data[i]) * envelope
    peak = Math.max(peak, Math.abs(data[i]))
  }
  for (let i = 0; i < data.length; i++) data[i] *= 0.9 / peak
  return data
}

// One shift up and a lower downshift threshold avoid flutter on rough roads.
export function motorSettings(speed: number, throttle: number, high: boolean) {
  const v = Math.min(170, Math.abs(speed))
  const gear = v > (high ? 67 : 83)
  const load = Math.max(0, Math.min(1, Math.abs(throttle)))
  return {
    high: gear,
    rate: 0.86 + v * (gear ? 0.0105 : 0.018) + 0.24 * load,
    volume: 0.071 + 0.038 * load + 0.00018 * v,
  }
}
