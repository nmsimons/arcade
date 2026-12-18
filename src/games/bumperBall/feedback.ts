import { CELEBRATION_MS } from './match'
import type { Opponent } from './ai'
import { CPU_ROSTER } from './cpu'
import type { Match } from './match'
import type { Vector2 } from './physics'
import { FIELD } from './physics'
import { COLORS, DISPLAY_FONT, INK, drawScoreboard, drawBoostMeter } from './render'

const TAU = Math.PI * 2
const GOLD = '#ffce63'

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
}

function pointer(ctx: CanvasRenderingContext2D, x: number, color: string) {
  ctx.fillStyle = color
  ctx.strokeStyle = '#163038'
  ctx.lineWidth = 1.5
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(x, -7)
  ctx.lineTo(x + 10, 0)
  ctx.lineTo(x, 7)
  ctx.lineTo(x + 3, 0)
  ctx.closePath()
  ctx.stroke()
  ctx.fill()
}

/** Streaks follow actual velocity, including sideways drift during a boosted turn. */
export function drawDriveCues(ctx: CanvasRenderingContext2D, match: Match) {
  const { vehicle1, vehicle2 } = match
  for (const body of [vehicle1, vehicle2]) {
    const speed = Math.hypot(body.vel.x, body.vel.y)
    const strength = Math.min(1, (speed - 135) / 220)
    if (strength <= 0) continue
    const offset = 10
    const color = body === vehicle1 ? '#ff8971' : '#88d8ff'
    ctx.save()
    ctx.translate(body.pos.x, body.pos.y)
    ctx.rotate(Math.atan2(body.vel.y, body.vel.x))
    const length = 78 * strength + 24
    const fade = ctx.createLinearGradient(-length, 0, 0, 0)
    fade.addColorStop(0, color + '00')
    fade.addColorStop(1, color + 'e0')
    ctx.fillStyle = fade
    ctx.globalAlpha = strength
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo(-length, side * offset)
      ctx.lineTo(-6, side * (offset + 2))
      ctx.lineTo(-6, side * (offset - 4))
      ctx.fill()
    }
    ctx.restore()
  }
}

export function drawContact(ctx: CanvasRenderingContext2D, hit: NonNullable<Match['impact']>) {
  const t = hit.age / .24
  const color = hit.side === 'right' ? '#92dcff' : '#ff9271'
  ctx.save()
  ctx.translate(hit.x, hit.y)
  ctx.rotate(hit.angle)
  ctx.lineCap = 'round'
  ctx.globalAlpha = 1 - t
  ctx.lineWidth = 1 + hit.strength * 2
  for (const side of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      const angle = side * Math.PI / 2 + i * .52
      const start = 5 + t * (16 + hit.strength * 24)
      const end = start + (1 - t) * (6 + hit.strength * (i ? 10 : 18))
      ctx.strokeStyle = i ? color : COLORS.cream
      ctx.beginPath()
      ctx.moveTo(Math.cos(angle) * start, Math.sin(angle) * start)
      ctx.lineTo(Math.cos(angle) * end, Math.sin(angle) * end)
      ctx.stroke()
    }
  }
  if (hit.strength > .4) {
    ctx.fillStyle = GOLD
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4
      const distance = (10 + t * (30 + i % 4 * 12)) * hit.strength
      ctx.fillRect(Math.cos(a) * distance, Math.sin(a) * distance, 2.5, 2.5)
    }
  }
  ctx.restore()
}

function drawMap(ctx: CanvasRenderingContext2D, match: Match, cx: number, cy: number) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.beginPath()
  ctx.roundRect(-61, -40, 122, 80, 14)
  ctx.fillStyle = '#19373fef'
  ctx.fill()
  ctx.beginPath()
  ctx.roundRect(-48, -30, 96, 60, 5)
  ctx.fillStyle = '#416762'
  ctx.fill()
  ctx.strokeStyle = '#b5d9c781'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(0, -30)
  ctx.lineTo(0, 30)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, 0, 7, 0, TAU)
  ctx.stroke()
  for (const sign of [-1, 1]) {
    ctx.fillStyle = sign < 0 ? COLORS.red : COLORS.blue
    ctx.fillRect(sign * 48 - 2, -8, 4, 16)
  }
  const marker = (pos: Vector2, color: string, r: number) => {
    const x = pos.x / FIELD.right * 96 - 48, y = pos.y / FIELD.bottom * 60 - 30
    disc(ctx, x, y, r + 1, '#112f36')
    disc(ctx, x, y, r, color)
  }
  marker(match.vehicle1.pos, '#ff7965', 3.6)
  marker(match.vehicle2.pos, '#66c8ff', 3.6)
  marker(match.ball.pos, GOLD, 3)
  ctx.restore()
}

