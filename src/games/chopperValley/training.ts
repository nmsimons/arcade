import { jumpButton } from './buttons.ts'
import {
  apron,
  bravo,
  charlie,
  circuit,
  fieldLimit,
  firstAid,
  home,
  readyRoom,
  rooftop,
  runway,
  trainingPads,
} from './airfield.ts'
import { worldPoint } from './buildings/axes.ts'
import { wakeTime } from './daybook.ts'
import { idleCollectiveRaised } from './engine.ts'
import { dt, initialFlight, neutral, softLandingLimits, step, type Controls, type Flight } from './flight.ts'
import { stand } from './footwork.ts'
import { climbingWall, practiceCar, swings, swingLandings, tower } from './gym.ts'
import { nearDoor } from './pilot.ts'
import { ridge } from './practiceRidge.ts'
import type { Site, Survey } from './region.ts'
import { deckHalf, deckLadder, overDeck } from './schoolBuildings.ts'

const south = Math.PI / 2
export const stations = [
  {
    id: 'helipad',
    name: 'Flight school',
    x: 0,
    y: 0,
    z: 0,
    note: 'Earn your wings in the two-seat Finch. Six short lessons, unlimited retries and all the daylight you need. Try any lesson from the logbook.',
  },
  {
    id: 'ready-room',
    name: 'Ready room',
    x: readyRoom.x,
    y: readyRoom.y,
    z: 0.075,
    yaw: 0,
    note: 'Walk out to the orange and white trainer or open the logbook to choose a drill. Training is optional and never affects your pay or working day.',
  },
  {
    id: 'start-line',
    brief: 'Vault the wagon and climb the rescue tower.',
    name: 'Start line',
    x: practiceCar.x,
    y: 12.25,
    z: 0,
    yaw: south,
    note: 'Run at the wagon, vault the boxes and climb the rescue tower. Can you get to the top in one run?',
  },
  {
    id: 'wall',
    brief: 'Take any line of holds to the top.',
    name: 'Climbing wall',
    x: climbingWall.x,
    y: 18.8,
    z: 0,
    yaw: south,
    note: 'Jump onto the holds. Move sideways to change routes or leap for a higher grip. Pull yourself over the top.',
  },
  {
    id: 'ropes',
    brief: 'Catch both ropes and land on the far deck.',
    name: 'Swing course',
    x: swings[0].x,
    y: 24.04,
    z: 3.38,
    yaw: south,
    note: 'Jump from the high deck to catch the first rope. Swing across to the next line and land on the far platform.',
  },
  {
    id: 'ridge',
    brief: 'Sprint up the steep side to the crest.',
    name: 'Scramble ridge',
    x: ridge.x + 0.8,
    y: 45,
    z: 0,
    yaw: -south,
    note: 'Run uphill to scramble onto the ridge. After reaching the crest, try backing down the steep side.',
  },
]

export function atStation(f: Flight, index: number) {
  const { x, y, yaw, z } = stations[index]
  if (yaw === undefined) return
  const p = f.pilot
  Object.assign(p, { x, y, yaw, z, focus: 1, mode: 'walking', parking: f.parking })
  f.rooms?.resume?.(f, 0)
  stand(p)
}

