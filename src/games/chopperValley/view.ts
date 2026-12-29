import { nightSearch, searchArea } from './backcountry.ts'
import { mineExposure } from './mineDoor.ts'
import { chimney, inChimney, onChimney } from './mine.ts'
import { minePitch } from './mineView.ts'
import { eyeRange, inverseFocal } from './visibility.ts'
import { binoculars, focusLens, handMotion, type Binoculars } from './binoculars.ts'
import { mapCenter, overviewRadius } from './relief.ts'
import { brink, sink } from './canyon.ts'
import { rockHeight } from './valley.ts'
import { tunnel } from './blackwood.ts'
import { ease } from './gait.ts'
import { homeLot, movedIn } from './home.ts'
import { workbench } from './tableLeaf.ts'
import { clamp, clearance, cruiseSpeed } from './flight.ts'
import type { Flight } from './flight.ts'
import { cameraDrop, cameraFocal, cameraTilt, type Camera as AerialCamera } from './aerial.ts'
import { riverside } from './district.ts'
import { highLine, platformView, sections } from './lineSurvey.ts'
import { surveyAreas, type SurveyKind } from './fieldSurvey.ts'
import { watchingKen } from './firstWeek.ts'
import { smokeSource } from './sawdust.ts'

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
const walkingDrop = (steep: boolean) => (steep ? 9 : 18) * Math.PI / 180
// Preserve both ends of the orbit when lowering its resting angle.
// Tilt is stored in the original range so changing lenses retains the pose.
const tiltScale = (tilt: number, base: number, drop: number) =>
  1 + drop / (tilt < 0 ? lowPitch - base : .5)
// Blackwood's terrain is resident. Keep the opposite rim in sight even
// from the canyon summit. Kestrel Field generates tiles, so grow its horizon
// with elevation instead of loading distant slopes at street level.
function skyRadius(f: Flight) {
  const subject = f.pilot.mode === 'seated' ? f : f.pilot
  return f.region
    ? eyeRange + 10 + 800 * ease(subject.z / 150)
    : overviewRadius + Math.abs(subject.x - mapCenter)
}

const cruisePitch = (base: number, blend = 0) => base - blend * (21 * Math.PI / 180)
const highPitch = 1.415
function adjustedPitch(base: number, trim: number) {
  if (trim <= lowPitch - base) return lowPitch
  if (trim >= highPitch - base) return highPitch
  return base + trim
}
const tiltRate = 1.1
const tiltedPitch = (base: number, tilt: number) =>
  base + tilt * (tilt > 0 ? highPitch - base : base - lowPitch)
const relativeTilt = (base: number, angle: number) =>
  angle === base ? 0 : (angle - base) / (angle > base ? highPitch - base : base - lowPitch)

// The end of the orbit must stay above the survey. On foot also clear
// the bulk of a ridge between the eye and the pilot. Leave the last
// couple of metres to the fade so a single step can't tip the whole view.
function clearOrbit(
  height: Flight['terrain'], x: number, y: number, z: number,
  rotation: number, radius: number, pitch: number, walking: boolean, wade: number, chest: number,
) {
  const s = Math.sin(rotation), c = Math.cos(rotation)
  const rise = (d: number) => height(x + s * d, y + c * d) - z
  let reach = radius * Math.cos(pitch)
  const stride = Math.max(wade ? .18 : .4, reach / 150)
  const waterSlope = wade ? Math.tan(lowPitch + .14 * wade) : 0
  let slope = Math.tan(pitch)
  for (let d = stride; d < reach; d += stride) {
    const h = rise(d)
    // A free-look eye can swing into a second ridge as it lifts over
    // the first one. Keep that arc clear, leaving cabin cover to the fade.
    if (!walking && h + .8 < Math.sqrt(radius * radius - d * d)) continue
    // Leave small rises near the pilot to the sightline test. Restore
    // clearance towards the eye so a deep hollow still shows the path.
    const margin = walking ? -.42 + 1.54 * d / reach : .46 + .9 * d / reach
    const distance = Math.max(2.5, d)
    let next = (h + margin) / distance
    // At water level a small lift can clear the shore completely. Ease
    // it in with immersion and leave a tall wall to the local fade.
    if (waterSlope > slope) {
      const sight = (h + chest + (1.12 - chest) * d / reach) / distance
      next = Math.max(next, Math.min(sight, waterSlope))
    }
    if (next <= slope) continue
    slope = next
    reach = radius / Math.hypot(1, slope)
    pitch = Math.atan(slope)
  }
  // A steep edge can cross the final fraction of a step. Check the eye
  // itself, including the near plane, at the resulting angle.
  while (pitch < Math.PI / 2) {
    const ground = rise(reach)
    if (ground + .8 <= radius * Math.sin(pitch)) break
    pitch = Math.min(Math.PI / 2, Math.max(pitch + .01, Math.atan2(ground + 1.25, reach)))
    reach = radius * Math.cos(pitch)
  }
  return pitch
}

