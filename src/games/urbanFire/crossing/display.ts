import {
  drawImpactDebris,
  drawProjectile,
  drawDamageParticles,
  drawDamageSmoke,
  drawExplosion,
  drawMuzzleBurst,
} from '../combatEffects.ts'
import { bearing, drawThreat } from '../instruments.ts'
import { vehiclePose } from '../appearance.ts'
import type { Camera } from './camera'
import { inView } from '../spatial.ts'
import { drawSkidMarks } from '../tireEffects.ts'
import { missionTime } from '../mission.ts'
import type { VehicleVisuals } from '../appearance'
import { distance } from '../navigation.ts'
import type { Vector2 } from '../types'
import { convoyLimit, holdingAt, order, streakSeconds } from './operation.ts'
import type { Battlefield } from '../combat'
import type { ServiceState } from './garages'
import type { Operation } from './operation'
import { districtAt, labels, level, site, sites } from './region.ts'
import { bayPose, benefit, serviceSeconds } from './garages.ts'
import { amber, gold, ink, mint, padVisible, paper, red, requiredGroup, tag } from './map.ts'

type Context = CanvasRenderingContext2D
function direction(c: Context, dx: number, dy: number, color: string, caption = '') {
  const { width: w, height: h } = c.canvas
  const b = bearing(dx, dy, w, h)
  if (!b.edge) return
  c.save()
  c.translate(b.x, b.y)
  c.rotate(Math.atan2(dy, dx))
  c.fillStyle = color
  c.strokeStyle = ink
  c.lineWidth = 3
  c.beginPath()
  c.moveTo(9, 0)
  c.lineTo(-5, -8)
  c.lineTo(-5, 8)
  c.closePath()
  c.stroke()
  c.fill()
  c.restore()
  if (caption) tag(c, b.x, b.y + (dy > 0 ? -22 : 22), caption, color)
}

export function showBays(c: Context, s: ServiceState, view: Camera, showDistant = false) {
  const { width: w, height: h } = c.canvas
  const { jeep, dock, serviceTime, garageHints } = s
  if (jeep.state !== 'active') return

  // Active work and interruptions stay visible after the player learns the bays.
  if (dock && serviceTime < serviceSeconds) {
    if (!garageHints && !serviceTime && !jeep.hitFlash) return
    const color = dock.truck === undefined ? mint : amber
    const upgrade = benefit(s, dock)
    const text =
      serviceTime > 0
        ? upgrade
          ? (jeep.health < s.progress.armor ? 'Repairing + ' : 'Installing ') + upgrade.toLowerCase()
          : 'Repairing jeep'
        : jeep.hitFlash > 0
          ? 'Service interrupted'
          : 'Stop for service'
    const top = h / 2 + Math.max(48, Math.min(view.scale * 34, h / 2 - 150))
    tag(c, w / 2, top, text, color)
    c.fillStyle = ink
    c.fillRect(w / 2 - 72, top + 9, 144, 6)
    c.fillStyle = color
    c.fillRect(w / 2 - 72, top + 9, (144 * serviceTime) / serviceSeconds, 6)
    return
  }

  if (!garageHints) return
  for (const bay of s.region.garages) {
    if (bay === dock) continue
    const pad = bayPose(s, bay)
    const range = distance(jeep.pos, pad)
    if (range > 350 && !showDistant) continue
    const { x, y } = view.project(pad)
    const mobile = bay.truck !== undefined
    const color = mobile ? amber : mint
    const upgrade = benefit(s, bay)
    if (range > 350) {
      if (Math.abs(x) <= w / 2 - 18 && Math.abs(y) <= h / 2 - 40)
        tag(c, w / 2 + x, h / 2 + y - (mobile ? 30 : 37) * view.scale, upgrade ? (mobile ? 'W' : 'A') : '+', color)
      continue
    }
    const u = w / 2 + x,
      v = h / 2 + y + (y > 0 ? 1 : -1) * (view.scale * 28 + 15)
    if (u < 12 || u > w - 12 || v < 20 || v > h - 50) continue
    const name = upgrade || 'Repairs'
    tag(c, u, v, range < 115 ? 'Park here · ' + name : name, color, range < 115 ? 12 : 10)
  }
}

