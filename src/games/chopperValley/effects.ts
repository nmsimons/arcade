import type { LiveMesh, Mesh } from './geometry.ts'
import { powder } from './snow.ts'
import { clamp, type Flight, type Point } from './flight.ts'
import { dam, creekDepth, ground } from './valley.ts'
import { pools, springLevel } from './lostTimber.ts'
import { flues } from './district.ts'
import { waterLevel } from './lake.ts'
import type { View } from './view.ts'
import { drawTracks, drawTyreSpray } from './tyreTracks.ts'
import { smokeSource, sweep, watchTime, waterOff, waterOn, waterTravel } from './sawdust.ts'

const identity = (p: Point) => p
const corners = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [1, 1],
  [-1, 1],
  [-1, -1],
]

// Camera-facing discs. Pack the corner index and density into the spare
// material bits so even a whole spray cloud shares the actor stream.
function puff(m: Mesh, v: View, x: number, y: number, z: number, r: number, color: number, opacity: number) {
  if (r < 0.025 || opacity < 0.012) return
  for (const [a, b] of corners) {
    const u = a * r,
      w = b * r * v.sin
    const kind = 13 + Math.min(0.99, opacity) + (a + 1) * 8 + (b + 1) * 16
    m.write(x + v.c * u + v.s * w, y - v.s * u + v.c * w, z - b * r * v.cos, color, kind)
  }
}

// Fragments are ballistic and seeded by blade index. Sample them directly
// from the flight clock so a pause, camera change or a dropped frame is free.
export function debris(m: Mesh, f: Flight) {
  m.material = 0
  m.transform = identity
  drawTyreSpray(m, f)
  const hit = f.impact
  if (!hit) return
  const t = f.time - hit.time
  const splash = hit.surface === 'water'
  const green = hit.surface === 'leaves'
  const crash = f.crash
  if (t < 1.15) {
    const count = crash ? 46 : 18
    for (let i = 0; i < count; i++) {
      const a = i * 2.4,
        spread = 1 + ((i * 17) % 11) * 0.4,
        s = hit.strength
      const x = hit.x + Math.cos(a) * t * spread * (1 + s),
        y = hit.y + Math.sin(a) * t * spread * (1 + s)
      const z = hit.z + 0.08 + t * ((splash ? 5 : 2.5) * s + spread * 0.62 - 6 * t)
      if (z < hit.z - 0.12) continue
      const size = (splash ? 0.09 : green ? 0.14 : 0.064) * (1.2 - t)
      const color = splash
        ? 0xc6f8f5
        : green
          ? i % 2
            ? 0xa5ac46
            : 0x697e33
          : hit.surface === 'dust'
            ? 0xaf8c55
            : i % 2
              ? 0xff872b
              : 0xffef89
      m.vertex([x - size, y, z], color)
      m.vertex([x + size, y, z + size * 2], color)
      m.vertex([x + size * Math.sin(a + t * 19), y + size * 1.8, z + size], color)
    }
  }
  if (!crash || crash.reason === 'Water landing') return
  const age = f.time - crash.start
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + crash.start * 35
    const d = 2.3 + Math.min(age, 0.93) * (1.4 + i * 0.6)
    const x = crash.x + d * Math.cos(a),
      y = crash.y + d * Math.sin(a)
    const floor = (f.region?.ground ?? ground)(x, y) + 0.07
    const z = Math.max(floor, crash.z + 3 + age * (1.1 + i * 0.3 - 6 * age))
    const spin = a + Math.min(age, 1.1) * 9,
      c = Math.cos(spin),
      s = Math.sin(spin)
    m.transform = ([l, b, h]) => [x + c * l - s * b, y + s * l + c * b, z + h]
    m.box(-1, -0.11, 0, 2, 0.22, 0.065, 0x303234)
    m.box(0.67, -0.112, 0, 0.33, 0.224, 0.07, 0xffe19a)
  }
  m.transform = identity
}

