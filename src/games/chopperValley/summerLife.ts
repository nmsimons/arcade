import { breadDone } from './summerStories.ts'
import { breakfastMorning, meetingMina } from './mina.ts'
import { movedIn } from './home.ts'
import type { Day } from './daybook.ts'
import { story } from './story/book.ts'
import { itinerary } from './story/itinerary.ts'
import { party, type Mission, type Period } from './story/schema.ts'
import type { Activity } from './story/stations.ts'
import { gateRepair, roster, seasonLength, supperTonight } from './summerCalendar.ts'
import { watchStation } from './sawdust.ts'
import { isVisitor, occupant, visitors, type VisitorId } from './visitors.ts'

// Most summer visitors have no editor pose. Give them the thing they
// actually came for when they step clear of the aircraft.
const arrivals: Partial<Record<string, Activity['motion']>> = {
  watercolours: 'talk', reflections: 'list', echoes: 'read', negatives: 'photo',
  footing: 'read', switchbacks: 'list', banks: 'list', 'old-route': 'letter', kestrels: 'watch',
  cousins: 'signal', 'cave-mouth': 'look', 'stone-lines': 'read', 'long-lens': 'photo',
  'first-map': 'read', 'new-map': 'read', 'old-mill': 'talk', 'last-song': 'list',
  'fern-book': 'read', 'first-cast': 'look', 'wet-boots': 'work', 'first-bus': 'letter',
  'bell-home': 'work', 'paddle-home': 'work', boots: 'kneel', 'plant-press': 'list',
  'paddle-back': 'work', 'star-party': 'work', gig: 'letter',
  'gauge-home': 'list', 'last-watch': 'list', 'ride-home': 'look',
}

export function afterFlight(date: number, job: string, t: Mission, id: string): Activity['motion'] {
  if (t.eitherBank) return 'talk'
  if (t.pass === 'birthday') return id === t.client ? 'photo' : 'talk'
  if (job === 'two-rolls' && date === 58) return 'talk'
  if (job === 'two-rolls' && t.sights?.[0] === 'North bank') return 'read'
  if (job === 'one-star' && date === 46) return 'look'
  const motion = arrivals[job] ?? t.arrivalPose ?? 'look'
  return id !== t.client && (motion === 'letter' || motion === 'read' || motion === 'list') ? 'talk' : motion
}

const guestrooms = {
  sylvie: { at: 'room11', action: 'Unpacking a bag', motion: 'work' },
  robin: { at: 'room12', action: 'Reading the valley guide', motion: 'read' },
  lou: { at: 'larch', action: 'Making camp', motion: 'camp' },
  doug: { at: 'otter', action: 'Packing for a walk', motion: 'camp' },
} as const

function guestDay(day: Day, id: VisitorId, period: Period): Activity[] | undefined {
  const lodging = visitors[id].lodging
  const home = guestrooms[lodging]
  const date = day.morning.number
  const booking = day.jobs.find(j => j.terms?.client === id || j.terms?.companions?.includes(id))
  if (booking?.id === 'film-case') return [{ at: 'southWall', motion: 'photo', action: 'Checking the light on the wall' }]
  if (booking?.id === 'paddle-kit') return [{ at: 'eastJetty', motion: 'repair', action: 'Mending a split paddle' }]
  const hotel = lodging === 'sylvie' || lodging === 'robin'
  if (id === 'mina' && period === 'afternoon' && meetingMina(day))
    return [{ at: 'green', motion: 'look', action: 'Waiting for the bus' }]
  if (period === 'morning') {
    const stop: Activity = id === 'mina' && breakfastMorning(day)
      ? { at: 'green', action: 'Having breakfast on Town green', motion: 'eat' } : home
    if (hotel && occupant(lodging, date - 1) !== id)
      return [{ at: lodging === 'sylvie' ? 'checkIn' : 'pictures', motion: 'look', action: 'Checking in' }, stop]
    return [stop]
  }
  // A passenger spending the night away must stay where they got out.
  // Do not attempt a cross-country walk from a remote landing to town.
  if (booking && !booking.closed && booking.terms?.type !== 'freight' &&
      booking.terms?.to !== (hotel ? 'Town green' : 'Canyon camp')) return
  if (period === 'evening') {
    if (occupant(lodging, date + 1) !== id)
      return [{ ...home, motion: 'work', action: hotel ? 'Packing for the morning bus' : 'Rolling up the tent' }]
    return [{ ...home, motion: 'letter', action: 'Writing a postcard' }]
  }
  if (lodging === 'lou') return [{ at: 'rapids', motion: 'watch', action: 'Watching the river' }]
  if (lodging === 'doug') return [{ at: 'picnic', motion: 'eat', action: 'Eating lunch' }]
  if (id === 'hana') return [{ at: date === 49 ? 'bakeryAisle' : 'pastry', motion: 'talk', meet: 'june', action: 'Catching up with June' }]
  return lodging === 'sylvie'
    ? [{ at: 'pictures', motion: 'look', action: 'Looking at the photographs' }]
    : [{ at: 'library', motion: 'read', action: 'Choosing a walk' }]
}

