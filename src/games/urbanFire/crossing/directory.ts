import {
  places,
  shopDetails,
  homeTypes,
  routines,
  desks,
  tradeRoutes,
  sections,
  fleet,
  paint,
  carHistory,
  roadNames,
} from './townHistory.ts'
import { districtAt, level, type Structure } from './region.ts'
import type { Operation } from './operation'
import type { Vector2, Wall } from '../types'
import { distance } from '../navigation.ts'
import { flats, houses, shops } from './town.ts'

type Group =
  | 'Landmarks'
  | 'High street'
  | 'Homes'
  | 'Workplaces'
  | 'Vehicles'
  | 'Parking'
  | 'County'
  | 'Streets'
  | 'Operation'
export type Entry = {
  group: Group
  title: string
  type: string
  since: number
  hours: string
  story: string
  people: string[]
  links: { label: string; entry: Entry }[]
  point: Vector2
  width: number
  height: number
  angle: number
  address?: string
  district: string
}
const center = (b: Wall) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 })
function record(
  b: Wall,
  group: Group,
  title: string,
  type: string,
  since: number,
  hours: string,
  story: string,
): Entry {
  const point = center(b)
  return {
    group,
    title,
    type,
    since,
    hours,
    story,
    people: [],
    links: [],
    point,
    width: b.width,
    height: b.height,
    angle: b.angle ?? 0,
    district: String(districtAt(point)),
  }
}
function link(a: Entry, label: string, entry: Entry) {
  a.links.push({ label, entry })
}
const first =
  'Nell Arlo Inez Ellis Joan Emil Sam Ruth Iris Ada Tomas Finn Clare Lee Nadia Asha Joel Leo Rose Theo Lina Paul Eva Daniel May Lou Jane Felix Noor Wesley Mia Raj Elio Carla Alex Otis Fay Peter Una Lucy Hugh James Omar June Adaeze Leon Maren Kit Hanna Eliza'.split(
    ' ',
  )
const last =
  'Vega Cooper Lau Cole Grant Ellis Costa Shah Ward Holt Kerr Rossi Reed Lin Hart Ortega Finch Blair Bishop Brown Stein Chen Shaw Bell Costaño Taylor Williams Kelly Price Malik Wong Flores Ruiz Anders Gibbs Ortiz Lewis Hall Rowe Bennett Singh Moretti Cruz West Dean Brooks Wood Park Moss'.split(
    ' ',
  )
function person(n: number) {
  return { first: first[(n * 17) % first.length], last: last[(n * 11) % last.length] }
}
function name(n: number) {
  const p = person(n)
  return p.first + ' ' + p.last
}

const label = (b: Structure) => b.design ?? b.kind
const isHome = (b: Structure) => b.kind === 'house' || b.kind === 'apartments'
function connectTrade(jobs: Entry[]) {
  const names = new Set<string>()
  for (const [i, e] of jobs.entries()) {
    if (names.has(e.title)) e.title = person(i).first + ' ' + e.title
    names.add(e.title)
  }
  for (const e of jobs) {
    const route = tradeRoutes[e.type]
    if (!route) continue
    const destination = nearest(jobs, (other) => (other.type === route[0] ? distance(e.point, other.point) : Infinity))
    if (!destination) continue
    e.story += ' ' + route[1] + ' ' + destination.title + '.'
    link(e, 'Trade route', destination)
  }
}
const choose = <T>(list: readonly T[], i: number) => list[i % list.length]
const shopKind = (d: string) => shops.find((k) => k === d)
function premises(b: Structure, i: number, serial: number) {
  const type = label(b)
  const [trade, role, year, hours, story] = places[type]
  const shop = shopKind(type)
  const key = shop || ['garage', 'barn', 'mill', 'workshop', 'warehouse', 'office', 'utility', 'comms'].includes(type)
  const desk = type === 'office' ? choose(desks, serial) : undefined
  const specialty = desk
    ? desk[0]
    : type === 'warehouse'
      ? choose(['Cold Stores', 'Packing Shed', 'Bonded Stores', 'Goods Depot'], serial)
      : trade
  const title = key
    ? person(i).last + ' ' + specialty
    : type === 'base'
      ? trade + ' · ' + choose(sections, serial)
      : type === 'crane'
        ? trade + ' ' + (serial + 1)
        : trade
  const entry = record(
    b,
    shop ? 'High street' : key || type === 'base' || type === 'crane' ? 'Workplaces' : 'Landmarks',
    title,
    type === 'gas' ? 'Gas station' : type === 'pub' ? 'Public house' : type === 'schoolHall' ? 'School hall' : type,
    year + (key ? (i * 13) % 32 : 0),
    hours,
    (desk?.[2] ?? story) + (shop ? ' ' + choose(shopDetails[shop], serial) : ''),
  )
  entry.people.push((desk?.[1] ?? role) + ' · ' + name(i))
  return entry
}

