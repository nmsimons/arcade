// Yard locations in world coordinates. The same measurements place
// the crew, the valve and the arc of water over each pile.
export const heaps = [{ x: -9, y: -103 }, { x: -45, y: -96 }]
export const nozzleAt = (pile: typeof heaps[number]) => ({ x: pile.x, y: pile.y + 8.6 })
export const valveAt = (pile: typeof heaps[number]) => ({ x: pile.x + 1.65, y: pile.y + 12.35 })

// Metres from the centre of Cole Timber. The floor plan, operator,
// spotter and trolley all use these same stations.
export const craneDesk = { x: 5.47, y: 5.255 }
export const operator = { x: craneDesk.x, y: craneDesk.y + .78 }
export const sawStop = { x: 2.6, y: -3.55 }
// Keep the rail ends beyond the bridge buffers and clear of the view
// across the controls from the landing pad side.
export const runwayX = 7.67
export const runwayEnds = [-3.61, 3.66]
export const rollersX = -5.15
export const feederX = -4.4
export const skids = { x: feederX, y: -2.3 }
export const rackX = 3.9
export const rackY = 2.15
export const feederZ = .36
export const bearerZ = .15
export const stackStep = .55
export const safetyLine = 4.68
export const apronX = 1.69
export const latchTime = .32
const hooks = { x: .58, y: .47 }
const aisleHeight = 2.53
const firstTier = { x: .48, y: .36 }
const secondTier = { x: .41, y: .29 }
export type Lift = 'empty' | 'hook' | 'miss' | 'rig' | 'clear' | 'hoist' | 'loaded' | 'lower' | 'strap' | 'raise' | 'done'
type Position = { x: number; y: number }
export type Mill = {
  operating: boolean
  stage: Lift
  elapsed: number
  pattern: number[]
  placed: number
  // Only a signed-off bundle starts the rollers. Until then the same
  // piece of stock can be lifted again, wherever the operator left it.
  rest?: Position
  seats?: Position[]
  // Index of stock already on the rollers while the previous piece
  // is being straightened. It stays there through as many retries as needed.
  waiting?: number
  x: number
  y: number
  vx: number
  vy: number
  swingX: number
  swingY: number
  dx: number
  dy: number
  z: number
  helperX: number
  helperY: number
  helperYaw: number
  stride: number
  moving: boolean
  tying: number
  signal: string
  until: number
  precision: number
  lastPlacement?: number
}
export function openMill(pattern: number): Mill {
  const a = pattern % 2 ? -1 : 1
  return {
    operating: false, stage: 'empty', elapsed: 0,
    pattern: pattern < 2 ? [a, -a, a] : [a, a, -a], placed: 0,
    x: -.55, y: 0, vx: 0, vy: 0, swingX: 0, swingY: 0, dx: 0, dy: 0,
    z: 2.75, helperX: apronX, helperY: safetyLine, helperYaw: -Math.PI / 2, stride: 0, moving: false,
    tying: 0, signal: '', until: 0, precision: 0,
  }
}

export const band = (m: Mill) => m.pattern[Math.min(m.pattern.length - 1, m.placed)]
// Local to the console top. The pilot grips the same moving knobs that
// are visible from the aisle as the trolley speeds up and slows down.
export function leverTip(m: Mill, side: number) {
  return {
    x: side * .28 + (m.operating ? .026 * m.vx : 0),
    y: .235 + (m.operating ? .026 * m.vy : 0),
    z: 1.33,
  }
}

export const stacks = (m: Mill, bay: number) => m.pattern.slice(0, m.placed).filter(b => b === bay).length
export const swings = (m: Mill) => m.stage === 'loaded' || m.stage === 'lower' || m.stage === 'hoist'
export const rigged = (m: Mill) => swings(m) || m.stage === 'clear' || m.stage === 'rig' || m.stage === 'strap'
export const rackScore = (m: Mill) => Math.round(100 * m.precision / m.pattern.length)
export const sling = (m: Mill) => ({ x: m.x + m.swingX, y: m.y + m.swingY })
const accuracy = (dx: number, dy: number) => 1 - Math.min(1, Math.hypot(dx, dy) / .8)

export function seat(m: Mill, i: number) {
  const bay = m.pattern[i]
  const tier = m.pattern.slice(0, i).filter(b => b === bay).length
  const position = m.seats?.[i] ?? { x: rackX, y: rackY * bay }
  return { ...position, z: bearerZ + tier * stackStep }
}

