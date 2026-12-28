import { airport } from '../src/games/chopperValley/airport.ts'
import { createTraffic } from './helpers/chopper-valley-traffic.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { jog } from './helpers/chopper-valley-pilot.mjs'
import { pallets } from '../src/games/chopperValley/blackwood.ts'
import { cargo, deliveries, lines } from '../src/games/chopperValley/access.ts'
import { bays } from '../src/games/chopperValley/motorPool.ts'
import { traveller } from '../src/games/chopperValley/crew.ts'
import { initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { jogSpeed, runSpeed, stand } from '../src/games/chopperValley/footwork.ts'
import { ankleHeight, plant } from '../src/games/chopperValley/gait.ts'
import { helicopter, landingPad, LiveMesh, Mesh } from '../src/games/chopperValley/geometry.ts'
import { onFoot, relaxedJogSpeed } from '../src/games/chopperValley/input.ts'
import { pilotId, updatePilot, walkSpeed } from '../src/games/chopperValley/pilot.ts'
import { soleSound } from '../src/games/chopperValley/pilotAudio.ts'
import { support } from '../src/games/chopperValley/traversal.ts'
import { outdoorPose } from '../src/games/chopperValley/traversalPose.ts'
import { bank, bridge, bridgePiles, creek, ground, nearbyTrees, pads, riverBank, fishingPier } from '../src/games/chopperValley/valley.ts'
import { ridge } from '../src/games/chopperValley/practiceRidge.ts'
import { framing } from '../src/games/chopperValley/view.ts'

const [tallCase] = cargo
const caseFace = tallCase.x + tallCase.w

const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))

// Use the clear straight beyond the rescue yard for flat-ground checks.
function outside(x = 1, y = 54, yaw = 0, region) {
  const f = initialFlight(region),
    p = f.pilot
  if (!region || region.training) p.parking=f.parking
  Object.assign(p, { x, y, z: region ? region.ground(x, y) : support(x, y,f.parking), mode: 'walking', focus: 1, yaw })
  stand(p)
  const control = (walk = {}, interact = false) => {
    updatePilot(f, { ...neutral(), walk, interact }, 1 / 60, 0)
    f.time += 1 / 60
  }
  const tick = (walk = {}, interact) => control(jog(walk), interact)
  // Inspect the actual transformed joint roots. Smooth hand and boot
  // targets alone miss an elbow or knee changing its bend direction.
  const mesh = new Mesh()
  function joints(boots) {
    const points = []
    mesh.stamp = () => {
      if (boots && (points.length === 4 || points.length === 10)) {
        const ankle = mesh.transform([0, 0, ankleHeight])
        const toe = mesh.transform([0.219, 0, 0])
        const axis = mesh.transform([1, 0, ankleHeight])
        const shin = points.at(-1).map((v, j) => v - ankle[j])
        const fold = shin.reduce((v, a, j) => v + a * (axis[j] - ankle[j]), 0) / Math.hypot(...shin)
        boots.push({ toe, heel: mesh.transform([-0.097, 0, 0]), fold })
      }
      points.push(mesh.transform([0, 0, 0]))
    }
    traveller(mesh, f, [p.x, p.y, p.z], p.yaw, pilotId, outdoorPose(p))
    assert.ok(points.length >= 14)
    return points
  }
  return { f, p, t: p.travel, control, tick, joints }
}

test('a summit jump leaves boot prints on the snow only while the soles are planted', () => {
  const { f, p } = outside(993, -106, -Math.PI / 2)
  const v = framing(f, 0, 1920, 1080, false, false, 0, .24)
  const m = new LiveMesh()
  m.pixelsPerMetre = 64
  function tracks() {
    m.length = 0
    m.drawFootprints(f, v)
    return m.buffer.slice(0, m.length)
  }
  const pair = tracks()
  assert.ok(pair.length > 0)
  assert.deepEqual(tracks(), pair, 'a second camera pass laid another pair')
  let jumped = 0, last = pair
  for (let i = 0; i < 108; i++) {
    step(f, { ...neutral(), walk: { x: 0, y: -.42, jump: i >= 32 && i <= 46 } })
    const marks = tracks()
    if (p.travel.mode === 'air') {
      jumped++
      assert.deepEqual(marks, last, 'an airborne boot marked the ground')
    }
    assert.deepEqual(marks.slice(0, pair.length), pair, 'the first prints moved')
    last = marks
  }
  assert.ok(jumped > 20 && last.length > pair.length * 2)
  for (let i = 0; i < last.length; i += 5) {
    const floor = ground(last[i], last[i + 1])
    assert.ok(last[i + 2] >= floor && last[i + 2] < floor + .013)
  }
  p.mode = 'seated'
  f.time += 36
  assert.equal(tracks().length, 0)
  const yard = outside().f
  m.drawFootprints(yard, framing(yard, 0, 1920, 1080, false, false, 0))
  assert.equal(m.length, 0, 'snow on a grass landing')
})

function legs(p) {
  const pose = outdoorPose(p)
  return [-1, 1].map((side) =>
    plant(
      undefined,
      side,
      pose.shift ?? pose.gait.shift,
      pose.gait.pelvis,
      pose.foot(side),
      pose.action.hipRoll,
      pose.hipX,
    ),
  )
}

test('both soles meet the paint at a prepared pad and the terrain in clearings', () => {
  for (const region of [undefined, airport]) {
    for (const site of region?.pads ?? pads) {
      const { x, y, z, name, surface } = site
      const field = surface === 'grass' || surface === 'gravel'
      const { f, p, joints, control } = outside(x + (site.corners ? 6 : 1.35), y + (site.corners ? 5 : 0.4), -Math.PI / 2, region)
      for (let i = 0; i < 30; i++) control({ x: 0, y: 0 })
      const mesh = new Mesh(), boots = []
      landingPad(mesh, site)
      let top = z
      for (let i = 2; i < mesh.data.length; i += 5) top = Math.max(top, mesh.data[i])
      joints(boots)
      assert.equal(boots.length, 2)
      assert.equal(p.z, z, name)
      assert.equal(soleSound(f, site), field ? surface : 'tread', name)
      for (const { heel, toe } of boots) {
        assert.ok(Math.abs(heel[2] - top) < 0.001, name)
        assert.ok(Math.abs(toe[2] - top) < 0.001, name)
      }
    }
  }
})

test('a walking arm stays soft behind the hip and the elbow leads the hand through the forward swing', () => {
  const { p, control, joints } = outside()
  const walk = () => control({ x: walkSpeed / runSpeed, y: 0 })
  for (let i = 0; i < 58; i++) walk()
  const frames = []
  for (let i = 0; i < 56; i++) {
    walk()
    const [, , , , , shoulder, elbow, hand] = joints()
    const angle = (a, b) => Math.atan2(b[0] - a[0], a[2] - b[2])
    const bend = angle(elbow, hand) - angle(shoulder, elbow)
    frames.push({ elbow: elbow[0] - p.x, hand: hand[0] - p.x, bend })
  }
  const peak = key => frames.reduce((best, frame, i) => frame[key] > frames[best][key] ? i : best, 0)
  assert.ok(frames.every(frame => frame.bend > 0.28 && frame.bend < 1.25))
  assert.ok(frames[peak('bend')].bend > 0.9)
  assert.ok(peak('hand') > peak('elbow') && peak('hand') - peak('elbow') < 7)
})

test('a relaxed jog covers a metre per step and brings the hand forward with the opposite boot', () => {
  const { p, control, joints } = outside()
  const jog = onFoot(new Set(), 0, { axes: [1, 0], buttons: [] })
  for (let i = 0; i < 60; i++) control(jog)
  const start = p.x
  let steps = 0, airborne = 0
  const frames = Array.from({ length: 90 }, () => {
    const phase = p.phase
    control(jog)
    steps += (p.phase - phase + 2) % 2
    if (p.feet.every(foot => foot.start)) airborne++
    return joints().map(([x, , z]) => ({ x: x - p.x, z }))
  })
  const stepLength = (p.x - start) / steps
  assert.ok(stepLength > 1 && stepLength < 1.2)
  assert.ok(airborne > 10 && airborne < 36)
  assert.ok(frames.every(([hip, neck]) => hip.x > 0.03 && hip.x < 0.05 && neck.x > hip.x))
  const angle = (a, b) => Math.atan2(b.x - a.x, a.z - b.z)
  for (const [arm, boot] of [[5, 10], [11, 4]]) {
    const hands = frames.map(frame => frame[arm + 2].x)
    const travel = Math.max(...hands) - Math.min(...hands)
    assert.ok(travel > 0.46 && travel < 0.6)
    // The hand finishes its arc just after the boot reaches forward.
    const feet = frames.map(frame => frame[boot].x)
    const reach = feet.indexOf(Math.max(...feet))
    assert.ok(hands[reach] > Math.min(...hands) + 0.94 * travel)
    // A loose hand hangs below the elbow even at the top of the jog swing.
    assert.ok(frames.every(frame => frame[arm + 2].z < frame[arm + 1].z))
    for (const frame of frames) {
      const bend = angle(frame[arm + 1], frame[arm + 2]) - angle(frame[arm], frame[arm + 1])
      assert.ok(bend > 0.8 && bend < 1.48)
    }
  }
})

test('the heel folds up on a sprint without folding the toe into the shin', () => {
  for (const pace of [0.55, 0.8, 1]) {
    const { p, control, joints } = outside()
    let pickups = 0
    for (let i = 0; i < 112; i++) {
      control({ x: pace, y: 0 })
      const boots = []
      joints(boots)
      boots.forEach(({ fold, toe }, j) => {
        assert.ok(toe[2] > -0.001)
        if (p.feet[j].lift <= 0.21) return
        assert.ok(fold < 0.58)
        pickups++
      })
    }
    assert.ok(pickups > 38)
  }
})

test('the leading toe takes the slope before the hips and stays fixed while the heel lifts', () => {
  const { p, control, joints } = outside(ridge.x + 0.8, 43.55, -Math.PI / 2, airport)
  const planted = []
  let contacts = 0
  for (let i = 0; i < 230; i++) {
    control({ x: 0, y: -0.27 })
    const boots = []
    joints(boots)
    boots.forEach(({ toe, fold }, j) => {
      const foot = p.feet[j]
      const gap = toe[2] - airport.terrainHeight(toe[0], toe[1])
      assert.ok(gap > -0.013)
      if (foot.start || foot.slope < 0.72) {
        planted[j] = null
        return
      }
      assert.ok(gap < 0.035 && fold < 0.72)
      if (planted[j]) {
        assert.ok(distance(toe, planted[j]) < 0.001)
        contacts++
      }
      planted[j] = toe
    })
  }
  assert.ok(contacts > 120)
})

