import { mailTrain, steamPools, trestle } from './lostTimber.ts'
import { watch } from './lookout.ts'
import { cottages, dam } from './lake.ts'
import { pitch } from './northWoods.ts'
import { riverside } from './district.ts'
import { northBank } from './summit.ts'
import type { Controls, Flight } from './flight.ts'

const ito = cottages.find(c => c.household === 'ito')!
const north = cottages.find(c => c.household === 'north')!

// Survey the actual subject, not the pad. Bearings are relative to the
// fuselage so rotating in a hover and flying a gentle pass both work.
export const subjects = {
  lookout: { site: 'Fire lookout', name: 'The watch room', x: watch.x, y: watch.y, z: watch.deck + 3, height: 48 },
  dam: { site: 'Dam works', name: 'Spillway', x: dam.x, y: dam.y, z: dam.crest, height: 80 },
  timber: { site: 'Mill yard', name: 'Cole Timber', x: riverside.sawmill.x, y: riverside.sawmill.y, z: 6, height: 60 },
  tents: { site: 'Spruce hollow', name: 'Orange tents', x: pitch.x, y: pitch.y, z: 1, height: 42 },
  cottages: { site: 'Lake shore', name: 'Blue roof', x: ito.x, y: ito.y, z: ito.z + 4, height: 54 },
  cove: { site: 'South cove', name: 'Cabin by the lake', x: north.x, y: north.y, z: north.z + 4, height: 55 },
  orchard: { site: 'Riverside', name: 'Vega Orchard', x: riverside.orchard.x, y: riverside.orchard.y, z: 5, height: 64 },
  train: { ...mailTrain, site: mailTrain.name, name: 'The old engine', height: 26 },
  trestle: { ...trestle, site: trestle.name, name: 'Timber trestle', height: 52 },
  springs: { ...steamPools, site: steamPools.name, name: 'Hot springs', height: 35 },
}
// Martin's proof uses the same lens, never Evie's paid contact sheet.
export const cameraSubjects = { ...subjects,
  approach: { ...northBank, site: northBank.name, name: 'North bank approach', height: 52 },
}
export type Subject = keyof typeof cameraSubjects
export const briefs: { title: string; caption: string; shots: Subject[] }[] = [
  { title: 'Above Blackwood', caption: 'I’d like the lookout roof on one card and the curve of the spillway on the other.', shots: ['lookout', 'dam', 'timber'] },
  { title: 'Timber country', caption: 'The mill first, then those orange tents at Spruce hollow. You can’t miss them.', shots: ['timber', 'tents', 'lookout'] },
  { title: 'High water', caption: 'Frame the spillway from high up. Then find the blue roof by the lake.', shots: ['dam', 'cottages', 'cove'] },
  { title: 'Two shores', caption: 'I’d like a pair for the guest book. How about the cabin on one side and the blue roof on the other?', shots: ['cove', 'cottages', 'dam'] },
  { title: 'Made in Riverside', caption: 'Vega’s orchard and Cole’s mill, please.', shots: ['orchard', 'timber', 'lookout'] },
  { title: 'Fire country', caption: 'The fire crew want a picture of the tents and one of the lookout.', shots: ['tents', 'lookout', 'orchard'] },
  { title: 'Forgotten Blackwood', caption: 'I’d like the old engine at Lost Timber, then the trestle to its west. Accept near the snow pass to save time for the springs.', shots: ['train', 'trestle', 'springs'] },
]
export const timberBrief = briefs.findIndex(b => b.shots[0] === 'train')
export function practiceSubjects(date: number) {
  return (Object.keys(subjects) as Subject[]).filter(id => date >= 29 || !briefs[timberBrief].shots.includes(id))
}
export type Exposure = {
  id: Subject
  at: number
  score: number
  image?: string
}
export type Camera = {
  brief: number
  open: boolean
  steady: number
  quality: number
  pan?: number
  tilt?: number
  slew?: number
  shutter?: number
  at?: Subject
}

export const exposureTime = 1.35
export const cameraTilt = Math.PI * .405
export const cameraFocal = 1.04
export const cameraDrop = 1.1

export function cameraReady(f: Flight) {
  if (f.engine.stage !== 'running') return 'Camera stowed · Check engine'
  if (f.z - f.ground(f.x, f.y) < Math.max(10, -f.vz * 2.5))
    return 'Camera stowed · Low clearance'
  return ''
}

