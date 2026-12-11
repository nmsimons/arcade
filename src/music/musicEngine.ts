// The music synth: five generative parts and any number of sequenced tracks, each through its own mixer channel,
// into a shared reverb and a ping-pong delay. Each track plays one of its clips at a time: the first scene's to begin
// with, and whichever is launched after, from the next bar. All native Web Audio nodes on the audio thread. Notes are scheduled a
// little ahead on the audio clock from what musicTheory.ts composes and musicSequence.ts reads from the clips. It
// plays into any BaseAudioContext, so it can also render to a file offline.
import { BEATS_PER_BAR, NOTE_NAMES, chordAt, chordName, composeBar, midiToHz } from './musicTheory.ts'
import type { NoteEvent } from './musicTheory.ts'
import { PART_NAMES, STEPS_PER_BAR, composition } from './musicPreset.ts'
import { CUTOFF_OCTAVES, MOD_SCALE, resonanceQ } from './musicPatch.ts'
import type { AutomationPoint, AutomationTarget, Clip, Instrument, MusicPreset, PartName, Strip, Track } from './musicPreset.ts'
import { automationValue, clipEvents, clipOffset } from './musicSequence.ts'
import { regionAt } from './musicArrangement.ts'
import type { Take, TakeChange } from './musicArrangement.ts'
import { FILTERED_INSTRUMENTS, playVoice, sweep } from './musicVoices.ts'
import type { MonoState, SynthLanes, VoiceHost } from './musicVoices.ts'

/** How far ahead notes are scheduled. A hidden page's timers slow to once a second, so it looks further ahead. */
export const LOOKAHEAD = .2, HIDDEN_LOOKAHEAD = 1.6
const UNDERWATER_CUTOFF = 650, DUCKED = .3
/** Gain into the compressor: the parts are set quiet enough to sum without clipping, then brought up together. */
const MAKEUP = 2
/** A channel's id: a generative part's name, or `track:` and the track's index. */
export type ChannelId = PartName | `track:${number}`
export const trackId = (index: number): ChannelId => `track:${index}`
/** Each instrument's level on a track, so all of them sit near -20 dBFS on their own at a track's default level and
 * near the generative parts: measured from offline renders of a bar of notes (docs/jumping-music.md). */
const TRACK_TRIM: Record<Instrument, number> = { synth: .75, fm: 1, keys: .65, pad: .85, pluck: 1.3, bass: .5, lead: 1.1, bell: .8, drums: .6 }

interface Channel { input: GainNode; filter: BiquadFilterNode; level: GainNode; mute: GainNode; pan: StereoPannerNode; reverb: GainNode; delay: GainNode }
interface Drone { saws: OscillatorNode[]; fifth: OscillatorNode; sub: OscillatorNode; depth: GainNode; fade: GainNode }
interface Texture { depth: GainNode; fade: GainNode }
/** What a track plays from a bar on: a clip launched from its slot (null: the track stops), or (`arranged`) the
 * arrangement. */
interface Launch { slot: number | null; bar: number; arranged?: boolean }
/** A track's launches: the one playing, one waiting for its bar, and the one before, which the page may still be
 * hearing while notes are scheduled ahead. */
interface Launches { before: Launch | null; now: Launch; next: Launch | null }
/** Where a track is now: the slot it plays (null: none), its sixteenth-note step in the clip it plays, and a launch
 * waiting for the next bar (undefined: none; null: the track will stop). `arranged`: it follows the arrangement, now
 * in `region` (null: a gap); `returning`: it goes back to the arrangement on the next bar. */
export interface ClipState { slot: number | null; step: number; queued: number | null | undefined; arranged: boolean; region: number | null; returning: boolean }
/** Where the transport starts: from `bar`, every track following the arrangement or (by default) playing what it
 * played when it stopped. */
export interface StartOptions { bar?: number; arrangement?: boolean }

/** A stereo impulse response: decaying noise that darkens as it fades, `seconds` long. */
function impulse(ctx: BaseAudioContext, seconds: number, brightness: number) {
  const rate = ctx.sampleRate, length = Math.ceil(rate * seconds), buffer = ctx.createBuffer(2, length, rate)
  const fadeIn = Math.ceil(rate * .006), start = sweep(brightness, 1800, 14000)
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel)
    let seed = 0x2545f491 + channel * 0x9e3779b9, low = 0
    for (let i = 0; i < length; i++) {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5
      const t = i / rate, noise = (seed >>> 0) / 2147483648 - 1
      const cutoff = start * Math.exp(-t * (3.2 - 2.4 * brightness) / seconds)
      low += (1 - Math.exp(-2 * Math.PI * cutoff / rate)) * (noise - low)
      data[i] = low * Math.exp(-6.9 * t / seconds) * Math.min(1, i / fadeIn)
    }
  }
  return buffer
}
function whiteNoise(ctx: BaseAudioContext, seconds: number, level: number) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate), data = buffer.getChannelData(0)
  let seed = 0x6d2b79f5
  for (let i = 0; i < data.length; i++) { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; data[i] = ((seed >>> 0) / 2147483648 - 1) * level }
  return buffer
}

