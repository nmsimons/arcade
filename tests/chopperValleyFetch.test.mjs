import test from 'node:test'
import assert from 'node:assert/strict'
import { workingSession } from '../src/games/chopperValley/autosave.ts'
import { suv } from '../src/games/chopperValley/motorPool.ts'
import {
  ballHint,
  ballRadius,
  ballTray,
  gripOffset,
  spareBalls,
  stepBall,
} from '../src/games/chopperValley/ball.ts'
import { ballMesh, ballPose, drawBallTray, gripMesh } from '../src/games/chopperValley/ballPose.ts'
import { drawDog } from '../src/games/chopperValley/dogs.ts'
import { traveller } from '../src/games/chopperValley/crew.ts'
import { dt, neutral } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { LiveMesh } from '../src/games/chopperValley/geometry.ts'
import { waterLevel } from '../src/games/chopperValley/lake.ts'
import { pilotId } from '../src/games/chopperValley/pilot.ts'
import { pilotContacts } from '../src/games/chopperValley/pilotAudio.ts'
import { outdoorPose } from '../src/games/chopperValley/traversalPose.ts'
import { pierAt, streamBed, walkingHeight } from '../src/games/chopperValley/valley.ts'
import { startDay, stepDay, summerMorning, tomorrow } from '../src/games/chopperValley/workingDay.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const delta = (a, b) => a.map((v, i) => v - b[i])
const length = (v) => Math.hypot(...v)
const hint = (f) => ballHint(f, 'X', 'Q')
const tick = (f, input = {}) => stepDay(f, { ...neutral(), ...input }, 0)
const press = (i, hold) => ({ action: i === 0, actionHeld: i < hold })

function outside(f, x = 16.7, y = 9, yaw = 0) {
  const at = (x, y) => ({ x, y, z: walkingHeight(x, y, 0, f.parking) })
  f.time = 3
  Object.assign(f.pilot, at(x, y), { yaw })
  stand(f.pilot, true)
  Object.assign(f.pepper, at(x + 1.2 * Math.cos(yaw + 2.76), y + 1.2 * Math.sin(yaw + 2.76)), {
    yaw,
    nap: 0,
    sit: 1,
    awake: true,
  })
  f.rooms.resume(f, 0)
  f.ball.place = 'hand'
  return f
}

// Inspect the actual transformed mesh, including the limb solver and
// sole pivots. Omit the ball and the curled fingers when comparing gaits.
class Glove extends LiveMesh {
  stamp(mesh) {
    const pt = this.transform([0, 0, 0])
    if (mesh === ballMesh()) this.ball = pt
    else if (mesh === gripMesh()) {
      this.grip = pt
      this.palm = this.transform([-gripOffset, 0, 0])
    } else {
      this.joints.push(pt)
      super.stamp(mesh)
    }
  }
  frame(f, holding = true) {
    this.length = 0
    this.joints = []
    this.ball = undefined
    this.grip = undefined
    this.palm = undefined
    this.pixelsPerMetre = 62
    const p = f.pilot,
      pose = outdoorPose(p)
    if (holding) ballPose(f, pose)
    traveller(this, f, [p.x, p.y, p.z], p.yaw, pilotId, pose)
    return pose
  }
}

