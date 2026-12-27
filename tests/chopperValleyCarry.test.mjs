import test from 'node:test'
import assert from 'node:assert/strict'
import { practiceSession } from '../src/games/chopperValley/autosave.ts'
import { handleMark, rearOpening, rearPosition, takeSeat } from '../src/games/chopperValley/boarding.ts'
import { walkAt } from '../src/games/chopperValley/buildings/walking.ts'
import { local, worldPoint } from '../src/games/chopperValley/buildings/axes.ts'
import { jambInset } from '../src/games/chopperValley/buildings/rooms.ts'
import { riverside } from '../src/games/chopperValley/district.ts'
import { deck, footbridge } from '../src/games/chopperValley/footbridge.ts'
import { cockpitPose } from '../src/games/chopperValley/cabin.ts'
import { carryPose } from '../src/games/chopperValley/carryPose.ts'
import { traveller } from '../src/games/chopperValley/crew.ts'
import { slideOffset, slideTravel } from '../src/games/chopperValley/doors.ts'
import { neutral } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { Mesh } from '../src/games/chopperValley/geometry.ts'
import { pilotId } from '../src/games/chopperValley/pilot.ts'
import { outdoorPose } from '../src/games/chopperValley/traversalPose.ts'
import { fishingPier } from '../src/games/chopperValley/valley.ts'

function rescue(name) {
  const session = practiceSession(name)
  const f = session.flight, p = f.pilot
  const job = f.day.jobs.find(j => j.rescue)
  const [person] = f.staff.splice(f.staff.findIndex(a => a.profile.id === job.rescue.id), 1)
  person.trip = undefined
  job.rescue.stage = 'guide'
  f.carry = { person }
  function place(x, y, z, yaw) {
    Object.assign(p, { x, y, z, yaw })
    f.rooms.resume(f, 0)
    stand(p, true)
  }
  function tick(x = 0, y = 0, interact = false) {
    session.tick({ ...neutral(), walk: { x, y }, interact }, 0)
  }
  return { f, p, job, place, tick }
}

// Keep the actual boots, cuffs, pack and head in traveller stamp order
// so the support checks can identify the forearms and hands.
function bodies(f) {
  const p = f.pilot
  const pilot = outdoorPose(p)
  const patient = carryPose(f, pilot, side => cockpitPose(side, 0, false, true).pose)
  const mesh = new Mesh()
  let parts = []
  mesh.stamp = function (piece) {
    const start = this.data.length
    Mesh.prototype.stamp.call(this, piece)
    parts.push(this.data.slice(start))
  }
  traveller(mesh, f, patient.position, patient.yaw, 0, patient.pose, f.carry.person)
  const carried = parts
  parts = []
  traveller(mesh, f, [p.x, p.y, p.z], p.yaw, pilotId, pilot)
  return { carried, pilot: parts, vertices: mesh.data }
}

// A separating plane between each pair of rigid parts rules out deep
// intersections. Allow a little contact where the gloves bear weight.
const directions = [[1,0,0], [0,1,0], [0,0,1]]
for (let i = 0; i < 96; i++) {
  const z = i / 96, r = Math.sqrt(1 - z * z)
  directions.push([r * Math.cos(2.4*i), r * Math.sin(2.4*i), z])
}
function span(part, [x,y,z]) {
  let lo = Infinity, hi = -Infinity
  for (let i = 0; i < part.length; i += 5) {
    const v = part[i]*x + part[i+1]*y + part[i+2]*z
    lo = Math.min(lo,v)
    hi = Math.max(hi,v)
  }
  return [lo,hi]
}
function checkContact({ carried, pilot }) {
  for (const a of carried) for (const b of pilot) {
    assert.ok(directions.some(dir => {
      const [u,v] = span(a,dir), [x,y] = span(b,dir)
      return Math.min(v-x, y-u) < .03
    }), 'patient intersects the pilot by more than 3 cm')
  }
}

function close(a, b, gap) {
  for (const dir of directions) {
    const [u,v] = span(a,dir), [x,y] = span(b,dir)
    assert.ok(Math.max(x-v, u-y) < gap, 'lost support during the carry')
  }
}

