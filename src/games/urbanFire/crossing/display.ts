import {
  drawImpactDebris,
  drawProjectile,
  drawDamageParticles,
  drawDamageSmoke,
  drawExplosion,
  drawMuzzleBurst,
} from '../combatEffects.ts'
import { destination, directions } from './directions.ts'
import { drawNavigation } from './wayfinding.ts'
import { bearing, drawThreat } from '../instruments.ts'
import { vehiclePose } from '../appearance.ts'
import type { Camera } from './camera'
import { inView } from '../spatial.ts'
import { drawSkidMarks } from '../tireEffects.ts'
import type { VehicleVisuals } from '../appearance'
import { distance } from '../navigation.ts'
import type { Vector2 } from '../types'
import { busArmor, convoyLimit, holdingAt, order } from './operation.ts'
import type { Battlefield } from '../combat'
import type { ServiceState } from './garages'
import type { Operation } from './operation'
import { labels, site, sites } from './region.ts'
import { bayPose, benefit, serviceSeconds } from './garages.ts'
import { amber, gold, ink, mint, padVisible, paper, sky, red, requiredGroup, symbol, tag } from './map.ts'

type Context = CanvasRenderingContext2D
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

export function drawCombat(
  c: Context,
  s: Battlefield & Pick<Operation, 'bullets' | 'debris'>,
  visuals: VehicleVisuals,
  view: Camera,
) {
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

// Leave the jeep, the gun line immediately ahead and other traffic clear.
function drawRoute(c: Context, s: Operation, view: Camera) {
  const path = directions(s)
  let next = 54
  c.save()
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.beginPath()
  for (let i = path.length - 1; i > 0; i--) {
    const a = path[i - 1],
      b = path[i]
    const len = distance(a, b)
    const angle = Math.atan2(b.y - a.y, b.x - a.x)
    for (; next < len; next += 105) {
      const pos = { x: b.x + ((a.x - b.x) * next) / len, y: b.y + ((a.y - b.y) * next) / len }
      if (!inView(view.bounds, pos, 10) || distance(s.jeep.pos, pos) * view.scale < 76) continue
      if (s.traffic.buses.some((bus) => distance(pos, bus.pos) < 42) || s.tanks.some((t) => distance(pos, t.pos) < 32))
        continue
      c.save()
      c.translate(pos.x, pos.y)
      c.rotate(angle)
      c.moveTo(-4, -8)
      c.lineTo(3, 0)
      c.lineTo(-4, 8)
      c.restore()
    }
    next -= len
  }
  c.strokeStyle = '#13212199'
  c.lineWidth = 6
  c.stroke()
  c.strokeStyle = '#ffcf71dd'
  c.lineWidth = 3
  c.stroke()
  c.restore()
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
  const { x, y } = view.center
  const { project, scale } = view
  const visible = (a: Vector2) => inView(view.bounds, a, 95)
  const { target } = order(s)
  const aim = destination(target)
  c.clearRect(0, 0, w, h)
  c.save()
  c.translate(w / 2, h / 2)
  c.scale(scale, scale)
  c.translate(-x, -y)
  drawSkidMarks(c, visuals.tires)
  drawRoute(c, s, view)
  for (const id of sites) {
    const pos = id === target ? aim : site(id)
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
  for (const blast of s.blasts) drawExplosion(c, blast.pos, blast.remaining, 1000)
  for (const bus of s.traffic.buses) {
    if (!visible(bus.pos) || p.stage === 'brief') continue
    const { x, y } = bus.pos
    const hp = p.busHealth[bus.index]
    c.fillStyle = ink
    c.fillRect(x - 22, y - 43, 44, 7)
    c.fillStyle = hp <= 2 || bus.hit > 0 ? red : sky
    c.fillRect(x - 20, y - 41, (40 * hp) / busArmor, 3)
  }
  c.restore()
  for (const id of sites) {
    const pos = id === target ? aim : site(id)
    if (!visible(pos) || !padVisible(s, id) || (id === p.checkpoint && id !== target)) continue
    const projected = project(pos)
    if (id === target || (target === 'checkpoint' && id === 'west')) continue
    const u = w / 2 + projected.x,
      v = h / 2 + projected.y - 65 * scale
    if (u < 0 || u > w || v < 15 || v > h - 20 || Math.hypot(u - w / 2, v - h / 2) < 50) continue
    tag(c, u, v, labels[id], mint)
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
  const group = requiredGroup(s)
  for (const t of [...s.tanks, ...s.helicopters]) {
    if (t.state !== 'active') continue
    const relevant = (!('group' in t) || t.group === group) && (range < 1300 || p.stage === 'defend')
    if (relevant || visible(t.pos) || distance(t.pos, j.pos) < 480) {
      const pos = project(t.pos)
      if (relevant && ('group' in t || p.stage === 'defend')) {
        const point = bearing(pos.x, pos.y, w, h, 30 * scale + 8)
        if (point.edge) {
          c.fillStyle = ink
          c.beginPath()
          c.arc(point.x, point.y, 9, 0, Math.PI * 2)
          c.fill()
          c.strokeStyle = gold
          c.lineWidth = 2
          c.stroke()
        } else {
          symbol(c, point.x - 18, point.y - 27 * scale - 7, 'goal', gold, 7)
        }
      }
      drawThreat(c, t, pos.x, pos.y, w, h, scale)
    }
  }

  showBays(c, s, view)
  drawNavigation(c, s, view, mapKey, pin)
  const compact = w < 780 || h < 530
  if (s.messageTime > 0)
    tag(
      c,
      w / 2,
      h - 26,
      s.flash,
      s.flash.startsWith('Bus ') ? red : paper,
      Math.min(14, (w - (compact ? 25 : 310)) / (0.62 * s.flash.length)),
    )
  else if (p.route) {
    const remaining = convoyLimit(p.route) - p.convoy
    const convoy = s.traffic.buses.length === 2 ? 'BUSES' : 'BUS'
    const waiting = remaining > 0 && p.convoy >= holdingAt(p)
    tag(
      c,
      w / 2,
      h - 26,
      (p.route === 'central' ? 'CENTRAL' : 'EAST') +
        '   /   ' +
        (waiting
          ? convoy + ' HOLDING'
          : remaining <= 0
            ? convoy + ' ABOARD'
            : 'FERRY  ' + Math.ceil(remaining / 10) + ' m'),
      gold,
    )
  } else if (!compact) {
    const hint =
      p.stage === 'brief' &&
      s.garageHints &&
      p.elapsed < 10 &&
      distance(s.jeep.pos, site('base')) < 200 &&
      s.region.garages.some((b) => b.y < site('base').y && distance(b, site('base')) < 380)
    if (hint) tag(c, w / 2, h - 26, 'Service bays north of camp  ·  Park inside for upgrades', mint)
  }
}
