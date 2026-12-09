import test from 'node:test'
import assert from 'node:assert/strict'
import { BEATS_PER_BAR, PHRASE_BARS, SCALES, SCALE_NAMES, chordAt, composeBar } from '../src/games/jumping/music/musicTheory.ts'
import { readFileSync, readdirSync } from 'node:fs'
import { DEFAULT_PRESET, composition, readPreset } from '../src/games/jumping/music/musicPreset.ts'

// The music lab's synth (docs/jumping-music.md): what it composes is a pure function of the preset and the bar,
// so a mix change or a level change never alters the piece, only what is heard of it.
/** Compositions to test with: the default, and in other keys and scales. */
const PIECES = [DEFAULT_PRESET, { ...DEFAULT_PRESET, seed: 7, root: 50, scale: 'phrygian', chordBars: 4 }, { ...DEFAULT_PRESET, seed: 41, root: 53, scale: 'lydian' }]
const piece = (preset = { ...DEFAULT_PRESET, seed: 7, root: 57, scale: 'dorian' }) => composition(preset)
const libraryFiles = kind => readdirSync(new URL(`../public/music/${kind}/`, import.meta.url)).map(file => JSON.parse(readFileSync(new URL(`../public/music/${kind}/${file}`, import.meta.url), 'utf8')))

test('the same preset and bar always compose the same notes, and another seed a different piece', () => {
  const c = piece()
  for (let bar = 0; bar < 32; bar++) assert.deepEqual(composeBar(c, bar), composeBar(c, bar))
  const bars = c => Array.from({ length: 32 }, (_, bar) => composeBar(c, bar))
  assert.notDeepEqual(bars(c), bars({ ...c, seed: c.seed + 1 }))
})

test('every note is in the key and scale, and every event falls inside its bar', () => {
  for (const scale of SCALE_NAMES) for (const preset of PIECES) {
    const c = { ...piece(preset), scale, pulse: { octave: -1, density: .8 }, bells: { octave: 1, density: 1 } }
    for (let bar = 0; bar < 24; bar++) for (const event of composeBar(c, bar)) {
      assert.ok(event.beat >= 0 && event.beat < BEATS_PER_BAR, `${event.part} at beat ${event.beat}`)
      for (const note of event.notes) assert.ok(SCALES[scale].includes(((note - c.root) % 12 + 12) % 12), `${note} is not in ${scale} on ${c.root}`)
    }
  }
})

test('chords change every chordBars bars, each phrase starts on the tonic, and each progression is played twice', () => {
  const c = { ...piece(), chordBars: 2 }
  const degrees = Array.from({ length: 32 }, (_, bar) => chordAt(c, bar))
  for (const [bar, chord] of degrees.entries()) assert.equal(chord.starts, bar % 2 === 0)
  const chords = degrees.filter(d => d.starts).map(d => d.degree)
  for (let i = 0; i < chords.length; i += 4) assert.equal(chords[i], 0, `phrase at chord ${i} starts on ${chords[i]}`)
  assert.deepEqual(chords.slice(0, 4), chords.slice(4, 8))
  // The pad sounds each chord once, held for its bars.
  const pads = Array.from({ length: 8 }, (_, bar) => composeBar(c, bar).filter(e => e.part === 'pad'))
  assert.deepEqual(pads.map(p => p.length), [1, 0, 1, 0, 1, 0, 1, 0])
  assert.equal(pads[0][0].beats, 2 * BEATS_PER_BAR)
})

test('the pulse keeps its pattern for a phrase; no density means no pulse or bells', () => {
  const c = { ...piece(), pulse: { octave: -1, density: .4 } }
  const rhythm = bar => composeBar(c, bar).filter(e => e.part === 'pulse').map(e => e.beat)
  for (let bar = 1; bar < PHRASE_BARS; bar++) assert.deepEqual(rhythm(bar), rhythm(0))
  assert.ok(rhythm(0).includes(0), 'the pulse always plays the downbeat')
  const silent = { ...c, pulse: { octave: -1, density: 0 }, bells: { octave: 1, density: 0 } }
  for (let bar = 0; bar < 16; bar++) assert.deepEqual(composeBar(silent, bar).filter(e => e.part !== 'pad'), [])
})

test('reading a preset fills in what is missing, clamps what is out of range and rejects unknown choices', () => {
  assert.deepEqual(readPreset({}), DEFAULT_PRESET)
  assert.deepEqual(readPreset('not a preset'), DEFAULT_PRESET)
  const read = readPreset({ name: '  Cave  ', tempo: 500, root: 3, scale: 'bebop', chordBars: 2.6, delay: { beats: .3, feedback: 2 },
    parts: { drone: { level: -1, octave: 1.7 }, pulse: { wave: 'noise', decay: 9 } } })
  assert.equal(read.name, 'Cave'); assert.equal(read.tempo, 140); assert.equal(read.root, 48); assert.equal(read.scale, DEFAULT_PRESET.scale)
  assert.equal(read.chordBars, 3); assert.equal(read.delay.beats, DEFAULT_PRESET.delay.beats); assert.equal(read.delay.feedback, .9)
  assert.equal(read.parts.drone.level, 0); assert.equal(read.parts.drone.octave, 2)
  assert.equal(read.parts.pulse.wave, DEFAULT_PRESET.parts.pulse.wave); assert.equal(read.parts.pulse.decay, 1.5)
  assert.deepEqual(read.parts.pad, DEFAULT_PRESET.parts.pad)
})

