import { Component, useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { GameLoading } from './arcade/GameLoading'

/** Suspense commits this only once the chosen game has loaded. Preserve game-owned focus. */
export function GameViewport({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ref.current?.contains(document.activeElement)) {
      (ref.current?.querySelector<HTMLElement>('button, canvas[tabindex]') ?? ref.current)?.focus({ preventScroll: true })
    }
  }, [])
  return <div ref={ref} tabIndex={-1} className="outline-none">{children}</div>
}

export class GameLoadBoundary extends Component<{ children: ReactNode; onExit: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <GameLoading failed onExit={this.props.onExit} /> : this.props.children }
}
