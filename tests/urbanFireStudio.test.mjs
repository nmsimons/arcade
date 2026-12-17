import {
  readTerrain,
  writeTerrain,
  resizePiece,
  pickPiece,
  approach,
} from '../src/games/urbanFire/crossing/studio/terrain.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { streetAt } from '../src/games/urbanFire/crossing/curves.ts'
import { createRegion, level, spans } from '../src/games/urbanFire/crossing/region.ts'
import { streets, streetNetwork } from '../src/games/urbanFire/crossing/streets.ts'
import { clear, distance } from '../src/games/urbanFire/navigation.ts'
import {
  bendStreet,
  defaults,
  exclusions,
  extend,
  footprint,
  issues,
  length,
  moveNode,
  parseLayout,
  parseDraft,
  projection,
  readLayout,
  remove,
  snapPoint,
  writeLayout,
} from '../src/games/urbanFire/crossing/studio/layout.ts'

const fixture = readLayout(level)
const region = createRegion()
const fixed = exclusions(region)
const empty = (line) => ({ line, lots: [] })

test('studio reads the built-in street layer without mutating the operation and reindexes both lot types', () => {
  assert.deepEqual(parseLayout(JSON.stringify(level)), fixture)
  assert.deepEqual(issues(fixture, region), [])
  const deleted = remove(fixture, { street: 1 })
  assert.deepEqual(parseLayout(JSON.stringify(writeLayout(deleted))), deleted)
  assert.deepEqual(deleted[17], fixture[18])
  assert.equal(
    deleted[17].lots.some((p) => p.row),
    true,
  )
  assert.deepEqual(readLayout(level), fixture)
})
test('residential roads align doors and parking on a diagonal and reserve the junction', () => {
  const line = [240, 300, 1030, 1130, 82]
  const { added, next } = extend(
    [empty([0, 700, 1100, 700, 80])],
    line,
    { ...defaults, pattern: 'Residential' },
    fixed,
    true,
  )
  assert.ok(added.lots.some((p) => p.row) && added.lots.some((p) => !p.row))
  for (const p of added.lots) {
    const b = footprint(added, p)
    const center = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
    const hit = projection(line, center)
    assert.ok(Math.abs(hit.along - p.along) < 0.01)
    assert.ok(Math.abs(hit.range - (line[4] / 2 + Math.abs(p.side) + p.depth / 2)) < 0.01)
    assert.ok(clear({ x: 0, y: 700 }, { x: 1100, y: 700 }, [b], 30))
    const door = { x: center.x - (Math.sin(b.angle) * b.height) / 2, y: center.y + (Math.cos(b.angle) * b.height) / 2 }
    assert.ok(distance(door, hit.point) < hit.range)
  }
  const result = createRegion(writeLayout(next))
  assert.equal(result.parking.filter((b) => b.setback).length, added.lots.filter((p) => p.row).length)
  const left = extend([], line, { ...defaults, sides: 'Left', parking: false }, fixed, true).added
  assert.ok(left.lots.length && left.lots.every((p) => p.side < 0 && !p.row))
})
test('dragging a connected corner preserves branch joints, angles and fractional addresses', () => {
  const origin = { x: 100, y: 100 }
  const base = [empty([100, 100, 500, 100, 80]), empty([100, 100, 100, 600, 80]), empty([300, 100, 300, 600, 82])]
  base[0].lots = [{ kind: 'parking', row: 'wc', along: 100, side: 12, width: 48, depth: 44 }]
  const next = moveNode(base, origin, { x: 150, y: 230 })
  assert.deepEqual(next[1].line.slice(0, 2), [150, 230])
  assert.deepEqual(next[2].line.slice(0, 2), [325, 165])
  assert.ok(Math.abs(next[0].lots[0].along / length(next[0].line) - 0.25) < 1e-6)
  const b = footprint(next[0], next[0].lots[0])
  assert.ok(Math.abs(Math.sin(b.angle)) > 0.2)
  assert.equal(base[0].line[0], 100)
})
test('free angles snap to an exact T and changing width moves both curbs', () => {
  const road = empty([180, 360, 1080, 790, 72])
  const branch = snapPoint([road], { x: 504, y: 519 }, 0.85, 20)
  const segments = streetNetwork([road.line, [branch.x, branch.y, 340, 980, 80]])
  assert.equal(segments.length, 3)
  assert.ok(segments.flat().some((a) => a.junction.length === 3))
  const lot = { kind: 'house', along: 230, side: -32, width: 98, depth: 73 }
  const wider = empty([...road.line.slice(0, 4), 112])
  assert.ok(Math.abs(distance(footprint(road, lot), footprint(wider, lot)) - 20) < 1e-5)
})
test('cutting a new road clears only intersecting frontage and leaves the original layout intact', () => {
  const line = [2320, 1660, 2760, 2300, 82]
  const edit = extend(fixture, line, defaults, fixed, true)
  assert.ok(edit.displaced.length > 0)
  assert.ok(edit.added.lots.length > 0)
  assert.deepEqual(issues(edit.next, createRegion(writeLayout(edit.next))), [])
  const keep = extend(fixture, line, defaults, fixed, false)
  assert.equal(keep.displaced.length, 0)
  assert.ok(issues(keep.next, createRegion(writeLayout(keep.next))).some((p) => p.street === fixture.length))
  assert.deepEqual(readLayout(level), fixture)
})
test('imports reject broken references, degenerate roads and unbounded geometry', () => {
  for (const patch of [
    { roads: [[0, 0, 0, 0, 80]] },
    { roads: [[0, 0, 0, 500, Infinity]] },
    { frontages: [{ street: 500, lots: [] }] },
    { streetParking: [[0, 80, 8, '???']] },
    { frontages: [{ street: 0, lots: [['garage', 100, 22, 1e10, 100]] }] },
  ])
    assert.throws(() => parseLayout(JSON.stringify({ ...writeLayout(fixture), ...patch })))
})