test('the last uphill knee clears the rock as the pilot turns into a walk or a run', () => {
  for (const [start, pace] of [[36.13, 0.29], [43.55, 1]]) {
    const { p, control, joints } = outside(ridge.x + 0.8, start, -Math.PI / 2, airport)
    let previous, steps = 0
    for (let i = 0; i < 470 && p.y > 32; i++) {
      control({ x: 0, y: -pace })
      if (p.y > 34.25) continue
      const boots = [], rig = joints(boots)
      const grade = Math.hypot(p.gradeX, p.gradeY)
      for (const j of [0, 1]) {
        const knee = rig[3 + j * 6], [x, y, z] = knee
        assert.ok((z - airport.terrainHeight(x, y)) / Math.hypot(1, grade) > 0.02)
        if (!p.feet[j].start) assert.ok(boots[j].fold < 0.8)
        if (previous && grade > 0.38) assert.ok(distance(knee, previous[3 + j * 6]) < 0.24)
      }
      previous = rig
      steps++
    }
    assert.ok(steps > 45 && p.y <= 32 && Math.sin(p.yaw) < -0.9)
  }
})

test('the stick eases from a walk to a jog, with sprint on the right bumper in every direction', () => {
  const speed = (input) => runSpeed * Math.hypot(input.x, input.y)
  for (const sprint of [false, true]) {
    const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: sprint && i === 5 }))
    function move(radius, angle = 0) {
      const axes = [radius * Math.cos(angle), radius * Math.sin(angle)]
      return onFoot(new Set(), 0.75, { axes, buttons })
    }
    assert.equal(speed(move(0.13)), 0)
    assert.ok(Math.abs(speed(move(0.5)) - 1.6) < 0.02)
    let last = 0
    for (let i = 14; i <= 100; i++) {
      const next = speed(move(i / 100))
      assert.ok(next >= last - 1e-8 && next - last < 0.4)
      last = next
    }
    for (const radius of [0.975, 1, 1.03]) {
      for (const angle of [0, 0.31, Math.PI / 4, -Math.PI / 2, Math.PI]) {
        assert.ok(Math.abs(speed(move(radius, angle)) - (sprint ? runSpeed : relaxedJogSpeed)) < 0.001)
      }
    }
  }
  assert.ok(Math.abs(speed(onFoot(new Set(['ShiftLeft', 'KeyW', 'KeyD']), 0)) - runSpeed) < 0.001)
})

test('holding and releasing RB changes pace without recentering the stick', () => {
  const { p, control } = outside()
  const pad = { axes: [1, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) }
  for (const sprint of [false, true, false]) {
    pad.buttons[5].pressed = sprint
    for (let i = 0; i < 45; i++) control(onFoot(new Set(), 0, pad))
    assert.ok(Math.abs(p.speed - (sprint ? 10.5 : 3.2)) < 0.01)
    assert.ok(p.vx > 0 && Math.abs(p.vy) < 0.001)
  }
})

test('releasing the stick settles each boot smoothly without moving the stopped pilot', () => {
  for (const [speed, ticks] of [[1.6, 103], [relaxedJogSpeed, 114], [runSpeed, 84]]) {
    const { p, control, joints } = outside()
    for (let i = 0; i < ticks; i++) control({ x: speed / runSpeed, y: 0 })
    for (let i = 0; i < 24 && p.speed >= 0.02; i++) control({ x: 0, y: 0 })
    assert.ok(p.speed < 0.02)
    const x = p.x
    let last = joints()
    for (let i = 0; i < 34; i++) {
      control({ x: 0, y: 0 })
      const next = joints()
      assert.equal(p.x, x)
      assert.ok(p.feet.some(foot => !foot.start))
      for (const boot of [4, 10]) {
        assert.ok(distance(last[boot], next[boot]) < 0.065)
        assert.ok(distance(last[boot - 1], next[boot - 1]) < 0.08)
      }
      last = next
    }
    assert.ok(p.feet.every(foot => !foot.start && !foot.lift))
    assert.ok(Math.abs(p.feet[0].x - x + 0.041) < 0.025)
    assert.ok(Math.abs(p.feet[1].x - x - 0.084) < 0.025)
  }
})

test('full swimming and climbing input stays available without RB', () => {
  const pad = { axes: [0, -1], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) }
  for (const mode of ['swim', 'ladder', 'climb', 'rope', 'swing', 'rappel']) {
    pad.buttons[5].pressed = false
    const move = onFoot(new Set(), 0, pad, mode)
    assert.equal(move.y, -1)
    assert.equal(move.climb, 1)
    pad.buttons[5].pressed = true
    assert.deepEqual(onFoot(new Set(), 0, pad, mode), move)
  }
})

test('sprinting carries the hips and shoulders forward without a hitch at heel strike or toe-off', () => {
  let lastHip = -Infinity, lastNeck = -Infinity
  for (const pace of [jogSpeed, 6.5, 7.6, 8.5, 9.3, runSpeed]) {
    const { p, control, joints } = outside()
    const input = { x: pace / runSpeed, y: 0 }
    for (let i = 0; i < 44; i++) control(input)
    let previous = joints()
    control(input)
    let current = joints()
    const start = p.x
    let hip = 0, neck = 0, strikes = 0, locked = 0, flight = 0
    let flat = 0, push = 0, heels = 0, steps = 0
    for (let i = 0; i < 120; i++) {
      const anchors = p.feet.map((b) => !b.start && [b.x, b.y, b.z, b.yaw])
      const phase = p.phase
      control(input)
      steps += (p.phase - phase + 2) % 2
      const boots = []
      const next = joints(boots)
      hip += next[0][0] - p.x
      neck += next[1][0] - p.x
      // Measure changes in displacement on the drawn rig. A perfectly
      // smooth target can still straighten a knee for just one frame.
      const change = (k) => Math.hypot(...next[k].map((x, j) => x - 2 * current[k][j] + previous[k][j]))
      assert.ok(Math.max(change(0), change(1)) < 0.023)
      assert.ok(Math.max(change(3), change(9)) < 0.135)
      assert.ok(Math.max(change(4), change(10)) < 0.1)
      if (p.feet.every((b) => b.lift > 0.045)) flight++
      p.feet.forEach((b, side) => {
        if (b.start) return
        if (boots[side].heel[2] < 0.01) heels++
        if (Math.abs(b.pitch) < 0.07) flat++
        if (b.pitch < -0.4 && p.x - b.x > 0.29) push++
        if (!anchors[side]) {
          assert.ok(boots[side].heel[2] < 0.01, 'landing on tiptoe at ' + pace)
          strikes++
        }
        else {
          assert.deepEqual([b.x, b.y, b.z, b.yaw], anchors[side])
          locked++
        }
      })
      previous = current
      current = next
    }
    assert.ok(Math.abs(p.x - start - 2 * pace) < 0.001)
    assert.ok(strikes >= 7 && strikes <= 10 && locked > 18 && flight > 26)
    assert.ok(heels >= 0.45 * (strikes + locked), 'heel rises too early at ' + pace)
    if (pace === runSpeed) {
      assert.ok(Math.abs(steps / 2 - 3.92 * 0.9) < 0.001)
      assert.ok(Math.abs((p.x - start) / steps - 2.98) < 0.01)
      assert.ok(locked >= 31 && flat >= 15 && push >= 5)
    }
    assert.ok(hip / 120 > lastHip && neck / 120 > lastNeck)
    lastHip = hip / 120
    lastNeck = neck / 120
  }
  assert.ok(lastHip > 0.19 && lastNeck > 0.39)
})

test('A launches immediately and extends the same jump up to two metres at rest or in a sprint', () => {
  for (const x of [0, 1]) {
    let last = 0
    for (const hold of [1, 3, 6, 9, 12, 14, 60]) {
      const { p, t, control } = outside()
      for (let i = 0; i < 45; i++) control({ x, y: 0 })
      const start = p.x
      const heights = []
      for (let i = 0; i < 60; i++) {
        control({ x, y: 0, jump: i < hold })
        heights.push(p.z)
      }
      assert.ok(heights[0] > 0.08)
      assert.equal(t.mode, 'ground')
      const apex = Math.max(...heights)
      if (hold === 1) assert.ok(Math.abs(apex - 0.693) < 0.01)
      if (hold < 60) assert.ok(apex > last)
      if (hold >= 14) assert.ok(Math.abs(apex - 2) < 0.002)
      assert.ok(Math.abs(p.x - start - runSpeed * x) < 0.01)
      last = apex
    }
  }
})

test('the actual hanging rig loads the arms, swings under an awning and braces against a case', () => {
  for (const awning of [true, false]) {
    const { t, tick, joints } = awning ? outside(-35.86, 48.83, -Math.PI / 2) : outside(caseFace + 1.62, tallCase.y, Math.PI)
    const toward = awning ? { y: -1 } : { x: -1 }
    for (let i = 0; i < 32; i++) tick({ ...toward, jump: i >= 17 })
    for (let i = 0; i < 24; i++) tick()
    assert.equal(t.mode, 'hang')
    const held = joints()
    const boots = [0, 0]
    let sway = 0
    for (let i = 0; i < 248; i++) {
      tick()
      const rig = joints()
      const arms = [distance(rig[5], rig[7]), distance(rig[11], rig[13])]
      assert.ok(Math.max(...arms) > 0.59 && Math.max(...arms) < 0.65)
      for (const glove of [7, 13]) {
        assert.ok(distance(held[glove], rig[glove]) < 0.001)
        assert.ok(Math.abs(rig[glove][2] - t.grip.z - 0.036) < 0.002)
      }
      sway = Math.max(sway, distance(rig[0], held[0]))
      for (const j of [0, 1]) {
        const foot = 4 + 6 * j
        boots[j] = Math.max(boots[j], distance(held[foot], rig[foot]))
      }
    }
    assert.ok(sway > 0.08)
    assert.ok(Math.max(...boots) > 0.15)
    if (awning) assert.ok(Math.min(...boots) > 0.25)
    else assert.ok(Math.min(...boots) < 0.001)
    let previous = joints()
    for (let i = 0; i < 35; i++) {
      tick({ across: -1 })
      const rig = joints()
      assert.ok([7, 13].some((k) => distance(previous[k], rig[k]) < 0.001))
      previous = rig
    }
  }
})

