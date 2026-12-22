import assert from 'node:assert/strict'
import test from 'node:test'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { pilotRadius } from '../src/games/chopperValley/pilotClearance.ts'
import { footing, recoverFooting } from '../src/games/chopperValley/traversal.ts'
import { local, worldPoint, worldVector } from '../src/games/chopperValley/buildings/axes.ts'
import { buildings } from '../src/games/chopperValley/buildings/inventory.ts'
import { homes } from '../src/games/chopperValley/district.ts'
import { cottages } from '../src/games/chopperValley/lake.ts'
import { cottageRooms } from '../src/games/chopperValley/lakeBuildings.ts'
import { lots } from '../src/games/chopperValley/wattle/plan.ts'
import { survey } from '../src/games/chopperValley/wattle/survey.ts'
import { rooms } from '../src/games/chopperValley/wattle/rooms.ts'
import { schoolLots } from '../src/games/chopperValley/airfield.ts'
import { airport } from '../src/games/chopperValley/airport.ts'
import { lines, schoolLines } from '../src/games/chopperValley/access.ts'
import { towerLadder } from '../src/games/chopperValley/lookout.ts'
import { cabLadder } from '../src/games/chopperValley/schoolBuildings.ts'

const wattle = { ...survey, rooms }
const regions = [
  [undefined, [...homes, ...cottages]],
  [wattle, lots],
  [airport, schoolLots],
]

function outside(region, lot, x, y, dx, dy) {
  const f = initialFlight(region, 0, true)
  if (!region) f.rooms = cottageRooms()
  const p = f.pilot
  const v = worldVector(lot, dx, dy)
  Object.assign(p, worldPoint(lot, x, y), { mode: 'walking', focus: 1, yaw: Math.atan2(v.y, v.x), z: lot.z })
  stand(p)
  function walk(dx, dy, frames, check) {
    const input = worldVector(lot, dx, dy)
    for (let i = 0; i < frames; i++) {
      step(f, { ...neutral(), walk: input })
      check?.(local(lot, p.x, p.y))
    }
    return local(lot, p.x, p.y)
  }
  return { f, p, walk }
}

test('walking stops at every ladder from either side and the front, with a clear climb both ways', () => {
  for (const [region, gear] of [[undefined, lines], [airport, schoolLines]]) {
    for (const line of gear.filter(l => l.ladder)) {
      const frame = { ...line, turn: Math.atan2(line.dy, line.dx), z: line.base ?? 0 }
      const label = `ladder at ${line.x}, ${line.y}`
      for (const side of [-1, 1]) {
        const along = outside(region, frame, -0.08, side * 1.9, 0, -side)
        const edge = along.walk(0, -side, 55, q => assert.ok(q.y * side >= 0.8, label))
        assert.ok(edge.y * side >= 0.425 + pilotRadius && edge.y * side < 1, label)
        assert.equal(along.p.travel.mode, 'ground')
      }
      if (line === towerLadder || line === cabLadder) {
        const back = outside(region, frame, 1.5, 0, -1, 0)
        assert.ok(back.walk(-0.3, 0, 60).x > 0.43, label)
        step(back.f, { ...neutral(), interact: true })
        assert.equal(back.p.travel.mode, 'ground', 'cannot grab through the back')
      }
      const { f, p, walk } = outside(region, frame, -1.3, 0, 1, 0)
      const stop = walk(0.25, 0, 55)
      assert.ok(stop.x < -0.43 && stop.x > -0.6, label)
      assert.equal(p.travel.mode, 'ground')
      for (const climb of [1, -1]) {
        step(f, { ...neutral(), interact: true })
        assert.equal(p.travel.mode, 'ladder', label)
        for (let i = 0; i < 540 && p.travel.mode !== 'ground'; i++)
          step(f, { ...neutral(), walk: { x: 0, y: 0, climb } })
        assert.equal(p.travel.mode, 'ground', label)
        assert.ok(Math.abs(p.z - (climb > 0 ? line.top : frame.z)) < 0.2, label)
      }
      assert.ok(walk(-0.25, 0, 24).x < -1, 'step away after descending')
      Object.assign(p, { x: line.x, y: line.y, z: frame.z })
      recoverFooting(f, true)
      assert.ok(footing(f, p.x, p.y, p.z) !== undefined, 'restore beside the rungs')
    }
  }
})