export class MusicEngine implements VoiceHost {
  readonly ctx: BaseAudioContext
  readonly noise: AudioBuffer
  private preset: MusicPreset
  private readonly bus: GainNode
  private readonly underwater: BiquadFilterNode
  private readonly out: GainNode
  private readonly compressor: DynamicsCompressorNode
  private readonly limiter: DynamicsCompressorNode
  private readonly reverbIn: GainNode
  private readonly reverbOut: GainNode
  private convolver: ConvolverNode
  private readonly delayIn: GainNode
  private readonly delayOut: GainNode
  private readonly delays: [DelayNode, DelayNode]
  private readonly feedback: [GainNode, GainNode]
  private readonly tone: [BiquadFilterNode, BiquadFilterNode]
  private readonly channels = new Map<ChannelId, Channel>()
  private drone: Drone | null = null
  private texture: Texture | null = null
  /** Every playing source, and the envelopes a stop fades. */
  private readonly sources = new Set<AudioScheduledSourceNode>()
  private readonly envelopes = new Map<AudioScheduledSourceNode, GainNode>()
  /** Each mono synth track's last note, for glide and note stealing. */
  private readonly monos = new Map<number, MonoState>()
  /** Each Synth track's automation lanes into its notes: running signals, offsets from the patch's own settings. */
  private readonly lanes = new Map<number, Map<keyof SynthLanes, ConstantSourceNode>>()
  /** Automated settings whose line has begun (`track:target`): later points ramp from the last. */
  private readonly primed = new Set<string>()
  private launches: Launches[] = []
  /** The clip each track's last scheduled bar played, to tell when another takes over. */
  private current: (Clip | null)[] = []
  /** A recording in progress: from which bar, and what each track played. */
  private take: { from: number; tracks: TakeChange[][] } | null = null
  private running = false
  private disposed = false
  private bar = 0
  private barStart = 0
  private barTempo: number
  private scheduledUntil = 0
  private reverbShape = ''
  private reverbChanged = 0
  private readonly muted = new Set<ChannelId>()
  private solo: ChannelId | null = null
  private ducked = false
  lookahead = LOOKAHEAD

  constructor(ctx: BaseAudioContext, preset: MusicPreset, destination: AudioNode = ctx.destination) {
    this.ctx = ctx; this.preset = preset; this.barTempo = preset.tempo
    this.noise = whiteNoise(ctx, 3, .7)
    this.bus = ctx.createGain(); this.bus.gain.value = MAKEUP
    this.underwater = ctx.createBiquadFilter(); this.underwater.type = 'lowpass'; this.underwater.frequency.value = 20000; this.underwater.Q.value = .8
    this.out = ctx.createGain(); this.out.gain.value = preset.volume
    this.compressor = ctx.createDynamicsCompressor()
    this.compressor.threshold.value = -12; this.compressor.knee.value = 10; this.compressor.ratio.value = 4
    this.compressor.attack.value = .01; this.compressor.release.value = .3
    // A limiter last, so an extreme patch with every level up cannot clip.
    this.limiter = ctx.createDynamicsCompressor()
    this.limiter.threshold.value = -3; this.limiter.knee.value = 0; this.limiter.ratio.value = 20
    this.limiter.attack.value = .001; this.limiter.release.value = .1
    this.bus.connect(this.underwater).connect(this.out).connect(this.compressor).connect(this.limiter).connect(destination)

    this.reverbIn = ctx.createGain(); this.reverbOut = ctx.createGain()
    this.convolver = ctx.createConvolver(); this.convolver.buffer = impulse(ctx, preset.reverb.size, preset.reverb.brightness)
    this.reverbShape = `${preset.reverb.size}:${preset.reverb.brightness}`
    this.reverbIn.connect(this.convolver).connect(this.reverbOut).connect(this.bus)

    // Ping-pong: each side's repeats cross to the other, darker each time round.
    this.delayIn = ctx.createGain(); this.delayOut = ctx.createGain()
    this.delays = [ctx.createDelay(4), ctx.createDelay(4)]
    this.feedback = [ctx.createGain(), ctx.createGain()]
    this.tone = [ctx.createBiquadFilter(), ctx.createBiquadFilter()]
    const merger = ctx.createChannelMerger(2)
    this.delayIn.connect(this.delays[0])
    for (const side of [0, 1] as const) {
      this.tone[side].type = 'lowpass'
      this.delays[side].connect(this.tone[side]).connect(this.feedback[side]).connect(this.delays[1 - side])
      this.delays[side].connect(merger, 0, side)
    }
    merger.connect(this.delayOut).connect(this.bus)
    // A little of the echoes into the reverb, so they sit in the same room.
    const echoRoom = ctx.createGain(); echoRoom.gain.value = .25
    this.delayOut.connect(echoRoom).connect(this.reverbIn)

    for (const part of PART_NAMES) this.channel(part, part === 'texture' ? 'bandpass' : 'lowpass')
    this.channels.get('texture')!.filter.Q.value = .7
    this.apply(preset, 0)
  }

