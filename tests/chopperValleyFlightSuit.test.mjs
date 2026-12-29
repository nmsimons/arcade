import assert from 'node:assert/strict'
import test from 'node:test'
import { lines } from '../src/games/chopperValley/access.ts'
import { traveller } from '../src/games/chopperValley/crew.ts'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { flightSuit } from '../src/games/chopperValley/flightSuit.ts'
import { runSpeed, stand } from '../src/games/chopperValley/footwork.ts'
import { Mesh } from '../src/games/chopperValley/geometry.ts'
import { bagPose } from '../src/games/chopperValley/medicalBag.ts'
import { pilotId, walkSpeed } from '../src/games/chopperValley/pilot.ts'
import { outdoorPose } from '../src/games/chopperValley/traversalPose.ts'

function onFoot(x = 1, y = 54, yaw = 0, z = 0) {
  const f = initialFlight(undefined, 0, true)
  Object.assign(f.pilot, { x, y, z, yaw, mode: 'walking', focus: 1, parking: f.parking })
  stand(f.pilot, true)
  return f
}

// Inspect the posed triangles, including the waist turn and breathing.
// The upper arm, forearm and hand follow each leg in stamp order.
function jacket(f) {
  const p = f.pilot, pose = outdoorPose(p)
  const box = bagPose(f, pose)
  const m = new Mesh(), parts = []
  m.stamp = function (piece) {
    const start = this.data.length
    const root = this.transform([0, 0, 0])
    const up = this.transform([0, 0, 1])[2] - root[2]
    Mesh.prototype.stamp.call(this, piece)
    parts.push({ root, up, vertices: this.data.slice(start) })
  }
  traveller(m, f, [p.x, p.y, p.z], p.yaw, pilotId, pose)
  return { parts, box }
}

// Interior edges occur twice. An armhole or elbow should leave exactly
// the same open edges on the two pieces, even when one side is raised.
function boundary({ vertices }) {
  const edges = new Set()
  const point = i => vertices.slice(i, i + 3).map(n => Math.round(n * 1e5)).join(',')
  for (let i = 0; i < vertices.length; i += 15) {
    const a = point(i), b = point(i + 5), c = point(i + 10)
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const edge = p < q ? p + '/' + q : q + '/' + p
      if (!edges.delete(edge)) edges.add(edge)
    }
  }
  return edges
}

function checkSeams(f) {
  const { parts } = jacket(f)
  const body = boundary(parts[0])
  for (const i of [5, 11]) {
    const sleeve = boundary(parts[i]), cuff = boundary(parts[i + 1])
    const shoulder = [...sleeve].filter(edge => body.has(edge))
    assert.ok(shoulder.length >= 6, 'the upper sleeve must share an armhole with the jacket')
    assert.ok(cuff.size >= 6 && [...cuff].every(edge => sleeve.has(edge)), 'open seam at the elbow')
    assert.equal(sleeve.size, shoulder.length + cuff.size, 'unmatched edge in the sleeve')
  }
}

test('the cap has a closed rim and the pale crown ends at the bill', () => {
  const { head } = flightSuit(Mesh)
  const cap = [], cream = 0xfff0cc, orange = 0xf76012, under = 0xb8430f
  const brow = new Set(), bill = new Set()
  for (let i = 0; i < head.data.length; i += 5) {
    const [x, y, z, color, material] = head.data.slice(i, i + 5)
    if (color !== cream && color !== orange && color !== under) continue
    cap.push(x, y, z, color, material)
    if (x > .08 && z < .25) {
      if (color === cream) brow.add([x, y, z].join(','))
      if (color === orange) bill.add([x, y, z].join(','))
    }
  }
  assert.equal(boundary({ vertices: cap }).size, 0, 'open edge on the bill')
  assert.ok(brow.size >= 3 && [...brow].every(p => bill.has(p)), 'crown extends past the bill')
})

// Slice the actual triangles horizontally as seen from behind. A high,
// flat armpit leaves a wide strip of the case showing beside the ribs.
function outline({ vertices }, height, minX = -Infinity) {
  const cuts = []
  for (let i = 0; i < vertices.length; i += 15) {
    for (let j = 0; j < 15; j += 5) {
      const a = i + j, b = i + (j + 5) % 15
      const z = vertices[a + 2], end = vertices[b + 2]
      if ((z < height) === (end < height)) continue
      const t = (height - z) / (end - z)
      if (vertices[a] + (vertices[b] - vertices[a]) * t < minX) continue
      const y = vertices[a + 1]
      cuts.push(y + (vertices[b + 1] - y) * t)
    }
  }
  return [Math.min(...cuts), Math.max(...cuts)]
}