test('street-only drafts inherit the old terrain and explicit empty layers stay clear', () => {
  const raw = writeLayout(fixture)
  assert.deepEqual(parseDraft(JSON.stringify(raw)).pieces, readTerrain(level))
  const terrain = { shells: [], rubble: [], rough: [] }
  const draft = parseDraft(JSON.stringify({ ...raw, ...terrain }))
  assert.deepEqual(writeTerrain(draft.pieces), terrain)
  assert.throws(() => parseDraft(JSON.stringify({ ...raw, rough: [[3100, 900, 120, -2]] })))
  assert.throws(() => parseDraft(JSON.stringify({ ...raw, shells: [[4000, 900, 999]] })))
  assert.throws(() => parseDraft(JSON.stringify({ ...raw, rubble: Array(301).fill([4200, 1400, 12, 15]) })))
})

test('sized terrain becomes driveable geometry and a clear, facing test approach', () => {
  const raw = { shells: [[4200, 950, 40]], rubble: [[4200, 1120, 40, 20]], rough: [[4200, 1290, 46, 70]] }
  const [crater, debris, dirt] = readTerrain(raw)
  const edited = createRegion({ ...level, ...raw })
  assert.ok(edited.sample(crater).height < -5)
  assert.ok(edited.sample(debris).height > 4)
  assert.ok(edited.sample(dirt).roughness > 0.4)
  assert.ok(edited.sample({ x: dirt.x + 42, y: dirt.y }).roughness < 0.2)
  const large = resizePiece(crater, { x: 4250, y: 950 }, 'x')
  assert.equal(large.rx, 50)
  assert.equal(large.ry, 43)
  assert.equal(resizePiece(debris, { x: 4245, y: 1100 }, 'x').ry, 20)
  assert.equal(pickPiece([dirt, debris], debris, 1), 1)
  const spawn = approach(edited, dirt)
  assert.ok(distance(spawn, dirt) > 100)
  assert.ok(Math.abs(Math.sin(spawn.angle - Math.atan2(dirt.y - spawn.y, dirt.x - spawn.x))) < 1e-6)
  assert.deepEqual(writeTerrain([crater, debris, dirt]), raw)
})

