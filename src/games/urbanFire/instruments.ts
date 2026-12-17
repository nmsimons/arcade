import { HIT_FLASH_MS, sight } from './combat.ts'
import type { Battlefield } from './combat'
import { MISSION_WAVES, RESUPPLY_SECONDS } from './mission.ts'
import type { Mission } from './mission'
import { JEEP_MAX_HEALTH } from './types.ts'
import type { ArmorUpgrade, Bullet, Helicopter, RepairKit, Tank } from './types'

const ink = '#101b1b', paper = '#fff6dc', amber = '#ffbe61', coral = '#ff916e'
const mint = '#b2f2d2', steel = '#a5dfff'

function stroke(ctx: CanvasRenderingContext2D, color: string, width = 2) {
  ctx.lineWidth = width + 2
  ctx.strokeStyle = '#0b1516ce'
  ctx.stroke()
  ctx.lineWidth = width
  ctx.strokeStyle = color
  ctx.stroke()
}

// Stay on the bearing from the jeep, including at the corners of a wide
// display. Reserve room above and below for the instruments and wave strip.
export function bearing(dx: number, dy: number, width: number, height: number, clearance = 0) {
  const halfX = Math.max(1, width / 2 - 19)
  const halfY = Math.max(1, height / 2 - Math.min(86, height * .25))
  const divisor = Math.max(1, Math.abs(dx) / halfX, Math.abs(dy) / halfY)
  if (divisor === 1) return { x: width/2 + dx, y: height/2 + dy, edge: false }
  // A unit crossing the instrument margin can still be visible. Keep its
  // arrow on the near side of the silhouette until the hull marker takes over.
  const fraction = Math.min(1/divisor, Math.max(0, 1 - clearance/Math.hypot(dx,dy)))
  return { x: width/2 + dx*fraction, y: height/2 + dy*fraction, edge: true }
}

function pointer(ctx: CanvasRenderingContext2D, angle: number, color: string) {
  ctx.save()
  ctx.rotate(angle)
  ctx.beginPath()
  ctx.moveTo(-4, -6)
  ctx.lineTo(3, 0)
  ctx.lineTo(-4, 6)
  stroke(ctx, color, 3)
  ctx.restore()
}

export type Display = Battlefield & { bullets: Bullet[]; kits: RepairKit[]; armor: ArmorUpgrade[] }

export function drawSight(ctx: CanvasRenderingContext2D, field: Battlefield, scale: number) {
  const { jeep } = field
  const { hit, distance } = sight(field)
  const aligned = hit?.kind === 'actor'
  ctx.save()
  ctx.rotate(jeep.angle)
  // Two short rear corners keep the scout visible against rubble or smoke,
  // and leave the barrel, windshield and steering wheels unobscured.
  ctx.beginPath()
  for (const side of [-1, 1]) {
    ctx.moveTo(-7*scale, side*15*scale)
    ctx.lineTo(-15*scale, side*15*scale)
    ctx.lineTo(-15*scale, side*10*scale)
  }
  stroke(ctx, mint, 1.5)
  const start = 20 * scale + 3
  const end = Math.min(distance, aligned ? 620 : 135) * scale
  // A slit at the muzzle shows blocked fire even when pressed nose to cover.
  if (end < start + 6) {
    ctx.beginPath()
    ctx.moveTo(start, -5)
    ctx.lineTo(start, 5)
    stroke(ctx, aligned ? amber : coral)
  } else {
    ctx.beginPath()
    for (let x = start; x < end - 8; x += 12) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x + 3, 0)
    }
    stroke(ctx, aligned ? amber : '#fff5d3cb', 1.5)
    ctx.beginPath()
    ctx.moveTo(end - 4, -5)
    ctx.lineTo(end, 0)
    ctx.lineTo(end - 4, 5)
    stroke(ctx, aligned ? amber : paper)
  }
  ctx.restore()
  if (aligned) {
    const { pos } = hit.actor
    const x = (pos.x - jeep.pos.x)*scale, y = (pos.y - jeep.pos.y)*scale
    const r = 24*scale
    ctx.beginPath()
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      ctx.moveTo(x + a*(r-6), y + b*r)
      ctx.lineTo(x + a*r, y + b*r)
      ctx.lineTo(x + a*r, y + b*(r-6))
    }
    stroke(ctx, amber)
  }
  if (jeep.hitFlash > 0 && jeep.hitBearing !== undefined) {
    const strength = jeep.hitFlash / HIT_FLASH_MS
    ctx.globalAlpha = Math.sqrt(strength)
    ctx.beginPath()
    ctx.arc(0, 0, 28*scale + 12*strength, jeep.hitBearing - .85, jeep.hitBearing + .85)
    stroke(ctx, '#ff7856', 4)
  }
}