test('the default preset is complete and in range, and survives a JSON round trip', () => {
  assert.deepEqual(readPreset(DEFAULT_PRESET), DEFAULT_PRESET)
  assert.deepEqual(readPreset(JSON.parse(JSON.stringify(DEFAULT_PRESET))), DEFAULT_PRESET)
})

test('each clip loops on its own length: a note plays in every pass of its loop, at its beat in the bar', async () => {
  const { clipEvents } = await import('../src/games/jumping/music/musicSequence.ts')
  const track = { loopBars: 2, notes: [{ pitch: 60, start: 4, length: 2, velocity: .5 }, { pitch: 64, start: 20, length: 8, velocity: 1 }, { pitch: 67, start: 40, length: 4, velocity: 1 }] }
  const bars = Array.from({ length: 6 }, (_, bar) => clipEvents(track, bar))
  for (const bar of [0, 2, 4]) assert.deepEqual(bars[bar], [{ pitch: 60, beat: 1, beats: .5, velocity: .5 }])
  for (const bar of [1, 3, 5]) assert.deepEqual(bars[bar], [{ pitch: 64, beat: 1, beats: 2, velocity: 1 }])
  // The note past the two-bar loop's end is kept but never plays; lengthening the loop brings it in.
  assert.ok(bars.flat().every(e => e.pitch !== 67))
  assert.deepEqual(clipEvents({ ...track, loopBars: 4 }, 2), [{ pitch: 67, beat: 2, beats: 1, velocity: 1 }])
})

test('presets get eight tracks by default, and track notes are cleaned up when read', () => {
  assert.equal(DEFAULT_PRESET.tracks.length, 8)
  assert.equal(readPreset({}).tracks.length, 8)
  assert.equal(new Set(DEFAULT_PRESET.tracks.map(t => t.name)).size, 8)
  const read = readPreset({ tracks: [{ name: 'Beat', instrument: 'drums', loopBars: 3, notes: [
    { pitch: 36.4, start: 9, length: 0, velocity: 3 }, { pitch: 300, start: -4 }, { start: 2 }, 'nonsense', { pitch: 38, start: 2, length: 1 },
  ] }] }).tracks
  assert.equal(read.length, 1)
  assert.equal(read[0].instrument, 'drums'); assert.equal(read[0].loopBars, DEFAULT_PRESET.tracks[0].loopBars)
  assert.equal(readPreset({ tracks: [{ loopBars: 32 }] }).tracks[0].loopBars, 32, 'a clip may loop over 32 bars')
  assert.equal(read[0].release, .5, 'a track that changes instrument takes that instrument’s envelope')
  assert.deepEqual(read[0].notes, [
    { pitch: 38, start: 2, length: 1, velocity: .8 }, { pitch: 36, start: 9, length: 1, velocity: 1 }, { pitch: 127, start: 0, length: 4, velocity: .8 },
  ].sort((a, b) => a.start - b.start || a.pitch - b.pitch))
  assert.equal(readPreset({ tracks: Array.from({ length: 40 }, () => ({})) }).tracks.length, 16)
})

test('synth patches read complete and in range, and synth tracks always carry a patch', async () => {
  const { DEFAULT_PATCH, readPatch } = await import('../src/games/jumping/music/musicPatch.ts')
  const synths = libraryFiles('patches').filter(p => p.instrument === 'synth')
  assert.ok(synths.length >= 8)
  for (const { name, synth } of synths) assert.deepEqual(readPatch(synth), synth, name)
  assert.deepEqual(readPatch({}), DEFAULT_PATCH)
  const wild = readPatch({ oscillators: [{ wave: 'pulse', octave: 7, detune: -90, level: 2 }], resonance: 4, envAmount: -20, mono: 'yes', ampEnv: { attack: 0, sustain: -1 }, lfos: [{ rate: 100, shape: 'zigzag', sync: 3 }], matrix: [] })
  assert.deepEqual(wild.oscillators[0], { wave: DEFAULT_PATCH.oscillators[0].wave, octave: 2, detune: -50, level: 1 })
  assert.deepEqual(wild.oscillators[1], DEFAULT_PATCH.oscillators[1])
  assert.equal(wild.resonance, 1); assert.equal(wild.envAmount, -6); assert.equal(wild.mono, DEFAULT_PATCH.mono)
  assert.equal(wild.ampEnv.attack, .001); assert.equal(wild.ampEnv.sustain, 0)
  assert.deepEqual(wild.lfos[0], { ...DEFAULT_PATCH.lfos[0], rate: 20 })
  const [synth, keys] = readPreset({ tracks: [{ instrument: 'synth' }, { instrument: 'keys' }] }).tracks
  assert.deepEqual(synth.synth, DEFAULT_PATCH)
  assert.equal(keys.synth, undefined)
})

