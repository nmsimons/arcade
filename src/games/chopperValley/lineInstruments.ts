import dialogue from './dialogue.json' with { type: 'json' }
import { hoverBlocker, type Flight } from './flight.ts'
import { highLine, lineCrew, stance } from './lineSurvey.ts'
import { alignment, type SpanLens } from './lineWork.ts'
import { surveyAreas, type FieldLens } from './fieldSurvey.ts'
import { oldRoutes, pierOffset } from './oldCrossings.ts'
import type { View } from './view.ts'

const dark = '#0b2324', cream = '#fff5dd', mint = '#83f3d2', gold = '#ffbf62'
type Paint = CanvasRenderingContext2D
function panel(c: Paint, x: number, y: number, w: number, h: number) {
  c.fillStyle = '#081e20ed'
  c.beginPath()
  c.roundRect(x, y, w, h, 9)
  c.fill()
  c.lineWidth = 1
  c.strokeStyle = '#adcfc854'
  c.stroke()
}
function label(c: Paint, text: string, x: number, y: number, size: number, color: string, width: number) {
  c.fillStyle = color
  c.font = '700 ' + size + 'px "Archivo",system-ui,sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, x, y, width)
}

// All three positions are identical on the instrument. The only orange
// in the search area comes from the actual marker geometry in WebGL.
type Rejected = { rejected?: number }
const spanRejected = (f: Flight, lens: Rejected) => lens.rejected !== undefined && f.time - lens.rejected < 2.4
export const spanPrompt = (f: Flight, lens: Rejected) =>
  spanRejected(f, lens) ? 'Ken · That one’s still there. Check again.' : 'Three orange balls per span · Report only a gap'

export function spanScope(c: Paint, v: View, f: Flight, lens: SpanLens, pad: boolean) {
  const { w, h } = v, mid = w / 2
  const { span, slot } = lens
  const compact = h < 480 || w < 560
  const width = Math.min(w - 24, 516)
  const top = compact ? 54 : 78, bottom = h - (compact ? 70 : 100)
  c.clearRect(0, 0, w, h)
  c.save()
  panel(c, mid - width / 2, top, width, 32)
  const offset = width * .336
  label(c, '‹  Dam works', mid - offset, top + 16, 13, cream, width * .3)
  label(c, 'SPAN  ' + (span + 1) + ' / ' + highLine.length, mid, top + 16, 14, mint, width * .31)
  label(c, 'Tunnel  ›', mid + offset, top + 16, 13, cream, width * .3)
  const { x, y } = v.project(...highLine[span].balls[slot])
  const r = Math.max(18, Math.min(33, v.zoom * 2.8))
  c.lineJoin = 'round'
  c.beginPath()
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    c.moveTo(x + a * r, y + b * r * .44)
    c.lineTo(x + a * r, y + b * r)
    c.lineTo(x + a * r * .44, y + b * r)
  }
  c.strokeStyle = dark
  c.lineWidth = 5
  c.stroke()
  c.strokeStyle = mint
  c.lineWidth = 2.4
  c.stroke()
  const wrong = spanRejected(f, lens)
  panel(c, mid - width / 2, bottom, width, 60)
  label(c, spanPrompt(f, lens),
    mid, bottom + 18, compact ? 14 : 16, wrong ? gold : cream, width - 24)
  label(c, pad ? 'Left stick  Select     A / ×  Report     D-pad ←  Back' : '←  →  Select        Space  Report        B  Back',
    mid, bottom + 42, 13, mint, width - 22)
  c.restore()
}

const fieldRejected = (f: Flight, lens: FieldLens) => lens.rejected !== undefined && f.time - lens.rejected < 2.3
export function fieldPrompt(f: Flight, lens: FieldLens) {
  const job = f.day?.jobs[f.day.selected]
  const wrong = fieldRejected(f, lens)
  if (lens.field === 'smoke') return job?.terms?.client === 'nate'
    ? wrong ? 'Nate · Follow the orange smoke down to the ground' : 'Nate · ' + dialogue.smoke.drill
    : wrong ? 'Fran · Follow the darker plume down to the ground' : `Fran · ${dialogue.smoke.dark}`
  return wrong ? lens.same ? 'Owen · Mark the other one too' : 'Owen · Look for two matching blocks of pale stone'
    : job?.firstPier ? 'Owen · That’s one pier.' : 'Owen · ' + dialogue.survey.both
}