// Draw last with depth testing but no depth writes. The wind moves the
// mill exhaust, while downwash lifts dust or spray off the local surface.
export function atmosphere(m: LiveMesh, f: Flight, v: View, wind: number) {
  if (!f.region && Math.abs(v.centerX - pools[0].x) < v.radius + 40 && Math.abs(v.centerY - pools[0].y) < v.radius + 40) {
    for (const { x, y, r } of pools) {
      for (let i = 0; i < 32; i++) {
        const t = (f.time * .078 + i * .618 + r) % 1
        const curl = i * 3.7 + f.time * .48
        const drift = t * (wind * 2 + 2.2 * Math.sin(curl + t * 6))
        puff(m, v, x + r * .55 * Math.cos(i) + drift, y + r * .43 * Math.sin(i) + t * Math.cos(curl),
          springLevel + .31 + t * t * r * 5.8, .68 + t * 5.1, 0xf0fffb, .54 * (1 - t))
      }
    }
  }
  if (!f.region && Math.abs(f.x - dam.x) < v.radius + 20 && Math.abs(f.y - dam.y) < v.radius + 20) {
    for (let i = 0; i < 28; i++) {
      const k = (f.time * 0.71 + i * 0.618) % 1
      puff(
        m,
        v,
        dam.x + 8 + 4 * k,
        dam.y + Math.sin(13 * i) * 8,
        -0.1 + k * (2 + Math.cos(i) * 1.2),
        1.6 + 2.8 * k,
        0xcfe4e1,
        0.46 * (1 - k),
      )
    }
  }
  const watch = f.day?.morning.season && Math.abs(v.centerX + 27) < v.radius + 32 &&
      Math.abs(v.centerY + 89) < v.radius + 24 &&
      f.day.jobs.find(j => j.terms?.pass === 'smoke' && !j.closed && !j.paid)
  if (watch && f.day && watchTime(watch, f.time) < 13) {
    const { x, y } = smokeSource(f.day)
    const top = ground(x, y)
    const drill = f.day.morning.number === 7
    const since = watchTime(watch, f.time)
    // Stop feeding the plume at the base. The last smoke still has
    // to travel up the column after the first water hits the pile.
    const out = Math.max(0, since - (drill ? 0 : waterOn + waterTravel))
    puff(m, v, x, y, top + .1, 1.13, drill ? 0xde6719 : 0xff8129, .86 - out)
    for (let i = 0; i < 25; i++) {
      const k = (f.time * .094 + i / 25) % 1
      const fade = clamp(1 + k / .094 - out, 0, 1)
      puff(m, v, x + (11 + wind * 2.8) * k + Math.sin(i * 13) * k, y + Math.cos(i * 5) * k,
        top + .27 + 21 * k, 1.45 + (4.8 + 1.3 * Math.sin(i * 3)) * k, drill ? 0xe87930 : i % 2 ? 0x383839 : 0x423935, .88 * (1 - k) * fade)
    }
    if (!drill && out > 0) for (let i = 0; i < 19; i++) {
      const age = (f.time * 1.25 + i * .618) % 1
      if (age > out * 1.25 || since - age / 1.25 > waterOff + waterTravel) continue
      const u = sweep(f.time - age / 1.25 - waterTravel)
      puff(m, v, x + u + (Math.cos(i * 5) * 1.7 + wind * .36) * age, y + Math.sin(i * 5) * age * 1.6,
        top + .15 + age * (3.2 - 3.14 * age), .18 + 1.12 * age, 0xc7edf6, .85 * (1 - age))
    }
  }
  for (const [x, y, z] of f.region ? [] : stacks) {
    if (Math.abs(x - v.centerX) > v.radius + 15 || Math.abs(y - v.centerY) > v.radius + 15) continue
    const mill = x === -42 && y === -75
    for (let i = 0; i < 11; i++) {
      const k = (f.time * 0.19 + i / 11) % 1
      puff(
        m,
        v,
        x + (2 + wind * 2) * k + Math.sin(i * 7) * k,
        y + Math.cos(i * 5) * k,
        z + (mill ? 11 : 7) * k,
        mill ? 1.23 + 2.67 * k : .52 + 1.85 * k,
        0xf9f2de,
        (mill ? .64 : .35) * (1 - k),
      )
    }
  }
  m.drawFootprints(f, v)
  drawTracks(m, f, v)
  for (const mark of f.truck.tracks.puffs) {
    const age = (f.time - mark.start) / (mark.smoke ? 1.12 : 0.78)
    if (age >= 1) continue
    if (mark.smoke) {
      const curl = Math.sin(mark.x * 2.3 + mark.y)
      puff(m, v, mark.x + (wind * 0.6 + curl * 0.27) * age, mark.y + 0.28 * age * curl,
        mark.z + 0.19 + age * (0.79 + curl * 0.15), 0.45 + age * 1.32, 0xdde3e4,
        0.29 * mark.intensity * (1 - age) ** 1.5)
    } else {
      const r = age * (2 - age)
      puff(m, v, mark.x + wind * age * .3 + r * (mark.kick?.x ?? 0), mark.y + r * (mark.kick?.y ?? 0),
        mark.z + .17 + age * .5 + r * (mark.kick?.z ?? 0),
        0.24 + age * 1.08, 0xe6c896, 0.31 * mark.intensity * (1 - age))
    }
  }
  // Dust marks the moving traffic from above even when a truck is
  // momentarily hidden behind the tree line. Leave the bridge deck clear.
  for (const car of f.traffic) {
    if (
      !car.dirt ||
      car.pace < 0.15 ||
      Math.abs(car.x - v.centerX) > v.radius + 10 ||
      Math.abs(car.y - v.centerY) > v.radius + 10
    )
      continue
    for (let i = 0; i < 8; i++) {
      const t = (f.time * 1.06 + i / 8) % 1
      const d = car.length * 0.42 + t * 7 * car.pace,
        side = (i % 2 ? 1 : -1) * 0.8
      const x = car.x - car.c * d - car.s * side,
        y = car.y - car.s * d + car.c * side
      puff(m, v, x, y, 0.28 + 0.65 * t, 0.44 + 1.01 * t, 0xdec294, car.pace * (1 - t) * 0.34)
    }
  }
  const floor = (f.region?.ground ?? ground)(f.x, f.y)
  const wash = (1 - clamp((f.z - floor) / 10, 0, 1)) * f.rpm * f.lever
  const snow = !f.region && floor > 103
  if (wash > 0.06 && (snow || !f.grounded)) {
    for (let i = 0; i < 26; i++) {
      const k = (f.time * 0.9 + i * 0.618) % 1,
        a = i * 2.4 + 0.32 * k,
        r = 2.8 + 5 * k
      const x = f.x + Math.cos(a) * r - f.vx * k * 0.25,
        y = f.y + Math.sin(a) * r - f.vy * k * 0.25
      const z = (f.region?.ground ?? ground)(x, y)
      const level = waterLevel(x, y, f.region)
      if (snow) {
        // A thin white sheet sweeps out just above the surface. Keep the
        // centre clear for the aircraft shadow all the way to touchdown.
        const lift = Math.sin(k * Math.PI)
        const depth = powder(x, y, z) * clamp(1.6 - Math.abs(z - floor), 0, 1)
        puff(m, v, x + wind * k * .45, y, z + .11 + lift * (.22 + .17 * Math.cos(i)),
          .23 + k * 1.13, 0xe2f4ff, .84 * depth * wash * lift)
        continue
      }
      if (Math.abs(z - floor) > 1.1 || z > Math.max(0, level)) continue
      const spray = f.region || level > 0 ? z <= level + 0.01 : creekDepth(x, y) > 0.9
      puff(
        m,
        v,
        x,
        y,
        z + 0.14 + 0.63 * Math.sin(k * 3.14),
        0.44 + k * 0.78,
        spray ? 0xd8ffff : 0xd1b479,
        (spray ? 0.52 : 0.23) * wash * Math.sin(k * 3.14),
      )
    }
  }
  const hit = f.impact
  if (!hit) return
  const age = f.time - hit.time
  if (age < 1.35) {
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4,
        r = age * (2 + (i % 5) * 0.59) * hit.strength
      puff(
        m,
        v,
        hit.x + Math.cos(a) * r,
        hit.y + Math.sin(a) * r,
        hit.z + 0.25 + age * (1 + (i % 3)) * 0.6,
        0.45 + age,
        hit.surface === 'water' ? 0xc5f3f6 : hit.surface === 'leaves' ? 0xa1a05f : 0xd7b37c,
        (1 - age / 1.35) * 0.64 * hit.strength,
      )
    }
  }
  if (!f.crash || floor < waterLevel(f.x, f.y, f.region) + 0.1) return
  const t = f.time - f.crash.start
  for (let i = 0; i < 15; i++) {
    const k = (t * 0.45 + i / 15) % 1
    if (k > t * 0.45) continue
    puff(
      m,
      v,
      f.x + 0.5 + k * (1 + wind) + k * Math.sin(i),
      f.y + 0.5 + k * Math.cos(i),
      f.z + 1.7 + k * 6,
      0.52 + 1.56 * k,
      i % 3 ? 0x45443e : 0x92887a,
      0.8 * (1 - k),
    )
  }
}
const stacks = [
  [-65.69, 38, 6.4],
  [-42, -75, 13],
  ...flues.map(b=>[b.x,b.y,b.h]),
]
