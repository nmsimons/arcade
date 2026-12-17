import { MARK_LIFE } from './match'
import type { Mark } from './match'
import type { MatchClock } from './stadium'
import { COLORS, DISPLAY_FONT } from './render'

export function drawMarks(ctx: CanvasRenderingContext2D, marks: readonly Mark[], tick: number, reduced: boolean) {
  if (!marks.length) return
  ctx.save()
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#102c30'
  let blue: Mark | undefined, red: Mark | undefined
  for (const mark of marks) {
    if (mark.tick > tick) break
    const previous = mark.side === 'right' ? blue : red
    if (mark.side === 'right') blue = mark
    else red = mark
    if (!previous || mark.tick - previous.tick > 2) continue
    const age = tick - mark.tick
    const cos = Math.cos(mark.angle), sin = Math.sin(mark.angle)
    const px = Math.cos(previous.angle), py = Math.sin(previous.angle)
    ctx.globalAlpha = .42 * mark.intensity * (1 - age / MARK_LIFE)
    ctx.beginPath()
    for (const y of [-10, 10]) {
      ctx.moveTo(previous.x - px * 7 - py * y, previous.y - py * 7 + px * y)
      ctx.lineTo(mark.x - cos * 7 - sin * y, mark.y - sin * 7 + cos * y)
    }
    ctx.stroke()
    if (reduced || age > 27 || mark.tick % 4) continue
    const y = mark.tick % 8 ? 10 : -10
    ctx.globalAlpha = mark.intensity * .36 * (1 - age / 27)
    ctx.fillStyle = '#fffae7'
    ctx.beginPath()
    ctx.arc(mark.x - cos * 8 - sin * y + Math.sin(mark.tick) * age * .4,
      mark.y - sin * 8 + cos * y - age * .5, 3 + age * .39, 0, 2 * Math.PI)
    ctx.fill()
  }
  ctx.restore()
}

/** Light the outer edges of the view without washing out the play or HUD. */
export function drawLights(ctx: CanvasRenderingContext2D, w: number, h: number, clock: MatchClock,
  goal: 'left' | 'right' | undefined, elapsed: number, reduced: boolean) {
  if (!goal && !clock.overtime && clock.remaining > 30000) return
  const color = goal ? goal === 'left' ? COLORS.blue : COLORS.red : clock.overtime ? COLORS.brass : '#ff7955'
  const phase = goal ? elapsed / 1000 : clock.overtime ? clock.extraSeconds : clock.remaining / 1000
  const pulse = reduced ? .5 : .5 + .5 * Math.cos(phase * Math.PI * (goal ? 3 : 2))
  const intensity = goal ? .52 : clock.overtime ? .36 : .11 + .21 * (1 - clock.remaining / 30000)
  ctx.save()
  ctx.globalAlpha = intensity * (.56 + .44 * pulse)
  for (const sign of [-1, 1]) {
    const y = sign > 0 ? 0 : h
    const glow = ctx.createLinearGradient(0, y, 0, y + sign * Math.min(160, h * .26))
    glow.addColorStop(0, color)
    glow.addColorStop(1, color + '00')
    ctx.fillStyle = glow
    ctx.fillRect(0, y, w, sign * Math.min(160, h * .26))
    ctx.fillStyle = color
    for (let x = 8; x < w; x += 38) ctx.fillRect(x, y, 31, 5 * sign)
  }
  ctx.restore()
}

export function drawReplayLabel(ctx: CanvasRenderingContext2D, width: number, height: number, button: string, progress: number) {
  ctx.save()
  const x = width / 2, y = height - 40
  ctx.fillStyle = '#122c35f5'
  ctx.beginPath()
  ctx.roundRect(x - 136, y - 22, 272, 44, 12)
  ctx.fill()
  ctx.textAlign = 'center'
  ctx.fillStyle = COLORS.cream
  ctx.font = `bold 12px ${DISPLAY_FONT}`
  ctx.fillText(`REPLAY   ½×      ·      ${button} TO SKIP`, x, y + 2)
  ctx.fillStyle = '#55737a'
  ctx.fillRect(x - 112, y + 10, 224, 2)
  ctx.fillStyle = COLORS.brass
  ctx.fillRect(x - 112, y + 10, progress * 224, 2)
  ctx.restore()
}
