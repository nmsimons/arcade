import { searchContact, searchRadius, sweeping } from './backcountry.ts'
import { cabinPad, turnoff } from './district.ts'
import { opened } from './community.ts'
import { flightPath, passBearing, timberBends } from './timberRoute.ts'
import { springPickup } from './timberTrips.ts'
import { springMeadow, station, stationMeadow } from './lostTimber.ts'
import { tunnel } from './blackwood.ts'
import type { Booking } from './daybook.ts'
import type { Flight } from './flight.ts'
import { tower } from './gym.ts'
import { chimneyHover } from './mine.ts'
import { jobRoute, jobSite, jobSites, jobVia, order, rescueCrossing } from './jobs.ts'
import type { Region, Site } from './region.ts'
import { boundary, mapCenter, mapRadius } from './relief.ts'
import { riversideChart } from './riversideChart.ts'
import { pencilledRoute } from './oldCrossings.ts'
import { collectionPoints, handoffs } from './story/schema.ts'
import type { WorkingFlight } from './workingDay.ts'
import { pinColors, trackedJobs, type Objectives } from './trackedJobs.ts'
import { highLine, lineBend, lineSite, searching } from './lineSurvey.ts'

type Point = { x: number; y: number }
type Place = Point & { name: string }
type Box = Point & { w: number; h: number }
type Chart = Box & { sites: Site[]; region?: Region; target?: Site; via?: Site; gate?: number; routes?: Objectives }

const ink = '#0b1a19', cream = '#fff2ce', mint = '#83f3d2', gold = '#ffc256'
const landmarks = ['Riverside', 'Town green', 'Dam works', 'Lake shore', 'Freight depot', 'Tunnel']
const secondary = ['Fire lookout', 'Logging camp', 'Box Canyon', station.name]

// Fit Martin's insert below the route key. On a short screen keep the
// whole survey and the pencil marks. The full print is also in Blackwood.
let approach: HTMLImageElement | undefined
function mapInsert(c: CanvasRenderingContext2D, width: number, height: number, uri?: string) {
  c.save()
  c.fillStyle = '#f5e7c7'
  c.fillRect(0, 0, width, height)
  let x = 12
  if (uri && typeof Image !== 'undefined') {
    if (approach?.src !== uri) {
      approach = new Image()
      approach.src = uri
    }
    if (approach.naturalWidth) {
      const w = (height - 12) * 1.5
      c.drawImage(approach, 6, 6, w, height - 12)
      x += w
    }
  }
  c.textAlign = 'left'
  const room = width - x - 10
  c.fillStyle = '#9e361a'
  c.font = 'bold 12px system-ui, sans-serif'
  c.fillText('PIKE HARDWARE  /  NORTH BANK', x, height / 2 - 17, room)
  c.fillStyle = '#15362c'
  c.font = '600 13px system-ui, sans-serif'
  c.fillText('Steep climb beyond the bridge.', x, height / 2, room)
  c.fillText('Wider landing at Box Canyon.', x, height / 2 + 17, room)
  c.restore()
}

function detail(job: Booking, name: string, index: number, current: boolean) {
  const task = order(job)
  if (task.kind === 'sling') return index ? 'Release over the circle' :
    job.terms?.lift === 'timber' ? 'Hook the timber' : job.terms?.lift === 'deck' ? 'Hook the decking' : 'Hook the generator'
  if (task.kind === 'freight') {
    const addresses: Record<string, string> = index ? handoffs : collectionPoints
    return addresses[name]?.split(' · ')[1] ?? (index ? 'Deliver' : 'Collect')
  }
  if (task.call) return index ? 'Medical center' : task.call === 'sar' && job.rescue?.found ? 'Located' : 'Search area'
  if (job.terms?.line) {
    if (name === task.from) return index || job.aboard ? 'Return' : 'Pick up Ken'
    return searching(job) ? 'Check three positions' : job.terms.line === 'patrol' ? 'Inspect' : 'Hold position'
  }
  if (index === 1 && job.terms?.stopover) return job.visits && current ? 'Pick up Vera' : 'Visit ticket office'
  if (springPickup(job)) {
    if (name === stationMeadow.name) return 'Hike to bathhouse'
    if (name === springMeadow.name) return 'Meet Ines here'
  }
  if (index && task.eitherBank && job.visits) return current ? 'Drop off' : 'Other landing'
  if (index && index <= (task.sights?.length ?? 0)) return 'Slow pass'
  return index ? 'Drop off' : 'Pick up'
}

