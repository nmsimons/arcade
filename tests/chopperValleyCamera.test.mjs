import test from 'node:test'
import assert from 'node:assert/strict'
import {
  behind,
  eyeView,
  footCamera,
  flightCamera,
  flightLook,
  framing,
  groundFollow,
  nextZoom,
  orbitPilot,
} from '../src/games/chopperValley/view.ts'
import { createInput, isNeutral } from '../src/games/chopperValley/input.ts'
import { initialFlight, dt, neutral, step } from '../src/games/chopperValley/flight.ts'
import { bridge, creek, pads, terrainHeight } from '../src/games/chopperValley/valley.ts'
import { crossings, lots } from '../src/games/chopperValley/wattle/plan.ts'
import { survey } from '../src/games/chopperValley/wattle/survey.ts'
import { eyeRange, inverseFocal, localScale, occlusionFade } from '../src/games/chopperValley/visibility.ts'

test('a continuous two-second obstruction gently reveals the subject and clears three times faster', () => {
  for (const fps of [20, 60, 120]) {
    const fade = occlusionFade()
    for (let i = 0; i <= 2 * fps; i++) assert.equal(fade(i / fps, true), 0)
    assert.ok(fade(2.09, true) < 0.05)
    assert.ok(Math.abs(fade(2.45, true) - 0.5) < 1e-6)
    assert.equal(fade(2.91, true), 1)
    assert.equal(fade(3, false), 1)
    assert.ok(Math.abs(fade(3.15, false) - 0.5) < 1e-6)
    assert.equal(fade(3.31, false), 0)
  }
})

test('glimpses reset the delay and pausing cannot advance an occlusion fade', () => {
  const fade = occlusionFade()
  assert.equal(fade(0, true), 0)
  assert.equal(fade(1.95, false), 0)
  assert.equal(fade(2, true), 0)
  for (let i = 0; i < 300; i++) assert.equal(fade(3.99, true), 0)
  const partial = fade(4.45, true)
  assert.ok(partial > 0 && partial < 1)
  assert.equal(fade(4.46, false), partial)
  assert.ok(fade(4.5, true) < partial)
  assert.equal(fade(4.8, true), 0)
  assert.equal(fade(6.5, true), 0)
  assert.equal(fade(7.5, true), 1)
})

test('ordinary flight holds the chosen elevation through yaw, cruise, climbing and free look', () => {
  const pad = { axes: [0, 0, 0.65, 0], buttons: [] }
  const sample = createInput()
  const keys = new Set()
  for (const rotation of [0, undefined]) {
    const f = { ...initialFlight(), grounded: false, z: 25, vy: -23 }
    const camera = flightLook()
    const frame = () => framing(f, nextZoom(f, 0, 10), 800, 500, false, false, rotation, 0, 0, undefined, camera.view)
    const base = frame()
    function hold(y, ticks) {
      pad.axes[3] = y
      const input = sample(keys, f.lever, pad)
      assert.equal(input.look, undefined)
      assert.ok(input.pedal > 0)
      for (let i = 0; i < ticks; i++) camera.step(input.look, dt, { stickTilt: input.cameraTilt })
      assert.equal(frame().rotation, base.rotation)
      return frame().sin
    }
    const partial = hold(0.5, 18)
    assert.ok(partial > base.sin && partial < base.sin + 0.12)
    assert.equal(hold(0.09, 120), partial)
    f.vy = 0
    f.z = 142
    assert.ok(frame().zoom < base.zoom)
    assert.equal(hold(0, 240), partial)
    for (let i = 0; i < 25; i++) camera.step({ orbit: 1, tilt: 1 }, dt)
    assert.ok(frame().sin > partial)
    assert.equal(hold(0, 180), partial)
    const ahead = hold(-0.5, 10)
    assert.ok(ahead < partial)
    assert.equal(hold(0, 180), ahead)
    f.pilot.mode = 'exiting'
    const walking = camera.leave(base.rotation)
    assert.ok(Math.abs(frame().sin - ahead) < 1e-6)
    assert.equal(walking.rotation, base.rotation)
    for (let i = 0; i < 300; i++) camera.step(undefined, dt, { leaving: true })
    assert.equal(frame().sin, base.sin)
    f.pilot.mode = 'seated'
    camera.board(walking, base.rotation, false)
    assert.ok(Math.abs(frame().sin - base.sin) < 1e-6)
    assert.equal(hold(0, 180), ahead)
  }
})

