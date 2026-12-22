import type { Flight } from './flight.ts'
import type { Journey, Point } from './errands.ts'
import { dogAt, attention } from './dogMotion.ts'
import { ease } from './gait.ts'
import { stations } from './story/stations.ts'
import { walkingHeight } from './valley.ts'

// The Ito family's old retriever waits on the water side of the west
// jetty in the morning. Leave the middle of the boards free for Miho.
const step = stations.stanley
const path = [
  [-1127.61, -253.4],
  [-1127.61, -269.4],
  [-1132.86, -273],
  [step.x + 1.02, step.y],
]
const home = path.length - 1
export function stanley(atHome = false) {
  const next = atHome ? home : 0
  const [x, y] = path[next]
  return {
    ...dogAt(x, y, walkingHeight(x, y, 26), atHome ? Math.PI : Math.PI * 0.45),
    next,
    coming: atHome,
    called: 0,
  }
}
export type Dog = ReturnType<typeof stanley>

export function offerPaw(j: Journey) {
  const t = j.elapsed
  // Look up, raise one paw, put it back down between requests.
  const lift = (t + 0.3) % 6.4
  return ease((lift - 1.6) / 0.47) * ease((5.18 - lift) / 0.49) * ease(j.wait / 0.73)
}
export function callStanley(f: Flight, j: Journey, p: Point) {
  const dog = f.dog
  if (!dog) return false
  dog.coming = true
  dog.called = f.time + 3
  if (dog.next < home || dog.sit < 0.95 || Math.cos(dog.yaw) > -0.99) {
    j.motion = 'look'
    j.action = 'Calling Stanley'
    return true
  }
  if (j.motion !== 'paw') {
    j.motion = 'paw'
    j.action = p.action!
    j.elapsed = 0
  }
  dog.paw = offerPaw(j)
  return false
}

export function updateDog(f: Flight, dog: Dog, dt: number, afternoon: boolean) {
  if (afternoon) dog.coming = true
  const p = f.pilot
  const px = p.x - dog.x,
    py = p.y - dog.y
  const near = Math.abs(p.z - dog.z) < 2.6 && px * px + py * py < 25
  const guest = f.time < dog.called
  const sight = near ? Math.atan2(py, px) - dog.yaw : 0
  const pup = f.pepper
  const hello =
    pup &&
    !guest &&
    !pup.ride &&
    pup.idle < 3 &&
    Math.abs(pup.z - dog.z) < 1 &&
    (pup.x - dog.x) ** 2 + (pup.y - dog.y) ** 2 < 2.42 ** 2
  const aim = guest
    ? 0.035 * Math.sin(f.time * 2.3)
    : hello
      ? Math.atan2(pup.y - dog.y, pup.x - dog.x) - dog.yaw
      : near
        ? sight
        : 0.34 * Math.sin(f.time * 0.87)
  attention(dog, dt, aim, guest || hello ? 1.4 : Number(near), hello ? -0.34 : undefined)
  if (!dog.coming) return
  if (!dog.next) dog.next = 1
  const next = dog.next
  const [x, y] = path[next]
  const u = x - dog.x,
    v = y - dog.y
  const dist = Math.hypot(u, v)
  const there = next === home && dist < 0.003
  const close = near && Math.abs(p.z - dog.z) < 1.84
  if (there) {
    const turn = Math.atan2(Math.sin(Math.PI - dog.yaw), Math.cos(Math.PI - dog.yaw))
    dog.yaw += Math.max(-dt * 3.25, Math.min(dt * 3.25, turn))
    if (Math.abs(turn) < 0.37) dog.sit = Math.min(1, dog.sit + dt * 1.65)
    const sleep = f.day?.dusk != null && !close && f.time > dog.called
    dog.nap = Math.min(1, Math.max(0, dog.nap + dt * (sleep ? 0.76 : -1.7)))
    if (f.time > dog.called) dog.paw = Math.max(0, dog.paw - 3 * dt)
    return
  }
  // Approach the turn at the top of the path at a walk. Slow for a
  // passer-by and leave the pilot room on the jetty.
  let dx = u / (dist || 1),
    dy = v / (dist || 1)
  dog.sit = Math.max(0, dog.sit - dt * 1.55)
  let pace = Math.min(2.04, Math.sqrt((next === home ? 0 : 0.74) + 5 * dist))
  if (close) {
    const ahead = dx * px + dy * py,
      across = dx * py - dy * px
    if (ahead > -0.11 && ahead < 1.55 && Math.abs(across) < 0.74) {
      const pass = dog.y < -264 ? (across < 0 ? 1 : -1) : p.x >= -1127 ? -1 : 1
      const weight = ease((1.55 - ahead) / 0.89) * ease((0.82 - Math.abs(across)) / 0.54)
      const slide = weight * pass * 1.7
      const k = 1 / Math.sqrt(1 + slide * slide)
      const nextX = (dx - dy * slide) * k
      if (dist < 0.74) pace = 0
      else {
        dy = (dy + dx * slide) * k
        dx = dog.y >= -264 && Math.abs(dog.x + 1127 + nextX * 0.09) > 0.78 ? 0 : nextX
        if (!dx) dy = -1
        pace *= 1 - 0.45 * weight
      }
    }
  }
  const angle = Math.atan2(dy, dx) - dog.yaw
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle))
  const rate = dt * 4.2 * ease(1.5 * (1 - dog.sit))
  dog.yaw += Math.max(-rate, Math.min(rate, turn))
  if (dog.sit || Math.abs(turn) > 1.18) pace = 0
  const truck = f.truck
  if (
    (Math.abs(truck.z - dog.z) < 1.9 && Math.hypot(truck.x - dog.x - dx, truck.y - dog.y - dy) < 2.85) ||
    (f.z - dog.z < 2.2 && Math.hypot(f.x - dog.x - dx, f.y - dog.y - dy) < 3.4)
  )
    pace = 0
  dog.speed = Math.max(dog.speed - 5 * dt, Math.min(pace, dog.speed + dt * 2.7))
  const d = Math.min(dist, dog.speed * dt)
  dog.x += dx * d
  dog.y += dy * d
  dog.stride += d / 0.996
  if (d) {
    const floor = walkingHeight(dog.x, dog.y, dog.z, undefined, 0.16)
    // Straddle the last plank until the back paws clear it.
    dog.z = Math.max(floor, dog.z - 0.6 * dt)
  }
  if (Math.hypot(x - dog.x, y - dog.y) < 0.004) {
    if (next < home) dog.next++
    else dog.speed = 0
  }
}