test('a sprint reversal catches the next boot before reversing momentum and drives off that plant', () => {
  // Sample a whole left-right cycle. Neither leg is always free to brake.
  for (let offset = 0; offset < 32; offset++) {
    const { p, control, joints } = outside()
    for (let i = 0; i < 44 + offset; i++) control({ x: 1, y: 0 })
    const start = p.x
    let brakingFoot = false
    for (let i = 0; i < 30; i++) {
      const anchors = p.feet.map((b) => !b.start && [b.x, b.y, b.z, b.yaw])
      control({ x: -1, y: 0 })
      if (i === 0) assert.ok(p.vx > 8 && p.vx < runSpeed && Math.abs(p.yaw) > 0.01)
      assert.ok(p.x - start < 0.74)
      p.feet.forEach((boot, j) => {
        if (boot.start || !anchors[j]) return
        assert.deepEqual([boot.x, boot.y, boot.z, boot.yaw], anchors[j])
        if (p.vx >= 0) brakingFoot = true
      })
      if (i === 8) {
        assert.ok(brakingFoot)
        assert.ok(p.vx < 0 && p.x - start > 0.5)
        const hips = joints()[0][2] - p.z
        assert.ok(hips > 0.7 && hips < 0.88)
      }
      if (i === 19) assert.ok(Math.cos(p.yaw) < -0.98)
    }
    assert.ok(p.vx < -0.8 * runSpeed)
  }
})

test('reversing a sprint cut mid-step keeps the knees in reach and the hips moving smoothly', () => {
  const drills = [
    (i) => (i < 4 ? 180 : 0),
    (i) => (i < 7 ? -165 : 32),
    (i) => (Math.floor(i / 7) % 2 ? 0 : 180),
    (i) => (Math.floor(i / 12) % 2 ? 135 : -45),
    (i) => Math.min(180, i * 12),
  ]
  for (const pace of [0.65, 1])
    for (const steer of drills)
      for (const offset of [0, 3, 4, 8, 14, 17, 19, 23]) {
        const { p, control, joints } = outside()
        for (let i = 0; i < 44 + offset; i++) control({ x: pace, y: 0 })
        let previous = joints()[0]
        let rate = 0, dz = 0
        for (let i = 0; i < 50; i++) {
          const yaw = p.yaw
          const angle = steer(i) * Math.PI / 180
          control({ x: pace * Math.cos(angle), y: pace * Math.sin(angle) })
          const hip = joints()[0]
          const [a, b] = legs(p)
          assert.ok(distance(a.ankle, b.ankle) > 0.13)
          assert.ok(Math.min(a.reach, b.reach) > 0.72)
          assert.ok(Math.abs(hip[2] - previous[2] - dz) < 0.12)
          assert.ok(Math.abs(p.yaw - yaw - rate) < 0.16)
          dz = hip[2] - previous[2]
          previous = hip
          rate = p.yaw - yaw
        }
      }
})

test('cuts keep the planted sole fixed and the swinging ankle clear', () => {
  for (const speed of [0.2, 0.42, 0.85, 1])
    for (const turn of [-176, -150, -95, 95, 150, 180])
      for (const offset of [0, 3, 8, 18, 24]) {
        const { p, tick } = outside()
        for (let i = 0; i < 29 + offset; i++) tick({ x: speed })
        const angle = (turn * Math.PI) / 180
        for (let i = 0; i < 32; i++) {
          const before = p.feet.map((b) => !b.start && [b.x, b.y, b.z, b.yaw])
          tick({ x: speed * Math.cos(angle), y: speed * Math.sin(angle) })
          const [a, b] = legs(p)
          assert.ok(distance(a.ankle, b.ankle) > 0.13)
          assert.ok(Math.min(a.reach, b.reach) > 0.73)
          p.feet.forEach((boot, j) => {
            if (before[j] && !boot.start) assert.deepEqual([boot.x, boot.y, boot.z, boot.yaw], before[j])
          })
        }
      }
})

test('the takeoff toe finishes a sideways push before both boots open into the jump', () => {
  for (const speed of [0.25, 0.4, 0.75, 1, 1.6, 1.8, runSpeed / jogSpeed])
    for (const side of [-1, 1])
      for (const offset of [0, 3, 5, 9, 19, 21, 24]) {
        const { p, t, control, joints } = outside()
        for (let i = 0; i < 29 + offset; i++) control({ x: speed * jogSpeed / runSpeed, y: 0 })
        const hips = joints()[0][2]
        const toes = p.feet.map(
          (b) => b.lift === 0 && [b.x + 0.219 * Math.cos(b.yaw), b.y + 0.219 * Math.sin(b.yaw), b.z],
        )
        for (let i = 0; i < 12; i++) {
          control({ x: 0, y: speed > 1 ? side : side * jogSpeed / runSpeed, jump: i < 8 })
          assert.equal(t.mode, 'air')
          const pair = legs(p)
          assert.ok(distance(pair[0].ankle, pair[1].ankle) > 0.14)
          if (i) continue
          if (speed > 1) assert.ok(joints()[0][2] >= hips - 0.01)
          pair.forEach(({ foot, fx, fy, height, pitch, base, level }, j) => {
            if (!toes[j]) return
            const x = foot.x + fx * (base + 0.219 * level),
              y = foot.y + fy * (base + 0.219 * level)
            const c = Math.cos(p.yaw),
              s = Math.sin(p.yaw)
            const toe = [p.x + c * x - s * y, p.y + s * x + c * y, p.z + height + 0.219 * pitch]
            assert.ok(distance(toe, toes[j]) < 0.002)
          })
        }
      }
})

test('a standing jump loads both legs and opens from stationary toes', () => {
  const { p, tick, joints } = outside()
  for (let i = 0; i < 45; i++) tick()
  const start = joints()[0][2]
  let last = start, low = start
  const toes = p.feet.map((b) => [b.x + 0.219 * Math.cos(b.yaw), b.y + 0.219 * Math.sin(b.yaw), b.z])
  for (let i = 0; i < 22; i++) {
    tick({ jump: true })
    const hip = joints()[0][2]
    low = Math.min(low, hip)
    assert.ok(Math.abs(hip - last) < 0.15)
    last = hip
    if (i < 4) {
      legs(p).forEach(({ foot, fx, fy, height, pitch, base, level }, j) => {
        const x = foot.x + fx * (base + 0.219 * level)
        const y = foot.y + fy * (base + 0.219 * level)
        const toe = [p.x + x, p.y + y, p.z + height + 0.219 * pitch]
        assert.ok(distance(toe, toes[j]) < 0.002)
      })
    }
  }
  assert.ok(low < start - 0.06 && last > start + 0.94)
})

test('a running jump opens from a knee drive into a longer bound as takeoff speed increases', () => {
  for (const approach of [79, 96]) {
    let lastSpan = 0
    for (const speed of [0, 1.6, 2.4, relaxedJogSpeed, jogSpeed, 8, runSpeed]) {
      const { p, t, control, joints } = outside()
      const move = { x: speed / runSpeed, y: 0 }
      for (let i = 0; i < approach; i++) control(move)
      for (let i = 0; i < 9; i++) control({ ...move, jump: true })
      const lead = t.front > 0 ? 9 : 3
      const trail = t.front > 0 ? 3 : 9
      const extension = joints()
      const push = distance(extension[0], extension[trail + 1])
      if (speed >= 1.6) assert.ok(push > 0.75)
      if (speed >= relaxedJogSpeed) assert.ok(push > 0.9)
      // The push-off now finishes before the leading knee peaks.
      for (let i = 0; i < 6; i++) control({ ...move, jump: true })
      const drive = joints()
      const kneeHeight = drive[lead][2] - drive[0][2]
      if (speed === relaxedJogSpeed) assert.ok(Math.abs(kneeHeight) < 0.05)
      if (speed >= jogSpeed) assert.ok(kneeHeight > 0.1)
      if (speed >= relaxedJogSpeed) {
        assert.ok(drive[lead + 1][0] < drive[lead][0] - 0.1)
        assert.ok(drive[trail + 4][0] > drive[1][0] + 0.32)
      }
      for (let i = 0; i < 18; i++) control({ ...move, jump: true })
      const reach = joints()
      const span = reach[lead + 1][0] - reach[trail + 1][0]
      assert.ok(span > lastSpan, `stride did not open at ${speed} m/s`)
      lastSpan = span
      if (speed >= relaxedJogSpeed) assert.ok(reach[lead + 1][0] > reach[lead][0] + 0.15)
      if (speed === runSpeed) {
        assert.ok(push > 0.94 && span > 1.28)
        assert.ok(reach[0][0] > p.x && reach[trail][0] < reach[0][0] - 0.08)
      }
    }
  }
})

test('adjacent sprint takeoffs keep the opening stride and recover while the landing knee bends', () => {
  for (const approach of [78, 79, 95, 96]) {
    const { p, t, control, joints } = outside()
    for (let i = 0; i < approach; i++) control({ x: 1, y: 0 })
    const before = joints()
    const front = before[4][0] > before[10][0] ? 4 : 10
    const rear = 14 - front
    let landing, planted
    for (let i = 0; i < 60; i++) {
      control({ x: 1, y: 0, jump: i < 24 })
      const rig = joints()
      if (i < 10) {
        assert.equal(t.mode, 'air')
        assert.ok(rig[front][0] - rig[rear][0] > 0.6)
      }
      if (t.mode !== 'ground') continue
      if (!landing) {
        landing = i
        planted = rig[front]
      }
      if (i === landing + 4) {
        assert.ok(distance(rig[front], planted) < 0.04)
        assert.ok(rig[rear - 1][0] > p.x + 0.25)
      }
      if (i === landing + 6) assert.ok(rig[rear][0] > p.x)
    }
    assert.equal(landing, 50)
  }
})

test('turning jumps keep the gloves clear of the knees and land facing the exit', () => {
  for (const [speed, offset, delay, held] of [
    [0.4, 30, 0, 20],
    [0.25, 30, 12, 1],
    [relaxedJogSpeed / jogSpeed, 30, 0, 20],
    [1, 3, 12, 20],
    [1, 30, 0, 20],
  ]) {
    for (const turn of [{ x: -1 }, { y: 1 }, { y: -1 }]) {
      const { p, t, tick, joints } = outside()
      for (let i = 0; i < 28; i++) tick()
      for (let i = 0; i < 29 + offset; i++) tick({ x: speed })
      let last = joints()
      let landed = false
      for (let i = 0; i < 52; i++) {
        const yaw = p.yaw
        tick({ ...(i < delay ? { x: speed } : turn), jump: i < held })
        const now = joints()
        for (const glove of [7, 13]) {
          for (const knee of [3, 9]) assert.ok(distance(now[glove], now[knee]) > 0.15)
        }
        assert.ok(distance(now[1], last[1]) < 0.183)
        if (t.mode === 'ground') {
          // Once squared to the exit, old lateral drift mustn't whip
          // the pilot back toward the takeoff heading.
          if (landed && turn.y && Math.abs(yaw - turn.y * Math.PI / 2) < 0.03)
            assert.ok(Math.abs(p.yaw - yaw) < 0.04)
          landed = true
        }
        last = now
      }
      assert.ok(landed)
    }
  }
})

