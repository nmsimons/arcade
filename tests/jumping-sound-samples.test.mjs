import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { soundSteps, synthesizeSounds } from '../src/games/jumping/soundSynthesis.ts'
import * as sound from '../src/games/jumping/sound.ts'

test('sound synthesis imports nothing of the game but types, so its worker stays small', () => {
  // soundSamples.worker.ts bundles soundSynthesis.ts and whatever it imports: a value import of the game (sound.ts
  // imports ambience.ts, and with it gravity, goals and geometry) made the worker 99 kB rather than 9.
  const source = readFileSync(new URL('../src/games/jumping/soundSynthesis.ts', import.meta.url), 'utf8')
  const imports = source.match(/^import .*$/gm) ?? []
  assert.deepEqual(imports.filter(line => !line.startsWith('import type ')), [])
  const worker = readFileSync(new URL('../src/games/jumping/soundSamples.worker.ts', import.meta.url), 'utf8')
  assert.deepEqual(worker.match(/^import .*$/gm), [`import { synthesizeSounds } from './soundSynthesis.ts'`])
})

test('the player makes its samples with the same recipes the worker uses, step by step or all at once', () => {
  assert.equal(sound.synthesizeSounds, synthesizeSounds)
  const rate = 8000, whole = synthesizeSounds(rate), steps = soundSteps(rate)
  let step = steps.next(), slices = 0
  for (; !step.done; step = steps.next()) slices++
  assert.ok(slices > 10, 'made in slices small enough for idle time')
  assert.equal(step.value.rate, rate)
  assert.deepEqual(step.value.noise, whole.noise)
  assert.deepEqual(Object.keys(step.value.cues).sort(), Object.keys(whole.cues).sort())
  for (const [kind, data] of Object.entries(whole.cues)) assert.deepEqual(step.value.cues[kind], data, kind)
})
