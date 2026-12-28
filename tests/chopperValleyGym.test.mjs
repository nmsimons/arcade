import { airport } from '../src/games/chopperValley/airport.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { jog } from './helpers/chopper-valley-pilot.mjs'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import {
  climbingWall,
  cliff,
  practiceTree,
  practiceRope,
  span,
  swings,
  swingLandings,
  tower,
} from '../src/games/chopperValley/gym.ts'
import { shelves, splitRock } from '../src/games/chopperValley/crag.ts'
import { ground, naturalGround } from '../src/games/chopperValley/valley.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { support } from '../src/games/chopperValley/traversal.ts'
import { outdoorPose } from '../src/games/chopperValley/traversalPose.ts'
import { pilotId } from '../src/games/chopperValley/pilot.ts'
import { LiveMesh, Mesh } from '../src/games/chopperValley/geometry.ts'
import { traveller, yardLines } from '../src/games/chopperValley/crew.ts'
import { along, cord, integrate, intercept, sweep } from '../src/games/chopperValley/cord.ts'

const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))
const close = (a, b, epsilon = 0.001) => assert.ok(Math.abs(a - b) <= epsilon, a + ' versus ' + b)
const ahead = Math.PI / 2

test('Blackwood and Kestrel Field can run together with independent geometry and starts',async()=>{
  const {atStation,stations}=await import('../src/games/chopperValley/training.ts')
  const {nearLine}=await import('../src/games/chopperValley/traversal.ts')
  const {obstruction,coverAt}=await import('../src/games/chopperValley/valley.ts')
  const {ridge}=await import('../src/games/chopperValley/practiceRidge.ts')
  const normal=initialFlight()
  const gym=initialFlight(airport)
  for (const f of [gym,normal,gym,normal]) {
    for(const b of [tower,climbingWall,...swingLandings]) {
      // The southern pair of platforms overlaps the hospital roof in Blackwood.
      const roof = b === swingLandings[1] || b === swingLandings[2]
      const height = ground(b.x,b.y)
      if (roof) assert.ok(height > 4.2 && height < 4.3)
      else assert.equal(height,0)
      assert.equal(support(b.x,b.y,f.parking),f.training ? b.h : height)
      assert.equal(obstruction(b.x,b.y,0,f.parking)>0,f.training)
    }
    assert.equal(f.terrain(ridge.x,ridge.y),f.training?ridge.h:0)
    assert.equal(!!coverAt(span.x,span.y,f.training),f.training)
    assert.equal(f.parking.cars.some(c=>c.training),f.training)
    assert.equal(!!nearLine({...practiceRope,z:0,parking:f.parking}),f.training)
  }
  for (const [i,s] of stations.entries()) {
    const f=initialFlight(airport, 0, true)
    atStation(f,i)
    for (let n=0;n<90;n++) step(f,neutral())
    const p=f.pilot
    assert.equal(p.mode,s.id==='helipad'?'seated':'walking')
    if (s.id==='helipad') continue
    close(p.x,s.x)
    close(p.y,s.y)
    close(p.z,s.z)
    assert.equal(p.travel.mode,'ground')
    assert.equal(f.grounded,true)
  }
})
const blackwood = null
function outside(x, y, yaw = ahead, region = airport) {
  const f = initialFlight(region ?? undefined),
    p = f.pilot
  p.parking=f.parking
  Object.assign(p, { x, y, yaw, z: support(x, y,f.parking), mode: 'walking', focus: 1 })
  stand(p)
  function tick(walk = {}, use = false) {
    step(f, { ...neutral(), walk: jog(walk), interact: use })
  }
  function advance(n, walk) {
    for (let i = 0; i < n; i++) tick(walk)
  }
  const mesh = new Mesh()
  function joints() {
    const points = []
    mesh.stamp = () => points.push(mesh.transform([0, 0, 0]))
    traveller(mesh, f, [p.x, p.y, p.z], p.yaw, pilotId, outdoorPose(p))
    assert.ok(points.length >= 14)
    return points
  }
  return { f, p, t: p.travel, tick, advance, joints }
}

test('the two-rope crossing keeps the load taut, trails slack after each release and sleeps', () => {
  const { p, t, tick } = outside(swings[0].x, 22.62)
  let release = 0,
    peak = 0,
    tail = 0
  const caught = []
  for (let i = 0; i < 530; i++) {
    const holding = t.pendulum
    const jump = holding ? t.time > 0.25 : i >= 27
    tick({ y: caught.length === 2 && p.y >= 36.91 ? 0 : 1, jump: jump && p.y < 36.53 })
    const q = t.pendulum
    if (q && !holding) caught.push(q.line)
    if (holding && !q) {
      release++
      assert.ok(p.vy > 3.5 && t.vz > 2.8)
    }
    if (q) {
      const body = t.cords.find((r) => r.line === q.line)
      assert.ok(body)
      assert.ok(distance([q.x, q.y, q.z], along(body, q.length)) < 0.001)
      close(Math.hypot(q.x - q.line.x, q.y - q.line.y, q.z - q.line.top), q.length)
      tail = Math.max(tail, Math.abs(q.y - body.p[body.n][1]))
    }
    if (i < 64) assert.equal(t.cords.length, 0)
    peak = Math.max(peak, t.cords.length)
    for (const r of t.cords) {
      assert.deepEqual(r.p[0], [r.line.x, r.line.y, r.line.top])
      let length = 0
      for (let j = 1; j <= r.n; j++) {
        const d = distance(r.p[j], r.p[j - 1])
        close(d, r.at[j] - r.at[j - 1], 0.012)
        length += d
        assert.ok(r.p[j][2] >= 0.09 && r.p[j][2] < r.line.top + 0.02)
      }
      close(length, r.length, 0.013)
    }
  }
  assert.deepEqual(caught, swings)
  assert.equal(release, 2)
  assert.ok(tail > 1)
  assert.equal(peak, 2)
  assert.equal(t.cords.length, 0)
  assert.equal(t.mode, 'ground')
  close(p.z, swingLandings[1].h)
})