export function drawCombat(c: Context, s: Battlefield & Pick<Operation, 'bullets' | 'debris'>, visuals: VehicleVisuals, view: Camera) {
  const j = s.jeep
  const visible = (a: Vector2) => inView(view.bounds, a, 95)
  for (const actor of [j, ...s.tanks, ...s.helicopters]) {
    if (!visible(actor.pos)) continue
    const heli = 'rotorAngle' in actor
    if (actor.state === 'incoming') continue
    if (actor.state !== 'active') {
      drawExplosion(c, actor.pos, actor.explodeTime, actor === j ? 1500 : 1000)
      continue
    }
    const recoil = 'recoil' in actor ? actor.recoil : vehiclePose(visuals, actor).recoil
    if (recoil <= 0.02) continue
    const tank = 'turretAngle' in actor
    const angle = tank ? actor.turretAngle : actor.angle
    const reach = tank ? 29 - recoil * 3 : heli ? 16 - recoil * 2 : 18 - recoil * 1.5
    drawMuzzleBurst(
      c,
      { x: actor.pos.x + reach * Math.cos(angle), y: actor.pos.y + reach * Math.sin(angle) },
      angle,
      recoil,
    )
  }
  for (const b of s.bullets) drawProjectile(c, b)
  drawDamageSmoke(c, visuals.smoke)
  drawDamageParticles(c, visuals.sparks)
  drawImpactDebris(c, s.debris)
}

