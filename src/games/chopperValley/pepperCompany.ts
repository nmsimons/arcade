import { arrival, attention, delta, distance, limited, trot } from './dogMotion.ts'
import type { Track } from './dogPath.ts'
import type { Flight } from './flight.ts'
import { clearBends } from './footTraffic.ts'
import { ease } from './gait.ts'
import type { Pepper } from './pepper.ts'
import type { BoardingPose } from './crew.ts'

type Person = Flight['staff'][number]
type Clear = (f: Flight, from: Track, to: Track) => boolean

// Keep ids, not live person references. A passenger can move from the
// ground to a seat or the pilot's arms in the middle of a greeting.
export type Hello = {
  id: string
  side: number
  age: number
  phase: 'circle' | 'approach' | 'bound' | 'away'
  up: number
  reach: number
}

function companion(f: Flight, d: Pepper) {
  const rescue = f.day?.jobs.find(j => !j.paid && (j.rescue?.stage === 'guide' || j.rescue?.stage === 'escort'))?.rescue
  if (rescue && rescue.resting === undefined) return f.staff.find(a => a.profile.id === rescue.id)
  // A group waiting for the pilot can have more than one pair of legs.
  // Give the same guest her attention until the jump is over.
  if (!f.day) return
  let closest: Person | undefined
  let range = 2.7
  for (const person of f.staff) {
    if (person.trip?.period !== 'pickup' || person.trip.inside || person.trip.driving || person.injury) continue
    const gap = distance(person, d)
    if (gap >= range || !f.day.jobs.some(j => !j.offer && !j.paid && !j.closed &&
      (j.terms?.client === person.profile.id || j.terms?.companions?.includes(person.profile.id)))) continue
    if (d.hello?.id === person.profile.id) return person
    closest = person
    range = gap
  }
  return closest
}

function available(f: Flight, d: Pepper, guest: Person, mark: Track, clear: Clear) {
  if (distance(mark, f.pilot) < .81 || !clear(f, d, mark)) return false
  for (const other of f.staff) {
    if (other !== guest && !other.trip?.driving && Math.abs(other.z - d.z) < .68 && distance(other, mark) < .77) return false
  }
  return !f.dog || distance(f.dog, mark) > .85
}

// Turn partway round the guest each stride. A direct path from one
// shoulder to the other cuts right through their knees. When the pilot
// is well ahead, pass on the open side and catch up instead.
export function playAlong(f: Flight, d: Pepper, dt: number, clear: Clear) {
  const p = f.pilot
  if (p.mode !== 'walking' || p.travel.mode !== 'ground' || f.carry || f.rooms?.cut || f.conversation ||
      f.day?.invitation || d.pet || d.ride || d.paddle || d.shake || d.lost || d.trail[0]?.arc) return false
  const guest = companion(f, d)
  if (!guest || Math.abs(guest.z - d.z) > .32 || Math.abs(p.z - d.z) > .49) return false
  const gap = distance(guest, d)
  const lead = distance(guest, p)
  if (gap > 3.5 || lead < .78 || lead > 10 || !clear(f, d, guest) || !clear(f, d, p)) return false
  const heading = Math.atan2(p.y - guest.y, p.x - guest.x)
  const from = Math.atan2(d.y - guest.y, d.x - guest.x)
  const offset = delta(from, heading)
  if (lead > 3.65 && Math.abs(offset) < 1.2) return false
  if (!d.hello || d.hello.id !== guest.profile.id) {
    d.hello = {
      id: guest.profile.id, side: Math.sign(offset) || 1, phase: 'circle', age: 0, up: 0, reach: 0,
    }
  }
  const h = d.hello
  const ready = lead < 3.1 && p.speed < 1.35 && guest.speed < .96
  const change = (phase: Hello['phase']) => { h.age = 0; h.phase = phase }
  h.age += dt
  if (h.phase === 'circle' && ready && h.age > .4 && (d.lastHello ?? -Infinity) + 19 < f.time) {
    // Choose a flank that's already open. If she's coming up from
    // behind either works, so prefer the guest's uninjured side.
    const free = guest.injury && guest.injury.kind !== 'head' ? -guest.injury.side : h.side
    h.side = Math.abs(offset) > 2.66 ? free : Math.sign(offset) || h.side
    change('approach')
  }
  if (h.phase === 'approach' && (!ready || h.age > 2.6)) change('circle')
  if (h.phase === 'bound') {
    const t = h.age
    // A quick gather, spring, two taps against the trousers and a
    // bounce back. Never pin a person who's starting to walk again.
    if (t < .51 && (!ready || gap > .83)) h.age = .51
    h.up = ease((h.age - .095) / .22) * ease((.77 - h.age) / .26)
    h.reach = Math.max(.35, Math.min(.55, gap - .17))
    if (h.age >= .77) change('away')
  }
  if (h.phase === 'away' && h.age > 1.3) change('circle')

  const bounce = h.phase === 'bound'
  const closing = h.phase === 'approach' || bounce
  const passing = lead > 3.65
  const run = !ready && !passing && !closing && h.phase === 'circle'
  const offsetGoal = closing ? 1.34 : passing ? .64 : run ?
    Math.PI - 1.99 * Math.cos(h.age * 1.66) : 1.25
  const radius = closing ? .66 : passing ? 1.68 : run ? 1.18 : 1.32
  const angle = bounce ? from : from + limited(delta(heading + offsetGoal * h.side, from), .71)
  const aim = (angle: number, r: number, predict: number) => ({
    x: guest.x + Math.cos(angle) * r + guest.vx * predict,
    y: guest.y + Math.sin(angle) * r + guest.vy * predict, z: guest.z,
  })
  let mark = aim(angle, radius, closing ? 0 : .14)
  if (!available(f, d, guest, mark, clear)) {
    if (closing) return false
    // A railing, trunk or the helicopter can take away one or both
    // flanks. Stay on a real footprint through narrow gaps.
    mark = aim(from + limited(delta(heading - h.side * 1.25, from), .55), 1, 0)
    if (!available(f, d, guest, mark, clear)) return false
  }

  const range = distance(mark, d)
  const face = bounce || closing ? from + Math.PI : Math.atan2(p.y - d.y, p.x - d.x)
  d.trail.length = 0
  d.sidestep = undefined
  d.idle = 0
  const pace = bounce ? 0 : Math.min(run ? 6.9 : 5.4, arrival(range), range * 6.8)
  trot(d, mark, pace, dt, at => clear(f, d, at), face)
  attention(d, dt, delta(face, d.yaw), bounce || closing ? 1.6 : 1.15, bounce ? 1.35 : .62)
  if (h.phase === 'approach' && range < .087 && d.speed < .64 && Math.abs(delta(face, d.yaw)) < .24) {
    change('bound')
    d.lastHello = f.time
  }
  if (bounce) d.footfalls = undefined
  if (!run && !closing && !passing && d.speed < .14 && h.age > 1.1) d.sit = Math.min(1, d.sit + dt * 5.4)
  return true
}