  get playing() { return this.running }

  /** Start the transport at `at` on the audio clock, from the first bar or `options.bar`; the drone and texture fade
   * in. */
  start(at = this.ctx.currentTime + .05, fadeIn = 1.5, options: StartOptions = {}) {
    if (this.running || this.disposed) return
    const from = Math.max(0, Math.floor(options.bar ?? 0))
    this.running = true; this.monos.clear(); this.primed.clear(); this.current = []
    this.bar = from; this.barStart = at; this.scheduledUntil = at; this.barTempo = this.preset.tempo
    // The clips playing (or launched) when it stopped start again with it; or every track follows the arrangement.
    for (const l of this.launches) {
      const last = l.next ?? l.now
      l.now = options.arrangement ? { slot: null, bar: from, arranged: true } : { slot: last.slot, bar: from, ...(last.arranged ? { arranged: true } : {}) }
      l.next = null; l.before = null
    }
    this.startDrone(at, fadeIn); this.startTexture(at, fadeIn)
  }

  /** Stop the transport: held notes and the drone fade out over `fade` seconds. The engine stays ready to start
   * again or to preview notes. */
  stop(fade = .4) {
    if (!this.running) return
    this.running = false
    const now = this.ctx.currentTime
    for (const env of this.envelopes.values()) { env.gain.cancelScheduledValues(now); env.gain.setTargetAtTime(0, now, fade / 5) }
    for (const voice of [this.drone, this.texture]) if (voice) { voice.fade.gain.cancelScheduledValues(now); voice.fade.gain.setTargetAtTime(0, now, fade / 5) }
    for (const source of this.sources) { try { source.stop(now + fade) } catch { /* Already stopping. */ } }
    this.drone = null; this.texture = null
    // Automated settings go back to the tracks' own.
    this.primed.clear(); this.apply(this.preset, fade / 2)
  }

  /** Change to another preset (or the same one, edited): levels, tone and effects glide over about `fade` seconds;
   * tempo, key, chords, patterns and clips change from the next bar or note. */
  apply(preset: MusicPreset, fade = .08) {
    this.preset = preset
    const now = this.ctx.currentTime, tc = Math.max(.01, fade / 3)
    const set = (param: AudioParam, value: number) => { param.cancelScheduledValues(now); param.setTargetAtTime(value, now, tc) }
    set(this.out.gain, this.outLevel())
    set(this.reverbOut.gain, preset.reverb.level)
    set(this.delayOut.gain, preset.delay.level * .8)
    const echo = preset.delay.beats * 60 / preset.tempo
    for (const side of [0, 1] as const) {
      set(this.delays[side].delayTime, echo); set(this.feedback[side].gain, preset.delay.feedback)
      set(this.tone[side].frequency, sweep(preset.delay.tone, 700, 12000))
    }
    const strip = (c: Channel, s: Strip) => { set(c.level.gain, s.level); set(c.pan.pan, s.pan); set(c.reverb.gain, s.reverb); set(c.delay.gain, s.delay) }
    for (const part of PART_NAMES) strip(this.channels.get(part)!, preset.parts[part])
    const { drone, pad, texture } = preset.parts
    set(this.channels.get('drone')!.filter.frequency, sweep(drone.brightness, 90, 5000))
    set(this.channels.get('pad')!.filter.frequency, sweep(pad.brightness, 180, 9000))
    set(this.channels.get('texture')!.filter.frequency, sweep(texture.color, 150, 7000))
    if (this.drone) this.tuneDrone(set)
    if (this.texture) set(this.texture.depth.gain, texture.movement * sweep(texture.color, 150, 7000) * .6)
    // A track added since starts on its first slot.
    while (this.launches.length < preset.tracks.length) this.launches.push({ before: null, now: { slot: preset.tracks[this.launches.length].clips[0] ? 0 : null, bar: 0 }, next: null })
    this.launches.length = preset.tracks.length
    preset.tracks.forEach((track, i) => {
      const c = this.channels.get(trackId(i)) ?? this.channel(trackId(i), 'lowpass'), automation = this.playingAt(i, this.bar)?.clip.automation
      // While the music plays, an automated setting follows its lane (tick) instead.
      const free = (target: AutomationTarget) => {
        if (this.running && automation?.[target]?.length) return false
        this.primed.delete(`${i}:${target}`); return true
      }
      if (free('level')) set(c.level.gain, track.level)
      if (free('pan')) set(c.pan.pan, track.pan)
      if (free('reverb')) set(c.reverb.gain, track.reverb)
      if (free('delay')) set(c.delay.gain, track.delay)
      for (const [target, lane] of this.lanes.get(i) ?? []) if (free(target)) set(lane.offset, 0)
      set(c.filter.frequency, FILTERED_INSTRUMENTS.includes(track.instrument) ? sweep(track.brightness, 250, 16000) : 20000)
    })
    for (const [i, lanes] of this.lanes) if (i >= preset.tracks.length) { for (const lane of lanes.values()) lane.stop(); this.lanes.delete(i) }
    // Tracks removed since: their channels are let go (any notes still ringing in them stop with them).
    for (const [id, c] of this.channels) if (id.startsWith('track:') && Number(id.slice(6)) >= preset.tracks.length) {
      c.level.gain.setTargetAtTime(0, now, .05); this.channels.delete(id)
      if (typeof setTimeout !== 'undefined') setTimeout(() => c.pan.disconnect(), 300); else c.pan.disconnect()
    }
    this.updateMutes()
    const shape = `${preset.reverb.size}:${preset.reverb.brightness}`
    if (shape !== this.reverbShape) { this.reverbShape = shape; this.reverbChanged = Date.now() }
  }

