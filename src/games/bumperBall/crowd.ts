// Recording credits and CC0 sources are in docs/bumper-ball-ai.md.
const recordings = {
  results: new URL('./spectators.mp3', import.meta.url),
  chances: new URL('./anticipation.mp3', import.meta.url),
  stands: new URL('./stands.mp3', import.meta.url),
}
const reactions = {
  chance: { clip: 'chances', offset: 0, seconds: 2, volume: .21 },
  miss: { clip: 'results', offset: 6, seconds: 3, volume: .29 },
  goal: { clip: 'results', offset: 0, seconds: 3, volume: .4 },
} as const

export class Crowd {
  private readonly ctx: AudioContext
  private buffers: Partial<Record<keyof typeof recordings, AudioBuffer>> = {}
  private active?: { source: AudioBufferSourceNode; gain: GainNode }
  private ambience?: { source: AudioBufferSourceNode; gain: GainNode; started: number; duration: number }
  private offset = 0
  private takes = { chance: 0, miss: 0, goal: 0 }
  private playing = false

  constructor(ctx: AudioContext) {
    this.ctx = ctx
    // Never hold up kickoff or play a late reaction when the asset arrives.
    for (const clip of ['results', 'chances', 'stands'] as const) {
      void fetch(recordings[clip]).then(async response => {
        if (!response.ok) return
        this.buffers[clip] = await ctx.decodeAudioData(await response.arrayBuffer())
        if (clip === 'stands' && this.playing) this.play()
      }).catch(() => { /* Optional effects can be unavailable offline. */ })
    }
  }

  private voice(buffer: AudioBuffer) {
    const ctx = this.ctx
    const source = ctx.createBufferSource(), gain = ctx.createGain()
    source.buffer = buffer
    source.connect(gain)
    gain.connect(ctx.destination)
    gain.gain.value = 0
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      if (this.active?.source === source) this.active = undefined
    }
    return { source, gain }
  }

  play() {
    this.playing = true
    const ctx = this.ctx, buffer = this.buffers.stands
    if (!buffer || this.ambience) return
    const { source, gain } = this.voice(buffer)
    source.loop = true
    const started = ctx.currentTime
    gain.gain.setTargetAtTime(.035, started, .27)
    source.start(started, this.offset)
    this.ambience = { source, gain, started, duration: buffer.duration }
  }

  pause() {
    this.playing = false
    this.fade()
    if (!this.ambience) return
    const { source, gain, started, duration } = this.ambience
    const now = this.ctx.currentTime
    // Keep our place in the stands so resuming doesn't repeat the first horn.
    this.offset = (this.offset + now - started) % duration
    gain.gain.setTargetAtTime(0, now, .012)
    source.stop(now + .08)
    this.ambience = undefined
  }

  react(event: keyof typeof reactions) {
    const ctx = this.ctx, now = ctx.currentTime
    const { clip, offset, seconds, volume } = reactions[event]
    const buffer = this.buffers[clip]
    if (!this.playing || !buffer || ctx.state !== 'running') return
    // The groans have a quiet lead-in. Join them to the rising crowd
    // just before the voices break, without a dip between recordings.
    const skip = event === 'miss' ? .33 : 0
    this.fade(event === 'miss' ? .18 : .06)
    const take = this.takes[event]++ % 2
    const { source, gain } = this.voice(buffer)
    gain.gain.setTargetAtTime(volume, now, .02)
    source.start(now, offset + take * seconds + skip, seconds - skip)
    this.active = { source, gain }
  }

  private fade(decay = .01) {
    if (!this.active) return
    const { source, gain } = this.active
    const now = this.ctx.currentTime
    gain.gain.setTargetAtTime(0, now, decay)
    source.stop(now + 6 * decay)
    this.active = undefined
  }
}
