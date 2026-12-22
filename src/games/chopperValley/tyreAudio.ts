import type { Flight } from './flight.ts'
import { randomStream } from './valley.ts'

// Overlap short, slightly detuned resonances so the rubber catches and
// releases unevenly. Wrap each tail around the end of the recording.
function rubber(data: Float32Array, rate: number, rand: () => number) {
  for (let start = 0; start < data.length; start += Math.round(rate * (0.013 + 0.02 * rand()))) {
    const hz = (rand() < 0.78 ? 945 : 1050) + 40 * (rand() - 0.5)
    const bend = 68 * (rand() - 0.5)
    const length = Math.round(rate * (0.076 + 0.054 * rand()))
    for (let i = 0; i < length; i++) {
      const u = i / length
      const phase = (2 * Math.PI * i * (hz + bend * u)) / rate
      const envelope = Math.sin(Math.PI * u) ** 2
      data[(start + i) % data.length] += 0.28 * envelope * (Math.sin(phase) + 0.21 * Math.sin(2 * phase))
    }
  }
}

// A scatter of chips striking the wheel arch, with a quieter second bounce.
function stones(data: Float32Array, rate: number, rand: () => number) {
  for (let n = 0; n < 112; n++) {
    const start = Math.floor(rand() * data.length)
    const bounce = Math.round(rate * (0.012 + 0.045 * rand()))
    const hz = 530 + 1830 * rand()
    const strength = 0.16 + 0.46 * rand() ** 2
    const decay = 105 + 190 * rand()
    for (let i = 0; i < rate * 0.045; i++) {
      const t = i / rate
      const ring = Math.sin(2 * Math.PI * hz * t)
      const chip = strength * Math.exp(-decay * t) * (rand() - 0.5 + 0.33 * ring)
      data[(start + i) % data.length] += chip
      data[(start + i + bounce) % data.length] += 0.36 * chip
    }
  }
}

export function tyreSounds(ctx: BaseAudioContext, output: AudioNode) {
  function loop(fill: typeof rubber, seed: number) {
    const rate = 22050
    const buffer = ctx.createBuffer(2, rate * 3, rate)
    const rand = randomStream(seed)
    for (let i = 0; i < 2; i++) fill(buffer.getChannelData(i), rate, rand)
    const source = ctx.createBufferSource(), level = ctx.createGain()
    source.buffer = buffer
    source.loop = true
    level.gain.value = 0
    source.connect(level).connect(output)
    source.start()
    return { gain: level.gain, pitch: source.playbackRate }
  }
  const squeal = loop(rubber, 481), gravel = loop(stones, 731)
  return (d: Flight['truck'], tread: number, t: number) => {
    const skid = d.tracks.skid
    const asphalt = d.paved && !d.deck
    const loose = d.paved || d.deck ? 0 : 1 - d.grass
    squeal.gain.setTargetAtTime(asphalt ? 0.075 * skid * tread : 0, t, 0.032)
    const flutter = 0.037 * Math.sin(23 * t) + 0.022 * Math.sin(39 * t)
    squeal.pitch.setTargetAtTime(0.73 + 0.13 * tread + (0.31 + flutter) * skid, t, 0.055)
    const spin = asphalt || d.deck || d.depth ? 0 : Math.min(1, Math.abs(d.wheelSlip) / 7)
    gravel.gain.setTargetAtTime(loose * tread * (0.2 + 0.1 * d.power + 0.18 * skid) + .093 * spin, t, 0.044)
    gravel.pitch.setTargetAtTime(0.52 + 0.61 * Math.max(tread, .7 * spin) + 0.2 * skid, t, 0.07)
  }
}
