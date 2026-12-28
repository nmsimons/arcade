export async function blockSound(page) {
  await page.addInitScript(() => {
    // Keep the real audio graph. Simulate a browser that leaves resume()
    // pending outside a gesture, then rejects the first retry.
    let clicking = false
    window.addEventListener('click', e => { clicking = e.isTrusted }, true)
    window.addEventListener('click', () => { clicking = false })
    window.AudioContext = class extends AudioContext {
      playback = 'suspended'
      attempts = 0
      get state() { return this.playback }
      change(state) {
        this.playback = state
        this.dispatchEvent(new Event('statechange'))
      }
      resume() {
        window.blockedAudio = this
        if (!clicking) return new Promise(() => {})
        if (++this.attempts === 1) return Promise.reject(new DOMException('Blocked', 'NotAllowedError'))
        this.change('running')
        return Promise.resolve()
      }
    }
  })
}