  /** Schedule every note due before `until` (by default the lookahead past now). `rebuild` makes a changed reverb
   * now rather than once its settings stop moving. */
  tick(until = this.ctx.currentTime + this.lookahead, rebuild = false) {
    if (this.disposed) return
    if (this.reverbChanged && (rebuild || Date.now() - this.reverbChanged > 150)) this.rebuildReverb()
    if (!this.running) return
    const c = composition(this.preset), late = this.ctx.currentTime - .05
    for (;;) {
      const beat = 60 / this.barTempo, end = this.barStart + BEATS_PER_BAR * beat
      const due = (at: number) => at >= this.scheduledUntil && at < until && at >= late
      if (this.barStart < until) {
        for (const event of composeBar(c, this.bar)) {
          const at = this.barStart + event.beat * beat
          if (due(at)) this.playPart(event, at, beat)
        }
        this.preset.tracks.forEach((track, i) => {
          this.promote(i, this.bar)
          const playing = this.playingAt(i, this.bar)
          this.takeOver(i, playing?.clip ?? null, this.barStart)
          if (!playing) return
          const { clip, into } = playing
          this.automate(i, track, clip, into, this.barStart, beat, due)
          if (!this.audible(trackId(i), clip.automation?.level?.length ? 1 : track.level)) return
          const out = this.channels.get(trackId(i))!.input, shape = this.voiceShape(i, track, clip, beat)
          for (const event of clipEvents(clip, into)) {
            const at = this.barStart + event.beat * beat
            if (due(at)) playVoice(this, track.instrument, event.pitch, at, event.beats * beat, event.velocity * TRACK_TRIM[track.instrument], shape, out, this.mono(i))
          }
        })
      }
      if (end > until) break
      this.bar++; this.barStart = end; this.barTempo = this.preset.tempo
    }
    this.scheduledUntil = Math.max(this.scheduledUntil, until)
  }

  /** Hear one note of a track now, whether or not the music is playing: for drawing and auditioning notes. */
  preview(track: number, pitch: number, velocity = .8, seconds = .35) {
    const t = this.preset.tracks[track], c = this.channels.get(trackId(track))
    if (!t || !c || this.disposed) return
    playVoice(this, t.instrument, pitch, this.ctx.currentTime + .005, seconds, velocity * TRACK_TRIM[t.instrument], this.voiceShape(track, t, this.playingAt(track, this.bar)?.clip ?? null, 60 / this.preset.tempo), c.input)
  }

  /** Where the music is now: its bar, beat, sixteenth-note step within the bar (with its fraction) and chord. */
  position(now = this.ctx.currentTime) {
    let bar = this.bar, start = this.barStart
    const beat = 60 / this.barTempo
    while (now < start && bar > 0) { bar--; start -= BEATS_PER_BAR * beat }
    const into = Math.max(0, now - start) / beat, { degree } = chordAt(composition(this.preset), bar)
    return { running: this.running, bar, beat: Math.min(BEATS_PER_BAR - 1, Math.floor(into)), step: Math.min(STEPS_PER_BAR - 1e-6, into * 4),
      chord: chordName(this.preset.root, this.preset.scale, degree), key: `${NOTE_NAMES[this.preset.root % 12]} ${this.preset.scale}` }
  }

