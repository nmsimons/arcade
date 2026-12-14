import { synthesizeSounds } from './soundSynthesis.ts'

// The game's sound samples, made off the main thread (sound.ts JumpingSoundSession): the same recipes and the same
// seeded noise as making them there, so the same samples, moved back without a copy.
self.onmessage = (event: MessageEvent<{ rate: number }>) => {
  try {
    const samples = synthesizeSounds(event.data.rate)
    const buffers = new Set<ArrayBuffer>([samples.noise.buffer as ArrayBuffer, samples.ambientNoise.buffer as ArrayBuffer])
    for (const data of Object.values(samples.cues)) buffers.add(data.buffer as ArrayBuffer)
    self.postMessage({ samples }, { transfer: [...buffers] })
  } catch { self.postMessage({ error: 'Could not make the sound samples.' }) }
}