// A place that can safely hold the timber is a larger target than a
// finished stack. Test both ends against the actual bed beneath them.
export function support(m: Mill, { x, y }: Position) {
  if (x >= -5.42 && x <= rollersX + 1.1 && Math.abs(y) <= .19)
    return m.waiting === undefined ? { z: feederZ, bay: 0 } : undefined
  if (Math.abs(x - skids.x) <= .55 && Math.abs(y - skids.y) <= .37)
    return { z: bearerZ, bay: 0 }
  const bay = Math.sign(y)
  if (Math.abs(x - rackX) > .59 || Math.abs(y - rackY * bay) > .46 || !bay) return
  for (let i = m.placed - 1; i >= 0; i--) {
    if (m.pattern[i] !== bay) continue
    const top = seat(m, i)
    if (Math.abs(x - top.x) > .65 || Math.abs(y - top.y) > .48) return
    return { z: top.z + stackStep, bay }
  }
  return { z: bearerZ, bay }
}

export function pickup(m: Mill) {
  return m.rest ? { ...m.rest, z: support(m, m.rest)!.z } : { x: feederX, y: 0, z: feederZ }
}

export function landing(m: Mill) {
  const bay = band(m)
  const loaded = swings(m) || m.stage === 'strap' || m.stage === 'done'
  const tier = loaded ? stacks(m, bay) : 0
  // Before collecting the next pack the operator can still square up
  // the last one. A missed grab must leave its placement intact.
  const last = m.stage === 'hook' && !m.rest && m.seats?.length ? seat(m, m.placed - 1) : undefined
  const reposition = last && Math.hypot(m.x - last.x, m.y - last.y) < 1.35
  const { x, y, z } = loaded ? { x: rackX, y: rackY * bay, z: bearerZ + stackStep * tier } : reposition ? last : pickup(m)
  const position = sling(m)
  const missX = x - position.x, missY = y - position.y
  const drift = Math.hypot(m.vx + m.dx, m.vy + m.dy)
  // A little overhang is fine on one axis. A diagonal approach leaves
  // less of the stickers bearing on the stock below.
  const tolerance = loaded ? tier ? secondTier : firstTier : hooks
  const aligned = (missX / tolerance.x) ** 2 + (missY / tolerance.y) ** 2 <= 1 &&
    (!tier || !!support(m, position))
  const precision = accuracy(missX, missY)
  // A passing pack is not steady merely because the trolley and swing
  // velocities cancel for one frame. Test the cable angle as well.
  const ready = aligned && drift < (loaded ? .62 : .8) && Math.hypot(m.vx, m.vy) < 1 && Math.hypot(m.swingX, m.swingY) < (loaded ? .18 : .24)
  return { x, y, z, ready, aligned, drift, missX, missY, precision, tolerance, tier, reposition }
}

const clamp = (x: number, limit: number) => Math.min(limit, Math.max(-limit, x))
function stage(m: Mill, next: Lift, message?: string) {
  m.until = Math.max(0, m.until - m.elapsed)
  m.stage = next
  m.elapsed = 0
  m.tying = 0
  if (message !== undefined) {
    m.signal = message
    m.until = message ? 2.8 : 0
  }
}
// Leon works the spreader's latches from the marked apron. He can
// follow the load and signal without crossing under the moving beam.
function spotter(m: Mill, dt: number) {
  m.helperY = safetyLine
  m.helperX = apronX + clamp(m.helperX - apronX, .58)
  const step = clamp(apronX + clamp(m.x * .16, .58) - m.helperX, 1.65 * dt)
  m.helperX += step
  m.stride += Math.abs(step)
  m.moving = Math.abs(step) > .008
  m.helperYaw = m.stage === 'done' ? Math.atan2(operator.y - m.helperY, operator.x - m.helperX)
    : Math.atan2(m.y + m.swingY - m.helperY, m.x + m.swingX - m.helperX)
}

function vertical(m: Mill, z: number, dt: number) {
  const delta = z - m.z
  m.z += clamp(delta, 4.9 * dt)
  return Math.abs(delta) <= 4.9 * dt
}

