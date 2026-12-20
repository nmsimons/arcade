import { useRef, type PointerEvent, type MouseEvent } from 'react'
import { dishes, occupant, type Command, type Dish, type Game } from './puzzle'

type Target = Extract<Command, object>
function targetAt(target: EventTarget | null, game: Game): Target | undefined {
  if (!(target instanceof Element)) return
  const tile = target.closest<HTMLElement>('[data-dish],[data-point]')
  const point = tile?.dataset.point
  if (point) {
    const rack = tile?.closest('.dj-lower') ? 'lower' : 'upper'
    return { rack, point: { x: point.charCodeAt(0) - 65, y: Number(point[1]) - 1 } }
  }
  const id = tile?.dataset.dish as Dish | undefined
  if (id) return { index: game.load.pieces.indexOf(id) }
}

// Capture only a pickup. A second tap still places, and releasing off
// the destination rack never commits a stale preview.
export function useDrag(game: Game, send: (action: Command) => void, hover: (target: Target) => void) {
  const drag = useRef<{ pointer: number; x: number; y: number; moved: boolean } | null>(null)
  const suppressClick = useRef(false)
  function over(event: PointerEvent) {
    const target = targetAt(document.elementFromPoint(event.clientX, event.clientY), game)
    const id = game.hand?.id
    if (!id || !target) return
    if ('index' in target ? game.load.pieces[target.index] === id : dishes[id].rack === target.rack) return target
  }
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.button !== 0 || !event.isPrimary) return
      suppressClick.current = false
      if (game.hand) return
      const target = targetAt(event.target, game)
      if (!target || 'rack' in target && !occupant(game.board, target.rack, target.point)) return
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
      suppressClick.current = true
      send(target)
    },
    onPointerMove(event: PointerEvent) {
      const grip = drag.current
      if (!grip || grip.pointer !== event.pointerId) return
      if (Math.hypot(event.clientX - grip.x, event.clientY - grip.y) > 6) grip.moved = true
      const target = over(event)
      if (grip.moved && target) hover(target)
    },
    onPointerUp(event: PointerEvent) {
      const grip = drag.current
      if (!grip || grip.pointer !== event.pointerId) return
      drag.current = null
      if (grip.moved && game.hand) send(over(event) ?? 'cancel')
    },
    onPointerCancel() {
      if (drag.current && game.hand) send('cancel')
      drag.current = null
    },
    onClickCapture(event: MouseEvent) {
      if (suppressClick.current && event.detail) event.stopPropagation()
      suppressClick.current = false
    },
  }
}