  /** Launch a track's clip in `slot` (null: stop the track) from the next bar not yet scheduled; stopped, at once. */
  launch(track: number, slot: number | null) { this.queue(track, { slot }) }
  /** Every track follows the arrangement again, from the next bar. */
  backToArrangement() { this.launches.forEach((_, i) => this.queue(i, { slot: null, arranged: true })) }
  private queue(track: number, launch: Omit<Launch, 'bar'>) {
    const l = this.launches[track]
    if (!l) return
    if (!this.running) { l.now = { ...launch, bar: 0 }; l.next = null; return }
    l.next = { ...launch, bar: this.scheduledUntil > this.barStart ? this.bar + 1 : this.bar }
  }
  /** Launch a row of the session grid: each track's clip in it, and tracks with an empty slot there stop. */
  launchScene(row: number) { this.preset.tracks.forEach((t, i) => this.launch(i, t.clips[row] ? row : null)) }
  stopClips() { this.launches.forEach((_, i) => this.launch(i, null)) }
  /** Every track back to its first slot, from the first bar: for opening another song. */
  resetClips() {
    this.launches = this.preset.tracks.map(t => ({ before: null, now: { slot: t.clips[0] ? 0 : null, bar: this.running ? this.bar : 0 }, next: null }))
  }
  /** Tracks moved, added or removed: `order` gives each new track's old index (null: a new track, stopped), so every
   * track keeps what it plays. */
  remapTracks(order: readonly (number | null)[]) {
    this.launches = order.map(o => o === null || !this.launches[o] ? { before: null, now: { slot: null, bar: this.running ? this.bar : 0 }, next: null } : this.launches[o])
    this.current = order.map(o => o === null ? null : this.current[o] ?? null)
    if (this.take) { const tracks = this.take.tracks; this.take.tracks = order.map(o => o === null ? [] : tracks[o] ?? []) }
    const lanes = new Map(this.lanes)
    this.lanes.clear(); this.monos.clear(); this.primed.clear()
    order.forEach((o, i) => { const l = o === null ? undefined : lanes.get(o); if (l) this.lanes.set(i, l) })
    for (const [i, l] of lanes) if (!order.includes(i)) for (const lane of l.values()) lane.stop()
  }
  /** Clips moved between slots: `slotOf` gives a track's clip's new slot (null: gone), so a playing clip plays on. */
  remapSlots(slotOf: (track: number, slot: number) => number | null) {
    this.launches.forEach((l, i) => {
      for (const launch of [l.before, l.now, l.next]) if (launch && launch.slot !== null) launch.slot = slotOf(i, launch.slot)
    })
    this.take?.tracks.forEach((changes, i) => { for (const c of changes) if (c.slot !== null) c.slot = slotOf(i, c.slot) })
  }
  /** Each track's clip and place in it now, for the session grid and the piano roll's playhead. */
  clipStates(now = this.ctx.currentTime): ClipState[] {
    const { bar, step } = this.position(now)
    return this.launches.map((l, i) => {
      // The scheduler takes a launch a little before its bar; until the bar, it is still waiting.
      const all = [l.before, l.now, l.next].filter((x): x is Launch => !!x)
      const playing = this.running ? all.filter(x => x.bar <= bar).at(-1) ?? null : l.now
      const pending = this.running ? all.find(x => x.bar > bar) : l.next ?? undefined
      const track = this.preset.tracks[i], returning = !!pending?.arranged, queued = pending && !pending.arranged ? pending.slot : undefined
      if (playing?.arranged) {
        const at = regionAt(track?.arrangement, bar)
        return { slot: null, step: at && this.running ? (at.into * STEPS_PER_BAR + step) % (at.region.clip.bars * STEPS_PER_BAR) : 0, queued, arranged: true, region: at?.index ?? null, returning }
      }
      const clip = playing?.slot != null ? track?.clips[playing.slot] : null
      return { slot: clip ? playing!.slot : null, step: clip && this.running ? ((bar - playing!.bar) * STEPS_PER_BAR + step) % (clip.bars * STEPS_PER_BAR) : 0, queued, arranged: false, region: null, returning }
    })
  }

  /** Start recording what each track plays, from the bar being heard (stopped: from where the transport starts). */
  startRecording() {
    const from = this.running ? this.position().bar : this.bar
    this.take = { from, tracks: this.launches.map(l => {
      const all = [l.before, l.now, l.next].filter((x): x is Launch => !!x)
      const at = all.filter(x => x.bar <= from).at(-1), later = all.filter(x => x.bar > from)
      const change = (x: Launch, bar: number): TakeChange => ({ bar, slot: x.slot, launched: x.bar, arranged: !!x.arranged })
      return [change(at ?? { slot: null, bar: from }, from), ...later.map(x => change(x, x.bar))]
    }) }
  }
  get recording() { return !!this.take }
  /** End the recording: what was played from its first bar up to the end of the bar being heard (null if none). */
  takeRecording(): Take | null {
    const take = this.take
    this.take = null
    if (!take) return null
    const { bar, step } = this.position(), to = this.running ? bar + (step > 0 ? 1 : 0) : bar
    return to > take.from ? { from: take.from, to, tracks: take.tracks } : null
  }

