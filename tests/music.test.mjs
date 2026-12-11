import test from 'node:test'
import assert from 'node:assert/strict'
import { BEATS_PER_BAR, PHRASE_BARS, SCALES, SCALE_NAMES, chordAt, composeBar } from '../src/music/musicTheory.ts'
import { readFileSync, readdirSync } from 'node:fs'
import { DEFAULT_PRESET, composition, readPreset } from '../src/music/musicPreset.ts'

// The music synth (docs/music.md): what it composes is a pure function of the preset and the bar,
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
  const { clipEvents } = await import('../src/music/musicSequence.ts')
  const clip = { bars: 2, notes: [{ pitch: 60, start: 4, length: 2, velocity: .5 }, { pitch: 64, start: 20, length: 8, velocity: 1 }, { pitch: 67, start: 40, length: 4, velocity: 1 }] }
  const bars = Array.from({ length: 6 }, (_, bar) => clipEvents(clip, bar))
  for (const bar of [0, 2, 4]) assert.deepEqual(bars[bar], [{ pitch: 60, beat: 1, beats: .5, velocity: .5 }])
  for (const bar of [1, 3, 5]) assert.deepEqual(bars[bar], [{ pitch: 64, beat: 1, beats: 2, velocity: 1 }])
  // The note past the two-bar loop's end is kept but never plays; lengthening the loop brings it in.
  assert.ok(bars.flat().every(e => e.pitch !== 67))
  assert.deepEqual(clipEvents({ ...clip, bars: 4 }, 2), [{ pitch: 67, beat: 2, beats: 1, velocity: 1 }])
})

test('a launched clip starts at its own beginning on the next bar, and a scene launches a row', async () => {
  const { MusicEngine } = await import('../src/music/musicEngine.ts')
  const note = pitch => ({ pitch, start: 0, length: 4, velocity: .8 })
  const song = readPreset({ tempo: 120, tracks: [
    { name: 'A', clips: [{ bars: 1, notes: [note(60)] }, { bars: 2, notes: [note(62), { ...note(64), start: 16 }] }] },
    { name: 'B', clips: [null, { bars: 1, notes: [note(48)] }] },
  ] })
  const ctx = audioStub(), engine = new MusicEngine(ctx, song)
  engine.start(0, 0)
  const states = () => engine.clipStates().map(s => [s.slot, s.queued])
  assert.deepEqual(states(), [[0, undefined], [null, undefined]], 'the first scene plays to begin with')
  ctx.currentTime = .5; engine.tick(.6)
  engine.launchScene(1)
  assert.deepEqual(states(), [[0, 1], [null, 1]], 'a scene launch waits for the next bar')
  ctx.currentTime = 2.1; engine.tick(2.3)
  const now = engine.clipStates()
  assert.deepEqual(now.map(s => s.slot), [1, 1])
  assert.ok(Math.abs(now[0].step - .8) < 1e-6, 'the launched clip starts from its own first step')
  engine.launch(1, null)
  ctx.currentTime = 4.1; engine.tick(4.3)
  assert.deepEqual(states(), [[1, undefined], [null, undefined]])
  assert.ok(Math.abs(engine.clipStates()[0].step - 16.8) < 1e-6, 'a two-bar clip goes on into its second bar')
})

