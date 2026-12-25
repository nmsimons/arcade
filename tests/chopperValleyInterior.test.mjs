import test from 'node:test'
import assert from 'node:assert/strict'
import { startDay, firstMorning } from '../src/games/chopperValley/workingDay.ts'
import { lots } from '../src/games/chopperValley/lakeBuildings.ts'
import { towerLadder } from '../src/games/chopperValley/lookout.ts'
import { riverside } from '../src/games/chopperValley/district.ts'
import { walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { worldPoint, worldVector } from '../src/games/chopperValley/buildings/axes.ts'
import { neutral, step } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { framing, groundFollow } from '../src/games/chopperValley/view.ts'
import { LiveMesh } from '../src/games/chopperValley/geometry.ts'
import { activity } from '../src/games/chopperValley/crew.ts'
import { workingSession } from '../src/games/chopperValley/autosave.ts'

test('a walk or sprint through each Blackwood doorway keeps both boots below the eaves and the camera steady', () => {
  for (const lot of lots) {
    const floor = walkAt(lot)(0).floor
    for (const door of floor.doors.filter((d) => d.outside)) {
      const side = Math.sign(door.y)
      for (const speed of [0.35, 0.97]) {
        const f = startDay(),
          p = f.pilot
        f.time = 5
        const point = worldPoint(lot, door.x, door.y + side * (lot.envelope?.use === 'watch' ? 1.53 : 2.16))
        const dir = worldVector(lot, 0, -side * speed)
        Object.assign(p, point, { z: lot.z, yaw: Math.atan2(dir.y, dir.x) })
        f.rooms.resume(f, 0)
        stand(p)
        const camera = groundFollow()
        const id = lot.id + ' at ' + lot.x + ',' + lot.y + ' side ' + side + ' pace ' + speed
        let entered, py
        for (let i = 0; i < 288; i++) {
          const view = framing(f, 0, 1360, 816, false, false, 0, 0, 0, camera)
          const y = view.project(p.x, p.y, p.z).y
          if (py !== undefined) assert.ok(Math.abs(y - py) < 6, id + ' abrupt camera movement')
          py = y
          const sign = entered !== undefined && i > entered + 26 ? -1 : 1
          step(f, { ...neutral(), walk: { x: dir.x * sign, y: dir.y * sign } }, 0)
          // A straight walk out of the lookout reaches the ladder
          // before the last door proximity check clears the balcony.
          if (entered !== undefined && lot.envelope?.use === 'watch' && side > 0 && !f.rooms.cut) {
            assert.equal(p.travel.mode, 'ladder', id)
            assert.equal(p.travel.line, towerLadder)
            assert.equal(p.z, towerLadder.top)
          } else assert.equal(p.travel.mode, 'ground', id)
          for (const boot of p.feet) assert.ok(Math.abs(boot.z - p.z) < 0.3, id + ' high boot')
          if (entered === undefined && f.rooms.name) {
            entered = i
            assert.equal(f.rooms.cut?.lot, lot, id)
          }
          if (entered !== undefined && !f.rooms.cut) break
        }
        assert.ok(entered !== undefined, id + ' walk in')
        assert.ok(!f.rooms.cut, id + ' walk out')
      }
    }
  }
})

test('a turn into a hospital room clears either jamb without pulling a walk along the corridor', () => {
  const lot = riverside.surgery.lot
  const door = walkAt(lot)(0).floor.doors.find((d) => d.side && d.x < 0 && d.y < 0)
  for (const dir of [-1, 1])
    for (const offset of [-0.61, 0.61]) {
      const f = startDay(),
        p = f.pilot
      f.time = 5
      Object.assign(p, worldPoint(lot, 0, door.y + offset), { z: 0.075, yaw: lot.turn + (dir < 0 ? Math.PI : 0) })
      f.rooms.resume(f, 0)
      stand(p)
      for (const intent of [
        { x: 0, y: -0.41 },
        { x: 0, y: 0 },
        { x: 0.5, y: -0.5 },
      ])
        assert.deepEqual(f.rooms.guide(p.x, p.y, intent), intent)
      const walk = worldVector(lot, 0.41 * dir, 0)
      for (let i = 0; i < 83; i++) step(f, { ...neutral(), walk }, 0)
      assert.equal(f.rooms.name, dir < 0 ? 'Treatment' : 'Washroom')
      assert.ok(Math.abs(p.y - worldPoint(lot, door.x, door.y).y) < 0.12)
    }
})

test('the logging camp worker renders on the same floor as the pilot before and after a reload', () => {
  let saved = JSON.stringify({ morning: { ...firstMorning(), number: 4 } })
  const store = {
    getItem: () => saved,
    setItem: (_, v) => {
      saved = v
    },
  }
  const mesh = new LiveMesh()
  for (const reload of [false, true]) {
    const s = workingSession(store)
    const f = s.flight,
      p = f.pilot
    if (!reload) {
      f.time = 241
      Object.assign(p, { x: 10, y: -498, z: 0.075 })
      f.rooms.resume(f, 0)
      stand(p)
    }
    for (let i = 0; i < 65; i++) s.tick(neutral(), 0)
    assert.equal(f.rooms.name, 'Mess room')
    assert.equal(f.rooms.enclosed, 1)
    const ray = f.staff.find((a) => a.profile.id === 'ray')
    assert.equal(ray.trip.inside, f.rooms.cut.lot)
    assert.ok(Math.abs(ray.z - p.z) < 0.01)
    mesh.length = 0
    mesh.pixelsPerMetre = 86
    activity(mesh, f, 0, undefined, true)
    let low = Infinity,
      high = -Infinity
    for (let i = 2; i < mesh.length; i += 5) {
      const z = mesh.buffer[i] - p.z
      low = Math.min(low, z)
      high = Math.max(high, z)
    }
    assert.ok(low >= -0.025 && low < 0.045, 'a boot is planted on the floor')
    assert.ok(high > 1.55 && high < 2.1, 'no stray geometry high above the floor')
    s.save()
    // Earlier saves can contain a roof height for a settled occupant.
    if (!reload) {
      const old = JSON.parse(saved)
      old.state.staff.find((a) => a.id === 'ray').z += 3.72
      saved = JSON.stringify(old)
    }
  }
})
