import { camera, type Camera } from './crossing/camera.ts'
import { drawExplosion, drawImpactDebris, stepImpactDebris } from './combatEffects.ts'
import { clamp } from './navigation.ts'
import type { ArmorSoundSystem } from './sound'
import type { Debris, Helicopter, Jeep, Tank, Vector2 } from './types'

type Context = CanvasRenderingContext2D
type Scene = { jeep: Jeep; tanks: Tank[]; helicopters: Helicopter[]; debris: Debris[] }
const impactSpeed = 0.8
const impactSeconds = 1 / impactSpeed
const smooth = (t: number) => {
  const k = clamp(t, 0, 1)
  return k * k * (3 - 2 * k)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Combat ends immediately. Only presentation time advances after the win,
// so the last hit, debris and ferry can play without touching a saved run.
export function createFinale(s: Scene, buses: number, reduced: boolean) {
  const blasts = [...s.tanks, ...s.helicopters]
    .filter((a) => a.state === 'exploding')
    .map((a) => ({ pos: { ...a.pos }, remaining: a.explodeTime }))
    .sort((a, b) => b.remaining - a.remaining)
  return {
    origin: { ...s.jeep.pos },
    blasts,
    debris: structuredClone(s.debris),
    buses,
    reduced,
    time: 0,
    duration: reduced ? 2.25 : buses ? 4.8 : 3.7,
  }
}
export type Finale = ReturnType<typeof createFinale>

export function advanceFinale(f: Finale, dt: number, sound: Pick<ArmorSoundSystem, 'stopEngine' | 'play'>) {
  const t = f.time
  f.time = Math.min(f.duration, t + dt)
  f.debris = stepImpactDebris(f.debris, (f.time - t) * impactSpeed)
  if (t < impactSeconds && f.time >= impactSeconds) {
    sound.stopEngine()
    if (f.buses) sound.play('departure')
    else sound.play('victory')
  }
  const fanfare = f.reduced ? f.duration : 2.3
  if (f.buses && t < fanfare && f.time >= fanfare) sound.play('victory')
  return f.time >= f.duration
}

export function finaleView(f: Finale, w: number, h: number, surface?: HTMLCanvasElement) {
  const base = camera(f.origin, w, h)
  const t = f.time
  if (f.buses) {
    // Clear the loading ramp sideways before accelerating up the channel.
    const offset = { x: 148 * smooth((t - 0.58) / 2.4), y: -29 * Math.max(0, t - 1.62) ** 2 }
    const pan = f.reduced ? 1 : smooth(t / 1.22)
    if (f.reduced) {
      offset.x = 0
      offset.y = 0
    }
    const center = { x: mix(f.origin.x, 9210 + offset.x - 36, pan), y: mix(f.origin.y, 5600 + offset.y, pan) }
    return { view: camera(center, w, h, mix(base.scale, Math.min(w / 470, h / 790), pan), surface), offset }
  }
  const target = f.blasts[0]?.pos ?? f.origin
  const pan = f.reduced ? 0 : smooth(t / 0.58) * (1 - smooth((t - 0.84) / 1.01))
  const center = { x: mix(f.origin.x, target.x, pan), y: mix(f.origin.y, target.y, pan) }
  return { view: camera(center, w, h, base.scale * (1 + 0.47 * pan), surface) }
}

function wake(c: Context, offset: Vector2, t: number) {
  const foam = smooth((t - 1.7) / 1.6)
  if (!foam) return
  c.save()
  c.translate(9210 + offset.x, 5600 + offset.y)
  c.lineCap = 'round'
  for (const side of [-1, 1]) {
    for (let i = 0; i < 90; i++) {
      const age = (i * 0.618 + t * 0.74) % 1
      const x = side * (63 + age * age * 75 + Math.sin(i * 3.3) * 12)
      const y = 270 + age * foam * 230
      c.strokeStyle = '#d8fffa'
      c.globalAlpha = (1 - age) * foam * 0.67
      c.lineWidth = 2 + (i % 5)
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + side * 5, y + 8 + (i % 13))
      c.stroke()
    }
    c.globalAlpha = foam * 0.67
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(side * 48, -273)
    c.quadraticCurveTo(side * 104, -245, side * 98, -118)
    c.stroke()
  }
  c.restore()
}