test('the ball follows the free glove without changing the idle, stride, turn or jump', () => {
  const f = outside(startDay(), -7, 10, Math.PI / 2),
    p = f.pilot
  const full = new Glove(),
    bare = new Glove()
  let air = 0,
    sprint = 0,
    low = Infinity,
    high = -Infinity
  for (let i = 0; i < 185; i++) {
    tick(f, {
      walk: { x: i > 120 ? 0.85 : 0, y: i < 18 || i > 120 ? 0 : i < 40 ? 0.15 : 1, jump: i >= 79 && i <= 101 },
    })
    full.frame(f)
    bare.frame(f, false)
    assert.ok(full.ball, 'ball left the glove on frame ' + i)
    assert.deepEqual(full.grip, full.ball)
    const glove = bare.joints[7]
    assert.ok(length(delta(full.palm, glove)) < 1e-6)
    const [dx, dy] = delta(full.ball, glove)
    const forward = Math.cos(p.yaw) * dx + Math.sin(p.yaw) * dy
    assert.ok(forward < (i < 18 ? -0.04 : 0), 'palm turned up before a throw on frame ' + i)
    assert.deepEqual(full.buffer.subarray(0, full.length), bare.buffer.subarray(0, bare.length))
    assert.equal(f.ball.place, 'hand')
    if (p.travel.mode === 'air') air++
    if (p.speed > 8) sprint++
    low = Math.min(low, full.ball[2] - p.z)
    high = Math.max(high, full.ball[2] - p.z)
  }
  assert.ok(sprint > 15 && air > 22 && high - low > 0.48)
})

test('a toss grows into a body throw with a planted stride, a leading hip and continuous release', () => {
  const mesh = new Glove()
  let previous = 0
  for (const hold of [0, 10, 17, 18, 22, 28, 33, 40, 47, 94]) {
    const f = outside(startDay()),
      b = f.ball,
      p = f.pilot
    const frames = []
    let release = 0
    for (let i = 0; i < hold + 56; i++) {
      tick(f, press(i, hold))
      const pose = mesh.frame(f)
      if (!release && b.place === 'flying') release = i
      const last = frames.at(-1)
      const ball = mesh.ball ?? [b.x, b.y, b.z]
      if (last) {
        for (const [j, joint] of mesh.joints.entries())
          assert.ok(
            length(delta(joint, last.joints[j])) < 0.212,
            'discontinuous limb at hold ' + hold + ' frame ' + i,
          )
      }
      frames.push({
        ball,
        joints: mesh.joints,
        hips: pose.gait.pelvis,
        ribs: pose.twist ?? 0,
        boot: Array.from(mesh.soles.slice(6)),
        head: mesh.head[0],
        vx: b.vx,
        vz: b.vz,
      })
    }
    assert.ok(release > hold && release < hold + 27)
    const wind = frames[release - 12],
      drive = frames[release - 5],
      away = frames[release]
    assert.ok(drive.hips > 0 && drive.ribs < 0)
    assert.ok(away.vx > previous || (hold > 47 && away.vx === previous))
    previous = away.vx
    const run = delta(away.ball, frames[release - 1].ball).map((v) => v / dt)
    assert.ok(length(delta(run, [away.vx, 0, away.vz])) < 1.03)
    assert.ok(away.boot[0] - wind.boot[0] > 0.22)
    for (const frame of frames.slice(release - 3, release + 9))
      assert.ok(length(delta(frame.boot, away.boot)) < 0.002)
    assert.ok(frames[release + 6].head - wind.head > (hold > 40 ? 0.6 : 0.27))
    assert.ok(Math.abs(p.x - 16.7) < 0.001 && Math.abs(p.y - 9) < 0.001)
    assert.equal(b.play, undefined)
  }
})

test('throwing during a headset check eases the free hand away and the pilot watches Pepper return', () => {
  const f = outside(startDay(), -26.38, 16.6, -Math.PI / 2)
  const mesh = new Glove()
  for (let i = 0; i < 135; i++) tick(f)
  assert.equal(mesh.frame(f).action.radio, 1)
  let pose
  for (let i = 0; i < 260; i++) {
    const last = mesh.joints
    tick(f, press(i, 0))
    pose = mesh.frame(f)
    for (const [j, joint] of mesh.joints.entries())
      assert.ok(length(delta(joint, last[j])) < 0.14, 'joint ' + j + ' snapped on frame ' + i)
    if (i > 25) assert.equal(pose.action.radio, 0)
  }
  assert.match(hint(f), /Take ball from Pepper/)
  assert.ok(pose.look < -0.45)
  for (let i = 0; i < 65; i++) tick(f, press(i, 0))
  assert.equal(f.ball.place, 'hand')
  assert.equal(f.ball.watch, undefined)
  assert.equal(mesh.frame(f).action.radio, 0)
})