export function drawInstruments(ctx: CanvasRenderingContext2D, width: number, height: number, zoom: number, match: Match,
  red: number, blue: number, time: number, button: string, live: boolean, overtime = false) {
  const dx = (match.ball.pos.x - match.vehicle2.pos.x) * zoom
  const dy = (match.ball.pos.y - match.vehicle2.pos.y) * zoom
  const y = height / 2 + dy
  const r = match.ball.radius * zoom
  const offscreen = Math.abs(dx) > width / 2 || Math.abs(dy) > height / 2
  const showMap = live && width >= 360 && height >= 320
  const mapX = width - 78, mapY = height - 56
  ctx.save()
  // The offscreen locator already clears the instruments. Only fade them
  // while the actual ball is crossing behind one.
  ctx.globalAlpha = live && !offscreen && Math.abs(dx) < 175 + r && y < 84 + r ? .34 : 1
  drawScoreboard(ctx, width, red, blue, time, overtime, match.ai.opponent)
  if (live) {
    const boostX = showMap && width < 500 ? mapX - 170 : width / 2
    ctx.globalAlpha = !offscreen && Math.abs(dx + width / 2 - boostX) < 95 + r && y > height - 55 - r ? .34 : 1
    drawBoostMeter(ctx, width, height, match.boost, button, boostX)
    ctx.globalAlpha = 1
    if (showMap) {
      ctx.globalAlpha = !offscreen && Math.abs(dx + width / 2 - mapX) < 62 + r && y > mapY - 41 - r ? .28 : 1
      drawMap(ctx, match, mapX, mapY)
    }
    if (offscreen) {
      // Project along the true bearing onto a HUD-safe rectangle.
      const limitX = Math.max(1, width / 2 - 35)
      const limitY = Math.max(1, height / 2 - (dy < 0 ? 120 : showMap ? 130 : 88))
      const scale = Math.min(limitX / Math.abs(dx), limitY / Math.abs(dy))
      ctx.globalAlpha = 1
      ctx.translate(width / 2 + dx * scale, height / 2 + dy * scale)
      ctx.rotate(Math.atan2(dy, dx))
      disc(ctx, 0, 0, 15, INK)
      disc(ctx, 0, 0, 10, GOLD)
      ctx.strokeStyle = '#784928'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(-10, 0)
      ctx.lineTo(10, 0)
      ctx.moveTo(0, -10)
      ctx.quadraticCurveTo(-9, 0, 0, 10)
      ctx.stroke()
      pointer(ctx, 17, GOLD)
    }
  }
  ctx.restore()
}

export function drawGoalCelebration(ctx: CanvasRenderingContext2D, width: number, height: number, blue: boolean, elapsed: number, golden: boolean, opponent: Opponent) {
  const t = Math.max(0, elapsed / 1000)
  const color = blue ? '#92d9ff' : '#ff9882'
  const cy = Math.max(141, height * .24) - 9 * Math.exp(-8 * t)
  ctx.save()
  ctx.globalAlpha = Math.min(1, Math.max(0, (CELEBRATION_MS - elapsed) / 200))
  ctx.fillStyle = '#19373ff5'
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(width / 2 - 132, cy - 42, 264, 84, 22)
  ctx.fill()
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.font = `bold 12px ${DISPLAY_FONT}`
  ctx.fillStyle = color
  ctx.fillText(blue ? 'YOU SCORED' : `${CPU_ROSTER[opponent].name.toUpperCase()} SCORED`, width / 2, cy - 17)
  ctx.font = `900 40px ${DISPLAY_FONT}`
  ctx.fillStyle = COLORS.cream
  if (golden) {
    ctx.font = `900 28px ${DISPLAY_FONT}`
    ctx.fillStyle = GOLD
  }
  ctx.fillText(golden ? 'GOLDEN GOAL!' : 'GOAL!', width / 2, cy + 25)
  const palette = [color, GOLD, COLORS.cream]
  for (let i = 0; i < 42; i++) {
    const vx = (i % 2 ? -1 : 1) * (45 + i * 31 % 180)
    const vy = 58 + i * 67 % 215
    ctx.save()
    ctx.translate(width / 2 + Math.sign(vx) * 140 + vx * t, cy + 20 - vy * t + 235 * t * t)
    ctx.rotate(i + t * (4 + i % 7))
    ctx.fillStyle = palette[i % 3]
    ctx.fillRect(-2, -5, 4, 10)
    ctx.restore()
  }
  ctx.restore()
}