// An unflown outing leaves the party at the pickup. Most visitors
// can go back to their rooms. A few would spend the day walking to
// the far side of the map to keep an appointment they can't make.
function otherPlans(day: Day, id: string): Activity | undefined {
  const job = day.jobs.find(j => j.closed && (j.terms?.client === id || j.terms?.companions?.includes(id)))
  switch (job?.id) {
    case 'ride-home':
      return id === 'anita' ? { at: 'launch', motion: 'look', action: 'Waiting for the launch' } :
        { at: 'flock', motion: 'look', action: 'Waiting for the wool truck' }
    case 'crag':
      return { at: 'ropes', motion: 'look', action: 'Looking for a lighter rope for the walk in' }
    case 'two-rolls':
      return id === 'jo' ? { at: 'picnic', motion: 'eat', action: 'Sharing breakfast at camp', meet: 'june' } :
        { at: 'finish', motion: 'eat', action: 'Eating the spare roll', meet: 'jo' }
    case 'north-traverse':
    case 'kestrels':
      if (id === 'lou') return { at: 'spruceView', motion: 'watch', action: 'Birdwatching from camp' }
      return id === 'ed' ? { at: 'sprucePath', motion: 'watch', action: 'Watching the treetops with Lou' } :
        { at: 'sprucePath', motion: 'read', action: 'Tracing the walking club route' }
    case 'hiking':
      return { at: 'riverside', motion: 'look', action: 'Taking the short walk to the river' }
    case 'field-notes':
      return { at: 'messGuest', motion: 'list', action: 'Writing a note for the logging truck' }
    case 'one-star':
      if (job.terms?.from === 'North bank') return { at: 'bridgeHead', motion: 'read', action: 'Checking the map against the wall' }
      if (day.morning.number === 46) return { at: 'signIn', motion: 'work', action: 'Leaving the camera bag at the camp office' }
      break
    case 'quiet-water':
      return { at: 'greenPath', motion: 'look', action: 'Waiting for the paddlers to pick him up' }
    case 'visiting':
      return { at: 'inn', motion: 'letter', action: 'Putting the photograph in an envelope' }
    case 'picnic':
    case 'postcards':
      return { at: id === job.terms?.client ? 'green' : 'greenPath', motion: 'eat', action: 'Having a picnic on the green' }
  }
}

// The flight can finish in either order or at dusk. Use the actual
// passenger and destination to decide where they spend the afternoon.
// Some guests would otherwise leave their companion on a distant hill
// to head straight back to their usual hotel, campsite or place of work.
function visit(day: Day, id: string): Activity[] | undefined {
  const job = day.jobs.find(j => j.paid && (j.terms?.client === id || j.terms?.companions?.includes(id)))
  if (!job) return
  switch (job.id) {
    case 'gauge-home':
      return [{ at: 'turbine', motion: 'list', action: 'Copying the lake level into the log' }]
    case 'ride-home':
      if (id === 'art') return [
        { at: 'customer', motion: 'talk', action: 'Asking Martin to sharpen the blades', meet: 'martin', seconds: 25 },
        { at: 'hardware', motion: 'look', action: 'Looking for a spare comb' },
      ]
      break
    case 'one-star':
      if (day.morning.number === 46) return [
        { at: 'checkIn', motion: 'talk', action: 'Leaving Tom’s camera bag with Val', meet: 'val', seconds: 24 },
        { at: 'pictures', motion: 'look', action: 'Looking for Tom’s pictures' },
      ]
      break
    case 'lost':
      if (id === 'willa') return [{ at: 'patient', motion: 'talk', action: 'Working out where the cattle got through', meet: 'ray' }]
      break
    case 'field-notes':
      if (job.terms?.contacts?.some(c => c.person === 'willa'))
        return [{ at: 'waitingRoom', motion: 'read', action: 'Showing Willa the gap on the map', meet: 'willa' }]
      break
    case 'kestrels':
      return [id === 'lou' ? { at: 'foxView', motion: 'watch', action: 'Following a kestrel along the ridge' } :
        { at: 'ridgeTop', motion: 'watch', action: 'Looking where Lou pointed' }]
    case 'switchbacks':
      return [id === 'robin' ? { at: 'ridgeTop', motion: 'look', action: 'Looking back down the switchbacks' } :
        { at: 'foxView', motion: 'list', action: 'Recording the time to the top' }]
    case 'footing':
      return [id === 'robin' ? { at: 'green', motion: 'rest', action: 'Cooling down by the green' } :
        { at: 'greenPath', motion: 'list', action: 'Writing down their time', meet: 'robin' }]
    case 'photo-finish':
      return [id === 'sam' ? { at: 'picnic', motion: 'talk', action: 'Asking Bea for a rematch', meet: 'bea' } :
        { at: 'finish', motion: 'list', action: 'Writing down both times', meet: 'sam' }]
  }
}

