// Metres from the centre of Cole Timber. The floor plan, operator,
// spotter and trolley all use these same stations.
export const craneDesk = { x: 5.47, y: 5.255 }
export const operator = { x: craneDesk.x, y: craneDesk.y + .78 }
export const sawStop = { x: 2.6, y: -3.45 }
// Keep the rail ends beyond the bridge buffers and clear of the view
// across the controls from the landing pad side.
export const runwayX = 7.67
export const runwayEnds = [-3.61, 3.66]
export const rollersX = -5.15
export const feederX = -4.4
export const rackX = 3.9
export const rackY = 2.15
export const stackStep = .55
export const safetyLine = 4.68
export const apronX = 1.69
export const latchTime = .32
const hooks = { x: .58, y: .47 }
const firstTier = { x: .48, y: .36 }
const secondTier = { x: .41, y: .29 }
export type Lift = 'empty' | 'hook' | 'rig' | 'clear' | 'hoist' | 'loaded' | 'lower' | 'strap' | 'raise' | 'done'
export type Mill = {
  operating: boolean
  stage: Lift
  elapsed: number
  pattern: number[]
  placed: number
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
export const rigged = (m: Mill) => swings(m) || m.stage === 'clear' || m.stage === 'strap'
export const rackScore = (m: Mill) => Math.round(100 * m.precision / m.pattern.length)
export function landing(m: Mill) {
  const bay = band(m)
  const loaded = swings(m) || m.stage === 'strap' || m.stage === 'done'
  const x = loaded ? rackX : feederX
  const y = loaded ? rackY * bay : 0
  const tier = loaded ? stacks(m, bay) : 0
  const z = loaded ? .15 + stackStep * tier : .36
  const missX = x - (m.x + m.swingX), missY = y - (m.y + m.swingY)
  const drift = Math.hypot(m.vx + m.dx, m.vy + m.dy)
  // The operator sees an ellipse on the landing plane. A corner of its
  // bounding box can be well outside the ring.
  const tolerance = loaded ? tier ? secondTier : firstTier : hooks
  const aligned = (missX / tolerance.x) ** 2 + (missY / tolerance.y) ** 2 <= 1
  const precision = 1 - Math.min(1, Math.hypot(missX, missY) / .8)
  // A passing pack is not steady merely because the trolley and swing
  // velocities cancel for one frame. Test the cable angle as well.
  const ready = aligned && drift < (loaded ? .62 : .8) && Math.hypot(m.vx, m.vy) < 1 && Math.hypot(m.swingX, m.swingY) < (loaded ? .18 : .24)
  const label = loaded ? bay < 0 ? 'Bay 1' : 'Bay 2' : 'Rollers'
  return { x, y, z, label, ready, aligned, drift, missX, missY, precision, tolerance, tier }
}

export function directions(m: Mill) {
  const mark = landing(m)
  if (mark.ready) return m.stage === 'empty' ? 'On the hooks' : 'Right there'
  if (mark.aligned) return 'Let it settle'
  const { missX: x, missY: y } = mark
  return Math.abs(x) > Math.abs(y) * 1.2 ? x > 0 ? 'Right' : 'Left' : y > 0 ? 'Down' : 'Up'
}

const clamp = (x: number, limit: number) => Math.min(limit, Math.max(-limit, x))
function stage(m: Mill, next: Lift) {
  m.stage = next
  m.elapsed = 0
  m.tying = 0
  m.signal = ''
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
function trolley(m: Mill, x: number, y: number, dt: number) {
  const factor = dt * (m.stage === 'empty' ? 10 : 7)
  const speed = (m.stage === 'empty' ? 4.45 : 3.75) / Math.max(1, Math.hypot(x, y))
  const vx = m.vx, vy = m.vy
  m.vx += (speed * x - vx) * factor
  m.vy += (speed * y - vy) * factor
  m.x = clamp(m.x + m.vx * dt, 5.42)
  m.y = clamp(m.y + m.vy * dt, 2.47)
  if (Math.abs(m.x) >= 5.42) m.vx = 0
  if (Math.abs(m.y) >= 2.47) m.vy = 0
  const loaded = m.stage === 'loaded'
  const damping = loaded ? 2.65 : 3.65, inertia = loaded ? .68 : .54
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

export function handleCrane(m: Mill, x: number, y: number, press: boolean, dt: number) {
  m.elapsed += dt
  spotter(m, dt)
  if (m.elapsed >= m.until) m.signal = ''
  const mark = landing(m)
  switch (m.stage) {
    case 'empty':
    case 'loaded': {
      trolley(m, x, y, dt)
      if (!press) return
      const spot = landing(m)
      if (!spot.ready) {
        m.signal = spot.aligned ? 'Wait for the swing' : spot.label + ' · ' + directions(m)
        m.until = m.elapsed + 1.5
        return
      }
      if (m.stage === 'loaded') {
        m.precision += spot.precision
        m.lastPlacement = Math.round(100 * spot.precision)
      }
      m.vx = m.vy = m.dx = m.dy = 0
      stage(m, m.stage === 'empty' ? 'hook' : 'lower')
      break
    }
    case 'hook':
    case 'lower': {
      const collecting = m.stage === 'hook'
      const targetX = collecting ? feederX : mark.x
      const targetY = collecting ? 0 : mark.y
      // The last few centimetres are taken up by the sloping guides.
      m.x += (targetX - m.x) * dt * 11
      m.y += (targetY - m.y) * dt * 11
      m.swingX *= 1 - dt * 12
      m.swingY *= 1 - dt * 12
      if (!vertical(m, (collecting ? .36 : mark.z) + stackStep, dt)) return
      m.x = targetX
      m.y = targetY
      m.swingX = m.swingY = 0
      stage(m, collecting ? 'rig' : 'strap')
      break
    }
    case 'clear': // A rack saved while Leon was crossing the aisle.
    case 'rig':
      m.tying += dt
      if (m.tying >= latchTime) stage(m, 'hoist')
      break
    case 'hoist':
      if (vertical(m, 2.75, dt)) stage(m, 'loaded')
      break
    case 'strap':
      m.tying += dt
      if (m.tying >= latchTime) {
        m.placed++
        stage(m, 'raise')
      }
      break
    case 'raise':
      if (vertical(m, 2.75, dt)) stage(m, m.placed >= m.pattern.length ? 'done' : 'empty')
      break
    case 'done': return
  }
}
