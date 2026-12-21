import test from 'node:test'
import assert from 'node:assert/strict'
import { initialFlight, step, neutral } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { bagPose } from '../src/games/chopperValley/medicalBag.ts'
import { framing, groundFollow } from '../src/games/chopperValley/view.ts'
import { lots } from '../src/games/chopperValley/wattle/plan.ts'
import { survey } from '../src/games/chopperValley/wattle/survey.ts'
import { rooms } from '../src/games/chopperValley/wattle/rooms.ts'
import { buildings } from '../src/games/chopperValley/buildings/inventory.ts'
import { floorPlan } from '../src/games/chopperValley/buildings/interiors.ts'
import { footing } from '../src/games/chopperValley/traversal.ts'

function approach(lot, x, y, level = 0) {
  const f = initialFlight({ ...survey, rooms }),
    p = f.pilot,
    s = lot.turn ? -1 : 1
  Object.assign(p, {
    mode: 'walking',
    focus: 1,
    x: lot.x + x * s,
    y: lot.y + y * s,
    z: lot.z + level,
    yaw: (-s * Math.PI) / 2,
  })
  stand(p)
  function tick(dy = 0) {
    step(f, { ...neutral(), walk: { x: 0, y: dy * s } })
  }
  tick()
  return { p, f, tick }
}

test('the live pilot enters and leaves both ends at every Wattle address with the roof intact for flight', () => {
  for (const lot of lots) {
    const floor = floorPlan(lot.id)
    for (const side of [1, -1]) {
      const door = side > 0 ? floor.entry : floor.rear
      const label = [lot.id, lot.x, side].join(' ')
      const roof = survey.ground(lot.x, lot.y)
      const { f, p, tick } = approach(lot, door.x, door.y + 0.37 * side)
      for (let i = 0; i < 110 && !f.rooms.name; i++) tick(-side)
      assert.ok(f.rooms.name, label)
      assert.equal(f.rooms.cut.lot, lot)
      assert.ok(f.rooms.cut.mesh.data.length > 0)
      assert.equal(p.z, lot.z + 0.075)
      assert.equal(survey.ground(lot.x, lot.y), roof)
      for (let i = 0; i < 100 && f.rooms.cut; i++) tick(side)
      assert.equal(f.rooms.cut, undefined, label)
      assert.equal(p.floor, survey.ground)
      assert.equal(p.z, lot.z)
    }
  }
})

test('an upper landing returns to the same stair and the pilot can reverse en route', () => {
  for (const lot of lots) {
    const layout = floorPlan(lot.id),
      stair = layout.stair
    if (!stair) continue
    const { p, f, tick } = approach(lot, stair.x, stair.d / 2 + 0.62, 0.075)
    const climb = (dir) => {
      const level = f.rooms.level + dir
      for (let i = 0; i < 400; i++) {
        const z = p.z
        tick(-dir * 0.8)
        assert.ok(Math.abs(p.z - z) < 0.06)
        if (f.rooms.level === level && Math.abs(p.y - lot.y) > stair.d / 2 + 0.36) break
      }
      assert.equal(f.rooms.level, level, lot.id)
      assert.ok(Math.abs(p.z - lot.z - 0.075 - layout.height * level) < 0.001)
    }
    for (let i = 0; i < 48; i++) tick(-0.8)
    assert.equal(f.rooms.name, 'Stairs')
    for (let i = 0; i < 55; i++) tick(0.8)
    assert.equal(f.rooms.level, 0)
    assert.equal(p.z, lot.z + 0.075)
    // All stairs run in the same direction. Stage the approach to
    // each flight separately and walk both ways through its landings.
    for (let level = 1; level < buildings[lot.id].floors; level++) {
      if (level > 1) {
        p.y = lot.y + (lot.turn ? -1 : 1) * (stair.d / 2 + 0.62)
        stand(p)
      }
      climb(1)
    }
    for (let level = buildings[lot.id].floors - 1; level > 0; level--) {
      if (level < buildings[lot.id].floors - 1) {
        p.y = lot.y - (lot.turn ? -1 : 1) * (stair.d / 2 + 0.62)
        stand(p)
      }
      climb(-1)
    }
  }
})