test('a drop while backing off any roof clears the edge, the line and the lip in one motion', () => {
  for (const { x, y, dx, dy, ladder, top, base=0 } of lines) {
    const { p, t, tick, joints } = outside(x + 0.94 * dx, y + 0.94 * dy, Math.atan2(dy, dx) + Math.PI)
    p.z=top
    stand(p,true)
    let last = joints(),
      released = false
    // Allow for the longer free fall from the high silo roofs.
    const frames = 60 + Math.ceil(60 * Math.sqrt(2 * (top - base) / 9.81))
    for (let i = 0; i < frames; i++) {
      const press = i > 20 && i < 80
      tick({ climb: i <= 20 ? -1 : 1, drop: i === 20, x: press ? dx : 0, y: press ? dy : 0 }, i === 0)
      if (!i) assert.equal(t.mode, ladder ? 'ladder' : 'rope')
      if (t.mode === 'air') released = true
      if (released) assert.ok(['wall', 'air', 'ground'].includes(t.mode))
      const pose = joints()
      pose.forEach((v, k) =>
        assert.ok(distance(v, last[k]) < 0.34, `joint ${k} jumped on frame ${i} at ${x},${y}`),
      )
      last = pose
    }
    assert.ok(released)
    assert.equal(t.mode, 'ground')
    assert.equal(p.z, base)
  }
})

test('the occupied rope or ladder is drawn with the climber through a foreground wall', () => {
  for (const { x, y, dx, dy, ladder } of lines) {
    const { f, tick } = outside(x - 0.32 * dx, y - 0.32 * dy, Math.atan2(dy, dx))
    for (let i = 0; i < 50; i++) tick({ climb: 1 }, i === 0)
    const mesh = new LiveMesh()
    helicopter(f, 0, undefined, mesh)
    const colors = new Set()
    for (let i = mesh.pilotStart + 3; i < mesh.pilotEnd; i += 5) colors.add(mesh.buffer[i])
    assert.ok(colors.has(ladder ? 0x516575 : 0xffbd3a))
  }
})

test('both gloves sweep together, the head lifts to breathe and the heels gather before the glide', () => {
  const { p, t, joints } = outside(5, -13)
  Object.assign(t, { mode: 'swim', immersion: 1, stroke: 1 })
  p.z = -1.918
  function phase(u) {
    t.cycle = 2 * Math.PI * u
    return joints().map(([x, y, z]) => [x - p.x, y - p.y, z - p.z])
  }
  const sweep = phase(0.245), breath = phase(0.37), gather = phase(0.51), glide = phase(0.85)
  assert.ok(outdoorPose(p).duck > 1.65)
  assert.ok(breath[1][2] > glide[1][2] + 0.1)
  for (const [side, knee, boot, glove] of [[-1, 3, 4, 7], [1, 9, 10, 13]]) {
    assert.ok(side * sweep[glove][1] > 0.62)
    assert.ok(breath[glove][0] < 0.62)
    assert.ok(side * gather[knee][1] > 0.39 && gather[boot][2] > glide[boot][2] + 0.12)
    assert.ok(glide[glove][0] > 1.06 && Math.abs(glide[glove][1]) < 0.12)
    assert.ok(glide[boot][0] < -0.9 && Math.abs(glide[boot][1]) < 0.13)
  }
})

test('the paired breaststroke stays continuous from treading to full extension', () => {
  const { p, t, joints } = outside(5, -13)
  Object.assign(t, { mode: 'swim', immersion: 1 })
  p.z = -1.94
  for (const stroke of [0, 0.25, 0.45, 0.6, 0.8, 1]) {
    t.stroke = stroke
    t.cycle = 0
    let last = joints()
    for (let i = 1; i <= 72; i++) {
      t.cycle = (i * Math.PI) / 36
      const next = joints()
      next.forEach((v, k) => assert.ok(distance(v, last[k]) < 0.15))
      last = next
    }
  }
})

test('a running approach to a gable transfers from a planted toe to both hands, then back into the stride', () => {
  for (const [x, y, yaw, press] of [
    [-6, 7, Math.PI, 70],
    [-26.1, 7.95, -0.489, 55],
    [-31, 42, Math.PI, 28],
  ]) {
    const { p, t, tick, joints } = outside(x, y, yaw)
    const door = x === -31
    let previous = joints()
    let toe,
      hands,
      planted = 0,
      suspended = 0
    for (let i = 0; i < 188; i++) {
      const before = t.mode
      const forward = !door || i < 64
      tick(forward ? { x: Math.cos(yaw), y: Math.sin(yaw), jump: i >= press } : { climb: i >= 127 ? 1 : 0 })
      const pose = outdoorPose(p)
      const rig = joints()
      if (t.driveStep) {
        const boot = pose.foot(-t.front)
        const c = Math.cos(p.yaw),
          s = Math.sin(p.yaw)
        const sole = [p.x + c * boot.x - s * boot.y, p.y + s * boot.x + c * boot.y, p.z + boot.clearance]
        if (toe && distance(toe, sole) < 0.003) planted++
        toe = sole
      }
      if (t.driveStep || t.mode === 'hang' || t.mode === 'mantle') {
        for (const part of [0, 3, 4, 6, 7, 9, 10, 12, 13]) {
          assert.ok(distance(rig[part], previous[part]) < (part === 0 ? 0.14 : 0.26))
        }
      }
      if (t.mode === 'hang') suspended++
      if (t.mode === 'hang' || (t.mode === 'mantle' && t.time < t.span * 0.44)) {
        hands ??= rig
        for (const id of [7, 13]) {
          assert.ok(distance(rig[id], hands[id]) < 0.002)
          const [gx, gy, gz] = rig[id]
          assert.ok(
            Math.abs(gz - support(gx + 0.01 * Math.cos(p.yaw), gy + 0.01 * Math.sin(p.yaw)) - 0.036) < 0.004,
          )
        }
      }
      if (before === 'mantle' && t.mode === 'ground') {
        assert.ok(distance(rig[4], previous[4]) < 0.025 && distance(rig[10], previous[10]) < 0.025)
        break
      }
      previous = rig
    }
    assert.ok(planted >= 3 && hands)
    assert.equal(t.mode, 'ground')
    assert.ok(p.z > 3.2)
    if (door) {
      assert.ok(suspended > 40)
      assert.ok(Math.abs(toe[2] - 2.41) < 0.003)
    } else {
      assert.equal(suspended, 0)
      assert.ok(p.speed > 2.8)
      assert.ok(Math.abs(hands[7][2] - hands[13][2]) > 0.15)
    }
  }
})

test('a close reach keeps the helmet outside the awning and both hands on the catch', () => {
  for (const stop of [6, 15, 22]) {
    const { t, tick, joints } = outside(329, 111.14, -Math.PI / 2)
    let first
    for (let i = 0; i < 94; i++) {
      tick({ y: i < stop ? -1 : 0, jump: i === 3 })
      if (t.mode !== 'vault' && t.mode !== 'hang') continue
      const rig = joints()
      if (rig[1][2] < t.grip.z - 0.09) assert.ok(rig[1][1] > t.grip.y + 0.096)
      if (t.mode !== 'hang' || t.time < 0.19) continue
      first ??= rig
      for (const j of [7, 13]) assert.ok(distance(first[j], rig[j]) < 0.002)
    }
    assert.ok(first)
  }
})

test('letting go late in a vault lands on the incoming stride and brakes on that foot', () => {
  for (const [x, y, dir, at, stop] of [
    [329, 116, -Math.PI / 2, 27, 70],
    [caseFace + 2.37, tallCase.y, Math.PI, 22, 40],
    [17, -0.6, Math.PI / 2, 12, 33],
  ]) {
    const { p, t, tick, joints } = outside(x, y, dir)
    let last,
      landed = false
    for (let i = 0; i < 115; i++) {
      const mode = t.mode
      tick({ x: i < stop ? Math.cos(dir) : 0, y: i < stop ? Math.sin(dir) : 0, jump: i === at })
      if (mode === 'vault' && t.mode === 'ground') {
        const now = joints()
        for (const foot of [4, 10]) assert.ok(distance(last[foot], now[foot]) < 0.275)
        assert.ok(p.speed > 0 && p.speed < 3)
        landed = true
      }
      if (t.mode === 'vault') last = joints()
    }
    assert.ok(landed)
    assert.equal(p.speed, 0)
  }
})

test('a running stop catches the face with a glove and can turn or climb straight out', () => {
  for (const [x, y, face] of [
    [caseFace + 3.94, tallCase.y, caseFace],
    [-9.19, 4, -13],
  ]) {
    for (const turn of [false, true]) {
      const { p, t, tick, joints } = outside(x, y, Math.PI)
      let last,
        press,
        first = 0,
        held = 0,
        max = 0
      for (let i = 0; i < 110; i++) {
        const leave = first && i >= first + 13
        tick(turn && leave ? { y: -1 } : { x: -1, jump: !turn && i === first + 13 && first > 0 })
        const rig = joints()
        if (t.stop && !first) first = i
        if (t.mode === 'ground' && i < first + 12 && first) {
          if (last) {
            for (const j of [4, 10]) max = Math.max(max, distance(last[j], rig[j]))
          }
          for (const j of [4, 7, 10, 13]) assert.ok(rig[j][0] >= face + 0.049)
          if (t.stop?.time > 0.14) {
            const palm = rig[t.stop.side > 0 ? 13 : 7]
            press ??= palm
            assert.ok(distance(press, palm) < 0.002)
            assert.ok(Math.abs(palm[0] - face - 0.093) < 0.012)
            held++
          }
        }
        if (leave && !turn && t.mode === 'vault') break
        last = rig
      }
      assert.ok(held >= 3 && max < 0.22)
      if (turn) assert.ok(p.y < y - 1.5)
      else assert.equal(t.mode, 'vault')
    }
  }
})