// Keep the itinerary when M selects another bearing. A tour can start and
// finish at the same pad, so its name alone doesn't identify the next visit.
export function chartRoute(f: Flight) {
  const day = f.day
  const job = day?.jobs[day.selected]
  if (!day || (day.dusk !== null && !day.shift) || day.finished != null || !job || job.offer || job.paid) return
  const sites = jobSites()
  if (job.terms?.line) {
    const base = sites.find(s => s.name === job.terms!.from)!
    const work = lineSite(f, job)
    const stops = work ? [work, base] : [base]
    return { stops, index: 0, job, crossing: work && !searching(job) ? lineBend(work, base) : undefined }
  }
  const stops = jobRoute(job).map(name => sites.find(site => site.name === name)!)
  const contact = searchContact(f, job)
  if (contact) return { stops: [contact, stops[1]], index: 0, job }
  const next = sites[jobSite(f as WorkingFlight)]
  // A hike from the upper clearing is an alternative to landing in
  // the basin. Neither the chart nor the fare requires a second flight.
  if (springPickup(job) && (next === stationMeadow || next === springMeadow)) {
    const other = next === stationMeadow ? springMeadow : stationMeadow
    return { stops: [next, other, stops[1]], index: 0, job, alternate: 1 }
  }
  if (job.rescue?.call === 'mine' && f.pilot.mode === 'seated' &&
      (job.rescue.stage === 'search' || job.rescue.stage === 'guide')) {
    if (jobVia(f as WorkingFlight) === chimneyHover) stops.splice(0, 1, chimneyHover)
    return { stops, index: 0, job }
  }
  // Show the wider landing before the pilot commits to a bank. The
  // approach ring decides which bank leads the key, even after a reload.
  if (job.rescue?.call === 'cliff' && job.rescue.stage === 'search' && !f.parking.washedOut &&
      f.pilot.mode === 'seated' && (next?.name === 'North bank' || next?.name === 'Box Canyon')) {
    const other = next.name === 'Box Canyon' ? 'North bank' : 'Box Canyon'
    stops.splice(0, 1, next, sites.find(p => p.name === other)!)
    return { stops, index: 0, job, alternate: 1 }
  }
  const index = stops.indexOf(next, job.aboard ? 1 : 0)
  const alternate = job.terms?.eitherBank && job.visits && index > 0 ? (index === 1 ? 2 : 1) : undefined
  return { stops, index, job, crossing: rescueCrossing(job), alternate }
}

// Start with room around the central cluster and the two sides of the
// tunnel. Try progressively wider offsets before omitting a minor name.
const offsets: Record<string, [number, number]> = {
  Riverside: [44, -53], 'Town green': [28, 50], 'Dam works': [-45, 58], 'Lake shore': [-9, -32],
  'Freight depot': [-65, 30], Tunnel: [39, 23], 'Fire lookout': [-57, -41], 'Logging camp': [0, -29],
}

function labelBox(p: Place, w: number, h: number, width: number, height: number, taken: Box[], important: boolean) {
  function fit(x: number, y: number) {
    if (x < 5 || x + w > width - 5 || y < 5 || y + h > height - 5) return
    if (taken.some(b => b.x + b.w + 2 > x && b.x < x + w + 2 && b.y + b.h + 2 > y && b.y < y + h + 2)) return
    return { x, y, w, h }
  }
  const [dx, dy] = offsets[p.name] ?? [0, -36]
  const scale = Math.min(1, Math.max(.61, width / 510))
  const preferred = fit(p.x + dx * scale - w / 2, p.y + dy * scale - h / 2)
  if (preferred) return preferred
  for (const d of [21, 31, 45, 58, 74]) {
    for (const side of [-1, 1]) {
      for (const u of [0, -.4, .4, -.75, .75]) {
        const box = fit(p.x + (u - .5) * w, p.y + side * d - h / 2)
        if (box) return box
      }
      const beside = fit(p.x + side * (w / 2 + d - 8) - w / 2, p.y - h / 2)
      if (beside) return beside
    }
  }
  if (!important) return
  // In a very short viewport use the nearest free space for a route stop.
  let best: Box | undefined, score = Infinity
  for (let y = 5; y <= height - h - 5; y += 4) {
    for (let x = 5; x <= width - w - 5; x += 5) {
      const distance = (x + w / 2 - p.x) ** 2 + (y + h / 2 - p.y) ** 2
      if (distance >= score) continue
      const box = fit(x, y)
      if (box) { best = box; score = distance }
    }
  }
  return best
}

