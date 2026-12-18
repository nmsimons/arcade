import { path, streetAt, validBend } from '../curves.ts'
import { clamp, distance, intersects } from '../../navigation.ts'
import { boxContact, wallBox } from '../../civilianVehicles.ts'
import type { Vector2, Wall } from '../../types'
import { coast, level, site, sites } from '../region.ts'
import type { Region, StreetLayout } from '../region'
import { readTerrain } from './terrain.ts'
import { lot } from '../frontage.ts'

export const footprints = {
  house: [98, 73],
  shop: [76, 72],
  apartments: [115, 88],
  office: [103, 96],
  garage: [111, 84],
  mobile: [82, 108],
  warehouse: [198, 126],
  barn: [145, 87],
  mill: [220, 160],
  base: [147, 105],
  hospital: [160, 164],
  parking: [72, 44],
}
export type Kind = keyof typeof footprints
export const kinds = Object.keys(footprints) as Kind[]
export type Parcel = { kind: Kind; along: number; side: number; width: number; depth: number; row?: string }
export type Street = { line: number[]; dirt?: boolean; lots: Parcel[] }
export type Layout = Street[]
export type Selection = { street: number; index?: number }
export type Pattern = 'Mixed' | 'Residential' | 'Industrial' | 'Empty'
export type Settings = {
  dirt?: boolean
  pattern: Pattern
  sides: 'Both' | 'Left' | 'Right'
  setback: number
  gap: number
  parking: boolean
}
export const defaults: Settings = { pattern: 'Mixed', sides: 'Both', setback: 32, gap: 18, parking: true }
export const storageKey = 'urban-fire:crossing:studio:v1'
export const length = (line: number[]) => path(line).length
export const ends = ([x, y, u, v]: number[]) => [
  { x, y },
  { x: u, y: v },
]
export const footprint = ({ line }: Street, p: Parcel) => lot(line, p.kind, p.along, p.side, p.width, p.depth)

export function readLayout({ roads, dirtRoads, frontages, streetParking }: StreetLayout): Layout {
  const result: Layout = roads.map((line) => ({ line, lots: [] }))
  for (const i of dirtRoads ?? []) result[i].dirt = true
  for (const { street, lots } of frontages)
    for (const [kind, along, side, width, depth] of lots)
      result[street].lots.push({ kind: kind as Kind, along: +along, side: +side, width: +width, depth: +depth })
  for (const [street, along, side, row] of streetParking)
    result[+street].lots.push({
      kind: 'parking',
      along: +along,
      side: +side,
      row: String(row),
      width: String(row).length * 24,
      depth: 44,
    })
  return result
}

export function writeLayout(streets: Layout): StreetLayout {
  const data: StreetLayout = { roads: [], dirtRoads: [], frontages: [], streetParking: [] }
  streets.forEach(({ line, lots, dirt }, street) => {
    if (dirt) data.dirtRoads!.push(street)
    data.roads.push(line)
    const buildings = []
    for (const p of lots) {
      if (p.kind === 'parking') data.streetParking.push([street, p.along, p.side, p.row!])
      else buildings.push([p.kind, p.along, p.side, p.width, p.depth])
    }
    if (buildings.length) data.frontages.push({ street, lots: buildings })
  })
  return data
}