test('free look borrows yaw and hands it back at centre', () => {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }))
  const pad = { axes: [0, 0, 0, 0], buttons }
  const sample = createInput()
  const read = () => sample(new Set(), 0.54, pad)
  buttons[6].value = 0.31
  assert.equal(isNeutral(pad), false)
  pad.axes = [0.4, -0.6, 0.92, -0.65]
  buttons[7].value = 0.5
  const held = read()
  assert.ok(held.look.orbit > 0.7 && held.look.tilt < -0.4)
  assert.equal(held.pedal, 0)
  assert.ok(held.forward > 0 && held.right > 0)
  assert.equal(held.collectiveTarget, 0.54)
  buttons[6].value = 0.1
  assert.deepEqual(read(), held)
  buttons[6].value = 0
  assert.deepEqual(read(), { ...held, look: undefined })
  pad.axes[2] = 0.08
  assert.equal(read().pedal, 0)
  pad.axes[2] = 0.92
  assert.ok(read().pedal > 0.7)
})

test('flight look holds a bearing, leaves cruise framing alone and settles by the shortest arc', () => {
  const f = { ...initialFlight(), grounded: false, z: 26, vy: -23 }
  const speed = nextZoom(f, 0, 10)
  const camera = flightLook()
  const frame = () => framing(f, speed, 800, 500, false, false, 0, 0, 0, undefined, camera.view)
  const chase = frame()
  for (let i = 0; i < 77; i++) camera.step({ orbit: 1, tilt: 0 }, dt)
  for (let i = 0; i < 70; i++) camera.step({ orbit: 0, tilt: 0 }, dt)
  const opposite = frame()
  assert.ok(opposite.rotation > 2)
  assert.equal(opposite.zoom, chase.zoom)
  assert.equal(opposite.sin, chase.sin)
  for (let i = 0; i < 60; i++) camera.step({ orbit: 0, tilt: 1 }, dt)
  assert.ok(frame().sin > 0.97)
  assert.ok(Math.abs(frame().rotation - opposite.rotation) < 1e-6)
  for (let i = 0; i < 160; i++) {
    const { rotation, tilt } = camera.view
    camera.step(undefined, dt)
    assert.ok(camera.view.rotation <= rotation && rotation - camera.view.rotation <= 4 * dt)
    assert.ok(camera.view.tilt <= tilt)
  }
  assert.equal(frame().rotation, chase.rotation)
  assert.equal(frame().sin, chase.sin)
})

function flightView(speed, overhead = 0, z = 9, yaw = -Math.PI / 2) {
  const f = {
    ...initialFlight(),
    grounded: false,
    z,
    yaw,
    vx: Math.cos(yaw) * speed,
    vy: Math.sin(yaw) * speed,
  }
  return framing(f, nextZoom(f, 0, 10), 800, 500, false, false, behind(yaw), 0, overhead)
}

test('equal skid clearance gives the same instrument reading and framing across both valleys', () => {
  const roof = lots[0]
  const sites = [
    ...pads,
    { x: -134, y: -108, z: terrainHeight(-134, -108) },
    { x: 0, y: creek(0), z: -1 },
    { ...bridge, z: bridge.height },
    { ...roof, region: survey, z: survey.ground(roof.x, roof.y) },
    { ...crossings[0], region: survey, z: 0 },
  ]
  for (const { x, y, z, region } of sites) {
    const f = { ...initialFlight(region), x, y, grounded: false, vy: -24 }
    for (const gap of [7, 65]) {
      f.z = z + gap
      const v = framing(f, nextZoom(f, 0, 10), 800, 500, false, false, 0)
      const flat = flightView(24, 0, gap)
      assert.ok(Math.abs(v.clearance - gap) < 1e-9)
      assert.ok(Math.abs(v.zoom - flat.zoom) < 1e-9)
      assert.ok(Math.abs(v.sin - flat.sin) < 1e-9)
      assert.ok(Math.abs(v.centerZ - z - flat.centerZ) < 1e-9)
    }
  }
})

