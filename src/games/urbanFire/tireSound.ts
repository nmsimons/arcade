export type TireSoundSettings = {
  pitch: number
  rasp: number
  modulation: number
  modulationRate: number
  hiss: number
  brightness: number
  resonance: number
  volume: number
}

export const TIRE_SOUND: Readonly<TireSoundSettings> = {
  pitch: 875,
  rasp: 1.3,
  modulation: 365,
  modulationRate: 26,
  hiss: 1.48,
  brightness: 1120,
  resonance: 0.64,
  volume: 100,
}

/** Two contact patches slip and catch at slightly different rates. Excite
 * each resonance with short, unrelated bursts so it breaks up as grip
 * changes. Keep the independent road-noise channel for softer scrubs. */
export function fillTireSound(
  tone: Float32Array,
  noiseBed: Float32Array,
  rate: number,
  p: TireSoundSettings = TIRE_SOUND,
) {
  let seed = 7391
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
  const smooth = 1 - Math.exp(-1 / (rate * 0.016))
  const spread = Math.min(1, p.modulation / 160)
  function patch(hz: number, bandwidth: number) {
    const decay = Math.exp((-Math.PI * bandwidth) / rate)
    const energy = Math.sqrt(1 - decay * decay)
    let remaining = 0,
      target = 0,
      drift = 0,
      phase = 0,
      x = 0,
      y = 0,
      u = 0,
      v = 0
    return () => {
      if (remaining-- <= 0) {
        target = random() * p.modulation
        remaining = Math.max(1, Math.round(rate / (p.modulationRate * (1 + random() * 0.55))))
      }
      drift += (target - drift) * smooth
      // Independent quadrature noise gives the tire a band of frequencies
      // centered on its changing contact pitch, without a sustained whistle.
      x = decay * x + energy * random()
      y = decay * y + energy * random()
      // A second pole smooths the high-frequency edges of each burst.
      u += (x - u) * (1 - decay)
      v += (y - v) * (1 - decay)
      phase += (Math.max(50, hz + drift) * 2 * Math.PI) / rate
      return (1 - spread + spread * u * 1.42) * Math.sin(phase) + spread * v * 1.42 * Math.cos(phase)
    }
  }
  const left = patch(p.pitch, 58),
    right = patch(p.pitch * (1 + 0.11 * spread), 92)
  for (let i = 0; i < tone.length; i++) {
    const a = left(),
      b = right()
    const rubber = a * 0.65 + b * 0.45
    const seam = Math.min(1, i / (rate * 0.008), (tone.length - 1 - i) / (rate * 0.008))
    tone[i] = Math.tanh(rubber * p.rasp) * 0.5 * seam
    noiseBed[i] = random() * 0.5 * seam
  }
}
