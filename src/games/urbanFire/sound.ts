import { SoundUnlock } from '../soundUnlock.ts'
import { effectRate, renderEffect, motorSettings, type Effect, type OneShot, type Loop } from './effectsAudio.ts'
import type { Vector2 } from './types'
import { fillTireSound, TIRE_SOUND } from './tireSound.ts'
import { COLLISION_SOUND_SECONDS, fillCollisionSound } from './collisionSound.ts'
import type { CollisionMaterial } from './types'
import type { MusicChannel } from '../../music/musicChannel'

type ImpactVoice = { source: AudioBufferSourceNode; gain: GainNode }

type Voice = ImpactVoice & { pan: StereoPannerNode; name: Effect }
const volume: Record<OneShot, number> = {
  shoot: 0.32,
  tankShoot: 0.46,
  tankHit: 0.31,
  explosion: 0.53,
  death: 0.55,
  tankLanding: 0.35,
  ricochet: 0.17,
  debris: 0.22,
  armorPickup: 0.2,
  repairPickup: 0.18,
  waveSecured: 0.14,
  victory: 0.25,
  departure: 0.24,
}
function position(source: Vector2, listener: Vector2) {
  const dx = source.x - listener.x,
    d = Math.hypot(dx, source.y - listener.y)
  return { pan: Math.max(-0.86, Math.min(0.86, dx / 390)), gain: Math.max(0, 1 - d / 900) ** 1.25 }
}
export class ArmorSoundSystem {
  readonly playback = new SoundUnlock()
  private ctx: AudioContext | null = null
  private initialized = false
  private output!: DynamicsCompressorNode
  private clips = new Map<Effect, AudioBuffer>()
  private loops = new Map<Loop, Voice>()
  private shots = new Set<Voice>()
  private sequence = 0
  private highGear = false
  private engineRunning = false
  private collisionBuffers = new Map<CollisionMaterial, AudioBuffer>()
  private collisionVoices = new Set<ImpactVoice>()
  private collisionSequence = 0
  private slideCount = 0
  private tireBuffer: AudioBuffer | null = null
  private tires: {
    friction: AudioBufferSourceNode
    splitter: ChannelSplitterNode
    filter: BiquadFilterNode
    toneGain: GainNode
    noiseGain: GainNode
    gain: GainNode
  } | null = null

  prepare() {
    if (typeof Worker === 'undefined' || typeof AudioBuffer === 'undefined') return
    try {
      const worker = new Worker(new URL('./effectsAudio.worker.ts', import.meta.url), { type: 'module' })
      const stop = () => worker.terminate()
      worker.onerror = worker.onmessageerror = stop
      worker.onmessage = ({
        data,
      }: MessageEvent<{ name: Effect; sample: Float32Array } | { tone: Float32Array; hiss: Float32Array }>) => {
        if ('tone' in data) {
          stop()
          if (this.tireBuffer) return
          this.tireBuffer = new AudioBuffer({ length: data.tone.length, numberOfChannels: 2, sampleRate: 48000 })
          this.tireBuffer.getChannelData(0).set(data.tone)
          this.tireBuffer.getChannelData(1).set(data.hiss)
        } else if (!this.clips.has(data.name)) {
          const buffer = new AudioBuffer({ length: data.sample.length, sampleRate: effectRate })
          buffer.getChannelData(0).set(data.sample)
          this.clips.set(data.name, buffer)
        }
      }
      return stop
    } catch {
      // Missing clips are synthesized on first use if workers are unavailable.
    }
  }