test('the landing fades with stair travel, holds at rest and reverses on the same treads', () => {
  for (const lot of lots.filter((l) => ['chalet', 'hotel'].includes(l.id))) {
    const { stair } = floorPlan(lot.id)
    const { f, tick } = approach(lot, stair.x, stair.d / 2 + 0.62, 0.075)
    const lower = f.rooms.cut.mesh
    let upper
    function weight() {
      const { mesh, landing } = f.rooms.cut
      if (landing) {
        upper ??= landing.mesh
        assert.equal(landing.mesh, upper)
        assert.equal(mesh, lower)
        assert.equal(f.rooms.name, 'Stairs')
        assert.ok(landing.opacity > 0 && landing.opacity < 1)
        return landing.opacity
      }
      assert.ok(mesh === lower || mesh === upper)
      return Number(mesh === upper)
    }
    function walk(dir, target) {
      for (let i = 0; i < 350; i++) {
        const previous = weight()
        tick(-dir * 0.6)
        const now = weight()
        assert.ok(Math.abs(now - previous) < 0.05)
        if (dir * (now - target) >= 0) return
      }
      assert.fail(lot.id + ' did not reach ' + target)
    }
    walk(1, 0.4)
    for (let i = 0; i < 30; i++) tick()
    const held = weight()
    assert.ok(held > 0 && held < 1)
    for (let i = 0; i < 60; i++) {
      tick()
      assert.equal(weight(), held)
    }
    walk(-1, 0)
    walk(1, 1)
    assert.equal(f.rooms.level, 0)
    for (let i = 0; i < 30; i++) tick(-0.6)
    assert.equal(f.rooms.level, 1)
    assert.equal(f.rooms.cut.mesh, upper)
    walk(-1, 0)
  }
})

test('no roof cut on top, no entry through a wall and no walking through furniture', () => {
  const lot = lots.findLast((l) => l.id === 'cabin')
  const { f, p, tick } = approach(lot, 0, 5)
  for (let i = 0; i < 95; i++) tick(-0.6)
  assert.ok(f.rooms.name)
  const item = floorPlan('cabin').props[0]
  assert.equal(footing(f, lot.x + item.x, lot.y + item.y, p.z), undefined)
  const wall = approach(lot, 1.65, 5)
  for (let i = 0; i < 80; i++) wall.tick(-0.75)
  assert.ok(wall.p.y > lot.y + 4)
  assert.equal(wall.f.rooms.cut, undefined)
  const roof = survey.ground(lot.x, lot.y) - lot.z
  assert.equal(approach(lot, 0, 0, roof).f.rooms.cut, undefined)
})

test('a crew member walks out at Gorge Bend while the roof stays on for a waiting pilot', () => {
  const lot = lots.findLast((l) => l.id === 'cabin')
  const { f, tick } = approach(lot, 1.8, 5.35)
  let opened = false,
    closed = false
  for (let i = 0; i < 740; i++) {
    tick()
    assert.equal(f.rooms.cut, undefined)
    if (f.rooms.open) opened = true
    if (opened && !f.rooms.open) closed = true
  }
  assert.ok(opened && closed)
})

for (const loaded of [false, true])
  test(
    'from the Gorge Bend seat through the cabin and onto the trail ' +
      (loaded ? 'carrying the kit' : 'at a run'),
    () => {
      const site = survey.pads.findIndex((p) => p.name === 'Gorge Bend')
      const cabin = lots.findLast((l) => l.id === 'cabin')
      const f = initialFlight({ ...survey, rooms }, site)
      const p = f.pilot
      function use() {
        for (let i = 0; i < 183; i++) step(f, { ...neutral(), interact: i === 0 })
      }
      use()
      let entries = 0,
        previous = false
      const walkTo = (x, y, speed) => {
        for (let i = 0; i < 1100; i++) {
          const dx = x - p.x,
            dy = y - p.y,
            dist = Math.hypot(dx, dy)
          if (dist < 0.08) return
          const scale = Math.min(speed, Math.sqrt(22 * dist) / 6.2) / dist
          step(f, { ...neutral(), walk: { x: dx * scale, y: dy * scale } })
          if (f.rooms.open && !previous) entries++
          previous = f.rooms.open
        }
        assert.fail('Blocked at ' + [p.x, p.y, p.z])
      }
      if (loaded) {
        walkTo(f.x + 4.56, f.y + 2.21, 0.5)
        use()
        assert.equal(f.kit.place, 'hands')
      }
      walkTo(cabin.x, cabin.y - 5.8, 1)
      walkTo(cabin.x, cabin.y - 0.1, 0.31)
      assert.equal(f.rooms.name, 'Living room')
      if (loaded) {
        use()
        assert.equal(f.kit.place, 'ground')
        assert.equal(f.kit.z, p.z)
        use()
        assert.equal(f.kit.place, 'hands')
      }
      walkTo(cabin.x, cabin.y + 6.9, 0.43)
      assert.equal(f.rooms.cut, undefined)
      assert.ok(entries >= 2)
      assert.equal(f.stopped, '')
    },
  )

