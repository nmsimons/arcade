import { underPortal, tunnel } from './blackwood.ts'
import { atHolds } from './gym.ts'
import { eyeRange, inverseFocal } from './visibility.ts'
import { mapCenter, overviewRadius } from './relief.ts'
import { coverAt, deckHeight, nearbyTrees, underBridge } from './valley.ts'
import { ease } from './gait.ts'
import { clamp, clearance, cruiseSpeed } from './flight.ts'
import type { Flight } from './flight.ts'

export const fixedRotation = Math.PI / 4
export const behind = (yaw: number) => -Math.PI / 2 - yaw

// Filter heading on the flight clock. Sliding backwards, braking and drifting
// in wind must never swing the camera around the aircraft.
export function followRotation(rotation: number, yaw: number, seconds: number) {
  const delta = behind(yaw) - rotation
  const arc = Math.atan2(Math.sin(delta), Math.cos(delta))
  return rotation + arc * (1 - Math.exp(-seconds / 0.32))
}

function dampedValue(initial: number, rate: number) {
  let blend = initial
  let velocity = 0
  return (target: number, seconds: number) => {
    const offset = blend - target
    const delta = (velocity + rate * offset) * seconds
    const decay = Math.exp(-rate * seconds)
    velocity = (velocity - rate * delta) * decay
    blend = target + (offset + delta) * decay
    if (Math.abs(blend - target) < 0.0001 && Math.abs(velocity) < 0.001) {
      blend = target
      velocity = 0
    }
    return blend
  }
}

// Keep the current velocity if a second tap reverses the overhead move.
export function flightCamera() {
  const blend = dampedValue(0, 6.8)
  return (overhead: boolean, seconds: number) => blend(Number(overhead), seconds)
}

const presetPitch = (steep: boolean) => ((steep ? 45 : 35) * Math.PI) / 180
// Lowest flight and walking view, also the fixed pickup elevation.
const lowPitch = Math.PI / 36
// Blackwood's terrain is resident. Keep the opposite rim in sight even
// from the canyon summit. Wattle generates tiles, so grow its horizon
// with elevation instead of loading distant slopes at street level.
function skyRadius(f: Flight) {
  const subject = f.pilot.mode === 'seated' ? f : f.pilot
  return f.region
    ? eyeRange + 10 + 800 * ease(subject.z / 150)
    : overviewRadius + Math.abs(subject.x - mapCenter)
}

const highPitch = 1.415
const tiltRate = 1.1
const tiltedPitch = (base: number, tilt: number) =>
  base + tilt * (tilt > 0 ? highPitch - base : base - lowPitch)
const relativeTilt = (base: number, angle: number) =>
  angle === base ? 0 : (angle - base) / (angle > base ? highPitch - base : base - lowPitch)

// Store the pilot's chosen elevation in radians so speed and altitude
// can't move it. Free look is a temporary orbit around that view.
export function flightLook() {
  const view = { rotation: 0, tilt: 0, elevation: undefined as number | undefined }
  let spin = 0,
    pitch = 0
  function step(
    input: { orbit: number; tilt: number } | undefined,
    dt: number,
    { stickTilt = 0, steep = false, leaving = false } = {},
  ) {
    const damping = 1 - Math.exp(-dt / (input ? 0.066 : 0.052))
    const orbit = input ? -input.orbit * 2.92 : clamp(-view.rotation * 4.8, -3.9, 3.9)
    if (!input && stickTilt) {
      // Start at the current angle, including any unfinished free-look return.
      const current = tiltedPitch(view.elevation ?? presetPitch(steep), view.tilt)
      view.elevation = clamp(current + stickTilt * tiltRate * dt, lowPitch, highPitch)
      pitch = view.tilt = 0
    }
    const tilt = input ? input.tilt * 1.82 : -view.tilt * (leaving ? 2.34 : 4.8)
    spin += (orbit - spin) * damping
    pitch += (tilt - pitch) * damping
    view.rotation = arc(view.rotation + spin * dt)
    view.tilt = clamp(view.tilt + pitch * dt, -1, 1)
    if (Math.abs(view.tilt) === 1) pitch = 0
    if (!input) {
      if (Math.abs(spin) + Math.abs(view.rotation) < 0.0001) spin = view.rotation = 0
      if (Math.abs(pitch) + Math.abs(view.tilt) < 0.0001) pitch = view.tilt = 0
    }
  }
  // The pilot inherits the current bearing. Keep any flight-only
  // pitch in the lens until it eases out over the exit.
  function leave(rotation: number, steep = false) {
    const camera = footCamera(rotation + view.rotation)
    if (view.elevation !== undefined) {
      view.tilt = relativeTilt(presetPitch(steep), tiltedPitch(view.elevation, view.tilt))
    }
    view.rotation = spin = pitch = 0
    return camera
  }
  function board(camera: Camera, rotation: number, steep: boolean) {
    view.rotation = arc(camera.rotation - rotation)
    // Ease from the walking view back to the pilot's chosen flight angle.
    const level = presetPitch(steep)
    view.tilt = relativeTilt(view.elevation ?? level, clamp(level + camera.tilt, 0.36, 1.23))
    spin = camera.followRate + camera.orbit
    pitch = 0
  }
  return { view, step, leave, board }
}