test('both sleeves meet the jacket high on the shoulder while Jason carries Paz', () => {
  const { f, p } = rescue('two-flashes')
  Object.assign(p, { mode: 'walking', focus: 1, x: 0, y: 0, z: 0, yaw: 0 })
  stand(p, true)
  const { pilot } = bodies(f)
  const collar = span(pilot[0], [0, 0, 1])[1]
  // Look at the seam on each side of the chest. The lifted elbow can
  // otherwise hide a low sleeve root when measuring the whole arm.
  for (const [side, sleeve] of [[-1, pilot[5]], [1, pilot[11]]]) {
    let top = -Infinity
    for (let i = 0; i < sleeve.length; i += 5) {
      const across = side * sleeve[i + 1]
      if (across > .16 && across < .25) top = Math.max(top, sleeve[i + 2])
    }
    assert.ok(collar - top < .075 && collar > top, 'sleeve should slope gently from the collar')
  }
})

test('the pilot can support every build, including packs and slings on either side', () => {
  const { f, p } = rescue('arm')
  Object.assign(p, { x: 0, y: 0, yaw: 0, z: 0 })
  stand(p, true)
  const injuries = [
    { kind: 'head' },
    ...[-1, 1].flatMap(side => [{ kind: 'arm', side }, { kind: 'leg', side }]),
  ]
  for (const person of [f.carry.person, ...f.staff]) {
    f.carry = { person }
    for (const injury of injuries) {
      person.injury = injury
      checkContact(bodies(f))
    }
  }
})

for (const name of ['arm','head','cliff']) {
  test(name + ' carry clears both cabin doors, including the approach and sliding panel', () => {
    for (const side of [-1,1]) {
      const { f, place, tick } = rescue(name)
      const q = rearPosition(f, side, 2.48, -2.28)
      place(q.x, q.y, f.z, f.yaw - side * Math.PI / 2)
      const c = Math.cos(f.yaw), s = Math.sin(f.yaw)
      function transfer(kind) {
        tick(0,0,true)
        assert.equal(f.carry.move.kind, kind)
        for (let k = 0; f.carry?.move; k++) {
          assert.ok(k < 340, 'stalled ' + kind)
          if (k % 5 === 0) {
            const pair = bodies(f)
            checkContact(pair)
            const v = pair.vertices
            const open = rearOpening(f,side), outer = slideOffset(open), travel = slideTravel(open)
            for (let i = 0; i < v.length; i += 5) {
              const x = v[i] - f.x, y = v[i+1] - f.y, z = v[i+2] - f.z
              const along = c*x + s*y, across = side*(c*y - s*x)
              if (across > .93 && across < 1.06 && z > .69 &&
                (along < -1.625 || along > -.275 || z < .84 || z > 2.15))
                assert.fail(kind + ' crossed a jamb, sill or rail at tick ' + k)
              if (across > .91 + outer && across < 1.075 + outer && z > .84 &&
                along > -1.625 - travel && along < -.275 - travel)
                assert.fail(kind + ' crossed the moving slider at tick ' + k)
            }
          }
          tick()
        }
      }
      transfer('load')
      assert.equal(f.rider.side, side)
      tick(0,0,true)
      for (let i = 0; i < 180; i++) tick()
      assert.equal(rearOpening(f,side), 0)
      transfer('out')
      assert.equal(f.carry.person.profile.id, f.day.jobs[f.day.selected].rescue.id)
    }
  })
}

