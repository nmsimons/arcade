import { beginScene } from './exchanges.ts'
import dialogue from './dialogue.json' with { type: 'json' }
import { stageWork, takeWalk } from './dailyLife.ts'
import { activeCall, type Day } from './daybook.ts'
import type { SummerScene } from './summerDialogue.ts'
import type { BoardingPose } from './crew.ts'
import { ease } from './gait.ts'
import type { Goal } from './goals.ts'
import type { Flight } from './flight.ts'
import type { ResidentId } from './residents.ts'
import type { WorkingFlight } from './workingDay.ts'

export type WeddingPhoto = { at: number; withJason: boolean; image?: string; first?: string }
export type Ceremony = { line: number; cameraAt?: number; photo?: WeddingPhoto; mingling?: true }

const vows = [
  `Fran · ${dialogue.wedding.firstNight}`,
  `Nate · ${dialogue.wedding.three}`,
  `Fran · ${dialogue.wedding.blink}`,
  `Nate · ${dialogue.wedding.book}`,
  `Fran · ${dialogue.wedding.lookingUp}`,
  `Nate · ${dialogue.wedding.blinkBack}`,
  `Mel · ${dialogue.wedding.married}`,
  `Val · ${dialogue.wedding.switchback}`,
]

const party: Partial<Record<ResidentId, number>> = {
  lena: 625.6, gus: 626.42, fran: 627.36, nate: 628.33, june: 630.35, mel: 631.15,
}
const facingCamera = Math.PI / 2
const kitSpot = { x: 631.82, y: 9.64 }
export const camera = { x: 628.36, y: 12.55 }
export const gap = { x: 629.36, y: 4.27 }
export const weddingCamera = { ...camera, z: 1.84, yaw: -facingCamera, tilt: .051 }

// Use the regular residents. Their seats in the valley stay empty while
// they're at the pier, and everyone goes home before the overnight call.
export function gather(f: WorkingFlight) {
  const wedding = f.day.shift?.ceremony
  if (!wedding || f.day.shift?.alarm) return
  f.parking.upgrades = { ...f.parking.upgrades, ceremony: true }
  for (const person of f.staff) {
    const id = person.profile.id
    const x = party[id]
    if (id === 'kit') {
      takeWalk(person, [{
        ...kitSpot, z: 0, face: -2.12, wait: Infinity, motion: 'rest', action: 'Listening to the vows',
      }], undefined, true)
      continue
    }
    if (id === 'val') {
      // Wait beside the chairs until Jason has taken the first picture.
      // Keep both legs in the itinerary so a reload can resume the walk.
      takeWalk(person, [
        { x: 624.2, y: 6.5, z: 0, face: -.32, wait: Infinity, motion: 'rest', action: 'Watching the vows' },
        { x: 624.2, y: camera.y, z: 0, pace: 2.2 },
        { ...camera, z: 0, pace: 2.2, face: -facingCamera, motion: 'photo', action: 'Taking the wedding picture' },
      ], undefined, true)
      continue
    }
    if (x === undefined) continue
    const face = wedding.line === vows.length ? facingCamera :
      id === 'fran' ? 0 : id === 'nate' ? Math.PI : x < 628 ? .64 : 2.5
    takeWalk(person, [{
      x, y: gap.y, z: 0, face, wait: Infinity, motion: 'rest', action: 'At Fran and Nate’s wedding',
    }], undefined, true)
  }
}

// Leave the aisle open between the pairs, with Val behind the chairs.
const afterPhoto: Partial<Record<ResidentId, { x: number; y: number; face: number; wait: number }>> = {
  lena: { x: 624.05, y: 6.31, face: -.69, wait: .35 },
  gus: { x: 625.37, y: 5.24, face: 2.46, wait: 1.1 },
  fran: { x: 627.54, y: 6.96, face: -.75, wait: .76 },
  nate: { x: 628.6, y: 5.97, face: 2.39, wait: .22 },
  june: { x: 630.14, y: 6.04, face: -.32, wait: 0 },
  mel: { x: 631.54, y: 5.57, face: 2.82, wait: .64 },
  val: { x: 630.85, y: 11.96, face: -2.14, wait: 1.3 },
  kit: { x: 632.53, y: 5.72, face: 2.83, wait: 1.45 },
}