test('a standing high climb takes weight on the roof before the next stride', () => {
  for (const [x, y, yaw, jump] of [
    [caseFace + 3.94, tallCase.y, Math.PI, 55],
    [-12.24, 4, Math.PI, 0],
    [-35.86, 47.65, -Math.PI / 2, 0],
    [329, 111.27, -Math.PI / 2, 0],
    [-12, -2.24, Math.PI / 2, 0],
  ]) {
    const { p, t, tick, joints } = outside(x, y, yaw)
    const height = joints()[0][2]
    const climb = []
    for (let i = 0; i < jump + 65; i++) {
      tick({ x: Math.cos(yaw), y: Math.sin(yaw), jump: i === jump })
      if (t.mode === 'vault' || climb.length) climb.push(joints())
      if (climb.length && t.mode === 'ground') break
    }
    assert.equal(t.mode, 'ground')
    assert.ok(p.z >= 1.85 && p.speed > 3.4)
    if (!jump) assert.ok(climb[1][0][2] < height - 0.029)
    const lead = t.front > 0 ? 10 : 4
    const planted = climb.slice(-5)
    for (const rig of planted) assert.ok(distance(rig[lead], planted[0][lead]) < 0.002)
    assert.ok(planted.at(-1)[0][2] > planted[0][0][2] + 0.02)
    for (let i = 1; i < climb.length; i++) {
      assert.ok(distance(climb[i][0], climb[i - 1][0]) < 0.145)
    }
  }
})

test('landing sideways and running out along a veranda releases the trailing leg before it pulls the hips down', () => {
  // Come in obliquely, brace, then run along the frontage just before
  // landing. The stick and velocity agree while the hips still face in.
  const dx = Math.sin((26 * Math.PI) / 180),
    dy = -Math.cos((26 * Math.PI) / 180)
  const { p, t, tick, joints } = outside(
    -60 - 5.5 + (11 * 17) / 23 - dx * 1.63,
    67.2 - dy * 1.63,
    Math.atan2(dy, dx),
  )
  let hit = false,
    steps = 0,
    last
  for (let i = 0; i < 92; i++) {
    tick({ x: i < 65 ? dx : 1, y: i < 65 ? dy : 0, jump: i >= 40 && i < 57 })
    hit ||= t.mode === 'wall'
    const j = joints()
    if (hit && t.mode === 'ground') {
      assert.ok(j[0][2] - p.z > 0.65)
      if (last) assert.ok(Math.abs(j[0][2] - last[0][2]) < 0.115)
      steps++
    }
    last = j
  }
  assert.ok(steps >= 18 && p.speed > 5 && p.x > -54)
})

test('a buffered jump off the first landing step keeps the incoming arm swing', () => {
  const aid = bays.find(b => b.id === 'aid')
  const { tick, t, joints } = outside(aid.x + 1.92, aid.y, 0)
  let last,
    mode,
    caught = false
  for (let i = 0; i < 40; i++) {
    tick({ x: 1, y: 0, jump: i >= 26 })
    const j = joints()
    if (i > 26 && mode === 'ground' && t.mode === 'air') {
      caught = true
      for (const index of [6, 7, 12, 13]) assert.ok(distance(last[index], j[index]) < 0.24)
    }
    last = j
    mode = t.mode
  }
  assert.ok(caught)
})

test('the pilot clears the flight cases when dropping from either lid or jogging through the gap', () => {
  const mesh = new LiveMesh()
  const [tall, low] = cargo
  for (const [x, y, vx, vy, ticks, landing = 0] of [
    [low.x + .83, low.y, 0, -0.24, 15],
    // 1.16 m/s drops into the aisle. At 2.52 m/s the pilot clears
    // its 78 cm width before falling to the height of the low lid.
    [tall.x + .83, tall.y, 0, 0.11, 55],
    [tall.x + .83, tall.y, 0, 0.24, 32, low.h],
    [tall.x + 3.05, tall.y + 1.18, -0.3, 0, 104],
    [tall.x - 2.25, tall.y + 1.42, 0.3, 0, 100],
  ]) {
    const { f, p, control } = outside(x, y, Math.atan2(vy, vx))
    for (let i = 0; i < ticks + 60; i++) {
      control(i < ticks ? { x: vx, y: vy } : { x: 0, y: 0 })
      mesh.length = 0
      traveller(mesh, f, [p.x, p.y, p.z], p.yaw, pilotId, outdoorPose(p))
      assert.ok(mesh.length > 0)
      // Check the animated boots, knees and sleeves against the panels
      // and straps, including the frames before the landing settles.
      for (const b of cargo) {
        for (let j = 0; j < mesh.length; j += 5) {
          if (mesh.buffer[j + 2] >= b.h - 0.002) continue
          if (Math.abs(mesh.buffer[j] - b.x) >= b.w + 0.01) continue
          if (Math.abs(mesh.buffer[j + 1] - b.y) < b.d + 0.02)
            assert.fail(`pilot entered ${b.h} m case on frame ${i} from ${x}, ${y}`)
        }
      }
    }
    assert.equal(p.z, landing)
    if (landing) assert.ok(Math.abs(p.y - low.y) < low.d)
    else if (vx) assert.ok((p.x - tall.x) * Math.sign(vx) > tall.w)
    else assert.ok(p.y > tall.y + tall.d && p.y < low.y - low.d)
  }
  // Continuing toward the higher lip should still carry the pilot up.
  const { p, control } = outside(low.x + .83, low.y, -Math.PI / 2)
  for (let i = 0; i < 106; i++) control({ x: 0, y: i < 26 ? -0.24 : 0 })
  assert.equal(p.z, tall.h)
})

test('jogging beside solids and stepping off their tops keep the whole pilot clear on both maps', () => {
  const mesh = new LiveMesh()
  const [[tx,ty]]=deliveries
  for (const [name, x, y, ticks, left, right, front, top, region] of [
    ['practice platform', -7.04, 21.05, 45, -5.84, -3.08, 20.79, 1.83, airport],
    ['fence', 9.72, 12.34, 112, 10.92, 20.68, 12.08, 1.1],
    ['delivery pallets', tx-1.2, ty+1.36, 57, tx, tx+4, ty+1.1, 0.95],
    ['parked pickup', -15.4, 0.41, 61, -14.2, -9.8, 0.15, 1.1],
    ['drivable pickup', 10.6, 9.347, 25, 8.465, 12.735, 9.497, 1.11],
    ['tower', 1.55, 26.07, 25, -0.49, 3.59, 26.22, 5.15, airport],
    ['sawmill', -18, -63.65, 25, -26.5, -9.5, -63.5, 6],
  ]) {
    const drop = y < front
    const { f, p, control } = outside(x, y, drop ? Math.PI / 2 : 0, region)
    if (drop) {
      p.z = support(x, y, f.parking)
      stand(p)
      assert.ok(p.z > 0, name)
    }
    const move = drop ? { x: 0, y: 0.04 } : { x: 0.3, y: 0 }
    for (let i = 0; i < ticks + 65; i++) {
      control(i < ticks ? move : { x: 0, y: 0 })
      if (p.travel.mode !== 'ground' || p.z >= top) continue
      mesh.length = 0
      traveller(mesh, f, [p.x, p.y, p.z], p.yaw, pilotId, outdoorPose(p))
      for (let j = 0; j < mesh.length; j += 5) {
        if (mesh.buffer[j] < left || mesh.buffer[j] > right || mesh.buffer[j + 2] >= top) continue
        if (mesh.buffer[j + 1] < front) assert.fail(`pilot entered ${name} on frame ${i}`)
      }
    }
    // On a drop, allow the departing stride to carry through the
    // remaining fall after the pilot's shoulders clear the side.
    const carry = drop ? 0.04 * runSpeed * Math.max(0, Math.sqrt(2 * top / 9.81) - 0.27) : 0
    const reach = drop ? 0.42 + carry : 0.6
    assert.ok(p.x > left && p.x < right && p.y > front && p.y < front + reach, name)
    assert.equal(p.z, 0, name)
  }
})

test('the narrow gap between loaded pallets stops a walking step but allows a jump onto the lower stack', () => {
  const [,upper,lower]=pallets
  assert.ok(lower.y-lower.d-upper.y-upper.d<.78)
  for(const pace of [.04,.25]){
    const { p,control }=outside(upper.x,upper.y+upper.d-.21,Math.PI/2)
    for(let i=0;i<70;i++)control({x:0,y:.04})
    assert.equal(p.z,upper.h)
    assert.ok(p.y<=upper.y+upper.d)
    for(let i=0;i<112;i++)control({x:0,y:i<44?pace:0,jump:i<11})
    assert.ok(p.y>=lower.y-lower.d)
    assert.equal(p.z,lower.h)
  }
})

test('the boots cast the pilot shadow without extra black ovals on the ground', () => {
  const { f, p, tick } = outside(-40, 48.8, -Math.PI / 2)
  const m = new LiveMesh()
  const contacts = () => {
    const view = framing(f, 0, 1140, 680, false, false, -0.43)
    const live = helicopter(f, 0, view, m, 0.5)
    let count = 0
    for (let i = m.solidLength; i < live.length; i += 15) {
      if (Math.floor(live[i + 4]) !== 7 || live[i + 3] !== 0) continue
      assert.ok(i >= m.shadowLength)
      assert.ok(Math.hypot(live[i] - p.x, live[i + 1] - p.y) < 1)
      assert.ok(live[i + 4] < 7.2)
      count++
    }
    return count
  }
  for (let i = 0; i < 62; i++) tick({ y: i < 53 ? -1 : 0 })
  assert.ok(p.y < 46.3)
  assert.equal(contacts(), 0)
  assert.ok(m.pilotEnd > m.bodyStart && m.pilotEnd <= m.shadowLength)
  tick({ jump: true })
  assert.ok(p.z > 0 && contacts() === 0)
  for (let i = 0; i < 14; i++) tick({ jump: true })
  assert.ok(p.z > 0.45)
  assert.equal(contacts(), 0)
  for (let i = 0; i < 36; i++) tick()
  assert.equal(contacts(), 0)
  p.mode = 'seated'
  assert.equal(contacts(), 0)
})

test('a last-step vault takes weight on the flight case without pushing a knee through its front', () => {
  for (const jump of [27, 49, 53, 55, 59, 75]) {
    const box=cargo[1], face=box.y+box.d
    const { p, t, tick, joints } = outside(box.x,face+4.54, -Math.PI / 2)
    let vault = false,
      planted = 0,
      last
    for (let i = 0; i < jump + 70; i++) {
      tick({ y: -1, jump: i === jump })
      const rig = joints()
      if (t.mode === 'vault') {
        vault = true
        assert.ok(Math.abs(t.grip.y - face) < 0.004)
        for (const j of [3, 9]) {
          const [, y, z] = rig[j]
          assert.ok(y >= face + 0.067 || z >= box.h + 0.067, `knee at ${jump}/${i}`)
        }
        if (last) {
          for (const j of [7, 13]) assert.ok(distance(last[j], rig[j]) < 0.31)
          const lead = t.front > 0 ? 10 : 4
          if (rig[lead][1] < face && distance(last[lead], rig[lead]) < 0.002) planted++
        }
      }
      if (vault && t.mode === 'ground') break
      last = rig
    }
    assert.ok(vault && t.mode === 'ground' && Math.abs(p.z - box.h) < 0.001)
    if (jump >= 59) assert.ok(planted >= 4)
  }
})