// Filter only the ground reference. Collective changes still move the
// helicopter immediately, and the instruments always use actual clearance.
export function groundFollow() {
  let last = -1
  let surfaceSpring: ReturnType<typeof dampedValue> | undefined
  let elapsed = 0
  let groundTarget = 0
  let footSlope: ReturnType<typeof dampedValue> | undefined
  let screen = 0
  let dropping: ReturnType<typeof dampedValue> | undefined
  let running: ReturnType<typeof dampedValue> | undefined
  let recent = 0
  function follow(surface: number, time: number, speed = 0) {
    if (!surfaceSpring || time < last) {
      surfaceSpring = dampedValue(surface, 9)
      groundTarget = surface
      dropping = running = footSlope = undefined
    }
    elapsed = Math.max(0, time - last)
    last = time
    // At cruise, give short rises less weight than the valley floor.
    // Let the view widen sooner when the ground falls away. Both delays
    // recede as we brake, restoring the original hover and landing response.
    const timeScale = 1 + (speed / 11) ** 2
    const delay = (speed / 16) ** 2
    groundTarget =
      delay > 0.02 ? surface + Math.min(0, groundTarget - surface) * Math.exp(-elapsed / delay) : surface
    return surfaceSpring(groundTarget, elapsed / timeScale)
  }
  // Ride through the braking plant of a reversal. Slow back to the
  // close camera on a real stop or when the pilot starts to climb.
  follow.run = (target: number, turn: boolean) => {
    if (!running) {
      recent = target
      running = dampedValue(target, 7.4)
    }
    recent = Math.max(target, recent - elapsed * (turn ? 0.18 : 2.5))
    return running(recent, elapsed)
  }
  // Let the pilot accelerate down the frame and absorb the last
  // metre at touchdown. Cap the lag on very high drops.
  follow.drop = (z: number, falling: boolean) => {
    if (!dropping) {
      if (!falling) return z
      dropping = dampedValue(z, 14)
    }
    const lag = dropping(z, elapsed) - z
    if (!falling && lag < 0.003) dropping = undefined
    return z + 1.86 * Math.tanh(Math.max(0, lag) / 1.86)
  }
  follow.foot = (angle: number) => {
    if (!footSlope) {
      screen = angle
      footSlope = dampedValue(angle, 9)
    }
    screen = angle < 0 ? angle : angle + Math.max(0, screen - angle) * Math.exp(-elapsed * 1.6)
    return footSlope(screen, elapsed)
  }
  return follow
}

// Over a shop-lined street the usual low follow angle can put the
// entire pilot behind a roof. Rise just enough to see the pavement.
// Roofs include a margin above the helmet. The ground is handled separately.
function streetAngle(f: Flight, c: number, s: number, resting: number) {
  const p = f.pilot
  if (p.focus < 0.25 || f.rooms?.cut || p.mode === 'driving' || f.truck.blend === 1) return 0
  const floor = f.ground
  const terrain = f.terrain
  const height = p.z - 0.76 * p.travel.rise
  let angle = 0
  for (let d = 0.7; d < 23; d += 0.9) {
    const x = p.x + s * d,
      y = p.y + c * d
    // A covered footpath is visible from street level. Pitching over
    // the awning would put the roof squarely in front of the pilot.
    if (!f.region && p.travel.mode === 'swim' && underBridge(x, y)) continue
    const roof =
      f.training && Math.abs(x - 6) < 16 && Math.abs(y - 27) < 16
        ? Math.max(floor(x, y, height), deckHeight(x, y,0,false,f.parking))
        : floor(x, y, height)
    const rise = roof - height
    if (rise < 1.8 || roof <= terrain(x, y) + 0.45) continue
    const need = Math.atan2(rise + 0.72, d)
    angle = Math.max(angle, need)
    if (angle > 0.99) break
  }
  // Look beneath a canopy as the pilot moves into its shade. A
  // steep manual view still wins. Check the open side of the roof
  // and the line of sight through any nearby stand of trees.
  let pitch = resting
  if (
    !f.region &&
    p.mode === 'walking' &&
    height < 1.6 &&
    resting < 0.82 &&
    (p.travel.mode === 'ground' || p.travel.mode === 'air' || p.travel.mode === 'wall')
  ) {
    const x = p.x + 0.17 * p.vx,
      y = p.y + 0.17 * p.vy
    const cover = coverAt(x, y, f.training)
    if (cover && cover.clearance > height + 1.8 && c * cover.direction > 0) {
      let low = resting
      // Where one canopy joins another, the far lip can be the one
      // hiding the helmet. Trace through both in the viewing direction.
      let span: typeof cover | undefined = cover
      for (let i = 0; span && i < 2; i++) {
        const front: number = (span.front + span.depth * span.direction - y) / c
        const side = s ? (span.x + (Math.sign(s) * span.width) / 2 - x) / s : Infinity
        const d: number = Math.min(front, side)
        low = Math.min(low, Math.max(0.277, Math.atan2(span.clearance - height - 1.8, d)))
        span = i ? undefined : coverAt(x + s * (d + 0.01), y + c * (d + 0.01),f.training)
      }
      if (low < resting)
        for (const tree of nearbyTrees(x + s * 10, y + c * 10)) {
          const dx = tree.x - x,
            dy = tree.y - y
          const d = dx * s + dy * c
          if (d < 0 || d > 22 || Math.abs(dy * s - dx * c) > tree.h * 0.25 + 0.34) continue
          low = Math.max(low, Math.atan2(tree.z + tree.h - height, d))
        }
      pitch -= Math.max(0, resting - low) * ease((0.82 - resting) / 0.18)
    }
  }
  return Math.max(pitch, Math.min(0.99, angle)) - resting
}

