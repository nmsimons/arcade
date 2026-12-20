export function createSounds() {
  let audio: AudioContext | undefined
  return {
    unlock() {
      try {
        audio ??= new AudioContext()
        if (audio.state === 'suspended') void audio.resume().catch(() => {})
      } catch { /* Silent play is always available. */ }
    },
    close() { void audio?.close(); audio = undefined },
    play(cue: 'ready' | 'win' | 'china' | 'metal' | 'lift' | 'bump' | 'tick' | 'turn' | 'rack') {
      const ctx = audio
      if (!ctx || ctx.state !== 'running') return
      function ring(hz: number, at: number, length: number, gain: number) {
        if (!ctx) return
        const osc = ctx.createOscillator(), volume = ctx.createGain()
        const t = ctx.currentTime + at
        osc.frequency.value = hz
        volume.gain.setValueAtTime(0, t)
        volume.gain.linearRampToValueAtTime(gain, t + .004)
        volume.gain.exponentialRampToValueAtTime(.0001, t + length)
        osc.connect(volume).connect(ctx.destination)
        osc.start(t)
        osc.stop(t + length)
      }
      // A short filtered scrape underneath the pitched contacts gives the
      // wire rack and the dish different attacks.
      function contact(frequency: number, level: number, duration: number) {
        if (!ctx) return
        const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate)
        const samples = noise.getChannelData(0)
        for (let i = 0; i < samples.length; i++) {
          samples[i] = (Math.random() * 2 - 1) * level * (1 - i / samples.length) ** 3
        }
        const node = ctx.createBufferSource(), filter = ctx.createBiquadFilter()
        node.buffer = noise
        filter.type = 'bandpass'
        filter.frequency.value = frequency
        node.connect(filter).connect(ctx.destination)
        node.start(ctx.currentTime)
      }
      if (cue === 'rack') {
        contact(570, .23, .43)
        for (let i = 0; i < 7; i++) ring(190 + i % 2 * 42, i * .033, .07, .035)
        ring(99, .255, .14, .1)
        ring(830, .27, .095, .03)
      } else if (cue === 'tick') {
        contact(850, .075, .032)
        ring(290, 0, .03, .016)
      } else if (cue === 'turn') {
        contact(1600, .12, .09)
        ring(550, .055, .06, .022)
      } else if (cue === 'ready') {
        for (let i = 0; i < 6; i++) ring(260 + 48*i, i*.035, .07, .009 + i*.004)
      } else if (cue === 'win') {
        ring(160, 0, .11, .11)
        ring(780, .03, .06, .04)
        for (const [t, f] of [[.09, 1047], [.25, 1319]]) {
          ring(f, t, .56, .075)
          ring(f * 2.68, t, .25, .015)
        }
      } else if (cue === 'lift' || cue === 'bump') {
        contact(cue === 'lift' ? 2300 : 540, .19, .085)
        ring(cue === 'lift' ? 480 : 115, 0, .11, .055)
        ring(cue === 'lift' ? 720 : 92, .025, .08, .027)
      } else {
        const f = cue === 'china' ? 880 : 297
        contact(cue === 'china' ? 2700 : 1450, .28, .085)
        ring(138, 0, .085, .062)
        ring(f, 0, .26, .073)
        ring(f * 1.04, .064, .15, .028)
        ring(f * 2.52, .012, .17, .025)
        ring(f * 3.71, 0, .09, .018)
      }
    },
  }
}
