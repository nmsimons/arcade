import dialogue from './dialogue.json' with { type: 'json' }
import { draw } from './summerCalendar.ts'
import { pilotName } from './pilotName.ts'
import type { Exposure } from './aerial.ts'
import type { Flight } from './flight.ts'
import type { Day } from './daybook.ts'
import type { Mission } from './story/schema.ts'
import type { Shift, Summer } from './season.ts'

// A resumed journey can still have the old meeting points, on opposite
// sides of the counter. Both the greeting and the hug need the same marks.
export function sistersAtCounter(f: Flight) {
  const a = f.staff.find(a => a.profile.id === 'hana')
  const b = f.staff.find(a => a.profile.id === 'june')
  const hana = a?.trip, june = b?.trip
  if (!a || !b || hana?.company !== 'present' || june?.company !== 'present' ||
      hana.inside?.id !== 'bakery' || june.inside !== hana.inside || hana.level !== june.level ||
      hana.path[hana.next - 1]?.meet !== 'june' || june.path[june.next - 1]?.meet !== 'hana') return
  if (Math.abs(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) - 1.16) < .2) return { hana, june }
}

// The pencil marks on Jo’s list are favors, never deliveries on the
// Dispatch account. Switch to a paid job and the trays can wait.
export const breadStops = [
  ['Town green', 'Pick up the trays from June', 'june', 'trays'],
  ['Stockyard', 'Give Art the rolls', 'art', 'earlyCrew'],
  ['Riverside', 'Give Sal the night shift’s breakfast', 'sal', 'nightShift'],
  ['Mill yard', 'Give Ruth the loaves', 'ruth', 'lastTray'],
  ['Town green', 'Return the empty trays to June', 'june', 'empties'],
] as const

export const breadDone = (day: Day) => day.shift?.bread?.stop === breadStops.length

export const meteorShower = (day: Day) => day.morning.number === 55 && !!day.shift &&
  !day.shift.skywatch && !day.shift.firstWeek?.seen.includes('wish') && day.jobs.some(j => j.id === 'star-party' && j.paid)

// Carry the facts forward, never the dialogue. The opening record of a
// shift stays immutable even when a pilot restarts halfway through a job.
export type Beach = { x: number; y: number; z: number; fetches: number }
export type Keepsakes = {
  portrait?: import('./wedding.ts').WeddingPhoto
  eddie?: import('./eddie.ts').EddieVisit
  mina?: import('./mina.ts').MinaVisit
  relay?: boolean
  lights?: boolean
  card?: boolean
  forwarding?: boolean
  hinges?: boolean
  winterList?: boolean
  calledJune?: boolean
  wish?: boolean
  ink?: boolean
  beach?: Beach
  breakfasts?: number
  breakfastBank?: 'north' | 'south'
  roll?: boolean
  bread?: true
  walkIn?: number
  roadLift?: boolean
  birthday?: Exposure
  glasses?: boolean
  mapCorrection?: boolean
  power?: boolean
  motor?: boolean
  timber?: boolean
  bridge?: boolean
  lookout?: boolean
  wedding?: boolean
  fernView?: boolean
  shears?: boolean
  reported?: number
  marker?: boolean
  survey?: 'channel' | 'crossing'
}