test('bending a road moves its junction, addresses and drive surface together', () => {
  const base = [empty([1000, 1000, 1800, 1000, 72]), empty([1400, 1000, 1400, 1700, 60])]
  base[0].lots.push({ kind: 'parking', row: 'wc', along: 200, side: 32, width: 48, depth: 44 })
  const next = bendStreet(base, 0, { x: 1400, y: 1400 })
  const [road, branch] = next
  const middle = streetAt(road.line, length(road.line) / 2)
  assert.ok(distance(middle, { x: 1400, y: 1200 }) < 1)
  assert.ok(distance(middle, { x: branch.line[0], y: branch.line[1] }) < 0.01)
  const lot = road.lots[0]
  assert.ok(Math.abs(lot.along / length(road.line) - 0.25) < 1e-6)
  assert.ok(Math.abs(Math.sin(footprint(road, lot).angle)) > 0.2)
  const data = writeLayout(next)
  assert.deepEqual(parseLayout(JSON.stringify(data)), next)
  const curved = createRegion(data)
  assert.ok(curved.paved(middle))
  assert.ok(!curved.paved({ x: 1400, y: 1000 }))
  assert.ok(
    streetNetwork(curved.lines)
      .flat()
      .some((a) => a.junction.length === 3 && distance(a, middle) < 0.01),
  )
  const straight = bendStreet(next, 0)
  assert.deepEqual(straight[0].line, base[0].line)
  assert.ok(Math.abs(straight[1].line[1] - 1000) < 0.01)
  assert.equal(bendStreet(base, 0, { x: 900, y: 1010 }), undefined)
  assert.throws(() =>
    parseLayout(JSON.stringify({ ...data, roads: [[1000, 1000, 1800, 1000, 72, 900, 1010], branch.line] })),
  )
})

test('all streets join the town network with a single terminus at the ferry', () => {
  const bridges = spans.map(([x, w]) => [x, level.river.north, x, level.river.south, w])
  const graph = streetNetwork([...region.lines, ...bridges])
  const neighbors = new Map()
  for (const [a, b] of graph) {
    for (const [from, to] of [
      [a, b],
      [b, a],
    ]) {
      if (!neighbors.has(from.junction)) neighbors.set(from.junction, [])
      neighbors.get(from.junction).push(to.junction)
    }
  }
  const reached = new Set([graph[0][0].junction])
  for (const node of reached) for (const next of neighbors.get(node)) reached.add(next)
  assert.equal(reached.size, neighbors.size)
  assert.deepEqual(
    [...reached].filter((j) => j.length === 1).map(([a]) => [a.x, a.y]),
    [[8990, 5600]],
  )
  const junction = (x, y) => [...reached].find(([a]) => distance(a, { x, y }) < 0.01)
  const [a, b] = junction(3565, 1015)
  assert.ok(a.dx * b.dx + a.dy * b.dy < -0.98)
  const arms = junction(4200, 5700).filter((a) => a.dy === 0)
  assert.equal(arms.length, 2)
  assert.equal(arms[0].r, arms[1].r)
  const freight = junction(5280, 4190)
  assert.equal(freight.length, 3)
  assert.ok(freight.every((a) => freight.every((b) => a === b || a.dx * b.dx + a.dy * b.dy < 0.3)))
})

test('unpaved lanes have mild corrugations, no curb or paint, and retain their surface through edits', () => {
  const data = {
    roads: [
      [1400, 100, 1400, 1200, 82],
      [1400, 600, 2200, 600, 52],
    ],
    dirtRoads: [1],
    frontages: [],
    streetParking: [],
  }
  const r = createRegion(data)
  assert.ok(r.paved({ x: 1400, y: 600 }))
  let dirtVertices = 0
  streets({
    cell() {},
    vertex(_, color, surface) {
      assert.equal(surface, 7)
      dirtVertices++
    },
    quad(a, b, c, d, color) {
      if (color === 0x958563 || color === 0x79807a)
        assert.ok([a, b, c, d].every(([x]) => x < 1450), 'paint stays on asphalt')
    },
  }, r.streetLines, r.dirtLines)
  assert.ok(dirtVertices > 0)
  const dirt = r.sample({ x: 1670, y: 600 })
  assert.ok(dirt.loose && dirt.roughness > 0 && dirt.roughness < 0.2)
  assert.ok(!r.paved({ x: 1670, y: 600 }))
  assert.notEqual(dirt.height, r.sample({ x: 1680, y: 600 }).height)
  assert.ok(r.sample({ x: 1670, y: 631 }).height < 3)
  const layout = readLayout(data)
  const moved = moveNode(layout, { x: 2200, y: 600 }, { x: 2300, y: 615 })
  const bent = bendStreet(moved, 1, { x: 1800, y: 780 })
  const save = writeLayout(remove(bent, { street: 0 }))
  assert.deepEqual(save.dirtRoads, [0])
  assert.ok(parseLayout(JSON.stringify(save))[0].dirt)
  assert.throws(() => parseLayout(JSON.stringify({ ...save, dirtRoads: [1] })))
  const legacy = createRegion({ ...data, dirtRoads: undefined })
  assert.ok(legacy.paved({ x: 1670, y: 600 }))
  assert.ok(legacy.sample({ x: 1670, y: 631 }).height > 3)
})