// Manual tilt trims the moving follow angle. A temporary look around
// the helicopter returns to that same trim when the trigger comes up.
export function flightLook(closeUp = false) {
  // A first cold start can frame the parked aircraft from the side.
  // Turn behind the tail during spool-up. Free look takes over at once.
  let preflight = closeUp ? 1 : 0
  const easeCruise = dampedValue(0, 4.5)
  let cruise = 0
  const view = { rotation: 0, tilt: 0, cruise: 0, trim: 0, close: 0 }
  let resetting = false
  function reset() {
    resetting = true
  }
  function inspect() {
    view.close = ease(preflight)
    view.rotation = 1.59 * view.close
    view.tilt = -0.74 * view.close
  }
  if (preflight) inspect()
  let spin = 0,
    pitch = 0
  function step(
    input: { orbit: number; tilt: number; panOnly?: boolean } | undefined,
    dt: number,
    { stickTilt = 0, steep = false, leaving = false, parked = false, flight }: {
      stickTilt?: number; steep?: boolean; leaving?: boolean; parked?: boolean; flight?: Flight
    } = {},
  ) {
    // Forward flight brings the view in. Keep that framing through a
    // turn or a stop at altitude. Descending brings the pad back into
    // frame, without another zoom change when the pilot brakes.
    if (flight && !steep && !flight.grounded) {
      const along = flight.vx * Math.cos(flight.yaw) + flight.vy * Math.sin(flight.yaw)
      const height = ease((clearance(flight) - 5) / 18)
      cruise = Math.min(height, Math.max(cruise, ease((along - 12) / 19)))
    } else cruise = 0
    view.cruise = easeCruise(cruise, dt)
    if (input || stickTilt) preflight = 0
    if (preflight) {
      if (!parked || preflight < 1) preflight = Math.max(0, preflight - dt / 2.3)
      inspect()
      return
    }
    view.close = Math.max(0, view.close - dt / 0.85)
    const damping = 1 - Math.exp(-dt / (input ? 0.066 : 0.052))
    const orbit = input ? -input.orbit * 2.78 : clamp(-view.rotation * 4.8, -3.9, 3.9)
    const base = cruisePitch(presetPitch(steep), view.cruise)
    if ((!input || input.panOnly) && stickTilt) {
      // Integrate from the displayed angle so reversing at a limit has
      // no dead travel, even after a change of speed or height.
      const current = tiltedPitch(adjustedPitch(base, view.trim), view.tilt)
      view.trim = clamp(current + stickTilt * tiltRate * dt - base, lowPitch - base, highPitch - base)
      pitch = view.tilt = 0
      resetting = false
    } else if (resetting) {
      view.trim *= Math.exp(-dt * 8)
      if (Math.abs(view.trim) < .0001) {
        view.trim = 0
        resetting = false
      }
    }
    const tilt = input && !input.panOnly ? input.tilt * 1.82 : -view.tilt * (leaving ? 2.34 : 4.8)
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
    // Only a player-chosen orbit changes the walking controls. Ease the
    // parked view away independently while the pilot climbs out.
    const camera = footCamera(rotation + (preflight ? 0 : view.rotation))
    const level = presetPitch(steep)
    const angle = adjustedPitch(cruisePitch(level, view.cruise), view.trim)
    view.tilt = relativeTilt(level, tiltedPitch(angle, view.tilt))
    if (!preflight && Math.abs(view.rotation) > .05) camera.hold = 3
    if (!preflight) view.rotation = 0
    spin = pitch = 0
    return camera
  }
  function board(camera: Camera, rotation: number, steep: boolean) {
    view.rotation = arc(camera.rotation - rotation)
    // Ease from the walking view back to the pilot's chosen flight angle.
    const level = presetPitch(steep)
    view.tilt = relativeTilt(adjustedPitch(level, view.trim), clamp(level + camera.tilt, 0.36, 1.23))
    spin = camera.followRate + camera.orbit
    pitch = 0
  }
  return { view, step, leave, board, reset }
}