// Five salutes, one per wave. Sparks have a short luminous trail, drag
// and downward acceleration. Derive every frame from the celebration clock.
function salute(c: Context, w: number, h: number, t: number) {
  const span = Math.min(w, h)
  c.save()
  c.globalCompositeOperation = 'lighter'
  const bursts = [
    [0.23, 0.39],
    [0.76, 0.46],
    [0.39, 0.24],
    [0.64, 0.25],
    [0.5, 0.4],
  ]
  bursts.forEach(([x, y], index) => {
    const age = t - impactSeconds - index * 0.325
    if (age < 0 || age > 1.4) return
    c.save()
    c.translate(w * x, h * y)
    const color = index % 2 ? '#76f9d2' : '#ffb547'
    c.globalAlpha = 0.8 * (1 - smooth(age / 1.25))
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, span * 0.14)
    glow.addColorStop(0, color + 'aa')
    glow.addColorStop(1, color + '00')
    c.fillStyle = glow
    c.fillRect(-span * 0.14, -span * 0.14, span * 0.28, span * 0.28)
    for (let i = 0; i < 62; i++) {
      const a = i * 2.4,
        speed = span * (0.075 + 0.12 * ((i * 0.712) % 1))
      function point(time: number) {
        const r = speed * (1 - Math.exp(-2.6 * time))
        return { x: Math.cos(a) * r, y: Math.sin(a) * r + span * 0.09 * time * time }
      }
      const p = point(age),
        tail = point(Math.max(0, age - 0.085))
      c.strokeStyle = i % 3 ? color : '#fff8da'
      c.lineWidth = 1.3 + (i % 2)
      c.beginPath()
      c.moveTo(tail.x, tail.y)
      c.lineTo(p.x, p.y)
      c.stroke()
    }
    c.restore()
  })
  c.restore()
}

export function drawFinale(c: Context, f: Finale, view: Camera, offset?: Vector2) {
  const { width: w, height: h } = c.canvas
  const t = f.time
  c.clearRect(0, 0, w, h)
  if (t >= f.duration) return
  c.save()
  c.translate(w / 2, h / 2)
  c.scale(view.scale, view.scale)
  c.translate(-view.center.x, -view.center.y)
  if (offset && !f.reduced) wake(c, offset, t)
  for (const b of f.blasts) {
    const remaining = b.remaining - t * impactSpeed * 1000
    if (remaining <= 0) continue
    c.save()
    c.translate(b.pos.x, b.pos.y)
    // Emphasize a fresh final hit without reigniting a blast already fading
    // while the player dodged the last incoming shells.
    if (!f.buses && !f.reduced && b === f.blasts[0]) {
      const strength = smooth((b.remaining - 600) / 400)
      const size = 1 + strength * 0.85 * smooth(t / 0.16)
      c.scale(size, size)
      c.globalAlpha = strength * smooth((remaining - 420) / 580)
      c.globalCompositeOperation = 'lighter'
      const light = c.createRadialGradient(0, 0, 0, 0, 0, 54)
      light.addColorStop(0, '#ffac51')
      light.addColorStop(1, '#ff842000')
      c.fillStyle = light
      c.fillRect(-54, -54, 108, 108)
      c.globalCompositeOperation = 'source-over'
      c.globalAlpha = 1
    }
    drawExplosion(c, { x: 0, y: 0 }, remaining)
    c.restore()
  }
  drawImpactDebris(c, f.debris)
  c.restore()
  const reveal = smooth((t - impactSeconds) / 0.32)
  if (!reveal) return
  c.save()
  c.globalAlpha = reveal
  const shade = c.createLinearGradient(0, 0, 0, h)
  shade.addColorStop(0, '#06161455')
  shade.addColorStop(0.58, '#0716191a')
  shade.addColorStop(1, '#051014f5')
  c.fillStyle = shade
  c.fillRect(0, 0, w, h)
  if (!f.buses && !f.reduced) salute(c, w, h, t)
  const size = Math.min(54, w * 0.083, h * 0.078)
  c.textAlign = 'center'
  c.shadowColor = '#031313'
  c.shadowBlur = 8
  c.fillStyle = '#ffcf74'
  c.font = 'bold ' + Math.max(11, size * 0.31) + 'px Menlo, monospace'
  c.fillText(
    f.buses ? 'M E R I D I A N   /   F E R R Y' : 'S E C T O R   /   0 4',
    w / 2,
    h * 0.86 - size * 0.99,
    w * 0.87,
  )
  c.font = '900 ' + size + 'px Archivo, Arial, sans-serif'
  c.fillStyle = '#fff7df'
  c.fillText(f.buses ? (f.buses === 2 ? 'BOTH BUSES SAFE' : 'ONE BUS SAFE') : 'ALL CLEAR', w / 2, h * 0.86, w * 0.9)
  if (!f.buses) {
    c.font = 'bold ' + size * 0.58 + 'px sans-serif'
    c.fillStyle = '#ffce70'
    for (let i = 0; i < 5; i++) {
      c.globalAlpha = f.reduced ? 1 : smooth((t - impactSeconds - i * 0.325) / 0.14)
      c.fillText('★', w / 2 + (i - 2) * size * 0.87, h * 0.86 + size * 0.8)
    }
  }
  c.restore()
}