test('reversing at the threshold fades the same roof back in without changing flight clearance', () => {
  const lot = lots.find((l) => l.id === 'hangar')
  const door = floorPlan(lot.id).entry
  const { tick, f } = approach(lot, door.x, door.y)
  const roof = survey.ground(lot.x, lot.y)
  for (let i = 0; i < 8; i++) tick()
  let focus = f.rooms.focus
  assert.ok(focus > 0 && focus < 1)
  let faded = false
  for (let i = 0; i < 80; i++) {
    tick(1)
    const now = f.rooms.focus
    assert.ok(Math.abs(now - focus) < 0.09)
    if (now > 0) assert.equal(f.rooms.showing.lot, lot)
    if (now < focus) faded = true
    focus = now
    assert.equal(survey.ground(lot.x, lot.y), roof)
  }
  assert.ok(faded)
  assert.equal(f.rooms.showing, undefined)
  assert.equal(focus, 0)
})

test('boots land flat on actual chalet treads and stay there until toe-off', () => {
  const lot = lots.find((l) => l.id === 'chalet'),
    { height, stair } = floorPlan(lot.id)
  const n = Math.ceil(height / 0.176),
    run = stair.d / n
  for (const speed of [0.18, 0.78, 1]) {
    const { p, f, tick } = approach(lot, stair.x, stair.d / 2 + 0.62, 0.075)
    let up = false,
      plants = 0
    for (let i = 0; i < 1300; i++) {
      const before = p.feet.map((a) => ({ ...a }))
      tick(up ? speed : -speed)
      if (f.rooms.level) up = true
      else if (up) break
      if (f.rooms.name !== 'Stairs') continue
      for (const [j, a] of p.feet.entries()) {
        const prev = before[j]
        const index = Math.floor((stair.d / 2 - (a.y - lot.y) * (lot.turn ? -1 : 1)) / run)
        if (index < 0 || index >= n) continue
        assert.ok(Math.hypot(a.y - prev.y, a.z + a.lift - prev.z - prev.lift) < 0.2)
        if (a.start) continue
        assert.ok(Math.abs(a.z - lot.z - 0.075 - (height * (index + 1)) / n) < 0.001)
        assert.equal(a.slope, 0)
        assert.equal(a.camber, 0)
        if (prev.start) plants++
        else assert.deepEqual([a.x, a.y, a.z], [prev.x, prev.y, prev.z])
      }
    }
    assert.ok(up && plants >= 12)
    assert.equal(f.rooms.level, 0)
  }
})

test('a loaded pivot takes weight on the treads and clears both rails', () => {
  const lot = lots.find((l) => l.id === 'chalet')
  const { stair } = floorPlan(lot.id)
  for (const [offset, speed, turn] of [
    [-0.44, 0.24, 102],
    [0.23, 1, 74],
    [0, 1, 56],
  ]) {
    const { p, f, tick } = approach(lot, stair.x + offset, stair.d / 2 + 0.62, 0.075)
    f.kit.place = 'hands'
    let plants = 0
    let landing
    for (let i = 0; i < 470; i++) {
      const before = p.feet.map((q) => ({ ...q }))
      tick(i < turn ? -speed : i < turn + 28 ? 0.67 : -1)
      if (f.rooms.level === 1) {
        assert.ok(landing)
        assert.equal(f.rooms.cut.mesh, landing)
        break
      }
      if (f.rooms.name !== 'Stairs') continue
      const stairs = p.tread(p.x, p.y)
      const bag = bagPose(f)
      const width = 0.17 * Math.abs(Math.cos(bag.yaw)) + 0.244 * Math.abs(Math.sin(bag.yaw))
      assert.ok(Math.abs(bag.x - stairs.center) + width < stair.w / 2 - 0.074)
      assert.ok(p.feet.some((boot) => !boot.start))
      if (Math.abs(p.y - lot.y) > stair.d / 2 - 0.5 && p.z > lot.z + 2) landing = f.rooms.cut.mesh
      for (const [n, boot] of p.feet.entries()) {
        const last = before[n]
        assert.ok(Math.hypot(boot.x - last.x, boot.y - last.y, boot.z + boot.lift - last.z - last.lift) < 0.2)
        const tread = p.tread(boot.x, boot.y)
        if (boot.start || !tread) continue
        assert.ok(Math.abs(tread.z - boot.z) < 0.001)
        for (const end of [-0.097, 0.219]) {
          const step = p.tread(boot.x + end * Math.cos(boot.yaw), boot.y + end * Math.sin(boot.yaw))
          if (step) assert.ok(step.z <= boot.z + 0.001)
        }
        if (last.start) plants++
        else assert.deepEqual([boot.x, boot.y, boot.z], [last.x, last.y, last.z])
      }
    }
    assert.ok(plants >= 7)
    assert.equal(f.rooms.level, 1)
  }
})