// Lift the walking camera only where the bank behind the pilot would
// intersect its sightline. A steep wall can also clear the camera when
// the horizontal reach of the orbit falls short of the wall.
function bankAngle(f: Flight, c: number, s: number, lens: number, pitch: number) {
  const p = f.pilot
  const terrain = f.terrain
  // Follow the surface instead of chasing the swimmer's bob on every stroke.
  const z = p.travel.mode === 'swim' ? p.travel.waterZ + 0.08 : p.z + 1 - 0.76 * p.travel.rise
  let grade = Math.tan(pitch)
  const reach = Math.min(96, Math.cos(pitch) / lens)
  for (let d = 1; d < reach; d += 0.5) {
    const x = p.x + s * d, y = p.y + c * d
    if (!f.region && z < tunnel.roof && underPortal(x, y)) continue
    const rise = terrain(x, y) - z + 0.6
    if (rise <= d * grade) continue
    const height = Math.sqrt(1 / (lens * lens) - d * d)
    grade = Math.max(grade, Math.min(rise, height) / d)
  }
  return Math.max(0, Math.atan(grade) - pitch)
}

export function framing(
  f: Flight,
  speedZoom: number,
  w: number,
  h: number,
  wide: boolean,
  steep = false,
  follow?: number,
  tilt = 0,
  overhead = 0,
  followGround?: ReturnType<typeof groundFollow>,
  look?: { rotation: number; tilt: number; elevation?: number },
  eye?: Eye | null,
) {
  if (eye && eye.blend >= 0.5) return eyeView(f, eye, w, h)
  const baseRotation = follow ?? fixedRotation
  const rotation = baseRotation + (look?.rotation ?? 0)
  const c = Math.cos(rotation),
    s = Math.sin(rotation)
  // Forward travel leads the aircraft in the frame without changing pitch.
  const base = presetPitch(steep)
  const pace = follow === undefined ? 0 : clamp(speedZoom / 1.35, 0, 1)
  const transit = pace * pace * (3 - 2 * pace)
  // Looking sideways is still forward flight. Measure travel on the follow bearing.
  const forward = look?.rotation
    ? -(f.vx * Math.sin(baseRotation) + f.vy * Math.cos(baseRotation))
    : -(f.vx * s + f.vy * c)
  const speed = Math.hypot(f.vx, f.vy)
  const along = clamp(forward / Math.max(8, 0.8 * speed), 0, 1)
  const chase = transit * along * along * (3 - 2 * along)
  const focus = f.pilot.focus
  const gap = clearance(f)
  const surface = f.z - gap
  const baseZ = followGround ? followGround(surface, f.time, speed) : surface
  const altitude = Math.max(0, f.z - baseZ) * (1 - focus)
  const driving = f.pilot.mode === 'driving' ? 1 : f.truck.blend
  const walking = focus * (1 - driving)
  const pilot = f.pilot
  const onFoot =
    pilot.mode === 'walking' &&
    !f.rooms?.cut &&
    (pilot.travel.mode === 'ground' || pilot.travel.mode === 'air' || pilot.travel.mode === 'vault')
  const run = onFoot ? ease((pilot.speed - 3.6) / 6.65) : 0
  const sprint = walking * (1 - overhead) * (followGround ? followGround.run(run, !!pilot.turn) : run)
  const level = clamp(base + tilt - 0.185 * sprint, 0.36 + (lowPitch - 0.36) * walking, 1.23)
  const resting = tiltedPitch(pilot.mode === 'seated' ? look?.elevation ?? level : level, look?.tilt ?? 0)
  // A lower angle shows more of the route at the same scale. Keep the
  // aircraft readable and let altitude widen the view independently.
  const pullback = 1 + (follow === undefined ? 1.44 : 0.27 + 0.13 * transit + 0.14 * speedZoom) * speedZoom
  const speedScale = Math.min(w / (wide ? 64 : 36), h / (wide ? 38 : 22)) / pullback
  // Limit zoom on steep views so the ground marker stays in frame at altitude.
  const high = ease((altitude - 38) / 102)
  const fitPitch = base + (1.04 - base) * high
  const fit = Math.cos(Math.min(fitPitch, resting))
  const altitudeScale = (h * (h < 510 ? 0.44 : 0.53)) / (0.84 * altitude * fit + 5.5)
  const roadScale = 1 + driving * (0.066 + Math.max(f.truck.pace, 9 * f.truck.queue) * 0.033)
  // Pull out as the parachute fills, then ease back to walking scale.
  const canopy = ease(f.pilot.travel.canopyView)
  const push = eye ? 1 + 0.62 * ease(eye.blend * 2) : 1
  const zoom =
    push *
    ((1 + focus * (0.94 - 0.52 * canopy)) / (roadScale + 0.083 * sprint)) *
    (speedScale ** -5 + altitudeScale ** -5) ** -0.2
  const lens = inverseFocal({ zoom, h, overhead })
  const room = f.rooms?.focus ?? 0
  // The selected flight pitch remains fixed through turns in tight valleys.
  // The colour pass keeps foreground ridges clear of the cabin.
  const swimming = pilot.mode === 'walking' && pilot.travel.mode === 'swim'
  const bank = (onFoot || swimming) && lens > 0 ? bankAngle(f, c, s, lens, resting) : 0
  const streetPitch = streetAngle(f, c, s, resting)
  const target = bank > 0 ? Math.max(bank, streetPitch) : streetPitch
  // Rise in time to clear the bank, then settle back through the usual spring.
  const eased = followGround ? followGround.foot(target) : target
  const street = bank > 0 ? Math.max(bank, eased) : eased
  const clear = resting + focus * Math.min(street, Math.max(0, 1.23 - resting))
  const outsidePitch =
    Math.max(Math.min(look ? lowPitch : 0.33, level), clear) +
    overhead * (Math.PI / 2 - clear) +
    room * Math.min(0.32, 1.26 - resting)
  // Blend through the cab door. Once driving, even a lingering roof
  // correction or a diagonal orbit input must leave the road angle fixed.
  const elevation = outsidePitch * (1 - driving) + lowPitch * driving
  const sin = Math.sin(elevation),
    cos = overhead === 1 ? 0 : Math.cos(elevation)
  // At steep angles leave room for two seconds of low cruise ahead.
  // The same extra lead offsets the aircraft rising in frame over deep gullies.
  const steepView = ease((resting - presetPitch(false)) / (presetPitch(true) - presetPitch(false)))
  const ahead = 0.14 + 0.04 * Math.max(steepView, high)
  // Near the horizon, lead measured along the ground can pull the eye
  // almost into the tail. Limit that travel and aim above the cabin instead.
  const shallow = (1 - focus) * ease((25 - (elevation * 180) / Math.PI) / 15)
  // A rotating background must never change the lens or scale. The
  // foreground is resolved in the colour pass at the selected elevation.
  const lead =
    (chase * (1 - overhead) * (1 - shallow) * h * ahead) / (sin * zoom) +
    driving * clamp(f.truck.lead * 0.736, -4, Math.min(13, (h * 0.19) / (sin * zoom)))
  // Let the aircraft move against a steady landscape during corrections.
  const subject = f.hoverAnchor ?? f
  // Give the room a little more of the frame, without losing sight of
  // the walker near the walls of a large hangar or in a narrow viewport.
  const home = f.rooms?.cut?.lot
  const inset = (f.rooms?.framing ?? 0) * (1 - driving)
  const roomX = home ? home.x - f.pilot.x : 0
  const roomY = home ? home.y - f.pilot.y : 0
  const bias = inset * Math.min(.86, .19 * Math.min(w,h) / (zoom * Math.max(1,Math.hypot(roomX,roomY))))
  const centerX = subject.x + focus * (f.pilot.x - subject.x) - s * lead + roomX * bias
  const centerY = subject.y + focus * (f.pilot.y - subject.y) - c * lead + roomY * bias
  // Let the pilot move within the frame on takeoff. Follow the fall
  // below the launch surface so long drops never leave the screen.
  const { travel, z } = f.pilot
  // Follow the surface during a swim. Only the swimmer should bob.
  let shoulder = z + 0.48 * canopy
  if (travel.mode === 'swim') shoulder += (travel.waterZ - 0.92 - z) * ease((travel.immersion - 0.68) / 0.32)
  else if (travel.mode === 'hang' && travel.hold?.fromWater) {
    const lift = ease(travel.time / travel.hold.settle)
    shoulder += (travel.waterZ - 0.92 - travel.start.z) * ease((travel.immersion - 0.68) / 0.32) * (1 - lift)
  }
  if (followGround)
    shoulder = followGround.drop(
      shoulder,
      travel.mode === 'air' && travel.freeFall && travel.vz < 0 && !travel.parachute,
    )
  // Keep the cab below the lane ahead as the driving view widens.
  const centerZ =
    (f.z * 0.47 + baseZ * 0.53 + 1.5) * (1 - focus) +
    (shoulder + 1 - 0.76 * travel.rise - .42 * inset) * focus +
    shallow * (0.53 * (f.z - baseZ) + ((0.055 + 0.05 * chase) * h) / zoom) +
    (driving * 0.115 * h) / zoom
  const floor = f.region?.terrainHeight(centerX, centerY) ?? 0
  const depth = Math.max(0, centerZ - Math.min(floor, baseZ))
  // Intersect the top edge of the lens with the valley floor. It sees
  // farther than the centre plane, especially at road speed.
  const topEdge = (h * 0.48) / zoom
  const slope = topEdge * lens
  // As the upper ray approaches horizontal, switch to the same bounded
  // skyline as first person before the ground intersection goes to infinity.
  const descent = sin - slope * cos
  const skyBlend = ease((0.04 - descent) / 0.02)
  const far = skyBlend ? 0 : (topEdge + depth * (cos + slope * sin)) / descent
  const shadowRadius = Math.min(
    skyBlend ? 80 : Infinity,
    Math.hypot(w / 2, (h * 0.52 + depth * cos * zoom) / sin) / zoom,
  )
  // In plan view the lower half extends slightly farther than the upper.
  const radius = skyBlend ? skyRadius(f) : Math.max(
    shadowRadius,
    Math.hypot(((w * 0.5) / zoom) * (1 + lens * (far * cos + depth * sin)), far),
  )
  return projection({
    firstPerson: false,
    shallow,
    skyBlend,
    transition: eye?.blend ?? 0,
    w,
    h,
    zoom,
    overhead,
    clearance: gap,
    centerX,
    centerY,
    centerZ,
    radius,
    shadowRadius,
    sin,
    cos,
    rotation,
    c,
    s,
  })
}