test('a low manual angle clears the ridge at South muster and returns when the ridge is behind the camera', () => {
  const { x, y, z } = pads.find((pad) => pad.name === 'South muster')
  const f = { ...initialFlight(), x, y, z: z + 7, grounded: false, vy: -24 }
  const look = { rotation: 0, tilt: 0, elevation: 0.39 }
  const frame = (bearing) => framing(f, nextZoom(f, 0, 10), 800, 500, false, false, bearing, 0, 0, undefined, look)
  const ridge = frame(0)
  const distance = 233
  const rise = terrainHeight(x, y + distance) - f.z
  assert.ok(distance * Math.tan(look.elevation) < rise)
  assert.ok(distance * ridge.sin / ridge.cos > rise + 3)
  const clear = frame(Math.PI)
  assert.equal(clear.sin, Math.sin(0.39))
  assert.equal(clear.zoom, ridge.zoom)
  assert.equal(ridge.clearance, 7)
})

test('crossing the hospital edge updates the instrument immediately while the camera eases both ways', () => {
  const f = { ...initialFlight(), grounded: false, x: 343.9, y: 93, z: 24 }
  const follow = groundFollow()
  const draw = () => framing(f, 0, 800, 500, false, false, 0, 0, 0, follow)
  let previous = draw()
  assert.equal(previous.clearance, 24)
  for (const [x, gap] of [
    [344.1, 8],
    [343.9, 24],
  ]) {
    f.x = x
    const target = flightView(0, 0, gap).zoom
    for (let i = 0; i < 120; i++) {
      f.time += dt
      const v = draw()
      assert.equal(v.clearance, gap)
      assert.ok(Math.abs(v.zoom - target) <= Math.abs(previous.zoom - target))
      assert.ok(Math.abs(v.centerZ - previous.centerZ) < (i === 0 ? 0.1 : 0.5))
      previous = v
    }
    assert.equal(previous.zoom, target)
  }
  f.z += 4
  f.time += dt
  assert.equal(draw().zoom, flightView(0, 0, 28).zoom)
})

test('level cruise parallel to the east ridge holds the aircraft steady over successive gullies', () => {
  const f = Object.assign(initialFlight(), {
    x: 690,
    y: -415,
    z: 105,
    yaw: Math.PI / 2,
    vy: 35,
    grounded: false,
    cushion: 0,
    lever: 1,
    pitch: 0.49,
    discPitch: 0.49,
  })
  const follow = groundFollow()
  let zoom = nextZoom(f, 0, 10)
  let lastY, lastAngle, lastZoom
  let top = Infinity,
    bottom = -Infinity,
    low = Infinity,
    high = -Infinity
  for (let i = 0; i < 22 * 60; i++) {
    const view = framing(f, zoom, 1140, 680, true, false, behind(f.yaw), 0, 0, follow)
    const y = view.project(f.x, f.y, f.z + 1.45).y
    const angle = Math.asin(view.sin)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
    low = Math.min(low, view.clearance)
    high = Math.max(high, view.clearance)
    if (i) {
      assert.ok(Math.abs(y - lastY) < 15 * dt)
      assert.ok(Math.abs(angle - lastAngle) < 0.07 * dt)
      assert.ok(Math.abs(view.zoom / lastZoom - 1) < 0.1 * dt)
    }
    lastY = y
    lastAngle = angle
    lastZoom = view.zoom
    step(f, { ...neutral(), forward: 1, collectiveTarget: 1 })
    zoom = nextZoom(f, zoom, dt)
  }
  assert.ok(!f.crash && f.y > 350 && Math.abs(f.z - 105) < 1)
  assert.ok(high - low > 70)
  assert.ok(bottom - top < 28)
})

test('braking over higher ground restores precise hover framing', () => {
  const follow = groundFollow()
  follow(0, 0, 35)
  for (let i = 1; i <= 60; i++) follow(45, i * dt, 35)
  for (let i = 61; i <= 300; i++) follow(45, i * dt, ((300 - i) * 35) / 240)
  assert.equal(follow(45, 7, 0), 45)
  assert.equal(follow(0, 0, 0), 0)
})

test('Follow keeps 35 degrees from hover to cruise and leaves more room ahead of the nose', () => {
  for (const yaw of [0, -Math.PI / 2, 2.5]) {
    const views = [0, 8, 14, 20, 35].map((speed) => flightView(speed, 0, 9, yaw))
    for (let i = 1; i < views.length; i++) {
      const a = views[i - 1],
        b = views[i]
      assert.equal(b.sin, a.sin)
      assert.ok(b.project(0, 0, 9).y >= a.project(0, 0, 9).y)
    }
    assert.equal(views[0].sin, Math.sin(35 * Math.PI / 180))
    assert.equal(flightView(-14, 0, 9, yaw).sin, views[0].sin)
    assert.equal(flightView(35, 0, 150, yaw).sin, views[0].sin)
    assert.equal(flightView(0, 0, 150, yaw).sin, views[0].sin)
  }
})