export function drawOverlay(
  c: Context,
  s: Operation,
  visuals: VehicleVisuals,
  view: Camera,
  mapKey: string,
  pin: Vector2 | null,
) {
  const { width: w, height: h } = c.canvas
  const { jeep: j, progress: p } = s
  const { x, y } = j.pos
  const { project, scale } = view
  const visible = (a: Vector2) => inView(view.bounds, a, 95)
  const { target, title, detail } = order(s)
  const aim = site(target)
  c.clearRect(0, 0, w, h)
  c.save()
  c.translate(w / 2, h / 2)
  c.scale(scale, scale)
  c.translate(-x, -y)
  drawSkidMarks(c, visuals.tires)
  for (const id of sites) {
    const pos = site(id)
    if (!visible(pos) || !padVisible(s, id) || (id === p.checkpoint && id !== target)) continue
    const active = id === target,
      color = active ? gold : mint
    c.strokeStyle = color
    c.lineWidth = 2
    c.setLineDash([14, 7])
    c.beginPath()
    c.arc(pos.x, pos.y, active ? 60 + Math.sin(p.elapsed * 3) * 3 : 50, 0, Math.PI * 2)
    c.stroke()
    c.setLineDash([])
  }
  drawCombat(c, s, visuals, view)
  c.restore()
  for (const id of sites) {
    const pos = site(id)
    if (!visible(pos) || !padVisible(s, id) || (id === p.checkpoint && id !== target)) continue
    const projected = project(pos)
    if (id === target && bearing(projected.x, projected.y, w, h).edge) continue
    const u = w / 2 + projected.x,
      v = h / 2 + projected.y - 65 * scale
    if (u < 0 || u > w || v < 15 || v > h - 20 || Math.hypot(u - w / 2, v - h / 2) < 50) continue
    tag(c, u, v, labels[id], id === target ? gold : mint)
  }
  if (j.hitFlash > 0 && j.hitBearing !== undefined) {
    c.save()
    c.strokeStyle = '#ff7557'
    c.lineWidth = 3
    c.globalAlpha = Math.sqrt(j.hitFlash / 300)
    c.beginPath()
    c.arc(w / 2, h / 2, 35 * scale, j.hitBearing - 0.85, j.hitBearing + 0.85)
    c.stroke()
    c.restore()
  }
  const range = distance(j.pos, aim)
  if (target === 'checkpoint' && y < level.river.north && x > 2700) {
    const west = project(site('west'))
    direction(c, west.x, west.y, mint, 'West Locks')
  }
  const goal = project(aim)
  if (target !== 'west' || y < aim.y)
    direction(c, goal.x, goal.y, gold, labels[target] + '  ' + Math.round(range / 10) + ' m')
  if (pin) {
    const { x: dx, y: dy } = project(pin)
    if (bearing(dx, dy, w, h).edge) direction(c, dx, dy, paper, 'PIN')
    else tag(c, w / 2 + dx, h / 2 + dy, 'PIN', paper)
  }
  const group = requiredGroup(s)
  for (const t of [...s.tanks, ...s.helicopters]) {
    if (t.state !== 'active') continue
    const relevant = (!('group' in t) || t.group === group) && (range < 1300 || p.stage === 'defend')
    if (relevant || visible(t.pos) || distance(t.pos, j.pos) < 480) {
      const pos = project(t.pos)
      drawThreat(c, t, pos.x, pos.y, w, h, scale)
    }
  }

  showBays(c, s, view)
  const compact = w < 780 || h < 480
  const a = compact ? 8 : 18,
    b = compact ? 50 : 80
  const panel = Math.min(480, w - a * 3 - (compact ? 102 : 186))
  c.textAlign = 'left'
  c.fillStyle = '#0e1b1cf0'
  c.fillRect(a, a, panel, b)
  c.fillStyle = gold
  c.fillRect(a, a, 3, b)
  c.font = 'bold 11px ui-monospace,monospace'
  c.fillText('01  /  ' + String(districtAt(j.pos)).toUpperCase(), a + 14, a + 18, panel - 22)
  c.fillStyle = paper
  c.font = 'bold 17px sans-serif'
  c.fillText(title, a + 14, a + 40, panel - 24)
  if (!compact) {
    c.font = '13px sans-serif'
    c.fillText(detail, a + 14, a + 62, panel - 24)
  }
  const right = w - a - (compact ? 102 : 186)
  c.fillStyle = '#0e1b1cf0'
  c.fillRect(right, a, w - right - a, b)
  c.fillStyle = j.health <= 2 ? red : mint
  c.font = 'bold 12px ui-monospace,monospace'
  c.fillText('ARMOR ' + j.health + '/' + p.armor, right + 12, a + 18)
  if (!compact) {
    c.fillStyle = paper
    c.fillText(missionTime(p.elapsed), right + 123, a + 18)
    for (let i = 0; i < p.armor; i++) {
      c.fillStyle = i < j.health ? mint : '#53625d'
      c.fillRect(right + 12 + i * 20, a + 29, 17, 7)
    }
    c.fillStyle = amber
    c.fillText('GUN ' + (p.weapon + 1), right + 136, a + 37)
  }
  c.fillStyle = gold
  c.fillText(mapKey + '  /  MAP', right + 12, a + (compact ? 39 : 62), w - a - right - 20)
  if (!compact) {
    c.textAlign = 'right'
    c.fillStyle = paper
    c.fillText(String(p.points).padStart(6, '0'), w - a - 12, a + 62, 78)
  }
  if (s.streak.count) {
    const time = (s.streak.until - p.elapsed) / streakSeconds
    const width = w - right - a
    const combo = Math.min(4, s.streak.count)
    const text = (compact ? '' : 'STREAK ') + '×' + combo + '  +' + s.streak.award
    c.fillStyle = ink
    c.fillRect(right, a + b + 3, width, 25)
    c.textAlign = 'center'
    c.fillStyle = time > 0.25 ? gold : amber
    c.fillText(text, right + width / 2, a + b + 19)
    c.fillRect(right, a + b + 26, width * time, 2)
  }
  if (s.messageTime > 0) tag(c, w / 2, h - 26, s.flash, paper, Math.min(14, (w - 25) / (0.62 * s.flash.length)))
  else if (p.route) {
    const remaining = convoyLimit(p.route) - p.convoy
    const waiting = remaining > 0 && p.convoy >= holdingAt(p)
    tag(
      c,
      w / 2,
      h - 26,
      (p.route === 'central' ? 'CENTRAL' : 'EAST') +
        '   /   ' +
        (waiting ? 'BUSES HOLDING' : remaining <= 0 ? 'BUSES ABOARD' : 'FERRY  ' + Math.ceil(remaining / 10) + ' m'),
      gold,
    )
  } else if (!compact) {
    const hint =
      p.stage === 'brief' &&
      s.garageHints &&
      p.elapsed < 10 &&
      distance(s.jeep.pos, site('base')) < 200 &&
      s.region.garages.some((b) => b.y < site('base').y && distance(b, site('base')) < 380)
    tag(
      c,
      w / 2,
      h - 26,
      hint ? 'Service bays north of camp  ·  Park inside for upgrades' : 'THE CROSSING    /    SOUTH RIVER COUNTY',
      hint ? mint : paper,
    )
  }
}