function nearest<T>(items: T[], score: (item: T) => number) {
  let best: T | undefined,
    low = Infinity
  for (const item of items) {
    const d = score(item)
    if (d < low) {
      best = item
      low = d
    }
  }
  return best
}

type Resident = { id: number; home: Entry; work?: Entry }

function transport(s: Operation, places: Entry[], residents: Resident[]) {
  const drivers = new Set(residents)
  const nearby = (p: Vector2) => nearest(places, (e) => distance(e.point, p))!
  const parking = s.region.parking.map((b, i) => {
    const host = nearby(center(b))
    const free = [...b.row].filter((code) => code === '.').length
    const lot = record(
      b,
      'Parking',
      host.title + ' · P' + (i + 1),
      b.row.length > 4 ? 'Public car park' : 'Parking bays',
      Math.max(1960 + (i % 28), host.since),
      'Open access · 24 hours',
      `Laid out for ${host.title}. ${b.row.length} marked spaces, ${free} vacant when the evacuation began.`,
    )
    lot.people.push('County parking service · ' + name(700 + Math.floor(i / 10)))
    link(lot, 'Nearest door', host)
    return lot
  })
  const vehicles = s.traffic.models.map(({ model, index, body }) => {
    const origin = center(model)
    const kind = model.kind
    const fleetVehicle = fleet[kind]
    const wreck = kind === 'wreck'
    const title = fleetVehicle?.[0] ?? (wreck ? 'Burned car' : choose(paint, index) + ' saloon')
    const car = record(
      model,
      'Vehicles',
      title + ' · SR ' + (100 + index),
      kind,
      1999 + ((index * 7) % 23),
      fleetVehicle ? 'On duty · Rostered shifts' : wreck ? 'Written off' : 'Private vehicle',
      fleetVehicle?.[2] ??
        (wreck ? 'Left behind in the first barrage. The owner got out on foot.' : choose(carHistory, index)),
    )
    // Location follows a shunted vehicle. Ownership and the original bay do not.
    car.point = { ...body.pos }
    car.angle = body.angle + Math.PI / 2
    car.district = String(districtAt(car.point))
    if (!fleetVehicle || kind === 'ambulance') {
      const lot = inspect(parking, origin)
      link(car, 'Original bay', lot)
      link(lot, 'Parked here', car)
    }
    if (fleetVehicle) {
      car.people.push(fleetVehicle[1] + ' · ' + name(800 + index))
      const depot =
        kind === 'ambulance'
          ? nearest(places, (e) => (['hospital', 'clinic'].includes(e.type) ? distance(e.point, origin) : Infinity))
          : nearby(origin)
      if (depot) link(car, kind === 'ambulance' ? 'Station' : 'Nearest door', depot)
    } else {
      // Assign one car per driver. A customer can park away from both
      // addresses, but the destination must still be next to the bay.
      const driver = nearest([...drivers], (r) => {
        const walk = Math.min(distance(r.home.point, origin), r.work ? distance(r.work.point, origin) : Infinity)
        // Prefer a local with a job here, or a resident who still needs
        // a destination, over an implausible cross-county visitor.
        return walk < 230 ? walk : 230 + walk * (r.work ? 1 : 0.25)
      })
      if (driver) {
        drivers.delete(driver)
        const home = distance(driver.home.point, origin)
        const job = driver.work ? distance(driver.work.point, origin) : Infinity
        const dest = nearby(origin)
        const visiting = Math.min(home, job) >= 230
        const purpose = visiting ? 'Visiting ' + dest.title : home < job ? 'Home parking' : 'Work parking'
        car.people.push(name(driver.id) + ' · ' + purpose)
        if (!wreck)
          car.story += visiting
            ? ' ' + person(driver.id).first + ' left it here on the way to ' + dest.title + '.'
            : job <= home
              ? ' ' + person(driver.id).first + ' parked here for a shift at ' + driver.work!.title + '.'
              : ' ' + person(driver.id).first + ' usually leaves it here overnight.'
        link(car, 'Home', driver.home)
        link(driver.home, name(driver.id), car)
        if (driver.work) {
          link(car, 'Work', driver.work)
          link(driver.work, 'Staff vehicle', car)
        }
        if (visiting) link(car, 'Destination', dest)
      } else car.people.push('Visiting driver · ' + name(1300 + index))
    }
    return car
  })
  for (const bus of s.traffic.buses) {
    const i = bus.index
    const coach = record(
      { x: bus.pos.x - 31, y: bus.pos.y - 12, width: 62, height: 24, angle: bus.angle },
      'Vehicles',
      'Hospital coach ' + (i + 1),
      'Evacuation bus',
      2014 + i,
      'Emergency service',
      i
        ? 'The usual school run is suspended. The rear seats now carry ward supplies.'
        : 'Normally runs the early ferry connection. Today the ward nurses are taking the front seats.',
    )
    coach.people.push('Driver · ' + name(1200 + i))
    const hospital = places.find((e) => e.type === 'hospital')
    if (hospital) link(coach, 'Departure', hospital)
    vehicles.push(coach)
  }
  return [...parking, ...vehicles]
}