test('overhead eases both ways, reaches true vertical and centres the landing point', () => {
  const camera = flightCamera()
  let value = 0
  for (const target of [true, false]) {
    for (let i = 0; i < 120; i++) {
      const next = camera(target, dt)
      assert.ok(Math.abs(next - Number(target)) <= Math.abs(value - Number(target)))
      assert.ok(Math.abs(next - value) < (i === 0 ? 0.01 : 0.043))
      value = next
    }
    assert.equal(value, Number(target))
  }
  for (const z of [1, 35, 150])
    for (const speed of [0, 18, 35]) {
      const down = flightView(speed, 1, z)
      assert.ok(Math.abs(down.cos) < 1e-10)
      assert.deepEqual(down.project(0, 0, z), down.project(0, 0, 0))
      // Off-axis targets at different heights only coincide in a true plan view.
      assert.deepEqual(down.project(4, -3, z), down.project(4, -3, 0))
      assert.equal(localScale(down, 4, -3, z), 1)
      assert.equal(down.centerX, 0)
      assert.equal(down.centerY, 0)
      for (let i = 0; i <= 20; i++) {
        const v = flightView(speed, i / 20, z)
        assert.ok(v.project(0, 0, z + 3).y > 0 && v.project(0, 0, 0).y < 500)
      }
    }
})

test('convergence follows the pitch spring through a reversal without changing focus-plane scale', () => {
  const camera = flightCamera()
  const normal = flightView(18)
  const start = inverseFocal(normal)
  let last = start
  for (const [target, frames] of [[true, 12], [false, 120], [true, 120], [false, 120]]) {
    for (let i = 0; i < frames; i++) {
      const blend = camera(target, dt)
      const v = flightView(18, blend)
      const lens = inverseFocal(v)
      assert.ok(Math.abs(lens - last) < 0.043 * start)
      assert.ok(Math.abs(lens / start - (1 - blend)) < 1e-10)
      assert.equal(v.zoom, normal.zoom)
      const x = v.centerX + 3
      const scale = localScale(v, x, v.centerY, v.centerZ + 4)
      const pixel = v.project(x, v.centerY, v.centerZ + 4)
      assert.ok(Math.abs(pixel.x - v.w / 2 - 3 * v.zoom * scale) < 1e-8)
      last = lens
    }
    if (frames === 120) assert.equal(last, target ? 0 : start)
  }
})

test('a quick second press preserves camera velocity and settles at the original flight angle', () => {
  const camera = flightCamera()
  const before = camera(true, 0.16)
  const reversing = camera(false, dt)
  assert.ok(reversing > before && reversing - before < 0.043)
  const blend = camera(false, 2)
  assert.equal(blend, 0)
  assert.equal(flightView(35, blend).sin, flightView(35).sin)
  assert.equal(flightView(35, blend).sin, flightView(0).sin)
})

test('the bridge converges at the 22 degree field of view and retains a level deck', () => {
  const f = initialFlight()
  Object.assign(f.pilot, { mode: 'driving', x: bridge.x, y: bridge.y, z: bridge.height, focus: 1 })
  f.truck.blend = 1
  const v = framing(f, 0, 1140, 680, false, false, 0)
  const width = (dy) => {
    const a = v.project(bridge.x - 3, bridge.y + dy, bridge.height)
    const b = v.project(bridge.x + 3, bridge.y + dy, bridge.height)
    assert.equal(a.y, b.y)
    return b.x - a.x
  }
  const near = width(5),
    far = width(-5)
  assert.ok(near > far)
  const inv = ((1 / far - 1 / near) * 6 * v.zoom) / (10 * v.cos)
  assert.ok(Math.abs((Math.atan((inv * v.h) / (2 * v.zoom)) * 360) / Math.PI - 22) < 1e-6)
})