export function collectKeepsakes(day: Day): Keepsakes {
  const keepsakes = { ...day.morning.season?.keepsakes }
  const date = day.morning.number
  // Only a missed outward flight changes the pickup story. Clear the
  // arrangement after the return so a later climb starts afresh.
  if (date === 4 || date === 23 || date === 56) delete keepsakes.walkIn
  if (date === 53) delete keepsakes.roadLift
  const portrait = day.shift?.ceremony?.photo
  if (date === 20 && day.shift?.firstWeek?.answered.includes('hinges')) keepsakes.hinges = true
  if (date === 42 && day.shift?.firstWeek?.answered.includes('bakery')) keepsakes.calledJune = true
  if (date === 43) delete keepsakes.calledJune
  if (date === 48 && day.shift?.firstWeek?.answered.includes('winterList')) keepsakes.winterList = true
  if (date === 55 && day.shift?.firstWeek?.answered.includes('wish')) keepsakes.wish = true
  if (date === 56) delete keepsakes.wish
  if (breadDone(day)) keepsakes.bread = true
  if (portrait?.image) keepsakes.portrait = portrait
  if (day.shift?.eddie) keepsakes.eddie = day.shift.eddie
  if (day.shift?.mina) keepsakes.mina = day.shift.mina
  if (day.shift?.beach) keepsakes.beach = day.shift.beach
  for (const j of day.jobs) {
    if (j.closed === 'declined' || j.closed === 'cancelled') {
      if (j.id === 'crag' && (date === 2 || date === 21 || date === 52)) keepsakes.walkIn = date
      if (j.id === 'quiet-water' && date === 52) keepsakes.roadLift = true
    }
    if (!j.paid) continue
    if (date === 4 && j.id === 'two-rolls' && day.shift?.firstWeek?.answered.includes('name')) keepsakes.card = true
    if (date === 11 && j.id === 'registered' && day.shift?.firstWeek?.answered.includes('mail')) keepsakes.forwarding = true
    if (date === 41 && j.id === 'relay') keepsakes.lights = true
    if (j.id === 'two-rolls') {
      keepsakes.breakfasts = (keepsakes.breakfasts ?? 0) + 1
      if (j.breakfastBank) keepsakes.breakfastBank = j.breakfastBank
      if (day.morning.number === 58) keepsakes.roll = true
    }
    if (j.id === 'relay') keepsakes.relay = true
    if (j.id === 'field-glasses') keepsakes.glasses = true
    if (j.id === 'one-star' && day.morning.number === 24) keepsakes.mapCorrection = true
    if (j.id === 'provisions') keepsakes.lookout = true
    if (j.id === 'flowers') keepsakes.wedding = true
    if (j.id === 'shears') keepsakes.shears = true
    if (j.id === 'long-lens' && day.morning.number === 45) keepsakes.timber = true
    if (j.id === 'fern-book' && day.shift?.fernView) keepsakes.fernView = true
    if (j.terms?.lift === 'return') keepsakes.motor = true
    else if (j.id === 'generator') keepsakes.power = true
    if (j.terms?.lift === 'deck') keepsakes.bridge = true
    if (j.terms?.line === 'marker') keepsakes.marker = true
    if (j.terms?.pass === 'birthday' && day.shift?.birthday?.image) {
      const { id, score, at, image } = day.shift.birthday
      keepsakes.birthday = { id, score, at, image }
    }
    if (j.terms?.pass === 'crossing' || j.terms?.pass === 'channel') keepsakes.survey = j.terms.pass
  }
  if (day.morning.number === 33 && day.shift?.reported !== undefined) keepsakes.reported = day.shift.reported
  else delete keepsakes.reported
  return keepsakes
}

// At the desk the clock is stopped. Each reply turns one more line of
// the conversation over, without blocking either choice or the drive.
type Answer = { text: string; then?: string; call?: 'Mina' | 'Ruth' }
export function winterTalk({ final, winter, winterReplies = 0 }: Shift) {
  if (!final || winter?.arrived) return
  const race = final.keepsakes?.mina === 'race' || final.keepsakes?.mina === 'pinned'
  const answers: Answer[] = !winter ? [{ text: dialogue.winter.sheet, then: dialogue.winter.invitation }] :
    winter.choice === 'north' ? [
      { text: dialogue.winter.room, then: dialogue.winter.june },
      { text: race ? dialogue.winter.water : 'Leave June open. I want to be back here when they open the lookout.' },
    ] : [
      { text: dialogue.winter.newGuy, then: dialogue.winter.howLong },
      { text: dialogue.winter.minutes, then: dialogue.winter.staying },
      { text: dialogue.winter.meant },
    ]
  if (winter?.choice === 'stay') {
    if (race) answers.push({ call: 'Mina', text: dialogue.winter.pen, then: dialogue.winter.listen })
    else if (final.cabin?.stage === 'home') answers.push({ call: 'Ruth', text: 'How much firewood do you go through in a winter?' })
  }
  return { speaker: winter ? 'Eddie' : 'Kit', first: winter ? dialogue.winter.closed : dialogue.winter.mail,
    spoken: answers.slice(0, winterReplies), next: answers[winterReplies] }
}

