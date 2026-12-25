// A film camera heard over the rotors: the mirror slaps up, the shutter
// closes behind it, then a small motor winds on to the next frame.
export const shutterSeconds = 0.36

export function shutterSample(rate: number, random = Math.random) {
  const out = new Float32Array(Math.ceil(shutterSeconds * rate))
  // Two one-pole filters leave a dry mechanical band of noise.
  function noise(low: number, high: number) {
    const a = 1 - Math.exp(-2 * Math.PI * low / rate), b = 1 - Math.exp(-2 * Math.PI * high / rate)
    let slow = 0, fast = 0
    return () => {
      const v = random() * 2 - 1
      fast += b * (v - fast)
      slow += a * (fast - slow)
      return fast - slow
    }
  }
  function strike(at: number, level: number, body: number, low: number, high: number, decay: number) {
    const hiss = noise(low, high), start = Math.floor(at * rate)
    for (let i = 0; i < 0.06 * rate && start + i < out.length; i++) {
      const t = i / rate
      out[start + i] += level * (hiss() * Math.exp(-t / decay) +
        0.35 * Math.sin(2 * Math.PI * body * t) * Math.exp(-t / 0.011)) * Math.min(1, t / 0.0004)
    }
  }
  strike(0, 0.34, 210, 900, 7200, 0.0065)
  strike(0.012, 0.16, 340, 1800, 9000, 0.003)
  strike(0.062, 0.27, 260, 1300, 8200, 0.005)
  // The winder is a run of tiny gear teeth, not a held note.
  const gears = noise(700, 3600), wind = 0.1, end = 0.335
  for (let i = Math.floor(wind * rate); i < end * rate; i++) {
    const t = i / rate - wind, length = end - wind
    const tooth = (t * (88 + 34 * Math.min(1, t / 0.05))) % 1
    out[i] += 0.085 * gears() * (0.25 + Math.exp(-5 * tooth)) *
      Math.min(1, t / 0.02) * Math.min(1, (length - t) / 0.025)
  }
  strike(0.33, 0.09, 420, 1600, 7000, 0.003)
  return out
}