export function fieldScope(c: Paint, v: View, f: Flight, lens: FieldLens, pad: boolean) {
  const { w, h } = v, mid = w / 2
  const area = surveyAreas[lens.field]
  const compact = h < 480 || w < 560
  const width = Math.min(w - 24, 516)
  const top = compact ? 43 : 74, bottom = h - (compact ? 70 : 100)
  c.clearRect(0, 0, w, h)
  c.save()
  panel(c, mid - width / 2, top, width, 32)
  const smoke = lens.field === 'smoke'
  const first = f.day?.jobs[f.day.selected]?.firstPier
  label(c, area.title.toUpperCase() + (smoke ? '   ·   FIRE WATCH' : '   ·   OWEN’S MAP'), mid, top + 16, 14, mint, width - 22)
  if (first && lens.field !== 'smoke') {
    const { pierX, pierY, z } = oldRoutes[lens.field]
    const p = v.project(pierX, pierY + first * pierOffset, z + 1.32)
    label(c, '✕', p.x, p.y, 19, dark, 40)
    label(c, '✕', p.x, p.y, 15, gold, 40)
  }
  const { x, y } = v.project(area.x + lens.x, area.y + lens.y, area.z + (smoke ? 0 : 1.32))
  const r = Math.min(32, Math.max(12, v.zoom * 3.3))
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  for (const d of [-1, 1]) {
    c.moveTo(x + d * (r + 5), y)
    c.lineTo(x + d * (r - 4), y)
    c.moveTo(x, y + d * (r + 5))
    c.lineTo(x, y + d * (r - 4))
  }
  c.strokeStyle = dark
  c.lineWidth = 4
  c.stroke()
  c.strokeStyle = mint
  c.lineWidth = 2
  c.stroke()
  c.fillStyle = cream
  c.fillRect(x - 1.5, y - 1.5, 3, 3)
  const wrong = fieldRejected(f, lens)
  const prompt = fieldPrompt(f, lens)
  panel(c, mid - width / 2, bottom, width, 60)
  label(c, prompt, mid, bottom + 18, compact ? 14 : 16, wrong ? gold : cream, width - 24)
  label(c, pad ? 'Left stick  Aim      A / ×  Mark      D-pad ←  Back' : 'Arrow keys  Aim        Space  Mark        B  Back',
    mid, bottom + 42, 13, mint, width - 22)
  c.restore()
}

// The plan view stays nose-up. Centre the sight on Ken for repairs and
// on the helicopter for patrols. A vertical tick shows the height error.
export function lineGauge(c: Paint, v: View, f: Flight, pad: boolean) {
  const crew = lineCrew(f)
  if (!crew) return
  const { job, target } = crew
  const { ahead, right, dz, distance, call, yaw, heading } = alignment(f, target)
  if (distance >= 45) return
  const scale = Math.min(1, Math.max(.72, Math.min(v.w / 730, v.h / 570)))
  const w = 166, h = 184, ink = call ? gold : mint
  c.save()
  // In portrait the right runner and tool reach right across the view.
  const narrow = v.w < 560 && v.h > 530
  c.translate(v.w - w * scale - 14, narrow ? 108 : Math.max(54, (v.h - h * scale) * .44))
  c.scale(scale, scale)
  panel(c, 0, 0, w, h)
  label(c, target.name + (target.platform ? '  ·  Ken' : ' / 7'), w / 2, 18, 14, cream, w - 16)
  c.translate(66, 83)
  const rate = 43 / Math.max(6, target.radius * 1.6, distance + target.radius)
  c.lineWidth = 1
  c.strokeStyle = '#8fb2a388'
  c.beginPath()
  c.moveTo(-47, 0); c.lineTo(47, 0)
  c.moveTo(0, -47); c.lineTo(0, 47)
  c.moveTo(70, -45); c.lineTo(70, 45)
  c.stroke()
  const lift = Math.min(7, 22 / target.height)
  const z = Math.max(-43, Math.min(43, -dz * lift))
  c.fillStyle = '#83f3d24d'
  c.fillRect(64, z - target.height * lift, 12, target.height * lift * 2)
  c.fillStyle = ink
  c.fillRect(60, z - 1, 20, 2)
  c.fillStyle = cream
  c.fillRect(58, -1, 24, 2)
  c.save()
  c.translate(right * rate, -ahead * rate)
  c.rotate(yaw)
  const r = Math.max(6, target.radius * rate)
  c.lineWidth = 2
  c.strokeStyle = ink
  c.beginPath()
  c.arc(0, 0, r, 0, 2 * Math.PI)
  if (heading < Math.PI) {
    c.moveTo(-4, -r - 2); c.lineTo(0, -r - 8); c.lineTo(4, -r - 2)
  }
  c.stroke()
  c.restore()
  c.save()
  if (target.platform) {
    // Keep the aircraft symbol and the platform dot distinct at range.
    const span = Math.max(6, rate)
    const x = -stance.y * span, y = stance.x * span
    c.strokeStyle = cream
    c.beginPath()
    c.moveTo(x, 0); c.lineTo(0, 0)
    c.stroke()
    c.beginPath()
    c.arc(0, 0, 3.5, 0, 2 * Math.PI)
    c.strokeStyle = dark
    c.stroke()
    c.fill()
    c.translate(x, y)
  }
  c.beginPath()
  c.moveTo(0, -8); c.lineTo(5, 6); c.lineTo(0, 3); c.lineTo(-5, 6); c.closePath()
  c.strokeStyle = dark
  c.stroke()
  c.fill()
  c.restore()
  c.translate(-66, -83)
  // Match the altimeter's height above the ground under the skids.
  const button = pad ? 'LB / L1' : 'H'
  const controls = f.autoHover && call ? button + '  Release hover' :
    !call && !f.autoHover && !hoverBlocker(f) ? button + '  Hold here' :
      'Hold at ' + (v.clearance + dz).toFixed(1) + ' m'
  label(c, call || 'Steady · ' + Math.ceil(target.seconds - job.dwell) + ' s', w / 2, 141, 14, ink, w - 14)
  label(c, controls, w / 2, 162, 12, cream, w - 12)
  c.fillStyle = '#617978'
  c.fillRect(10, 175, w - 20, 3)
  c.fillStyle = mint
  c.fillRect(10, 175, (w - 20) * job.dwell / target.seconds, 3)
  c.restore()
}