test('after brushing either skid the pilot reaches forward for Sam and draws him against the chest', () => {
  for (const side of [-1, 1]) {
    const { f, p, job, place, tick } = rescue('mine-trail')
    Object.assign(f, { x: 0, y: 0, z: 0, yaw: -Math.PI / 2 })
    const mark = handleMark(f, side)
    place(mark.x, mark.y, 0, mark.yaw)
    const { person } = f.carry
    f.carry = null
    job.rescue.stage = 'pickup'
    takeSeat(f, { person, mode: 'riding', assisted: true, side, path: [], clock: 0, ground: 0, wait: 0 })
    for (let k = 0; k < 36; k++) tick(-side * .6)
    for (let k = 0; k < 21; k++) tick()
    assert.ok(p.travel.passage.wall.gap < .35)
    tick(0, 0, true)
    assert.equal(f.carry.move.kind, 'out')
    for (let k = 0; f.carry.move; k++) {
      assert.ok(k < 240)
      if (f.carry.move.time > .5 && k % 4 === 0) {
        const pair = bodies(f)
        checkContact(pair)
        // Check the rendered gloves, after the arm solver has applied any wall contact.
        const face = [Math.cos(p.yaw), Math.sin(p.yaw), 0]
        const origin = p.x * face[0] + p.y * face[1]
        for (const glove of [pair.pilot[7], pair.pilot[13]])
          assert.ok(span(glove, face)[0] > origin + .14, 'arm folded behind the pilot')
      }
      tick()
    }
    assert.equal(f.carry.person.profile.id, 'sam')
    for (let k = 0; k < 100; k++) {
      if (k % 6 === 0) {
        const pair = bodies(f)
        checkContact(pair)
        const { carried, pilot } = pair
        close(carried[0], pilot[0], .08) // jacket to shirt, without the padding of a vest
        close(carried[1], pilot[7], .03) // pack to supporting glove
        close(carried[9], pilot[12], .04) // thigh to forearm
      }
      if (k < 52) tick(side, 0)
      else if (k < 80) tick(0, 1)
      else tick()
    }
  }
})

test('Jason keeps his palm against Lucia’s back through the first step, a turn and a stop', () => {
  const { f, place, tick } = rescue('arm')
  const { end, height, sides } = fishingPier
  place((sides[0] + sides[1]) / 2, end + 1, height, Math.PI / 2)
  assert.equal(f.carry.person.profile.id, 'lucia')
  for (let i = 0; i < 190; i++) {
    if (i % 4 === 0) {
      const pair = bodies(f)
      const { carried, pilot } = pair
      checkContact(pair)
      close(carried[0], pilot[7], .01) // left hand on the back
      close(carried[0], pilot[6], .035) // forearm under the back
      close(carried[0], pilot[0], i < 70 ? .032 : .066) // jackets
      close(carried[8], pilot[12], .03) // thigh on the other forearm
    }
    if (i < 70) tick(0, 1)
    else if (i < 102) tick(1, 0)
    else if (i < 140) tick(-1, 0)
    else tick()
  }
})

test('a steady carry along the fishing pier does not weave or brake between opposing posts', () => {
  const { end, height, shore, sides, rows, cap, radius } = fishingPier
  for (const dir of [-1, 1]) {
    const { f, p, place, tick } = rescue('arm')
    const x = (sides[0] + sides[1]) / 2, yaw = dir * Math.PI / 2
    place(x, dir > 0 ? end + 1 : shore - .2, height, yaw)
    for (let i = 0; dir > 0 ? p.y < shore - .1 : p.y > end + .6; i++) {
      assert.ok(i < 360)
      tick(0, dir * .24)
      assert.ok(Math.abs(p.x - x) < .001 && Math.abs(p.yaw - yaw) < .001)
      if (i > 10 && p.y < shore - .9 && p.y > end + .9) assert.ok(p.speed > 1.94)
      if (i % 4) continue
      const v = bodies(f).vertices
      for (let k = 0; k < v.length; k += 5) {
        if (v[k+2] > cap) continue
        for (const side of sides) for (const row of rows)
          if (Math.hypot(v[k]-side, v[k+1]-row) < radius) assert.fail('boot hit a mooring post')
      }
    }
  }
})