export function runningPace(day: Day, id: string) {
  if (!day.shift) return
  const job = day.jobs.find(j => j.paid && (j.terms?.client === id || j.terms?.companions?.includes(id)))
  if (job?.id === 'footing' || job?.id === 'switchbacks') return 3.4
  if (job?.id === 'photo-finish') return id === 'sam' ? 3.85 : 3.92
}

export const visitingJo: Activity = { at: 'waitingRoom', motion: 'letter', meet: 'jo', action: 'Reading Jo the delivery list' }
export const kitHome: Activity = { at: 'kitCabin', motion: 'letter', action: 'Reading the mail back home' }

// June can now finish both batches before the shop opens. Give her and
// Jo a regular breakfast together, leaving either woman's story days alone.
function breakfastTogether(day: Day) {
  const date = day.morning.number
  const open = day.morning.season?.town?.builds.oven?.opened
  if (!open || date < open || (date - open) % 7 > 1 || [42, 43, 49, 58].includes(date)) return false
  const busy = (id: string) => id === 'jo' || id === 'june'
  const edition = story.summer?.edition
  return !['june', 'jo'].some(id => edition?.stops[date]?.[id]?.includes('morning') ||
    edition?.routines[id]?.includes('morning') || itinerary(story, day.shift?.page ?? 0, id, 'morning', true)) &&
    !day.jobs.some(({ terms }) => terms && (party(terms).some(busy) || terms.contacts?.some(c => busy(c.person))))
}

// A passenger's onward plans belong to the journey, even when that
// journey is drawn for a new date. Keep the authored opening intact.
export function activitiesFor(day: Day, id: string, period: Period, authoredOnly = false): Activity[] | undefined {
  const { shift, morning } = day
  const book = story.summer
  if (period === 'morning' && (id === 'jo' || id === 'june') && breakfastTogether(day)) {
    return id === 'jo' ? [
      { at: 'bakerySeat', motion: 'eat', action: 'Splitting the first roll with June', seconds: 105 },
      { at: 'coffee', motion: 'serve', action: 'Serving coffee' },
    ] : [
      { at: 'bakeryTable', motion: 'eat', action: 'Sitting down to breakfast with Jo', seconds: 108 },
      { at: 'bread', motion: 'serve', action: 'Serving breakfast' },
    ]
  }
  if (shift && book?.edition && !morning.arriving && morning.number <= seasonLength) {
    if (book.edition.stops[morning.number]?.[id]?.includes(period))
      return itinerary(book, morning.number, id, period, authoredOnly)
    if (!authoredOnly && book.edition.routines[id]?.includes(period) &&
        !book.days[morning.number - 1].lives?.[id]?.[period]?.steps)
      return book.cast[id]?.routine?.[period]
  }
  return defaultActivities(day, id, period, authoredOnly)
}

