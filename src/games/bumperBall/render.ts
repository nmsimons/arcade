import { CENTER, FIELD } from './physics'
import type { Ball, Bumper, Goal, Vehicle } from './physics'
import { BOOST_DURATION } from './boost'
import { DEFAULT_CAR, PICKUP, RACER } from './cars'
import type { PlayerCar } from './cars'
import type { Opponent } from './ai'
import { CPU_ROSTER } from './cpu'
import { drawCpuModel } from './cpuModels'
import type { BoostState } from './boost'
import { bodyPlane } from './appearance'
import type { VehicleAppearance } from './appearance'

export type Vector3 = { x: number; y: number; z: number }

export const INK = '#243e43'
export const COLORS = { red: '#ef6250', blue: '#409eff', brass: '#f6c85b', cream: '#fff2d5' } as const
const TAU = Math.PI * 2
export const DISPLAY_FONT = '"Trebuchet MS", "Segoe UI", sans-serif'

function gradient(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, stops: readonly string[]) {
  const paint = ctx.createLinearGradient(x1, y1, x2, y2)
  stops.forEach((color, i) => paint.addColorStop(i / (stops.length - 1), color))
  return paint
}

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(1, ry / rx)
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, rx)
  shade.addColorStop(0, '#10282b65')
  shade.addColorStop(0.65, '#10282b30')
  shade.addColorStop(1, '#10282b00')
  ctx.fillStyle = shade
  circle(ctx, 0, 0, rx)
  ctx.fill()
  ctx.restore()
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, TAU)
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
}