test('the arrangement: regions loop their clips from an offset, placing one cuts back or splits what it covers, and a take records the grid', async () => {
  const { clearSpan, place, recordTake, regionAt, arrangementEnd } = await import('../src/music/musicArrangement.ts')
  const clip = { bars: 2, notes: [] }, region = (start, bars, offset) => ({ start, bars, ...(offset ? { offset } : {}), clip })
  assert.deepEqual(regionAt([region(2, 4, 1)], 3), { region: region(2, 4, 1), index: 0, into: 2 })
  assert.equal(regionAt([region(2, 4)], 6), null, 'a region ends before its last bar plus one')
  assert.deepEqual(clearSpan([region(0, 8)], 3, 5), [region(0, 3), region(5, 3, 1)], 'clearing the middle splits a region, the rest playing on from where it was')
  assert.deepEqual(place([region(0, 4), region(6, 4)], { ...region(3, 4), offset: 5 }), [region(0, 3), region(3, 4, 1), region(7, 3, 1)])
  assert.equal(arrangementEnd([{ arrangement: [region(0, 4), region(6, 4)] }, {}]), 10)
  const read = readPreset({ tracks: [{ arrangement: [region(8, 4), { start: 2, bars: 9999, offset: 3, clip }, region(4, 4), 'x'] }] }).tracks[0].arrangement
  assert.deepEqual(read.map(r => r.start), [2], 'regions are read in order, one overlapping or without a clip dropped')
  assert.deepEqual([read[0].bars, read[0].offset], [510, 1], 'a region stays inside the arrangement, its offset inside its loop')
  assert.equal(readPreset({ tracks: [{}] }).tracks[0].arrangement, undefined, 'a track with no arrangement has none in its file')
  const a = { bars: 1, notes: [{ pitch: 60, start: 0, length: 4, velocity: .8 }] }, b = { bars: 4, notes: [] }
  const [lane] = recordTake([{ clips: [a, b], arrangement: [region(0, 12)] }], { from: 2, to: 9, tracks: [[
    { bar: 2, slot: 1, launched: 0, arranged: false }, { bar: 5, slot: 0, launched: 5, arranged: false }, { bar: 6, slot: null, launched: 6, arranged: false }, { bar: 7, slot: null, launched: 7, arranged: true },
  ]] })
  assert.deepEqual(lane.map(r => [r.start, r.bars, r.offset ?? 0, r.clip.bars]), [[0, 2, 0, 2], [2, 3, 2, 4], [5, 1, 0, 1], [7, 5, 1, 2]],
    'the grid’s clips are written over the bars they played, from where in their loops they were; stopped bars are cleared, arranged ones kept')
})

test('a track follows the arrangement from where the transport starts, leaves it for a launch and comes back, and a recording captures the launches', async () => {
  const { MusicEngine } = await import('../src/music/musicEngine.ts')
  const { recordTake } = await import('../src/music/musicArrangement.ts')
  const note = pitch => ({ pitch, start: 0, length: 4, velocity: .8 })
  const song = readPreset({ tempo: 120, tracks: [
    { name: 'A', clips: [{ bars: 1, notes: [note(60)] }, { bars: 2, notes: [note(62)] }], arrangement: [{ start: 2, bars: 4, offset: 1, clip: { bars: 2, notes: [note(64)] } }] },
  ] })
  let ctx = audioStub(), engine = new MusicEngine(ctx, song)
  engine.start(0, 0, { bar: 3, arrangement: true })
  ctx.currentTime = .1; engine.tick(.3)
  let [state] = engine.clipStates()
  assert.deepEqual([state.arranged, state.region, state.slot], [true, 0, null])
  assert.ok(Math.abs(state.step - .8) < 1e-6, 'bar 4 is two bars into the region’s loop, which is back at its start')
  engine.launch(0, 0)
  ctx.currentTime = 2.1; engine.tick(2.3)
  ;[state] = engine.clipStates()
  assert.deepEqual([state.arranged, state.slot], [false, 0], 'a launch takes the track off the arrangement')
  engine.backToArrangement()
  assert.equal(engine.clipStates()[0].returning, true)
  ctx.currentTime = 4.1; engine.tick(4.3)
  ;[state] = engine.clipStates()
  assert.deepEqual([state.arranged, state.region, state.returning], [true, 0, false], 'and back to it on the next bar')

  ctx = audioStub(); engine = new MusicEngine(ctx, song)
  engine.start(0, 0); engine.startRecording()
  ctx.currentTime = .5; engine.tick(.7); engine.launch(0, 1)
  ctx.currentTime = 2.1; engine.tick(2.3); engine.launch(0, null)
  ctx.currentTime = 4.5; engine.tick(4.7)
  const take = engine.takeRecording()
  assert.deepEqual([take.from, take.to], [0, 3])
  assert.equal(engine.recording, false)
  const [lane] = recordTake(song.tracks, take)
  assert.deepEqual(lane.map(r => [r.start, r.bars, r.offset ?? 0, r.clip.notes[0].pitch]), [[0, 1, 0, 60], [1, 1, 0, 62], [3, 3, 0, 64]],
    'each clip is written where it played; the stopped bar clears what the arrangement had there, and the rest is kept')
})

/** Just enough of an audio context to schedule into, on a clock the test moves by hand: every node takes any call. */
function audioStub() {
  const param = () => new Proxy({ value: 0 }, { get: (t, k) => k in t ? t[k] : () => {} })
  const node = () => {
    const own = {}
    return new Proxy(own, {
      get: (t, k) => k in t ? t[k] : k === 'connect' ? next => next : typeof k === 'string' && /^(gain|frequency|detune|Q|pan|delayTime|offset|threshold|knee|ratio|attack|release|playbackRate)$/.test(k) ? (t[k] = param()) : () => {},
      set: (t, k, v) => { t[k] = v; return true },
    })
  }
  const ctx = { currentTime: 0, sampleRate: 3000, destination: node(),
    createBuffer: (channels, length, sampleRate) => { const data = Array.from({ length: channels }, () => new Float32Array(length)); return { length, sampleRate, numberOfChannels: channels, getChannelData: c => data[c] } } }
  return new Proxy(ctx, { get: (t, k) => k in t ? t[k] : node })
}