test('a hand finds the moving strand by material length and slack can go weightless', () => {
  const r = cord({ x: 0, y: 0, top: 8 }, 8, 7.1)
  const load = { x: 1.5, y: 0, z: 6, length: 2.5 }
  integrate(r, load, 1 / 60)
  const grip = intercept(r, 1, 0, 7)
  close(grip.length, 1.25)
  close(grip.x, 0.75)
  const taut = new Mesh()
  sweep(taut, r, 0.04, 0xffffff)
  assert.equal(taut.data.length, (r.n - r.held + 1) * 5 * 6 * 5)
  load.z += 0.23
  integrate(r, load, 1 / 60)
  assert.equal(r.straight, 0)
  close(distance(r.p[r.held], [load.x, load.y, load.z]), 0)
  assert.ok(
    r.p.some((b, i) => i > 0 && i < r.held && Math.abs(b[0] - (r.at[i] * load.x) / load.length) > 0.005),
  )
})

test('still ropes reuse the identical world mesh and distant activity consumes no particle steps', () => {
  const { f, p, t, tick } = outside(swings[0].x, swings[0].y)
  const mesh = new LiveMesh()
  const source = new Mesh()
  yardLines(source, f)
  for (let i = 0; i < 2; i++) {
    mesh.length = 0
    yardLines(mesh, f)
    assert.deepEqual(mesh.buffer.slice(0, mesh.length), Float32Array.from(source.data))
  }
  tick()
  assert.equal(t.cords.length, 1)
  p.y += 28
  tick()
  assert.equal(t.cords.length, 0)
})

test('the fixed line takes a shorter loaded run with each stroke and keeps swinging below the boots', () => {
  const { x, y } = practiceRope
  const { p, t, tick } = outside(x + 0.47, y, Math.PI)
  let long,
    short,
    flex = 0
  for (let i = 0; i < 485; i++) {
    tick({ climb: i > 46 ? 1 : 0, across: i < 40 ? 0.65 : 0 }, i === 0)
    const r = t.cords[0]
    if (t.mode !== 'rope') continue
    if (i === 52) long = r.straight
    if (p.z > 5) short = r.straight
    const end = r.p[r.n]
    const extension = ((r.p[r.held][1] - y) * r.length) / r.at[r.held]
    flex = Math.max(flex, Math.abs(end[1] - y - extension))
    close(Math.hypot(...r.p[r.held].map((v, k) => v - r.p[0][k])), r.at[r.held])
  }
  assert.ok(long > 16 && short <= 6 && flex > 0.15)
  assert.equal(t.mode, 'ground')
  close(p.z, climbingWall.h)
  assert.equal(t.cords.length, 0)
})

test('the traverse moves from a loaded boot to a free hang and back without interrupting the hands', () => {
  const { t, tick, p, joints } = outside(-5, 37.01, -ahead)
  let previous = joints(),
    braced = 0,
    free = 0
  for (let i = 0; i < 608; i++) {
    tick({ drop: i === 0, across: i > 85 && i < 535 ? -1 : 0, climb: i >= 542 ? 1 : 0 })
    const pose = joints()
    if (i > 96 && i < 518) {
      assert.equal(t.mode, 'hang')
      assert.ok([7, 13].some((k) => distance(previous[k], pose[k]) < 0.001))
      const moving = Math.min(...[4, 10].map((k) => distance(previous[k], pose[k])))
      if (Math.abs(p.x - span.x) > span.w + 0.48 && moving < 0.003) braced++
      if (Math.abs(p.x - span.x) < span.w - 0.57 && moving > 0.013) free++
      for (const k of [3, 4, 9, 10]) assert.ok(distance(previous[k], pose[k]) < 0.16)
    }
    previous = pose
  }
  assert.equal(t.mode, 'ground')
  assert.ok(p.x > 4.45)
  close(p.z, span.h)
  assert.ok(braced > 10 && free > 86, [braced, free].join(','))
})

test('a held jump climbs tall faces while keeping one glove planted right to the rim', () => {
  for (const [x, y, goal, face, region] of [
    [climbingWall.x, 18, climbingWall.h, ahead, airport],
    [tower.x, 31.1, tower.h, -ahead, airport],
    [cliff.x, 29.7, cliff.h, -ahead, airport],
    [-4, -72, 6, Math.PI, blackwood],
  ]) {
    const { tick, p, t, joints } = outside(x, y, face, region)
    let previous = joints(),
      time = 0,
      mask = 0
    for (let i = 0; i < 370; i++) {
      const drive = t.mode !== 'mantle' && p.z < goal - 0.01
      tick({
        x: drive ? Math.cos(face) : 0,
        y: drive ? Math.sin(face) : 0,
        jump: i >= 15 && i < 98,
        climb: 1,
      })
      const next = joints()
      if (t.mode === 'climb' && t.time > 0.37) {
        const left = distance(previous[7], next[7])
        const right = distance(previous[13], next[13])
        assert.ok(Math.min(left, right) < 0.002)
        if (left > 0.031) mask |= 1
        if (right > 0.031) mask |= 2
        time++
      }
      if (t.mode === 'hang' || t.mode === 'climb') {
        for (const k of [6, 7, 12, 13]) assert.ok(distance(previous[k], next[k]) < 0.265)
      }
      previous = next
    }
    assert.ok(time > 34)
    assert.equal(mask, 3)
    assert.equal(t.mode, 'ground')
    close(p.z, goal)
  }
})

