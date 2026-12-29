import dialogue from './gameDialogue.ts'
import { excursions, transfers } from './touristWork.ts'
import { dispatchNotes, recurringJob } from './summerDispatch.ts'
import { summerStory } from './summerStories.ts'
import { story } from './story/book.ts'
import { dayMissions, isRescue, type Call, type Mission } from './story/schema.ts'
import { price } from './story/rates.ts'
import { recommend } from './guestFlights.ts'
import { communitySchedule } from './communitySchedule.ts'
import { reputation } from './reputation.ts'
import { jobSites } from './jobs.ts'
import { seasonLength, type Plan, type Summer } from './season.ts'
import type { Booking } from './daybook.ts'
import { draw, restDates, roster, rounds, supperDay, type OwnerJob, type Round } from './summerCalendar.ts'

const outings = new Set(['crag', 'tour', 'two-rolls', 'field-notes', 'north-traverse', 'hiking', 'one-star', 'visiting', 'postcards', 'picnic'])
const daysOff = [
  ['A slow morning', 'Kit has the radio. Take Pepper down to the river, try a few photos or sleep in.'],
  ['Gone fishing', 'The crew are fishing at the lake. Leave the engine cold if you like.'],
  ['Sunday papers', 'Evie left a paper at the cabin. No passengers, no freight and no one on call.'],
  ['The long way home', 'No roster today. There’s a road to the timber country and a tennis ball by the door.'],
  ['Picnic weather', 'A clear board for once. The valley is yours until you turn in.'],
  ['Between shifts', 'Even the lookout crew have relief. Take a walk or a flight just for yourself.'],
  ['Still water', 'Bo says the lake looks like a sheet of glass. You have the whole day free.'],
  ['A last lazy morning', 'The last break of the summer. One more game of fetch before the crews pack up.'],
]
const parts = ['starter relay', 'fuel filter', 'drive belt', 'landing light']
const hydro = {
  type: 'ride', client: 'ken', from: 'Dam works', to: 'Dam works', helicopter: true, side: 1,
  waitingPose: 'watch', arrivalPose: 'read',
} as const
const lineDuties: Record<string, Mission> = {
  'line-patrol': {
    ...hydro, line: 'patrol', title: 'Line Patrol', plan: 'Checking the tower register', arrival: 'Filing the patrol sheet',
    request: 'Take Ken from Dam works along the high line toward the tunnel. Hold alongside each of the seven pylons while he inspects the fittings. Look for three orange balls on each span. Bring him back to the works.',
  },
  'missing-marker': {
    ...hydro, line: 'marker', title: 'Missing Marker', plan: 'Packing a spare marker ball', arrival: 'Logging the new marker',
    request: 'One orange ball came down in the storm. Fly solo and count three per span. Use auto-hover above the wires to inspect and report the gap. Pick up Ken at Dam works. Hold steady for four seconds while he fits the spare, then bring him home.',
  },
  'hot-connection': {
    ...hydro, line: 'connection', title: 'Hot Connection', plan: 'Checking the platform harness', arrival: 'Signing off the new clamp',
    request: 'A thermal scan found a hot clamp. Ken has the circuit isolated. Collect him at Dam works. Center Ken’s platform in the ring beside the pylon and hold steady for six seconds while he changes the clamp. Fly him back to the works.',
  },
}
const views = [
  ['Fire lookout', 'Dam works'], ['Box Canyon', 'North bank'], ['Lake shore', 'South cove'],
  ['Logging camp', 'Fox ridge'], ['Canyon camp', 'Fire lookout'], ['Spruce hollow', 'Lake shore'],
]

const withRoute = (source: string, changes: Partial<Mission>): Mission => {
  const { type, side, client, from, to, plan, arrival, title } = story.missions[source]
  return { type, side, client, from, to, plan, arrival, title, request: '', ...changes }
}

