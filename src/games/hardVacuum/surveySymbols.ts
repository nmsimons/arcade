import type { ContactKind } from './surveyContacts'
import type { Vector2 } from './types'

const colors: Record<ContactKind, string> = {
  Haven: '#69f3b3', Log: '#91dcff', Module: '#a5e4b0', Salvage: '#efc484',
  Cell: '#68adff', Socket: '#99c8ff', Pod: '#bcffe1', Core: '#ffb769',
}

export function drawSurveySymbol(ctx: CanvasRenderingContext2D, kind: ContactKind, p: Vector2, locked = false) {
  ctx.save()
  ctx.translate(Math.round(p.x), Math.round(p.y))
  ctx.strokeStyle = locked ? '#c4ac74' : colors[kind]
  ctx.lineWidth = 1.6
  ctx.fillStyle = '#071616'
  ctx.beginPath()
  switch (kind) {
    case 'Haven':
      ctx.arc(0,0,8,0,Math.PI*2); ctx.fill(); ctx.stroke()
      ctx.fillStyle = colors.Haven; ctx.fillRect(-3,-3,6,6)
      break
    case 'Log':
      ctx.arc(0,0,5,0,Math.PI*2); ctx.fill(); ctx.stroke()
      ctx.fillStyle = colors.Log; ctx.fillRect(-1.5,-1.5,3,3)
      break
    case 'Module':
    case 'Core':
      ctx.moveTo(0,-6);ctx.lineTo(6,0);ctx.lineTo(0,6);ctx.lineTo(-6,0);ctx.closePath()
      ctx.fill();ctx.stroke()
      if (kind === 'Core') { ctx.fillStyle = colors.Core; ctx.fillRect(-2,-2,4,4) }
      break
    case 'Salvage':
      ctx.rect(-4,-4,8,8);ctx.fill();ctx.stroke()
      ctx.beginPath();ctx.moveTo(-4,4);ctx.lineTo(4,-4);ctx.stroke()
      break
    case 'Cell':
      ctx.fillStyle = colors.Cell;ctx.fillRect(-3,-5,6,10)
      break
    case 'Socket':
      for (const side of [-1,1]) {
        ctx.moveTo(side*2,-6);ctx.lineTo(side*6,-6);ctx.lineTo(side*6,6);ctx.lineTo(side*2,6)
      }
      ctx.stroke()
      break
    case 'Pod':
      ctx.rect(-4,-5,8,10);ctx.fill();ctx.stroke()
      ctx.beginPath();ctx.moveTo(-2,0);ctx.lineTo(2,0)
      if (!locked) { ctx.moveTo(0,-2);ctx.lineTo(0,2) }
      ctx.stroke()
      break
  }
  ctx.restore()
}

export function drawSurveyKey(ctx: CanvasRenderingContext2D, kinds: Set<ContactKind>, width: number) {
  const columns = Math.max(1, Math.min(kinds.size, Math.floor((width - 24) / 76)))
  ctx.save()
  ctx.font = '11px monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#c1d6d0'
  let i = 0
  for (const kind of kinds) {
    const x = (width - columns * 76) / 2 + 8 + i % columns * 76, y = 54 + Math.floor(i / columns) * 20
    drawSurveySymbol(ctx, kind, {x,y})
    ctx.fillText(kind, x+13, y+4)
    i++
  }
  ctx.restore()
}
