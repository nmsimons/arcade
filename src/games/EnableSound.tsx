import { useEffect, useState, type RefObject } from 'react'
import { Volume2 } from 'lucide-react'
import type { SoundUnlock } from './soundUnlock'
import { touchFirst } from './touchFirst'
import './enableSound.css'

export function EnableSound({ playback, target, className = 'game-enable-sound' }: {
  playback: SoundUnlock
  target: RefObject<HTMLCanvasElement | null>
  className?: string
}) {
  const [blocked, setBlocked] = useState(false)
  useEffect(() => playback.watch(setBlocked), [playback])
  if (!blocked) return null

  return <button type="button" className={className} onClick={() => {
    playback.retry()
    target.current?.focus({ preventScroll: true })
  }}>
    <Volume2 size={16} aria-hidden="true" /> {touchFirst() ? 'Tap to enable sound' : 'Click to enable sound'}
  </button>
}
