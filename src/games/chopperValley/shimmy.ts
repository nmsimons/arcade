// Positions are distances along the lip in the frame of the first catch.
// The body has its own velocity. Neither the stick nor the camera waits
// for a hand to finish moving.
import { ease } from './gait.ts'

type Reach = { side: number; from: number; to: number; age: number; duration: number }
export function shimmy() {
  return {
    position: 0,
    stride: 0,
    speed: 0,
    left: 0,
    right: 0,
    limit: [0, 0],
    stop: [false, false],
    hand: null as Reach | null,
    pull: false,
    coast: 0,
    lean: 0,
    load: 0,
    trail: 0,
    swing: 0,
  }
}
export type Shift = ReturnType<typeof shimmy>

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))
const topSpeed = 1.32
const push = 14
const brake = 18

// Test the leading palm, shoulders and landing patch before reaching.
// Keep the clear span so holding the stick into a corner stays cheap.
function extend(g: Shift, side: number, clear: (distance: number) => boolean) {
  const i = side > 0 ? 1 : 0
  if (g.stop[i] || side * (g.limit[i] - g.position) > 0.415) return
  let safe = g.limit[i]
  for (let j = 0; j < 2; j++) {
    const goal = safe + side * 0.241
    if (clear(goal - g.position)) {
      safe = goal
      continue
    }
    let blocked = goal
    for (let k = 0; k < 6; k++) {
      const mid = (blocked + safe) / 2
      if (clear(mid - g.position)) safe = mid
      else blocked = mid
    }
    g.stop[i] = true
    break
  }
  g.limit[i] = safe
}

function reach(g: Shift, direction: number, speed: number) {
  const { position, left, right, limit } = g
  const side = direction || Math.sign(g.speed)
  const pace = Math.min(1, Math.abs(speed) / topSpeed)
  const lead = side > 0 ? right : left,
    rear = side > 0 ? left : right
  const front = side * (lead - position),
    behind = side * (position - rear)
  const advance = side && side * speed > 0
  const open = front + behind < 0.11
  const hand = advance
    ? open
      ? side
      : -side
    : Math.abs(left - position) > Math.abs(right - position)
      ? -1
      : 1
  if (!advance && Math.abs(g.speed) > 0.012) return
  const from = hand > 0 ? right : left
  const step = hand === side ? 0.345 : 0.239
  const other = hand > 0 ? left : right
  const stride = position + side * step * pace ** 0.62
  const clear = other + hand * clamp((stride - other) * hand, -0.18, 0.336)
  const to = advance ? clamp(clear, limit[0], limit[1]) : position
  if (advance ? side * (to - from) < 0.056 : Math.abs(to - from) < 1e-6) return
  const duration = 0.087 + 0.065 * ease(Math.abs(to - from) / 0.375)
  g.hand = { side: hand, from, to, age: 0, duration }
}

export function slide(
  g: Shift,
  across: number,
  pull: boolean,
  dt: number,
  clear: (distance: number) => boolean,
) {
  if (!g.pull && pull) {
    g.pull = true
    // Climb over the leading palm if the pilot has already reached out.
    const side = Math.sign(g.speed)
    const target = g.hand?.side === side ? g.hand.to : side > 0 ? g.right : g.left
    g.coast = side * (target - g.position) > 0 ? target : g.position
  }
  const input = clamp((Math.abs(across) - 0.15) / 0.85, 0, 1)
  const side = g.pull ? Math.sign(g.coast - g.position) : Math.sign(across) * Math.sign(input)
  if (side) extend(g, side, clear)
  const edge = g.pull ? g.coast : g.limit[side > 0 ? 1 : 0]
  const distance = Math.abs(edge - g.position)
  const desired = side * Math.min((g.pull ? 1 : input) * topSpeed, Math.sqrt(2 * brake * distance))
  const change = (g.speed * desired <= 0 || Math.abs(desired) < Math.abs(g.speed) ? brake : push) * dt
  const next = g.speed + clamp(desired - g.speed, -change, change)
  const delta = (g.speed + next) * dt * 0.5
  const move =
    side * delta > 0 && Math.abs(delta) >= distance
      ? edge - g.position
      : clamp(g.position + delta, g.limit[0], g.limit[1]) - g.position
  g.speed = Math.abs(move - delta) > 1e-6 ? 0 : next
  g.position += move
  g.stride += Math.abs(move)
  if (!g.hand) reach(g, side, desired)
  const hand = g.hand
  if (hand) {
    hand.age = Math.min(1, hand.age + dt / hand.duration)
    const x = hand.from + (hand.to - hand.from) * ease(hand.age / 0.86)
    if (hand.side > 0) g.right = x
    else g.left = x
    if (hand.age === 1) g.hand = null
  }
  const follow = 1 - Math.exp(-dt / 0.112)
  g.lean += (g.speed / topSpeed - g.lean) * follow
  g.load += (Math.abs(g.speed) / topSpeed - g.load) * follow
  // Loose legs follow a beat behind the hips and swing past on braking.
  g.swing += ((-0.168 * g.lean - g.trail) * 86 - 9.7 * g.swing) * dt
  g.trail += g.swing * dt
  return move
}

export function gripOffset(g: Shift, side: number) {
  const hand = g.hand?.side === side ? g.hand : null
  const lift = hand
    ? Math.sin(Math.PI * Math.min(1, hand.age / 0.86)) ** 2 * ease(Math.abs(hand.to - hand.from) / 0.19)
    : 0
  return { offset: (side > 0 ? g.right : g.left) - g.position, lift }
}

// Let the glove lead. Drive off the trailing leg, tuck the free knee,
// then leave that toe on the wall until the next step on this side.
export function toeStep(g: Shift, side: number) {
  const hand = g.hand?.side === side ? g.hand : undefined
  const at = side > 0 ? g.right : g.left
  if (!hand) return { offset: at - g.position, lift: 0 }
  const age = Math.max(0, (hand.age - 0.2) / 0.8)
  return {
    offset: hand.from + (hand.to - hand.from) * ease(age) - g.position,
    lift: Math.sin(Math.PI * age) ** 2 * ease(Math.abs(hand.to - hand.from) / 0.21),
  }
}