test('turning around the fork changes the launch bearing without a one-frame wrist correction', () => {
  const { x, y } = practiceTree
  const { p, t, tick, joints } = outside(x, y - 3.82)
  for (let i = 0; i < 232; i++) {
    tick({
      y: i < 134 ? 1 : 0,
      climb: i < 134 ? 1 : 0,
      across: i >= 154 && i < 214 ? 1 : 0,
      jump: i >= 15 && i < 96,
    })
  }
  assert.equal(t.mode, 'tree')
  assert.ok(p.z > 3 && p.yaw < -0.28)
  const planted = joints()
  tick({ jump: true })
  assert.equal(t.mode, 'air')
  assert.ok(p.vx < -2.6 && t.vz > 5)
  const released = joints()
  for (const k of [6, 7, 12, 13]) assert.ok(distance(planted[k], released[k]) < 0.04)
  for (let i = 0; i < 72; i++) tick()
  assert.equal(t.mode, 'ground')
  assert.ok(p.x < x - 2)
})

test('a high hang can feed out line, brake, climb back to the rim or push away', () => {
  for (const choice of ['top', 'jump', 'drop', 'down']) {
    const { tick, advance, p, t } = outside(climbingWall.x, climbingWall.y - climbingWall.d + 0.45, -ahead)
    tick({ drop: true })
    advance(82)
    assert.equal(t.mode, 'hang')
    advance(37, { climb: -1 })
    assert.equal(t.mode, 'abseil')
    assert.ok(t.vz < -4 && t.lifeline)
    advance(18)
    const stop = p.z
    advance(36)
    close(p.z, stop)
    assert.ok(stop > 2 && stop < climbingWall.h - 2.7)
    if (choice === 'jump' || choice === 'drop') {
      tick({ jump: choice === 'jump', drop: choice === 'drop' })
      assert.equal(t.mode, 'air')
      assert.ok(choice === 'jump' ? t.vz > 4 : t.vz <= 0)
      advance(134)
    } else {
      const top = choice === 'top'
      advance(228, { climb: top ? 1 : -1 })
      close(p.z, top ? climbingWall.h : 0)
    }
    assert.equal(t.mode, 'ground')
    assert.equal(t.descent, null)
    assert.equal(t.lifeline, null)
  }
})

test('the descent follows real terrain, with the hands, knees and both boot soles clear of the slope', () => {
  for (const [x, y, yaw] of [
    [-135, -91, 0.43],
    [375, -301, 2.9],
  ]) {
    const { f, tick, p, t, joints } = outside(x, y, yaw, blackwood)
    const height = p.z
    let last = joints(),
      line = 0,
      under = 0
    const m = new LiveMesh()
    for (let i = 0; i < 484; i++) {
      tick({ drop: i === 1, climb: t.descent && !(i > 120 && i < 147) ? -1 : 0 })
      const next = joints()
      if (t.descent) {
        line = Math.max(line, t.descent.travel)
        for (const k of [3, 4, 9, 10]) assert.ok(distance(last[k], next[k]) < 0.235)
        m.length = 0
        traveller(m, f, [p.x, p.y, p.z], p.yaw, pilotId, outdoorPose(p))
        for (let k = 0; k < 12; k += 3) {
          const [a, b, z] = m.soles.slice(k, k + 3)
          under = Math.max(under, naturalGround(a, b) - z)
        }
        if (t.lifeline && t.time > 0.42) {
          const path = t.lifeline.path
          assert.ok(distance(next[7], path.at(-1)) < 0.046)
          assert.ok(distance(next[13], path.at(-3)) < 0.046)
          for (let j = 1; j < path.length - 2; j++)
            for (let s = 0; s < 1; s += 0.125) {
              const point = path[j].map((v, k) => path[j - 1][k] * (1 - s) + v * s)
              assert.ok(point[2] > naturalGround(point[0], point[1]) - 0.02)
            }
        }
      }
      last = next
    }
    assert.ok(under < 0.024, 'sole penetration ' + under)
    assert.ok(line > 15 && line <= 24.5)
    assert.equal(t.mode, 'ground')
    close(p.z, naturalGround(p.x, p.y), 0.023)
    assert.ok(p.z < height - 9)
    assert.equal(t.lifeline, null)
  }
})

test('the SUV supports a run across both rows of its roof after parking on a grade', async () => {
  const { roadFrame } = await import('../src/games/chopperValley/roadFrame.ts')
  const { surface } = await import('../src/games/chopperValley/traversal.ts')
  const { f, p, t, tick } = outside(5.6, 8.6, 0, blackwood)
  const d = f.truck
  const deck = []
  for (let i = 0; i < 144; i++) {
    const before = t.mode
    tick({ x: i < 116 ? 1 : 0, jump: i >= 13 && i < 89 })
    if (t.mode === 'ground' && before !== t.mode) deck.push(p.z)
  }
  assert.equal(deck.length, 2)
  close(deck[0], d.z + 2.03)
  close(deck[1], 0)
  assert.ok(p.x > d.x + 3)
  Object.assign(d, { x: 2, y: 50, c: Math.cos(0.93), s: Math.sin(0.93), slope: 0.155, grade: -0.102 })
  const frame = roadFrame(d)
  for (const at of [
    [-1.45, 0.48, 2.03],
    [0.25, -0.46, 2.03],
    [1.49, 0.25, 1.162],
  ]) {
    const [x, y, z] = frame.place(at)
    close(surface(f, x, y), z)
  }
  assert.equal(surface(f, 10.6, 8.6), 0)
  d.speed = 4
  assert.equal(surface(f, d.x, d.y), undefined)
})