// Enemy plate count and a double chevron while their weapon is preparing.
// Visible bearings are tied to the hull, never the shadow of a falling tank.
export function drawThreat(ctx: CanvasRenderingContext2D, actor: Tank | Helicopter, dx:number, dy:number,
  width: number, height: number, scale: number) {
  const tank = 'health' in actor
  const { x, y, edge } = bearing(dx, dy, width, height, 30*scale + 8)
  ctx.save()
  if (edge) {
    ctx.translate(x,y)
    pointer(ctx, Math.atan2(dy,dx), actor.state === 'active' ? coral : amber)
  } else if (actor.state === 'active' || (tank && actor.arrival?.landed)) {
    ctx.translate(x, y - 27*scale - 5)
    const charging = actor.losTimeMs > 0 && actor.shootCooldown < (tank ? 800 : 700)
    const count = tank ? actor.health : 1
    ctx.fillStyle = ink
    ctx.fillRect(-10,-5,20,6)
    ctx.fillStyle = charging ? paper : coral
    ctx.fillRect(-8,-3,tank ? 7 : 16,2)
    if (count === 2) ctx.fillRect(1,-3,7,2)
    ctx.beginPath()
    ctx.moveTo(-4,2); ctx.lineTo(0,5); ctx.lineTo(4,2)
    if (charging) { ctx.moveTo(-5,-12); ctx.lineTo(0,-9); ctx.lineTo(5,-12) }
    stroke(ctx, charging ? '#ff6649' : coral)
  }
  ctx.restore()
}

function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, accent: string) {
  ctx.beginPath()
  ctx.moveTo(x,y); ctx.lineTo(x+w,y); ctx.lineTo(x+w,y+h-8)
  ctx.lineTo(x+w-8,y+h); ctx.lineTo(x,y+h); ctx.closePath()
  ctx.fillStyle = '#101b1bf0'
  ctx.fill()
  ctx.fillStyle = accent
  ctx.fillRect(x,y,3,h)
}