function patrols(s: Operation) {
  function unit(
    actor: { pos: Vector2; angle: number },
    width: number,
    height: number,
    title: string,
    type: string,
    crew: string,
    story: string,
  ) {
    const entry = record(
      { x: actor.pos.x - width / 2, y: actor.pos.y - height / 2, width, height, angle: actor.angle },
      'Operation',
      title,
      type,
      2026,
      'Evacuation day',
      story,
    )
    entry.people.push(crew)
    return entry
  }
  const units = [
    unit(
      s.jeep,
      38,
      24,
      'Camp Larch escort',
      'Jeep',
      'Driver · You',
      'The motor pool stripped out the rear seats for ammunition. The buses are counting on this jeep to clear the road to the ferry.',
    ),
  ]
  for (const tank of s.tanks) {
    if (tank.state !== 'active') continue
    const title = tank.scout ? 'Scout' : 'Heavy tank'
    units.push(
      unit(
        tank,
        tank.scout ? 40 : 55,
        tank.scout ? 29 : 40,
        title + ' ' + (tank.id + 1),
        'Patrol',
        'Commander · ' + name(1450 + tank.id),
        tank.scout
          ? 'Sent ahead of the column to catch traffic on the side streets. The yellow stripes identify it from the air.'
          : 'Assigned to block the evacuation route. Its gunner watches the direction of travel and leads moving targets.',
      ),
    )
  }
  for (const h of s.helicopters)
    if (h.state === 'active')
      units.push(
        unit(
          h,
          64,
          42,
          'Signal flight',
          'Gunship',
          'Pilot · Avi Stone',
          'The relay on Signal Hill keeps this crew in contact with the ground patrols.',
        ),
      )
  return units
}