test('the helicopter winch keeps a short loaded run, a flexible tail and a stationary pickup point', async () => {
  const { hoverLever } = await import('../src/games/chopperValley/flight.ts')
  for (const height of [7.4, 25, 41, 50, 66]) {
    const f = initialFlight()
    Object.assign(f, { grounded: false, z: height, lever: hoverLever(0), steadyTime: 1 })
    step(f, { ...neutral(), toggleHover: true })
    const p = f.pilot,
      lower = 260 + Math.ceil(Math.min(50, height) * 60 / 4.8)
    let arc = 0,
      tip = 0,
      n = 0,
      motion = 0
    for (let i = 0; i < lower + 30; i++) {
      step(f, { ...neutral(), vehicle: i === 0, walk: { x: 0, y: 0, climb: i > 185 ? -1 : 0 } })
      const r = p.rappel?.tail
      if (!r) continue
      n = Math.max(n, r.n)
      const end = r.p[r.n]
      if (i > 176 && i < 290) {
        arc = Math.max(arc, Math.hypot(end[0] - r.p[0][0], end[1] - r.p[0][1]))
        motion += distance(r.old[r.n], end)
      }
      let extent = 0
      for (let k = 1; k <= r.n; k++) extent += distance(r.p[k - 1], r.p[k])
      close(extent, r.length, 0.027)
      assert.ok(end[2] >= Math.max(0, height - 50) + 0.055)
      tip = end[2]
    }
    assert.ok(n > 10 && n <= 32)
    assert.ok(arc > 0.085 && motion > 0.14)
    assert.equal(f.z, height)
    close(tip, Math.max(0, height - 50) + 0.1, 0.13)
    const r = p.rappel
    assert.equal(r.top, height)
    if (height <= 50) {
      assert.equal(p.travel.mode, 'ground')
      for (let i = 0; i < 365; i++) step(f, { ...neutral(), walk: jog({ y: i < 44 ? 0.51 : 0 }) })
      assert.equal(r.tail, undefined)
      assert.ok(p.rappel === r)
    } else {
      assert.equal(p.travel.mode, 'rappel')
      close(p.z, height - 50)
      for (let i = 0; i < 956; i++) step(f, { ...neutral(), walk: { x: 0, y: 0, climb: 1 } })
      assert.equal(p.mode, 'seated')
      assert.equal(p.rappel, null)
    }
  }
})

test('a pitched roof has a reachable eave on both sides of the chalet', async () => {
  const { lots } = await import('../src/games/chopperValley/lakeBuildings.ts')
  const { buildings } = await import('../src/games/chopperValley/buildings/inventory.ts')
  const lot = lots.find((b) => b.id === 'chalet')
  const half = buildings[lot.id].width / 2
  for (const dir of [-1, 1]) {
    const f = initialFlight(),
      p = f.pilot,
      t = p.travel
    const x = lot.x - dir * (half + 3.02),
      y = lot.y
    Object.assign(p, { x, y, z: f.ground(x, y), yaw: dir < 0 ? Math.PI : 0, mode: 'walking', focus: 1 })
    stand(p)
    let climbed = false
    for (let i = 0; i < 510; i++) {
      step(f, { ...neutral(), walk: jog({ x: t.mode === 'mantle' ? 0 : dir, jump: i >= 11, climb: 1 }) })
      if (t.mode === 'climb') climbed = true
      if (climbed && t.mode === 'ground') break
    }
    assert.ok(climbed)
    assert.equal(t.mode, 'ground')
    assert.ok(Math.abs(p.x - lot.x) < half)
    close(p.z, f.ground(p.x, p.y), 0.04)
  }
})

test('the live strand stays inside both gloves when pumping sideways or cycling over the lip', () => {
  for (const [start, offset, frame, turn] of [
    [22.62, -0.49, 28, 'side'],
    [22.62, 0, 47, 'orbit'],
    [28.05, 0, 0, 'pump'],
  ]) {
    const { p, t, tick, joints } = outside(swings[0].x + offset, start)
    let slack = 0,
      held = 0,
      peak = 0
    for (let i = 0; i < 1050; i++) {
      const q = t.pendulum
      const across = turn === 'side' ? Math.sign(q?.vx || 1) : Math.sin(0.022 * i)
      const alongStick = turn === 'side' ? Math.sin(i * 0.017) : Math.cos(0.022 * i)
      const x = !q || turn === 'pump' ? 0 : across
      const y = !q ? 1 : turn === 'pump' ? Math.sign(q.vy || 1) : alongStick
      tick({ x, y, jump: i >= frame && i < 81, drop: i === 596 })
      for (const r of t.cords) {
        let d = 0
        for (let j = 1; j <= r.n; j++) {
          const span = distance(r.p[j], r.p[j - 1])
          close(span, r.at[j] - r.at[j - 1], 0.005)
          d += span
        }
        close(d, r.length, 0.006)
      }
      const load = t.pendulum
      if (!load || t.time < 0.19) continue
      held++
      const r = t.cords.find((r) => r.line === load.line)
      if (!r.straight) slack++
      peak = Math.max(peak, p.speed)
      const body = joints()
      const upper = load.side === -1 ? 7 : 13
      const lower = upper === 7 ? 13 : 7
      assert.ok(distance(body[lower], r.p[r.held]) < 0.045)
      const grip = along(r, load.length - 0.067)
      assert.ok(distance(body[upper], grip) < 0.045)
    }
    assert.ok(held > 483)
    assert.ok(peak > 4)
    if (turn === 'pump') assert.ok(slack > 2)
    assert.equal(t.cords.length, 0)
  }
})

test('brushing a line wakes it, a stopped pilot can hold it aside at rest and walking away clears it', () => {
  const { x, y } = practiceRope
  const { t, advance } = outside(x, y + 1.9, -ahead)
  advance(25, { y: -1 })
  advance(660, {})
  assert.equal(t.cords.length, 1)
  const r = t.cords[0]
  assert.equal(r.line, practiceRope)
  assert.ok(r.against)
  const age = r.age,
    tip = r.p[r.n].slice()
  assert.ok(r.p.some((b) => Math.hypot(b[0] - x, b[1] - y) > 0.12))
  advance(60, {})
  assert.deepEqual(r.p[r.n], tip)
  assert.equal(r.age, age)
  advance(46, { x: 0.68 })
  assert.ok(r.age > age)
  advance(365, {})
  assert.equal(t.cords.length, 0)
})