test('a jog brakes into a person and carries through either open side', () => {
  for (const offset of [0, 0.15, -0.35]) {
    const { f, p, tick, joints } = outside(2, 48)
    const person = Object.assign(f.staff[0], { x: 5.56, y: 48 + offset, z: 0, route: 0 })
    f.staff = [person]
    let closest = Infinity
    for (let i = 0; i < 110; i++) {
      const speed = p.speed
      tick({ x: 1 })
      assert.ok(speed - p.speed < 0.59)
      assert.ok(p.speed < 5.41)
      const distance = Math.hypot(p.x - person.x, p.y - person.y)
      closest = Math.min(closest, distance)
      if (distance < 1.26) {
        const pose = joints()
        for (const hand of [pose[7], pose[13]])
          assert.ok(Math.hypot(hand[0] - person.x, hand[1] - person.y) > 0.236)
      }
    }
    assert.ok(closest > 0.63 && closest < 0.81)
    if (offset) assert.ok(p.x > 8 && p.speed > 5)
    else {
      assert.ok(p.x > 4.85 && p.x < 4.94 && p.speed < 0.01)
      assert.equal(p.y, 48)
    }
  }
})

test('a diagonal creep along the hardware wagon holds its facing and commits the last few centimetres of each step', () => {
  for (const angle of [4.799, 5.144, 5.27, 5.39]) {
    const dx = Math.cos(angle),
      dy = Math.sin(angle)
    const { p, tick } = outside(325 - 3.15 * dx, 115 - 3.15 * dy, angle)
    let before
    let previousYaw
    for (let i = 0; i < 490; i++) {
      tick({ x: 0.13 * dx, y: 0.13 * dy })
      if (i < 292) continue
      assert.equal(p.turn, null)
      if (previousYaw !== undefined) assert.ok(Math.abs(p.yaw - previousYaw) < 0.14)
      previousYaw = p.yaw
      if (before)
        for (let j = 0; j < 2; j++) {
          const boot = p.feet[j],
            old = before[j]
          assert.ok(Math.hypot(boot.x - old.x, boot.y - old.y, boot.lift - old.lift) < 0.072)
        }
      before = p.feet.map(({ x, y, lift }) => ({ x, y, lift }))
    }
    assert.ok(p.x > 325.15 && p.y > 114.54 && p.y < 114.65)
  }
})

test('a glancing run past the streetlight bends without losing an axis of motion', () => {
  const yaw = Math.PI * (1 - 2.5 * 0.055)
  const dx = Math.cos(yaw),
    dy = Math.sin(yaw)
  const { p, tick, joints } = outside(337 - 2.63 * dx, 127 - 2.63 * dy, yaw)
  for (let i = 0; i < 104; i++) {
    const speed = p.speed
    tick({ x: dx, y: dy })
    assert.ok(speed - p.speed < 0.62)
    assert.ok(Math.hypot(p.x - 335, p.y - 128) > 0.74)
    const pose = joints()
    for (const j of [4, 7, 10, 13]) assert.ok(Math.hypot(pose[j][0] - 335, pose[j][1] - 128) > 0.285)
  }
  assert.ok(p.x < 333 && p.speed > 5)
})

test('the last stroke finds clear planks and settles both gloves on the dock at any approach speed', () => {
  for (const pace of [0.24, 1]) {
    const { f, p, t, tick, joints } = outside(5, -11, -Math.PI / 2)
    for (let i = 0; i < 64; i++) tick({ y: -1 })
    let rig = joints()
    let camera = 0
    for (let i = 0; i < 200 && t.mode === 'swim'; i++) {
      camera = framing(f, 0, 1140, 680, false).centerZ
      rig = joints()
      tick({ x: -pace, climb: 0, across: -pace })
    }
    assert.equal(t.mode, 'hang')
    assert.ok(Math.abs(camera - framing(f, 0, 1140, 680, false).centerZ) < 0.02)
    const post = [2.18, -13.76]
    for (let i = 0; i < 76; i++) {
      const next = joints()
      for (const k of [6, 7, 12, 13]) {
        assert.ok(distance(rig[k], next[k]) < 0.197)
        assert.ok(distance(next[k].slice(0, 2), post) > 0.23)
      }
      if (i > 32)
        for (const k of [7, 13]) {
          assert.ok(Math.abs(next[k][0] - 2.32) < 0.003)
          assert.ok(Math.abs(next[k][2] - 0.216) < 0.003)
          assert.ok(distance(next[k], rig[k]) < 0.001)
        }
      rig = next
      tick()
    }
    assert.equal(t.mode, 'hang')
    tick({ x: -1, climb: 1 })
    assert.equal(t.mode, 'mantle')
    for (let i = 0; i < 55; i++) tick()
    assert.equal(t.mode, 'ground')
    assert.equal(p.z, 0.18)
  }
})

test('the pilot carries a jump through the surface and can turn back to climb the end of the dock', () => {
  const { p, t, tick, joints } = outside(1.14, -15.25, -Math.PI / 2)
  let contact, last
  for (let i = 0; i < 320 && (!contact || t.mode !== 'ground'); i++) {
    tick({ y: i < 103 ? -1 : i < 122 ? 0 : 1, jump: i >= 22 && i < 38 })
    const rig = joints()
    if (t.mode === 'swim' && !contact) {
      assert.ok(t.incomingVz < -7)
      contact = { i, z: p.z }
    }
    if (contact && i === contact.i + 1) assert.ok(p.z < contact.z - 0.11)
    if (last && i > 36) for (let k = 0; k < 14; k++) assert.ok(distance(last[k], rig[k]) < 0.24)
    last = rig
  }
  assert.ok(contact)
  assert.equal(t.mode, 'ground')
  assert.equal(p.z, 0.18)
})

test('running down the cut bank keeps the folded knee coming through under the hip', () => {
  const { p, t, tick, joints } = outside(5, -7.5, -Math.PI / 2)
  let previous = joints()
  let wading = 0
  for (let i = 0; i < 126; i++) {
    tick({ y: -1 })
    if (t.mode === 'ground' && p.z < -1.05) wading++
    const pose = joints()
    for (const k of [0, 3, 4, 9, 10]) assert.ok(distance(previous[k], pose[k]) < 0.23)
    previous = pose
  }
  assert.ok(wading >= 20)
  assert.equal(t.mode, 'swim')
})

test('dropping a wet grip and pushing off the dock both return directly to a swim', () => {
  for (const jump of [false, true]) {
    const { p, t, tick, joints } = outside(5, -11, -Math.PI / 2)
    for (let i = 0; i < 64; i++) tick({ y: -1 })
    for (let i = 0; i < 90 && t.mode === 'swim'; i++) tick({ x: -1 })
    for (let i = 0; i < 48; i++) tick()
    assert.equal(t.mode, 'hang')
    const before = p.x
    let previous = joints()
    tick({ jump, drop: !jump })
    for (let i = 0; i < 45; i++) {
      assert.equal(t.mode, 'swim')
      const pose = joints()
      for (const k of [1, 6, 7, 12, 13]) assert.ok(distance(previous[k], pose[k]) < 0.21)
      previous = pose
      tick()
    }
    assert.ok(jump ? p.x > before + 0.76 : p.x > before + 0.14 && p.x < before + 0.4)
    assert.ok(p.z < -2)
  }
})

test('an oblique stroke clears both the mooring posts and the hull without losing buoyancy', () => {
  for (const [x, y, yaw] of [
    [-1.241, -18.15, 1.274],
    [2.238, -20.956, 0.576],
  ]) {
    const { p, t, tick, joints } = outside(x, y, yaw)
    const dx = Math.cos(yaw),
      dy = Math.sin(yaw)
    Object.assign(p, { z: -1.935, vx: dx * 1.98, vy: dy * 1.98, speed: 1.98 })
    Object.assign(t, { mode: 'swim', immersion: 1, stroke: 1, time: 1.35 })
    for (let i = 0; i < 151 && t.mode === 'swim'; i++) {
      const z = p.z
      tick({ x: dx, y: dy })
      assert.ok(Math.abs(p.z - z) < 0.14)
      for (const [u, v, h] of joints().slice(0, 14)) {
        if (h > 0.68) continue
        for (const px of [0.18, 2.18])
          for (const py of [-19.4, -16.58, -13.76]) {
            assert.ok(Math.hypot(u - px, v - py) > 0.21)
          }
      }
    }
  }
})

test('a heel strike just short of the cycle boundary still plants for the next step', () => {
  for (const side of [-1, 1]) {
    const { p, tick, joints } = outside()
    for (let i = 0; i < 90; i++) tick({ x: 0.46 })
    const boot = p.feet[side > 0 ? 1 : 0]
    for (let i = 0; i < 64; i++) {
      const age = (p.phase + (side > 0 ? 1 : 0)) % 2
      if (boot.start && age > 1.94) break
      tick({ x: 0.46 })
    }
    assert.ok(boot.start)
    p.phase = (side > 0 ? 1 : 2) - 0.0000008
    tick({ x: 0.46 })
    assert.equal(boot.start, null)
    const target = [boot.x, boot.y, boot.z]
    for (let i = 0; i < 7; i++) {
      tick({ x: 0.46 })
      assert.deepEqual([boot.x, boot.y, boot.z], target)
      assert.ok(joints()[0][2] > p.z + 0.7)
    }
  }
})

test('exposed stones take weight on the same facets the pilot walks across', () => {
  const stone = riverBank().rocks.find(
    (b) => b.x > -7 && b.x < -5 && b.y > -20 && b.r > 0.82 && b.crown[2] > -0.8,
  )
  const { crown, rim } = stone
  assert.equal(ground(crown[0], crown[1]), -1)
  for (let k = 0; k < rim.length; k++) {
    const center = crown.map((v, i) => (v * 2 + rim[k][i] + rim[(k + 1) % 6][i]) * 0.25)
    assert.ok(Math.abs(support(center[0], center[1]) - center[2]) < 0.001)
  }
  const { p, t, tick } = outside(crown[0], crown[1])
  for (let i = 0; i < 52; i++) tick()
  assert.equal(t.mode, 'ground')
  assert.ok(Math.abs(p.z - crown[2]) < 0.001)
})