type Eye = { rotation: number; tilt: number; spin: number; lift: number; blend: number }

// A one-metre focus plane gives the eye a wide field of view and keeps
// nearby surfaces in front of the near clip plane, even looking straight up.
export function eyeView(f: Flight, eye: Eye, w: number, h: number) {
  const p = f.pilot
  const { rotation, tilt } = eye
  const c = Math.cos(rotation), s = Math.sin(rotation)
  const sin = Math.sin(tilt), cos = Math.cos(tilt)
  const height = 1.63 - 0.54 * p.travel.crouch - 0.17 * p.travel.landing
  return projection({
    firstPerson: true,
    shallow: 0,
    skyBlend: 1,
    transition: eye.blend,
    w, h, zoom: h * (0.78 + 0.15 * ease(2 - 2 * eye.blend)), overhead: 0,
    clearance: clearance(f),
    centerX: p.x - s * cos, centerY: p.y - c * cos, centerZ: p.z + height - sin,
    radius: skyRadius(f), shadowRadius: 39, sin, cos, rotation, c, s,
  })
}

function projection(v: {
  firstPerson: boolean; shallow: number; skyBlend: number; transition: number; w: number; h: number; zoom: number; overhead: number
  clearance: number; centerX: number; centerY: number; centerZ: number
  radius: number; shadowRadius: number; sin: number; cos: number; rotation: number; c: number; s: number
}) {
  const { w, h, zoom, centerX, centerY, centerZ, sin, cos, c, s } = v
  function groundVector(dx: number, dy: number) {
    return { x: c * dx - s * dy, y: (s * dx + c * dy) * sin }
  }
  const lens = inverseFocal(v)
  function project(x: number, y: number, z: number) {
    const dx = x - centerX,
      dy = y - centerY,
      dz = z - centerZ
    const front = s * dx + c * dy
    // Keep bearings pointing the right way even behind the eye.
    const scale = zoom / Math.max(0.01, 1 - lens * (front * cos + dz * sin))
    return {
      x: w * 0.5 + (c * dx - s * dy) * scale,
      y: h * 0.48 + (front * sin - dz * cos) * scale,
    }
  }
  return { ...v, project, groundVector }
}
export function nextZoom(f: Flight, current: number, seconds: number) {
  const speed = Math.hypot(f.vx, f.vy)
  // Allow another 4 m/s of ground speed with a tailwind.
  const travel = clamp(speed, 1.8, cruiseSpeed + 4)
  const target = (travel - 1.8) / 16 + Math.max(0, travel - 17.8) * 0.02
  // Open promptly on acceleration. Let the view settle more slowly on approach.
  const rate = target > current ? 2.8 : 1.25
  return current + (target - current) * (1 - Math.exp(-seconds * rate))
}
export type View = ReturnType<typeof projection>