test('a side catch loads a moving line through the hands before the boots clamp it', () => {
  const { x, y } = practiceRope
  const { p, t, tick, joints } = outside(x, y + 1.9, -ahead)
  let previous,
    body,
    lag = 0
  for (let i = 0; i < 276; i++) {
    tick({ y: i < 37 ? -1 : 0, climb: i > 37 ? 1 : 0, across: i < 98 ? 0.5 : 0 }, i === 37)
    const rope = t.cords[0]
    if (i === 36) {
      assert.ok(Math.abs(rope.p[rope.n][1] - y) > 0.5)
      body = joints()
    }
    if (i === 37) assert.equal(t.mode, 'rope')
    if (i >= 37 && i <= 56) {
      const current = joints()
      for (const index of [6, 7, 12, 13]) assert.ok(distance(current[index], body[index]) < 0.204)
      body = current
      for (let j = 1; j <= rope.n; j++) lag = Math.max(lag, distance(rope.p[j], previous[j]))
    }
    if (rope && i <= 56) previous = rope.p.map((point) => point.slice())
  }
  assert.ok(lag < 0.165)
  assert.equal(t.mode, 'ground')
  close(p.z, climbingWall.h)
})

test('a tapped jump reaches wall and free ropes with the button up, while holding drop passes them', () => {
  for (const [x, y, yaw, dx, dy, expected, region] of [
    [practiceRope.x + 0.94, practiceRope.y, Math.PI, -1, 0, 'rope', airport],
    [-4.46, 27.41, ahead, 0, 1, 'swing', airport],
    [-15, -61.71, -ahead, 0, -1, 'rope', blackwood],
    [-11, 6, Math.PI, -1, 0, 'rope', blackwood],
  ])
    for (const drop of [false, true]) {
      const { t, tick } = outside(x, y, yaw, region)
      tick({ x: dx, y: dy, jump: true, drop })
      assert.equal(t.mode, 'air')
      let caught = false
      for (let i = 1; i < 36; i++) {
        tick({ x: dx, y: dy, drop })
        if (t.mode === expected) caught = true
      }
      assert.equal(caught, !drop)
    }
})
test('a wall kick arcs back to the same paid length with the tail clear of the pilot', () => {
  const { p, t, tick, advance, joints } = outside(practiceRope.x + 0.4, practiceRope.y, Math.PI)
  tick({ climb: 1 }, true)
  advance(93, { climb: 1 })
  advance(20, {})
  const start = p.z
  const top = practiceRope.top + 0.19
  const length = top - start - 1.58
  let height = start,
    peak = 0,
    impact = 0
  for (let frame = 0; frame < 170; frame++) {
    tick({ push: frame < 13 ? 1 : 0 })
    assert.equal(t.mode, 'rope')
    const r = t.cords[0]
    const { away, lateral, rise } = t.ride
    close(Math.hypot(away, lateral, top - p.z - 1.58), length)
    close(p.z - rise, start)
    peak = Math.max(peak, away)
    height = Math.max(height, p.z)
    impact = Math.max(impact, t.ride.impact)
    const body = joints()
    for (let j = 1; j <= r.n; j++) {
      const a = r.p[j - 1],
        b = r.p[j]
      const d = distance(a, b)
      close(d, r.at[j] - r.at[j - 1], 0.003)
      for (const index of [0, 1, 3, 9]) {
        const point = body[index]
        const u = Math.max(
          0,
          Math.min(1, a.reduce((v, x, k) => v + (point[k] - x) * (b[k] - x), 0) / (d * d)),
        )
        assert.ok(
          distance(
            point,
            a.map((x, k) => x + (b[k] - x) * u),
          ) > (index < 2 ? 0.174 : 0.083),
        )
      }
    }
  }
  assert.ok(peak > 2.1 && height > start + 0.62 && impact > 0.68)
  close(p.z, start)
  assert.ok(t.support.left.plant && t.support.right.plant)
  advance(39, { across: 1 })
  assert.ok(Math.abs(p.y - practiceRope.y) > 1)
  const vy = t.ride.across
  tick({ jump: true })
  assert.equal(t.mode, 'air')
  close(p.vy, -vy)
})
test('climb through a free swing, reverse the pull and carry the tangent into a leap', async () => {
  const { onFoot } = await import('../src/games/chopperValley/input.ts')
  const { f, p, t, tick } = outside(swings[0].x, swings[0].y - 0.51)
  const pad = {
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })),
  }
  const keys = new Set()
  let near = 100,
    away = 0,
    side = 0,
    tip = 0
  for (let i = 0; i < 231; i++) {
    pad.axes[0] = i < 117 ? 0 : i < 162 ? 0.67 : -0.71
    pad.axes[1] = i < 108 ? -1 : i < 166 ? 0 : 0.56
    pad.buttons[7].value = i === 89 ? 1 : 0
    const move = onFoot(keys, Math.PI, pad, t.mode)
    step(f, { ...neutral(), walk: { ...move, jump: i === 0 } })
    if (i === 0) continue
    assert.equal(t.mode, 'swing')
    const q = t.pendulum,
      r = t.cords[0]
    near = Math.min(near, q.length)
    away = Math.max(away, Math.abs(q.y - q.line.y))
    side = Math.max(side, Math.abs(q.x - q.line.x))
    tip = Math.max(tip, distance(r.p[r.n], r.p[r.held]))
    for (let j = 1; j <= r.n; j++) close(distance(r.p[j - 1], r.p[j]), r.at[j] - r.at[j - 1], 0.006)
  }
  assert.ok(near < 4.6 && t.pendulum.length > near + 0.78)
  assert.ok(away > 2 && side > 0.85 && tip > 2)
  const { vx, vy } = p
  tick({ jump: true })
  assert.equal(t.mode, 'air')
  close(p.vx, vx)
  close(p.vy, vy)
  assert.ok(t.vz > 2.8)
})