export function drawCourt(ctx: CanvasRenderingContext2D, goals: readonly Goal[]) {
  const { left, right, top, bottom } = FIELD
  ctx.save()
  // The tray sits on a stepped enamel base, visible at the edge of play.
  for (const [pad, color] of [[36, '#142f36'], [33, '#37565d'], [26, '#2e4b54'], [16, '#1b363e']] as const) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(left - pad, top - pad + 4, right + 2 * pad, bottom + 2 * pad, 30 + pad)
    ctx.fill()
  }
  ctx.fillStyle = gradient(ctx, left, top, right, bottom, ['#61988b', '#4d817a', '#376466'])
  ctx.beginPath()
  ctx.roundRect(left, top, right - left, bottom - top, 30)
  ctx.fill()
  const leftGoal = goals.find(goal => goal.side === 'left')
  const rightGoal = goals.find(goal => goal.side === 'right')
  ctx.beginPath()
  ctx.moveTo(left + 30, top)
  ctx.lineTo(right - 30, top)
  ctx.arcTo(right, top, right, top + 30, 30)
  if (rightGoal) {
    ctx.lineTo(right, rightGoal.pos.y - rightGoal.height / 2)
    ctx.moveTo(right, rightGoal.pos.y + rightGoal.height / 2)
  }
  ctx.lineTo(right, bottom - 30)
  ctx.arcTo(right, bottom, right - 30, bottom, 30)
  ctx.lineTo(left + 30, bottom)
  ctx.arcTo(left, bottom, left, bottom - 30, 30)
  if (leftGoal) {
    ctx.lineTo(left, leftGoal.pos.y + leftGoal.height / 2)
    ctx.moveTo(left, leftGoal.pos.y - leftGoal.height / 2)
  }
  ctx.lineTo(left, top + 30)
  ctx.arcTo(left, top, left + 30, top, 30)
  ctx.lineTo(left + 30, top)

  // A rounded, enamelled tray with a broad metal lip and a quiet satin court.
  ctx.strokeStyle = '#172c31'
  ctx.lineWidth = 24
  ctx.stroke()
  ctx.strokeStyle = gradient(ctx, 0, top, 0, bottom, ['#f9f1dc', '#a5b8b5', '#5e797d'])
  ctx.lineWidth = 18
  ctx.stroke()
  ctx.strokeStyle = '#294e50'
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.beginPath()
  ctx.roundRect(left, top, right - left, bottom - top, 30)
  ctx.clip()

  ctx.fillStyle = '#e4eed708'
  for (let x = left; x < right; x += 320) ctx.fillRect(x, top, 160, bottom - top)
  // Half-tones sit inside the field paint, well below the moving pieces.
  const light = ctx.createRadialGradient(CENTER.x, CENTER.y, 125, CENTER.x, CENTER.y, 880)
  light.addColorStop(0, '#a4ddbc16')
  light.addColorStop(.62, '#1a494800')
  light.addColorStop(1, '#12353d6a')
  ctx.fillStyle = light
  ctx.fillRect(left, top, right, bottom)
  ctx.strokeStyle = '#e8edce55'
  ctx.lineWidth = 3
  for (const goal of goals) {
    const inward = goal.side === 'left' ? 1 : -1
    ctx.beginPath()
    ctx.moveTo(goal.pos.x, goal.pos.y - goal.height / 2 - 55)
    ctx.lineTo(goal.pos.x + inward * 170, goal.pos.y - goal.height / 2 - 55)
    ctx.lineTo(goal.pos.x + inward * 170, goal.pos.y + goal.height / 2 + 55)
    ctx.lineTo(goal.pos.x, goal.pos.y + goal.height / 2 + 55)
    const team = goal.side === 'left' ? COLORS.red : COLORS.blue
    ctx.fillStyle = gradient(ctx, goal.pos.x, 0, goal.pos.x + inward * 170, 0, [team + '44', team + '0a'])
    ctx.fill()
    ctx.stroke()
    ctx.save()
    ctx.translate(goal.pos.x, goal.pos.y)
    ctx.scale(inward, 1)
    ctx.beginPath()
    ctx.arc(119, 0, 99, -1.02, 1.02)
    ctx.stroke()
    ctx.strokeStyle = team
    ctx.lineCap = 'round'
    ctx.lineWidth = 6
    for (const side of [-1, 1]) {
      line(ctx, 10, side * 175, 65, side * 175)
      line(ctx, 10, side * 175, 10, side * 145)
    }
    ctx.restore()
  }
  ctx.setLineDash([12, 18])
  line(ctx, CENTER.x, 24, CENTER.x, bottom - 24)
  ctx.setLineDash([])
  circle(ctx, CENTER.x, CENTER.y, 118)
  ctx.fillStyle = '#e8edce08'
  ctx.fill()
  ctx.stroke()
  circle(ctx, CENTER.x, CENTER.y, 4)
  ctx.fillStyle = '#e8edce85'
  ctx.fill()

  // Printed tick marks and paired arrows echo the mechanical scoreboard.
  ctx.save()
  ctx.translate(CENTER.x, CENTER.y)
  ctx.lineWidth = 2
  ctx.strokeStyle = '#fff2d542'
  ctx.beginPath()
  for (let i = 0; i < 60; i++) {
    const angle = i * TAU / 60
    const x = Math.cos(angle), y = Math.sin(angle)
    const reach = i % 5 ? 130 : 137
    ctx.moveTo(x * 125, y * 125)
    ctx.lineTo(x * reach, y * reach)
  }
  ctx.stroke()
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.scale(side, 1)
    ctx.strokeStyle = side < 0 ? '#ffac9073' : '#94d6ff73'
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.arc(0, 0, 110, -.9, .9)
    ctx.stroke()
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#f7f1cf40'
    for (const x of [300, 319, 338]) {
      ctx.beginPath()
      ctx.moveTo(x, -15)
      ctx.lineTo(x + 11, 0)
      ctx.lineTo(x, 15)
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.restore()

  // Solid team-colored rubber inserts on the inside edge of the rail.
  ctx.lineCap = 'round'
  ctx.lineWidth = 5
  for (let x = 80; x < right; x += 160) {
    for (const y of [6, bottom - 6]) {
      ctx.strokeStyle = x < CENTER.x ? COLORS.red : COLORS.blue
      line(ctx, x - 16, y, x + 16, y)
    }
  }
  ctx.restore()
}

export function drawGoal(ctx: CanvasRenderingContext2D, goal: Goal) {
  const { x, y } = goal.pos
  const sign = goal.side === 'left' ? -1 : 1
  const top = y - goal.height / 2, bottom = y + goal.height / 2
  const back = x + sign * goal.depth, left = Math.min(x, back)
  const color = goal.side === 'left' ? COLORS.red : COLORS.blue
  ctx.save()
  ctx.fillStyle = '#172f384d'
  ctx.beginPath()
  ctx.roundRect(left + 4, top + 6, goal.depth, goal.height, 6)
  ctx.fill()
  // A shallow pocket of woven netting continues past the open end wall.
  ctx.fillStyle = gradient(ctx, x, y, back, y, ['#527d76', '#2e5055'])
  ctx.beginPath()
  ctx.roundRect(left, top, goal.depth, goal.height, 6)
  ctx.fill()
  // The back and side supports are rounded painted metal; the mouth stays open.
  ctx.beginPath()
  ctx.moveTo(x, top)
  ctx.lineTo(back, top)
  ctx.lineTo(back, bottom)
  ctx.lineTo(x, bottom)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#203e48'
  ctx.lineWidth = 10
  ctx.stroke()
  ctx.strokeStyle = color
  ctx.lineWidth = 6
  ctx.stroke()
  ctx.strokeStyle = '#fff2d5c0'
  ctx.lineWidth = 2
  line(ctx, x, top - 1, back, top - 1)
  // The painted line is the scoring plane, directly beneath the crossbar.
  ctx.strokeStyle = '#fff2d5a0'
  ctx.lineWidth = 3
  line(ctx, x, top, x, bottom)
  ctx.restore()
}

