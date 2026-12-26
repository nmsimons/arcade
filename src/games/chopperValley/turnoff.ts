import type { Flight } from './flight.ts'
import type { WorkingFlight } from './workingDay.ts'
import { fridge } from './bakery.ts'
import { homeLot, returnCabinKey, ruthsFavour, tinSite, type Cabin } from './home.ts'
import { activeCall, currentNotice, money, rent, notify, wakeTime, type Day } from './daybook.ts'
import { insideTruck } from './pickup.ts'
import { inCabinClearing, mainStreet, dipBars, pullUpBar, riverside, turnoff } from './district.ts'
import { walkAt } from './buildings/walking.ts'
import { worldPoint } from './buildings/axes.ts'
import { nearbyPerson } from './staff.ts'
import { available, rememberMeeting } from './conversation.ts'

export const porch = { ...worldPoint(turnoff, 0, 4.95), z: turnoff.z }
const furnishings = walkAt(turnoff)(0).floor.props
const position = (item: string) => {
  const prop = furnishings.find(p => p.item === item)!
  return worldPoint(turnoff, prop.x, prop.y)
}
const stove = position('stove')
const bed = position('double')
const kiln = riverside.kiln
export const roofing = { x: kiln.x, y: kiln.y + kiln.d / 2 + 2 }
export const iron = { x: mainStreet.hardware.x, y: mainStreet.hardware.y + mainStreet.hardware.d / 2 + 2 }
type Point = { x: number; y: number }
const near = (a: Point, b: Point, radius: number) => Math.hypot(a.x - b.x, a.y - b.y) < radius
const directions = 'Turn west at the red mailbox north of South muster. Follow the bends uphill between the hayfields.'
const offer = 'Fix the roof and get the stove going. I’ll supply the timber. You can live there rent-free.'

export function cabinNote(day: Day) {
  const c = day.shift?.cabin
  if (!c) return ruthsFavour(day) ? 'Ruth Cole · The roof’s leaking at the old place above the hayfields. Mom’s photographs are in a red tin on the kitchen table. Could you bring them to me?' : undefined
  if (c.stage === 'search') return directions + ' Go inside and collect the red tin from the kitchen table. The grass west of the drive is clear for landing.'
  if (c.stage === 'photos') return 'You’ve got the photographs. Give the tin to Ruth Cole. She works in the drying kiln at Mill yard most mornings.'
  if (c.stage === 'found') return 'Ask Ruth Cole about the empty cabin. She works in the drying kiln beside the sawmill at Mill yard. Try her in the morning.'
  if (c.stage === 'offered') return 'Ruth Cole · ' + offer + ' Come get the key when you’re ready.'
  if (c.stage === 'home') {
    const extras = day.morning.season?.extras
    return 'Home · No rent due. ' + (extras?.helipad
      ? 'Land west of the driveway. The fuel pump is on the west side of the pad.'
      : 'You can land on the grass west of the driveway. Refuel at Riverside.') +
      (extras?.gym ? ' The outdoor gym is east of the porch.' : '')
  }
  if (c.roof === 'fixed' && c.stove === 'fixed') return 'The place is ready. Park the SUV outside or land in the clearing west of the driveway. Go to the bed to move in, or keep renting at Riverside.'
  const stops = [
    !c.roof && 'roofing outside the drying kiln at Mill yard',
    !c.stove && 'a stove grate at the front of Pike Hardware in town',
  ].filter(Boolean)
  const work = [c.roof === 'loaded' && 'patch the roof from the porch', c.stove === 'loaded' && 'fit the grate at the stove'].filter(Boolean)
  return [stops.length && 'Park nearby and get out to collect ' + stops.join(' and ') + '.',
    work.length && 'Drive the load home to ' + work.join(' and ') + '.', directions].filter(Boolean).join(' ')
}

function tell(f: WorkingFlight, cabin: Cabin, text: string) {
  f.day.shift!.cabin = cabin
  notify(f.day, f.time, text)
  f.day.until = f.time + 7
}