test('jump taps catch the nearest reachable training holds without committing to a wall run', () => {
  const edge = climbingWall.y - climbingWall.d
  for (const run of [false, true])
    for (const x of [12.34, 12.77, 13.52, 14.25, 14.97, 15.73, 16.12, climbingWall.x, 19.86]) {
      const { tick, p, t } = outside(x, edge - (run ? 2.47 : 1.19))
      let caught = false
      for (let i = 0; i < 450; i++) {
        tick({ y: t.mode === 'mantle' ? 0 : run ? 1 : 0.28, jump: i === 4, climb: -1, across: 0 })
        if (t.mode === 'climb') {
          assert.ok(t.ascent.route)
          caught = true
        }
        if (caught && t.mode === 'ground') break
      }
      assert.ok(caught)
      // Some routes require a leap or a traverse after the start.
      assert.ok(p.z > 2)
      if (x === climbingWall.x || x === 14.25 || x === 19.86) close(p.z, climbingWall.h)
    }
  const still = outside(climbingWall.x, edge - 0.47)
  still.tick({ jump: true })
  still.advance(42)
  assert.equal(still.t.mode, 'climb')
  const holdHeight = still.p.z
  still.advance(48)
  close(still.p.z, holdHeight)
  still.tick({ drop: true })
  still.advance(54)
  assert.equal(still.t.mode, 'ground')
  for (const walk of [{ y: 1, drop: true }, { y: -1 }, { x: 1 }]) {
    const { tick, t } = outside(climbingWall.x, edge - 0.51)
    for (let i = 0; i < 52; i++) {
      tick({ ...walk, jump: i === 4 })
      assert.notEqual(t.mode, 'climb')
    }
  }
})

test('the broken lines stop at the gap until a directional jump reaches the upper rail', () => {
  for (const u of [-2.22, 3.54]) {
    const { p, t, advance, tick } = outside(climbingWall.x - u, climbingWall.y - climbingWall.d - 2.32)
    const up = { y: 1, climb: 1 }
    advance(10, up)
    tick({ ...up, jump: true })
    advance(210, up)
    const z = p.z
    assert.equal(t.mode, 'climb')
    assert.ok(z > 2 && z < 4)
    advance(28, up)
    close(p.z, z)
    tick({ ...up, jump: true })
    advance(14, up)
    assert.equal(t.mode, 'air')
    advance(36, {})
    assert.equal(t.mode, 'climb')
    assert.ok(p.z > z + 1.21)
    advance(220, { climb: 1 })
    assert.equal(t.mode, 'ground')
    close(p.z, climbingWall.h)
  }
})

test('traverse, reverse and leap across the face without sliding the loaded glove', () => {
  const { tick, t, p, joints, advance } = outside(climbingWall.x, climbingWall.y - climbingWall.d - 2.32)
  const up = { y: 1, climb: 1 }
  advance(10, up)
  tick({ ...up, jump: true })
  advance(111, up)
  let previous = joints(),
    changed = 0
  const start = p.x
  for (let i = 0; i < 207; i++) {
    if (i === 110) assert.ok(p.x < start - 1.95)
    tick({ across: i < 110 ? 1 : i < 174 ? -1 : 0, climb: 0 })
    const pose = joints()
    const left = distance(previous[7], pose[7]),
      right = distance(previous[13], pose[13])
    assert.equal(t.mode, 'climb')
    assert.ok(Math.min(left, right) < 0.002)
    assert.ok(Math.max(left, right) < 0.216)
    assert.ok(distance(pose[4], pose[10]) > 0.136)
    if (Math.max(left, right) > 0.016) changed++
    previous = pose
  }
  assert.ok(changed > 87 && p.x > start - 1.42)
  const x = p.x
  tick({ across: -1, jump: true })
  advance(14)
  assert.equal(t.mode, 'air')
  advance(44)
  assert.equal(t.mode, 'climb')
  assert.ok(p.x > x + 1.21)
})

test('letting go during a jump between holds carries the leap through to the mat', () => {
  const { p, t, tick, advance } = outside(climbingWall.x + 2.22, climbingWall.y - climbingWall.d - 2.32)
  const up = { y: 1, climb: 1 }
  advance(10, up)
  tick({ ...up, jump: true })
  advance(163, up)
  tick({ ...up, jump: true })
  advance(13)
  assert.equal(t.mode, 'air')
  const z = p.z
  tick({ drop: true })
  assert.ok(p.z >= z && t.vz > 1 && !t.ascent)
  const seconds = (t.vz + Math.sqrt(t.vz ** 2 + 2 * 9.81 * p.z)) / 9.81
  let frames = 0
  while (t.mode === 'air' && frames < 120) {
    tick({ drop: true })
    frames++
    assert.notEqual(t.mode, 'climb')
  }
  assert.ok(Math.abs(frames / 60 - seconds) < 0.025)
  assert.equal(t.mode, 'ground')
  close(p.z, 0)
})

test('the routes connect from the mat to the lip by ordinary reaches, including the sides of both gaps', async () => {
  const { trainingFace, starts } = await import('../src/games/chopperValley/climbingPanel.ts')
  const { nearestGrip, nextGrip } = await import('../src/games/chopperValley/holds.ts')
  const face = trainingFace(),
    reached = new Set(starts.map((u) => nearestGrip(face, u, 0.7)))
  const finish = new Set()
  const previous = new Map()
  for (const s of reached) {
    assert.ok(s)
    if (Math.max(s.left.z, s.right.z) >= face.height - 0.61) finish.add(s)
    for (let n = 0; n < 16; n++) {
      const direction = (n * Math.PI) / 8
      const dest = nextGrip(face, s, Math.cos(direction), Math.sin(direction))
      if (!dest) continue
      assert.ok([dest.left, dest.right].some((g) => g === s.left || g === s.right))
      reached.add(dest)
      if (!previous.has(dest)) previous.set(dest, new Set())
      previous.get(dest).add(s)
    }
  }
  for (const s of finish) for (const neighbor of previous.get(s) ?? []) finish.add(neighbor)
  assert.equal(reached.size, face.stances.length)
  assert.equal(finish.size, face.stances.length)
})

