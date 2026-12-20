import { randomStream } from './valley.ts'

// Four strokes over two revolutions. The two exhaust banks have unequal
// pipe lengths. Add each ignition into a circular buffer so its pressure
// wave and tail continue through the loop seam. No synthesis per frame.
export function combustion(rate: number, loaded: boolean) {
  const rpm = loaded ? 2400 : 1200
  const cycles = rpm / 40
  const samples = new Float32Array(rate * 3)
  const rand = randomStream(loaded ? 5482 : 290)
  const banks = [1, -1, 1, 1, -1, 1, -1, -1]
  // Bake a small family of pressure waves once. Per firing only
  // vary arrival, amplitude and the turbulent component of the tail.
  const length = Math.round(0.046 * rate)
  const decay = Float32Array.from(
    { length },
    (_, k) => Math.exp((-116 * k) / rate) * Math.min(1, (k * 2600) / rate),
  )
  const pulses = Array.from({ length: 12 }, (_, i) => {
    const body = (loaded ? 128 : 82) * (0.94 + i * 0.011)
    const pipe = (i % 2 ? 278 : 199) * (0.93 + i * 0.013)
    return Float32Array.from({ length }, (_, k) => {
      const t = k / rate
      const pressure = Math.sin(2 * Math.PI * body * t) * Math.exp(-t * 83)
      const valve = Math.sin(2 * Math.PI * pipe * t) * Math.exp(-t * 136)
      return (pressure + 0.76 * valve) * Math.min(1, t * 2600)
    })
  })
  const midRate = 1 - Math.exp(-6050 / rate),
    lowRate = 1 - Math.exp(-1400 / rate)
  let wander = 0
  for (let i = 0; i < cycles * 8; i++) {
    const side = banks[i % 8]
    wander = 0.91 * wander + 0.045 * (rand() - 0.5)
    const spacing = samples.length / (cycles * 8)
    const delay = side < 0 ? 0.21 : 0
    const start = Math.round(spacing * (i + delay + wander + 0.06 * rand() + 0.1))
    const force = (side > 0 ? 1 : 0.56) * (0.84 + 0.31 * rand())
    const pulse = pulses[Math.floor(rand() * 6) * 2 + Number(side < 0)]
    let low = 0,
      mid = 0
    for (let k = 0; k < length; k++) {
      mid += (rand() * 2 - 1 - mid) * midRate
      low += (mid - low) * lowRate
      const rush = (low * 1.32 + (mid - low) * (loaded ? 0.52 : 0.38)) * decay[k]
      samples[(start + k) % samples.length] += force * (pulse[k] + rush)
    }
  }
  let mean = 0
  for (const v of samples) mean += v / samples.length
  for (let i = 0; i < samples.length; i++) samples[i] = Math.tanh((samples[i] - mean) * 1.15)
  return samples
}

// Traffic shares a synthetic idle. If the pickup's V8 recording is
// unavailable, add the second register for its intake under load.
export function motors(ctx: BaseAudioContext) {
  function bake(loaded: boolean) {
    const rate = Math.min(22050, ctx.sampleRate)
    const data = combustion(rate, loaded)
    const buffer = ctx.createBuffer(1, data.length, rate)
    buffer.copyToChannel(data, 0)
    return buffer
  }
  let low: AudioBuffer | undefined, high: AudioBuffer | undefined
  let serial = 0
  return (output: AudioNode, traffic = false) => {
    low ??= bake(false)
    if (!traffic) high ??= bake(true)
    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.Q.value = -1
    tone.connect(output)
    function loop(buffer: AudioBuffer) {
      const source = ctx.createBufferSource(),
        level = ctx.createGain()
      level.gain.value = 0
      source.buffer = buffer
      source.loop = true
      source.connect(level).connect(tone)
      source.start(0, (++serial * 0.571) % 2.9)
      return { rate: source.playbackRate, gain: level.gain }
    }
    const crank = loop(low),
      exhaust = traffic ? undefined : loop(high!)
    let started = false
    return (t: number, rpm: number, load: number, gain: number) => {
      const glide = started ? 0.093 : 0.003
      started = true
      const open = Math.max(0, Math.min(1, (rpm - 1130) / 1330))
      crank.rate.setTargetAtTime(rpm / 1200, t, glide)
      crank.gain.setTargetAtTime(gain * (exhaust ? 1 - 0.76 * open : 1), t, 0.05)
      if (exhaust) {
        exhaust.rate.setTargetAtTime(rpm / 2400, t, glide)
        exhaust.gain.setTargetAtTime(gain * open * (0.73 + 0.36 * load), t, 0.044)
      }
      tone.frequency.setTargetAtTime((traffic ? 310 : 430) + load * 510 + rpm * 0.098, t, 0.065)
    }
  }
}