const storyRadio: Record<number, string> = {
  10: 'Where are you and Pepper headed after the summer?\nJason · North again, probably. Eddie’s holding a spot on the survey crew.',
  21: 'A runner at the Switchback asked after Pepper. Says she’ll be by the picnic table on Town green most mornings.',
  29: 'Jason, Eddie Mercer’s at Logging camp. Says you two go way back. He’s on the ground crew for Ray’s lift.',
  30: 'Your friend Eddie left a note on the job board. Says to come get your coffee before it gets cold.',
  42: 'Jason, the wedding’s at the pier past the tents at Canyon camp. Fran said to make sure you knew you’re invited.',
  43: 'Jo’s resting at Riverside. June’s doing the baking and the deliveries. She left a note on the board.',
  54: 'Ray called twice about the smoke. He never calls twice. Keep an ear on the radio.',
  59: 'Eddie called. I gave him the number here. I figured you’d want to tell him yourself.',
  60: 'Nate’s closing the lookout. When you turn in tonight, give me a minute before you pack up.',
}

const couchRadio: Record<number, string> = {
  4: 'Morning, Jason. Turns out I’m about six inches longer than Evie’s couch.',
  13: 'Found the loose change in Evie’s couch. Had a nickel stamped on my cheek till breakfast.',
  25: 'Evie turned the cushions over. That spring’s under my other shoulder now.',
  39: 'I’ve got the hang of sleeping on Evie’s couch. Just have to get the knees in first.',
  55: 'Evie says I can keep the couch when she gets a new one. I told her we could still be friends.',
}

// A few quiet mornings on the radio. Miss the line if Dispatch is busy.
export function morningFromKit(f: WorkingFlight) {
  const { day, time } = f
  const cabin = day.shift?.cabin
  const backHome = cabin?.stage === 'home'
  const line = backHome && cabin.homecoming
    ? 'Morning, Jason. I stretched out and both feet stayed on the bed. I’m so glad to be back in my cabin.'
    : day.morning.number === 6 && ruthsFavour(day) === 'available'
      ? 'Ruth Cole left you a note on the job board. Something she’d like saved before the rain.'
      : storyRadio[day.morning.number] ?? (!backHome && couchRadio[day.morning.number])
  if (!line || !day.shift || day.arrival || day.dream ||
      day.dusk !== null || day.shift.alarm || activeCall(day) || currentNotice(day, time) ||
      day.jobs.some(job => job.offer === 'radio')) return
  if (backHome) delete cabin.homecoming
  notify(day, time, 'Kit · ' + line)
  day.until = time + 6.5
}

const prompts = {
  pin: 'Pin Mina’s race card to the fridge',
  collect: 'Pick up Ruth’s photographs',
  returnTin: 'Give Ruth the photographs',
  'pull-ups': 'Do pull-ups',
  dips: 'Do dips',
  rest: 'Step down',
  ask: 'Ask Ruth about the cabin',
  key: 'Take Ruth’s key',
  roofing: 'Load roofing on SUV',
  grate: 'Pack stove grate in SUV',
  patch: 'Patch the roof',
  light: 'Fit grate and light stove',
  park: 'Check the bed',
  move: 'Move in · Save ' + money(rent) + ' a day',
}

export function cabinPrompt(f: Flight) {
  const action = cabinAction(f)
  if (action) return prompts[action]
}