  setMuted(id: ChannelId, muted: boolean) { if (muted) this.muted.add(id); else this.muted.delete(id); this.updateMutes() }
  setSolo(id: ChannelId | null) { this.solo = id; this.updateMutes() }
  /** Heard from under water: dulled, as the game's sound is. */
  setUnderwater(on: boolean, fade = .4) {
    const now = this.ctx.currentTime
    this.underwater.frequency.cancelScheduledValues(now); this.underwater.frequency.setTargetAtTime(on ? UNDERWATER_CUTOFF : 20000, now, Math.max(.01, fade / 3))
  }
  /** Turned down, as on the pause screen. */
  setDucked(on: boolean, fade = .5) {
    this.ducked = on
    const now = this.ctx.currentTime
    this.out.gain.cancelScheduledValues(now); this.out.gain.setTargetAtTime(this.outLevel(), now, Math.max(.01, fade / 3))
  }

  dispose() {
    this.disposed = true; this.running = false
    for (const source of this.sources) { try { source.stop() } catch { /* Already stopped. */ } }
    this.sources.clear(); this.envelopes.clear()
    for (const lanes of this.lanes.values()) for (const lane of lanes.values()) { try { lane.stop() } catch { /* Already stopped. */ } }
    this.limiter.disconnect()
  }

  keep(source: AudioScheduledSourceNode, nodes: AudioNode[] = [], envelope?: GainNode, cleanup?: () => void) {
    this.sources.add(source)
    if (envelope) this.envelopes.set(source, envelope)
    source.onended = () => { this.sources.delete(source); this.envelopes.delete(source); cleanup?.(); source.disconnect(); for (const node of nodes) node.disconnect() }
  }

  /** The clip a track plays in a bar, as scheduled, and how many bars into its loop: null if it plays none. */
  private playingAt(index: number, bar: number): { clip: Clip; into: number } | null {
    const now = this.launches[index]?.now, track = this.preset.tracks[index]
    if (!now || !track) return null
    if (now.arranged) { const at = regionAt(track.arrangement, bar); return at && { clip: at.region.clip, into: at.into } }
    const clip = now.slot === null ? null : track.clips[now.slot] ?? null
    return clip && { clip, into: bar - now.bar }
  }
  /** A launch whose bar has come takes over from the one before it, and is recorded if recording. */
  private promote(index: number, bar: number) {
    const l = this.launches[index]
    if (!l?.next || l.next.bar > bar) return
    l.before = l.now; l.now = l.next; l.next = null
    const changes = this.take?.tracks[index]
    if (changes) {
      const change = { bar: l.now.bar, slot: l.now.slot, launched: l.now.bar, arranged: !!l.now.arranged }
      if (changes.at(-1)?.bar === change.bar) changes[changes.length - 1] = change; else if (change.bar > (changes.at(-1)?.bar ?? -1)) changes.push(change)
    }
  }
  /** Another clip takes over a track (a launch, or the next region of the arrangement): settings the old clip
   * automated and the new one does not go back to the track's own. */
  private takeOver(index: number, clip: Clip | null, at: number) {
    const old = this.current[index] ?? null
    if (old === clip) return
    this.current[index] = clip
    const automation = clip?.automation, track = this.preset.tracks[index]
    for (const target of Object.keys(old?.automation ?? {}) as AutomationTarget[]) {
      if (automation?.[target]?.length) continue
      this.primed.delete(`${index}:${target}`)
      const param = this.automationParam(index, track, target)
      if (!param) continue
      param.cancelScheduledValues(at)
      param.setValueAtTime(target === 'level' ? track.level : target === 'pan' ? track.pan : target === 'reverb' ? track.reverb : target === 'delay' ? track.delay : 0, at)
    }
  }
  /** What a track's notes are played with: the track, the beat for synced LFOs, and its clip's automation lanes. */
  private voiceShape(index: number, track: Track, clip: Clip | null, beat: number) {
    if (track.instrument === 'fm') return { ...track, beat }
    if (track.instrument !== 'synth') return track
    const lanes: SynthLanes = {}, automation = clip?.automation
    for (const [target, lane] of this.lanes.get(index) ?? []) if (automation?.[target]?.length) lanes[target] = lane
    return { ...track, beat, lanes }
  }
  private lane(index: number, target: keyof SynthLanes) {
    let lanes = this.lanes.get(index)
    if (!lanes) { lanes = new Map(); this.lanes.set(index, lanes) }
    let lane = lanes.get(target)
    if (!lane) { lane = this.ctx.createConstantSource(); lane.offset.value = 0; lane.start(); lanes.set(target, lane) }
    return lane
  }
  /** The setting an automation lane moves: the track's mixer strip, or a Synth lane into its notes. */
  private automationParam(index: number, track: Track, target: AutomationTarget): AudioParam | null {
    const c = this.channels.get(trackId(index))!
    switch (target) {
      case 'level': return c.level.gain
      case 'pan': return c.pan.pan
      case 'reverb': return c.reverb.gain
      case 'delay': return c.delay.gain
      default: return track.instrument === 'synth' && track.synth ? this.lane(index, target).offset : null
    }
  }
  /** A lane's value (0 to 1) as its setting: a level or send itself, pan from left to right, and inside a Synth
   * note the difference from the patch's own setting, in the units the note adds it in (musicVoices.ts). */
  private automationLevel(track: Track, target: AutomationTarget, v: number) {
    const p = track.synth
    switch (target) {
      case 'pan': return v * 2 - 1
      case 'level': case 'reverb': case 'delay': return v
      case 'cutoff': return (v - p!.cutoff) * CUTOFF_OCTAVES * 1200
      case 'resonance': return resonanceQ(v) - resonanceQ(p!.resonance)
      case 'noise': return (v - p!.noise) * MOD_SCALE.noise
      default: return v - p!.oscillators[Number(target[3]) - 1].level
    }
  }
  /** Schedule a bar of a clip's automation, `bar` bars after its launch: a point every 32nd note along each lane. */
  private automate(index: number, track: Track, clip: Clip, bar: number, barStart: number, beat: number, due: (at: number) => boolean) {
    const automation = clip.automation
    if (!automation) return
    const offset = clipOffset(clip, bar)
    for (const [target, points] of Object.entries(automation) as [AutomationTarget, AutomationPoint[] | undefined][]) {
      if (!points?.length) continue
      const param = this.automationParam(index, track, target)
      if (!param) continue
      const key = `${index}:${target}`
      for (let k = 0; k < 2 * STEPS_PER_BAR; k++) {
        const at = barStart + k / 8 * beat
        if (!due(at)) continue
        const value = this.automationLevel(track, target, automationValue(points, offset + k / 2)!)
        if (this.primed.has(key)) param.linearRampToValueAtTime(value, at)
        else { param.cancelScheduledValues(at); param.setValueAtTime(value, at); this.primed.add(key) }
      }
    }
  }