// Never replace the mission or patrols with data from a draft.
export function parseDraft(text: string) {
  const raw: StreetLayout = JSON.parse(text)
  return { layout: validateLayout(raw), pieces: readTerrain(raw) }
}
export function parseLayout(text: string) {
  return validateLayout(JSON.parse(text))
}
export function validateLayout(raw: StreetLayout) {
  const valid = (n: unknown, min: number, max: number) =>
    typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max
  const fail = () => {
    throw new Error('Invalid Crossing street layout. Check the roads, lot sizes and row codes.')
  }
  if (
    !raw ||
    !Array.isArray(raw.roads) ||
    raw.roads.length > 400 ||
    (raw.dirtRoads !== undefined &&
      (!Array.isArray(raw.dirtRoads) ||
        raw.dirtRoads.length > raw.roads.length ||
        raw.dirtRoads.some((i) => !Number.isInteger(i) || i < 0 || i >= raw.roads.length))) ||
    !Array.isArray(raw.frontages) ||
    !Array.isArray(raw.streetParking)
  )
    fail()
  for (const line of raw.roads) {
    if (
      !Array.isArray(line) ||
      (line.length !== 5 &&
        (line.length !== 7 || !valid(line[5], 0, level.width) || !valid(line[6], 0, level.height))) ||
      !validBend(line) ||
      Math.hypot(line[2] - line[0], line[3] - line[1]) < 40 ||
      !valid(line[4], 40, 160) ||
      !ends(line).every((p) => valid(p.x, 0, level.width) && valid(p.y, 0, level.height)) ||
      length(line) < 40
    )
      fail()
  }
  function address(i: unknown, d: unknown, side: unknown) {
    return (
      typeof i === 'number' &&
      Number.isInteger(i) &&
      raw.roads[i] &&
      valid(d, 0, length(raw.roads[i]) + 0.01) &&
      valid(side, -200, 200) &&
      Math.abs(Number(side)) >= 4
    )
  }
  let count = raw.streetParking.length
  for (const group of raw.frontages) {
    if (!group || !Array.isArray(group.lots) || !Number.isInteger(group.street) || !raw.roads[group.street]) fail()
    count += group.lots.length
    for (const a of group.lots)
      if (
        !Array.isArray(a) ||
        a.length !== 5 ||
        !kinds.includes(a[0] as Kind) ||
        a[0] === 'parking' ||
        !address(group.street, a[1], a[2]) ||
        !valid(a[3], 60, 500) ||
        !valid(a[4], a[0] === 'mobile' ? 100 : 60, 400)
      )
        fail()
  }
  for (const a of raw.streetParking)
    if (
      !Array.isArray(a) ||
      a.length !== 4 ||
      !address(a[0], a[1], a[2]) ||
      typeof a[3] !== 'string' ||
      !/^[cwa.]{1,10}$/.test(a[3])
    )
      fail()
  if (count > 1500) fail()
  return readLayout(raw)
}

export function projection(line: number[], p: Vector2) {
  const { parts, distances } = path(line)
  let best = project(parts[0] ?? line, p)
  for (let i = 1; i < parts.length; i++) {
    const q = project(parts[i], p)
    if (q.range < best.range) best = { ...q, along: q.along + distances[i] }
  }
  return best
}
function project([x, y, u, v]: number[], p: Vector2) {
  const dx = u - x,
    dy = v - y,
    span = Math.hypot(dx, dy)
  const along = clamp(((p.x - x) * dx + (p.y - y) * dy) / span, 0, span)
  const point = { x: x + (dx * along) / span, y: y + (dy * along) / span }
  return { point, along, side: ((p.y - y) * dx - (p.x - x) * dy) / span, range: distance(point, p) }
}
export function nearest(layout: Layout, p: Vector2) {
  let best: (ReturnType<typeof projection> & { street: number }) | undefined
  layout.forEach(({ line }, street) => {
    const hit = projection(line, p)
    if (!best || hit.range < best.range) best = { ...hit, street }
  })
  return best
}

export function snapPoint(layout: Layout, p: Vector2, zoom: number, grid: number, skip?: Vector2) {
  const threshold = Math.min(65, 14 / zoom)
  const round = (v: number) => (grid ? Math.round(v / grid) * grid : v)
  let best = { x: clamp(round(p.x), 0, coast), y: clamp(round(p.y), 0, level.height) }
  if (!grid) return best
  let range = threshold
  for (const { line } of layout)
    for (const q of ends(line)) {
      if (skip && distance(skip, q) < 0.01) continue
      const d = distance(p, q)
      if (d < range) {
        best = q
        range = d
      }
    }
  if (range < threshold) return best
  for (const { line } of layout) {
    if (skip && ends(line).some((q) => distance(skip, q) < 0.01)) continue
    const hit = projection(line, p)
    if (hit.range < range) {
      best = hit.point
      range = hit.range
    }
  }
  return best
}

// Shared ends move as one junction. A branch meeting the middle of a
// segment follows the same fraction of that segment when its parent turns.
export function moveNode(layout: Layout, from: Vector2, to: Vector2): Layout {
  const changed = layout.map(({ line }) => ends(line).map((q) => (distance(q, from) < 0.01 ? to : q)))
  const parents = layout.flatMap(({ line }, i) => (ends(line).some((p) => distance(p, from) < 0.01) ? [i] : []))
  return layout.map((road, i) => {
    const points = changed[i].map((p) => {
      if (p === to) return p
      for (const j of parents) {
        if (i === j) continue
        const line = layout[j].line
        const hit = projection(line, p)
        if (hit.range > 0.01 || hit.along < 0.01 || hit.along > length(line) - 0.01) continue
        const [a, b] = changed[j],
          t = hit.along / length(line)
        const next = reshape(line, a, b)
        return streetAt(next, length(next) * t)
      }
      return p
    })
    const [a, b] = points
    const line = reshape(road.line, a, b)
    if (line.every((n, j) => n === road.line[j])) return road
    const factor = length(line) / length(road.line)
    return { ...road, line, lots: road.lots.map((p) => ({ ...p, along: p.along * factor })) }
  })
}