test('a cabin attendant yields the shared doorway and stays out of the loaded pilot’s path', () => {
  const lot = lots.find((l) => l.id === 'cabin'),
    entry = floorPlan(lot.id).entry
  for (const delay of [185, 334, 370, 608]) {
    const { p, f, tick } = approach(lot, entry.x, entry.y + 3.25)
    f.kit.place = 'hands'
    for (let i = 0; i < delay; i++) tick()
    for (let i = 0; i < 218; i++) {
      tick(-1)
      if (i > 12) assert.ok(p.speed > 2.25, `blocked after ${delay} ticks at ${i}`)
    }
    assert.ok(p.y < lot.y - 0.85)
    assert.ok(f.rooms.name)
  }
})

test('walking across the front of a closed door leaves it shut', () => {
  const lot = lots.find((l) => l.id === 'cabin')
  const { f, p, tick } = approach(lot, -1.5, 4.46)
  tick()
  for (let i = 0; i < 78; i++) {
    step(f, { ...neutral(), walk: { x: 1, y: 0 } })
    assert.equal(f.rooms.open, false)
    assert.equal(f.rooms.focus, 0)
    assert.equal(f.rooms.cut, undefined)
  }
  assert.ok(p.x > lot.x + 1)
})

test('an obstructing gable clears the pilot without opening the room or fading their footing', () => {
  const lot = lots.find((l) => l.id === 'cabin')
  const { entry } = floorPlan(lot.id)
  const { f, tick } = approach(lot, entry.x, entry.y + 0.36)
  const follow = groundFollow()
  function orbit(angle) {
    tick()
    const view = framing(f, 0, 1140, 680, false, false, angle, -0.04, 0, follow)
    return f.rooms.reveal(f, view)
  }
  assert.equal(orbit(0), 0)
  let previous = 0
  for (let i = 0; i < 190; i++) {
    const amount = orbit(Math.min(1, Math.min(i, 189 - i) / 61) * Math.PI)
    assert.ok(Math.abs(amount - previous) < 0.078)
    if (i === 95) {
      assert.ok(amount > 0.6)
      assert.equal(f.rooms.showing?.lot, lot)
      const view = framing(f, 0, 1140, 680, false, false, Math.PI, -0.04, 0, follow)
      assert.equal(f.rooms.reveal(f, view, 0.5), amount * 0.5)
    }
    assert.equal(f.rooms.cut, undefined)
    assert.equal(f.rooms.focus, 0)
    assert.equal(f.rooms.open, false)
    previous = amount
  }
  assert.equal(previous, 0)
  assert.equal(f.rooms.showing, undefined)
  const z = survey.ground(lot.x, lot.y) - lot.z
  const rooftop = approach(lot, 0, 0, z)
  const view = framing(rooftop.f, 0, 1140, 680, false, false, Math.PI)
  assert.equal(rooftop.f.rooms.reveal(rooftop.f, view), 0)
  assert.equal(rooftop.f.rooms.showing, undefined)
})

test('waiting for an exterior to fade never delays a doorway cutaway', () => {
  const lot = lots.find((l) => l.id === 'cabin')
  const { entry } = floorPlan(lot.id)
  const { f, tick } = approach(lot, entry.x, entry.y + 0.36)
  const view = framing(f, 0, 1140, 680, false, false, Math.PI)
  assert.equal(f.rooms.reveal(f, view, 0), 0)
  assert.equal(f.rooms.showing, undefined)
  for (let i = 0; i < 60; i++) tick(-1)
  assert.equal(f.rooms.reveal(f, view, 0), 1)
  assert.equal(f.rooms.showing?.lot, lot)
})