test('continuous pulls on the centre line leave a planted toe for most of the ascent', () => {
  const { p, t, tick, advance, joints } = outside(climbingWall.x, climbingWall.y - climbingWall.d - 2.32)
  const up = { y: 1, climb: 1 }
  advance(10, up)
  tick({ ...up, jump: true })
  let feet = joints(),
    planted = 0,
    frames = 0
  for (let i = 0; i < 350; i++) {
    tick(up)
    const pose = joints()
    if (t.mode === 'climb' && t.time > 0.4) {
      const diff = [4, 10].map((k) => distance(feet[k], pose[k]))
      if (Math.min(...diff) < 0.002) planted++
      assert.ok(Math.max(...diff) < 0.19)
      assert.ok(distance(feet[0], pose[0]) < 0.098)
      frames++
    }
    if (t.mode === 'hang') break
    feet = pose
  }
  assert.equal(t.mode, 'hang')
  // Twelve full-stick reaches at the same pace as the crag, about five seconds.
  assert.ok(frames > 260 && frames < 320)
  assert.ok(planted > frames * 0.79)
  assert.ok(p.z > 6)
})

test('leaping back onto a moving helicopter line catches the rise and carries the swing on release', async () => {
  const { hoverLever } = await import('../src/games/chopperValley/flight.ts')
  for (const [side, bearing, away, power] of [
    [-1, 0, 0.08, 0],
    [1, (23 * Math.PI) / 12, 0.79, 0.28],
    [-1, (79 * Math.PI) / 48, 0.79, 0.28],
    [1, (5 * Math.PI) / 3, 1.89, 1],
  ]) {
    for (const bypass of [false, true]) {
      const f = initialFlight(),
        p = f.pilot
      p.side = side
      Object.assign(f, { grounded: false, z: 9, lever: hoverLever(0), steadyTime: 1 })
      step(f, { ...neutral(), toggleHover: true })
      for (let i = 0; i < 380; i++)
        step(f, { ...neutral(), vehicle: i === 0, walk: { x: 0, y: 0, climb: i > 177 ? -1 : 0 } })
      assert.equal(p.travel.mode, 'ground')
      const r = p.rappel,
        c = Math.cos(bearing),
        s = Math.sin(bearing)
      Object.assign(p, { x: r.x - c * away, y: r.y - s * away, yaw: bearing })
      stand(p, true)
      let caught = -1,
        last
      for (let i = 0; i < 97; i++) {
        const x = p.x,
          y = p.y,
          z = p.z
        step(f, {
          ...neutral(),
          walk: {
            x: i < 39 ? c * power : 0,
            y: i < 39 ? s * power : 0,
            climb: i >= 34 && i < 77 ? 1 : 0,
            across: i >= 61 ? 0.83 : 0,
            jump: i === 4 || (!bypass && i >= 94),
            drop: bypass,
          },
        })
        assert.ok(Math.hypot(p.x - x, p.y - y, p.z - z) < 0.246)
        if (p.travel.mode === 'rappel' && caught < 0) caught = i
        if (i === 34 && !bypass) assert.ok(p.z > 0.55)
        if (i === 93 && !bypass) assert.ok(Math.abs(p.travel.ride.across) > 1)
        if (r.tail) {
          const tip = r.tail.p[r.tail.n]
          if (last && i >= 94) assert.ok(distance(tip, last) < 0.22)
          last = tip.slice()
        }
      }
      if (bypass) {
        assert.equal(caught, -1)
        continue
      }
      assert.ok(caught >= 4 && caught < 29)
      for (let i = 0; i < 33 && p.travel.mode === 'rappel'; i++)
        step(f, { ...neutral(), walk: { x: 0, y: 0, jump: true, across: .83 } })
      assert.equal(p.travel.mode, 'air')
      assert.ok(Math.hypot(p.vx, p.vy) > 2.4)
      assert.equal(p.travel.released, r)
    }
  }
})

test('every grip on the crag meets the front edge of a rendered shelf', () => {
  const mesh = new Mesh()
  splitRock(mesh)
  const vertices = new Set()
  for (let i = 0; i < mesh.data.length; i += 5) {
    vertices.add(mesh.data.slice(i, i + 4).join(','))
  }
  for (const { u, z, depth, color } of shelves) {
    const contact = [cliff.x + u, cliff.y + cliff.d + depth, z, color]
    assert.ok(vertices.has(contact.join(',')), `missing shelf at ${u}, ${z}`)
  }
})

test('the pilot stands on one boot and pulls past the new grip before the other boot settles', () => {
  const { tick, advance, t, joints } = outside(cliff.x, cliff.y + cliff.d + 2.32, -ahead)
  const up = { y: -1, climb: 1 }
  advance(10, up)
  tick({ ...up, jump: true })
  for (let i = 0; i < 40 && t.mode !== 'climb'; i++) tick(up)
  advance(40)
  assert.equal(t.mode, 'climb')
  let shelvesUsed = 0
  for (const climb of [1, 1, 1, 1, -1, -1, -1]) {
    const frames = [joints()]
    tick({ climb })
    const route = t.ascent.route
    const move = route.move
    assert.ok(move)
    const left = move.direction < 0
    const hand = left ? 7 : 13
    const anchor = left ? 13 : 7
    const boot = left ? 4 : 10
    const freeBoot = left ? 10 : 4
    if ((left ? route.at.leftBoot : route.at.rightBoot).width) shelvesUsed++
    while (route.move && frames.length < 50) {
      frames.push(joints())
      tick({ climb })
    }
    assert.equal(route.at, move.to)
    frames.push(joints())
    // Read both directions from low to high. On descent the high hand
    // stays put through the first part of the lowering motion.
    if (climb < 0) frames.reverse()
    const low = frames[0], high = frames.at(-1)
    for (const frame of frames) {
      assert.ok(distance(frame[boot], low[boot]) < 0.002)
      assert.ok(distance(frame[anchor], low[anchor]) < 0.002)
    }
    // Measure the drawn joints, including the arm and leg reach limits.
    const grip = frames.find(frame => distance(frame[hand], high[hand]) < 0.002)
    const span = (frame, tip) => distance(frame[tip - 2], frame[tip])
    assert.ok(high[0][2] - grip[0][2] > 0.08, 'hips keep rising after contact')
    assert.ok(span(grip, hand) > span(high, hand) + 0.03, 'arm bends under load')
    assert.ok(span(high, boot) > span(low, boot) + 0.2, 'supporting leg straightens')
    assert.ok(distance(grip[freeBoot], high[freeBoot]) > 0.2, 'trailing boot follows the hand')
  }
  assert.ok(shelvesUsed >= 5)
})

