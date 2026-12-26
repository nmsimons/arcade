import assert from 'node:assert/strict'
import test from 'node:test'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { Mesh } from '../src/games/chopperValley/geometry.ts'
import { traveller } from '../src/games/chopperValley/crew.ts'
import { pilotId } from '../src/games/chopperValley/pilot.ts'
import { outdoorPose } from '../src/games/chopperValley/traversalPose.ts'
import { pilotRadius } from '../src/games/chopperValley/pilotClearance.ts'
import { footing, recoverFooting } from '../src/games/chopperValley/traversal.ts'
import { local, worldPoint, worldVector } from '../src/games/chopperValley/buildings/axes.ts'
import { walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { buildings } from '../src/games/chopperValley/buildings/inventory.ts'
import { homes } from '../src/games/chopperValley/district.ts'
import { cottages } from '../src/games/chopperValley/lake.ts'
import { cottageRooms, lots } from '../src/games/chopperValley/lakeBuildings.ts'
import { schoolLots } from '../src/games/chopperValley/airfield.ts'
import { airport } from '../src/games/chopperValley/airport.ts'
import { lines, schoolLines } from '../src/games/chopperValley/access.ts'
import { towerLadder } from '../src/games/chopperValley/lookout.ts'
import { cabLadder } from '../src/games/chopperValley/schoolBuildings.ts'

const regions = [
  [undefined, [...homes, ...cottages]],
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

test('walking into either end takes every ladder, while passing the sides or back leaves the pilot on foot', () => {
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
      for (const climb of [1, -1]) {
        const stride = { ...worldVector(frame, climb * .33, 0), across: climb, climb: 0 }
        const advance = () => step(f, { ...neutral(), walk: stride })
        for (let i = 0; i < 60 && p.travel.mode === 'ground'; i++) advance()
        assert.equal(p.travel.mode, 'ladder', label)
        for (let i = 0; i < 540 && p.travel.mode !== 'ground'; i++) advance()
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

for (const [region, sites] of regions) test(`a jump at a cabin in ${region?.name ?? 'Blackwood Valley'} catches the edge of its eaves instead of rising through them`, () => {
  const wall = buildings.cabin.width / 2, over = 0.49
  // The drawn sheet, past the wall and down to its outer edge.
  const sheet = x => 2.85 + 2.55 * (1 - Math.abs(x) / wall)
  for (const lot of sites.filter(l => l.id === 'cabin')) {
    let climbed = 0
    for (const side of [-1, 1]) for (const [y, start, speed, jump, duration] of [
      [2.2, 3.2, 0.7, 32, 8], [2.2, 4.5, 0.7, 32, 30], [2.2, 2, 1, 32, 30], [3, 2, 1, 32, 8],
      [0.8, 4.5, 1, 20, 30], [0.8, 3.2, 1, 32, 30], [3, 0.5, 0, 20, 30], [-2.4, 0.7, 0, 8, 30],
      // Straight over the woodpile, and a slow jump from a step away.
      [0, 2.3, 0.6, 24, 30], [2.2, 1.6, 0.3, 24, 30],
    ]) {
      const { f, p } = outside(region, lot, side * (wall + start), y, -side, 0)
      for (let i = 0; i < 120; i++) {
        step(f, { ...neutral(), walk: { ...worldVector(lot, -side * speed, 0), jump: i >= jump && i < jump + duration } })
        if (p.travel.mode === 'ground' || i % 2) continue
        const m = new Mesh()
        traveller(m, f, [p.x, p.y, p.z], p.yaw, pilotId, outdoorPose(p))
        let through = 0
        for (let k = 0; k < m.data.length; k += 15) {
          const heights = [0, 5, 10].map(j => {
            const q = local(lot, m.data[k + j], m.data[k + j + 1])
            const u = Math.abs(q.x)
            return u > wall && u < wall + over - 0.03 && Math.abs(q.y) < 4 ? m.data[k + j + 2] - lot.z - sheet(u) : NaN
          })
          if (Math.min(...heights) < -0.03 && Math.max(...heights) > 0.03) through++
        }
        // Fingers curl round the edge and a brim can brush it. A head or
        // chest in the roof is far more than that.
        assert.ok(through < 40, `cabin at ${lot.x}, ${lot.y}, side ${side}, y ${y}, start ${start}, frame ${i}: ${through} faces through the roof`)
      }
      if (p.z > lot.z + 2.4) climbed++
      else assert.ok(start > 3 || speed === 0 || jump === 20, `cabin at ${lot.x}, ${lot.y}, side ${side}, y ${y}, start ${start} fell off the edge`)
    }
    assert.ok(climbed >= 4, 'a running jump still gets onto the roof')
  }
})

test('porch posts and hangar bollards stay solid while shop entrances stay clear', () => {
  // Offsets are measured from the front wall to the visible prop.
  for (const [id, x, depth] of [
    ['cabin', 2.68, 1.60],
    ['cottage', 4.68, 2.02],
    ['hangar', -8.14, 0.64],
  ]) {
    for (const [region, sites] of [[undefined, cottages], [airport, schoolLots]]) {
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
  for (const id of ['produce', 'bakery', 'hotel']) {
    const lot = lots.find(l => l.id === id)
    const front = walkAt(lot)(0).floor.entry.y
    const { f, walk } = outside(undefined, lot, walkAt(lot)(0).floor.entry.x, front + 3, 0, -1)
    assert.ok(walk(0, -0.23, 140).y < front - 1, `${id} entrance stays clear`)
    assert.equal(f.rooms.cut?.lot, lot)
  }
})