for (const [region, sites] of regions) {
  const name = region?.name ?? 'Blackwood Valley'
  test(`${name} keeps the pilot clear of every cabin woodpile and its low cover`, () => {
    const wall = -buildings.cabin.width / 2
    const cabins = sites.filter(l => l.id === 'cabin')
    assert.ok(cabins.length)
    for (const lot of cabins) {
      const label = `cabin at ${lot.x}, ${lot.y}`
      const { f, p, walk } = outside(region, lot, wall - 3, 0, 1, 0)
      const stop = walk(0.23, 0, 110)
      assert.ok(stop.x <= wall - 1.16 - pilotRadius && stop.x > wall - 1.8, label)
      assert.equal(p.z, lot.z)
      assert.equal(p.travel.mode, 'ground')
      assert.ok(walk(-0.35, 0, 35).x < wall - 2.5, 'free to back away')
      for (const side of [-1, 1]) {
        const along = outside(region, lot, wall - 0.85, side * 3.1, 0, -side)
        const edge = along.walk(0, -side, 65)
        assert.ok(edge.y * side >= 1.27 + pilotRadius && edge.y * side < 1.9, label)
        const past = along.walk(-0.5, -side * 0.5, 65, q => {
          const gap = Math.hypot(Math.max(0, wall - 1.16 - q.x), Math.max(0, Math.abs(q.y) - 1.27))
          assert.ok(gap > 0.36 && along.p.z === lot.z, 'clear at every step around the corner')
        })
        assert.ok(past.x < wall - 3 && past.y * side < -0.6, 'slide around the corner')
      }
      const inside = worldPoint(lot, wall - 0.71, 0)
      assert.equal(footing(f, inside.x, inside.y, lot.z), undefined)
      Object.assign(p, inside)
      recoverFooting(f, true)
      assert.ok(local(lot, p.x, p.y).x <= wall - 1.16 - pilotRadius, 'old save clears the logs')
      assert.equal(p.z, lot.z)
      assert.ok(p.feet.every(foot => foot.z === p.z))
    }
  })
}

test('a jump can clear the woodpile but cannot catch the cabin roof with boots inside the cover', () => {
  const wall = -buildings.cabin.width / 2
  for (const [region, sites] of regions) {
    for (const lot of sites.filter(l => l.id === 'cabin')) {
      // Release on the way up to the lip, then try a full running vault.
      for (const [start, speed, jump, duration] of [[3, 0.25, 50, 16], [4, 1, 25, 30]]) {
        const { f, p } = outside(region, lot, wall - start, 0, 1, 0)
        for (let i = 0; i < 160; i++) {
          const walk = worldVector(lot, i < 100 ? speed : 0, 0)
          step(f, { ...neutral(), walk: { ...walk, jump: i >= jump && i < jump + duration } })
          const x = local(lot, p.x, p.y).x
          if (x > wall - 1.16 && x < wall)
            assert.ok(p.z >= lot.z + 1.41, `cabin at ${lot.x}, ${lot.y}, frame ${i}`)
        }
        assert.equal(p.travel.mode, 'ground')
      }
    }
  }
})

test('outside fixtures stay solid beside displays, on porches and across an open hangar threshold', () => {
  // Offsets are measured from the front wall to the visible prop.
  for (const [id, x, depth] of [
    ['cabin', 2.68, 1.60],
    ['cottage', 4.68, 2.02],
    ['hospital', 3.6, 5.20],
    ['school', 2.775, 4.50],
    ['lodge', 2, 3],
    ['hotel', 3, 0.96],
    ['bakery', 2, 0.96],
    ['produce', 2.5, 1.93],
    ['hardware', -3, 1.78],
    ['post', 2, 1.78],
    ['hangar', -8.14, 0.64],
  ]) {
    for (const [region, sites] of [[wattle, lots], [airport, schoolLots]]) {
      for (const lot of sites.filter(l => l.id === id)) {
        const edge = buildings[id].depth / 2 + depth
        const { f, walk } = outside(region, lot, x, edge + 2, 0, -1)
        const label = `${id} at ${lot.x}, ${lot.y}`
        const stop = walk(0, -0.28, 72)
        assert.ok(stop.y > edge + 0.29 && stop.y < edge + 0.65, label)
        if (region === airport && id === 'hangar') assert.equal(f.rooms.cut?.lot, lot)
      }
    }
  }
  for (const lot of lots.filter(l => l.id === 'pump')) {
    const wall = buildings.pump.width / 2
    const { walk } = outside(wattle, lot, wall + 3, 1, -1, 0)
    assert.ok(walk(-1, 0, 45).x > wall + 1.49 + pilotRadius)
    const gap = outside(wattle, lot, wall + 3, 0, -1, 0)
    assert.ok(gap.walk(-0.3, 0, 65).x < wall + 0.9, 'the path between the two pipes stays open')
  }
  for (const id of ['lodge', 'produce', 'hospital']) {
    const lot = lots.find(l => l.id === id)
    const front = buildings[id].depth / 2 + (id === 'lodge' ? 3 : 0)
    const { f, walk } = outside(wattle, lot, 0, front + 3, 0, -1)
    assert.ok(walk(0, -0.23, 140).y < front - 1, `${id} entrance stays clear`)
    assert.equal(f.rooms.cut?.lot, lot)
  }
})