const space = .76
function nearby(a: Person, p: Track, range: number) {
  return !a.trip?.driving && Math.abs(a.z - p.z) < .68 && Math.abs(a.x - p.x) < range && Math.abs(a.y - p.y) < range
}
function onFoot(r: Flight['riders'][number]) {
  return r.mode === 'walking' || r.mode === 'coming' || r.mode === 'waiting'
}
export function occupiedStep(f: Flight, p: Track) {
  const close = (a: Person) => nearby(a, p, space) && distance(a, p) < space
  return f.staff.some(close) || f.riders.some(r => onFoot(r) && close(r.person))
}

// A person can step onto a footprint. Allow a step away from their feet
// even if Pepper starts inside the usual passing distance.
function blocks(a: Person, from: Track, to: Track, radius: number) {
  const x = a.x - from.x, y = a.y - from.y
  const dx = to.x - from.x, dy = to.y - from.y
  const along = x * dx + y * dy
  if (along <= 0) return false
  const t = Math.min(1, along / (dx * dx + dy * dy))
  return (x - t * dx) ** 2 + (y - t * dy) ** 2 < radius * radius
}

// Rejoin the pilot's trail just beyond the crowd. Try walking around
// first, then let her tuck between two people in a narrow aisle. Walls,
// furniture and vehicles have exactly the same clearance either way.
export function passPeople(f: Flight, d: Pepper, clear: Clear) {
  const trail = d.trail, next = trail[0]
  if (!next || next.arc || d.swim || d.paddle || (d.checkPass ?? 0) > f.time || Math.abs(next.z - d.z) > .2) return
  const blocked = (a: Person) => nearby(a, d, 2.2) && blocks(a, d, next, next.passing ?? space)
  if (!f.staff.some(blocked) && !f.riders.some(r => onFoot(r) && blocked(r.person))) return
  d.checkPass = f.time + .24
  const people = f.staff.filter(a => nearby(a, d, 4))
  for (const r of f.riders) if (onFoot(r) && nearby(r.person, d, 4)) people.push(r.person)
  let last = 0
  while (last + 1 < trail.length) {
    const mark = trail[last + 1]
    if (mark.arc || Math.abs(mark.z - d.z) > .2 || distance(d, mark) > 3) break
    last++
  }
  for (const radius of [space, .5]) {
    const free = (p: Track) => people.every(a => distance(a, p) >= radius)
    let i = last
    while (i >= 0 && !free(trail[i])) i--
    if (i < 0) continue
    const end = trail[i]
    const points: Track[] = [d, end]
    for (const a of people) {
      if (distance(a, d) > 3) continue
      for (let k = 0; k < 12; k++) {
        const angle = k * Math.PI / 6
        const p = { x: a.x + (radius + .075) * Math.cos(angle), y: a.y + (radius + .075) * Math.sin(angle), z: d.z }
        if (free(p)) points.push(p)
      }
    }
    const path = clearBends(points, (a, b) => people.every(p => !blocks(p, a, b, radius)) && clear(f, a, b))
    if (path) {
      trail.splice(0, i + 1, ...[...path, end].map(p => ({ ...p, passing: radius })))
      return
    }
  }
}