function county(s: Operation) {
  const entries: Entry[] = []
  function site(
    x: number,
    y: number,
    width: number,
    height: number,
    title: string,
    since: number,
    keeper: string,
    story: string,
    hours = 'Public access',
  ) {
    const item = record(
      { x: x - width / 2, y: y - height / 2, width, height },
      'County',
      title,
      'South River County',
      since,
      hours,
      story,
    )
    item.people.push(keeper)
    entries.push(item)
  }
  site(
    4800,
    3300,
    9600,
    400,
    'South River',
    1892,
    'Navigation board · Ruth Salt',
    'The lock survey set the official channel. Barges follow it east to the sea.',
    'Navigation channel',
  )
  site(
    8865,
    5602,
    570,
    76,
    'Meridian ramp',
    1964,
    'Deckhand · Ash Rice',
    'The ramp carries the first outbound traffic of the morning onto the ferry.',
    'Daily 05–23',
  )
  site(
    9026,
    4775,
    28,
    2380,
    'Port Meridian quay',
    1960,
    'Harbormaster · Earl Field',
    'Deep water alongside the sea wall lets freighters unload directly into the rail yards.',
    'Port staff only',
  )
  for (const [i, x] of [...new Set(level.railway.sidings.map((track) => track.x))].entries()) {
    const h = level.height - level.railway.head
    site(
      x,
      level.railway.head + h / 2,
      36,
      h,
      'Freight siding ' + (i + 1),
      1935 + i,
      'Shunter · ' + name(1600 + i),
      'The sidings hold wagons clear of the road crossings during the dock shift.',
      'Rail staff only',
    )
  }
  for (const b of s.region.branches) {
    const p = center(b)
    site(
      p.x,
      p.y,
      b.width,
      b.height,
      'Port branch',
      1935,
      'Rail crew · Mae White',
      'The branch brings wagons down from the sorting yard to the wharf.',
      'Rail staff only',
    )
    entries.at(-1)!.angle = b.angle
  }
  site(
    1200,
    3300,
    52,
    400,
    'West Locks',
    1892,
    'Lock keeper · Hugh Tate',
    'The narrow maintenance deck kept the lock crew out of the barge traffic. Only light vehicles fit.',
  )
  site(
    4200,
    3300,
    118,
    400,
    'Central Bridge',
    1927,
    'Bridge crew · Len Fox',
    'The steel span replaced a chain ferry. The last rivet went in on the day the Arms opened.',
  )
  site(
    7700,
    3300,
    110,
    400,
    'East Bridge',
    1975,
    'Duty engineer · Joan Hartley',
    'Built for the port trucks. The barrier controls are on the south side.',
    'Controlled access',
  )
  site(
    9200,
    5600,
    180,
    480,
    'Meridian Ferry',
    1964,
    'Captain · Mina Voss',
    'The morning commuter boat is holding its ramp down for both hospital buses.',
    'Daily 05–23',
  )
  site(
    7700,
    3960,
    82,
    82,
    'Motor House',
    1975,
    'Duty engineer · Joan Hartley',
    'The remote cutoff here releases the barrier on East Bridge.',
    'Restricted access',
  )
  const [x, y, r] = level.helipad
  site(
    x,
    y,
    2 * r,
    2 * r,
    'Camp Larch helipad',
    1979,
    'Ground crew · Sid Ray',
    'Flood rescue crews chose this clearing for the unobstructed approach along Main Street.',
    'Emergency flights',
  )
  for (const [i, [x, y, w, h]] of level.orchards.entries())
    site(
      x + w / 2,
      y + h / 2,
      w,
      h,
      choose(['Pear', 'Apple', 'Plum', 'Cherry'], i) + ' orchard ' + (i + 1),
      1940 + i * 2,
      'Grower · ' + name(1700 + i),
      'The co-operative packs the best fruit for export. Windfalls go to the market press.',
      'Harvest · Dawn to dusk',
    )
  for (const [i, [x, y, w, h]] of level.ponds.entries())
    site(
      x,
      y,
      w * 2,
      h * 2,
      choose(['Terrace Pond', 'Lock Mere', 'Signal Pool', 'Mill Pond'], i),
      1904 + i * 9,
      'Water board · ' + name(1750 + i),
      'An old borrow pit, flooded and kept as a dry-season water reserve.',
      'Banks open in daylight',
    )
  for (const [i, b] of s.region.blocks.entries()) {
    const p = center(b)
    if (b.kind === 'container')
      site(
        p.x,
        p.y,
        b.width,
        b.height,
        'Freight box ' + i,
        2012 + (i % 10),
        'Port clerk · ' + name(1800 + Math.floor(i / 20)),
        choose(
          [
            'Machine parts for the mills.',
            'Empty orchard crates returning inland.',
            'Dry goods waiting for customs clearance.',
          ],
          i,
        ),
        'Bonded yard',
      )
    if (b.kind === 'pine')
      site(
        p.x,
        p.y,
        b.width,
        b.height,
        'Windbreak pine',
        1956 + Math.floor(p.x / 800) + Math.floor(p.y / 600),
        'County forester · ' + name(1900 + Math.floor(p.x / 900)),
        'Planted in belts to protect the roads and crop rows from coastal winds.',
        'County woodland',
      )
  }
  for (const [x, y, w, h, title] of [
    [4790, 1550, 165, 203, 'Old printworks'],
    [3710, 1810, 74, 82, 'Civic laundry'],
    [4735, 1825, 290, 110, 'East depot'],
    [4740, 2290, 310, 126, 'Tram shed'],
    [3393, 2583, 70, 220, 'West workshops'],
    [2390, 2060, 154, 130, 'Market stores'],
  ] as const)
    site(
      x,
      y,
      w,
      h,
      title,
      1914 + (entries.length % 24),
      'Survey crew · ' + name(2000 + entries.length),
      'Shell damage exposed the inner partitions. The county closed the site pending a structural survey.',
      'Closed · Unsafe',
    )
  for (const [x, y, r] of s.region.terrain.shells)
    site(
      x,
      y,
      r * 2,
      r * 2,
      'Shell crater',
      2026,
      'Road crew · Eve Singh',
      'The bombardment tore out the roadbed here. The lip is higher than the surrounding ground.',
      'Awaiting repairs',
    )
  for (const [x, y, w, h] of s.region.terrain.rubble)
    site(
      x,
      y,
      w * 2,
      h * 2,
      'Masonry debris',
      2026,
      'Road crew · Eve Singh',
      'Loose stone from the bombardment has yet to be cleared.',
      'Awaiting clearance',
    )
  for (const [x, y, w, h] of s.region.terrain.rough)
    site(
      x,
      y,
      w * 2,
      h * 2,
      'Broken ground',
      2026,
      'Road crew · Eve Singh',
      'Heavy vehicles have churned up the surface here.',
      'Unsurfaced',
    )
  return entries
}