test('a running jump onto the last stone has a single landing before the first swim stroke', () => {
  const x = 336.5
  const { t, tick, joints } = outside(x, creek(x) + bank(x) + 3.18, -Math.PI / 2)
  const modes = [t.mode]
  let pose = joints()
  for (let i = 0; i < 112; i++) {
    tick({ y: -1, jump: i >= 8 && i < 31 })
    const next = joints()
    if (modes.at(-1) !== t.mode) modes.push(t.mode)
    for (const k of [0, 3, 4, 9, 10]) assert.ok(distance(pose[k], next[k]) < 0.285)
    pose = next
  }
  assert.deepEqual(modes, ['ground', 'air', 'ground', 'swim'])
})

test('a stroke from either side of the fishing pier clears the cap and brings a knee onto the deck', () => {
  const dock = fishingPier
  for (const direction of [-1,1]) {
    const y = (dock.rows[0]+dock.rows[1])/2 - direction*.31
    const a = (17 * Math.PI) / 180 + (direction > 0 ? 0 : Math.PI)
    const dx = Math.cos(a),
      dy = Math.sin(a)
    const lip = direction > 0 ? dock.left : dock.right
    const { p, t, tick, joints } = outside(lip - direction * 1.28 - dx * 0.14, y - dy * 0.14, a)
    Object.assign(p, { z: -1.935, vx: dx * 1.98, vy: dy * 1.98, speed: 1.98 })
    Object.assign(t, { mode: 'swim', immersion: 1, cycle: 2.6, stroke: 1, time: 1.35 })
    let pose = joints(),
      caught = false
    for (let i = 0; i < 115 && t.mode !== 'ground'; i++) {
      tick({ x: dx, y: dy })
      const next = joints()
      if (t.mode === 'hang') {
        caught = true
        assert.equal(t.grip.x, lip)
        assert.ok(dock.rows.every((py) => Math.abs(t.grip.y - py) > 0.68))
      }
      for (const k of [3, 6, 7, 9, 12, 13]) {
        assert.ok(distance(pose[k], next[k]) < 0.225)
        const [x, y, z] = next[k]
        if (z < dock.cap + 0.07)
          for (const px of dock.sides)
            for (const py of dock.rows) assert.ok(Math.hypot(x - px, y - py) > 0.21)
      }
      pose = next
    }
    assert.ok(caught)
    assert.equal(t.mode, 'ground')
    assert.equal(p.z, dock.height)
  }
})

test('after a jump tap, pressing into a trunk stays active and releases the shoulder on reversal', () => {
  const tree = nearbyTrees(-280.5, -14.94).find(({ x, y }) => Math.hypot(x + 280.54, y + 14.94) < 0.6)
  const { p, tick, joints } = outside(tree.x - 1.4, tree.y)
  let pose = joints()
  for (let i = 0; i < 202; i++) {
    tick({ x: i < 165 ? 1 : -1, jump: i === 8 })
    if (i >= 156) assert.equal(p.arms.radio, 0)
    if (i === 164) assert.ok(Math.abs(p.x - tree.x) < 0.72)
    const next = joints()
    for (const k of [6, 12]) assert.ok(distance(next[k], pose[k]) < 0.25)
    pose = next
  }
  assert.ok(p.x < tree.x - 1.8)
})

test('traffic and the swimmer cross at different heights on the same patch of river', () => {
  const { f, p, t, joints } = outside(bridge.x - 6, bridge.y - 2.25)
  f.traffic = createTraffic()
  let overlap = 0
  for (let i = 0; i < 454; i++) {
    step(f, { ...neutral(), walk: jog({ x: i < 143 ? 0 : 1, jump: i === 188 || i === 259 || i === 341 }) })
    assert.equal(t.mode, 'swim')
    if (Math.abs(p.x - bridge.x) > bridge.width * 0.5) continue
    assert.ok(joints()[1][2] < -0.26)
    assert.equal(ground(p.x, p.y), bridge.height)
    for (const car of f.traffic)
      if (Math.abs(car.x - p.x) < 1.3 && Math.abs(car.y - p.y) < car.length * 0.5) {
        overlap++
        assert.ok(car.z > p.z + 2)
      }
  }
  assert.ok(overlap > 10)
  assert.ok(p.x > bridge.x + 5)
})

test('a glancing swim slips past the bridge pile and a square stroke comes to rest', () => {
  const post = bridgePiles.find((b) => b.x < bridge.x && Math.abs(b.y - bridge.y) < 0.5)
  for (const offset of [0, 0.48]) {
    const { p, t, tick, joints } = outside(bridge.x - 6, post.y + offset)
    for (let i = 0; i < 246; i++) {
      tick({ x: i > 30 ? 1 : 0, jump: i === 73 })
      assert.equal(t.mode, 'swim')
      const pose = joints()
      for (const k of [1, 6, 7, 12, 13]) {
        const [x, y, z] = pose[k]
        if (z < -1.19) continue
        const gap = Math.hypot(
          Math.max(0, Math.abs(x - post.x) - post.half),
          Math.max(0, Math.abs(y - post.y) - post.half),
        )
        assert.ok(gap > 0.088)
      }
    }
    if (offset) {
      assert.ok(p.x > bridge.x + 0.6)
      assert.ok(p.y > post.y + 1)
    } else {
      assert.ok(p.x < post.x - 1)
      assert.ok(t.stroke < 0.08)
      assert.ok(Math.abs(p.y - post.y) < 0.01)
    }
  }
})

test('turning onto a line and restarting never snap the reaching arm or slide both hands', () => {
  for (const l of lines.filter((l) => l.x < 0 && l.top === 6)) {
    for (const stop of [62, 67, 71, 78, 94, 105]) {
      const { p, t, tick, joints } = outside(
        l.x - l.dx * 0.61,
        l.y - l.dy * 0.61,
        Math.atan2(l.dy, l.dx) + (stop === 62 ? Math.PI : 0),
      )
      let last = joints()
      for (let i = 0; i < stop + 45; i++) {
        tick({ climb: i < stop ? 1 : i < stop + 31 ? 0 : -1 }, i === 5)
        const next = joints()
        if (i >= 5) {
          assert.equal(t.mode, l.ladder ? 'ladder' : 'rope')
          for (const k of [3, 4, 6, 7, 9, 10, 12, 13]) {
            assert.ok(distance(next[k], last[k]) < 0.21, 'jump in joint ' + k + ' at ' + i)
          }
          if (p.z > 0.55 && i >= stop - 1)
            assert.ok(
              [7, 13].some((k) => distance(last[k], next[k]) < 0.001),
              'lost grip at ' + i,
            )
        }
        last = next
      }
    }
  }
})
test('falling back toward the roof after kicking off the ladder catches the edge before pulling over', () => {
  const l = lines.find((l) => l.ladder && l.x < 0)
  const { p, t, tick, joints } = outside(
    l.x + 0.94 * l.dx,
    l.y + 0.94 * l.dy,
    Math.atan2(l.dy, l.dx) + Math.PI,
  )
  tick({ climb: -1 }, true)
  for (let i = 0; i < 135 && p.z > l.top - 0.82; i++) tick({ climb: -1 })
  assert.equal(t.mode, 'ladder')
  tick({ jump: true })
  assert.equal(t.mode, 'air')
  let caught = false,
    last = joints()
  for (let i = 0; i < 120 && t.mode !== 'ground'; i++) {
    tick({ x: l.dx, y: l.dy, climb: 1 })
    if (t.mode === 'hang') caught = true
    const pose = joints()
    for (const k of [6, 7, 12, 13]) assert.ok(distance(last[k], pose[k]) < 0.28, 'arm snapped at ' + i)
    last = pose
  }
  assert.ok(caught)
  assert.equal(t.mode, 'ground')
  assert.equal(p.z, l.top)
})
test('jumping with a glove pressed against a high wall releases it before reaching for the top', () => {
  const { t, tick, joints } = outside(-9.2, 4, Math.PI)
  for (let i = 0; i < 44; i++) tick({ x: -1 })
  assert.ok(t.stop?.press)
  const before = joints()
  tick({ x: -1, jump: true })
  assert.equal(t.mode, 'vault')
  const after = joints()
  for (const k of [7, 13]) assert.ok(distance(before[k], after[k]) < 0.18)
})

test('the last approach plants both feet before boarding, even after braking or turning back beside the skid', async () => {
  const { cockpitPose } = await import('../src/games/chopperValley/cabin.ts')
  const { crossingTime, doorway } = await import('../src/games/chopperValley/pilot.ts')
  for (const side of [-1, 1])
    for (const [angle, length, heading, run] of [
      [0, 0, side > 0 ? 0 : Math.PI, 0],
      [-1.49, 0.3, 0.75, 0],
      [1.52, 1.46, 1.6, 0],
      [0.9, 2.25, 0, 1],
      [-1.5, 2.51, 0, 1],
      [0, 2.35, 0, 0.65],
    ]) {
      const { f, p, tick, joints } = outside()
      const spot = doorway(f, side),
        dx = side * Math.cos(angle),
        dy = Math.sin(angle)
      Object.assign(p, {
        x: spot.x + dx * length,
        y: spot.y + dy * length,
        yaw: run ? Math.atan2(-dy, -dx) : heading,
        side,
        z: f.z,
      })
      stand(p)
      if (run) for (let i = 0; i < (run === 1 ? 33 : 44); i++) tick({ x: -run * dx, y: -run * dy })
      let last = joints()
      for (let i = 0; i < 132; i++) {
        updatePilot(f, { ...neutral(), vehicle: i === 0, walk: { x: 0, y: 0 } }, 1 / 60, 0)
        if (p.mode === 'entering') break
        const a = joints()
        assert.ok(distance(a[4], a[10]) > 0.115 && distance(a[3], a[9]) > 0.132)
        assert.ok(distance(a[1], last[1]) < 0.125)
        last = a
      }
      assert.equal(p.mode, 'entering')
      assert.ok(p.feet.every((b) => !b.start))
      const { x, y, yaw, pose } = cockpitPose(side, crossingTime, true, false, p.z - f.z, outdoorPose(p))
      const c = Math.cos(f.yaw),
        s = Math.sin(f.yaw)
      const mesh = new Mesh(),
        next = []
      mesh.stamp = () => next.push(mesh.transform([0, 0, 0]))
      traveller(mesh, f, [f.x + x * c - y * s, f.y + x * s + y * c, f.z], f.yaw + yaw, pilotId, pose)
      for (const k of [0, 1, 4, 7, 10, 13]) assert.ok(distance(last[k], next[k]) < 0.055)
    }
})