export const lessons = [
  { id: 'start', name: 'Cold start', brief: 'Start the turbine and engage the governor.' },
  { id: 'hover', name: 'Light on the skids', brief: 'Hold steady over Alpha for two seconds.' },
  { id: 'taxi', name: 'Hover taxi', brief: 'Follow the yellow line low and slow to Bravo.' },
  { id: 'turn', name: 'Side step', brief: 'Slide across to Charlie, turn east and land.' },
  { id: 'circuit', name: 'Around the field', brief: 'Fly a timed lap through four markers.' },
  { id: 'check', name: 'Check ride', brief: 'Land on the high deck, return and shut down.' },
] as const
export const drills = stations.slice(2).map((s) => ({ id: s.id, name: s.name, brief: s.brief! }))
export const free = {
  id: 'free',
  name: 'Free practice',
  brief: 'Fly or explore the airfield without coaching.',
}
export const activities = [...lessons, ...drills, free]
type RecordBook = {
  completed: string[]
  current: string
  leg: number
  records: Record<string, number>
}
type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>
const key = 'chopper-valley:flight-school:v1'
export function qualified(book: RecordBook) {
  return lessons.every((l) => book.completed.includes(l.id))
}
// Flight scoring and the visible rings share one cylinder. In the gym
// the bearing points to the actual platform, rope or ridge on the chart.
export type SchoolMark = {
  site: Site
  radius: number
  gate?: number
  floor?: number
  onFoot?: boolean
  landing?: boolean
}
function footMark(name: string, { x, y, h = 0 }: { x: number; y: number; h?: number }): SchoolMark {
  return { site: { name, x, y, z: h }, onFoot: true, radius: 0 }
}
// A direct line from the bunk to the ladder would lead through the gym
// and the rescue bay. Follow the open apron, then round the south wall.
const crossing = footMark('Runway', { x: runway.x, y: home.y })
const corner = footMark('High deck', { x: rooftop.x - deckHalf - 3, y: deckLadder.y + 3 })
const ladder = footMark('Ladder', { x: deckLadder.x, y: deckLadder.y + 0.4 })
function routeToRoof(f: Flight) {
  const p = f.pilot
  if (p.mode === 'seated' || !f.grounded || !overDeck(f.x, f.y) || p.z >= rooftop.z) return
  if (p.x < apron.right && p.y < apron.bottom) return crossing
  if (p.x < rooftop.x - deckHalf && p.y < ladder.site.y) return corner
  return ladder
}
const taxiMark = { name: 'Taxi stripe', x: 0, y: -20, z: 0 }
const landingRadius = 5.5
function landingMark(site: Site): SchoolMark {
  return { site, radius: landingRadius, landing: true }
}
export function onFinal(f: Flight, mark?: SchoolMark) {
  return !!mark?.landing && Math.hypot(mark.site.x - f.x, mark.site.y - f.y) <= 16
}
const circuitFloor = 10,
  circuitCeiling = 45
const marks: Record<string, SchoolMark[]> = {
  hover: [{ site: home, radius: 6 }],
  taxi: [
    { site: taxiMark, radius: 7 },
    { site: bravo, radius: 6 },
  ],
  turn: [{ site: charlie, radius: 6 }, { site: charlie, radius: 7 }, landingMark(charlie)],
  circuit: circuit.map((site, index) => ({ site, radius: 18, gate: index + 1, floor: circuitFloor })),
  check: [rooftop, home, home].map(landingMark),
  'start-line': [footMark('Tower', tower)],
  wall: [footMark('Wall', climbingWall)],
  ropes: [
    ...swings.map((r, i) => footMark('Rope ' + (i + 1), { ...r, h: 3.4 })),
    footMark('Deck', swingLandings[1]),
  ],
  ridge: [footMark('Crest', ridge)],
}
export function checkpoint(book: RecordBook) {
  if (!book.leg || qualified(book)) return
  if (book.current === 'turn') return book.leg === 1 ? 'Turn east' : 'Land on Charlie'
  if (book.current === 'check' && book.leg === 2) return 'Shutdown'
  return marks[book.current][book.leg].site.name
}
export function logbook(storage?: StorageAccess): RecordBook {
  try {
    const b = JSON.parse((storage ?? localStorage).getItem(key) ?? 'null')
    if (Array.isArray(b?.completed) && lessons.some((l) => l.id === b.current)) {
      const records: Record<string, number> = {}
      for (const { id } of [lessons[4], ...drills]) {
        const time = b.records?.[id]
        if (Number.isFinite(time) && time > 0) records[id] = time
      }
      return {
        completed: activities.filter((l) => l !== free && b.completed.includes(l.id)).map((l) => l.id),
        current: b.current,
        leg: Number.isInteger(b.leg) && b.leg >= 0 && b.leg < (marks[b.current]?.length ?? 1) ? b.leg : 0,
        records,
      }
    }
  } catch {
    /* The course also works with storage disabled. */
  }
  return { completed: [], current: 'start', leg: 0, records: {} }
}