function variations(s: Summer, date: number): Record<string, Mission> {
  const sights = views[draw(s.seed, date, 9, views.length)]
  return {
    'washout': {
      type: 'sling', title: 'The washout', client: 'ray', from: 'Mill yard', to: 'North bank', lift: 'deck',
      request: 'Four meters of the footbridge went downriver. Ray has two strapped bundles of new decking at Mill yard. Sling them as one load to the marked clearing on North bank. The crew can fit them overnight.',
    },
    'postcards': withRoute('tour', {
      title: s.prints >= 2 ? 'The postcard route' : 'A table by the window',
      client: 'jo', companions: ['june'], sights,
      request: (s.prints >= 2 ? 'Jo saw one of your shots in Evie’s window. ' : '') +
        'Take Jo and June from Town green over ' + sights.join(' and ') + '. Come back to the green.',
    }),
    'picnic': withRoute('tour', {
      title: 'The picnic basket', client: 'val', companions: ['lou'], sights: ['Spruce hollow', 'Fox ridge'],
      request: 'A birthday surprise for Lou. Take them both from Town green over the orange tents and Fox ridge, then home for cake.',
    }),
    'boat-out': withRoute('registered', {
      title: 'Before the hatch', client: 'lou', from: 'Canyon camp', to: 'Lake shore',
      plan: 'Tying a fly', arrival: 'Watching for trout',
      request: 'Lou has two days with a borrowed boat. Pick him up at Canyon camp, fly to Lake shore and collect him tomorrow.',
    }),
    'boat-home': withRoute('shore', {
      title: 'One that got away',
      request: 'Lou has returned the boat. Bring him home from Lake shore to Canyon camp. Ask about the big one.',
    }),
    'gauge-home': withRoute('survey', {
      title: 'In the blue book', from: 'Lake shore', to: 'Dam works',
      plan: 'Checking the marks on the jetty', arrival: 'Entering the lake level',
      request: 'The measuring staff at Lake shore has a fresh mark. Take Miho and the blue book back to Dam works.',
    }),
    provisions: {
      ...story.missions['field-glasses'], title: 'Lunch for two', from: 'Riverside',
      contacts: [{ person: 'kit', role: 'sender' }, { person: 'nate', role: 'receiver' }],
      request: 'The red tin is Nate’s. The yellow one is Fran’s. Pick up the sandwiches and water in the yellow case at Dispatch and leave it at the foot of the lookout ladder.',
    },
    'last-watch': withRoute('relief', {
      title: 'The last watch', plan: 'Closing the fire log', arrival: 'Handing over the last page',
      request: 'Nate has signed the last page. Bring him, the logbook and both lunch tins from Fire lookout to Town green. Fran is waiting.',
    }),
  }
}

const calls = Object.fromEntries(story.days.flatMap(d => (d.calls ?? []).map(c => [c.id, c])))

// A rider waiting at the far end of another booking. These requests
// never appear on the morning board or hold up an empty trip home.
function spareSeat(s: Summer, date: number): { after: string; terms: Mission } | undefined {
  if (date === 31 && s.keepsakes?.shears) return {
    after: 'shears',
    terms: {
      type: 'ride', hitch: true, title: 'If you’re going my way', client: 'art', side: -1,
      from: 'South muster', to: 'Town green', plan: 'Closing the yards', arrival: 'Walking over to Pike Hardware',
      request: 'Art here. Joy’s got her sharp blades. Can I ride into town with the dull set? I can wait for the wool truck.',
    },
  }
  if (date === 35) return {
    after: 'bell-cabin',
    terms: {
      type: 'ride', hitch: true, title: 'One seat going spare', client: 'anita', side: -1,
      from: 'South cove', to: 'Riverside', plan: 'Leaving the cabin to the cousins', arrival: 'Heading in for the late shift',
      request: `It’s Anita. Thanks for bringing my cousins up. ${dialogue.dispatch.spareSeat}`,
    },
  }
}