test('the broken rock shelf can be jumped, bypassed on foot, or released partway through', () => {
  const up = { y: -1, climb: 1 }
  for (const choice of ['leap', 'traverse', 'drop']) {
    const { p, t, tick, advance, joints } = outside(cliff.x - 1.1, cliff.y + cliff.d + 2.32, -ahead)
    advance(10, up)
    tick({ ...up, jump: true })
    advance(68, up)
    assert.equal(t.mode, 'climb')
    advance(47)
    const normal = joints(),
      start = p.x,
      low = p.z
    assert.ok(low > 1.31 && low < 1.5)
    advance(24, up)
    const ready = joints()
    close(p.z, low)
    assert.ok(ready[0][2] < normal[0][2] - 0.04)
    for (const i of [7, 13]) assert.ok(distance(normal[i], ready[i]) < 0.002)
    if (choice === 'traverse') {
      advance(37, { x: 1, across: 1 })
      advance(23)
      assert.equal(t.mode, 'climb')
      assert.ok(p.x > start + 0.76)
    } else {
      tick({ ...up, jump: true })
      advance(14)
      assert.equal(t.mode, 'air')
      if (choice === 'drop') {
        advance(96, { drop: true })
        assert.equal(t.mode, 'ground')
        close(p.z, 0)
        continue
      }
      advance(55)
      assert.equal(t.mode, 'climb')
      assert.ok(p.z > low + 1.25)
    }
    for (let i = 0; i < 218; i++) tick(t.mode === 'ground' || t.mode === 'mantle' ? {} : up)
    assert.equal(t.mode, 'ground')
    close(p.z, cliff.h)
    assert.ok(choice === 'leap' ? p.x < cliff.x - 0.72 : p.x > cliff.x - 0.36)
  }
})

test('a sideways approach to the crag follows the same course and orbit as open ground', async () => {
  const { footCamera, orbitPilot, moveBearing } = await import('../src/games/chopperValley/view.ts')
  const { p, f } = outside(climbingWall.x, cliff.y + cliff.d + 3.1, Math.PI)
  const start = -3.03,
    camera = footCamera(start),
    manual = footCamera(start),
    open = footCamera(start)
  const gap = climbingWall.x - cliff.x + 1.08
  let last = start
  for (let i = 0; i < 112; i++) {
    p.x = climbingWall.x - (gap * i) / 111
    p.vx = (-gap * 60) / 111
    p.speed = -p.vx
    const drive = { x: -1, y: 0, orbit: 0, tilt: 0 }
    orbitPilot(camera, f, drive, true, 1 / 60)
    orbitPilot(manual, f, { ...drive, tilt: 0.06 }, true, 1 / 60)
    orbitPilot(open, { ...f, pilot: { ...p, y: p.y + 100 } }, drive, true, 1 / 60)
    close(camera.rotation, open.rotation)
    close(moveBearing(camera, 1, 0), start)
    close(manual.rotation, start)
    assert.ok(Math.abs(camera.rotation - last) < 0.039)
    last = camera.rotation
  }
  assert.ok(Math.cos(camera.rotation) < 0)
})

test('Follow holds a reverse view over both rails and off the high deck until the first grip', async () => {
  const { onFoot } = await import('../src/games/chopperValley/input.ts')
  const { footCamera, framing, orbitPilot } = await import('../src/games/chopperValley/view.ts')
  for (const [site, x, y, direction] of [
    [climbingWall, 16, -3.2, 1],
    [cliff, 6, 38, -1],
  ]) {
    const { f, p, t } = outside(x, y, direction * ahead)
    const camera = footCamera(direction > 0 ? 0 : Math.PI)
    const pad = { axes: [0, 1, 0, 0], buttons: Array.from({ length: 6 }, (_, i) => ({ pressed: i === 5 })) }
    const face = site.y - direction * site.d
    let grips = 0, vaults = 0, blocked = false
    for (let i = 0; i < 240 && grips < 40; i++) {
      const walk = onFoot(new Set(), camera, pad, t.mode)
      const approach = (face - p.y) * direction
      walk.jump = (direction > 0 && p.y > 1 && p.y < 14) || approach < 2.8
      const angle = camera.rotation, mode = t.mode
      step(f, { ...neutral(), walk })
      orbitPilot(camera, f, walk, true, 1 / 60)
      if (mode !== 'vault' && t.mode === 'vault') vaults++
      if (t.mode === 'climb') grips++
      assert.ok(Math.abs(camera.rotation - angle) < 0.04)
      if (!grips) close(p.x, x)
      const v = framing(f, 0, 1140, 680, false, false, camera.rotation, camera.tilt)
      if (grips) continue
      close(v.c, direction)
      const distance = (face - p.y) / v.c
      if (distance > 0 && Math.abs(p.x + distance * v.s - site.x) <= site.w &&
          p.z + 1.85 + distance * v.sin / v.cos < site.h) blocked = true
    }
    assert.ok(blocked, 'exercise the obstructed side of the wall')
    assert.equal(grips, 40)
    assert.equal(vaults, direction > 0 ? 2 : 0)
  }
})
