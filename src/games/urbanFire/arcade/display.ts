import { drawInstruments } from '../instruments.ts'
import { drawSkidMarks } from '../tireEffects.ts'
import { drawTankArrivalGround, drawTankCanopy } from '../reinforcementRender.ts'
import { drawCombat, showBays } from '../crossing/display.ts'
import { amber, ink, paper, tag } from '../crossing/map.ts'
import { streakSeconds } from '../crossing/operation.ts'
import type { Camera } from '../crossing/camera'
import type { Battle } from './battle'

export function drawArcade(c: CanvasRenderingContext2D, s: Battle, view: Camera) {
  const { width: w, height: h } = c.canvas
  const { progress: p, visuals, streak } = s
  c.clearRect(0, 0, w, h)
  c.save()
  c.translate(w / 2, h / 2)
  c.scale(view.scale, view.scale)
  c.translate(-view.center.x, -view.center.y)
  drawSkidMarks(c, visuals.tires)
  for (const tank of s.tanks) if (tank.state === 'incoming') drawTankArrivalGround(c, tank)
  drawCombat(c, s, visuals, view)
  for (const tank of s.tanks) if (tank.state === 'incoming') drawTankCanopy(c, tank)
  c.restore()
  c.save()
  showBays(c, s, view, true)
  if (s.messageTime > 0) tag(c, w / 2, h - 95, s.flash, paper)
  if (streak.count) {
    const x = w < 600 ? 7 : 16
    tag(c, x + 62, x + 72, '×' + Math.min(4, streak.count) + '  +' + streak.award, amber)
    c.fillStyle = ink
    c.fillRect(x + 12, x + 80, 100, 4)
    c.fillStyle = amber
    c.fillRect(x + 12, x + 80, (100 * Math.max(0, streak.until - p.elapsed)) / streakSeconds, 3)
  }
  c.restore()
  drawInstruments(c, s, w, h, view.scale, p.points, p.wave, p, view.center)
}