function pushFromLip(awning, side, frames) {
  const actor = awning ? outside(-35.86, 48.83, -Math.PI / 2) : outside(caseFace + 1.62, tallCase.y, Math.PI)
  const toward = awning ? { y: -1 } : { x: -1 }
  for (let i = 0; i < 32; i++) actor.tick({ ...toward, jump: i >= 17 })
  for (let i = 0; i < 60; i++) actor.tick()
  for (let i = 0; i < frames; i++) actor.tick({ across: side })
  assert.equal(actor.t.mode, 'hang')
  return { ...actor, toward }
}

test('a jump from a shimmy pushes against the rim before the hands swing free', () => {
  for (const awning of [true, false])
    for (const side of [-1, 1]) {
      const { p, t, tick, joints } = pushFromLip(awning, side, 9)
      const first = joints()
      let last = first
      for (let i = 0; i < 15; i++) {
        tick({ jump: i < 8 })
        assert.equal(t.mode, 'air')
        assert.ok((awning ? p.vx : -p.vy) * side > 0.4)
        const rig = joints()
        for (const glove of [7, 13]) {
          if (i <= 2) assert.ok(distance(first[glove], rig[glove]) < 0.018)
          assert.ok(distance(last[glove], rig[glove]) < 0.22)
          assert.ok(distance(last[glove - 1], rig[glove - 1]) < 0.21)
        }
        last = rig
      }
      assert.ok(distance(first[7], last[7]) > 0.38)
    }
})

test('letting go clears the rim and opens the boots for the actual drop', () => {
  for (const awning of [true, false]) {
    const { tick, t, joints } = pushFromLip(awning, 1, 9)
    let last = joints()
    tick({ drop: true })
    assert.equal(t.mode, 'air')
    for (let i = 0; i < 25 && t.mode === 'air'; i++) {
      tick({ drop: true })
      const rig = joints()
      for (const foot of [4, 10]) assert.ok(distance(last[foot], rig[foot]) < 0.16)
      for (const glove of [7, 13]) {
        const z = rig[glove][2] - t.grip.z
        const gap = awning ? rig[glove][1] - t.grip.y : rig[glove][0] - t.grip.x
        if (z < -0.02 && z > -0.23) assert.ok(gap > 0.075)
      }
      last = rig
    }
    assert.equal(t.mode, 'ground')
  }
})

test('steering back into the lip brings the hands to the surface before the fall stops', () => {
  for (const awning of [true, false])
    for (const wait of [0, 10, 13]) {
      const { t, tick, joints, toward } = pushFromLip(awning, 1, 12)
      let previous = joints()
      for (let i = 0; i < 48; i++) {
        tick({ jump: i < 10, ...(i >= wait ? toward : {}) })
        const rig = joints()
        for (const joint of [6, 7, 12, 13]) assert.ok(distance(previous[joint], rig[joint]) < 0.222)
        if (t.mode === 'hang') {
          assert.ok(i > 18)
          for (const j of [7, 13]) {
            const gap = awning ? rig[j][1] - t.grip.y : rig[j][0] - t.grip.x
            assert.ok(Math.hypot(gap, rig[j][2] - t.grip.z - 0.036) < 0.108)
          }
          break
        }
        assert.equal(t.mode, 'air')
        previous = rig
      }
      assert.equal(t.mode, 'hang')
      for (let i = 0; i < 80 && t.mode !== 'ground'; i++) tick(toward)
      assert.equal(t.mode, 'ground')
      assert.ok(joints()[4][2] > 2)
    }
})

test('a diagonal catch can reach over a veranda post without flipping either elbow', () => {
  const { t, tick, joints } = pushFromLip(true, -1, 12)
  tick({ jump: true, across: 0.76, x: 0.76, y: -0.65 })
  let last = joints()
  for (let i = 1; i < 45 && t.mode === 'air'; i++) {
    tick({ x: 0.76, y: -0.65, jump: i < 18, across: 0.76, climb: 0.65 })
    const rig = joints()
    for (const elbow of [6, 12]) assert.ok(distance(last[elbow], rig[elbow]) < 0.235)
    last = rig
  }
  assert.equal(t.mode, 'hang')
  assert.ok(t.hold.posts.some((x) => Math.abs(x - t.grip.x) < 0.34))
  for (let i = 0; i < 30; i++) tick()
  assert.equal(t.mode, 'hang')
  for (const j of [7, 13]) assert.ok(Math.abs(joints()[j][2] - t.grip.z - 0.036) < 0.01)
})


test('a late jump reversal transfers weight without crossing the knees or pulling down the hips', () => {
  // Catch on either foot, with the stick reversed just before touchdown
  // and in the first two ticks from a running jump.
  for (const [pace, run, hold, change, degrees] of [
    [0, 29, 25, 34, -177],
    [0, 29, 25, 30, -177],
    [0, 29, 25, 22, -179],
    [0, 29, 1, 20, -179],
    [0.55, 29, 1, 23, 180],
    [1, 36, 25, 34, -67],
    [1, 29, 25, 34, 180],
    [1, 29, 1, 28, 115],
    [1, 36, 25, 39, 98],
  ]) {
    const { p, t, tick, joints } = outside()
    const angle = (degrees * Math.PI) / 180
    for (let i = 0; i < 10; i++) tick()
    for (let i = 0; i < run; i++) tick({ x: pace })
    let frames = 0,
      previous,
      support = []
    for (let i = 0; i < 83; i++) {
      const move = i < change ? { x: pace } : { x: Math.cos(angle), y: Math.sin(angle) }
      tick({ ...move, jump: i < hold })
      if (!frames && t.mode !== 'ground') continue
      const rig = joints()
      assert.ok(rig[0][2] - p.z > 0.58)
      assert.ok(distance(rig[3], rig[9]) > 0.12)
      if (previous) {
        assert.ok(distance(rig[1], previous[1]) < 0.195)
        for (const boot of [4, 10]) assert.ok(distance(rig[boot], previous[boot]) < 0.29)
      }
      const planted = p.feet.map((b) => (b.start ? null : [b.x, b.y, b.z, b.yaw]))
      for (const [index, anchor] of planted.entries())
        if (anchor && support[index]) assert.deepEqual(anchor, support[index])
      previous = rig
      support = planted
      if (++frames === 29) break
    }
    assert.equal(frames, 29)
    assert.ok(p.vx * Math.cos(angle) + p.vy * Math.sin(angle) > 4.9)
  }
})

test('a held shimmy has a steady pace, keeps one palm locked and reverses without a lurch', () => {
  const { p, t, tick, joints } = pushFromLip(true, 1, 0)
  let last = joints(),
    at = p.x
  for (let i = 0; i < 199; i++) {
    tick({ across: i < 70 ? -1 : i < 140 ? 1 : 0 })
    const rig = joints()
    assert.equal(t.mode, 'hang')
    assert.ok(Math.min(distance(rig[7], last[7]), distance(rig[13], last[13])) < 0.001)
    if (i > 9 && i < 70) assert.ok(p.x - at < -0.019 && p.x - at > -0.024)
    if (i > 84 && i < 140) assert.ok(p.x - at > 0.019 && p.x - at < 0.024)
    assert.ok(distance(rig[0], last[0]) < 0.05)
    assert.ok(distance(rig[7], rig[13]) < 0.84)
    at = p.x
    last = rig
  }
  assert.equal(t.shift, null)
  tick({ across: -0.6 })
  for (let i = 0; i < 44; i++) tick()
  assert.ok(Math.abs(p.x - at) < 0.04)
})

test('a held run scrambles over the practice ridge in alternating loaded diagonals', () => {
  const { p, t, control, joints } = outside(ridge.x + 0.8, 46, -Math.PI / 2, airport)
  let top = 0, climbs = 0, grips = 0, diagonals = 0, changes = 0
  let previous = joints(), last
  for (let i = 0; i < 470; i++) {
    control({ x: 0, y: -1 })
    const rig = joints()
    assert.equal(t.mode, 'ground')
    top = Math.max(top, p.z)
    const grade = Math.hypot(p.gradeX, p.gradeY)
    if (grade > 0.38) {
      // Include both transitions, where a step used to jump a whole facet.
      for (const k of [3, 4, 9, 10]) assert.ok(distance(rig[k], previous[k]) < 0.28)
    }
    if (t.scramble?.weight > 0.94) {
      climbs++
      const hands = [7, 13]
      const travel = hands.map((k) => distance(rig[k], previous[k]))
      const side = travel[0] < travel[1] ? 0 : 1
      const [x, y, z] = rig[hands[side]]
      const gap = (z - airport.terrainHeight(x, y)) / Math.hypot(1, grade)
      if (travel[side] < 0.004 && gap > 0.025 && gap < 0.085) {
        grips++
        if (!p.feet[1 - side].start) diagonals++
        if (travel[1 - side] > 0.025 && side !== last) {
          last = side
          changes++
        }
      }
    }
    previous = rig
  }
  assert.ok(climbs > 240 && grips > 0.9 * climbs && diagonals > 0.7 * climbs && changes >= 12)
  assert.equal(top, ridge.h)
  assert.ok(p.z === 0 && p.y < 31 && p.vy < -9)
})

test('resting on rock keeps four contacts through the idle motion and steps away cleanly', () => {
  const { p, control, joints } = outside(ridge.x + 0.8, 46, -Math.PI / 2, airport)
  const climb = { x: 0, y: -1 }, restStick = { x: 0, y: 0 }
  for (let i = 0; i < 115; i++) control(climb)
  for (let i = 0; i < 36; i++) control(restStick)
  const rest = joints(), z = p.z
  let motion = 0
  for (let i = 0; i < 76; i++) {
    control(restStick)
    const rig = joints()
    for (const k of [4, 7, 10, 13]) assert.ok(distance(rig[k], rest[k]) < 0.002)
    motion = Math.max(motion, distance(rig[1], rest[1]))
  }
  assert.ok(motion > 0.008 && motion < 0.06)
  let last = joints()
  for (let i = 0; i < 66; i++) {
    control(climb)
    const rig = joints()
    for (const k of [1, 3, 9]) assert.ok(distance(rig[k], last[k]) < 0.15)
    last = rig
  }
  assert.ok(p.z > z + 1.5)
})

test('crossing a sharp mountain crest keeps the boots and knees with the body', () => {
  // Approach on a climbable shoulder, then cross onto the steeper descent.
  const { p, control, joints } = outside(364, -281, Math.atan2(0.25, 0.91))
  const start = p.z
  let crest = start, previous = joints()
  for (let i = 0; i < 227; i++) {
    control({ x: 0.91, y: 0.25 })
    crest = Math.max(crest, p.z)
    const rig = joints()
    for (const k of [3, 4, 9, 10]) assert.ok(distance(rig[k], previous[k]) < 0.26)
    previous = rig
  }
  assert.ok(crest - start > 2 && crest - p.z > 2)
})
