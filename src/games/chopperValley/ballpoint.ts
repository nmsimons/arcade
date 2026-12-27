// The spring catches, then the button snaps back. The second contact
// is quieter. Keep just the small plastic clack heard over the phone.
export function penSample(rate: number) {
  const sample = new Float32Array(Math.ceil(rate * .16))
  function tap(at: number, amplitude: number, resonance: number) {
    const first = Math.round(rate * at)
    for (let i = first; i < sample.length; i++) {
      const t = (i - first) / rate
      const a = Math.PI * 2 * resonance * t
      sample[i] += amplitude * (Math.sin(a) + .58 * Math.sin(1.71 * a) + .37 * Math.sin(2.24 * a)) *
        Math.exp(-240 * t) * Math.min(1, t * 6000)
    }
  }
  tap(0, .083, 1660)
  tap(.007, .105, 1040)
  tap(.084, .084, 1370)
  tap(.088, .047, 1760)
  return sample
}