test('a running pilot can plant, change aim and release once, or cancel with jump', () => {
  const f = outside(startDay(), -7, 10, Math.PI / 2),
    p = f.pilot,
    b = f.ball
  for (let i = 0; i < 43; i++) tick(f, { walk: { x: 0, y: 1 } })
  assert.ok(p.speed > 8)
  const start = p.y
  const sounds = []
  const audio = pilotContacts((name, time, volume) => sounds.push({ name, time, volume }))
  for (let i = 0; i < 115; i++) {
    tick(f, { ...press(i, 78), walk: { x: i < 78 ? 0.145 : 0, y: 0 } })
    if (i === 69) {
      assert.equal(b.place, 'hand')
      assert.equal(p.speed, 0)
      assert.ok(Math.cos(p.yaw) > 0.999)
    }
    audio(f, true, i * dt)
    if (i === 74) sounds.length = 0
  }
  assert.ok(p.y - start > 0.4 && p.y - start < 2)
  assert.equal(b.place, 'flying')
  assert.ok(b.vx > 9.5 && Math.abs(b.vy) < 0.15)
  assert.equal(sounds.filter((a) => a.name === 'cloth').length, 1)
  assert.ok(sounds.length >= 2 && sounds.every((a) => a.volume < 0.04))
  // A can interrupt the wind-up or follow-through. The outgoing hand
  // must follow the same arc into a jump without resetting to the hip.
  const mesh = new Glove()
  for (const when of [26, 54, 73]) {
    const second = outside(startDay())
    for (let i = 0; i < when; i++) tick(second, press(i, 55))
    mesh.frame(second)
    for (let i = 0; i < 18; i++) {
      const last = mesh.joints
      const z = second.pilot.z
      tick(second, { walk: { x: 0, y: 0, jump: true } })
      mesh.frame(second)
      for (const [j, joint] of mesh.joints.entries()) {
        const travel = delta(joint, last[j])
        travel[2] -= second.pilot.z - z
        assert.ok(length(travel) < 0.22, 'jump interrupted joint ' + j + ' at ' + when)
      }
    }
    assert.equal(second.pilot.travel.mode, 'air')
    assert.equal(second.ball.play, undefined)
    assert.equal(second.ball.unwind, undefined)
    assert.equal(second.ball.place, when < 68 ? 'hand' : 'flying')
  }
})

function saveSlot() {
  let contents = null
  const store = {
    getItem: () => contents,
    setItem: (_, v) => {
      contents = v
    },
  }
  let session = workingSession(store)
  return {
    get f() {
      return session.flight
    },
    reload(change) {
      session.save()
      const snapshot = JSON.parse(contents)
      if (change) {
        change(snapshot.state)
        contents = JSON.stringify(snapshot)
      }
      session = workingSession(store)
      assert.ok(session.resumed)
      assert.equal(session.warning, '')
      if (!change) assert.deepEqual(JSON.parse(JSON.stringify(session.flight.ball)), snapshot.state.ball)
    },
  }
}

test('an old morning keeps the same Aussie and adds the ball on the cabin path', () => {
  const game = saveSlot()
  const { ball, pepper } = game.f
  game.reload((state) => {
    state.daisy = state.pepper
    state.daisy.idle = 1.42
    delete state.pepper
    delete state.ball
  })
  const f = game.f
  assert.equal(f.pepper.x, pepper.x)
  assert.equal(f.pepper.idle, 1.42)
  assert.equal('daisy' in f, false)
  assert.deepEqual(f.ball, ball)
  assert.equal(landingHeight(f, ball), ball.z)
})
function landingHeight(f, b) {
  return walkingHeight(b.x, b.y, f.pilot.z, f.parking) + ballRadius
}