export function footCamera(rotation: number) {
  return {
    rotation,
    eye: null as Eye | null,
    steering: rotation,
    bearing: NaN,
    neutral: 0,
    tilt: 0,
    hold: 0,
    orbit: 0,
    lift: 0,
    followRate: 0,
  }
}

type Camera = ReturnType<typeof footCamera>
const arc = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

// Keep a held course straight through an automatic pan. As the thumb
// sweeps toward a different direction, progressively take that direction
// from the current view. Ignore stick noise and a brief trip through centre.
export function moveBearing(camera: Camera, right: number, down: number) {
  if (Math.hypot(right, down) < 0.01) return camera.steering
  const bearing = Math.atan2(down, right)
  if (Number.isFinite(camera.bearing)) {
    const change = Math.abs(arc(bearing - camera.bearing))
    if (change < 0.038) return camera.steering
    const correction = arc(camera.rotation - camera.steering)
    // Flicking straight back retraces the line just travelled.
    if (change < 2.93) camera.steering += correction * Math.min(1, change * 1.18)
  }
  camera.bearing = bearing
  return camera.steering
}

// Follow must not put the cabin between the viewer and a disembarking
// pilot. Check the near part of the sight line in aircraft coordinates.
function cabinInFront(f: Flight, rotation: number) {
  const p = f.pilot
  const x = p.x - f.x,
    y = p.y - f.y
  if (x * x + y * y > 42 || Math.abs(p.z - f.z) > 2.5) return false
  const c = Math.cos(f.yaw),
    s = Math.sin(f.yaw)
  const along = x * c + y * s,
    across = y * c - x * s
  const a = Math.sin(rotation + f.yaw),
    b = Math.cos(rotation + f.yaw)
  for (let d = 0.25; d < 3.6; d += 0.24) {
    const u = along + a * d,
      v = across + b * d
    if (u > -2.35 && u < 2.62 && Math.abs(v) < 1.21) return true
    if (u > -6.95 && u <= -2.35 && Math.abs(v) < 0.5) return true
  }
  return false
}