// Two calls at the same terrain needn't mean the same accident. Keep
// the responders, any following fare and the clues on the same sheet.
function incident(s: Summer, date: number, slot: ReturnType<typeof roster>): Record<string, Mission> | undefined {
  const owner = date > seasonLength && draw(s.seed, date, 315, 2)
  if (date === 11) return {
    'last-step': withRoute('last-step', {
      title: 'The survey peg', client: 'martin', injury: { kind: 'leg', side: -1 },
      plan: 'Waving from the survey peg', arrival: 'Having a left ankle checked',
      contacts: [{ role: 'caller', person: 'doug' }], clue: 'Green jacket east of the trail',
      request: 'Doug heard a shout from Granite crown. Martin turned his left ankle checking the summit trail for his map. Look east of the trail for a green jacket and take him to Sal at Riverside.',
    }),
  }
  if (date === 42 || (owner && slot === 'pier-night')) return {
    pier: withRoute('pier', {
      title: 'The last boat', client: 'jo', injury: { kind: 'arm', side: -1 },
      contacts: [{ role: 'caller', person: 'lucia' }], clue: 'A wave from the far end',
      request: `${dialogue.dispatch.lastBoat} Follow the pier north from the tents. Sal is waiting at Riverside.`,
    }),
  }
  if (date === 50 || (owner && slot === 5)) return {
    lost: withRoute('lost', {
      type: 'woods', from: 'Logging camp', title: 'A broken fence', client: 'willa', clue: 'White hat',
      plan: 'Listening for a whistle', arrival: 'Checking in with Sal',
      contacts: [{ role: 'caller', person: 'ray' }, { role: 'witness', person: 'art' }],
      request: 'Willa went after a calf. Ray found her pack northeast of Logging camp. Listen for two whistles. Walk them out together, then take Willa to Riverside for a check.',
    }),
    'field-notes': withRoute('field-notes', {
      title: 'The fence line', plan: 'Marking the break on the map', arrival: 'Showing Willa the short way round',
      contacts: [{ role: 'receiver', person: 'willa' }],
      request: 'Ray found the gap. Pick him up outside the mess at Logging camp and fly to Riverside so he can show Willa where the cattle got through.',
    }),
  }
  if (date === 38 || (owner && slot === 'gate-night')) return {
    gate: withRoute('gate', {
      title: 'Loose stock', client: 'art', injury: { kind: 'arm', side: 1 },
      contacts: [{ role: 'caller', person: 'joy' }], clue: 'Right arm in a sling',
      arrival: 'Having his arm checked',
      request: 'Joy has the stock penned up. Art hurt his right arm bringing the last ewe in. Meet him on the east side of South muster and take him to Sal at Riverside.',
    }),
  }
  if (date === 46) return {
    ledge: withRoute('ledge', {
      title: 'A lens on the ledge', client: 'tom', injury: { kind: 'leg', side: -1 },
      contacts: [{ role: 'caller', person: 'doug' }], clue: 'Ochre jacket on the first ledge',
      request: 'Tom slipped trying to get a shot of the bridge. Doug can see his ochre jacket on the first ledge. You can hoist him right off the ledge or climb from North bank and rope down together. Take him to Riverside.',
    }),
    'one-star': withRoute('one-star', {
      title: 'The camera bag', plan: 'Checking the camera bag', arrival: 'Looking for the hotel',
      request: 'Doug found Tom’s camera bag at the foot of the wall. He’s taking it back to the Switchback for him.',
    }),
  }
  if (owner && slot === 10) return {
    ledge: withRoute('ledge', {
      title: 'The old trail', client: 'june', injury: { kind: 'leg', side: -1 },
      contacts: [{ role: 'caller', person: 'doug' }], clue: 'Teal jacket on the first ledge',
      request: 'June took the old trail above the bridge and hurt her left leg. Doug can see her on the first ledge. Use the hoist or climb from North bank and rope down together. Take her to Riverside.',
    }),
    'one-star': withRoute('one-star', {
      title: 'A new edition', arrival: 'Crossing out the old trail',
      request: 'Doug has marked the old trail on his copy of Martin’s map. Take him from Canyon camp to Town green before Martin sells another one.',
    }),
  }
  if (date === 54 || (owner && slot === 'cove-night')) return {
    cove: withRoute('cove', {
      title: 'A light at the cabin', client: 'val', injury: { kind: 'head' },
      contacts: [{ role: 'caller', person: 'sylvie' }], clue: 'By the cabin path',
      request: 'Sylvie calling from South cove. Val slipped on the steps and hit his head. Look by the cabin southeast of the clearing. Walk slowly or carry him, then fly him to Sal at Riverside.',
    }),
  }
}