test('hair reaches the band at both temples and leaves the forehead clear', () => {
  const { data } = flightSuit(Mesh).head
  const hair = [], skin = []
  for (let i = 0; i < data.length; i += 15) {
    if ([0x4a3024, 0x623f30, 0x6a5040].includes(data[i + 3])) hair.push(...data.slice(i, i + 15))
    if (data[i + 3] === 0xdb9464) skin.push(...data.slice(i, i + 15))
  }
  // Just below the band and in front of the ears, hair covers skin.
  for (const z of [.193, .201, .205]) {
    const [left, right] = outline({ vertices: hair }, z, .08)
    const [a, b] = outline({ vertices: skin }, z, .08)
    assert.ok(left < a && right > b, `exposed temple under the cap at ${z}`)
  }
  const front = outline({ vertices: hair }, .222, .14)
  assert.equal(front[0], Infinity, 'hair shows between the brows and the bill')
})

test('the inside of each upper sleeve follows the ribs on a straight carry', () => {
  const f = onFoot()
  Object.assign(f.kit, { place: 'hands', freight: 'relay' })
  for (let i = 0; i < 100; i++) {
    if (i % 4 === 0) {
      const { parts } = jacket(f)
      const height = parts[0].root[2] + .25
      const [left, right] = outline(parts[0], height)
      const gaps = [left - outline(parts[5], height)[1], outline(parts[11], height)[0] - right]
      for (const gap of gaps) assert.ok(gap >= 0 && gap < .03, `underarm gap ${gap} at frame ${i}`)
    }
    step(f, { ...neutral(), walk: { x: walkSpeed / runSpeed, y: 0 } })
  }
})

test('both sleeves stay sewn to the jacket and cuffs through a stride, a lift and an overhead reach', () => {
  const f = onFoot()
  for (let i = 0; i < 95; i++) {
    if (i % 7 === 0) checkSeams(f)
    step(f, { ...neutral(), walk: { x: 1, y: 0 } })
  }
  const lift = onFoot()
  Object.assign(lift.kit, { place: 'ground', freight: 'relay', x: 1.65, y: 54, z: 0, yaw: 0 })
  step(lift, { ...neutral(), interact: true })
  for (let i = 0; i < 140 && lift.kit.transfer; i++) {
    if (i % 6 === 0) checkSeams(lift)
    step(lift, neutral())
  }
  assert.equal(lift.kit.place, 'hands')
  checkSeams(lift)
  const l = lines.find(line => line.ladder)
  const climb = onFoot(l.x - l.dx * .6, l.y - l.dy * .6, Math.atan2(l.dy, l.dx), l.base ?? 0)
  step(climb, { ...neutral(), interact: true })
  for (let i = 0; i < 70; i++) {
    if (i % 7 === 0) checkSeams(climb)
    step(climb, { ...neutral(), walk: { x: 0, y: 0, climb: 1 } })
  }
  assert.equal(climb.pilot.travel.mode, 'ladder')
})

test('elbows hang just outside the relay case handles when walking, turning and braking', () => {
  const f = onFoot()
  Object.assign(f.kit, { place: 'hands', freight: 'relay' })
  for (const [x, y] of [[0, 0], [walkSpeed / runSpeed, 0], [1, 0], [0, .6], [-1, 0], [1, 0], [0, 0]]) {
    for (let tick = 0; tick < 36; tick++) {
      step(f, { ...neutral(), walk: { x, y } })
      const { parts, box } = jacket(f)
      const c = Math.cos(box.yaw), s = Math.sin(box.yaw)
      for (const [side, i] of [[-1, 5], [1, 11]]) {
        const { root: shoulder } = parts[i], { root: elbow, vertices } = parts[i + 1], hand = parts[i + 2]
        const across = ([x, y]) => side * ((y - box.y) * c - (x - box.x) * s)
        const flare = across(elbow) - across(hand.root)
        assert.ok(flare >= 0 && flare < .055, 'elbow flared away from the handle')
        assert.ok(shoulder[2] - elbow[2] > .21, 'upper arm should hang down under load')
        assert.ok(hand.up > .9, 'wrist rolled around the handle')
        let gripping = false
        for (let j = 0; j < hand.vertices.length; j += 5) {
          const [x, y, z] = hand.vertices.slice(j, j + 3)
          const along = (x - box.x) * c + (y - box.y) * s
          if (Math.abs(along) < .081 && Math.abs(across([x, y]) - .245) < .017 && Math.abs(z - box.z - .201) < .021)
            gripping = true
        }
        assert.ok(gripping, 'the glove lost contact with its handle')
        for (let j = 0; j < vertices.length; j += 5) {
          const along = (vertices[j] - box.x) * c + (vertices[j + 1] - box.y) * s
          if (Math.abs(along) < .174 && vertices[j + 2] < box.z + .295)
            assert.ok(across(vertices.slice(j, j + 2)) >= .248, 'sleeve went through the case')
        }
      }
    }
  }
})