test('FM patches read complete and in range, FM tracks always carry one, and feedback 0 is a pure sine', async () => {
  const { DEFAULT_FM_PATCH, FM_ALGORITHMS, feedbackHarmonics, readFmPatch } = await import('../src/games/jumping/music/musicFm.ts')
  const fms = libraryFiles('patches').filter(p => p.instrument === 'fm')
  assert.ok(fms.length >= 15)
  for (const { name, fm } of fms) assert.deepEqual(readFmPatch(fm), fm, name)
  assert.deepEqual(readFmPatch({}), DEFAULT_FM_PATCH)
  const wild = readFmPatch({ algorithm: 12, operators: [{ ratio: 40, detune: 90, level: -1, velocity: 3, env: { attack: 0, sustain: 2 } }], feedback: 5, chorus: -4, lfo: { shape: 'zigzag', sync: 3, pitch: 500 } })
  assert.equal(wild.algorithm, FM_ALGORITHMS.length); assert.equal(wild.feedback, 1); assert.equal(wild.chorus, 0)
  assert.deepEqual(wild.operators[0], { ratio: 16, detune: 50, level: 0, velocity: 1, env: { ...DEFAULT_FM_PATCH.operators[0].env, attack: .001, sustain: 1 } })
  assert.deepEqual(wild.operators[1], DEFAULT_FM_PATCH.operators[1])
  assert.deepEqual(wild.lfo, { ...DEFAULT_FM_PATCH.lfo, pitch: 100 })
  for (const a of FM_ALGORITHMS) {
    assert.ok(a.carriers.length && a.modulates.every(([from, to]) => from > to && !a.carriers.includes(from) && a.carriers.concat(a.modulates.map(([f]) => f)).includes(to)), a.label)
  }
  const pure = feedbackHarmonics(0)
  assert.ok(Math.abs(pure.imag[1] - 1) < 1e-6 && [...pure.real, ...pure.imag.slice(2)].every(v => Math.abs(v) < 1e-6))
  const buzzing = feedbackHarmonics(1)
  assert.ok(Math.hypot(buzzing.real[2], buzzing.imag[2]) > .2, 'strong feedback adds harmonics')
  const [fm, synth] = readPreset({ tracks: [{ instrument: 'fm' }, { instrument: 'synth' }] }).tracks
  assert.deepEqual(fm.fm, DEFAULT_FM_PATCH); assert.equal(synth.fm, undefined)
})

test('the modulation matrix keeps up to eight valid routes, and a patch from before it becomes LFO 1 and its routes', async () => {
  const { readPatch, MAX_ROUTES } = await import('../src/games/jumping/music/musicPatch.ts')
  const routes = readPatch({ matrix: [
    { source: 'lfo2', destination: 'cutoff', amount: 3 }, { source: 'nowhere', destination: 'pitch', amount: .5 }, { source: 'velocity', destination: 'teleport', amount: .5 },
    ...Array.from({ length: 12 }, () => ({ source: 'modEnv', destination: 'amp', amount: -.25 })),
  ] }).matrix
  assert.deepEqual(routes[0], { source: 'lfo2', destination: 'cutoff', amount: 1 })
  assert.ok(routes.length <= MAX_ROUTES && routes.slice(1).every(r => r.source === 'modEnv' && r.amount === -.25))
  assert.deepEqual(readPatch({ matrix: [] }).matrix, [])
  const old = readPatch({ lfo: { rate: 6, pitch: 24, filter: .5 } })
  assert.deepEqual(old.lfos[0], { shape: 'sine', rate: 6, sync: 0 })
  assert.deepEqual(old.matrix, [{ source: 'lfo1', destination: 'pitch', amount: .02 }, { source: 'lfo1', destination: 'cutoff', amount: .1 }])
})

test('automation lanes are a line through their points that holds before the first and after the last', async () => {
  const { automationValue } = await import('../src/games/jumping/music/musicSequence.ts')
  const points = [{ step: 4, value: .2 }, { step: 8, value: 1 }, { step: 8, value: 0 }, { step: 12, value: .5 }]
  assert.equal(automationValue(undefined, 3), null); assert.equal(automationValue([], 3), null)
  assert.equal(automationValue(points, 0), .2); assert.ok(Math.abs(automationValue(points, 6) - .6) < 1e-9)
  assert.equal(automationValue(points, 10), .25); assert.equal(automationValue(points, 40), .5)
  const lanes = readPreset({ tracks: [{ automation: { cutoff: [{ step: 9.6, value: 2 }, { step: 3, value: .25 }, { step: 10, value: .5 }, { value: 1 }], wobble: [{ step: 0, value: 1 }], pan: [] } }] }).tracks[0].automation
  assert.deepEqual(lanes, { cutoff: [{ step: 3, value: .25 }, { step: 10, value: .5 }] }, 'points are sorted, clamped and one to a step; the last wins')
  assert.equal(readPreset({ tracks: [{ automation: { level: [] } }] }).tracks[0].automation, undefined)
})