test('a turn and a lateral step on the suspension bridge keep the patient between the ropes', () => {
  const { f, p, place, tick } = rescue('cliff')
  const { x, y, w } = footbridge
  place(x, y, deck(y), Math.PI / 2)
  for (const [dx,dy] of [[1,0],[0,-1],[-1,0],[0,1]]) {
    for (let i = 0; i < 48; i++) {
      tick(dx,dy)
      if (i % 4) continue
      const pair = bodies(f)
      checkContact(pair)
      for (let j = 0; j < pair.vertices.length; j += 5)
        if (Math.abs(pair.vertices[j] - x) > w - .056) assert.fail('crossed the handrail')
    }
  }
  assert.ok(Math.abs(p.x - x) < .18)
})

test('approaching either end of the bridge off centre clears the timber posts and their bases', () => {
  const { x, y, w, half, h } = footbridge
  for (const dir of [-1, 1]) {
    const { f, p, place, tick } = rescue('cliff')
    const end = y - dir * half
    function checkPortal() {
      const v = bodies(f).vertices
      for (let j = 0; j < v.length; j += 5) {
        const dx = Math.abs(Math.abs(v[j] - x) - w), dy = Math.abs(v[j+1] - end)
        const z = v[j+2] - h
        if (z < .3 && dx < .32 && dy < .49) assert.fail('hit the base of the post')
        if (z >= .3 && dx < .15 && dy < .17) assert.fail('hit the timber post')
      }
    }
    place(x + .7, end - dir * 2.45, h, dir * Math.PI / 2)
    for (let i = 0; i < 165; i++) {
      tick(0, dir)
      if (i % 3 === 0 && Math.abs(p.y - end) < 1.3) checkPortal()
    }
    assert.ok((p.y - end) * dir > 1)
    place(x, end - dir * .65, h, dir * Math.PI / 2)
    for (let i = 0; i < 45; i++) {
      tick(1, 0)
      if (i % 3 === 0) checkPortal()
    }
  }
})

test('a feet-first lift clears either extended leg before the pilot steps in', () => {
  for (const side of [-1, 1]) {
    const { f, job, place, tick } = rescue('cliff')
    const { person } = f.carry
    f.carry = null
    f.staff.push(person)
    job.rescue.resting = f.time - 2
    person.injury = { kind: 'leg', side }
    Object.assign(person, { x: -83, y: 50, z: 0, yaw: 0 })
    stand(person)
    place(-81.47, 50, 0, Math.PI)
    tick(0,0,true)
    assert.equal(f.carry.move.kind, 'lift')
    for (let i = 0; f.carry.move; i++) {
      assert.ok(i < 220)
      if (i % 4 === 0) checkContact(bodies(f))
      tick()
    }
    assert.equal(f.carry.person, person)
  }
})

test('lifting a seated hiker on a slope brings their boots in from the bridge cables', () => {
  const { x, y, w } = footbridge
  for (const side of [-1, 1]) {
    const { f, p, job, place, tick } = rescue('cliff')
    const { person } = f.carry
    f.carry = null
    f.staff.push(person)
    job.rescue.resting = f.time - 2
    const seat = y + 16 * side
    Object.assign(person, { x: x + side * .5, y: seat, z: deck(seat), yaw: Math.PI / 2 })
    stand(person)
    place(person.x, seat + 3, deck(seat + 3), -Math.PI / 2)
    for (let i = 0; i < 92; i++) tick(0, -1)
    assert.ok(p.y > seat + 1.25)
    tick(0, 0, true)
    assert.equal(f.carry.move.kind, 'lift')
    for (let i = 0; f.carry.move; i++) {
      assert.ok(i < 220)
      if (i % 3 === 0) {
        const pair = bodies(f)
        checkContact(pair)
        for (let j = 0; j < pair.vertices.length; j += 5) {
          if (Math.abs(pair.vertices[j] - x) > w - .056) assert.fail('lift crossed the bridge cables')
        }
      }
      tick()
    }
    assert.ok(Math.abs(p.x - x) < .02)
  }
})