export function defaultActivities(day: Day, id: string, period: Period, authoredOnly = false): Activity[] | undefined {
  const { shift, morning } = day
  if (shift && morning.number === 43 && period !== 'evening') {
    if (id === 'jo') return [{ at: 'patient', motion: 'rest', action: 'Resting her arm at Riverside' }]
    if (id === 'june') return [breadDone(day) ? visitingJo :
      { at: 'bread', motion: 'list', action: 'Checking off Jo’s bread orders' }]
    if (id === 'art') return [{ at: 'stock', motion: 'list', action: 'Counting heads for breakfast' }]
    if (id === 'sal') return [{ at: 'hospitalDoor', motion: 'look', action: 'Getting some air after the night shift' }]
    if (id === 'ruth') return [{ at: 'signal', motion: 'list', action: 'Checking the lunch orders' }]
  }
  if (shift?.alarm && morning.number === 42 && (id === 'fran' || id === 'nate'))
    return [{ at: id === 'fran' ? 'pictures' : 'library', motion: 'talk', action: 'Staying up late at the Switchback' }]
  if (shift && morning.number === 42 && id === 'ken' && !shift.alarm)
    return [{ at: 'watchRadio', motion: 'radio', action: 'Covering the lookout for Fran and Nate' }]
  // The usual path to Lou's fishing pier runs straight down the aisle.
  if (shift?.ceremony && !shift.alarm && id === 'lou' && period === 'afternoon') return [
    { at: 'rapids', motion: 'watch', action: 'Watching for kingfishers', seconds: 43 },
    { at: 'larch', motion: 'list', action: 'Recording the sightings' },
  ]
  if (!shift) return itinerary(story, morning.number, id, period, authoredOnly)
  const mill = watchStation(day, id)
  if (mill) return [{ at: mill, motion: 'look', action: id === 'ruth' ? 'Working the standpipe' :
    morning.number === 7 ? 'Running the smoke drill' : 'On the hose at Cole Timber' }]
  if (gateRepair(morning) && period !== 'evening') {
    if (id === 'art') return [{ at: 'gateHinge', motion: 'rest', action: 'Holding the gate steady' }]
    if (id === 'joy') return [{ at: 'gateLatch', motion: 'repair', action: 'Replacing the wire with a latch' }]
  }
  if (supperTonight(morning)) {
    if (id === 'fran') return [morning.season?.keepsakes?.portrait?.image
      ? { at: 'hartTable', motion: 'letter', action: 'Looking through the wedding pictures' }
      : { at: 'hartTable', motion: 'talk', action: 'Catching up with Mel' }]
    if (id === 'nate') return [{ at: 'hartKitchen', motion: 'work', action: 'Making a pot of chili' }]
    if (id === 'mel') return [{ at: 'hartSeat', motion: 'talk', action: 'Catching up with Fran' }]
  }
  // Older Day 5 saves have a walking patient who never enters Treatment.
  if (morning.number === 5 && period === 'afternoon' && day.jobs.some(j => j.terms?.type === 'woods' && j.terms.client === 'lou')) {
    if (id === 'lou') return [{ at: 'patient', motion: 'look', action: 'Waiting for Ray' }]
    if (id === 'ray') return [{ at: 'waitingRoom', motion: 'read', action: 'Comparing notes with Lou', meet: 'lou' }]
  }
  const local = otherPlans(day, id)
  if (local) return period === 'evening' ? undefined : [local]
  if (period !== 'morning') {
    const stops = visit(day, id)
    if (stops) return period === 'afternoon' ? stops : undefined
  }
  if (isVisitor(id)) return guestDay(day, id, period)
  const page = shift.page
  const repeat = (n: number) => {
    const steps = itinerary(story, n, id, period, authoredOnly)
    if (id === 'kit' && period === 'evening' && movedIn(day))
      return steps?.map(step => step.at === 'kitBed' ? kitHome : step)
    return steps
  }
  if (morning.arriving) return repeat(0)
  if (id === 'ray' || id === 'jo' || id === 'june') {
    const breakfast = day.jobs.find(j => j.id === 'two-rolls')
    if (breakfast?.terms?.eitherBank && id === 'ray' && !day.jobs.some(j => j.terms?.client === id)) {
      if (period === 'morning') return [
        { at: 'bridgeHead', motion: 'repair', action: 'Checking the hand lines', after: { mission: 'two-rolls', when: 'paid' } },
      ]
      if (breakfast.paid && period === 'afternoon')
        return [{ at: 'bridgeHead', motion: 'eat', meet: 'june', action: 'Trying the first roll' }]
      return
    }
    if (breakfast?.paid && id !== 'ray') {
      if (breakfast.breakfastBank) return // Follow the basket to the crew.
      if (breakfast.terms?.to === 'Granite crown') return repeat(4)
    }
  }
  if (page) {
    // Joy's gate call has moved to another date.
    if (page === 7 && ['sal', 'joy', 'art', 'anita'].includes(id)) return repeat(0)
    return repeat(page)
  }
  const has = (mission: string) => day.jobs.some(j => j.id === mission && !j.closed)
  if (id === 'june' && has('park-sisters')) {
    if (period === 'morning') return [{ at: 'bread', motion: 'work', action: 'Filling the bread case' }]
    if (period === 'afternoon') return [{ at: 'bakeryCase', motion: 'talk', meet: 'hana', action: 'Catching up with Hana' }]
  }
  if (id === 'robin' && has('hiking')) return repeat(9)
  if (id === 'sal' && has('rounds')) return repeat(8)
  if (id === 'sal' && has('clinic')) return repeat(9)
  if (id === 'miho' && has('survey')) return repeat(12)
  if (id === 'lou' && has('boat-out') && period !== 'morning')
    return period === 'afternoon'
      ? [{ at: 'eastJetty', motion: 'watch', action: 'Watching the first flies on the water' }]
      : [{ at: 'jettyRail', motion: 'look', action: 'One more cast before bed' }]
  if (id === 'doug') {
    if (has('crag')) return repeat(2)
    if (has('return')) return repeat(4)
    const yesterday = roster(morning.season!.seed, morning.number - 1, morning.season!.winterWeek)
    if (yesterday === 'climb' || yesterday === 'pitch' || yesterday === 'kayak') return repeat(3)
    if (morning.number === 54 || morning.number === 55)
      return [{ at: 'highCamp', motion: period === 'morning' ? 'coil' : 'camp', action: 'Waiting for the rock to dry' }]
  }
  if (id === 'fran' || id === 'nate') {
    if (has('last-watch')) {
      if (id === 'fran') return [{ at: 'greenPath', motion: 'list', meet: 'nate', action: 'Signing the last page of the fire log' }]
      if (period !== 'morning') return [{ at: 'green', motion: 'talk', meet: 'fran', action: 'Making plans for the winter' }]
    }
    if (has('watch')) return repeat(6)
    // Routine changes happen on foot. Keep Nate at the lookout whenever
    // a booking needs him on radio or Fran is out checking smoke.
    const relief = has('relief') || !has('smoke-test') && !has('provisions') && !has('field-glasses') &&
      (shift.off || (morning.number % 5 >= 3 && morning.number !== seasonLength))
    if (relief) {
      if (id === 'fran') return repeat(7)
      if (period === 'morning') return [{ at: 'hartKitchen', motion: 'pour', action: 'Making a pot of coffee' }]
      if (period === 'afternoon') return [{ at: 'hartTable', motion: 'read', action: 'Catching up with the valley paper' }]
      return [{ at: 'hartTable', motion: 'eat', action: 'Supper with Mel' }]
    }
    if (id === 'nate' && has('provisions') && period !== 'morning')
      return [{ at: 'fireMap', motion: 'eat', action: 'The red tin this time', after: { mission: 'provisions', when: 'paid' } }]
  }
  return repeat(0)
}