/** Netting, raised posts and crossbar sit above cars and the ball in the pocket. */
export function drawGoalFrame(ctx: CanvasRenderingContext2D, goal: Goal, time: number, scoring: boolean, ball?: Ball) {
  const { x, y } = goal.pos
  const sign = goal.side === 'left' ? -1 : 1
  const raisedX = x - sign * 8, top = y - goal.height / 2, bottom = y + goal.height / 2
  ctx.save()
  const back = x + sign * goal.depth
  ctx.save()
  ctx.beginPath()
  ctx.rect(Math.min(x, back), top, goal.depth, goal.height)
  ctx.clip()
  ctx.strokeStyle = scoring ? '#fff6dcbf' : '#e4eee090'
  ctx.lineWidth = 1.2
  // Stretch a patch of mesh around the actual contact. Keep its upper,
  // lower and back anchors fixed and damp the oscillation after the shot.
  const stretch = scoring && ball ? 9 + Math.sin(time * 26) * 13 * Math.exp(-4 * time) : 0
  const meshPoint = (offset: number, netY: number) => {
    const netX = x + sign * offset
    if (!stretch || !ball) { ctx.lineTo(netX, netY); return }
    const dy = netY - ball.pos.y
    const bulge = Math.exp(-((netX - ball.pos.x) ** 2 + dy * dy) / 1900)
      * Math.sin(Math.PI * offset / goal.depth) * Math.min(1, (netY - top) / 25, (bottom - netY) / 25)
    ctx.lineTo(netX + sign * stretch * bulge, netY + dy * .27 * bulge)
  }
  ctx.beginPath()
  for (let offset = 0; offset <= goal.depth; offset += 15) {
    ctx.moveTo(x + sign * offset, top)
    if (stretch) for (let yy = top + 8; yy < bottom; yy += 8) meshPoint(offset, yy)
    ctx.lineTo(x + sign * offset, bottom)
  }
  for (let yy = top + 10; yy < bottom; yy += 16) {
    ctx.moveTo(x, yy)
    if (stretch) for (let offset = 6; offset < goal.depth; offset += 6) meshPoint(offset, yy)
    ctx.lineTo(back, yy)
  }
  ctx.stroke()
  ctx.restore()
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x, top)
  ctx.lineTo(raisedX, top - 10)
  ctx.lineTo(raisedX, bottom - 10)
  ctx.lineTo(x, bottom)
  ctx.strokeStyle = '#253e4655'
  ctx.lineWidth = 17
  ctx.stroke()
  ctx.strokeStyle = gradient(ctx, raisedX - 7, 0, raisedX + 7, 0, ['#849d9f', '#fffdf0', '#c8d8d2'])
  ctx.lineWidth = goal.postRadius * 2
  ctx.stroke()
  ctx.strokeStyle = goal.side === 'left' ? COLORS.red : COLORS.blue
  ctx.lineWidth = 8
  for (const end of [top, bottom]) {
    line(ctx, raisedX, end - 10, raisedX, end - 10 + (end === top ? 18 : -18))
    circle(ctx, x, end, goal.postRadius)
    ctx.fillStyle = '#e9efdf'
    ctx.fill()
  }
  ctx.restore()
}
export function drawBumper(ctx: CanvasRenderingContext2D, bumper: Bumper) {
  const { x, y } = bumper.pos
  const hit = Math.max(0, bumper.hitTimer / 200)
  ctx.save()
  if (hit) {
    const lamp = ctx.createRadialGradient(x, y, 15, x, y, 47)
    lamp.addColorStop(0, '#ffec75dc')
    lamp.addColorStop(1, '#ffcc4300')
    ctx.globalAlpha = hit
    ctx.fillStyle = lamp
    ctx.fillRect(x - 47, y - 47, 94, 94)
    ctx.globalAlpha = 1
  }
  circle(ctx, x, y, bumper.radius + 4)
  ctx.lineWidth = 2
  ctx.strokeStyle = '#163b403d'
  ctx.stroke()
  shadow(ctx, x + 3, y + 5, bumper.radius + 7, bumper.radius + 3)
  ctx.strokeStyle = '#596e75'
  ctx.lineWidth = 1.5
  circle(ctx, x, y, bumper.radius)
  ctx.fillStyle = gradient(ctx, x - 15, y - 20, x + 15, y + 20,
    ['#f5fbef', '#b6c9c9', '#657e89', '#e1ebe2', '#637b83'])
  ctx.fill()
  ctx.stroke()
  // Compress around the shared center so the face stays inside the concentric rings.
  ctx.translate(x, y)
  const squeeze = hit * Math.cos((1 - hit) * 9)
  ctx.rotate(hit * Math.sin((1 - hit) * 12) * .28)
  ctx.scale(1 + squeeze * .17, 1 - squeeze * .22)
  circle(ctx, 0, 0, 16)
  ctx.fillStyle = '#76542e'
  ctx.fill()
  const plastic = ctx.createRadialGradient(-6, -8, 1, 0, 0, 17)
  plastic.addColorStop(0, hit ? '#fffad9' : '#fff1a0')
  plastic.addColorStop(0.45, '#ffd65d')
  plastic.addColorStop(0.78, '#efb435')
  plastic.addColorStop(1, '#c88726')
  circle(ctx, 0, -1, 15)
  ctx.fillStyle = plastic
  ctx.fill()
  ctx.strokeStyle = '#fff9cfbf'
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(0, -1, 12, Math.PI * 1.1, Math.PI * 1.6)
  ctx.stroke()
  ctx.fillStyle = '#684123'
  for (const eye of [-5, 5]) {
    ctx.beginPath()
    ctx.ellipse(eye, -4, 1.7, hit ? 1 : 2.5, 0, 0, TAU)
    ctx.fill()
  }
  ctx.strokeStyle = '#684123'
  ctx.lineWidth = 1.7
  ctx.beginPath()
  if (hit > .28) {
    ctx.ellipse(0, 4, 3, 3.8, 0, 0, TAU)
    ctx.fill()
  } else {
    ctx.arc(0, -1, 7, 0.2 * Math.PI, 0.8 * Math.PI)
    ctx.stroke()
  }
  ctx.restore()

  if (hit > 0) {
    ctx.save()
    ctx.globalAlpha = hit * 0.7
    ctx.strokeStyle = COLORS.brass
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    for (let i = 0; i < 6; i++) {
      const angle = i * TAU / 6
      const reach = bumper.radius + 5 + (1 - hit) * 15
      line(ctx, x + Math.cos(angle) * reach, y + Math.sin(angle) * reach,
        x + Math.cos(angle) * (reach + 5), y + Math.sin(angle) * (reach + 5))
    }
    ctx.restore()
  }
}