export function orbitPilot(
  camera: ReturnType<typeof footCamera>,
  f: Flight,
  input: { x: number; y: number; orbit: number; tilt: number },
  follow: boolean,
  dt: number,
  looking = false,
  steep = false,
) {
  const p = f.pilot
  // Keep the external orbit fixed. The same short push and blink runs
  // backwards on release, including if the trigger reverses mid-blink.
  if (looking || camera.eye) {
    const eye = (camera.eye ??= { rotation: behind(p.yaw), tilt: 0.08, spin: 0, lift: 0, blend: 0 })
    eye.blend = clamp(eye.blend + (looking ? 1 : -1) * dt / 0.34, 0, 1)
    if (!eye.blend) camera.eye = null
    const response = 1 - Math.exp(-dt / 0.055)
    eye.spin += (-input.orbit * 2.65 - eye.spin) * response
    eye.lift += (input.tilt * 1.96 - eye.lift) * response
    eye.rotation = arc(eye.rotation + eye.spin * dt)
    eye.tilt = clamp(eye.tilt + eye.lift * dt, -1.48, 1.48)
    camera.orbit = camera.lift = camera.followRate = 0
    camera.bearing = NaN
    camera.steering = camera.rotation
    camera.hold = 0.4
    return
  }
  const moving = Math.hypot(input.x, input.y) > 0.01
  const driving = p.mode === 'driving'
  const manual = input.orbit !== 0 || (!driving && input.tilt !== 0)
  const damping = 1 - Math.exp(-dt / 0.105)
  camera.orbit += (-input.orbit * 2.62 - camera.orbit) * damping
  if (driving) camera.lift = 0
  else {
    camera.lift += (input.tilt * 0.94 - camera.lift) * damping
    camera.tilt = clamp(camera.tilt + camera.lift * dt, lowPitch - presetPitch(steep), 0.5)
  }
  const spin = camera.orbit * dt
  camera.rotation += spin
  camera.steering += spin
  camera.hold = manual ? 1.36 : Math.max(0, camera.hold - dt)
  if (p.mode === 'entering' || p.mode === 'seated' || p.mode === 'exiting') {
    // Come round just far enough to see the skid on the pilot's side.
    // Keep a manually chosen angle while the thumb is still looking.
    if (camera.hold || (p.mode === 'exiting' && !follow)) camera.followRate = 0
    else {
      const exit = p.mode === 'exiting'
      const target = exit ? behind(f.yaw) + (p.side * Math.PI) / 2 : follow ? behind(f.yaw) : fixedRotation
      const angle = arc(target - camera.rotation)
      const delta = exit ? angle - clamp(angle, -0.88, 0.88) : angle
      const visible = exit && !camera.followRate && !cabinInFront(f, camera.rotation)
      const rate = visible ? 0 : clamp(delta * 2.7, -1.83, 1.83) * (exit ? 1 : 1 - p.focus)
      camera.followRate += (rate - camera.followRate) * damping
      camera.rotation += camera.followRate * dt
      camera.tilt *= Math.exp(-dt / 0.51)
    }
  } else if (follow && !camera.hold && p.travel.scramble && p.travel.scramble.weight > 0.16) {
    // Keep the eye on the valley side on a downclimb. The held
    // stick still follows its original bearing during the pan.
    const uphill = Math.atan2(p.gradeY, p.gradeX)
    const angle = arc(behind(uphill) - camera.rotation)
    const desired = angle - clamp(angle, -1.08, 1.08)
    const rate = clamp(desired * 2.9, -1.75, 1.75)
    camera.followRate += (rate - camera.followRate) * damping
    camera.rotation += camera.followRate * dt
    camera.tilt += (-0.115 - camera.tilt) * (1 - Math.exp(-dt / 0.54))
  } else if (follow && !camera.hold && (p.travel.ascent || p.travel.descent)) {
    // Keep both hands and the next grip visible. An orbit chosen on
    // the right stick takes priority, including a side view of a jump.
    const face = behind((p.travel.ascent ?? p.travel.descent!).yaw)
    const angle = arc(camera.rotation - face)
    // On a field of handholds let the player compare lateral gaps
    // without foreshortening the route, even during an airborne reach.
    const onHolds = !!p.travel.ascent?.route
    const target = onHolds
      ? clamp(angle, -0.227, 0.227)
      : (Math.sign(angle) || 1) * clamp(Math.abs(angle), 0.385, 0.894)
    camera.followRate += (clamp((target - angle) * 3.4, -2.36, 2.36) - camera.followRate) * damping
    camera.rotation += camera.followRate * dt
    camera.tilt += ((onHolds ? -0.258 : -0.196) - camera.tilt) * (1 - Math.exp(-dt / 0.46))
  } else if (follow && !camera.hold && p.travel.line?.ladder) {
    // From a roof approach the building can hide the entire descent.
    // Ease around the nearer upright and keep both rail tips visible.
    const line = p.travel.line
    const delta = arc(behind(Math.atan2(line.dy, line.dx)) - camera.rotation)
    const limit = Math.min(0.78, Math.abs(delta))
    camera.rotation += (delta - Math.sign(delta) * limit) * (1 - Math.exp(-dt / 0.38))
    camera.followRate = 0
  } else if (follow && !camera.hold && p.travel.mode === 'rope' && p.travel.time > 0.22) {
    // Come just far enough around the climber to see one hand pass
    // the other, without looking back through the supporting wall.
    const offset = arc(camera.rotation - behind(p.yaw))
    const side = Math.sign(offset) || 1
    const target = side * clamp(Math.abs(offset), 1.04, 1.38)
    camera.rotation += clamp(target - offset, -1, 1) * (1 - Math.exp(-dt / 0.55))
    camera.tilt += (-0.18 - camera.tilt) * (1 - Math.exp(-dt / 0.58))
    camera.followRate = 0
  } else if (follow && !camera.hold && p.travel.mode === 'rappel') {
    // See the brake hand and the landing past the skid in one shot.
    const target = behind(f.yaw) + p.side * 0.49
    camera.rotation += arc(target - camera.rotation) * (1 - Math.exp(-dt / 0.58))
    camera.tilt += (-0.14 - camera.tilt) * (1 - Math.exp(-dt / 0.7))
  } else if (
    follow &&
    !camera.hold &&
    (f.truck.blend || p.mode === 'toTruck' || p.mode === 'mounting' || p.mode === 'dismounting')
  ) {
    const d = f.truck
    // Come round the rear quarter as the pilot approaches. Keep the
    // running board in view, then settle behind the cab for the road.
    const face =
      p.mode === 'toTruck'
        ? 1
        : p.mode === 'mounting'
          ? 1 - ease((d.clock - 1.05) / 1.46)
          : p.mode === 'dismounting'
            ? ease(d.clock / 1.4)
            : 0
    // Follow the road through a slide so the driver sees the tail swing
    // out. Fade back to the cab heading for parking and reversing.
    const slip = Math.atan2(d.slide, Math.max(5, d.speed)) * ease(d.speed / 9)
    const target = behind(Math.atan2(d.s, d.c) + 0.6 * slip) + face * d.side * 0.78 - d.bend
    const response = 3.2 + 2.25 * ease(d.pace / 10)
    // Keep up with a sustained powerslide so the view never laps the truck.
    const limit = 1.58 + 1.8 * ease((d.pace - 11) / 11)
    const rate = clamp(arc(target - camera.rotation) * response, -limit, limit)
    camera.followRate += (rate - camera.followRate) * damping
    camera.rotation += camera.followRate * dt
    camera.tilt *= Math.exp(-dt / 1.45)
  } else if (follow && !camera.hold && p.mode === 'walking') {
    const angle = arc(behind(p.yaw) - camera.rotation)
    const excursion = arc(camera.rotation - camera.steering)
    // Let a cut finish before the scenery starts to move. When backing
    // toward the camera keep the landing visible instead of orbiting 180°.
    const free = p.travel.mode === 'ground' || p.travel.mode === 'swim'
    const weight = moving ? clamp((2.96 - Math.abs(angle)) / 0.85, 0, 1) : 1
    const desired = moving ? clamp(angle + excursion, -0.63, 0.63) - excursion : angle
    let rate = clamp(desired * (moving ? 1.08 : 0.67), -0.85, 0.85) * weight
    if (f.rooms?.cut || f.kit.transfer || !free || p.turn || (!moving && camera.neutral < 0.38)) rate = 0
    // Start alongside the rim while the pilot pivots. Waiting until
    // the gloves let go would leave the whole descent behind the roof.
    const travel = p.travel
    if (travel.mode === 'lower' || travel.mode === 'hang') {
      const face = Math.atan2(travel.end.y - travel.grip.y, travel.end.x - travel.grip.x)
      const offset = arc(behind(face) - camera.rotation)
      rate = clamp((offset - clamp(offset, -1.21, 1.21)) * 3.68, -1.81, 1.81)
    }
    // A held stick keeps the same course while the wall comes into view.
    if (
      !f.region &&
      !f.rooms?.cut &&
      !f.kit.transfer &&
      (free || p.travel.mode === 'air' || p.travel.mode === 'wall' || p.travel.mode === 'vault')
    ) {
      // At a sprint the camera needs most of a second to get clear
      // of a wall. Start easing across on the approach, including
      // a vault over a fence, only if the run is headed for the face.
      const speed = Math.abs(p.vy)
      const look = 3.62 + 4.2 * ease(speed / 3.5) + 1.08 * speed
      const site =
        atHolds(p.x, p.y, 3.62, 0, f.training) ??
        (speed < 0.7
          ? atHolds(p.x + p.vx * 0.52, p.y, 3.62, 0, f.training)
          : atHolds(p.x, p.y, look, p.vx / speed, f.training))
      if (site && p.z < site.bottom + 2.85 + 1.3 * ease(speed / 4) && p.vy * site.normal > -0.33) {
        const face = behind((site.normal * Math.PI) / 2)
        const side = arc(camera.rotation - face)
        const cone = 1.34 - 0.83 * ease((site.normal * p.vy - 0.28) / 2.6)
        const gap = (site.y - p.y) * site.normal
        const limit = 1.54 + 0.58 * ease((9 - gap) / 6)
        const clear = clamp((clamp(side, -cone, cone) - side) * 3.12, -limit, limit)
        const risk = ease((Math.abs(side) - cone + 0.3) / 0.3) * ease((site.normal * p.vy + 0.33) / 0.33)
        const enter = ease((look - gap) / (0.17 * look))
        rate += (clear - rate) * risk * enter
      }
    }
    if (cabinInFront(f, camera.rotation + rate * 0.22)) {
      if (!cabinInFront(f, camera.rotation)) rate = 0
      else {
        const side = Math.cos(camera.rotation) * (p.x - f.x) - Math.sin(camera.rotation) * (p.y - f.y)
        rate = side >= 0 ? 0.85 : -0.85
      }
    }
    camera.followRate += (rate - camera.followRate) * (1 - Math.exp(-dt / 0.16))
    camera.rotation += camera.followRate * dt
    camera.tilt *= Math.exp(-dt / 1.45)
  } else camera.followRate = 0
  // Passing through the dead zone to reverse is one gesture. Keep the
  // bearing until the stick actually rests, even during a follow pan.
  camera.neutral = moving ? 0 : camera.neutral + dt
  if (camera.neutral >= 0.12 || (!moving && manual)) {
    camera.steering = camera.rotation
    camera.bearing = NaN
  }
}