  private mono(track: number) {
    let state = this.monos.get(track)
    if (!state) { state = { pitch: null, until: 0, envelope: null }; this.monos.set(track, state) }
    return state
  }

  private outLevel() { return this.preset.volume * (this.ducked ? DUCKED : 1) }

  private channel(id: ChannelId, type: BiquadFilterType): Channel {
    const ctx = this.ctx
    const c: Channel = { input: ctx.createGain(), filter: ctx.createBiquadFilter(), level: ctx.createGain(), mute: ctx.createGain(),
      pan: ctx.createStereoPanner(), reverb: ctx.createGain(), delay: ctx.createGain() }
    c.filter.type = type; c.filter.frequency.value = 20000; c.level.gain.value = 0
    c.input.connect(c.filter).connect(c.level).connect(c.mute).connect(c.pan).connect(this.bus)
    c.pan.connect(c.reverb).connect(this.reverbIn); c.pan.connect(c.delay).connect(this.delayIn)
    this.channels.set(id, c)
    return c
  }

  private updateMutes() {
    const now = this.ctx.currentTime
    for (const [id, c] of this.channels) {
      const on = this.solo ? this.solo === id : !this.muted.has(id)
      c.mute.gain.cancelScheduledValues(now); c.mute.gain.setTargetAtTime(on ? 1 : 0, now, .02)
    }
  }

  private rebuildReverb() {
    this.reverbChanged = 0
    const old = this.convolver, { size, brightness } = this.preset.reverb
    this.convolver = this.ctx.createConvolver(); this.convolver.buffer = impulse(this.ctx, size, brightness)
    // The old room rings on under the new one for a moment instead of cutting off.
    this.reverbIn.connect(this.convolver).connect(this.reverbOut)
    const letGo = () => { this.reverbIn.disconnect(old); old.disconnect() }
    if (this.ctx.currentTime > 0 && typeof setTimeout !== 'undefined') setTimeout(letGo, 200)
    else letGo()
  }