  jeepCollision(material: CollisionMaterial, amount: number) {
    if (!this.ctx || !this.engineRunning) return
    const strength = Math.max(0, Math.min(1, amount)),
      now = this.ctx.currentTime
    let buffer = this.collisionBuffers.get(material)
    if (!buffer) {
      buffer = this.ctx.createBuffer(1, Math.round(this.ctx.sampleRate * COLLISION_SOUND_SECONDS), this.ctx.sampleRate)
      fillCollisionSound(buffer.getChannelData(0), this.ctx.sampleRate, material)
      this.collisionBuffers.set(material, buffer)
    }
    if (this.collisionVoices.size >= 4) this.stopCollisionVoice(this.collisionVoices.values().next().value!)
    const source = this.ctx.createBufferSource(),
      gain = this.ctx.createGain(),
      voice = { source, gain }
    source.buffer = buffer
    source.playbackRate.value = 1 - strength * 0.06 + Math.sin(++this.collisionSequence * 2.4) * 0.025
    gain.gain.setValueAtTime((0.05 + strength * 0.22) * (material === 'soft' ? 0.75 : 1), now)
    source.connect(gain)
    gain.connect(this.output)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      this.collisionVoices.delete(voice)
    }
    this.collisionVoices.add(voice)
    source.start(now)
    source.stop(now + buffer.duration / source.playbackRate.value + 0.01)
  }

  private stopCollisionVoice(voice: ImpactVoice) {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    voice.gain.gain.cancelAndHoldAtTime(now)
    voice.gain.gain.linearRampToValueAtTime(0, now + 0.02)
    voice.source.stop(now + 0.03)
    this.collisionVoices.delete(voice)
  }

  setTireSqueal(amount: number) {
    if (!this.ctx || !this.engineRunning) return
    const intensity = Math.max(0, Math.min(1, amount)),
      now = this.ctx.currentTime
    if (intensity < 0.06) {
      this.stopTireSqueal()
      return
    }
    if (!this.tires) {
      const friction = this.ctx.createBufferSource(),
        filter = this.ctx.createBiquadFilter(),
        gain = this.ctx.createGain()
      const splitter = this.ctx.createChannelSplitter(2),
        noiseGain = this.ctx.createGain(),
        toneGain = this.ctx.createGain()
      if (!this.tireBuffer) {
        const rate = this.ctx.sampleRate
        this.tireBuffer = this.ctx.createBuffer(2, rate * 4, rate)
        fillTireSound(this.tireBuffer.getChannelData(0), this.tireBuffer.getChannelData(1), rate)
      }
      friction.buffer = this.tireBuffer
      friction.loop = true
      filter.type = 'bandpass'
      filter.frequency.value = TIRE_SOUND.brightness
      filter.Q.value = TIRE_SOUND.resonance
      noiseGain.gain.value = TIRE_SOUND.hiss
      toneGain.gain.value = 0
      gain.gain.value = 0
      // Broad rubber scrub is audible first. The narrow tire resonances
      // become prominent only when the contact patches really break free.
      friction.connect(splitter)
      splitter.connect(toneGain, 0)
      toneGain.connect(gain)
      splitter.connect(filter, 1)
      filter.connect(noiseGain)
      noiseGain.connect(gain)
      gain.connect(this.output)
      friction.start(now, (this.slideCount++ * 1.527) % friction.buffer.duration)
      this.tires = { friction, splitter, filter, toneGain, noiseGain, gain }
    }
    const { friction, filter, toneGain, gain } = this.tires
    friction.playbackRate.setTargetAtTime(0.79 + intensity * 0.29, now, 0.055)
    filter.frequency.setTargetAtTime(TIRE_SOUND.brightness * (0.61 + 0.69 * intensity), now, 0.042)
    toneGain.gain.setTargetAtTime(0.11 + 0.85 * intensity * intensity, now, 0.034)
    gain.gain.setTargetAtTime((Math.sqrt(intensity) * 0.1 * TIRE_SOUND.volume) / 100, now, 0.018)
  }

  private stopTireSqueal() {
    if (!this.ctx || !this.tires) return
    const tires = this.tires,
      now = this.ctx.currentTime
    this.tires = null
    tires.gain.gain.cancelAndHoldAtTime(now)
    tires.gain.gain.linearRampToValueAtTime(0, now + 0.06)
    tires.friction.onended = () => {
      tires.friction.disconnect()
      tires.splitter.disconnect()
      tires.filter.disconnect()
      tires.toneGain.disconnect()
      tires.noiseGain.disconnect()
      tires.gain.disconnect()
    }
    tires.friction.stop(now + 0.07)
  }

  /** The game's music (docs/music.md), played in this context on a channel of its own once audio unlocks. */
  private music: MusicChannel | null = null

  /** Play the game's music here, or none (leaving the game). */
  setMusic(channel: MusicChannel | null) {
    this.music = channel
    if (channel && this.ctx) channel.attach(this.ctx)
  }

  init() {
    if (this.initialized) {
      if (this.ctx) this.playback.resume(this.ctx)
      return
    }
    this.ctx = new AudioContext()
    // Keep simultaneous blasts in check without compressing the music.
    this.output = this.ctx.createDynamicsCompressor()
    this.output.threshold.value = -10
    this.output.knee.value = 8
    this.output.ratio.value = 6
    this.output.attack.value = 0.003
    this.output.release.value = 0.17
    this.output.connect(this.ctx.destination)
    this.initialized = true
    this.music?.attach(this.ctx)
    this.playback.resume(this.ctx)
  }

  dispose() {
    this.stopEngine()
    this.playback.reset()
    if (this.ctx) void this.ctx.close().catch(() => {})
    this.ctx = null
    this.initialized = false
  }

  private voice(name: Effect, ctx: AudioContext, loop: boolean) {
    let buffer = this.clips.get(name)
    if (!buffer) {
      const sample = renderEffect(name)
      buffer = ctx.createBuffer(1, sample.length, effectRate)
      buffer.getChannelData(0).set(sample)
      this.clips.set(name, buffer)
    }
    const source = ctx.createBufferSource(),
      gain = ctx.createGain(),
      pan = ctx.createStereoPanner()
    source.buffer = buffer
    source.loop = loop
    gain.gain.value = 0
    source.connect(gain).connect(pan).connect(this.output)
    const voice = { name, source, gain, pan }
    source.onended = () => {
      this.shots.delete(voice)
      source.disconnect()
      gain.disconnect()
      pan.disconnect()
    }
    return voice
  }

  private fade(voice: Voice, seconds = 0.045) {
    const now = this.ctx!.currentTime
    voice.gain.gain.cancelAndHoldAtTime(now)
    voice.gain.gain.linearRampToValueAtTime(0, now + seconds)
    voice.source.stop(now + seconds + 0.01)
    this.shots.delete(voice)
  }

  private loop(name: Loop, amount: number, rate = 1, pan = 0) {
    if (!this.ctx || !this.engineRunning) return
    let voice = this.loops.get(name)
    if (amount <= 0.001) {
      if (voice) {
        this.fade(voice, name === 'rotor' ? 0.19 : 0.06)
        this.loops.delete(name)
      }
      return
    }
    if (!voice) {
      voice = this.voice(name, this.ctx, true)
      voice.source.playbackRate.value = rate
      voice.source.start()
      this.loops.set(name, voice)
    }
    const now = this.ctx.currentTime
    voice.source.playbackRate.setTargetAtTime(rate, now, 0.08)
    voice.pan.pan.setTargetAtTime(pan, now, 0.065)
    voice.gain.gain.setTargetAtTime(amount, now, 0.036)
  }

  play(name: OneShot, where?: Vector2, listener?: Vector2) {
    if (!this.ctx) return
    const pos = where && listener ? position(where, listener) : { gain: 1, pan: 0 }
    if (pos.gain < 0.01) return
    if (this.shots.size >= 16) this.fade(this.shots.values().next().value!, 0.012)
    const voice = this.voice(name, this.ctx, false)
    this.shots.add(voice)
    const signal = name === 'victory' || name === 'departure' || name === 'waveSecured' || name === 'armorPickup' || name === 'repairPickup'
    voice.source.playbackRate.value = signal ? 1 : 1 + 0.047 * Math.sin(++this.sequence * 2.4)
    voice.pan.pan.value = pos.pan
    voice.gain.gain.value = volume[name] * pos.gain
    voice.source.start()
  }

  startEngine() {
    if (!this.ctx || this.engineRunning) return
    this.engineRunning = true
    this.highGear = false
    this.setEngineSpeed(0)
  }
  setEngineSpeed(speed: number, throttle = 0, roughness = 0) {
    const motor = motorSettings(speed, throttle, this.highGear)
    this.highGear = motor.high
    this.loop('engine', motor.volume, motor.rate)
    const travel = Math.min(1, Math.abs(speed) / 125)
    this.loop('gravel', travel * (0.018 + Math.min(0.16, roughness * 0.92)), 0.65 + 0.73 * travel)
  }

  surroundings(listener: Vector2, helicopters: readonly { pos: Vector2; state: string }[], service = false) {
    let best = { gain: 0, pan: 0 }
    for (const h of helicopters) {
      if (h.state === 'exploding' || h.state === 'dead') continue
      const loc = position(h.pos, listener)
      if (loc.gain > best.gain) best = loc
    }
    this.loop('rotor', 0.22 * best.gain, 0.96 + 0.07 * best.gain, best.pan)
    this.loop('workshop', service ? 0.135 : 0)
  }
  stopEngine() {
    this.stopTireSqueal()
    for (const voice of this.collisionVoices) this.stopCollisionVoice(voice)
    for (const voice of this.loops.values()) this.fade(voice)
    this.loops.clear()
    for (const voice of this.shots) if (voice.name !== 'death' && voice.name !== 'victory') this.fade(voice)
    this.engineRunning = false
  }
}