function reshape(line: number[], a: Vector2, b: Vector2) {
  const [x, y, u, v, w, cx, cy] = line
  const next = [a.x, a.y, b.x, b.y, w]
  if (cx !== undefined) next.push(cx + (a.x - x + b.x - u) / 2, cy + (a.y - y + b.y - v) / 2)
  return next
}
export function bendStreet(layout: Layout, index: number, control?: Vector2) {
  const original = layout[index].line
  const line = original.slice(0, 5)
  if (control) line.push(control.x, control.y)
  if (!validBend(line)) return
  const scale = length(line) / length(original)
  return layout.map((r, i) => {
    if (i === index) return { ...r, line, lots: r.lots.map((p) => ({ ...p, along: p.along * scale })) }
    const points = ends(r.line).map((p) => {
      const q = projection(original, p)
      return q.range < 0.01 && q.along > 0.01 && q.along < length(original) - 0.01 ? streetAt(line, q.along * scale) : p
    })
    const updated = reshape(r.line, points[0], points[1])
    if (updated.every((n, j) => n === r.line[j])) return r
    const ratio = length(updated) / length(r.line)
    return { ...r, line: updated, lots: r.lots.map((p) => ({ ...p, along: p.along * ratio })) }
  })
}
export function remove(layout: Layout, { street, index }: Selection) {
  return index === undefined
    ? layout.filter((_, i) => i !== street)
    : layout.map((r, i) => (i === street ? { ...r, lots: r.lots.filter((_, j) => j !== index) } : r))
}

export function parcel(kind: Kind, along: number, sign: number, setback: number, row = 'ccw'): Parcel {
  const [width, depth] = footprints[kind]
  return kind === 'parking'
    ? { kind, along, side: sign * 8, width: row.length * 24, depth, row }
    : { kind, along, side: sign * setback, width, depth }
}

// Reserve lanes, entrances and the full depth from curb to back wall.
// Cosmetic trees are regenerated around accepted lots by createRegion.
function reserve(r: Street, p: Parcel) {
  const b = footprint(r, p),
    run = Math.abs(p.side) - 3
  return wallBox({
    ...b,
    x: b.x - (Math.sin(b.angle) * run) / 2 - 3,
    y: b.y + (Math.cos(b.angle) * run) / 2 - run / 2,
    width: b.width + 6,
    height: b.height + run,
    angle: b.angle,
  })
}
export function exclusions(region: Region) {
  const fixed = region.blocks.filter((b) => b.kind !== 'pine' && b.setback === undefined)
  const [hx, hy, hr] = level.helipad
  const buffer = ({ x, y }: Vector2, r: number) => ({ x: x - r, y: y - r, width: r * 2, height: r * 2 })
  return [
    ...fixed,
    ...region.banks,
    ...region.branches,
    ...region.aprons,
    ...region.parking.filter((p) => !p.setback),
    ...region.roads.slice(0, region.lines.length - region.streetLines.length),
    ...level.railway.sidings.map(({ x }) => ({
      x: x - 20,
      y: level.railway.head,
      width: 40,
      height: level.height - level.railway.head,
    })),
    ...sites.map((k) => buffer(site(k), 85)),
    buffer({ x: hx, y: hy }, hr + 6),
    ...level.orchards.map(([x, y, width, height]) => ({ x, y, width, height })),
    ...[level.convoy.central, level.convoy.east].flatMap((points) =>
      points.slice(1).map(([x, y], i) => lane([...points[i], x, y, 54])),
    ),
    ...level.patrols.map(([, x, y, u, v]) => lane([+x, +y, +u, +v, 52])),
  ].map(wallBox)
}
function lane([x, y, u, v, w]: number[]): Wall {
  const width = Math.hypot(u - x, v - y) + w
  return { x: (x + u - width) / 2, y: (y + v - w) / 2, width, height: w, angle: Math.atan2(v - y, u - x) }
}
export function occupied(layout: Layout, fixed: ReturnType<typeof exclusions>) {
  return [
    ...fixed,
    ...layout.flatMap((r) => [...path(r.line).parts.map((l) => wallBox(lane(l))), ...r.lots.map((p) => reserve(r, p))]),
  ]
}
export function fits(used: ReturnType<typeof occupied>, street: Street, p: Parcel) {
  const b = reserve(street, p)
  const c = Math.abs(Math.cos(b.angle)),
    s = Math.abs(Math.sin(b.angle))
  const w = (c * b.length + s * b.width) / 2,
    h = (c * b.width + s * b.length) / 2
  return (
    b.pos.x > w &&
    b.pos.y > h &&
    b.pos.x + w < coast &&
    b.pos.y + h < level.height &&
    !used.some((o) => boxContact(o, b))
  )
}