test('X at the porch takes the ball from a slowing Pepper without starting a wall climb', () => {
  for (const x of [-26.64, -25.89, -25.33])
    for (const speed of [0, 0.31, 1.9]) {
      const f = outside(startDay(), x, 16.86, Math.PI / 2)
      f.ball.place = 'mouth'
      Object.assign(f.pepper, { x: x + 0.3, y: 15.99, speed, vy: speed })
      assert.match(hint(f), /Take ball from Pepper/)
      for (let i = 0; i < 170; i++) {
        tick(f, press(i, 145))
        assert.equal(f.pilot.travel.mode, 'ground')
      }
      assert.equal(f.ball.place, 'hand')
      assert.equal(f.ball.strays.length, 0)
      assert.equal(f.ball.play, undefined)
    }
})

test('each spare leaves the tray at hand contact and the other balls stay recoverable across saves', () => {
  const game = saveSlot()
  game.reload((s) => {
    delete s.ball.strays
  })
  assert.deepEqual(game.f.ball.strays, [])
  const visible = () => {
    const m = new LiveMesh()
    const seen = []
    m.stamp = (mesh) => {
      if (mesh === ballMesh()) seen.push(m.transform([0, 0, 0]))
    }
    drawBallTray(m, game.f.ball)
    return seen
  }
  const left = []
  for (let i = 0; i <= spareBalls.length; i++) {
    const f = outside(game.f, ballTray.x, ballTray.y - 1, Math.PI / 2)
    const spot = { x: -28 - i * 2, y: 13, z: ballRadius, spin: i + 0.25 }
    Object.assign(f.ball, spot, { place: 'ground' })
    assert.equal(visible().length, spareBalls.length - i)
    if (i === spareBalls.length) {
      assert.equal(hint(f), undefined)
      tick(f, press(0, 1))
      assert.equal(f.pilot.travel.mode, 'ground')
      assert.equal(f.ball.place, 'ground')
      break
    }
    assert.match(hint(f), /Take spare ball/)
    for (let frame = 0; frame < 132; frame++) {
      tick(game.f, press(frame, 123))
      if (frame === 14 || frame === 59) game.reload()
      const touched = game.f.ball.place === 'hand'
      assert.equal(visible().length, spareBalls.length - i - Number(touched))
    }
    left.push(spot)
    assert.equal(game.f.ball.place, 'hand')
    assert.deepEqual(game.f.ball.strays, left)
  }
  game.reload()
  const f = game.f
  const dropped = { x: f.ball.x, y: f.ball.y, z: f.ball.z, spin: f.ball.spin }
  Object.assign(f.pilot, { x: left[0].x, y: left[0].y - 0.65, yaw: Math.PI / 2 })
  stand(f.pilot, true)
  f.rooms.resume(f, 0)
  assert.match(hint(f), /Pick up ball/)
  for (let i = 0; i < 120; i++) tick(f, press(i, 0))
  assert.equal(f.ball.place, 'hand')
  assert.deepEqual(f.ball.strays, [dropped, ...left.slice(1)])
  assert.deepEqual(visible(), [])
  game.reload()
  assert.equal(startDay().ball.strays.length, 0)
})

test('a short fetch takes one leap each way and Pepper turns to face the return jump before launch', () => {
  for (const [x, y, degrees, hold] of [
    [18, 6, 240, 0], // round the pilot, land right beside the ball
    [16.7, 9, 60, 0], // turn around with no run-up
    [26, 15, 210, 12], // lift the ball before pushing off
  ]) {
    const f = outside(startDay(), x, y, (degrees * Math.PI) / 180)
    const leaps = []
    for (let i = 0; i < 420; i++) {
      const last = f.pepper.jump
      tick(f, press(i, hold))
      const { jump, yaw, vx, vy } = f.pepper
      if (!jump || last) continue
      leaps.push(f.ball.place === 'mouth')
      assert.ok(gap(jump.from, jump.to) > 1.5)
      if (f.ball.place === 'mouth') {
        assert.equal(f.ball.lift, 0)
        assert.ok(Math.cos(yaw - Math.atan2(vy, vx)) > 0.95)
      }
    }
    assert.deepEqual(leaps, [false, true])
    assert.match(hint(f), /Take ball/)
  }
})