function cross(a: Vector3, b: Vector3): Vector3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }
}

function normalize(v: Vector3): Vector3 {
  const length = Math.hypot(v.x, v.y, v.z) || 1
  return { x: v.x / length, y: v.y / length, z: v.z / length }
}

// Fixed points on the hide rotate with the seams, without random noise per frame.
const LEATHER_GRAIN = Array.from({ length: 520 }, (_, i) => {
  const z = 1 - 2 * (i + 0.5) / 520
  const radius = Math.sqrt(1 - z * z)
  const angle = i * 2.399963229728653
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, z }
})

export function drawBall(ctx: CanvasRenderingContext2D, ball: Ball, axis: Vector3, spin: number) {
  const { x, y } = ball.pos
  const r = ball.radius
  if (r <= 0) return
  ctx.save()
  shadow(ctx, x + r * 0.14, y + r * 0.22, r * 1.17, r * 1.02)
  const leather = ctx.createRadialGradient(x - r * 0.36, y - r * 0.42, r * 0.04, x, y, r * 1.1)
  leather.addColorStop(0, '#f5d69b')
  leather.addColorStop(0.38, '#dbab6a')
  leather.addColorStop(0.72, '#b67a42')
  leather.addColorStop(0.94, '#85512f')
  leather.addColorStop(1, '#6b412c')
  circle(ctx, x, y, r)
  ctx.fillStyle = leather
  ctx.fill()
  ctx.strokeStyle = '#70492f'
  ctx.lineWidth = Math.max(0.5, r * 0.025)
  ctx.stroke()
  ctx.clip()

  const k = normalize(axis)
  const cos = Math.cos(spin), sin = Math.sin(spin)
  const rotate = (point: Vector3): Vector3 => {
    const dot = k.x * point.x + k.y * point.y + k.z * point.z
    const c = cross(k, point)
    return {
      x: point.x * cos + c.x * sin + k.x * dot * (1 - cos),
      y: point.y * cos + c.y * sin + k.y * dot * (1 - cos),
      z: point.z * cos + c.z * sin + k.z * dot * (1 - cos),
    }
  }
  ctx.fillStyle = '#633c2428'
  ctx.beginPath()
  for (const point of LEATHER_GRAIN) {
    const p = rotate(point)
    if (p.z <= 0.08) continue
    const size = r * 0.014 * Math.sqrt(p.z)
    // At normal zoom the grain is subpixel. Batch tiny dabs into one
    // path instead of tessellating hundreds of individual ellipses.
    ctx.rect(x + p.x * r - size, y + p.y * r - size * .6, size * 2, size * 1.2)
  }
  ctx.fill()

  // Recessed panel seams and pale thread stay on the visible face of the sphere.
  for (const normal of [{ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, normalize({ x: 0.6, y: 0.3, z: 1 })]) {
    const n = rotate(normal)
    const a = normalize(cross(n, Math.abs(n.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 0, y: 1, z: 0 }))
    const b = cross(n, a)
    ctx.beginPath()
    let started = false
    for (let i = 0; i <= 64; i++) {
      const t = i * TAU / 64
      const px = a.x * Math.cos(t) + b.x * Math.sin(t)
      const py = a.y * Math.cos(t) + b.y * Math.sin(t)
      const pz = a.z * Math.cos(t) + b.z * Math.sin(t)
      if (pz < 0.02) { started = false; continue }
      if (started) ctx.lineTo(x + px * r, y + py * r)
      else ctx.moveTo(x + px * r, y + py * r)
      started = true
    }
    ctx.strokeStyle = '#714327b0'
    ctx.lineWidth = Math.max(0.5, r * 0.055)
    ctx.stroke()
    ctx.strokeStyle = '#ffe0abac'
    ctx.lineWidth = Math.max(0.3, r * 0.018)
    ctx.setLineDash([r * 0.035, r * 0.055])
    ctx.stroke()
    ctx.setLineDash([])
  }
  ctx.restore()
}

export function drawVehicle(ctx: CanvasRenderingContext2D, vehicle: Vehicle, time: number, appearance: VehicleAppearance, boosting = false,
  compression = 0, opponent: Opponent = 'Classic', playerCar: PlayerCar = DEFAULT_CAR) {
  const cpu = vehicle.side === 'left'
  const { chassis, paint } = playerCar
  const racer = !cpu && chassis === RACER, pickup = !cpu && chassis === PICKUP
  ctx.save()
  ctx.translate(vehicle.pos.x, vehicle.pos.y)
  shadow(ctx, 3, 5, 23, 17)
  ctx.rotate(vehicle.angle)
  ctx.lineJoin = 'round'
  const body = bodyPlane(appearance, 5 - compression * 3)
  const canopy = bodyPlane(appearance, 9 - compression * 5)
  if (boosting) {
    // Rounded, filled flame tongues keep the boost bright and playful.
    ctx.save()
    ctx.transform(...body)
    ctx.lineCap = 'round'
    for (const side of [-1, 1]) {
      const y = side * 4
      const phase = side * 1.7
      const flicker = 1 + Math.sin(time * 43 + phase) * 0.12 + Math.sin(time * 67 + phase) * 0.07
      const length = 18 * flicker
      const curl = Math.sin(time * 31 + phase) * 1.1
      ctx.beginPath()
      ctx.moveTo(-14, y - 1.6)
      ctx.quadraticCurveTo(-20, y - 3, -14 - length * 0.55, y - 0.8)
      ctx.lineTo(-14 - length, y + curl)
      ctx.lineTo(-14 - length * 0.55, y + 1)
      ctx.quadraticCurveTo(-19, y + 2.5, -14, y + 1.6)
      ctx.closePath()
      ctx.fillStyle = gradient(ctx, -14 - length, y, -14, y, ['#f16f35', '#ffc754', '#fff3b5'])
      ctx.fill()
      ctx.strokeStyle = '#fff0cd'
      ctx.lineWidth = 2
      line(ctx, -14, y, -14 - length * 0.58, y + curl * 0.3)
    }
    ctx.restore()
  }
  ctx.strokeStyle = '#172b34'
  ctx.lineWidth = 1
  const monster = cpu && opponent === 'Keeper'
  const tireLength = monster ? 12 : pickup ? 11 : 10
  const tireWidth = monster ? 10 : pickup ? 8 : racer ? 6 : 7
  const spin = Math.max(0, Math.min(1, (Math.hypot(vehicle.vel.x, vehicle.vel.y) - 60) / 300))
  for (const tx of [-7, 7]) {
    for (const ty of [-10, 10]) {
      ctx.save()
      ctx.translate(tx, ty)
      if (tx > 0) ctx.rotate(appearance.steer)
      const flex = Math.sin(vehicle.wheelAngle * 0.45 + tx * 0.1 + ty * 0.1)
      const bulge = spin * (0.7 + flex * 0.15)
      const length = tireLength / 2 + spin * 0.3
      const width = tireWidth / 2
      const corner = 1.3
      // Soft shoulders remain rounded at rest; rolling adds a little sidewall flex.
      ctx.beginPath()
      ctx.moveTo(-length + corner, -width)
      ctx.quadraticCurveTo(0, -width - bulge * 2, length - corner, -width)
      ctx.quadraticCurveTo(length, -width, length, -width + corner)
      ctx.quadraticCurveTo(length + spin * .3, 0, length, width - corner)
      ctx.quadraticCurveTo(length, width, length - corner, width)
      ctx.quadraticCurveTo(0, width + bulge * 2, -length + corner, width)
      ctx.quadraticCurveTo(-length, width, -length, width - corner)
      ctx.quadraticCurveTo(-length - spin * .3, 0, -length, -width + corner)
      ctx.quadraticCurveTo(-length, -width, -length + corner, -width)
      ctx.closePath()
      ctx.fillStyle = gradient(ctx, 0, -width, 0, width, ['#54616a', '#27333e', '#131f29'])
      ctx.fill()
      ctx.stroke()
      ctx.save()
      ctx.clip()
      ctx.strokeStyle = '#66737a90'
      ctx.lineWidth = 0.7
      for (let i = -2; i <= 2; i++) {
        const offset = i * 3 + (vehicle.wheelAngle * 3) % 3
        ctx.beginPath()
        ctx.moveTo(offset, -width - bulge)
        ctx.quadraticCurveTo(offset + spin * 0.4, 0, offset, width + bulge)
        ctx.stroke()
      }
      ctx.restore()
      ctx.restore()
    }
  }
  // The rubber skirt and tires stay planted. The upper body rides on suspension.
  ctx.strokeStyle = cpu ? COLORS.red : COLORS.blue
  ctx.beginPath()
  ctx.roundRect(-14, -8, 29, 16, 6)
  ctx.fillStyle = '#23333c'
  ctx.fill()
  ctx.strokeStyle = '#7d9298'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.strokeStyle = '#a6b9ba'
  ctx.lineWidth = 1
  for (const [x, y] of [[-10, -5], [-10, 5], [10, -5], [10, 5]]) {
    line(ctx, x * 1.2, y * 1.4, body[0] * x + body[2] * y + body[4], body[3] * y + body[5])
  }
  if (cpu) {
    drawCpuModel(ctx, opponent, vehicle.angle, appearance, compression)
    ctx.restore()
    return
  }

  // A fixed overhead light sweeps across the lacquer as the car turns.
  const lightX = -Math.cos(vehicle.angle) * 0.6 - Math.sin(vehicle.angle) * 0.8
  const lightY = Math.sin(vehicle.angle) * 0.6 - Math.cos(vehicle.angle) * 0.8
  const lacquer = gradient(ctx, lightX * 12, lightY * 9, -lightX * 12, -lightY * 9,
    ['#f1ffff', paint.body, paint.body, paint.shade])
  const chrome = gradient(ctx, 12, -7, 16, 7, ['#f4faef', '#d0dede', '#819ba4'])
  const panel = (x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, edge = paint.shade) => {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    ctx.fillStyle = fill
    ctx.fill()
    ctx.strokeStyle = edge
    ctx.lineWidth = .8
    ctx.stroke()
  }

  ctx.save()
  ctx.transform(...body)
  ctx.scale(1 - compression * .13, 1 + compression * .1)
  ctx.lineCap = 'round'
  if (racer) {
    // Open-wheel single seater with a tapered nose and two wing elements.
    panel(-11, -7.5, 15, 15, 3, lacquer)
    panel(-15, -11, 4.5, 22, 1.5, lacquer)
    panel(11, -10, 4, 20, 1.5, lacquer)
    ctx.fillStyle = paint.trim
    ctx.fillRect(-14, -10, 1.5, 20)
    ctx.fillRect(13, -9, 1, 18)
    ctx.beginPath()
    ctx.moveTo(-10, -5)
    ctx.lineTo(0, -6)
    ctx.lineTo(15, -2)
    ctx.lineTo(15, 2)
    ctx.lineTo(0, 6)
    ctx.lineTo(-10, 5)
    ctx.closePath()
    ctx.fillStyle = lacquer
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = paint.trim
    ctx.fillRect(-10, -1, 25, 2)
    for (const y of [-8, 6]) {
      ctx.fillStyle = '#fffae0'
      ctx.fillRect(11.7, y, 2.6, 2)
    }
  } else if (pickup) {
    // Square fenders, ribbed open bed, twin hood stripes and brush guard.
    panel(-14, -10, 28, 20, 2.5, lacquer)
    panel(-12, -8, 10, 16, 1, '#1c3343')
    ctx.fillStyle = '#456376'
    for (let y = -6; y <= 6; y += 3) ctx.fillRect(-11, y - .5, 8, 1)
    for (const y of [-1, 1]) {
      ctx.fillStyle = paint.trim
      ctx.fillRect(7, y * 3 - 1.2, 6, 2.4)
      panel(10, y * 7 - 1.5, 3, 3, .5, '#fff3c7', '#23333c')
    }
    panel(13.5, -10, 2.5, 20, 1, chrome, '#23333c')
    for (const y of [-6, 4]) {
      ctx.fillStyle = '#23333c'
      ctx.fillRect(13, y, 3.6, 2)
    }
  } else {
    panel(-11, -6, 23, 12, 5, lacquer)
    ctx.save()
    ctx.clip()
    ctx.fillStyle = paint.trim
    ctx.fillRect(-12, -1.25, 25, 2.5)
    ctx.restore()
    ctx.strokeStyle = '#fff9e4a0'
    ctx.lineWidth = 1.1
    line(ctx, -6, -4.6, 5, -4.6)

    // Two warm headlamps and a broad spring bumper.
    for (const y of [-4, 4]) {
      ctx.fillStyle = '#384752'
      circle(ctx, 10, y, 2)
      ctx.fill()
      ctx.fillStyle = '#fff3c7'
      circle(ctx, 10.5, y - 0.3, 1.35)
      ctx.fill()
    }
    ctx.strokeStyle = '#203540'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(13, -7)
    ctx.quadraticCurveTo(18, 0, 13, 7)
    ctx.stroke()
    ctx.strokeStyle = chrome
    ctx.lineWidth = 2
    ctx.stroke()
    const speed = Math.min(1, Math.hypot(vehicle.vel.x, vehicle.vel.y) / 220)
    const wobble = Math.sin(time * 19) * speed * 2
    ctx.strokeStyle = '#d1ded7'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(-8, -3)
    ctx.quadraticCurveTo(-12 - speed * 2, -9, -11 - speed * 4 + wobble, -14)
    ctx.stroke()
    circle(ctx, -11 - speed * 4 + wobble, -14, 1.7)
    ctx.fillStyle = COLORS.brass
    ctx.fill()
  }
  ctx.fillStyle = COLORS.blue
  ctx.fillRect(-14, -3, 2, 6)
  ctx.fillStyle = '#ffbd98'
  ctx.fillRect(-14, -5, 2, 2)
  ctx.fillRect(-14, 3, 2, 2)
  ctx.restore()

  // Raised cockpit shifts farther than the body, keeping the tilt legible.
  ctx.save()
  ctx.transform(...canopy)
  const glass = gradient(ctx, -4, -5, 2, 5, ['#b5e7ea', '#487986', '#233e57'])
  if (pickup) {
    panel(-3, -8, 12, 16, 2, glass)
    panel(-2, -7, 7, 14, 1, lacquer)
    for (const y of [-4, 0, 4]) panel(-2, y - 1.2, 2, 2.4, .6, '#ffe2a1', '#23333c')
  } else {
    if (racer) panel(-7, -3.5, 12, 7, 3.5, glass)
    else panel(-6, -4.5, 9, 9, 3, glass)
    ctx.clip()
    ctx.strokeStyle = '#eefcfa8f'
    ctx.lineWidth = 1.8
    line(ctx, -6, -1, 0, -5)
  }
  ctx.restore()
  ctx.restore()
}

export function drawScoreboard(ctx: CanvasRenderingContext2D, width: number, red: number, blue: number, timeLeft: number, overtime = false, opponent: Opponent = 'Classic') {
  const center = width / 2
  const half = Math.min(174, (width - 24) / 2)
  const side = half * 0.69
  ctx.save()
  ctx.fillStyle = '#18353b45'
  ctx.beginPath()
  ctx.roundRect(center - half, 21, half * 2, 66, 17)
  ctx.fill()
  ctx.fillStyle = gradient(ctx, 0, 16, 0, 82, ['#fff8e8', '#e7dfc9'])
  ctx.strokeStyle = '#fff9e9'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(center - half, 16, half * 2, 66, 17)
  ctx.fill()
  ctx.stroke()
  ctx.lineCap = 'round'
  ctx.lineWidth = 4
  for (const sign of [-1, 1]) {
    ctx.strokeStyle = sign < 0 ? COLORS.red : COLORS.blue
    line(ctx, center + sign * (half - 10), 37, center + sign * (half - 10), 61)
  }
  ctx.lineWidth = 1
  ctx.strokeStyle = '#75898640'
  for (const sign of [-1, 1]) line(ctx, center + sign * half * 0.35, 31, center + sign * half * 0.35, 65)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.font = `bold 11px ${DISPLAY_FONT}`
  ctx.fillStyle = '#b44136'
  const name = CPU_ROSTER[opponent].name.toUpperCase()
  ctx.fillText(width < 350 ? name : `${name} · ${opponent.toUpperCase()}`, center - side, 34, half * .62 - 20)
  ctx.fillStyle = '#2469ab'
  ctx.fillText('YOU', center + side, 34)
  ctx.font = `bold 28px ${DISPLAY_FONT}`
  ctx.fillText(String(blue), center + side, 66)
  ctx.fillStyle = '#b44136'
  ctx.fillText(String(red), center - side, 66)
  const seconds = Math.ceil(timeLeft / 1000)
  ctx.font = `bold 23px ${DISPLAY_FONT}`
  ctx.fillStyle = seconds <= 30 ? '#b44136' : '#344e55'
  if (overtime) ctx.font = `900 19px ${DISPLAY_FONT}`
  ctx.fillText(overtime ? 'OT' : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`, center, 52)
  ctx.fillStyle = '#60746f'
  ctx.font = `bold 9px ${DISPLAY_FONT}`
  ctx.fillText(overtime ? 'GOLDEN GOAL' : seconds <= 30 ? 'FINAL SECONDS' : 'REMAINING', center, 67)
  ctx.restore()
}

export function drawBoostMeter(ctx: CanvasRenderingContext2D, width: number, height: number, boost: BoostState, button: string, center = width / 2) {
  const active = boost.activeRemaining > 0
  const ready = !active && boost.cooldownRemaining <= 0
  const progress = active ? boost.activeRemaining / BOOST_DURATION : 1 - boost.cooldownRemaining / boost.cooldown
  const barWidth = Math.min(156, width - 32)
  const x = center - barWidth / 2
  const y = height - 22
  const label = active ? 'BOOSTING' : ready ? `BOOST READY · ${button}` : `BOOST · ${Math.max(.1, boost.cooldownRemaining).toFixed(1)}s`
  ctx.save()
  ctx.fillStyle = '#203b45ed'
  ctx.beginPath()
  ctx.roundRect(x - 17, y - 32, barWidth + 34, 46, 14)
  ctx.fill()
  ctx.fillStyle = active ? COLORS.brass : COLORS.cream
  ctx.font = `bold 11px ${DISPLAY_FONT}`
  ctx.textAlign = 'center'
  ctx.fillText(label, center, y - 9)
  ctx.strokeStyle = '#101f2b'
  ctx.lineWidth = 6
  ctx.lineCap = 'round'
  line(ctx, x, y, x + barWidth, y)
  ctx.strokeStyle = gradient(ctx, 0, y - 3, 0, y + 3,
    active ? ['#ffefb6', '#edb246'] : ['#a1e0ff', '#429ded'])
  if (progress > 0) line(ctx, x, y, x + barWidth * progress, y)
  ctx.restore()
}