// Speed-limited trolley, damped pendulum under the hoist. Approach a
// stack too hard and the slings keep moving after the trolley stops.
function trolley(m: Mill, x: number, y: number, dt: number, inching = false) {
  const loaded = swings(m)
  const factor = dt * (inching ? 13 : loaded ? 7 : 10)
  const speed = (inching ? .86 : loaded ? 3.75 : 4.45) / Math.max(1, Math.hypot(x, y))
  const vx = m.vx, vy = m.vy
  m.vx += (speed * x - vx) * factor
  m.vy += (speed * y - vy) * factor
  m.x = clamp(m.x + m.vx * dt, 5.42)
  m.y = clamp(m.y + m.vy * dt, 2.47)
  if (Math.abs(m.x) >= 5.42) m.vx = 0
  if (Math.abs(m.y) >= 2.47) m.vy = 0
  const damping = inching ? 6 : loaded ? 2.65 : 3.65, inertia = inching ? .34 : loaded ? .68 : .54
  m.dx += (-22 * m.swingX - damping * m.dx) * dt + (vx - m.vx) * inertia
  m.dy += (-22 * m.swingY - damping * m.dy) * dt + (vy - m.vy) * inertia
  m.swingX += m.dx * dt
  m.swingY += m.dy * dt
  // Rubber end stops and the short sling keep stock off the guard of
  // the saw, even if the operator keeps reversing at the travel limit.
  if (Math.abs(m.y + m.swingY) > 2.49) {
    m.swingY = clamp(m.y + m.swingY, 2.49) - m.y
    m.dy = 0
  }
  if (Math.abs(m.x + m.swingX) > 5.64) {
    m.swingX = clamp(m.x + m.swingX, 5.64) - m.x
    m.dx = 0
  }
}

// While the button is down the operator can inch along above the
// sleepers. Keep clear of nearby stock, including a misplaced bundle.
function clearance(m: Mill, x: number, y: number, hook: boolean) {
  if (Math.abs(x) < 3.12 || (x > 0 && Math.abs(y) < 1) || (x < 0 && y > 1)) return aisleHeight
  let z = x < 0 && y > -1.55 ? feederZ : bearerZ
  function over(pack: Position & { z: number }) {
    if (Math.abs(pack.x - x) < 3.65 && Math.abs(pack.y - y) < 1.65) z = Math.max(z, pack.z + stackStep)
  }
  if (hook) over(pickup(m))
  if (m.waiting !== undefined) over({ x: feederX, y: 0, z: feederZ })
  for (let i = 0; i < m.placed; i++) over(seat(m, i))
  return z + (hook ? .18 : stackStep + .16)
}

// The brake slows the trolley before the slings settle. Decide where
// the timber actually landed at contact.
function descend(m: Mill, dx: number, dy: number, dt: number, held: boolean) {
  trolley(m, held ? dx : 0, held ? dy : 0, dt, held)
  const hook = m.stage === 'hook'
  const mark = landing(m)
  const x = m.x + m.swingX, y = m.y + m.swingY
  if (held) {
    vertical(m, clearance(m, x, y, hook), dt)
    return
  }
  const bed = support(m, { x, y })
  // Stop above the highest possible stack if there is no footing or
  // if a swinging load could sweep across the pedestrian aisle.
  const steady = mark.drift < .86 && Math.hypot(m.swingX, m.swingY) < .24
  const z = hook ? mark.z : bed?.z
  const stop = !hook && Math.abs(x) < 3.12 ? aisleHeight : 2.05
  if (m.z > stop) {
    vertical(m, stop, dt)
    return
  }
  if (!steady || z === undefined) {
    stage(m, hook ? 'miss' : 'hoist', !steady ? 'Let the swing settle.' :
      x < -3 && Math.abs(y) < 1 && m.waiting !== undefined ? 'The rollers are full.' :
      Math.abs(x) < 3.12 ? 'Keep the aisle clear.' : 'Both ends need support.')
    return
  }
  if (hook && !mark.aligned) {
    // Empty jaws can come down over the wrong piece of stock. Stop
    // before they penetrate an already strapped stack.
    if (vertical(m, Math.max(z, bed?.z ?? 0, .7) + stackStep, dt))
      stage(m, 'miss', 'Missed the bands. Try again.')
    return
  }
  if (hook) {
    // The tapered jaws draw in over the bands on the way down.
    m.x += (mark.x - m.x) * dt * 11
    m.y += (mark.y - m.y) * dt * 11
    m.swingX *= 1 - dt * 12
    m.swingY *= 1 - dt * 12
  }
  const drawingIn = hook && Math.hypot(mark.missX, mark.missY) > .045
  if (!vertical(m, z + stackStep + (drawingIn ? .06 : 0), dt) || drawingIn) return
  m.vx = m.vy = m.dx = m.dy = 0
  if (hook) {
    m.x = mark.x
    m.y = mark.y
    m.swingX = m.swingY = 0
    delete m.rest
  }
  if (mark.reposition) {
    m.waiting = m.placed
    m.placed--
    m.seats!.pop()
    m.precision = Math.max(0, m.precision - accuracy(mark.x - rackX, mark.y - band(m) * rackY))
    delete m.lastPlacement
  }
  stage(m, hook ? 'rig' : 'strap')
}