export function directory(s: Operation) {
  const blocks = s.region.blocks
  const workplaces = blocks.filter((b) => places[label(b)]).filter((b) => b.design !== 'hospital' || b.width > b.height)
  const counters = new Map<string, number>()
  const jobs = workplaces.map((b, i) => {
    const n = counters.get(label(b)) ?? 0
    counters.set(label(b), n + 1)
    return premises(b, i, n)
  })
  const hospital = jobs.find((e) => e.type === 'hospital')
  const wing = blocks.find((b) => b.design === 'hospital' && b.height > b.width)
  if (hospital && wing) hospital.height = wing.height
  const homes = blocks.filter(isHome).map((b, i) => {
    const [type, year, story] = homeTypes[label(b)]
    const e = record(b, 'Homes', 'Residence ' + (i + 1), type, year + ((i * 7) % 17), 'Private residence', story)
    return { e, units: b.kind === 'apartments' ? 3 : b.design === 'duplex' ? 2 : 1 }
  })
  const residents: Resident[] = []
  // Fill every dwelling before allocating the upstairs flats. Prefer work
  // on the same bank, within a short walk, and never fill a post twice.
  const vacant = new Set(jobs)
  for (let floor = 0; floor < 3; floor++)
    for (const { e: home, units } of homes) {
      if (floor >= units) continue
      const work = nearest(
        [...vacant],
        (e) =>
          distance(home.point, e.point) +
          (home.point.y < level.river.north !== e.point.y < level.river.north ? 4000 : 0),
      )
      if (work) vacant.delete(work)
      const id = work ? jobs.indexOf(work) : residents.length
      const occupant = name(id)
      if (!floor) {
        home.story += ' ' + person(id).first + ' ' + choose(routines, id) + '.'
      }
      home.people.push(
        (units > 1 ? 'Unit ' + (floor + 1) + ' · ' : '') +
          occupant +
          (work ? '' : choose([' · Retired', ' · Home tailor', ' · Music tutor', ' · Bookbinder'], id)),
      )
      if (work) {
        link(home, occupant, work)
        link(work, 'Home', home)
      }
      residents.push({ id, home, work })
    }
  connectTrade(jobs)
  const highlights = ['hospital', 'school', 'School hall', 'Public house', 'Gas station', ...shops, 'clinic']
  const ordered = highlights.flatMap((type) => jobs.filter((e) => e.type === type).slice(0, 1))
  const school = ordered.find((e) => e.type === 'school'),
    hall = ordered.find((e) => e.type === 'School hall')
  if (school && hall) {
    link(school, 'Next door', hall)
    link(hall, 'Next door', school)
  }
  const namedHomes = [...houses, ...flats].flatMap((d) =>
    homes
      .filter((h) => h.e.type === homeTypes[d][0])
      .slice(0, 1)
      .map((h) => h.e),
  )
  const buildings = [...new Set([...ordered, ...jobs, ...namedHomes, ...homes.map((h) => h.e)])]
  const roads = streets(s, buildings)
  return [...buildings, ...transport(s, buildings, residents), ...county(s), ...roads, ...patrols(s)]
}