// Kit tucks a couple of notes into the closing account. They can turn
// up even if the helicopter goes back to Dispatch. Keep these separate
// from the statements and don't assume an outing was flown on schedule.
export function summerLetters(final: Summer) {
  const m = final.keepsakes
  if (!m) return []
  const letters: { from: string; text: string }[] = []
  if (m.birthday?.image) letters.push({ from: 'Sylvie', text: 'Dad put our picture up in the shed. He points out the bit he poured to everyone who comes in.' })
  if (m.mina === 'race' || m.mina === 'pinned') letters.push({ from: 'Mina', text: 'Robin painted a sign for your water stop. We left a space for your name. Pepper’s is dry already.' })
  if (m.bridge) letters.push({ from: 'Nell', text: dialogue.summer.crossing })
  if (m.fernView) letters.push({ from: 'Ines', text: 'Pressed the fern between pages 14 and 15. I drew the view from my window in the margin.' })
  if (m.bread) letters.push({ from: 'June', text: 'Jo pinned your list above the oven. First time anybody got all five trays back from the mill.' })
  else if (m.roll) letters.push({ from: 'June', text: 'Jo still gets three rolls out every morning. Come by before the butter melts.' })
  if (m.survey) letters.push({ from: 'Owen', text: 'I went over our pencil line in ink. Kept the other map, mind you.' })
  if (m.marker) letters.push({ from: 'Ken', text: 'That broken orange shell makes a fine dish for the little nuts and washers.' })
  if (m.motor) letters.push({ from: 'Ray', text: 'Got the old motor running. You could hear Vera laugh all the way up the haul road.' })
  if (m.wedding) letters.push({ from: 'Lena', text: 'I pressed my boutonniere in a book at the Switchback. Val says it’s the best bookmark in the place.' })
  if (m.lookout) letters.push({ from: 'Fran', text: 'Nate washed both lunch tins. Took him all summer to work out which was his.' })
  if (letters.length <= 2) return letters
  // Save a place beside the photograph for the person who took it.
  const first = m.birthday ? 0 : final.seed % letters.length
  if (m.bread) {
    const june = letters.findIndex(l => l.from === 'June')
    return [letters[first === june ? (first + 1) % letters.length : first], letters[june]]
  }
  return [letters[first], letters[(first + 1 + Math.floor(final.seed / letters.length) % (letters.length - 1)) % letters.length]]
}

function breakfast(t: Mission, count: number, date: number) {
  if (!count) return
  if (date === 58) {
    t.title = 'One for ' + pilotName
    t.request = 'Jo and June want one last look at the canyon before the show. They’ve packed a third roll this time. There’s a name on the bag.'
    t.arrival = 'Leaving breakfast for ' + pilotName
    t.plan = 'Writing a name on a paper bag'
    return
  }
  if (count === 1) {
    t.title = 'The bridge from above'
    t.sights = ['North bank']
    t.request = 'June walked down by the river last time. She wants to show Jo the footbridge from the air. Take them over North bank on the way up.'
    t.arrival = 'Tracing the walk back with a finger'
  } else if (count % 2 === 0) {
    t.title = 'Down for breakfast'
    t.to = 'North bank'
    t.eitherBank = true
    t.request = 'Jo has breakfast for the trail crew on North bank. Show her and June Box Canyon. Land in the big clearing there if June can take the basket across the bridge, or set them down on North bank. Same fare.'
    t.arrival = 'Taking breakfast to the trail crew'
  } else {
    t.title = 'The long way up'
    t.sights = ['North bank', 'Box Canyon']
    t.request = 'Jo says she knows the way up now. Follow the river past the bridge, then give June a look at the south wall on the way to Granite crown.'
    t.arrival = 'Checking the trail back to camp'
  }
}