// Use the same query for the prompt and input replay. Stepping away
// leaves the offer open. No repair commits Jason to a new address.
function cabinAction(f: Flight): keyof typeof prompts | undefined {
  const { pilot: p, day, truck } = f
  const c = day?.shift?.cabin
  if (!day?.shift || day.arrival || f.time < wakeTime || f.crash || f.fall ||
      p.mode !== 'walking' || p.travel.mode !== 'ground' || f.carry || f.conversation || f.pepper?.pet ||
      f.ball?.play || f.ball?.place === 'hand' || f.kit.place === 'hands' || f.kit.transfer || f.hose.place !== 'pump' ||
      f.rider || activeCall(day) || day.shift?.orders.mill?.operating) return
  if (f.workout) return 'rest'
  if (f.parking.upgrades.gym && Math.abs(p.z - pullUpBar.z) < .1) {
    if (Math.abs(p.x - pullUpBar.x) < .77 && Math.abs(p.y - pullUpBar.y) < .96 &&
        !insideTruck(truck, pullUpBar.x, pullUpBar.y, .65)) return 'pull-ups'
    if (Math.abs(p.x - dipBars.x) < .58 && Math.abs(p.y - dipBars.y) < 1.74 &&
        !insideTruck(truck, dipBars.x, dipBars.y, .65)) return 'dips'
  }
  const lot = f.rooms?.cut?.lot
  if (day.shift.mina === 'race' && lot === homeLot(day) && f.rooms?.name && near(p, fridge(lot), 1.4)) return 'pin'
  if (!c || c.stage === 'home') return
  if (c.stage === 'search')
    return lot === turnoff && f.rooms?.name === 'Kitchen' && near(p, tinSite, 1.65) ? 'collect' : undefined
  if (c.stage === 'photos' || c.stage === 'found' || c.stage === 'offered') {
    if (available(f, nearbyPerson(f))?.profile.id !== 'ruth') return
    if (c.stage === 'photos') return 'returnTin'
    return c.stage === 'found' ? 'ask' : 'key'
  }
  const outside = !f.rooms?.name
  if (outside && p.z < .5 && !c.roof && near(p, roofing, 3.8)) return 'roofing'
  if (outside && p.z < .5 && !c.stove && near(p, iron, 3.8)) return 'grate'
  if (Math.abs(p.z - turnoff.z) > .5) return
  if (outside && c.roof === 'loaded' && near(p, porch, 2.4) && nearbyPerson(f)?.profile.id !== 'eddie') return 'patch'
  if (lot !== turnoff || !f.rooms?.name) return
  if (c.stove === 'loaded' && f.rooms.name !== 'Kitchen' && near(p, stove, 1.7)) return 'light'
  if (c.stove === 'fixed' && c.roof === 'fixed' && f.rooms.name === 'Bedroom' && near(p, bed, 1.83))
    return near(truck, turnoff, 26) || (f.grounded && f.engine.stage === 'off' && inCabinClearing(f)) ? 'move' : 'park'
}

export function handleCabinAction(f: WorkingFlight) {
  const action = cabinAction(f)
  if (!action) return false
  if (action === 'pull-ups' || action === 'dips' || action === 'rest') {
    f.workout = action === 'rest' ? undefined : { kind: action, start: f.time }
    return true
  }
  if (action === 'pin') {
    f.day.shift!.mina = 'pinned'
    return true
  }
  const c = f.day.shift!.cabin!
  const change = (patch: Partial<Cabin>, message: string) => tell(f, { ...c, ...patch }, message)
  const park = () => notify(f.day, f.time, 'Park the SUV closer to bring the supplies over.')
  switch (action) {
    case 'collect':
      change({ stage: 'photos' }, 'The tin is dry. On top is a photograph of Ruth on a porch swing. The same porch, thirty years ago.')
      break
    case 'returnTin':
      rememberMeeting(f, 'ruth')
      change({ stage: 'offered' }, 'Ruth · Mom took that one. Dad built the swing. Thanks, Jason. Fix the roof and stove and you can stay there rent-free.')
      break
    case 'ask':
      rememberMeeting(f, 'ruth')
      change({ stage: 'offered' }, 'Ruth · Leon says it needs a new roof. I say it needs somebody there when it rains. Fix the roof and stove and it’s yours rent-free.')
      break
    case 'key':
      change({ stage: 'key' }, 'Ruth · Roofing’s outside the kiln. Pike Hardware has the grate. Take your SUV. I wrote it on the board.')
      break
    case 'roofing':
    case 'grate': {
      if (!near(f.truck, f.pilot, 24)) { park(); break }
      const roof = action === 'roofing'
      change(roof ? { roof: 'loaded' } : { stove: 'loaded' }, roof ?
        'Roofing strapped down. Park by the cabin and go to the front porch.' :
        'Grate packed. Bring the SUV to the cabin and go inside to the stove.')
      break
    }
    case 'patch':
    case 'light':
      if (!near(f.truck, turnoff, 26)) { park(); break }
      if (action === 'patch') change({ roof: 'fixed' }, c.stove === 'fixed' ?
        'Dry and warm. Go to the bed if you’d like to move in.' : 'Roof patched. The stove still needs a grate.')
      else change({ stove: 'fixed' }, c.roof === 'fixed' ?
        'The fire’s caught. Go to the bed if you’d like to move in.' : 'The fire’s caught. The roof still leaks.')
      break
    case 'park':
      notify(f.day, f.time, 'Bring your SUV or park the helicopter in the clearing west of the drive before moving in.')
      break
    case 'move':
      change({ stage: 'home', homecoming: true }, 'Kit · I’ll take the rent off tonight’s bill. I get my cabin back and Evie gets her couch back!')
      returnCabinKey(f)
      break
  }
  return true
}