test('the on-foot view eases under the adjoining clinic roofs and back into the street', () => {
  const f = initialFlight(),
    p = f.pilot
  Object.assign(p, { x: -86, y: 47, z: 0, mode: 'walking', focus: 1 })
  const follow = groundFollow()
  let previous, normal
  for (let i = 0; i < 215; i++) {
    p.vy = i < 60 ? -5.31 : i < 110 ? 0 : i < 170 ? 5.31 : 0
    p.y += p.vy * dt
    f.time += dt
    const v = framing(f, 0, 1140, 680, false, false, 0.28, 0, 0, follow)
    normal ??= v.sin
    if (previous) assert.ok(Math.abs(previous - v.sin) < 0.025)
    if (i === 109) {
      assert.ok(v.sin < normal - 0.12)
      assert.ok(1.73 + (((45.6 - p.y) / Math.cos(0.28)) * v.sin) / v.cos < 3.52)
    }
    previous = v.sin
  }
  assert.ok(Math.abs(normal - previous) < 0.01)
})

test('free look carries across the cockpit sill in both directions', () => {
  const still = { x: 0, y: 0, orbit: 0, tilt: 0 }
  for (const steep of [false, true])
    for (const tilt of [-1, 1]) {
      const f = initialFlight(),
        p = f.pilot
      const rotation = behind(f.yaw)
      const look = flightLook()
      const view = (camera) =>
        framing(
          f,
          0,
          1140,
          680,
          false,
          steep,
          camera?.rotation ?? rotation,
          camera?.tilt ?? 0,
          0,
          undefined,
          look.view,
        )
      for (let i = 0; i < 85; i++) look.step({ tilt, orbit: i < 38 ? 1 : 0 }, dt)
      const before = view()
      step(f, { ...neutral(), vehicle: true })
      assert.equal(p.mode, 'exiting')
      const camera = look.leave(rotation)
      look.step(undefined, dt, { leaving: true })
      const after = view(camera)
      assert.ok(Math.abs(after.rotation - before.rotation) < 0.001)
      assert.ok(Math.abs(Math.asin(after.sin) - Math.asin(before.sin)) < 0.013)
      for (let i = 0; i < 175; i++) {
        step(f, neutral())
        orbitPilot(camera, f, still, true, dt)
        look.step(undefined, dt, { leaving: true })
      }
      assert.equal(p.mode, 'walking')
      assert.ok(Math.cos(camera.rotation + f.yaw) * p.side > 0.44)
      const a = camera.rotation
      orbitPilot(camera, f, { ...still, orbit: 1 }, true, dt)
      assert.ok(camera.rotation < a)
      // A held look on re-entry can leave the pilot far from the
      // follow bearing. Keep this last view as the return's first frame.
      p.mode = 'entering'
      p.focus = 0
      camera.rotation = rotation + 1.91
      camera.tilt = 0.47 * tilt
      const last = view(camera)
      p.mode = 'seated'
      look.board(camera, rotation, steep)
      const seat = view()
      assert.ok(Math.abs(seat.sin - last.sin) < 0.001 && Math.abs(seat.rotation - last.rotation) < 0.001)
      for (let i = 0; i < 180; i++) look.step(undefined, dt)
      assert.ok(Math.abs(look.view.rotation) + Math.abs(look.view.tilt) < 0.001)
    }
})

test('the sprint opens the path ahead, rides through a reversal and settles back to walking scale', () => {
  const f = initialFlight()
  const p = f.pilot
  Object.assign(p, { mode: 'walking', x: -16, y: 47.6, z: 0, focus: 1, yaw: 0 })
  const follow = groundFollow()
  function run(x) {
    step(f, { ...neutral(), walk: { x, y: 0 } })
    return framing(f, 0, 1140, 680, false, false, -Math.PI / 2, 0, 0, follow)
  }
  const close = run(0)
  let view = close
  for (let i = 0; i < 115; i++) {
    const next = run(1)
    assert.ok(Math.abs(next.sin - view.sin) < 0.012)
    view = next
  }
  assert.ok(close.project(-16 + 20, p.y, 0).y < 0)
  assert.ok(view.project(p.x + 25, p.y, 0).y > 0)
  assert.ok(view.zoom > close.zoom * 0.9)
  for (let i = 0; i < 68; i++) {
    const reverse = run(-1)
    assert.ok(Math.abs(reverse.sin - view.sin) < 0.025)
  }
  for (let i = 0; i < 94; i++) view = run(0)
  assert.ok(Math.abs(view.sin - close.sin) < 0.001)
  assert.ok(Math.abs(view.zoom - close.zoom) < 0.1)
})