const styles: Record<Pattern, Kind[]> = {
  Mixed: ['house', 'apartments', 'office', 'garage', 'house'],
  Residential: ['house', 'house', 'apartments', 'house'],
  Industrial: ['warehouse', 'garage', 'mill', 'barn'],
  Empty: [],
}
export function populate(
  layout: Layout,
  street: number,
  settings: Settings,
  fixed: ReturnType<typeof exclusions>,
): Street {
  const line = layout[street].line
  const road: Street = { ...layout[street], lots: [] }
  const pattern = styles[settings.pattern]
  if (!pattern.length) return road
  const used = occupied(
    layout.map((r, i) => (i === street ? road : r)),
    fixed,
  )
  for (const sign of [-1, 1]) {
    if ((settings.sides === 'Left' && sign > 0) || (settings.sides === 'Right' && sign < 0)) continue
    let cursor = 52,
      buildings = 0,
      parking = false
    while (cursor < length(line) - 45) {
      const kind = parking ? 'parking' : pattern[(buildings + (sign > 0 ? 1 : 0)) % pattern.length]
      const p = parcel(kind, cursor, sign, settings.setback, buildings % 3 === 1 ? 'cc' : 'cwc')
      p.along += p.width / 2
      if (cursor + p.width > length(line) - 45) break
      if (!fits(used, road, p)) {
        cursor += 16
        continue
      }
      road.lots.push(p)
      used.push(reserve(road, p))
      cursor += p.width + settings.gap
      if (!parking) buildings++
      parking = !parking && settings.parking && buildings % 2 === 1
    }
  }
  return road
}
export function pick(layout: Layout, p: Vector2, zoom: number): Selection | undefined {
  for (const [street, road] of layout.entries()) {
    const index = road.lots.findIndex((l) => intersects(p, p, footprint(road, l)))
    if (index !== -1) return { street, index }
  }
  const hit = nearest(layout, p)
  if (hit && hit.range <= layout[hit.street].line[4] / 2 + 6 / zoom) return { street: hit.street }
}

export function issues(layout: Layout, region: Region) {
  const warnings: { street: number; message: string }[] = []
  const obstacles = [...region.blocks.filter((b) => b.kind !== 'pine'), ...region.vehicles, ...region.banks]
  const walls = obstacles.map(wallBox)
  for (const [street, r] of layout.entries()) {
    const report = (message: string) => warnings.push({ street, message })
    // Exact oriented rectangles avoid false warnings where the padded
    // corner of a diagonal lot is near a junction. Leave the deck seam open.
    if (
      path(r.line).parts.some((l) => {
        const strip = wallBox(lane(l))
        strip.length = length(l) - 0.01
        strip.width -= 4
        return walls.some((w) => boxContact(strip, w))
      })
    )
      report('Road crosses solid cover or water')
    for (const p of r.lots) {
      const b = footprint(r, p),
        box = wallBox(b)
      const self = p.kind === 'parking' ? p.row!.replaceAll('.', '').length : p.kind === 'garage' ? 3 : 1
      if (walls.filter((w) => (boxContact(w, box)?.depth ?? 0) > 0.05).length > self) {
        report('Overlapping buildings or parking')
        break
      }
    }
  }
  return warnings
}

// A new through road cuts across existing curb parcels. Show the exact
// removals before committing and keep the cut and new lots in one undo step.
export function extend(
  layout: Layout,
  line: number[],
  settings: Settings,
  fixed: ReturnType<typeof exclusions>,
  clearLots: boolean,
) {
  const strip = wallBox(lane(line))
  const displaced: Street[] = []
  const next = layout.map((road) => {
    if (!clearLots) return road
    const blocked = road.lots.filter((p) => boxContact(strip, reserve(road, p)))
    if (!blocked.length) return road
    displaced.push({ line: road.line, lots: blocked })
    return { ...road, lots: road.lots.filter((p) => !blocked.includes(p)) }
  })
  next.push({ line, lots: [], dirt: settings.dirt })
  const added = populate(next, layout.length, settings, fixed)
  next[layout.length] = added
  return { next, added, displaced }
}