// Filter only the ground reference. Collective changes still move the
// helicopter immediately, and the instruments always use actual clearance.
export function groundFollow() {
  let last = -1
  let surfaceSpring: ReturnType<typeof dampedValue> | undefined
  let elapsed = 0
  let groundTarget = 0
  let dropping: ReturnType<typeof dampedValue> | undefined
  let room: ReturnType<typeof dampedValue>[] | undefined
  let running: ReturnType<typeof dampedValue> | undefined
  let recent = 0
  let bearing = NaN, orbitFloor = 0
  function follow(surface: number, time: number, speed = 0) {
    if (!surfaceSpring || time < last) {
      surfaceSpring = dampedValue(surface, 9)
      groundTarget = surface
      dropping = running = room = undefined
      bearing = NaN
      orbitFloor = 0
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
  // Roof reveals run faster than the camera can comfortably pull back
  // from shoulder height. A reversal at the threshold carries its speed.
  follow.room = (target: number, axis = 0) => {
    room ??= []
    const spring = room[axis] ??= dampedValue(target, axis ? 6 : 5)
    return spring(target, elapsed)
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
  // Look ahead through a fast orbit. Spread the lift over the approach
  // to a wall, then ease back down without changing the stored stick tilt.
  follow.orbit = (angle: number, pitch: number, limit?: (angle: number, from: number) => number) => {
    const spin = elapsed && Number.isFinite(bearing) ? arc(angle - bearing) / elapsed : 0
    bearing = limit ? angle : NaN
    if (!limit && !orbitFloor) return pitch
    const contact = limit?.(angle, pitch) ?? pitch
    let next = contact
    if (limit && Math.abs(spin) > .1 && Math.abs(spin) < 4) {
      for (let i = 1; i <= 27; i++) {
        const time = i / 60
        next = Math.max(next, limit(angle + spin * time, pitch) - time * 1.9)
      }
    }
    const start = Math.max(orbitFloor, pitch)
    const drop = Math.min(2 * elapsed, (start - next) * (1 - Math.exp(-elapsed * 9)))
    const eased = next > start ? Math.min(next, start + 2.2 * elapsed) : start - drop
    // A higher pitch can put the eye on a different, closer ridge.
    orbitFloor = eased > contact ? limit?.(angle, eased) ?? eased : contact
    if (orbitFloor - pitch < .0001) orbitFloor = 0
    return Math.max(contact, orbitFloor)
  }
  return follow
}

// Follow a 30 m hover once the aircraft climbs above the approach.
const hoverHeight = 30
function zoomAtSpeed(speed: number) {
  return (speed - 1.8) / 16 + Math.max(0, speed - 17.8) * 0.02
}
const approachZoom = zoomAtSpeed(6)
const cruiseZoom = zoomAtSpeed(cruiseSpeed)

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
  look?: { rotation: number; tilt: number; elevation?: number; close?: number; cruise?: number; trim?: number },
  eye?: Eye | null,
  listening = false,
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
  // Ease the camera's aim through the last few metres. The instruments
  // and terrain projection still use the actual height.
  const height = Math.max(0, f.z - baseZ)
  const excess = clamp(height - (hoverHeight - 2), 0, 4)
  const framedHeight = Math.min(height, hoverHeight + 2) - excess * excess / 8
  const altitude = framedHeight * (1 - focus)
  const cab = f.pilot.mode === 'driving' ? 1 : f.truck.blend
  // Keep the walking lens for a parked close-up. Only widen it for the road.
  const driving = f.truck.shotgun ? 0 : cab
  const passenger = cab - driving
  const walking = focus * (1 - cab)
  const pilot = f.pilot
  const onFoot =
    pilot.mode === 'walking' &&
    !f.rooms?.cut &&
    (pilot.travel.mode === 'ground' || pilot.travel.mode === 'air' || pilot.travel.mode === 'vault')
  const run = onFoot ? ease((pilot.speed - 3.6) / 6.65) : 0
  const sprint = walking * (1 - overhead) * (followGround ? followGround.run(run, !!pilot.turn) : run)
  // A short lens puts the eye just behind the pilot, with enough floor
  // left below the boots to judge a landing. Keep the wide overview and
  // let the room and vehicle take over on their existing blends.
  const reveal = f.rooms?.focus ?? 0
  const room = followGround ? followGround.room(reveal) : reveal
  const speaker = listening && f.rooms?.cut && f.day?.shift?.firstWeek?.turn?.near
  const guest = speaker && f.staff.find(a => a.profile.id === speaker)
  const talk = followGround?.room(guest ? 1 : 0, 4) ?? 0
  const shaft = inChimney(pilot)
  const depthBelow = shaft ? chimney.z - pilot.z : 0
  const stride = wide ? 0 : walking * (1 - room) * (1 - overhead)
  const drop = walkingDrop(steep) * stride
  const level = clamp(base - drop + tilt * tiltScale(tilt, base, drop) -
    (.185 - .11 * stride) * sprint, .36 + (lowPitch - .36) * walking, 1.23)
  const glide = pilot.mode === 'seated' ? look?.cruise ?? 0 : 0
  // Bring the pool of light above the instruments on approach. Ease
  // out for the landing or rappel, retaining manual trim and free look.
  const assignment = nightSearch(f.day) ? f.day?.jobs[f.day.selected] : undefined
  const sector = assignment?.rescue?.call === 'sar' && assignment.rescue.stage === 'search' &&
    assignment.terms && searchArea(assignment.terms.from)
  const sweep = sector && follow !== undefined
    ? ease((200 - Math.hypot(f.x - sector.x, f.y - sector.y)) / 100) * ease((height - 16) / 40) *
      (1 - focus) * (1 - overhead) * (1 - (look?.close ?? 0))
    : 0
  const normalPitch = cruisePitch(level, glide)
  const automatic = normalPitch + sweep * (.89 - normalPitch)
  const chosen = look?.elevation ?? adjustedPitch(automatic, look?.trim ?? 0)
  const resting = tiltedPitch(pilot.mode === 'seated' ? chosen : level, look?.tilt ?? 0)
  // At speed pivot about the cabin. Tilting the camera should not
  // zoom through the aircraft or drag it to the top of the screen.
  const speedBlend = ease((speedZoom - approachZoom) / (cruiseZoom - approachZoom))
  const distance = Math.max(ease(height / 23), speedBlend)
  const pivot = (wide ? ease(glide / .6) : ease((height - 6) / 17)) * (1 - focus) * (1 - overhead)
  const pullback = 1 + (follow === undefined ? 1.44 : 0.27 + 0.13 * transit + 0.14 * speedZoom) * speedZoom
  const restingScale = Math.min(w / (wide ? 64 : 36), h / (wide ? 38 : 22))
  const fit = Math.cos(Math.min(base, resting + pivot * (automatic - resting)))
  const frameHeight = h * (h < 510 ? 0.44 : 0.53)
  const scaleAt = (metres: number, distance: number) =>
    ((restingScale / distance) ** -5 + (frameHeight / (0.84 * metres * fit + 5.5)) ** -5) ** -0.2
  const minimum = scaleAt(hoverHeight, 1)
  const scale = scaleAt(Math.min(height, hoverHeight) * (1 - focus), pullback)
  // Never pull farther back than cruise in Close. At treetop height
  // keep enough room for two seconds of flight ahead of the nose,
  // then ease closer as the pilot slows. Wide retains the longer view.
  const flightScale = wide ? minimum + (scale - minimum) * ease((scale / minimum - 1) / .05)
    : restingScale * (1 - .36 * distance)
  // Stay near the pickup so the verge and bridge rails sweep past the cab.
  // Keep a little pullback at speed and when looking past queued traffic.
  const roadScale = 1 + driving * (0.014 * Math.max(f.truck.pace, 9 * f.truck.queue) - 0.12)
  const alarm = f.day?.shift?.alarm
  const atBed = alarm ? 1 - ease((f.time - alarm.time - 2.4) / 3.7) : 0
  const push = eye ? 1 + 0.62 * ease(eye.blend * 2) : 1 + .92 * atBed
  const close = look?.close ?? 0
  const work = platformView(f) * (1 - focus) * (1 - overhead) * (1 - close)
  // Look over the rim as the hands take the load. Once on the rope,
  // follow inside the chimney and pull back as the chamber opens.
  const overRim = ease(depthBelow / 1.85)
  const insideShaft = ease((depthBelow - 1.52) / 3.5) * ease((pilot.z - chimney.floor) / 5.6)
  const winch = f.carry?.winch
  const lift = winch ? stride * ease(winch.rig / 1.65) * (winch.phase === 'board' ? 1 - ease((winch.time - .6) / 1.41) : 1) : 0
  const zoom =
    (1 + .58 * insideShaft * stride + lift * (.34 - .19 * insideShaft)) * (1 + work * (wide ? .36 : .85)) *
    (1 + close * 1.17 + .32 * talk) * (passenger ? 4.9 ** passenger : 1) * push *
    ((1 + focus * 0.94 + .81 * stride) / (roadScale + 0.083 * sprint)) *
    (flightScale * (1 - focus) + scale * focus)
  // Keep the cruise field of view through braking too. A sudden
  // change of perspective can feel like a zoom even at fixed scale.
  const cruise = (1 - focus) * Math.max(glide, speedBlend)
  const lens = inverseFocal({ zoom, h, overhead, driving, onFoot: stride, cruise, shaft: insideShaft })
  const outsidePitch = resting + overhead * (Math.PI / 2 - resting) + room * Math.min(0.32, 1.26 - resting)
  const interior = mineExposure(f)
  const shaftTilt = .32 - .26 * insideShaft
  const requested = f.mine.inside || shaft
    ? outsidePitch + (shaft ? overRim : interior) * (clamp(outsidePitch + shaftTilt * (1 - .64 * lift), .24, 1.38) - outsidePitch)
    : outsidePitch * (1 - cab) + lowPitch * cab
  // The wider lens already reveals more ground ahead at speed.
  // Keep the tail above the flight instruments.
  const steepView = ease((resting - presetPitch(false)) / (presetPitch(true) - presetPitch(false)))
  const ahead = 0.14 + 0.055 * steepView + .02 * ease(speedZoom - 1.3)
  // Near the horizon, lead measured along the ground can pull the eye
  // almost into the tail. Limit that travel and aim above the cabin instead.
  const shallow = (1 - focus) * ease((25 - (requested * 180) / Math.PI) / 15)
  // A rotating background must never change the lens or scale. The
  // foreground is resolved in the colour pass at the selected elevation.
  const offset = .08 * h / zoom
  const lead =
    pivot * offset * Math.sin(requested) + (1 - pivot) * (chase * (1 - overhead) * (1 - shallow) * h * ahead) / (Math.sin(requested) * zoom) +
    driving * clamp(f.truck.lead * 0.14, -1, 2.5)
  // Let the aircraft move against a steady landscape during corrections.
  const subject = f.hoverAnchor ?? f
  // Give the room a little more of the frame, without losing sight of
  // the walker near the walls of a large hangar or in a narrow viewport.
  const home = f.rooms?.cut?.lot
  const inset = (f.rooms?.framing ?? 0) * (1 - driving) * (1 - .76 * atBed)
  const roomX = home ? home.x - f.pilot.x : 0
  const roomY = home ? home.y - f.pilot.y : 0
  const bias = inset * Math.min(.86, .19 * Math.min(w,h) / (zoom * Math.max(1,Math.hypot(roomX,roomY))))
  // Follow the offsets themselves. When the door falls out of range
  // its centre goes away, while the camera still has a little travel.
  // Leave a little of the swing in frame. Keep the pilot in view even
  // on a long arc, then ease back to the usual framing on release.
  const ride = pilot.travel.mode === 'rappel' && pilot.travel.ride
  const line = pilot.rappel
  // Center a conversation on the people, even at the far wall of the kiln.
  // The same springs bring the whole floor back as Jason starts walking.
  let x = guest ? (guest.x - pilot.x) * .5 : roomX * bias
  let y = guest ? (guest.y - pilot.y) * .5 : roomY * bias
  if (ride && line) {
    const span = .13 * Math.min(w, h) / zoom
    const sway = .61 * span / Math.hypot(span, ride.away, ride.lateral)
    const u = Math.cos(line.yaw), v = Math.sin(line.yaw)
    x += (u * ride.away + v * ride.lateral) * sway
    y += (v * ride.away - u * ride.lateral) * sway
  }
  const aimX = followGround ? followGround.room(x, 1) : x
  const aimY = followGround ? followGround.room(y, 2) : y
  const aimZ = followGround ? followGround.room(inset, 3) : inset
  const centerX = subject.x + focus * (f.pilot.x - subject.x) - s * lead + aimX - 2.8 * work * Math.sin(f.yaw)
  const centerY = subject.y + focus * (f.pilot.y - subject.y) - c * lead + aimY + 2.8 * work * Math.cos(f.yaw)
  // Let the pilot move within the frame on takeoff. Follow the fall
  // below the launch surface so long drops never leave the screen.
  const { travel, z } = f.pilot
  // Follow the surface during a swim. Only the swimmer should bob.
  let shoulder = z
  if (travel.mode === 'swim') shoulder += (travel.waterZ - 0.92 - z) * ease((travel.immersion - 0.68) / 0.32)
  else if (travel.mode === 'hang' && travel.hold?.fromWater) {
    const lift = ease(travel.time / travel.hold.settle)
    shoulder += (travel.waterZ - 0.92 - travel.start.z) * ease((travel.immersion - 0.68) / 0.32) * (1 - lift)
  }
  if (followGround) shoulder = followGround.drop(shoulder, travel.mode === 'air' && travel.freeFall && travel.vz < 0)
  // Keep the cab below the lane ahead as the driving view widens.
  const centerZ =
    (f.z + 1.5 + (-framedHeight + work * altitude) * .53 * (1 - pivot)) * (1 - focus) +
    pivot * offset * Math.cos(requested) +
    (shoulder + 1 - 0.76 * travel.rise - .42 * aimZ) * focus +
    (1 - pivot) * shallow * (0.53 * framedHeight + ((0.055 + 0.05 * chase) * h) / zoom) +
    ((driving * 0.125 + stride * .112 - close * 0.092 - sweep * pivot * .19) * h) / zoom + 0.36 * passenger
  const outside = pilot.mode === 'walking' && !driving && !f.rooms?.cut && !f.mine.inside
  // A steady flight pitch is part of Follow. Moving the free-look
  // camera around the aircraft is a manual orbit, like looking on foot.
  const freeLook = pilot.mode === 'seated' && look && !close && (look.rotation || look.tilt)
  // Approaching the tunnel, let the existing section through the
  // mountain reveal the road instead of climbing over the entire roof.
  const approach = outside && !f.region && centerZ < 5 && Math.abs(centerX - tunnel.x) < 12 &&
    centerY > tunnel.mouth - 90 && centerY <= tunnel.end
  // At the falls the granite across the river rises above the terrain
  // mesh. Keep it in the sightline test as the swimmer steps ashore.
  const falls = outside && !f.region && centerX > brink - 16 && centerX < sink && centerZ < 0
  const terrain: Flight['terrain'] = approach
    ? (x, y) => {
        const side = Math.abs(x - tunnel.x) - Math.max(0, y - tunnel.mouth)
        return f.terrain(x, y) * Math.max(ease((tunnel.mouth - 1 - y) / 6), ease((side - 6) / 13))
      }
    : pilot.bed ?? (falls ? rockHeight : f.terrain)
  const wade = outside && pilot.bed ? ease((travel.waterZ + .32 - shoulder) / 1.32) : 0
  const chest = centerZ - Math.max(shoulder + .53, travel.waterZ + .13)
  const limit = lens && requested < Math.PI / 2 && (f.mine.inside || outside || freeLook)
    ? (angle: number, from: number) => {
        // A partly cleared corner blends from the requested angle.
        // Reapplying that blend to the smoothed orbit would ratchet up.
        if (f.mine.inside) return Math.max(from, minePitch(pilot, centerZ, lens, angle, requested))
        if (shaft) return from
        return clearOrbit(terrain, centerX, centerY, centerZ, angle, 1 / lens, from, outside, wade, chest)
      }
    : undefined
  const elevation = followGround ? followGround.orbit(rotation, requested, limit) : limit?.(rotation, requested) ?? requested
  const sin = Math.sin(elevation),
    cos = overhead === 1 ? 0 : Math.cos(elevation)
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
    driving,
    onFoot: stride,
    cruise,
    shaft: insideShaft,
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

type Sightline = { rotation: number; tilt: number; blend: number }
type Eye = Sightline & { spin: number; lift: number; lens: Binoculars }

// A one-metre focus plane gives the eye a wide field of view and keeps
// nearby surfaces in front of the near clip plane, even looking straight up.
export function eyeView(f: Flight, eye: Sightline & { lens?: Binoculars }, w: number, h: number) {
  const p = f.pilot
  const lens = eye.lens
  const sway = lens && handMotion(lens, f.time)
  const rotation = eye.rotation + (sway?.yaw ?? 0)
  const tilt = eye.tilt + (sway?.pitch ?? 0)
  const c = Math.cos(rotation), s = Math.sin(rotation)
  const sin = Math.sin(tilt), cos = Math.cos(tilt)
  const height = 1.63 - 0.54 * p.travel.crouch - 0.17 * p.travel.landing
  return projection({
    firstPerson: true,
    driving: 0,
    shallow: 0,
    skyBlend: 1,
    transition: eye.blend,
    w, h, zoom: h * (0.78 + 0.15 * ease(2 - 2 * eye.blend)) * 2 ** (lens?.stops ?? 0), overhead: 0,
    binoculars: lens,
    clearance: clearance(f),
    centerX: p.x - s * cos, centerY: p.y - c * cos, centerZ: p.z + height - sin,
    radius: skyRadius(f), shadowRadius: 39, sin, cos, rotation, c, s,
  })
}

// A broadside survey of one real span. The works are always on the
// left and the tunnel on the right, even on the return leg. Keep the
// three quarter points equally spaced, including on the sloping ends.
export function spanView(w: number, h: number, index: number): View {
  const { start, end } = highLine[index]
  const { x, y, z, yaw } = sections[index]
  const length = Math.hypot(end.x - start.x, end.y - start.y)
  const zoom = Math.min(w / (length * 1.19), h / 56)
  return surveyView(w, h, x, y, z, yaw, .84, zoom)
}

// North stays up so the marks transfer directly to the pilot's chart.
export function fieldView(w: number, h: number, kind: SurveyKind): View {
  const { x, y, z } = surveyAreas[kind]
  const space = Math.max(h * .36, h - (h < 480 || w < 560 ? 176 : 264))
  return surveyView(w, h, x, y, z, 0, kind === 'smoke' ? .94 : 1.42, Math.min(w / 96, space / 52))
}

// Jason asks Fran to find Ruth. A pilot who answers and stays in a
// settled hover gets a closer look through the survey camera. Dropping
// out of hover leaves the conversation on the headset.
export function hoseView(f: Flight, w: number, h: number) {
  const day = f.day, turn = day?.shift?.firstWeek?.turn
  if (!day?.morning.season || !turn || (turn.scene !== 'tin' && turn.scene !== 'pump') ||
      !turn.index || turn.until <= f.time || !f.autoHover || !f.hoverAnchor || f.pilot.mode !== 'seated' ||
      day.jobs[day.selected]?.smokeMarked === undefined) return
  const { x, y } = smokeSource(day)
  if (Math.hypot(x - f.x, y - f.y) > 112) return
  // Look across the hose from the open side of the yard, away from the
  // kiln and the log stacks. Follow Fran's eye toward the valve.
  const close = turn.index === 2 ? ease((f.time - turn.until + 3.5) / 1.85) : 0
  return surveyView(w, h, x + .7, y + 6.7 + 4.2 * close, 1, x < -27 ? 1.07 : -1.07, .66,
    Math.min(w / 18.7, h / 14) * (1 + 1.42 * close))
}

function surveyView(w: number, h: number, x: number, y: number, z: number, yaw: number, pitch: number, zoom: number): View {
  const radius = Math.hypot(w / 2, h * .72) / zoom + 45
  return { ...projection({
    firstPerson: false, driving: 0, shallow: 0, skyBlend: 0, transition: 0,
    w, h, zoom, overhead: 1, clearance: z, centerX: x, centerY: y, centerZ: z,
    radius, shadowRadius: radius, sin: Math.sin(pitch), cos: Math.cos(pitch),
    rotation: -yaw, c: Math.cos(yaw), s: -Math.sin(yaw),
  }), survey: true }
}

// Gimballed belly camera. Yaw follows the fuselage. The shutter and
// the printed image share this optical axis and film gate.
export function aerialView(f: Flight, w: number, h: number, camera?: AerialCamera): View {
  return photoView(f, w, h, { x: f.x, y: f.y, z: f.z - cameraDrop,
    yaw: f.yaw + (camera?.pan ?? 0), tilt: camera?.tilt ?? cameraTilt })
}

export function photoView(f: Flight, w: number, h: number, eye: { x: number; y: number; z: number; yaw: number; tilt: number }): View {
  const rotation = behind(eye.yaw)
  const c = Math.cos(rotation), s = Math.sin(rotation)
  const tilt = eye.tilt
  const sin = Math.sin(tilt), cos = Math.cos(tilt)
  return projection({
    firstPerson: true, driving: 0, shallow: 0, skyBlend: 1, transition: 1,
    w, h, zoom: cameraFocal * Math.min(h, w * .84), overhead: 0,
    clearance: clearance(f), centerX: eye.x - s * cos, centerY: eye.y - c * cos, centerZ: eye.z - sin,
    radius: Math.min(skyRadius(f), 180 + Math.max(0, f.z) * Math.max(2, w / h)),
    shadowRadius: Math.max(48, f.z * 1.3), sin, cos, rotation, c, s,
  })
}

export function kitchenView(f: Flight, w: number, h: number) {
  const start = f.day?.shift?.sanding
  if (typeof start !== 'number') return
  const bench = workbench(f)
  if (!bench) return
  const c = Math.cos(bench.yaw), s = Math.sin(bench.yaw)
  const lower = ease((f.time - start - .88) / 2.25)
  const wide = ease((f.time - start - 4.08) / 1.61)
  const x = 1.52 - lower * .52 + wide * .91, y = .77 - lower * .13 + wide * .14, z = 1.61 - lower * .43 + wide * .25
  const dx = .33 + lower * .14 + wide * .25 - x, dy = .04 - y, dz = z - (1.22 - lower * .23 + wide * .18)
  const view = photoView(f, w, h, {
    x: bench.x + x * c - y * s, y: bench.y + x * s + y * c, z: bench.z + z,
    yaw: bench.yaw + Math.atan2(dy, dx), tilt: Math.atan2(dz, Math.hypot(dx, dy)),
  })
  view.includePilot = true
  return view
}

export function tailgateView(f: Flight, w: number, h: number, time: number): View {
  const d = f.truck
  const lower = ease((time - 1.44) / 1.28)
  const x = -4.36 + .8 * lower, y = -2.93 + 1.38 * lower, z = 1.12 - .68 * lower
  const dx = -3.02 - x, dy = -.08 - y, dz = z - (.94 - .57 * lower)
  const view = photoView(f, w, h, { x: d.x + x, y: d.y + y, z: d.z + z,
    yaw: Math.atan2(dy, dx), tilt: Math.atan2(dz, Math.hypot(dx, dy)) })
  view.includePilot = true
  return view
}

export function starlitView(f: Flight, w: number, h: number, watch: { start: number; next: number }): View {
  const lot = homeLot(f.day)
  const elapsed = f.time - watch.start
  const porch = movedIn(f.day) ? { x: lot.x - 6.3, y: lot.y - 8.6, yaw: 1.98 }
    : { x: lot.x + 3, y: lot.y - 7.3, yaw: -Math.PI / 2 + .22 }
  const view = photoView(f, w, h, { ...porch, z: lot.z + 1.67, tilt: -.19 - .26 * ease(elapsed / 1.5) })
  const second = f.time >= watch.next
  view.meteor = { second, time: second ? f.time - watch.next : elapsed - 1.55 }
  return view
}

// Look down the cables far enough to judge depth without a reticle.
// Frame both rail stops, the spotter and the pilot at the desk.
const millPitch = 1.21
export function millLayout(w: number, h: number) {
  const scale = Math.min(1.12, Math.max(.72, Math.min(w / 850, h / 580)))
  const top = h < 460 ? 35 : 53, bottom = h - 46 * scale
  const zoom = Math.min(w / 17.55, Math.max(h * .3, bottom - top) / 11.95)
  const offset = .93 + (h * .48 - (top + bottom) / 2) / (zoom * Math.sin(millPitch))
  return { scale, zoom, offset }
}

// Rise above the same floor the pilot walked across. Finish square with
// the rails so that the levers and the trolley share an axis.
export function millView(w: number, h: number, from?: View, progress = 1): View {
  const { zoom, offset } = millLayout(w, h)
  const t = from && !from.firstPerson ? 1 - ease(progress) : 0
  const blend = (to: number, start = to) => to + (start - to) * t
  const rotation = from ? Math.atan2(from.s, from.c) * t : 0
  const pitch = blend(millPitch, from && Math.atan2(from.sin, from.cos))
  const mill = riverside.sawmill
  return { ...projection({
    firstPerson: false, driving: 0, shallow: 0, skyBlend: 0, transition: 0,
    w, h, zoom: blend(zoom, from?.zoom), overhead: blend(1, from?.overhead),
    clearance: 0, centerX: blend(mill.x, from?.centerX), centerY: blend(mill.y + offset, from?.centerY),
    centerZ: blend(mill.lot.z + 1.25, from?.centerZ), radius: 23, shadowRadius: 16,
    sin: Math.sin(pitch), cos: Math.cos(pitch), rotation, c: Math.cos(rotation), s: Math.sin(rotation),
  }), mill: true }
}

function projection(v: {
  binoculars?: Binoculars
  firstPerson: boolean; driving: number; onFoot?: number; cruise?: number; shaft?: number; shallow: number; skyBlend: number; transition: number; w: number; h: number; zoom: number; overhead: number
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

// Express the current camera in the other doorway's frame. Screen
// positions of the pilot and rails stay fixed through the reveal.
type Frame = { x: number; y: number; z: number; yaw?: number }
function doorwayFrame(v: Pick<View, 'centerX' | 'centerY' | 'centerZ'>, from: Frame, to: Frame) {
  const angle = (to.yaw ?? 0) - (from.yaw ?? 0)
  const dx = v.centerX - from.x, dy = v.centerY - from.y
  return {
    angle,
    centerX: to.x + dx * Math.cos(angle) - dy * Math.sin(angle),
    centerY: to.y + dx * Math.sin(angle) + dy * Math.cos(angle),
    centerZ: v.centerZ + to.z - from.z,
  }
}

export function doorwayView(v: View, from: Frame, to: Frame) {
  const { angle, ...center } = doorwayFrame(v, from, to)
  const rotation = v.rotation - angle
  return projection({ ...v, ...center, rotation, c: Math.cos(rotation), s: Math.sin(rotation) })
}

export function nextZoom(f: Flight, current: number, seconds: number) {
  const speed = Math.hypot(f.vx, f.vy)
  // Allow another 4 m/s of ground speed with a tailwind.
  const travel = clamp(speed, 1.8, cruiseSpeed + 4)
  const target = zoomAtSpeed(travel)
  // Open promptly on acceleration. Let the view settle more slowly on approach.
  const rate = target > current ? 2.8 : 1.25
  return current + (target - current) * (1 - Math.exp(-seconds * rate))
}
// During a doorway dissolve the same camera sees two sets of doors and
// occupants. Only the second view exposes the occupied floor.
export type View = ReturnType<typeof projection> & {
  cutaway?: boolean; mill?: boolean; survey?: boolean; photographer?: 'jason' | 'val'; includePilot?: boolean
  meteor?: { time: number; second: boolean }
}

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
    steppingOut: false,
    conversation: false,
    framed: false,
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

export function orbitPilot(
  camera: ReturnType<typeof footCamera>,
  f: Flight,
  input: { x: number; y: number; orbit: number; tilt: number; zoomPress?: boolean },
  follow: boolean,
  dt: number,
  looking = false,
  steep = false,
  wide = false,
) {
  const p = f.pilot
  // Keep the external orbit fixed. The same short push and blink runs
  // backwards on release, including if the trigger reverses mid-blink.
  if (looking || camera.eye) {
    const eye = (camera.eye ??= { rotation: behind(p.yaw), tilt: 0.08, spin: 0, lift: 0, blend: 0, lens: binoculars() })
    eye.blend = clamp(eye.blend + (looking ? 1 : -1) * dt / 0.34, 0, 1)
    if (!eye.blend) camera.eye = null
    focusLens(eye.lens, dt, looking && !!input.zoomPress, looking, !!(input.orbit || input.tilt))
    const response = 1 - Math.exp(-dt / 0.055)
    eye.spin += (-input.orbit * 2.65 - eye.spin) * response
    eye.lift += (input.tilt * 1.96 - eye.lift) * response
    // The same stick motion should carry a subject the same distance
    // across the glass, even during a change of magnification.
    const pan = dt / 2 ** eye.lens.stops
    eye.rotation = arc(eye.rotation + eye.spin * pan)
    eye.tilt = clamp(eye.tilt + eye.lift * pan, -1.48, 1.48)
    camera.orbit = camera.lift = camera.followRate = 0
    camera.bearing = NaN
    camera.steering = camera.rotation
    camera.hold = 0.4
    return
  }
  const moving = Math.hypot(input.x, input.y) > 0.01
  const driving = p.mode === 'driving'
  const manual = input.orbit !== 0 || (!driving && input.tilt !== 0)
  const exchange = f.day?.shift?.firstWeek?.turn
  const partner = exchange?.near
  // Hold the two people in view between lines. Moving leaves the shot,
  // and a manual orbit takes precedence until the player moves again.
  if (moving || p.mode !== 'walking') {
    camera.conversation = false
    camera.framed = false
  } else if (partner && follow && !wide) camera.conversation = true
  if (camera.conversation && manual) camera.framed = true
  const damping = 1 - Math.exp(-dt / 0.105)
  camera.orbit += (-input.orbit * 2.62 - camera.orbit) * damping
  if (driving) camera.lift = 0
  else {
    camera.lift += (input.tilt * 0.94 - camera.lift) * damping
    // Integrate in displayed radians, including when the stick crosses
    // the resting pitch. A shorter upward arc must not slow the return.
    const base = presetPitch(steep)
    const drop = wide || f.rooms?.cut ? 0 : walkingDrop(steep) * p.focus
    const next = camera.tilt * tiltScale(camera.tilt, base, drop) + camera.lift * dt
    camera.tilt = clamp(next / tiltScale(next, base, drop), lowPitch - base, .5)
  }
  const spin = camera.orbit * dt
  camera.rotation += spin
  camera.steering += spin
  camera.hold = manual ? 1.36 : Math.max(0, camera.hold - dt)
  if (p.mode === 'entering' || p.mode === 'seated') {
    // Blend back to the flight bearing as control returns to the aircraft.
    if (camera.hold) camera.followRate = 0
    else {
      const target = follow ? behind(f.yaw) : fixedRotation
      const rate = clamp(arc(target - camera.rotation) * 2.7, -1.83, 1.83) * (1 - p.focus)
      camera.followRate += (rate - camera.followRate) * damping
      camera.rotation += camera.followRate * dt
      camera.tilt *= Math.exp(-dt / 0.51)
    }
  } else if (follow && !camera.hold && p.mode === 'exiting' && f.grounded && !p.rappel) {
    camera.steppingOut = true
    // Bring the open door towards the eye before the pilot steps down.
    const target = behind(f.yaw) + p.side * .38
    const rate = clamp(arc(target - camera.rotation) * 3, -1.55, 1.55)
    camera.followRate += (rate - camera.followRate) * damping
    camera.rotation += camera.followRate * dt
  } else if (follow && !camera.hold && f.carry?.winch) {
    // Orbit to show the pair in profile. Come back around the skid
    // as the rear door opens, leaving a manual orbit entirely in control.
    const near = ease((7 - (f.z - p.z)) / 6)
    const view = behind(f.carry.winch.site.yaw) - 1.394 + .764 * near
    const rate = clamp(arc(view - camera.rotation) * 2.35, -1.54, 1.54)
    camera.followRate += (rate - camera.followRate) * damping
    camera.rotation += camera.followRate * dt
    camera.steering = camera.rotation
    camera.bearing = NaN
  } else if (follow && !camera.hold && (onChimney(p) ||
      (f.mine.inside && (p.travel.mode === 'ladder' || p.travel.mode === 'hang')))) {
    // The descent starts above the lip with the rock between the eye
    // and the rungs. Come around to the open side during the handover.
    // Hanging controls are wall-relative, so align them with the seam.
    const face = p.travel.mode === 'ladder' ? 0 : behind(Math.atan2(
      p.travel.end.y - p.travel.grip.y, p.travel.end.x - p.travel.grip.x,
    ))
    const span = p.travel.mode === 'ladder' ? .74 : onChimney(p) ? .58 : .18
    const angle = arc(camera.rotation - face)
    const rate = clamp((clamp(angle, -span, span) - angle) * 3.8, -2.74, 2.74)
    camera.followRate += (rate - camera.followRate) * damping
    camera.rotation += camera.followRate * dt
    camera.steering = camera.rotation
    camera.bearing = NaN
  } else if (follow && !camera.hold && p.travel.ascent?.route) {
    // Traversing a field of holds uses wall-relative controls. Align
    // left and right only after the catch, regardless of foreground.
    const angle = arc(camera.rotation - behind(p.travel.ascent.yaw))
    const target = clamp(angle, -0.227, 0.227)
    camera.followRate += (clamp((target - angle) * 3.4, -2.36, 2.36) - camera.followRate) * damping
    camera.rotation += camera.followRate * dt
  } else if (follow && !camera.hold && f.truck.blend) {
    const d = f.truck
    // Follow the road through a slide so the driver sees the tail swing
    // out. Fade back to the cab heading for parking and reversing.
    const slip = Math.atan2(d.slide, Math.max(5, d.speed)) * ease(d.speed / 9)
    const heading = Math.atan2(d.s, d.c)
    const target = d.shotgun
      ? (p.mode === 'dismounting' ? (d.side > 0 ? 0 : Math.PI) : Math.PI / 2 - 0.09) - heading
      : behind(heading + 0.6 * slip) - d.bend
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
    if (!moving && watchingKen(f)) {
      // Look across the two people at the handoff, then pan towards
      // the bed as Ken walks out. Following his every turn here would
      // put Jason's back between the viewer and the yellow case.
      const ken = f.staff.find(a => a.profile.id === 'ken')
      const pickup = ken?.trip?.path.find(stop => stop.relay?.action === 'lift')
      let target = angle
      if (ken && pickup && f.kit.place !== 'hydro') {
        const axis = Math.atan2(pickup.y - p.y, pickup.x - p.x)
        const side = arc(behind(axis) - behind(f.kit.yaw)) < 0 ? -1 : 1
        const across = behind(axis) + side * 1.42
        const away = f.kit.place === 'ken' ? ease((Math.hypot(ken.x - p.x, ken.y - p.y) - 1) / 2.6) : 0
        target = arc(across + away * arc(behind(p.yaw) - across) - camera.rotation)
      }
      rate = clamp(target * 1.8, -1.52, 1.52)
    }
    if (camera.conversation) {
      const other = partner && !camera.framed && f.staff.find(a => a.profile.id === partner)
      // Move only far enough to clear Jason’s shoulder. Choose the
      // nearer side and leave an already clear view alone.
      // In the bakery the two speakers are facing each other, not Jason.
      const reunion = exchange?.scene === 'atBakery'
      const aim = other ? arc(behind(reunion ? other.yaw : Math.atan2(other.y - p.y, other.x - p.x)) - camera.rotation) : 0
      // In the cutaway either person can obscure the other. A smaller
      // turn is enough to separate them without turning the room around.
      const delta = f.rooms?.cut ? aim - Math.round(aim / Math.PI) * Math.PI : aim
      const margin = reunion ? 1.3 : f.rooms?.cut ? .66 : 1.12
      const offset = delta - (delta < 0 ? -margin : margin)
      rate = other && Math.abs(delta) < margin ? clamp(offset * 2.6, -1.02, 1.02) : 0
    }
    // A pilot facing out from the step would turn the automatic
    // camera straight back through the cabin if left standing still.
    if (moving || !f.grounded || Math.hypot(p.x - f.x, p.y - f.y) > 3) camera.steppingOut = false
    if ((f.rooms?.cut && !camera.conversation) || f.kit.transfer || !free || p.turn ||
        (!moving && (camera.steppingOut || camera.neutral < 0.38))) rate = 0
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