// Work in the same oriented footprint as the physics and renderer. Vehicles
// occupy their parking lots, so select the smaller object on an exact hit.
export function inspect(entries: Entry[], p: Vector2) {
  return nearest(entries, (e) => {
    const dx = p.x - e.point.x,
      dy = p.y - e.point.y
    const cos = Math.cos(e.angle),
      sin = Math.sin(e.angle)
    const x = Math.abs(dx * cos + dy * sin) - e.width / 2
    const y = Math.abs(dy * cos - dx * sin) - e.height / 2
    // Military and civilian vehicles can come to rest on a marked
    // patch of terrain, or cross a roof in the case of a helicopter.
    const priority = e.group === 'Operation' || e.group === 'Vehicles' ? 0 : 1
    return Math.hypot(Math.max(0, x), Math.max(0, y)) + priority * 0.001 + e.width * e.height * 1e-7
  })!
}

function streets(s: Operation, buildings: Entry[]) {
  const { roads, lines, dirtLines, streetIds, blocks, doors } = s.region
  const entries = roads.map((b, i) => {
    const id = streetIds.get(lines[i]) ?? i
    const dirt = dirtLines.has(lines[i])
    const title = roadNames.get(id) ?? 'County road ' + (id + 1)
    const major = lines[i][4] >= 90
    const number = [...title].reduce((a, c) => a + c.charCodeAt(0), 0)
    const entry = record(
      b,
      'Streets',
      title,
      dirt ? 'Dirt road' : major ? 'Arterial road' : 'Local road',
      (dirt ? 1880 : major ? 1905 : 1910) + (number % 36),
      'Public right of way',
      dirt
        ? 'The county grades this lane after the spring rains. Growers share the cost of gravel.'
        : major
          ? 'The county widened the carriageway to carry through traffic alongside the local buses.'
          : 'The original footpaths became raised sidewalks when the town laid drains and paved the road.',
    )
    entry.people.push('Road crew · ' + name(1550 + (number % 20)))
    return entry
  })
  // Use the end of the actual path at the curb. A building's center
  // can be much closer to the road behind it than to the front door.
  const parcels = blocks.filter((b) => !['container', 'pine', 'crane', 'ruin', 'bayWall'].includes(b.kind))
  const sides = new Map<string, { e: Entry; street: string; odd: boolean; order: number }[]>()
  for (const [i, d] of doors.entries()) {
    const p = center(parcels[i])
    const e = buildings.find((e) => e.point.x === p.x && e.point.y === p.y)
    if (!e || (parcels[i].design === 'hospital' && parcels[i].width < parcels[i].height)) continue
    const dx = -Math.sin(d.angle),
      dy = Math.cos(d.angle)
    const curb = { x: d.x + dx * (d.run + 1), y: d.y + dy * (d.run + 1) }
    const street = inspect(entries, curb)
    const odd = Math.abs(dx) > Math.abs(dy) ? dx > 0 : dy > 0
    const key = street.title + odd
    const row = sides.get(key) ?? []
    row.push({ e, street: street.title, odd, order: Math.abs(dx) > Math.abs(dy) ? d.y : d.x })
    sides.set(key, row)
  }
  for (const row of sides.values()) {
    row.sort((a, b) => a.order - b.order)
    row.forEach(({ e, street, odd }, i) => {
      e.address = i * 2 + (odd ? 1 : 2) + ' ' + street
      if (e.group === 'Homes') e.title = e.address
    })
  }
  return entries
}