  private startDrone(at: number, fadeIn: number) {
    const ctx = this.ctx, fade = ctx.createGain(), depth = ctx.createGain(), lfo = ctx.createOscillator()
    fade.gain.setValueAtTime(0, at); fade.gain.setTargetAtTime(1, at, fadeIn / 3); fade.connect(this.channels.get('drone')!.input)
    const osc = (type: OscillatorType, level: number) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; g.gain.value = level
      o.connect(g).connect(fade); o.start(at); this.keep(o, [g]); return o
    }
    lfo.frequency.value = .06; lfo.connect(depth).connect(this.channels.get('drone')!.filter.frequency); lfo.start(at); this.keep(lfo, [depth, fade])
    this.drone = { saws: [osc('sawtooth', .07), osc('sawtooth', .07)], fifth: osc('sawtooth', .028), sub: osc('sine', .09), depth, fade }
    this.tuneDrone((param, value) => param.setValueAtTime(value, at))
  }
  private tuneDrone(set: (param: AudioParam, value: number) => void) {
    const { drone } = this, s = this.preset.parts.drone
    if (!drone) return
    const note = this.preset.root + 12 * s.octave, f = midiToHz(note), cents = s.detune * 16
    set(drone.saws[0].frequency, f); set(drone.saws[0].detune, -cents)
    set(drone.saws[1].frequency, f); set(drone.saws[1].detune, cents)
    set(drone.fifth.frequency, midiToHz(note + 7)); set(drone.sub.frequency, f / 2)
    set(drone.depth.gain, s.movement * sweep(s.brightness, 90, 5000) * .7)
  }

  private startTexture(at: number, fadeIn: number) {
    const ctx = this.ctx, channel = this.channels.get('texture')!, noise = ctx.createBufferSource(), lfo = ctx.createOscillator(), depth = ctx.createGain(), fade = ctx.createGain()
    fade.gain.setValueAtTime(0, at); fade.gain.setTargetAtTime(1, at, fadeIn / 3)
    noise.buffer = this.noise; noise.loop = true; noise.connect(fade).connect(channel.input); noise.start(at); this.keep(noise, [fade])
    lfo.frequency.value = .045; lfo.connect(depth).connect(channel.filter.frequency); lfo.start(at); this.keep(lfo, [depth])
    const s = this.preset.parts.texture
    depth.gain.setValueAtTime(s.movement * sweep(s.color, 150, 7000) * .6, at)
    this.texture = { depth, fade }
  }

  /** Whether a channel can be heard, or is fading in: silent channels skip their notes. */
  private audible(id: ChannelId, level: number) {
    return level > 0 || this.channels.get(id)!.level.gain.value > .001
  }

  private playPart(event: NoteEvent, at: number, beat: number) {
    const s = this.preset.parts[event.part]
    if (!this.audible(event.part, s.level)) return
    const out = this.channels.get(event.part)!.input
    if (event.part === 'pad') {
      const pad = this.preset.parts.pad
      for (const note of event.notes) playVoice(this, 'pad', note, at, event.beats * beat, event.velocity / event.notes.length, pad, out)
    } else if (event.part === 'pulse') {
      const pulse = this.preset.parts.pulse
      playVoice(this, 'pluck', event.notes[0], at, Infinity, event.velocity * .75, { attack: .004, release: pulse.decay, brightness: pulse.brightness, wave: pulse.wave }, out)
    } else {
      const bells = this.preset.parts.bells
      playVoice(this, 'bell', event.notes[0], at, Infinity, event.velocity, { attack: .003, release: bells.decay, brightness: bells.brightness }, out)
    }
  }
}

/** Render `seconds` of a preset offline, as a 16-bit stereo WAV file: its first scene, or (`arrangement`) its
 * arrangement from the start. */
export async function renderPreset(preset: MusicPreset, seconds: number, rate = 48000, arrangement = false): Promise<Blob> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), engine = new MusicEngine(ctx, preset)
  engine.start(0, .5, { arrangement }); engine.tick(seconds, true)
  return wav(await ctx.startRendering())
}

export function wav(buffer: AudioBuffer): Blob {
  const channels = buffer.numberOfChannels, frames = buffer.length, bytes = frames * channels * 2
  const view = new DataView(new ArrayBuffer(44 + bytes)), text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)) }
  text(0, 'RIFF'); view.setUint32(4, 36 + bytes, true); text(8, 'WAVE'); text(12, 'fmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, channels, true)
  view.setUint32(24, buffer.sampleRate, true); view.setUint32(28, buffer.sampleRate * channels * 2, true)
  view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, bytes, true)
  const data = Array.from({ length: channels }, (_, c) => buffer.getChannelData(c))
  for (let i = 0, at = 44; i < frames; i++) for (let c = 0; c < channels; c++, at += 2) {
    view.setInt16(at, Math.round(Math.max(-1, Math.min(1, data[c][i])) * 32767), true)
  }
  return new Blob([view.buffer], { type: 'audio/wav' })
}