// Guard the actual paw step as well as the chosen route. A companion
// may have stopped on a footprint, or turned across it since planning.
export function skirtPeople(f: Flight, d: Pepper, dt: number, clear: Clear) {
  if (d.paddle || !d.awake || d.jump || d.ride || d.pet || d.shake) return
  const foot = (a: Person | Flight['pilot']) => {
    if (('trip' in a && a.trip?.driving) || Math.abs(a.x - d.x) > 1 || Math.abs(a.y - d.y) > 1 || Math.abs(a.z - d.z) > .68) return
    const greeting = 'profile' in a && d.hello?.id === a.profile.id && (d.hello.phase === 'approach' || d.hello.phase === 'bound')
    const radius = greeting || a === f.pilot ? .65 : d.trail[0]?.passing ?? space
    const gap = distance(a, d)
    if (gap >= radius) return
    const angle = gap ? Math.atan2(d.y - a.y, d.x - a.x) : a.yaw + Math.PI / 2
    const c = Math.cos(angle), s = Math.sin(angle)
    const toward = (d.vx - a.vx) * c + (d.vy - a.vy) * s
    const step = Math.min(dt * 12, radius - gap)
    // At a fence she may have room to brake or run along the planks,
    // but no room to take the shortest step straight out to the side.
    const to = { x: d.x + step * c, y: d.y + step * s, z: d.z }
    if (!clear(f, d, to)) {
      const lean = Math.sign((d.vx - a.vx) * s - (d.vy - a.vy) * c) || 1
      let free = false
      for (const swing of [.57, -.57, .94, -.94, 1.27, -1.27]) {
        const amount = Math.min(dt * 11, step / Math.cos(swing))
        to.x = d.x + Math.cos(angle + lean * swing) * amount
        to.y = d.y + Math.sin(angle + lean * swing) * amount
        if (clear(f, d, to)) { free = true; break }
      }
      if (!free) return
    }
    d.x = to.x
    d.y = to.y
    if (toward < 0) {
      d.vx -= c * toward
      d.vy -= s * toward
      d.speed = Math.hypot(d.vx, d.vy)
    }
  }
  if (d.hello || (f.pilot.mode === 'walking' && f.pilot.travel.mode === 'ground' && !f.rooms?.cut &&
      f.day?.jobs.some(j => j.rescue?.stage === 'guide' || j.rescue?.stage === 'escort'))) foot(f.pilot)
  for (const a of f.staff) foot(a)
  for (const r of f.riders) if (onFoot(r)) foot(r.person)
}

export function surprise(d: Pepper | undefined, a: Person, pose: BoardingPose) {
  const h = d?.hello
  if (!d || !h || h.id !== a.profile.id || (h.phase !== 'bound' && h.phase !== 'away')) return pose
  const turn = delta(Math.atan2(d.y - a.y, d.x - a.x), a.yaw)
  const react = h.phase === 'bound' ? ease(h.age / .31) : ease(1 - h.age / .74)
  const flinch = h.phase === 'bound' ? Math.sin(Math.PI * ease((h.age - .12) / .42)) : 0
  pose.glance = (pose.glance ?? 0) + limited(turn, .89) * react
  pose.look = (pose.look ?? 0) - react * (a.injury?.kind === 'head' ? .17 : .51)
  pose.twist = (pose.twist ?? 0) + limited(turn * .21, .31) * react
  pose.shrug = (pose.shrug ?? 0) + .056 * flinch
  pose.roll = (pose.roll ?? 0) + Math.sign(turn) * .092 * flinch
  if (!pose.hand && !pose.prop) {
    // The surprised hand comes up clear of her muzzle. The arm solver
    // still owns a sling or the hand at an injured temple.
    pose.hand = side => [.22, side * (.42 + .08 * flinch), 1.15 + .28 * flinch]
    pose.gripWeight = side => react * (side === Math.sign(turn) ? 1 : .38)
    pose.elbowDown = .8
  }
  return pose
}