const rescues: Record<string, Mission> = {
  'orange-cross': {
    type: 'sar', title: 'The orange cross', client: 'ray', from: 'North woods', to: 'Riverside',
    side: 1, injury: { kind: 'leg', side: -1 }, contacts: [{ role: 'caller', person: 'mel' }],
    plan: 'Waving beside the orange cross', arrival: 'Getting his ankle strapped',
    clue: 'Orange cross in a clearing',
    completion: 'Cut those strips off my old vest. Knew they’d come in handy.',
    request: 'Ray went to mark a stand west of Fox ridge. He radioed about a bad ankle before we lost him. Sweep the North woods below 75 m. Look for a cross made from two strips of orange fabric. Land beside him or use the hoist, then fly him to Sal at Riverside.',
  },
  'two-flashes': {
    type: 'sar', title: 'Two flashes in the trees', client: 'paz', from: 'Southeast woods', to: 'Riverside',
    side: 1, injury: { kind: 'arm', side: 1 }, contacts: [{ role: 'caller', person: 'art' }],
    plan: 'Listening for the helicopter', arrival: 'Getting a sling for her arm',
    clue: 'Two flashes from a pocket torch',
    completion: 'I could hear the blades long before I saw that light.',
    request: 'Paz went to check a broken irrigation line east of South muster. She’s hurt her arm and lost the trail. Sweep the Southeast woods with your searchlight. She’ll flash twice when the beam reaches her. Land nearby or hoist her out and fly her to Sal at Riverside.',
  },
  'old-workings': {
    type: 'mine', client: 'sam', title: 'The Old Workings', from: 'Box Canyon', to: 'Riverside',
    side: 1, plan: 'Keeping weight off his ankle', arrival: 'Having his ankle checked',
    injury: { kind: 'leg', side: 1 }, contacts: [{ role: 'caller', person: 'bea' }],
    request: `${dialogue.dispatch.underground} Leave the chopper hovering over the chimney, rappel down and hoist him out. Sal’s waiting at Riverside.`,
  },
}