export function beforeHandOff(day: Day, id: string): Activity[] | undefined {
  // The original six-day page starts Fran in town. In the summer she
  // hands the tower over to Nate. Respect older saves with the town pickup.
  if (id === 'fran' && day.shift && day.jobs.some(j => j.id === 'smoke-test' && j.terms?.from === 'Fire lookout'))
    return [{ at: 'watchRadio', motion: 'radio', action: 'Keeping watch until Nate arrives' }]
  if (day.shift?.page !== 0) return
  if (day.jobs.some(j => j.terms?.hitch && j.terms.client === id))
    return id === 'art' ? [{ at: 'flock', motion: 'watch', action: 'Counting the last mob through the gate' }] :
      [{ at: 'here', motion: 'look', action: 'Watching for the helicopter' }]
  if (isVisitor(id)) {
    const lodging = visitors[id].lodging
    const job = day.jobs.find(j => j.terms?.client === id || j.terms?.companions?.includes(id))
    const local = lodging === 'sylvie' || lodging === 'robin' ? 'Town green' : 'Canyon camp'
    if (job?.terms?.from === local && job.priority !== 'rescue') return [guestrooms[lodging]]
  }
  if (id === 'nate' && day.jobs.some(j => j.id === 'last-watch' || j.id === 'relief'))
    return [{ at: 'fireMap', motion: 'list', action: 'Closing the fire log' }]
}