// Rebuild these same short walks before restoring each guest’s saved stride.
export function mingle(f: WorkingFlight) {
  for (const person of f.staff) {
    const id = person.profile.id, stop = afterPhoto[id]
    if (!stop) continue
    const start = id === 'val' ? camera : id === 'kit' ? kitSpot : { x: party[id]!, y: gap.y }
    const { wait, ...end } = stop
    takeWalk(person, [
      { ...start, z: 0, wait, face: id === 'val' ? -facingCamera : id === 'kit' ? -2.12 : facingCamera, motion: 'rest', action: 'After the picture' },
      { ...end, z: 0, wait: Infinity, motion: id === 'val' ? 'photo' : 'talk',
        action: id === 'val' ? 'Taking candid pictures' : 'Catching up after the vows' },
    ], undefined)
  }
}

export function stepWedding(f: WorkingFlight) {
  const shift = f.day.shift, w = shift?.ceremony
  if (!shift || shift.alarm || !w?.photo || w.mingling) return
  // Hold for the shutter. If Jason passes on the second picture, let
  // him leave the pier in his own time without a countdown.
  if (f.time < w.photo.at + .75) return
  if (!w.photo.withJason && (Math.hypot(f.pilot.x - camera.x, f.pilot.y - 7) <= 18 || !valReady(f))) return
  shift.ceremony = { ...w, mingling: true }
  mingle(f)
}

export function clearWedding(f: WorkingFlight) {
  delete f.parking.upgrades.ceremony
  for (const person of f.staff) {
    const id = person.profile.id
    if (afterPhoto[id]) stageWork(f, person, 'evening')
  }
}

export function invitation(day: Day) {
  if (!day.shift || day.shift.alarm) return
  const date = day.morning.number
  if (date >= 37 && date <= 42 && !day.shift.ceremony?.photo)
    return date === 37 && !day.jobs.some(j => j.id === 'relief' && j.paid)
      ? 'Mel · Nate left a lunch tin at Dispatch. There’s an invitation inside with your name on it.'
      : 'Jason, come as you are. Walk past the tents at Canyon camp to the pier. Bring Pepper. — Fran & Nate'
}

export function atWedding(f: Flight) {
  return f.day?.shift?.ceremony && !f.day.shift.alarm && !f.region && f.pilot.mode === 'walking' &&
    Math.hypot(f.pilot.x - camera.x, f.pilot.y - 7) <= 12
}

function nearby(f: Flight) {
  const p = f.pilot, day = f.day
  if (!day || !atWedding(f) ||
      p.travel.mode !== 'ground' || f.crash || f.carry || p.rappel || f.conversation ||
      f.kit.place === 'hands' || f.hose.place !== 'pump' || activeCall(day)) return
  return day.shift?.ceremony
}

export function weddingHint(f: Flight) {
  const w = nearby(f)
  if (!w) return
  if (w.photo?.withJason) return f.day!.until <= f.time && f.time < w.photo.at + 7 ? `Nate · ${dialogue.wedding.everybody}` : undefined
  if (w.mingling) return
  if (w.photo && inGap(f) && !valReady(f)) return `Val · ${dialogue.wedding.holdStill}`
  if (w.photo) return `Val · ${dialogue.wedding.gap}`
  if (w.line === vows.length && !atCamera(f))
    return 'Val · Stand in the ring at the end of the aisle for the picture.'
  return w.line ? vows[w.line - 1] : 'Fran & Nate · Walk down the aisle to join the wedding.'
}

// Jason pulls his own camera from his right hip. Carry it low on the
// walk back up the aisle, then lift the screen above the brim of his cap.
export function weddingCameraPose(f: Flight, pose: BoardingPose) {
  const w = nearby(f)
  if (!w || w.line !== vows.length || w.photo?.withJason || w.mingling || f.fall || f.ball?.play) return
  const since = w.photo ? f.time - w.photo.at : -1
  const draw = w.cameraAt === undefined || w.photo ? 1 : ease((f.time - w.cameraAt) / .22)
  const stow = ease((since - .86) / .3)
  if (stow === 1) return
  const ready = w.photo ? 1 : w.cameraAt === undefined ? 1 : ease((f.time - w.cameraAt - .16) / .42)
  const distance = Math.hypot(f.pilot.x - camera.x, f.pilot.y - camera.y)
  const lift = ready * ease((2.1 - distance) / .95) * (1 - ease((since - .32) / .58))
  const press = since < 0 ? 0 : 1 - ease(since / .18)
  pose.prop = 'camera'
  pose.propSide = 1
  pose.gripWeight = side => side > 0 ? draw * (1 - stow) : ease(lift * 1.6)
  pose.hand = side => [
    .11 + .18 * lift + .15 * Math.sin(Math.PI * lift),
    .46 - .18 * lift - (side < 0 ? .218 : 0),
    .94 + .89 * lift - (side > 0 ? .022 * press : 0),
  ]
  pose.elbowOut = .42 * lift
  pose.look = .22 * lift
  pose.glance = .27 * lift
}