// The stabilised mount looks forward in flight. Auto-hover frees the
// cyclic to turn the lens and tilt it right down to the vertical.
export function aimLens(f: Flight, camera: Camera, input: Controls, dt: number) {
  if (!f.autoHover || !camera.open) {
    camera.pan = camera.slew = 0
    camera.tilt = cameraTilt
    return
  }
  const tilt = camera.tilt ?? cameraTilt
  const yaw = input.right * 1.36
  camera.pan = ((camera.pan ?? 0) + yaw * dt) % (Math.PI * 2)
  camera.tilt = Math.max(.87, Math.min(Math.PI / 2, tilt - input.forward * .46 * dt))
  camera.slew = Math.hypot(yaw, (camera.tilt - tilt) / dt) / .34
}

export function composition(f: Flight, id: Subject, camera?: Camera) {
  const subject = cameraSubjects[id]
  const tilt = camera?.tilt ?? cameraTilt
  const sin = Math.sin(tilt), cos = Math.cos(tilt)
  const yaw = f.yaw + (camera?.pan ?? 0)
  const x = subject.x - f.x, y = subject.y - f.y
  const height = f.z - cameraDrop - subject.z
  const forward = x * Math.cos(yaw) + y * Math.sin(yaw)
  const across = y * Math.cos(yaw) - x * Math.sin(yaw)
  const depth = Math.max(1, height * sin + forward * cos)
  // Fraction of viewfinder height, matching the projection in view.ts.
  const u = cameraFocal * across / depth
  const v = cameraFocal * (height * cos - forward * sin) / depth
  const offset = Math.hypot(u / .238, v / .162)
  const scale = height / subject.height
  const quiet = Math.max(Math.hypot(f.vx, f.vy) / 12, Math.abs(f.vz) / 4, Math.abs(f.yawRate) / .42,
    Math.hypot(f.roll, f.pitch) / .28, camera?.slew ?? 0)
  let advice = ''
  if (height < subject.height * .65) advice = 'Climb above the subject'
  else if (scale > 1.55) advice = 'Too high for the shot'
  else if (offset > 1 && f.autoHover) {
    if (Math.hypot(x, y) > height * 1.04) advice = 'Fly closer to the subject'
    else if (forward < 0 && Math.hypot(x, y) > height * .14 || Math.abs(u) > .175)
      advice = across > 0 ? 'Pan right' : 'Pan left'
    else advice = v > 0 ? 'Tilt down' : 'Tilt up'
  } else if (offset > 1) advice = 'Center the subject'
  else if ((camera?.slew ?? 0) > 1) advice = 'Steady the lens'
  else if (quiet > 1) advice = 'Steady the aircraft'
  else {
    // No through-the-hill shots. Ignore the roof we mean to photograph.
    for (let i = 1; i < 16; i++) {
      const t = i / 16
      if (f.ground(f.x + x * t, f.y + y * t) > subject.z + height * (1 - t)) {
        advice = 'View blocked · Try another angle'
        break
      }
    }
  }
  const score = Math.max(0, Math.round(100 - offset * 18 - quiet * 12 - Math.abs(1 - scale) * 32))
  return { advice, u, v, score, height, distance: Math.hypot(x, y) }
}

export function expose(f: Flight, camera: Camera, id: Subject, dt: number): Exposure | undefined {
  if (!camera.open || f.grounded || f.pilot.mode !== 'seated' || f.crash) {
    camera.steady = camera.quality = 0
    camera.open = false
    return
  }
  const frame = composition(f, id, camera)
  const previous = camera.steady
  // A momentary gust bleeds focus smoothly. It never accumulates by
  // repeatedly flying past the subject well outside the framing marks.
  if (frame.advice) {
    camera.steady = Math.max(0, previous - dt * 1.65)
    camera.quality *= previous ? camera.steady / previous : 0
    return
  }
  camera.quality += frame.score * dt
  camera.steady += dt
  if (camera.steady + 1e-8 < exposureTime) return
  camera.shutter = f.time
  camera.at = id
  const score = Math.round(camera.quality / camera.steady)
  camera.quality = camera.steady = 0
  return { id, at: f.time, score }
}