export function defaultPlan(s: Summer, date: number): Plan {
  const firstTuesday = date === seasonLength + 1 && s.winterWeek
  const slot = roster(s.seed, date, s.winterWeek)
  if (slot === 'rest') {
    if (date === 51 && s.cabin?.stage === 'home' && s.cabin.swing) return {
      page: 0, off: true, title: 'Picnic weather', jobs: [],
      note: 'Ruth · ' + dialogue.incidental.ruthCoffee,
    }
    if (s.winterWeek && date === supperDay) return {
      page: 0, off: true, title: 'A place at the table', jobs: [],
      note: 'Fran · ' + dialogue.incidental.franDinner,
    }
    // Allow a quiet weekend after the gate is fixed. Don't send Joy
    // straight back to the hospital, or draw the same day off twice.
    if (s.winterWeek && date === seasonLength + 7) return {
      page: 0, off: true, title: 'Monday off', jobs: [],
      note: 'The regular schedule starts tomorrow.',
    }
    const winterBreak = s.winterWeek && ({ 2: 1, 5: 3, 6: 6 } as Record<number, number>)[date - seasonLength]
    const [title, note] = daysOff[date <= seasonLength ? restDates.indexOf(date) :
      winterBreak ?? draw(s.seed, date, 3, daysOff.length - 1)]
    return { page: 0, off: true, title, note, jobs: [] }
  }
  const night = date === 57 || typeof slot === 'string' && slot.endsWith('-night')
  const change = incident(s, date, slot)
  const page = typeof slot === 'number' && !change ? slot : 0
  const source = typeof slot === 'number' ? story.days[slot - 1] : undefined
  const ids = source ? [...source.jobs, ...(source.calls ?? []).map(c => c.id)].filter(id => !(slot === 7 && id === 'gate')) :
    slot === 'parts' ? [date === 14 ? 'two-rolls' : date === 48 ? 'plant-press' : 'registered'] :
    slot === 'gate-night' ? [date === 17 ? 'home-train' : 'tour', 'gate'] :
    slot === 'pier-night' ? [date === 42 ? 'flowers' : 'bolts', 'pier'] :
    slot === 'cove-night' ? ['smoke-test', 'cove'] : [...rounds[slot as Round]]
  // The first winter week has its own errands. Keep returning passengers
  // and their promised rides together on the summer calendar.
  if (firstTuesday) ids.splice(0, ids.length, 'registered')
  if (s.winterWeek && date === seasonLength + 4) ids.splice(0, ids.length, 'shears')
  if (date === 26) ids.push('orange-cross')
  if (date === 57) ids.push('two-flashes')
  if (date === 37) ids.splice(0, ids.length, 'old-workings', 'relief')
  if (date === 52) ids.push('washout')
  const charter = s.owned && s.charter?.date === date ? s.charter.id : undefined
  if (charter) ids.push(charter)
  const seat = spareSeat(s, date)
  if (seat) ids.push('ride-home')
  const alternatives = variations(s, date)
  // Winds from other routes overlap the high line. Schedule platform
  // work on still days so even a neighbouring fare leaves the air calm.
  const calmDay = ids.some(id => id === 'missing-marker' || id === 'hot-connection')
  const part = slot === 'parts' ? parts[date > seasonLength ? draw(s.seed, date, 96, parts.length) : date === 14 ? 0 : 2] : undefined
  const jobs = ids.map((id, i) => {
    const original = id === 'ride-home' ? seat!.terms : id === 'return-motor' ? story.missions.generator :
      rescues[id] ?? change?.[id] ?? lineDuties[id] ?? excursions[id] ?? transfers[id] ?? alternatives[id] ?? story.missions[id]
    const rescue = isRescue(original.type)
    const overnight = rescue && night
    const old: Call | undefined = id === 'old-workings' || id === 'orange-cross' ? { id, when: 'check-in' } :
      id === 'ride-home' ? { id, when: 'completed', after: seat!.after } : date === 56 && id === 'last-step'
      ? { id, when: 'completed', after: 'star-home' } : calls[id]
    const call = old && !overnight && (page || ('after' in old && ids.includes(old.after)) || rescue) ? old : undefined
    const terms = { ...original }
    if (overnight && (id === 'pier' || id === 'cove')) terms.request += ' Sweep your light over the ' +
      (id === 'pier' ? 'end of the pier' : 'cabin path') + ' and watch for two flashes.'
    if (date > 10 && !rescue) {
      const wind = draw(s.seed, date, 40 + i, 10)
      terms.weather = calmDay || terms.hitch || terms.line === 'patrol' || wind < 5 ? 'calm' : wind < 9 ? 'breeze' : 'windy'
      if (id === 'tour') {
        terms.sights = views[draw(s.seed, date, 11, views.length)]
        terms.title = date > 40 && date <= seasonLength ? 'One last look' : 'From the air'
        terms.request = 'Sylvie and Robin want another flight from Town green. Slow down over ' + terms.sights.join(' and ') + ', then return.'
      }
      if (id === 'smoke-test' && ids.includes('watch')) {
        terms.from = 'Fire lookout'
        terms.title = date === seasonLength - 1 ? 'Before the last watch' : 'On the way home'
        terms.plan = 'Handing over the fire log'
        terms.sights = ['Mill yard']
        terms.request = 'Fran has handed the watch to Nate. Collect her below the tower, fly slowly over the mill so she can check the smoke, then take her to Town green.'
      }
      if (id === 'survey')
        terms.request = 'Miho needs a night at the lake to compare two readings. Take her from Dam works to Lake shore and bring her back tomorrow.'
      if (id === 'crag' && (slot === 'climb' || slot === 'pitch' || slot === 'kayak')) {
        delete terms.briefs
        terms.title = 'The long pitch'
        terms.request = date === 52
          ? 'Doug’s allowing four days for the climb. He’ll radio from the top when he’s ready to come down.'
          : 'Doug’s brought enough rope for the long pitch. He’ll need a lift down from Granite crown in a couple of days.'
      }
      if (id === 'generator') {
        terms.title = 'A fresh generator'
        terms.request = 'The mill has a spare generator ready for the camp. Hook it at Mill yard and set it down inside the marked circle at Logging camp.'
      }
    }
    if (date === 6 && id === 'smoke-test') {
      terms.from = 'Fire lookout'
      terms.plan = 'Handing over to Nate'
      terms.sights = ['Mill yard']
      terms.request = 'Fran’s waiting below the lookout. Give her a look at the smoke by the mill on the way back to Town green.'
    }
    if (date === 7 && id === 'relief') {
      terms.type = 'tour'
      terms.pass = 'smoke'
      terms.sights = ['Mill yard']
      terms.title = 'The smoke drill'
      terms.request = 'Collect Nate at Fire lookout. Auto-hover over Mill yard and mark the base of Ray’s practice plume. Then take Nate back to Town green.'
    }
    recurringJob(terms, id, date)
    summerStory(s, date, id, terms)
    if (id === 'bell-home') terms.waitingPose = 'pour'
    if (firstTuesday && id === 'registered') {
      terms.title = 'Tuesday mail'
      terms.waitingPose = 'pour'
      terms.request = 'Evie’s got a registered letter for the cottages. Take her from Riverside to Lake shore. She’s bringing the coffee.'
    }
    if (s.winterWeek && date === seasonLength + 4 && id === 'shears') {
      terms.title = 'One hand'
      terms.request = 'Joy ordered a latch you can open with one hand. Pick up her red toolbox at Pike Hardware and bring it to the shearing shed at South muster.'
    }
    return quoteBooking(id, terms, call, overnight, charter === id)
  })
  const duty = jobs.find(j => j.terms.line)?.terms
  const title = firstTuesday ? 'Tuesday mail' : duty?.title ?? (part ? 'A morning with Bo' : date === seasonLength ? 'The last watch' :
    change && !night ? Object.values(change)[0].title : source?.title ?? jobs[0].terms.title)
  const note = firstTuesday ? 'Kit · ' + (charter ?
    dialogue.incidental.kitCharterMail : dialogue.dispatch.mail) :
    part ? `I’ll need that ${part} before you can fly. Take the SUV down to the depot. Pick up the yellow case at Receiving.` :
    date === seasonLength ? 'Bring Nate down before the snow sets in. I’ll have the books ready tonight. Save a few minutes for me.' :
    date === 1 ? 'The valley has one helicopter. Work the summer and it can be yours. Bo pays an extra $100 for a check flight if you fly him home from the dam.' :
    date === 12 ? 'Two lunch tins for the lookout. Nate’s is red. I wrote it on both lids this time.' :
    !charter && duty?.line === 'patrol' ? 'Ken has line duty today. You can pick him up where you drop Miho off.' :
    !charter && duty?.line === 'marker' ? (s.keepsakes?.reported !== undefined ?
      'Ken checked your report. The circuit is isolated and he’s ready at the works.' :
      'Ken found an orange shell on the riverbank. Check the high line between the works and the tunnel.') :
    !charter && duty?.line === 'connection' ? 'Hydro needs a steady hand on the high line. Ken has the work platform ready.' :
    date === 21 ? 'Doug’s packing for two nights on the wall. Val’s expecting two runners at the Switchback.' :
    date === 31 ? (s.keepsakes?.birthday ? 'Sylvie’s back. She left something for you on the low table in the Switchback lounge.' :
      'Sylvie’s back for a few nights. She and Val have plans to go down to the cove.') :
    date === 33 ? `Ken · ${dialogue.dispatch.westLine}` :
    date === 37 ? 'Bea called from Box Canyon. The shelf by the last climbing wall is tight. The main clearing gives you more room.' :
    date === 47 ? 'Tom’s last photo shows the split plank. The river took out the middle of the footbridge overnight. Use the clearings on either bank.' :
    date === 52 ? 'The bridge crew are on North bank. Ray’s timber is ready for the lift.' :
    date === 53 && s.keepsakes?.bridge ? 'Nell was first across the new boards this morning. She took her fishing rod.' :
    date === 45 && s.keepsakes?.portrait ? 'Evie put the wedding photo on the low table in the Switchback lounge.' :
    date === 41 ? 'There’s a wedding at Canyon camp. Val’s run out of chairs.' :
    date === 49 ? 'Hana’s asked us to keep her visit quiet. Don’t tell June.' :
    date === 58 ? 'Val’s booked the Quinns for tomorrow night. Bring your dancing shoes.' :
    date === 59 && s.keepsakes?.roll ? 'June · ' + dialogue.incidental.juneButter :
    charter ? 'Kit · ' + (duty ? dialogue.incidental.kitHydro : dialogue.incidental.kitSling) :
    date === 36 || date === 59 ? dispatchNotes[date] :
    ids.includes('watch') && ids.includes('smoke-test') ? 'Fly Nate up with fresh supplies. Fran will call for a lift down as soon as he takes over.' :
    date === 7 ? dispatchNotes[date] :
    slot === 'relief' ? 'Fran went up on foot. Nate is ready to trade his binoculars for a hot meal.' :
    s.postcard && (slot === 'print' || s.postcard.day === date - 1)
      ? 'Evie left your best postcard on the low table in the Switchback Hotel lounge.' :
    dispatchNotes[date] ?? (page && source?.note || jobs[0].terms.request)
  return { page, title, note, jobs, ...(part && { part }), ...(night && { clock: ['01:42', '02:16', '03:08'][draw(s.seed, date, 70, 3)] }) }
}