// These are summer-only variations. Keep authored levels and saved
// itineraries intact. Apply route changes before quoting the fare.
export function summerStory(s: Summer, date: number, id: string, t: Mission) {
  const past = s.keepsakes
  if (date === 4 && id === 'filters') {
    t.request = 'Pick up the water filters at the Freight depot. Bring the carton to Mel in the Logging camp mess hall.'
    t.briefs = t.briefs?.map(b => b.after === 'generator' ? {
      ...b, request: 'The kettle’s boiling again, but there’s gravel in the tea. ' + t.request,
    } : b)
  }
  if ((id === 'footing' || id === 'switchbacks') && date === 22)
    t.request += past?.mina
      ? ' Mina’s packed an extra roll for Pepper this time.'
      : ` Mina left a note for Jason. “${dialogue.summer.breakfast}”`
  if (id === 'return' && past?.walkIn === date - 2) {
    t.request = 'Doug bought a lighter rope for the walk in, then packed a second lunch. Pick him up beside the descent trail on Granite crown and take him to Canyon camp.'
  }
  if (date === 56 && id === 'last-step' && past?.walkIn === 52) {
    t.request = 'Doug walked in, climbed the whole wall and turned his right ankle on the first step down. Land on the snow shelf. Look for his blue jacket east of the trail and fly him to Sal at Riverside.'
  }
  if (id === 'two-rolls') {
    breakfast(t, past?.breakfasts ?? 0, date)
    if (date === 58 && past?.bread) t.request += ' There’s a note from June folded under the string.'
    if (t.sights?.length === 2 && past?.breakfastBank)
      t.request = (past.breakfastBank === 'south' ? 'June made it across the bridge with the basket. The butter didn’t. ' :
        'Jo says the crew got their rolls hot when you landed on North bank. ') +
        'Show them both sides of the river on the way up to Granite crown.'
  }
  if (date === 43 && id === 'wedding-boat' && past?.wedding) {
    t.request = 'The boutonnieres you brought made it through the night. Lena and Gus are wearing them to the reception. Fly them from Canyon camp over Lake shore, then down to South cove.'
  }
  if (date === 3 && id === 'tour') {
    t.pass = 'birthday'
    t.request = 'Sylvie’s dad helped build the dam. Fly her and Robin over the fire tower, then give Sylvie a view of the spillway through her side window. She’ll take the birthday photo.'
    t.arrival = 'Showing Robin the birthday picture'
  }
  if (id === 'negatives') t.pass = 'ridge'
  if (id === 'plant-press' && past?.fernView) {
    t.request = 'Ines found the fern beside the pool she spotted from the air. She’s outside the bathhouse and wants the window seat again. Land by the springs or walk down from the station and invite her to climb back with you.'
    t.arrival = 'Drawing the valley from memory'
  }
  if (date === 18 && id === 'smoke-test') {
    t.request = 'Pick up Fran at the lookout. She wants to show you the pale steam from the tall stack at Cole Timber. One slow pass over Mill yard, then home to Town green.'
  }
  if (date === 54 && id === 'smoke-test') {
    t.pass = 'smoke'
    t.title = 'The wrong smoke'
    t.request = 'Fran knows the pale steam from the mill stack. There’s a second plume today. Take her over Mill yard, hover and mark where the darker smoke starts. Check the lookout on your way home.'
  }
  if (date === 24 && id === 'one-star') {
    // He called from the north end of the bridge. The walk to the
    // old pickup at Canyon camp took longer than the flight back.
    t.from = 'North bank'
    t.request = 'Doug’s still at the bridge. Martin marked that climb with one star. Doug’s circled it in red. Take him from North bank to Town green for a word with Martin.'
  }
  if (id === 'first-map') {
    t.pass = 'channel'
    t.request = (past?.mapCorrection ? 'Martin found a much older map looking up Doug’s correction. ' : 'Owen’s map predates the dam. ') +
      'Follow the old river from the spillway. Hover at South cove and pick out the two stone piers of the old crossing. Fly over Lake shore on your way back to town.'
  }
  if (id === 'new-map') {
    t.pass = 'crossing'
    t.request = (past?.mapCorrection ? 'Owen has Doug’s red circle on one map and a whole extra bridge on the other. ' : 'Owen has two maps of the canyon. ') +
      'Follow the river from Box Canyon. Hover at North bank and find the two stone piers of the old crossing. Check South muster on the way back to town.'
  }
  if (date === 24 && id === 'ledge' && past?.glasses) {
    t.request = 'Nate picked out Robin through the binoculars you brought up. First ledge above the bridge, twisted ankle. Climb from North bank, rope down together and fly Robin to Riverside.'
    t.clue = 'Nate · First ledge above the bridge'
  }
  if ((date === 29 && id === 'generator') || id === 'return-motor') {
    t.lift = 'return'
    t.title = 'The empty hook'
    t.from = 'Logging camp'
    t.to = 'Mill yard'
    t.request = (date === 29 && past?.power ? 'The spare you brought is humming along. ' : '') +
      'Ray’s drained the old generator. Look for the red tag at the east edge of Logging camp. Sling it back to the marked circle at Mill yard.'
  }
  if (date === 29 && id === 'generator')
    t.request += ' Eddie can hook it up from the ground. Set auto-hover 7–10 m above the tag or rappel down yourself.'
  if (date === 34 && id === 'missing-marker' && past?.reported !== undefined) {
    t.request = 'You found the gap on span ' + (1 + Math.floor(past.reported / 3)) +
      '. Ken has the spare ready at Dam works. Collect him, line his platform up with the gap, then bring him home.'
  }
  // Let a different question change the flight itself, without a second
  // truck run or an empty flight back to collect another passenger.
  if (date === 25 && id === 'banks' && draw(s.seed, date, 10, 2)) {
    t.sights = ['Box Canyon', 'North bank']
    t.request = 'Nell’s looking for an eddy where the water runs upstream. Follow the canyon to the bridge and come back to camp.'
  }
  if (date === 59 && id === 'last-song') {
    const dam = draw(s.seed, date, 10, 2)
    t.sights = [dam ? 'Dam works' : 'Box Canyon', 'Fire lookout']
    t.request = 'Mae and Pip have one more verse to write. Show them ' + (dam ? 'the spillway' : 'the canyon') +
      ' and give Nate a pass over the lookout before the show in town.'
  }
  if (date === 45 && id === 'long-lens') {
    const bridge = draw(s.seed, date, 10, 2)
    if (bridge) t.sights = ['Box Canyon', 'Logging camp', 'Mill yard']
    t.request = (past?.power ? 'Ray’s been cutting since you brought the spare. ' : '') +
      'Tom’s following one batch of timber. Start at ' + (bridge ? 'the bridge in Box Canyon' : 'the lookout') +
      ', then show him the blue ends on the logs at camp and the matching stack at the mill.'
  }
  if (date === 46 && id === 'ledge') {
    t.request = (past?.timber ? 'Tom went back for one last timber photo and slipped. ' : 'Tom slipped photographing the bridge. ') +
      'Doug reports an ochre jacket on the first ledge. North bank is tight. Box Canyon has room but it’s a long walk over the bridge. Rope down with Tom and fly him to Riverside.'
  }
  if (date === 47 && id === 'boots') {
    t.request = 'Pat’s gone the long way round since the bridge went out. One boot’s lost its sole. Pick him up below the switchbacks at Fox ridge and take him to Canyon camp.'
  }
  if (date === 52 && id === 'quiet-water' && past?.survey === 'crossing')
    t.request = 'Zed has seen Owen’s pencil mark. Give him a look at the current near the old crossing on North bank before you drop him at camp.'
  if (date === 52 && id === 'quiet-water' && past?.survey === 'channel') {
    t.title = 'The drowned road'
    t.sights = ['South cove']
    t.to = 'Lake shore'
    t.request = 'Zed wants to paddle the drowned road. Show him the piers you found with Owen at South cove, then drop him by the boats at Lake shore.'
    t.arrival = 'Looking for the kayaks at the pier'
  }
  if (date === 53 && id === 'paddle-back' && past?.survey === 'channel') {
    t.from = 'South cove'
    t.request = 'Zed found both stone piers. He’s left the kayak by the cabin at South cove. Take him back to Town green to dry out.'
  }
  if (date === 53 && id === 'paddle-back' && past?.roadLift) {
    t.request = past.survey === 'channel'
      ? 'Zed caught a lift with the paddlers. He paddled right between the old piers. Pick him up by the cabin at South cove and take him back to Town green.'
      : 'Zed rode in with the kayaks. He’s paddled all the way to Dam works. Look for wet footprints by the valve house. Take him back to Town green.'
  }
  if (date === 55 && id === 'hot-connection' && past?.marker) {
    t.request = 'Ken checked your orange ball. Still there. The scan also showed a hot clamp. He’s isolated the circuit. Pick him up at Dam works. Hold his platform in the ring for six seconds, then fly him back.'
  }
  if (date === 57 && id === 'old-mill' && past?.motor) {
    t.request = 'Vera got the old generator you slung back running again. Land at Lost Timber so she can check the ticket office ledger for her first shift at Cole Timber. Pick her up again and fly slowly over Mill yard on the way home.'
  }
  if (date === 60 && id === 'last-watch' && past?.lookout) {
    t.request = 'Nate has signed the last page and washed out both lunch tins. He even remembers which one is his. Bring him down to Fran on Town green.'
  }
}
