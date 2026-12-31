import { useEffect, useEffectEvent, useState } from 'react'
import type { RefObject } from 'react'
import type { JumpTouch, TouchFeedback } from './touchInput'

export function JumpingTouchControls({ canvasRef, reader, active, available, onTouch, onPause, gadgets }: {
  canvasRef: RefObject<HTMLCanvasElement | null>; reader: JumpTouch; active: boolean; available: boolean
  onTouch: () => void; onPause: () => void
  gadgets?: boolean
}) {
  const [feedback, setFeedback] = useState<TouchFeedback[]>([])
  const reportTouch = useEffectEvent(onTouch)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!active || !canvas) return
    const captured = new Set<number>()
    let frame = 0
    const paint = () => {
      const next = reader.feedback(performance.now())
      setFeedback(before => before.length === next.length && before.every((p, i) =>
        p.id === next[i].id && p.x === next[i].x && p.y === next[i].y && p.label === next[i].label) ? before : next)
      frame = reader.active ? requestAnimationFrame(paint) : 0
    }
    const refresh = () => { if (!frame) paint() }
    // A busy frame can delay delivery of a release past the hold threshold.
    // Native pointer timestamps share the animation clock. Synthetic inputs
    // (including replays with a controlled clock) use their dispatch time.
    const inputTime = (event: PointerEvent) => {
      const now = performance.now()
      return event.isTrusted && event.timeStamp > 0 && event.timeStamp <= now ? event.timeStamp : now
    }
    const point = (event: PointerEvent) => {
      const bounds = canvas.getBoundingClientRect()
      return { x: event.clientX - bounds.left, y: event.clientY - bounds.top, width: bounds.width }
    }
    const down = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return
      event.preventDefault()
      const p = point(event)
      if (!reader.down(event.pointerId, p.x, p.y, inputTime(event), p.width)) return
      reportTouch(); canvas.focus({ preventScroll: true })
      // Synthetic regression events do not have an active browser pointer to capture.
      if (event.isTrusted) { canvas.setPointerCapture(event.pointerId); captured.add(event.pointerId) }
      refresh()
    }
    const move = (event: PointerEvent) => {
      if (!reader.has(event.pointerId)) return
      event.preventDefault(); const p = point(event)
      reader.move(event.pointerId, p.x, p.y, inputTime(event)); refresh()
    }
    const up = (event: PointerEvent) => {
      if (!reader.has(event.pointerId)) return
      event.preventDefault(); const p = point(event)
      reader.up(event.pointerId, p.x, p.y, inputTime(event)); captured.delete(event.pointerId); refresh()
    }
    const cancel = (event: PointerEvent) => {
      if (!reader.has(event.pointerId)) return
      reader.reset(); refresh()
    }
    const contextMenu = (event: Event) => event.preventDefault()
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', cancel)
    canvas.addEventListener('lostpointercapture', cancel); canvas.addEventListener('contextmenu', contextMenu)
    return () => {
      cancelAnimationFrame(frame); reader.reset()
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', cancel)
      canvas.removeEventListener('lostpointercapture', cancel); canvas.removeEventListener('contextmenu', contextMenu)
      for (const id of captured) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    }
  }, [active, canvasRef, reader])
  return active && <>
    {available && <div className="jumping-touch-view">
      <button type="button" className="jumping-touch-zoom"
        onPointerDown={event => {
          if (event.button !== 0) return
          event.preventDefault()
          if (event.isTrusted) event.currentTarget.setPointerCapture(event.pointerId)
          reader.startZoom(event.pointerId)
          onTouch()
          canvasRef.current?.focus({ preventScroll: true })
        }}
        onPointerUp={event => reader.stopZoom(event.pointerId)}
        onPointerCancel={event => reader.stopZoom(event.pointerId)}
        onLostPointerCapture={event => reader.stopZoom(event.pointerId)}
        onContextMenu={event => event.preventDefault()}
        onKeyDown={event => {
          if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault()
            if (!event.repeat) reader.startZoom(-1)
          }
        }}
        onKeyUp={event => { if (event.key === ' ' || event.key === 'Enter') reader.stopZoom(-1) }}
        onBlur={() => reader.stopZoom(-1)}>Zoom out</button>
      <button className="jumping-touch-pause" aria-label="Pause game" onClick={onPause}>Pause</button>
    </div>}
    {available && <div className="jumping-gadget-buttons" aria-label="Action controls">
      {gadgets && <button onClick={() => reader.gadgetAction('interact')}>Pick up / Drop</button>}
      {gadgets && <button onClick={() => reader.gadgetAction('use')}>Fire</button>}
      <button onClick={() => reader.gadgetAction('shove')}>Shove</button>
    </div>}
    <div className="jumping-touch-feedback" aria-hidden="true">
      {feedback.map(p => <div className="jumping-touch-contact" key={p.id} style={{ left: p.x, top: p.y }}><span>{p.label}</span></div>)}
    </div>
  </>
}