function atCamera(f: Flight) {
  return Math.hypot(f.pilot.x - camera.x, f.pilot.y - camera.y) < 1.15
}

function inGap(f: Flight) {
  return Math.abs(f.pilot.x - gap.x) < .64 && Math.abs(f.pilot.y - gap.y) < .9
}

function valReady(f: Flight) {
  const trip = f.staff.find(a => a.profile.id === 'val')?.trip
  return !trip || trip.next === trip.path.length
}

// The normal mission painter draws only the next place to stand. Leave
// the aisle clear during the vows and the camera views clear of all cues.
export function weddingGoal(f: Flight): Goal | undefined {
  const w = nearby(f)
  if (!w || w.mingling || w.photo?.withJason) return
  if (w.photo) return { site: { ...gap, z: 0 }, radius: .64 }
  if (w.line === vows.length) return { site: { ...camera, z: 0 }, radius: 1.15 }
  if (!w.line || !weddingPrompt(f)) return { site: { x: camera.x, y: 9.75, z: .025 }, radius: 1.05 }
}

export function weddingPrompt(f: Flight) {
  const w = nearby(f)
  if (!w || w.mingling || w.photo?.withJason) return
  const p = f.pilot
  if (w.photo) return inGap(f) && valReady(f) ? 'Get in the picture' : undefined
  if (w.line === vows.length)
    return atCamera(f) ? 'Take the picture' : undefined
  if (Math.abs(p.x - camera.x) < 1.8 && p.y >= 5.45 && p.y < 13.75)
    return !w.line ? 'Join the wedding' : 'Listen'
}

export function weddingAction(f: WorkingFlight) {
  if (!weddingPrompt(f)) return false
  const shift = f.day.shift!, w = shift.ceremony!
  const p = f.pilot
  p.yaw = -facingCamera
  if (w.line < vows.length) {
    shift.ceremony = { line: w.line + 1 }
    if (shift.ceremony.line === vows.length) {
      shift.ceremony.cameraAt = f.time
      for (const a of f.staff) if (party[a.profile.id] !== undefined) a.trip!.facing = facingCamera
    }
  } else {
    if (w.photo) Object.assign(p, { ...gap, yaw: facingCamera })
    else {
      const trip = f.staff.find(a => a.profile.id === 'val')?.trip
      if (trip) trip.wait = trip.duration = 0
    }
    shift.ceremony = { ...w, photo: {
      at: f.time, withJason: !!w.photo, ...(w.photo?.image && { first: w.photo.image }),
    } }
  }
  return true
}

const greetings: Partial<Record<ResidentId, SummerScene>> = {
  fran: 'vows', nate: 'pierView', june: 'cake', mel: 'mirror', lena: 'pocket', gus: 'pockets', val: 'chairs', kit: 'quiet',
}

export const weddingGuest = (day: Day, id: ResidentId) =>
  !!day.shift?.ceremony && !day.shift.alarm && !!greetings[id]

// Leave the aisle to Val until the group has broken up. Give the
// photograph and Nate's first reaction a moment before the small talk.
export function weddingChat(f: Flight, id: ResidentId) {
  const shift = f.day?.shift, w = shift?.ceremony
  if (!shift || !w?.mingling || !w.photo || shift.alarm || (w.photo.withJason && f.time < w.photo.at + 7)) return
  const scene = w.photo.withJason && id === 'nate' ? 'copies' :
    w.photo.withJason && id === 'fran' ? 'seatingChart' : greetings[id]
  if (scene && !shift.firstWeek?.seen.includes(scene)) return scene
}

export function weddingGreeting(f: Flight, id: ResidentId) {
  const scene = weddingChat(f, id)
  if (scene) beginScene(f, scene, { near: id })
}

export const lastLine = vows.length