test('manual tilt shows more of the road on foot while the top ray still meets the ground', () => {
  const f = initialFlight()
  Object.assign(f.pilot, { mode: 'walking', x: 24, y: -10, z: 0.6, focus: 1 })
  const camera = footCamera(0)
  const look = { x: 0, y: 0, orbit: 0, tilt: -1 }
  for (let i = 0; i < 70; i++) orbitPilot(camera, f, look, true, dt)
  for (const wide of [false, true]) {
    const v = framing(f, 0, 1140, 646, wide, false, 0, camera.tilt)
    assert.ok(Math.asin(v.sin) < 0.26)
    assert.ok(v.sin > v.cos * inverseFocal(v) * 0.48 * v.h / v.zoom)
    assert.ok(v.project(24, -70, 0).y > 0)
    assert.ok(Number.isFinite(v.radius))
  }
})

test('the pickup starts at 15 degrees independent of flight preset and keeps the road and tailgate in view', () => {
  const f = initialFlight()
  Object.assign(f.pilot, { mode: 'driving', x: 0, y: 0, z: 0, focus: 1, yaw: -Math.PI / 2 })
  Object.assign(f.truck, { blend: 1, pace: 50 / 3.6, lead: 50 / 3.6 })
  for (const steep of [false, true]) {
    for (const wide of [false, true]) {
      const v = framing(f, 0, 1140, 680, wide, steep, 0)
      assert.ok(Math.abs(Math.asin(v.sin) - Math.PI / 12) < 1e-9)
      assert.ok(v.project(0, wide ? -200 : -125, 0).y > 0)
      assert.ok(v.project(0, 2.5, 0).y < v.h * 0.9)
      assert.ok(v.sin > v.cos * inverseFocal(v) * 0.48 * v.h / v.zoom)
      assert.ok(Number.isFinite(v.radius))
    }
  }
})

test('first person streams beyond the distant sky fade without expanding the shadow map', () => {
  for (const region of [undefined, survey]) {
    const f = initialFlight(region)
    Object.assign(f.pilot, { mode: 'walking', focus: 1 })
    const view = eyeView(f, { rotation: 0, tilt: 0, blend: 1 }, 1140, 646)
    assert.ok(eyeRange >= 400 && view.radius > eyeRange)
    assert.equal(view.shadowRadius, 39)
  }
})

test('free look plants a running pilot and reverses the camera move on a quick release', () => {
  const f = initialFlight()
  const p = f.pilot
  Object.assign(p, { mode: 'walking', x: 3, y: 1, yaw: 0.33, vx: 5, speed: 5, focus: 1 })
  const camera = footCamera(0)
  const pan = { x: 1, y: 0, orbit: 1, tilt: -1, jump: true, drop: true }
  const tick = (held) => {
    step(f, { ...neutral(), walk: pan, inspecting: true, interact: true, vehicle: true })
    orbitPilot(camera, f, pan, true, dt, held)
  }
  for (let i = 0; i < 7; i++) tick(true)
  assert.ok(camera.eye.blend > 0 && camera.eye.blend < 0.5)
  const start = camera.eye.blend
  tick(false)
  assert.ok(camera.eye.blend < start)
  for (let i = 0; i < 30; i++) tick(true)
  const v = eyeView(f, camera.eye, 800, 500)
  assert.ok(v.sin < 0 && v.transition === 1)
  assert.ok(Math.abs(v.centerX + v.s * v.cos - p.x) < 1e-9)
  assert.ok(Math.abs(v.centerY + v.c * v.cos - p.y) < 1e-9)
  assert.ok(Math.abs(v.centerZ + v.sin - p.z - 1.63) < 1e-9)
  for (let i = 0; i < 21; i++) tick(false)
  assert.equal(camera.eye, null)
  assert.equal(camera.rotation, 0)
  assert.deepEqual([p.x, p.y, p.z, p.yaw, p.speed], [3, 1, 0, 0.33, 0])
  assert.equal(p.travel.mode, 'ground')
  assert.equal(p.travel.buffer, 0)
  for (let i = 0; i < 20; i++) step(f, { ...neutral(), walk: { x: 1, y: 0 } })
  assert.ok(p.x > 3.4)
})