// Use the badge for visit order. Place the northern stops in the top row
// and order each row west to east so its leaders don't cross the valley.
function compactNames(highlights: Place[]) {
  const places = [...new Map(highlights.map(p => [p.name, p])).values()].sort((a, b) => a.y - b.y)
  const split = Math.floor(places.length / 2)
  const westFirst = (a: Place, b: Place) => a.x - b.x
  return [...places.slice(0, split).sort(westFirst), ...places.slice(split).sort(westFirst)].map(p => p.name)
}

// This chart is always north up. Only the pilot turns. All measurements
// after the survey is drawn are in display pixels, independent of world LOD.
export function drawHeldChart(c: CanvasRenderingContext2D, f: Flight, chart: Chart) {
  const { region, sites, target, via, gate, w: width } = chart
  // A hidden or collapsing canvas has no usable grid spacing.
  if (width < 80 || chart.h < 64) return
  const route = chartRoute(f)
  const routes = chart.routes ?? (f.day && trackedJobs(f as WorkingFlight))
  const routeColor = f.day?.slot ? pinColors[f.day.slot] : mint
  const stops = route?.stops ?? []
  const alternate = route?.alternate
  const badgeFor = (i: number) => i === alternate ? 'or' : String(alternate !== undefined && i > alternate ? i : i + 1)
  const small = width < 340 || chart.h < 168
  const rows = stops.length * 23 + 14
  const showKey = route && !routes && !small && chart.h >= width * .57 + rows
  const season = f.day?.morning.season
  const maps = !region && opened(season, 'maps')
  const space = chart.h - (showKey ? rows : 0)
  const extra = maps && width >= 320 ? Math.min(108, Math.floor(space - Math.max(188, width * .595))) : 0
  const insert = extra >= 68 ? extra : 0
  const height = Math.min(space - insert, width * (region ? 1 : .705))
  const fullHeight = height + (showKey ? rows : 0)
  // When an alert leaves only a strip, reserve the edges for a numbered
  // key. The survey and pilot remain visible between the two rows.
  const compactKey = height < 168 && (!!routes || stops.length > 0)
  const mapHeight = height - (compactKey ? 58 : 18)
  const zoom = Math.min((width - 12) / (region?.boundary ?? mapRadius), mapHeight / (region?.boundary ?? boundary)) / 2
  const cx = width / 2 - (region ? 0 : mapCenter * zoom), cy = height / 2
  const point = (p: Point) => ({ x: cx + p.x * zoom, y: cy + p.y * zoom })
  const walking = f.pilot.mode !== 'seated'
  const observer = walking ? f.pilot : f
  const here = point(observer), home = point(f)
  const showHome = walking && Math.hypot(here.x - home.x, here.y - home.y) > 14
  const next = route && stops[route.index]
  const selected = target && target !== next
  const cabin = f.day?.shift?.cabin
  const places: Place[] = [...sites]
  if (cabin) places.push(f.parking.upgrades.helipad ? cabinPad : { ...turnoff, name: 'Turnoff Cabin' })
  if (!region) {
    places.push({ name: 'Tunnel', x: tunnel.x, y: tunnel.mouth })
    if (!sites.some(site => site.name === station.name)) places.push(station)
  }
  if (stops.includes(chimneyHover)) places.push(chimneyHover)
  if (f.training) places.push({ ...tower, name: 'GYM' })
  const highlights = [...(routes?.map(o => o.site) ?? stops), ...(target ? [target] : [])]
  const important = new Set(highlights.map(p => p.name))
  const key = compactKey ? compactNames(highlights) : []
  const topCount = Math.floor(key.length / 2)
  function keyBox(index: number, w: number, h: number) {
    const top = index < topCount
    const slots = top ? topCount : key.length - topCount
    const column = top ? index : index - topCount
    const slot = (width - (top ? 25 : 6)) / slots
    w = Math.min(w, slot - 4)
    return { x: 3 + (column + .5) * slot - w / 2, y: top ? 3 : height - h - 3, w, h }
  }
  const font = (size: number, bold = 650) => { c.font = bold + ' ' + size + 'px system-ui, sans-serif' }
  function text(value: string, x: number, y: number, color: string, halo = false, limit?: number) {
    if (halo) { c.lineWidth = 3; c.strokeStyle = ink; c.strokeText(value, x, y) }
    c.fillStyle = color
    c.fillText(value, x, y, limit)
  }
  function line(a: Point, b: Point, color: string, thickness = 1) {
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y)
    c.strokeStyle = color; c.lineWidth = thickness; c.stroke()
  }
  function dot(p: Point, radius: number, color: string, border = ink) {
    c.beginPath(); c.arc(p.x, p.y, radius, 0, 2 * Math.PI)
    c.fillStyle = color; c.fill()
    c.strokeStyle = border; c.lineWidth = 1.4; c.stroke()
  }
  function leg(a: Point, b: Point, color: string, solid = false) {
    line(a, b, ink, solid ? 4 : 3)
    if (!solid) c.setLineDash([4, 4])
    line(a, b, color, solid ? 2 : 1.6)
    c.setLineDash([])
  }

  c.save()
  c.translate(chart.x, chart.y + Math.max(0, (chart.h - fullHeight - insert - 48) / 2))
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.beginPath()
  c.roundRect(0, 0, width, fullHeight + insert, 6)
  c.fillStyle = '#112a27'
  c.fill()
  c.clip()
  c.save()
  c.beginPath(); c.rect(0, 0, width, height); c.clip()
  c.translate(cx, cy)
  c.scale(zoom, zoom)
  if (region) region.chart(c, zoom)
  else riversideChart(c, zoom, false, f.parking.washedOut)
  c.restore()
  if (route && sweeping(route.job)) {
    const centre = point(stops[0])
    c.beginPath()
    c.arc(centre.x, centre.y, zoom * searchRadius, 0, Math.PI * 2)
    c.fillStyle = '#ffb03155'
    c.fill()
    c.strokeStyle = gold
    c.lineWidth = 1.5
    c.stroke()
  }
  const metres = zoom * 500 > width * .27 ? 100 : zoom * 500 < 28 ? 1000 : 500
  const scale = metres * zoom
  for (let x = cx % scale; x < width; x += scale) line({ x, y: 0 }, { x, y: height }, '#d0e9c71a')
  for (let y = cy % scale; y < height; y += scale) line({ x: 0, y }, { x: width, y }, '#d0e9c71a')
  const north = width - 17
  font(11, 800)
  text('N', north, 13, cream, true)
  line({ x: north - 4, y: 29 }, { x: north, y: 20 }, cream, 2)
  line({ x: north + 4, y: 29 }, { x: north, y: 20 }, cream, 2)
  if (!compactKey) {
    font(10)
    text(metres === 1000 ? '1 km' : metres + ' m', 11 + scale / 2, height - 22, cream, true)
    line({ x: 11, y: height - 11 }, { x: 11 + scale, y: height - 11 }, cream)
    for (const x of [11, 11 + scale / 2, 11 + scale]) line({ x, y: height - 11 }, { x, y: height - 15 }, cream)
  }

  if (maps) {
    const bank = sites.find(p => p.name === 'North bank')
    const canyon = sites.find(p => p.name === 'Box Canyon')
    if (bank && canyon) {
      const a = point(bank), b = point(canyon)
      c.save()
      c.strokeStyle = '#ff8360'
      c.lineWidth = 2
      c.beginPath()
      c.arc(a.x, a.y, small ? 7 : 10, 0, Math.PI * 2)
      c.stroke()
      line(a, b, '#ff8360', 2)
      c.restore()
    }
  }
  if (route?.job.terms?.line || routes?.some(r => r.job?.terms?.line)) {
    for (const { start, end } of highLine) {
      line(point(start), point(end), ink, 4)
      line(point(start), point(end), '#ffc47a', 2)
      dot(point(end), 2.6, '#ffc47a')
    }
  }
  function course(from: Point, bends: Point[], to: Point, color: string, solid = false) {
    let p = point(from)
    for (const bend of bends) {
      leg(p, point(bend), color, solid)
      p = point(bend)
    }
    leg(p, point(to), color, solid)
  }
  function bearing(to: Point, turn: Site | undefined, color: string, solid = false) {
    const bends = turn && !passBearing(turn) ? [turn] : timberBends(observer, to)
    course(observer, bends, to, color, solid)
    if (turn) dot(point(turn), 3, color)
  }
  for (let i = 1; !routes && i < stops.length; i++) {
    // An optional landing isn't another leg to fly.
    if (i === alternate) continue
    const prev = i - 1 === alternate ? i - 2 : i - 1
    const color = i === route!.index || (prev === 0 && route!.index === 0) ? routeColor : cream
    const turns = route?.crossing ? [route.crossing] : flightPath([stops[prev], stops[i]]).slice(1, -1)
    course(stops[prev], turns, stops[i], color)
    if (route?.crossing) dot(point(route.crossing), 3, color)
  }
  const focused = routes?.find(o => o.focused && !o.held)
  if (focused && !target) bearing(focused.site, focused.via, focused.color, true)
  if (target) {
    const color = selected && !gate && !f.training ? gold : routeColor
    bearing(target, via, color)
  }
  const covered: Box[] = [{ x: width - 30, y: 0, w: 30, h: 34 }]
  if (!compactKey) covered.push({ x: 3, y: height - 32, w: scale + 16, h: 32 })
  const isCovered = (p: Point) => covered.some(b => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h)
  // Keep text off the pilot and the helicopter. Still name the pad under
  // either symbol so a pilot arriving at Riverside can identify it.
  const taken = [...covered, { x: here.x - 10, y: here.y - 10, w: 20, h: 20 }]
  if (showHome) taken.push({ x: home.x - 8, y: home.y - 8, w: 16, h: 16 })
  const routeMark = !region && pencilledRoute(f.day)
  if (routeMark) {
    const { x, y } = point({ x: routeMark.pierX, y: routeMark.pierY })
    const mark = { x, y, name: 'Old road' }
    for (const side of [-1, 1]) {
      const a = { x: x - 5, y: y - side * 5 }, b = { x: x + 5, y: y + side * 5 }
      line(a, b, ink, 4)
      line(a, b, '#f7c689', 2)
    }
    taken.push({ x: x - 7, y: y - 7, w: 14, h: 14 })
    const box = !small && labelBox(mark, 55, 15, width, height, taken, false)
    if (box) {
      font(11)
      text('Old road', box.x + box.w / 2, box.y + box.h / 2, '#f7c689', true)
      taken.push(box)
    }
  }
  const points = new Map<string, Place>()
  const landmarkPins: Box[] = []
  for (const site of [...highlights, ...places]) {
    if (points.has(site.name)) continue
    const p = point(site)
    points.set(site.name, { ...p, name: site.name })
    if (important.has(site.name)) taken.push({ x: p.x - 6, y: p.y - 6, w: 12, h: 12 })
    else if (!region && landmarks.includes(site.name)) landmarkPins.push({ x: p.x - 3, y: p.y - 3, w: 6, h: 6 })
  }
  const names = compactKey ? important : new Set([...important, ...(cabin ? ['Turnoff Cabin'] : []), ...(f.training ? ['GYM'] : []),
    ...(region ? places.slice(0, small ? 6 : 9).map(p => p.name) :
      [...landmarks, ...(maps ? ['North bank', 'Box Canyon'] : []), ...(width > 450 ? secondary : [])])])
  const labels = []
  for (const name of names) {
    const p = points.get(name)
    if (!p) continue
    if (!important.has(name) && isCovered(p)) continue
    const markers = routes?.filter(o => o.site.name === name)
    const marker = markers?.find(o => o.focused) ?? markers?.[0]
    const visits = markers ? markers.map(o => o.slot) : stops.flatMap((stop, i) => stop.name === name ? [badgeFor(i)] : [])
    const bearing = target?.name === name
    const number = bearing && gate ? String(gate) : visits.join('+')
    const active = !!visits.length || bearing
    const color = marker?.color ?? (bearing && selected ? (f.training ? mint : gold) : next?.name === name ? routeColor : active ? cream : '#e6efdc')
    const filled = marker ? marker.focused && !marker.held : active && color !== cream
    const size = small ? 10.5 : width > 450 ? 13 : 12
    font(size, active ? 740 : 630)
    const badge = number ? (number.length > 1 ? 29 : 18) : 0
    const w = Math.ceil(c.measureText(name).width) + (active ? badge + 12 : 4)
    const h = active ? size + 10 : size + 3
    // A route name may cover a minor landmark. Other labels must leave
    // that landmark visible for its own name and leader.
    const avoid = active ? taken : [...taken, ...landmarkPins]
    const box = compactKey ? keyBox(key.indexOf(name), w, h) : labelBox(p, w, h, width, height, avoid, active)
    if (!box) continue
    taken.push(box)
    covered.push(box)
    const end = { x: Math.min(box.x + box.w - 4, Math.max(box.x + 4, p.x)), y: Math.min(box.y + h - 2, Math.max(box.y + 2, p.y)) }
    line(p, end, ink, active ? 3 : 2)
    line(p, end, active ? color : '#cbdec6bb', active ? 1.5 : 1)
    labels.push({ p, box, color, filled, active, badge, number, size })
  }
  for (const p of points.values()) {
    if (Math.hypot(here.x - p.x, here.y - p.y) > 7 && !isCovered(p)) dot(p, small ? 1.9 : 2.5, '#e5e9d6')
  }
  for (const { p, box, color, filled, active, badge, number, size } of labels) {
    const { x, y, w, h } = box
    const middle = y + h / 2
    if (active) {
      const close = Math.hypot(here.x - p.x, here.y - p.y) < 7
      dot(close ? here : p, close ? 10 : 5, ink, color)
      if (!close) dot(p, 3, color)
      c.beginPath(); c.roundRect(x, y, w, h, 4)
      c.fillStyle = filled ? color : ink; c.fill()
      c.strokeStyle = color; c.lineWidth = 1.2; c.stroke()
      if (number) {
        c.beginPath(); c.roundRect(x + 3, y + 3, badge - 1, h - 6, 9)
        c.fillStyle = filled ? ink : color; c.fill()
        font(size - 1, 780)
        text(number, x + 2.5 + badge / 2, middle, filled ? color : ink)
      }
    }
    font(size, active ? 740 : 630)
    text(p.name, x + (w + badge) / 2, middle, filled ? ink : color, !active, w - badge - 3)
  }
  if (showHome) {
    dot(home, 7, mint)
    font(10, 800)
    text('H', home.x, home.y, ink)
  }
  c.save()
  c.translate(here.x, here.y); c.rotate(observer.yaw)
  c.beginPath(); c.moveTo(9, 0); c.lineTo(-6, 5); c.lineTo(-3, 0); c.lineTo(-6, -5); c.closePath()
  c.strokeStyle = ink; c.lineWidth = 2; c.stroke()
  c.fillStyle = gold; c.fill()
  c.restore()

  if (showKey) {
    line({ x: 0, y: height }, { x: width, y: height }, '#d0e9c748')
    stops.forEach((site, i) => {
      const current = i === route.index
      // If June chooses the far bank, keep “or” after the chosen stop.
      const row = alternate !== undefined && alternate < route.index ?
        (current ? alternate : i === alternate ? route.index : i) : i
      const y = height + 18 + 23 * row
      const color = current ? routeColor : cream
      dot({ x: 20, y }, 10, color)
      font(12, 750)
      text(badgeFor(i), 20, y, ink)
      c.textAlign = 'left'
      text(site.name, 36, y, color)
      c.textAlign = 'right'
      font(12)
      const label = alternate !== undefined && route.job.rescue && i < 2 ?
        site.name === 'Box Canyon' ? 'Wide landing' : 'Short carry' : detail(route.job, site.name, i, current)
      text((current ? 'Next · ' : '') + label, width - 12, y, '#b5cac1')
      c.textAlign = 'center'
    })
  }
  if (insert) {
    c.save()
    c.translate(0, fullHeight)
    mapInsert(c, width, insert, season?.keepsakes?.approach?.image)
    c.restore()
  }
  c.beginPath(); c.roundRect(0, 0, width, fullHeight + insert, 6)
  c.strokeStyle = '#c1dfc7a8'; c.lineWidth = 2; c.stroke()
  c.restore()
}