export function schoolSession(region: Survey, start: number, storage?: StorageAccess) {
  const book = logbook(storage)
  let id = start >= 2 ? stations[start].id : qualified(book) ? free.id : book.current
  let leg = id === book.current ? book.leg : 0
  let hold = 0,
    timer = 0,
    until = 0,
    flash = '',
    warning = ''
  let justQualified = false,
    cue = 0
  let timedLap = false,
    shutdownArmed = false
  let retryDrill = ''
  function save() {
    if (lessons.some((l) => l.id === id)) {
      book.current = id
      book.leg = leg
    }
    try {
      const target = storage ?? localStorage
      target.setItem(key, JSON.stringify(book))
      warning = ''
    } catch {
      warning = 'Progress lasts until you leave this map.'
    }
  }
  function create(dream = false, onFoot = false) {
    hold = timer = until = cue = 0
    timedLap = shutdownArmed = false
    flash = ''
    const gym = stations.findIndex((s) => s.id === id)
    if (gym >= 2) leg = 0
    // Keep the outbound landing signed off. Leaving the Finch at Alpha
    // on the return leg would put it on the destination before takeoff.
    const walk = dream || onFoot || gym >= 2
    let pad: Site = home
    if (id === 'check' && leg === 1) pad = rooftop
    else if (!walk && id === 'turn') pad = bravo
    else if (!walk && id === 'circuit') pad = charlie
    const f = initialFlight(region, trainingPads.indexOf(pad), walk || id === 'start' || id === free.id)
    Object.assign(f.kit, firstAid)
    shutdownArmed = f.engine.stage === 'running'
    if (dream) {
      const p = f.pilot
      const bed = worldPoint(readyRoom, -1.01, -2.55)
      Object.assign(p, bed, { z: 0.075, yaw: -south, focus: 1, mode: 'walking', parking: f.parking })
      f.dreaming = true
      f.rooms?.resume?.(f, 0)
      stand(p)
    } else if (walk) atStation(f, onFoot ? 1 : gym)
    return f
  }
  function select(next: string) {
    // A break for free practice or a gym drill keeps the flight leg.
    // Re-selecting the lesson already in progress restarts it instead.
    leg = id !== next && next === book.current && checkpoint(book) ? book.leg : 0
    id = next
    retryDrill = ''
    justQualified = false
    save()
  }
  function mark(f: Flight, text: string) {
    hold = 0
    leg++
    cue = 1
    flash = text
    until = f.time + 1.8
    save()
  }
  function pass(f: Flight) {
    const wasQualified = qualified(book)
    const index = lessons.findIndex((l) => l.id === id)
    const isGym = index < 0
    if (!book.completed.includes(id)) book.completed.push(id)
    justQualified = !wasQualified && qualified(book)
    cue = justQualified ? 3 : 2
    const name = activities.find((l) => l.id === id)!.name
    flash = name + ' complete'
    if ((isGym || timedLap) && timer > 0) {
      const record = !book.records[id] || timer < book.records[id]
      if (record) book.records[id] = timer
      flash = (record ? 'Personal best' : name) + ' · ' + timer.toFixed(1) + ' s'
    }
    if (isGym) retryDrill = id
    until = f.time + (isGym ? 6 : 3)
    hold = timer = leg = 0
    // Normal progression is one uninterrupted sortie. Picking a later
    // exercise must never award cold start for an already running engine.
    id = isGym || qualified(book) ? free.id : (lessons[index + 1]?.id ?? free.id)
    if (!isGym && id === free.id && !qualified(book)) {
      book.current = lessons.find((l) => !book.completed.includes(l.id))!.id
      book.leg = 0
    }
    save()
  }
  function tick(input: Controls, wind: number) {
    cue = 0
    const f = session.flight
    step(f, f.dreaming && f.time < wakeTime ? neutral() : input, wind)
    if (f.crash || f.stopped || id === free.id) return
    // The door unlocks while the rotor coasts. Finishing the shutdown
    // counts even if the pilot is already walking away from the pad.
    if (
      id === 'check' &&
      leg === 2 &&
      shutdownArmed &&
      f.grounded &&
      Math.hypot(f.x, f.y) <= landingRadius &&
      f.engine.stage === 'off'
    ) {
      pass(f)
      return
    }
    const p = f.pilot
    const at = (b: typeof tower | (typeof swingLandings)[number] | typeof climbingWall) =>
      Math.abs(p.x - b.x) <= b.w && Math.abs(p.y - b.y) <= b.d && Math.abs(p.z - b.h) < 0.1
    if (p.mode !== 'seated') {
      hold = 0
      if (p.mode !== 'walking') return
      if (drills.some((d) => d.id === id) && (timer || input.walk?.x || input.walk?.y || input.walk?.jump))
        timer += dt
      if (id === 'ropes' && leg < 2 && p.travel.pendulum?.line === swings[leg]) {
        mark(f, leg ? 'Second rope' : 'First rope')
      }
      if (
        p.travel.mode === 'ground' &&
        ((id === 'start-line' && at(tower)) ||
          (id === 'wall' && at(climbingWall)) ||
          (id === 'ropes' && leg === 2 && at(swingLandings[1])) ||
          (id === 'ridge' && p.z > ridge.h - 0.06 && Math.hypot(p.x - ridge.x, p.y - ridge.y) < 2.4))
      )
        pass(f)
      return
    }
    if (f.engine.stage === 'running') shutdownArmed = true
    const speed = Math.hypot(f.vx, f.vy)
    const goal = target()
    const inside = goal && Math.hypot(f.x - goal.site.x, f.y - goal.site.y) <= goal.radius
    const down =
      inside && f.grounded && !f.bouncing && Math.abs(f.z - goal.site.z) < 0.1 && speed < 0.5 && !!f.touchdown
    const airborne = !f.grounded && !f.bouncing && f.engine.stage === 'running'
    const low = airborne && f.z >= 0.6 && f.z <= 7
    const steady = speed < 1.5 && Math.abs(f.vz) < 0.85
    switch (id) {
      case 'start':
        if (f.engine.stage === 'running') pass(f)
        break
      case 'hover':
        hold = low && inside && steady ? hold + dt : 0
        if (hold >= 2) pass(f)
        break
      case 'taxi':
        if (!leg && low && inside && speed <= 8) mark(f, 'Halfway · Start slowing')
        else if (leg && low && inside && speed <= 2.5 && Math.abs(f.vz) <= 1) pass(f)
        break
      case 'turn':
        if (!leg && low && inside && speed < 3) mark(f, 'On station')
        else if (leg === 1 && airborne && inside && Math.cos(f.yaw) > 0.94) mark(f, 'Facing east')
        else if (leg === 2 && down) pass(f)
        break
      case 'circuit':
        if (airborne && inside && f.z >= circuitFloor && f.z <= circuitCeiling) {
          if (!leg) timedLap = true
          if (leg === circuit.length - 1) pass(f)
          else mark(f, circuit[leg].name + ' clear')
        }
        if (id === 'circuit' && timedLap && leg) timer += dt
        break
      case 'check':
        if (!leg && down) mark(f, 'High deck secure')
        else if (leg === 1 && down) mark(f, 'Welcome home')
    }
  }
  function target(): SchoolMark | undefined {
    const mark = marks[id]?.[leg]
    const f = session.flight
    if (mark?.onFoot) return f.pilot.mode === 'seated' ? undefined : mark
    return id === free.id ? undefined : (routeToRoof(f) ?? mark)
  }
  function guidance(controller: boolean) {
    const f = session.flight,
      p = f.pilot
    const here = p.mode === 'seated' ? f : p
    const edge = Math.max(Math.abs(here.x), Math.abs(here.y))
    const drill = activities.find((l) => l.id === id)!
    const current = lessons.findIndex((l) => l.id === id)
    const title =
      current < 0
        ? drill.name + (timer ? ' · ' + Math.floor(timer) + ' s' : '')
        : current + 1 + ' / ' + lessons.length + ' · ' + drill.name
    const prefix = f.time < until ? '✓ ' + flash : title
    const card = (prompt: string, heading = prefix, progress = 0) => ({ heading, prompt, progress })
    if (f.crash) return
    if (edge > fieldLimit - (here === f ? 12 : 2))
      return card('You can’t leave the training area. Turn back towards the runway.', 'Field boundary')
    if (f.dreaming && f.time < 5)
      return card(
        'Just a bad dream. Your progress is safe. ' +
          (overDeck(f.x, f.y) ? 'Walk to the high deck or ' : 'Walk out to Alpha or ') +
          (controller ? 'retry from Pause.' : 'press R to retry.'),
        'Ready room',
      )
    if (id === free.id)
      return f.time < until
        ? card(
            retryDrill
              ? (controller ? 'Pause to retry' : 'R to race again') +
                  ' or choose another drill in the logbook.'
              : 'Choose another lesson in the logbook.',
          )
        : undefined
    const move = controller ? 'Left stick' : 'Arrow keys'
    const turn = controller ? 'Right stick ↔' : 'A / D'
    const jump = controller ? jumpButton.label : 'Space'
    const run = controller ? 'Push the left stick fully forward' : 'Hold Shift + W'
    const lift = controller ? 'Squeeze RT halfway' : 'Raise collective to 54% with W'
    const trim = controller ? 'Make tiny RT adjustments' : 'Tap W or S to trim lift'
    const raise = controller ? 'Squeeze RT a little more' : 'Tap W'
    const lower = controller ? 'Ease off RT' : 'Tap S'
    const power = controller ? 'RB / R1' : 'I'
    if (current < 0) {
      if (here === f) return card('Open the logbook to return to the gym.')
      if (id === 'ropes' && p.travel.mode === 'ground' && p.z < 0.5)
        return card(
          (controller ? 'Pause and choose Retry training' : 'Press R') + ' to try again from the high deck.',
        )
      if (id === 'ropes')
        return card(
          leg === 2
            ? 'Jump to the far deck. Ease off halfway across so you land on it.'
            : leg
              ? 'Swing forward and tap ' + jump + ' again to jump for rope two.'
              : run + '. Jump with ' + jump + ' at the edge to catch the rope.',
        )
      if (id === 'wall')
        return card(
          p.travel.mode === 'climb'
            ? 'Keep climbing. Pull up over the rim.'
            : 'Walk up to the wall, then jump with ' + jump + ' to grab the holds.',
        )
      if (id === 'ridge') return card(run + ' to scramble uphill. Keep moving to the flat crest.')
      return card(
        (controller ? 'Run forward' : 'Run with Shift + W') +
          '. Hold ' +
          jump +
          ' to vault the wagon and climb the tower.',
      )
    }
    if (
      id === 'check' &&
      leg === 2 &&
      shutdownArmed &&
      f.grounded &&
      Math.hypot(f.x, f.y) <= landingRadius &&
      (here === f || f.engine.stage === 'stopping')
    )
      return card(
        f.engine.stage === 'stopping'
          ? 'Let the blades coast to a stop.'
          : (controller ? 'Release RT' : 'Hold S to zero') +
              ', then hold ' +
              power +
              ' through idle to shut down.',
      )
    const route = routeToRoof(f)
    if (route && f.rooms?.name === 'Ready room')
      return card(
        'The Finch is on the high deck. Take the east door or ' +
          (controller ? 'choose Retry training in Pause.' : 'press R to start on the roof.'),
      )
    if (route === crossing) return card('Follow the apron past Alpha and cross the runway.')
    if (route === corner) return card('Go around the south side of the rescue bay to reach the high deck.')
    if (route && p.travel.mode === 'ladder')
      return card((controller ? 'Left stick up' : 'W') + ' · Climb back to the Finch.')
    if (route) return card('The Finch is on the high deck. Take the ladder on the south wall.')
    if (here !== f && f.rooms?.name === 'Ready room' && Math.hypot(f.x, f.y) <= landingRadius)
      return card('Take the east door to the apron. The Finch is parked on Alpha.')
    if (here !== f)
      return card(
        nearDoor(f)
          ? (controller ? 'Y / △' : 'E') + ' · Board the Finch'
          : (controller ? 'Left stick' : 'WASD') + ' · Walk to either side of the orange and white trainer.',
      )
    if (f.engine.stage === 'flameout')
      return card('Lower collective to keep the rotor turning. Flare before landing.')
    if (!f.engine.fuel) return card('Refuel at Alpha or retry training for a fresh tank.')
    if (f.engine.stage === 'off')
      return card('Hold ' + power + ' until the turbine lights. Keep the collective at zero.')
    if (f.engine.stage === 'starting') return card('Release ' + power + ' when the turbine lights.')
    if (f.engine.stage === 'ignition')
      return card((f.engine.held ? 'Release ' + power + '. ' : '') + 'Wait for the rotor to reach 52% idle.')
    if (idleCollectiveRaised(f))
      return card(
        (controller ? 'Release RT' : 'Hold S') +
          ' to unload the rotor. Let it recover before tapping ' +
          power +
          '.',
      )
    if (f.engine.stage === 'stopping') return card('Wait for the rotor to stop before restarting.')
    if (f.engine.stage === 'idle' && f.engine.held)
      return card('Release ' + power + ' before engaging the governor.')
    if (f.engine.stage !== 'running')
      return card(
        f.engine.stage === 'idle'
          ? 'Lower collective fully, then tap ' + power + ' to engage the governor.'
          : 'Keep collective at zero through idle. Wait for 100% rotor RPM.',
      )
    if (f.autoHover && id !== 'hover')
      return card((controller ? 'LB / L1' : 'H') + ' · Release auto-hover before moving off.')
    if (id === 'hover') {
      if (f.grounded || (f.z < 0.6 && f.vz < 0.85)) return card(lift + '. Aim for a 2–4 m hover.')
      if (f.z > 7) return card(lower + ' to descend below 7 m. Add power before the skids touch.')
      if (Math.hypot(f.x, f.y) > 6) return card(move + ' · Ease back over Alpha.')
      if (Math.hypot(f.vx, f.vy) > 1.5)
        return card(move + ' · Tilt gently against drift to slow below 1.5 m/s.')
      if (Math.abs(f.vz) > 0.85)
        return card((f.vz > 0 ? lower : raise) + ' to bring climb near zero. Keep above 0.6 m.')
      return card(trim + '. Stay level for 2 seconds.', prefix, Math.round(hold * 50))
    }
    const mark = target()!
    const { site, radius } = mark
    const range = Math.hypot(site.x - f.x, site.y - f.y)
    const speed = Math.hypot(f.vx, f.vy)
    if (f.grounded) {
      if (mark.landing && range > radius && range < 15)
        return card('Just outside the ring. Lift off and settle closer to the centre.')
      return card(
        lift +
          (id === 'circuit'
            ? '. Climb above 10 m.'
            : id === 'check'
              ? '. Climb above 12 m before moving off.'
              : ' to lift off.'),
      )
    }
    if (id === 'taxi' || (id === 'turn' && !leg)) {
      if (f.z < 0.6 && f.vz < 0.4) return card(lift + '. Stay above 0.6 m.')
      if (f.vz < -1.25 && f.z < 4) return card(raise + ' to slow the descent. Level the skids.')
      if (f.z > 7) return card(lower + ' to fly below 7 m.')
      if (speed > 8) return card('Tilt against your travel to slow down. Aim for a walking pace.')
    }
    if (id === 'turn' && leg && range > radius)
      return card('Return to Charlie. Bring the Finch to a hover over the ring.')
    if (id === 'taxi') {
      if (leg && range <= radius && Math.abs(f.vz) > 1) return card(trim + '. Steady your height over Bravo.')
      if (leg) return card('Fly to Bravo. Tilt against the drift to slow below 2.5 m/s.')
      if (f.y < -26) return card('Return to the stripe halfway to Bravo. Cross below 7 m at less than 8 m/s.')
      return card(move + ' · Tap forward along the stripe. Keep below 7 m and 8 m/s.')
    }
    if (id === 'turn' && !leg) return card(move + ' · Slide towards Charlie. Brake to less than 3 m/s.')
    if (id === 'turn' && leg === 1) {
      const right = Math.sin(f.yaw) < 0
      return card(
        (controller ? 'Right stick' : right ? 'D' : 'A') +
          (right ? ' · Turn right' : ' · Turn left') +
          ' to heading 090° over Charlie.',
      )
    }
    if (id === 'circuit')
      return card(
        (f.z < circuitFloor
          ? 'Climb above the ring. '
          : f.z > circuitCeiling
            ? 'Descend below 45 m. '
            : 'Cross the ring at 10–45 m. ') +
          turn +
          ' to turn, ' +
          move +
          ' to bank.',
        f.time < until
          ? prefix
          : 'Circuit · ' + (leg + 1) + ' / 4' + (timer ? ' · ' + Math.floor(timer) + ' s' : ''),
      )
    if (site === rooftop && range > radius && f.z < 11)
      return card(raise + ' to climb. Clear the 8 m roof before moving over the deck.')
    if (!onFinal(f, mark))
      return card(
        site === rooftop
          ? 'Approach above 12 m. The deck is 8 m high.'
          : 'Fly back to Alpha. Stay above the gym and windsock.',
      )
    if (f.vz <= -softLandingLimits.descent)
      return card(raise + ' to slow the descent. Aim for less than 1 m/s.')
    if (speed >= softLandingLimits.speed)
      return card(move + ' · Tilt against the drift. Brake to a hover before descending.')
    if (range > radius) return card('Move into the centre of the ring before lowering collective.')
    if (Math.hypot(f.pitch, f.roll) >= softLandingLimits.tilt)
      return card(
        controller ? 'Centre the left stick to level the skids.' : 'Release the arrows to level the skids.',
      )
    if (f.vz < -0.25) return card('Hold steady. Keep the skids level until touchdown.')
    return card(lower + ' gently to settle the skids. Keep descent under 1 m/s.')
  }
  const session = {
    flight: create(false, start === 1),
    book,
    tick,
    select,
    target,
    guidance,
    reset(dream = false) {
      justQualified = false
      if (!dream && retryDrill) {
        id = retryDrill
        retryDrill = ''
      }
      session.flight = create(dream)
    },
    get cue() {
      return cue
    },
    get id() {
      return id
    },
    get leg() {
      return leg
    },
    get awarded() {
      return justQualified
    },
    dismiss() {
      justQualified = false
    },
    get warning() {
      return warning
    },
  }
  return session
}
export type School = ReturnType<typeof schoolSession>