test('the long throw crosses the rail, Pepper paddles out and back, then keeps the ball until X', () => {
  const game = saveSlot()
  outside(game.f, 16.7, 9, -Math.PI / 2)
  const shakes = []
  const m = new LiveMesh()
  m.pixelsPerMetre = 100
  m.stamp = (mesh) => {
    if (mesh === ballMesh()) shakes.push(m.transform([0, 0, 0]))
  }
  let out = 0,
    back = 0,
    swam = 0,
    returning = 0,
    grip = 0,
    wet = false,
    dry = false
  for (let i = 0; i < 1000; i++) {
    tick(game.f, press(i, 50))
    const { pepper: d, pilot: p, ball: b } = game.f
    const home = b.place === 'mouth'
    if (i === 38 || i === 81) game.reload()
    if (d.jump) {
      if (home) back++
      else out++
    }
    if (b.place === 'ground' && b.z < waterLevel(b.x) + 0.05) {
      assert.ok(b.z > waterLevel(b.x))
      wet = true
    }
    if (d.paddle > 0.98) {
      if (home) returning++
      else swam++
      const bottom = streamBed(d.x, d.y)
      assert.ok(d.z >= bottom && d.z >= waterLevel(d.x) - 0.278)
      if (bottom < waterLevel(d.x) - 0.31) assert.ok(Math.abs(d.z - waterLevel(d.x) + 0.278) < 0.001)
      assert.ok(b.ripples.length > 0 && b.ripples.length < 6)
      if ((swam === 50 && !home) || returning === 50) game.reload()
    }
    if (home && !d.paddle && returning) dry = true
    if (d.shake) {
      assert.ok(dry && home && !d.jump && !d.paddle && d.z > waterLevel(d.x))
      const n = shakes.length
      drawDog(m, game.f, d, true)
      assert.equal(shakes.length, n + 1)
      if (n === 18) game.reload()
    }
    if (home && hint(game.f)) {
      assert.ok(gap(p, d) < 1.3)
      grip = i
      break
    }
  }
  assert.ok(grip > 0 && wet && dry)
  assert.ok(shakes.length > 58 && shakes.length < 72)
  const x = shakes.map((q) => q[0])
  assert.ok(Math.max(...x) - Math.min(...x) > 0.13, 'head and the ball swing together')
  assert.ok(out > 26 && back > 26 && swam > 100 && returning > 100)
  game.reload()
  const f = game.f
  for (let i = 0; i < 640; i++) tick(f)
  assert.equal(f.pepper.sit, 1)
  assert.equal(f.pepper.paddle, 0)
  assert.equal(f.ball.ripples.length, 0)
  assert.match(hint(f), /Take ball from Pepper/)
  for (let i = 0; i < 85; i++) tick(f, press(i, 70))
  assert.equal(f.ball.place, 'hand')
  for (let i = 0; i < 58; i++) tick(f, { walk: { x: 0, y: 0, drop: !i } })
  assert.equal(f.ball.place, 'ground')
  assert.ok(Math.abs(f.ball.z - landingHeight(f, f.ball)) < 0.001)
  assert.match(hint(f), /Pick up ball/)
  for (let i = 0; i < 85; i++) tick(f, press(i, 80))
  assert.equal(f.ball.place, 'hand')
  assert.equal(f.ball.play, undefined)
})