test('reversing on the Treatment sill backs the patient through without pivoting into the jamb', () => {
  const { f, p, place, tick } = rescue('cliff')
  const { lot, direction } = riverside.surgery
  const start = worldPoint(lot, 0, -2.82)
  place(start.x, start.y, .075, lot.turn - Math.PI / 2)
  for (let i = 0; i < 80; i++) tick(-direction,0)
  assert.equal(f.rooms.name, 'Treatment')
  for (let i = 0; i < 82; i++) {
    tick(direction,0)
    if (Math.abs(local(lot, p.x, p.y).x + 1.26) < .42) assert.ok(Math.cos(p.yaw - lot.turn) < -.95)
  }
  assert.ok(local(lot, p.x, p.y).x > -.63)
})

test('carry through the hospital entrance and turn into Treatment off centre, then reach the cot', () => {
  const lot = riverside.surgery.lot
  const { walls, doors } = walkAt(lot)(0).floor
  const entrance = doors.findIndex(d => d.outside && d.y > 0 && d.x === 0)
  // A later arrival meets the two staff members at the same turn.
  for (const [name, delay] of [['head',0],['arm',0],['cliff',0],['mine-trail',0],['head',90],['cliff',95]]) {
    const { f, p, job, place, tick } = rescue(name)
    Object.assign(f, { x: 0, y: 0, z: 0 })
    job.aboard = true
    job.rescue.stage = 'escort'
    const start = worldPoint(lot, name === 'arm' ? -.76 : .76, 8)
    place(start.x, start.y, 0, lot.turn - Math.PI / 2)
    for (let i = 0; i < delay; i++) tick()
    const sal = f.staff.find(a => a.profile.id === 'sal')
    const anita = f.staff.find(a => a.profile.id === 'anita')
    function check() {
      assert.ok(Math.hypot(sal.x - anita.x, sal.y - anita.y) > .48, 'both staff chose the same space')
      const pair = bodies(f)
      checkContact(pair)
      const v = pair.vertices
      // The hospital doors swing into the lobby on arrival. Both
      // people have to pass between the open leaves.
      for (let j = 0; j < v.length; j += 5) {
        const q = local(lot, v[j], v[j+1])
        if (q.y > 4.14 && q.y < 5.14 && Math.abs(q.x) > .9)
          assert.fail(name + ' clipped an open door in the lobby')
      }
      for (const b of walls) {
        const { x, y } = worldPoint(lot, b.x, b.y)
        const w = b.w/2 + jambInset, d = b.d/2 + jambInset
        if (Math.abs(p.x - x) > w + 1 || Math.abs(p.y - y) > d + 1) continue
        for (let j = 0; j < v.length; j += 5)
          if (Math.abs(v[j] - x) < w && Math.abs(v[j+1] - y) < d)
            assert.fail(name + ' touched a frame at ' + [v[j],v[j+1]])
      }
    }
    // Hold a straight heading from an offset start, then aim for the
    // end of the corridor and cut left toward the treatment aisle.
    for (let i = 0; local(lot, p.x, p.y).y > 4; i++) {
      assert.ok(i < 240, 'blocked at the entrance')
      tick(0,-riverside.surgery.direction)
      const depth = local(lot, p.x, p.y).y
      if (depth > 5.25 && depth < 6) {
        assert.equal(f.rooms.showing?.lot, lot)
        assert.equal(f.rooms.interior, 1)
        assert.equal(f.rooms.name, '')
      }
      if (Math.abs(depth - doors[entrance].y) < .22)
        assert.ok(f.rooms.openings.get(lot).leaves.get(entrance) < -.8, 'doors open into the lobby')
      if (i % 4 === 0) check()
    }
    for (const { x, y } of [worldPoint(lot, 0, -2.77), worldPoint(lot, -3.21, -3.06)]) {
      for (let k = 0; Math.hypot(x-p.x, y-p.y) > .185; k++) {
        assert.ok(k < 410, 'blocked at ' + [p.x,p.y])
        tick(x-p.x, y-p.y)
        if (k % 5 === 0) check()
      }
    }
    assert.equal(f.rooms.name, 'Treatment')
    tick(0,0,true)
    for (let k = 0; f.carry; k++) {
      assert.ok(k < 330, 'blocked on the way to the cot')
      if (k % 5 === 0) check()
      tick()
    }
    assert.equal(job.rescue.stage, 'treated')
  }
})