test('presets get eight tracks by default, and track notes are cleaned up when read', () => {
  assert.equal(DEFAULT_PRESET.tracks.length, 8)
  assert.equal(readPreset({}).tracks.length, 8)
  assert.equal(new Set(DEFAULT_PRESET.tracks.map(t => t.name)).size, 8)
  const read = readPreset({ tracks: [{ name: 'Beat', instrument: 'drums', loopBars: 3, notes: [
    { pitch: 36.4, start: 9, length: 0, velocity: 3 }, { pitch: 300, start: -4 }, { start: 2 }, 'nonsense', { pitch: 38, start: 2, length: 1 },
  ] }] }).tracks
  assert.equal(read.length, 1)
  assert.equal(read[0].instrument, 'drums'); assert.equal(read[0].clips.length, 1, 'a track from before clips has its notes in the first slot')
  assert.equal(read[0].clips[0].bars, 3, 'a clip may be any number of bars')
  assert.deepEqual(readPreset({ tracks: [{ clips: [{ bars: 40 }, null, 'x', { bars: 0 }, null] }] }).tracks[0].clips.map(c => c?.bars ?? null), [32, null, null, 1])
  assert.deepEqual(readPreset({ tracks: [{ loopBars: 8 }] }).tracks[0].clips, [], 'an old track without notes has no clip')
  const coloured = readPreset({ tracks: [{ color: '#A4573A', clips: [{ color: 'red' }, { color: '#2f5560' }] }] }).tracks[0]
  assert.deepEqual([coloured.color, coloured.clips[0].color, coloured.clips[1].color], ['#a4573a', undefined, '#2f5560'], 'colours are #rrggbb or none')
  assert.equal(readPreset({ tracks: [{ clips: Array.from({ length: 12 }, () => ({})) }] }).scenes, 12, 'the grid has a row for every slot')
  assert.equal(read[0].release, .5, 'a track that changes instrument takes that instrument’s envelope')
  assert.deepEqual(read[0].clips[0].notes, [
    { pitch: 38, start: 2, length: 1, velocity: .8 }, { pitch: 36, start: 9, length: 1, velocity: 1 }, { pitch: 127, start: 0, length: 4, velocity: .8 },
  ].sort((a, b) => a.start - b.start || a.pitch - b.pitch))
  assert.equal(readPreset({ tracks: Array.from({ length: 40 }, () => ({})) }).tracks.length, 16)
})

test('synth patches read complete and in range, and synth tracks always carry a patch', async () => {
  const { DEFAULT_PATCH, readPatch } = await import('../src/music/musicPatch.ts')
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
  const { DEFAULT_FM_PATCH, FM_ALGORITHMS, feedbackHarmonics, readFmPatch } = await import('../src/music/musicFm.ts')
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
  const { readPatch, MAX_ROUTES } = await import('../src/music/musicPatch.ts')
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
  const { automationValue } = await import('../src/music/musicSequence.ts')
  const points = [{ step: 4, value: .2 }, { step: 8, value: 1 }, { step: 8, value: 0 }, { step: 12, value: .5 }]
  assert.equal(automationValue(undefined, 3), null); assert.equal(automationValue([], 3), null)
  assert.equal(automationValue(points, 0), .2); assert.ok(Math.abs(automationValue(points, 6) - .6) < 1e-9)
  assert.equal(automationValue(points, 10), .25); assert.equal(automationValue(points, 40), .5)
  const lanes = readPreset({ tracks: [{ clips: [{ automation: { cutoff: [{ step: 9.6, value: 2 }, { step: 3, value: .25 }, { step: 10, value: .5 }, { value: 1 }], wobble: [{ step: 0, value: 1 }], pan: [] } }] }] }).tracks[0].clips[0].automation
  assert.deepEqual(lanes, { cutoff: [{ step: 3, value: .25 }, { step: 10, value: .5 }] }, 'points are sorted, clamped and one to a step; the last wins')
  assert.equal(readPreset({ tracks: [{ clips: [{ automation: { level: [] } }] }] }).tracks[0].clips[0].automation, undefined)
})
