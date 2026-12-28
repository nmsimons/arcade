/** A controller can start play without a browser activation. In that case
 * resume() may stay pending until a real tap, click or key press. */
export class SoundUnlock {
  private context?: AudioContext
  private requested = false
  private notify?: (blocked: boolean) => void
  private timer?: ReturnType<typeof setTimeout>

  private blocked() {
    return this.context?.state === 'suspended' || this.context?.state === 'interrupted'
  }

  private changed = () => {
    if (!this.blocked()) {
      this.requested = false
      this.cancelTimer()
      this.notify?.(false)
    } else if (this.notify && this.timer === undefined) {
      // Let normal device startup finish before asking for a gesture.
      this.timer = setTimeout(() => {
        this.timer = undefined
        this.notify?.(this.blocked())
      }, 350)
    }
  }

  private cancelTimer() {
    if (this.timer !== undefined) clearTimeout(this.timer)
    this.timer = undefined
  }

  /** Only the active play screen watches for interruptions. */
  watch(notify: (blocked: boolean) => void) {
    this.notify = notify
    this.context?.addEventListener('statechange', this.changed)
    this.changed()
    return () => {
      this.cancelTimer()
      this.context?.removeEventListener('statechange', this.changed)
      this.notify = undefined
    }
  }

  resume(context: AudioContext) {
    if (context !== this.context) {
      this.reset()
      this.context = context
      if (this.notify) context.addEventListener('statechange', this.changed)
      this.changed()
    }
    // A held stick can call this every frame, even after a rejected request.
    if (!this.requested) this.retry()
  }

  /** Always try again synchronously inside the button's trusted click. */
  retry() {
    if (!this.context || !this.blocked()) return
    this.requested = true
    try {
      void this.context.resume().catch(() => { /* Keep the button available. */ })
    } catch { /* An unavailable output device must not interrupt gameplay. */ }
  }

  reset() {
    this.cancelTimer()
    if (this.notify) this.context?.removeEventListener('statechange', this.changed)
    this.context = undefined
    this.requested = false
    this.notify?.(false)
  }
}