function unhook(m: Mill, dt: number) {
  // The timber is at rest. Bring the carriage over it as the jaws
  // open, so the last bit of swing never jerks the bridge sideways.
  const position = sling(m)
  const travel = dt / Math.max(dt, latchTime - m.tying)
  m.x += m.swingX * travel
  m.y += m.swingY * travel
  m.swingX = position.x - m.x
  m.swingY = position.y - m.y
  m.tying += dt
  if (m.tying < latchTime) return
  // Older saves already credited a placement at the start of descent.
  if (!m.seats) {
    m.placed++
    stage(m, 'raise')
    return
  }
  const bed = support(m, position)!
  const mark = landing(m)
  if (bed.bay === band(m) && mark.aligned) {
    m.precision += mark.precision
    m.lastPlacement = Math.round(100 * mark.precision)
    m.seats.push(position)
    m.placed++
    stage(m, 'raise')
  } else {
    m.rest = position
    const message = !bed.bay ? '' : bed.bay !== band(m)
      ? band(m) < 0 ? 'Blue bands go on rack I.' : 'Orange bands go on rack II.'
      : 'One end’s out. Lift it again.'
    stage(m, 'raise', message)
  }
}

// Releasing the controls interrupts an unfinished descent. The hoist
// clears the walkway without making the operator commit to a placement.
export function parkCrane(m: Mill, dt: number) {
  if (m.stage === 'hook') stage(m, 'miss')
  if (m.stage === 'lower' && m.seats) stage(m, 'hoist')
  if (m.stage === 'miss' || m.stage === 'hoist') liftClear(m, dt)
  else if (m.stage === 'loaded' || m.stage === 'empty') trolley(m, 0, 0, dt)
}

function liftClear(m: Mill, dt: number) {
  trolley(m, 0, 0, dt)
  if (vertical(m, 2.75, dt)) stage(m, m.stage === 'miss' ? 'empty' : 'loaded')
}

export function handleCrane(m: Mill, x: number, y: number, press: boolean, dt: number, held = false) {
  m.elapsed += dt
  spotter(m, dt)
  if (m.elapsed >= m.until) m.signal = ''
  switch (m.stage) {
    case 'empty':
    case 'loaded': {
      trolley(m, x, y, dt)
      if (!press) return
      if (m.stage === 'loaded' || !m.placed)
        m.seats ??= m.pattern.slice(0, m.placed).map(b => ({ x: rackX, y: rackY * b }))
      stage(m, m.stage === 'empty' ? 'hook' : 'lower', '')
      break
    }
    case 'hook':
    case 'lower': {
      if (m.stage === 'lower' && !m.seats) {
        // Complete a pre-existing automatic descent from a previous save.
        const mark = landing(m)
        m.x = mark.x
        m.y = mark.y
        m.swingX = m.swingY = 0
        if (vertical(m, mark.z + stackStep, dt)) stage(m, 'strap')
      } else if (press) stage(m, m.stage === 'hook' ? 'miss' : 'hoist')
      else descend(m, x, y, dt, held)
      break
    }
    case 'clear': // A rack saved while Leon was crossing the aisle.
    case 'rig':
      m.tying += dt
      if (m.tying >= latchTime) stage(m, 'hoist')
      break
    case 'miss':
    case 'hoist':
      liftClear(m, dt)
      break
    case 'strap':
      unhook(m, dt)
      break
    case 'raise':
      if (vertical(m, 2.75, dt)) {
        if (m.waiting === m.placed) delete m.waiting
        stage(m, m.placed >= m.pattern.length ? 'done' : 'empty')
      }
      break
    case 'done': return
  }
}