test('after three swims Pepper recognises the same beach with a ball, then comes back normally', () => {
  let m = summerMorning(7)
  m.number = 10
  m.season.plan = summerPlan(m.season, m.number)
  for (let day = 1; day <= 3; day++) {
    const f = outside(startDay(m), -1127, -245, Math.PI / 2)
    for (let i = 0; i < 3400 && !f.day.shift.beach; i++) tick(f, press(i, 50))
    assert.equal(f.ball.place, 'mouth')
    assert.equal(f.day.shift.beach.fetches, day)
    assert.equal(f.day.morning.season.keepsakes?.beach?.fetches ?? 0, day - 1)
    m = tomorrow(f)
    assert.equal(m.season.keepsakes.beach.fetches, day)
    const approach = outside(startDay(m), -1122, -270, Math.PI / 2)
    const d = approach.pepper
    for (let i = 0; i < 55; i++) tick(approach)
    assert.equal(d.visitUntil, undefined)
    approach.ball.place = 'mouth'
    for (let i = 0; i < 195; i++) tick(approach)
    if (day < 3) {
      assert.equal(d.visitUntil, undefined)
      assert.ok(gap(d, approach.pilot) < 1.6)
    } else {
      assert.ok(gap(d, m.season.keepsakes.beach) < .1)
      assert.equal(d.sit, 1)
      assert.ok(Math.cos(d.yaw - Math.atan2(approach.pilot.y - d.y, approach.pilot.x - d.x)) > .95)
      for (let i = 0; i < 400; i++) tick(approach)
      assert.ok(gap(d, approach.pilot) < 1.6)
      assert.equal(d.visitUntil, 0)
      assert.equal(approach.ball.place, 'mouth')
    }
  }
})

test('a throw off the lake jetty sends Pepper via the shore in both directions, clear of the piles', () => {
  const f = outside(startDay(), -1127, -245, Math.PI / 2)
  const d = f.pepper
  const deck = pierAt(f.pilot.x, f.pilot.y)
  const visits = []
  for (let i = 0; i < 3200; i++) {
    tick(f, press(i, 50))
    if (d.paddle > 0.5) {
      assert.equal(pierAt(d.x, d.y, 0.22), undefined)
      if (visits.at(-1) !== 'swim') visits.push('swim')
    } else if (Math.abs(d.y - deck.shore) < 0.3 && visits.at(-1) !== 'shore') visits.push('shore')
    if (f.ball.place === 'mouth' && hint(f)) break
  }
  assert.deepEqual(visits, ['shore', 'swim', 'shore'])
  assert.equal(pierAt(d.x, d.y), deck)
  assert.match(hint(f), /Take ball from Pepper/)
})

test('the ball glances off glass, bodywork, timber and walls and fits through real gaps', () => {
  const f = outside(startDay())
  function lob(x, y, z, vx, vy, vz, ticks = 10) {
    const b = Object.assign(f.ball, { x, y, z, vx, vy, vz, place: 'flying', bounces: 0 })
    for (let i = 0; i < ticks; i++) stepBall(f, b, dt)
    return b
  }
  const window = lob(-1.64, 0, 1.8, 9, 1, 0.1)
  assert.ok(window.vx < -5 && window.vy > 0.5 && window.bounces === 1)
  const underneath = lob(-1.64, 4.2, 1.15, 9, 0, 0.7, 20)
  assert.ok(underneath.x > 1.2 && !underneath.bounces)
  assert.ok(lob(-1.64, 4.2, 1.98, 9, 0, 0.7, 13).vx < -4, 'tail boom')
  const van = lob(10.79, 6.94, 1.45, 1, 9, 0.2)
  assert.ok(van.vy < -5 && van.vx > 0.4 && van.bounces === 1)
  assert.ok(lob(16.79, 3.66, 0.88, 0, -9, 0).vy > 5, 'upper rail')
  assert.ok(lob(16.79, 3.66, 0.655, 0, -9, 0).y < 2.3, 'between the rails')
  assert.ok(lob(-25.62, 17.92, 1.3, 0, 9, 0).vy < -5, 'cabin wall')
  assert.ok(lob(-26.45, 17.3, 2.1, 0, 0, 5, 12).vz < -3, 'underside of veranda')
})