export function charterName(id: OwnerJob) {
  return id === 'generator' ? 'Ray · Lift to camp' : id === 'return-motor' ? 'Ray · Lift to mill' : 'Ken · ' + lineDuties[id].title
}


function quoteBooking(id: string, terms: Mission, call?: Call, overnight = false, chartered = false) {
  const q = price(terms, jobSites(), !!call || overnight, id)
  const outing = terms.hitch || chartered || outings.has(id) || !!excursions[id]
  const holiday = q.holiday
  const priority: Booking['priority'] = isRescue(terms.type) ? 'rescue' : outing ? 'outing' : 'duty'
  return {
    id, terms, priority, agreed: q.fare, ...(holiday && { holiday }), ...(call && { call }),
    ...(overnight && { overnight }), offer: call || overnight ? 'standby' as const : 'board' as const,
  }
}

// Only replace authored fields. An edit to a title must leave weather,
// follow-ups, alternate routes and accepted charters in the pilot’s hands.
export function summerPlan(s: Summer, date: number, book = story.summer): Plan {
  const plan = authoredPlan(s, date, book)
  const score = reputation(s)
  if (score >= 8) plan.jobs = plan.jobs.map(j => typeof j === 'string' ? j : recommend(j, score))
  communitySchedule(s, date, plan, () => authoredPlan(s, date + 1, book))
  return plan
}

