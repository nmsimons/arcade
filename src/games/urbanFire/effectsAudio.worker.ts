import { durations, renderEffect, type Effect } from './effectsAudio.ts'
import { fillTireSound } from './tireSound.ts'

// Generate at menu time. Transfer each clip as it becomes ready so an
// immediate deployment can still use the first few loops.
for (const name of Object.keys(durations) as Effect[]) {
  const sample = renderEffect(name)
  self.postMessage({ name, sample }, { transfer: [sample.buffer] })
}
const tone = new Float32Array(4 * 48000)
const hiss = new Float32Array(tone.length)
fillTireSound(tone, hiss, 48000)
self.postMessage({ tone, hiss }, { transfer: [tone.buffer, hiss.buffer] })