export function drawInstruments(ctx: CanvasRenderingContext2D, field: Display, width: number, height: number,
  scale: number, score: number, wave: number, mission?: Mission) {
  const { jeep, tanks, helicopters } = field
  ctx.save()
  ctx.lineJoin = 'round'
  let active = 0, inbound = 0
  if (jeep.state === 'active') {
    ctx.save()
    ctx.translate(width/2, height/2)
    drawSight(ctx, field, scale)
    ctx.restore()
  }
  for (const actor of [...tanks, ...helicopters]) {
    if (actor.state === 'exploding') continue
    if (actor.state === 'incoming') inbound++
    else active++
    if (jeep.state === 'active') drawThreat(ctx, actor, (actor.pos.x-jeep.pos.x)*scale, (actor.pos.y-jeep.pos.y)*scale, width, height, scale)
  }

  const rest = mission?.phase === 'resupply'
  const damaged = jeep.health < JEEP_MAX_HEALTH
  const critical = jeep.health <= 1
  function supply(item: ArmorUpgrade, color: string, medical: boolean) {
    const dx = (item.pos.x - jeep.pos.x)*scale, dy = (item.pos.y - jeep.pos.y)*scale
    const { x, y, edge } = bearing(dx, dy, width, height, 18*scale + 8)
    if (!edge && item.arrival && !item.arrival.landed) return
    ctx.save()
    ctx.translate(x, y)
    if (edge) {
      pointer(ctx, Math.atan2(dy,dx), color)
      const length = Math.hypot(dx,dy)
      ctx.translate(-17*dx/length,-17*dy/length)
    } else ctx.translate(0,-18*scale-9)
    ctx.beginPath()
    if (medical) {
      ctx.moveTo(-5,0); ctx.lineTo(5,0); ctx.moveTo(0,-5); ctx.lineTo(0,5)
    } else {
      ctx.moveTo(-5,-5); ctx.lineTo(5,-5); ctx.lineTo(4,2); ctx.lineTo(0,6); ctx.lineTo(-4,2); ctx.closePath()
    }
    stroke(ctx,color,medical ? 3 : 2)
    ctx.restore()
  }
  if (rest || damaged) for (const item of field.armor) supply(item, steel, false)
  if (damaged) for (const item of field.kits) supply(item, mint, true)

  const pad = width < 600 ? 7 : 16
  const compact = width < 410
  const font = compact ? 11 : 13
  const left = compact ? 179 : 218, right = compact ? 90 : Math.min(196, Math.max(120, jeep.health*17 + 32))
  const a = width - pad - right
  panel(ctx, pad, pad, left, 55, amber)
  ctx.font = 'bold ' + font + 'px ui-monospace, Menlo, monospace'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = paper
  ctx.fillText(`WAVE ${String(wave).padStart(2,'0')} / ${MISSION_WAVES}   ${String(score).padStart(6,'0')} PTS`, pad+12, pad+17, left-22)
  ctx.fillStyle = active ? coral : rest ? mint : amber
  const shells = !active && !inbound && field.bullets.some(b => b.isEnemy)
  ctx.fillText(shells ? 'SHELLS IN FLIGHT' : `${active} HOSTILE${active === 1 ? '' : 'S'}${inbound ? ` · ${inbound} INBOUND` : ''}`, pad+12, pad+38, left-22)

  const accent = critical ? coral : jeep.health > JEEP_MAX_HEALTH ? steel : mint
  panel(ctx, a, pad, right, 55, accent)
  ctx.fillStyle = critical ? coral : paper
  ctx.fillText(`ARMOR ${jeep.health}`, a+12, pad+17, right-22)
  const slots = Math.min(12, Math.max(JEEP_MAX_HEALTH, jeep.health)), step = (right-22)/slots
  for (let i = 0; i < slots; i++) {
    ctx.fillStyle = i >= jeep.health ? '#44504c' : critical ? coral : i >= JEEP_MAX_HEALTH ? steel : mint
    ctx.fillRect(a+12+i*step,pad+34,step-3,8)
  }
  if (rest || wave === MISSION_WAVES) {
    const w = rest ? 248 : 164, h = rest ? 54 : 32
    const x = (width-w)/2, y = height-pad-h
    panel(ctx,x,y,w,h,rest ? mint : amber)
    ctx.textAlign = 'center'
    ctx.fillStyle = rest ? mint : amber
    ctx.fillText(rest ? `WAVE ${wave} SECURED` : 'FINAL ASSAULT', width/2, y+16)
    if (rest) {
      ctx.fillStyle = paper
      ctx.fillText(`RESUPPLY · NEXT WAVE IN ${Math.ceil(mission.remaining)}s`, width/2, y+36)
      ctx.fillStyle = mint
      ctx.fillRect(x,y+h-3,(w-8)*mission.remaining/RESUPPLY_SECONDS,3)
    }
  }
  if (width >= 600 && height >= 400) {
    panel(ctx,pad,height-pad-26,135,26,'#a7b2a3')
    ctx.textAlign = 'left'
    ctx.font = 'bold 11px ui-monospace, Menlo, monospace'
    ctx.fillStyle = '#d5dece'
    ctx.fillText('P / MENU · PAUSE',pad+12,height-pad-13)
  }
  ctx.restore()
}