function authoredPlan(s: Summer, date: number, book?: typeof story.summer): Plan {
  const plan = defaultPlan(s, date)
  const day = book?.days[date - 1]
  const edits = book?.edition
  if (!book || !edits || !day) return plan
  if (edits.titles.includes(date)) plan.title = day.title
  if (edits.notes.includes(date)) plan.note = day.note
  const original = (id: string) => edits.originals[id] ?? id
  const booked = new Map(plan.jobs.flatMap(j => typeof j === 'string' ? [] : [[j.id, j] as const]))
  const pinned = edits.schedules.includes(date)
  const keys = dayMissions(day)
  const byId = new Map(keys.map(k => [original(k), k]))
  for (const [key, option] of Object.entries(edits.alternatives))
    if (option.date === date && !byId.has(original(key))) byId.set(original(key), key)
  const roster = pinned ? keys.map(original) : [...booked.keys()]
  if (pinned) {
    for (const [id, row] of booked) {
      if (roster.includes(id)) continue
      if (s.charter?.date === date && s.charter.id === id ||
          date === 31 && row.terms?.hitch && row.call && 'after' in row.call && roster.includes(row.call.after)) roster.push(id)
    }
  }
  plan.jobs = roster.map(id => {
    const key = byId.get(id)
    const old = booked.get(id)
    if (!key) return old!
    const fields = edits.fields[key]
    if (!pinned && !fields) return old!
    const template = book.missions[key]
    const sameBooking = old && edits.dates[key] === date && !fields?.includes('type')
    const terms = { ...(sameBooking ? old.terms : template) } as Mission
    if (sameBooking) for (const field of fields ?? []) {
      if (template[field] === undefined) delete terms[field]
      else Object.assign(terms, { [field]: template[field] })
    }
    if (terms.eitherBank && terms.to !== 'North bank') delete terms.eitherBank
    const trigger = day.calls?.find(c => c.id === key) ?? (terms.hitch ? old?.call : undefined)
    const call = !pinned ? old?.call : trigger && { ...trigger, id,
      ...('after' in trigger && { after: original(trigger.after) }) }
    return quoteBooking(id, terms, call, edits.nights[date] === key && isRescue(terms.type) && !call, s.charter?.id === id && s.charter.date === date)
  })
  if (!plan.jobs.some(j => typeof j !== 'string' && j.overnight)) delete plan.clock
  else plan.clock ??= '02:16'
  if (plan.jobs.length) delete plan.off
  else plan.off = true
  return plan
}