test('a loose ball falls off the long SUV roof when the pilot drives away', () => {
  const f = outside(startDay())
  const b = Object.assign(f.ball, { x: 9.64, y: 8.11, z: 2.18, vz: -0.05, place: 'flying' })
  for (let i = 0; i < 90; i++) stepBall(f, b, dt)
  assert.equal(b.place, 'ground')
  assert.ok(Math.abs(b.z - f.truck.z - suv.roof - ballRadius) < .005)
  for (let i = 0; i < 180; i++) {
    f.truck.speed += 4 * dt
    f.truck.x += f.truck.speed * dt
    stepBall(f, b, dt)
    if (f.truck.x - b.x < 2) assert.ok(b.z > 2, 'resting on the roof')
  }
  assert.equal(b.place, 'ground')
  assert.equal(b.z, ballRadius)
  assert.ok(f.truck.x - b.x > 3)
})

test('a spare cannot freeze the previous ball in midair after moving the truck', () => {
  const game = saveSlot()
  const f = outside(game.f, ballTray.x, ballTray.y - 1, Math.PI / 2)
  const b = Object.assign(f.ball, { x: 9.64, y: 8.11, z: 2.18, vz: -0.05, place: 'flying' })
  for (let i = 0; i < 90; i++) tick(f)
  for (let i = 0; i < 116; i++) tick(f, press(i, 0))
  assert.equal(b.place, 'hand')
  assert.ok(b.strays[0].z > 2)
  game.reload()
  game.f.truck.x += 8
  for (let i = 0; i < 180; i++) stepBall(game.f, game.f.ball, dt)
  assert.equal(game.f.ball.place, 'hand')
  assert.equal(game.f.ball.strays[0].z, ballRadius)
})

test('a ball under the truck stays there when Pepper comes back without it', () => {
  const game = saveSlot()
  // Roll a short toss under the front bumper of the taller vehicle.
  const f = outside(game.f, 16.7, 9, Math.PI + .1)
  let nearest = Infinity
  for (let i = 0; i < 900; i++) {
    tick(f, press(i, 9))
    if (f.ball.place === 'ground') nearest = Math.min(nearest, gap(f.pepper, f.ball))
  }
  assert.ok(nearest < gap(f.pilot, f.ball) - 1)
  assert.equal(f.ball.place, 'ground')
  assert.equal(f.ball.chase, undefined)
  assert.ok(gap(f.ball, f.truck) < 1.45)
  assert.ok(gap(f.pepper, f.pilot) < 1.6)
  game.reload()
  const mark = { x: f.ball.x, y: f.ball.y }
  Object.assign(game.f.pilot, { x: ballTray.x, y: ballTray.y - 1, z: 0, yaw: Math.PI / 2 })
  stand(game.f.pilot, true)
  for (let i = 0; i < 116; i++) tick(game.f, press(i, 0))
  assert.equal(game.f.ball.place, 'hand')
  assert.equal(gap(game.f.ball.strays[0], mark), 0)
})

test('a rebound at home, the tin awning, the pickup bonnet and a steep bank all leave a way back', () => {
  for (const [x, y, yaw, hold] of [
    [-26.38, 16.72, 90, 36],
    [-27, 10, 0, 50],
    [16.7, 9, 180, 18],
    [16.7, 9, 300, 12],
    [16.7, 9, 240, 18],
    [-27, 10, 0, 45],
    [35, 16, 300, 50],
  ]) {
    const f = outside(startDay(), x, y, (yaw * Math.PI) / 180)
    let close = Infinity
    for (let i = 0; i < 940; i++) {
      tick(f, press(i, hold))
      close = Math.min(close, gap(f.pilot, f.pepper))
      if (f.ball.place === 'mouth' && hint(f)) break
    }
    assert.match(hint(f), /Take ball from Pepper/)
    assert.ok(close > 0.54)
  }
})
