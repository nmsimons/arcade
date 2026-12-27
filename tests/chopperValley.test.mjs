import { turnoffLane } from '../src/games/chopperValley/roadSurvey.ts'
import { createTraffic } from './helpers/chopper-valley-traffic.mjs'
import { tunnel } from '../src/games/chopperValley/blackwood.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { initialFlight, rimWarning, step, neutral, clearance, hoverLever, dt } from '../src/games/chopperValley/flight.ts'
import { carriedPresses, freshInput, padControls, createInput, collectivePosition } from '../src/games/chopperValley/input.ts'
import { behind, followRotation, framing, nextZoom } from '../src/games/chopperValley/view.ts'
import {
  bridge,
  pads,
  ground,
  creek,
  trees,
  boundary,
  west,
  east,
  dam,
  lanes,
  houses,
  terrainHeight,
  nearbyTrees,
  obstruction,
  fixtures,
  crops,
} from '../src/games/chopperValley/valley.ts'

function run(f, ticks, controls = {}, wind = 0, people = 0) {
  for (let i = 0; i < ticks; i++) step(f, { ...neutral(), ...controls }, wind, people)
  return f
}
const hover = () => ({ ...initialFlight(), z: 18, grounded: false, cushion: 0, lever: 0.54 })

test('take off, centre the lever, reduce power and land from a fresh start', () => {
  const f = initialFlight()
  run(f, 36, { lever: 1 })
  const held = f.lever
  run(f, 100)
  assert.equal(f.lever, held)
  assert.ok(f.z > 1 && f.vz > 0.5 && !f.grounded)
  run(f, 13, { lever: -1 })
  run(f, 300)
  assert.equal(f.stopped, '')
  assert.ok(f.grounded && f.touchdown > 0 && f.landingRate < 1.8)
  assert.equal(f.z, 0)
})

test('lifting with cyclic already applied clears the skids and starts accelerating', () => {
  for (const forward of [0.2, 0.5, 1]) {
    const f = run(initialFlight(), 38, { lever: 1, forward })
    run(f, 62, { forward })
    assert.ok(!f.grounded && f.z > 0.2 && f.vy < -0.1 && !f.stopped)
  }
})

test('tilt is body relative and steals vertical lift, neutral leaves momentum', () => {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const f = run({ ...hover(), yaw }, 60, { forward: 1 })
    assert.ok(f.vx * Math.cos(yaw) + f.vy * Math.sin(yaw) > 3)
    assert.ok(f.vz < 0 && f.pitch > 0.3)
    run(f, 70)
    assert.ok(f.pitch < 0.05 && Math.hypot(f.vx, f.vy) > 2)
  }
})

test('full forward cyclic and full collective trim to level cruise for either cabin load', () => {
  const cruise = { forward: 1, collectiveTarget: 1 }
  for (const passengers of [0, 3]) {
    for (const wind of [0, 4]) {
      const f = { ...hover(), lever: hoverLever(passengers) }
      run(f, 360, cruise, wind, passengers)
      assert.ok(Math.abs(f.z - 18) < 1.25)
      assert.ok(Math.abs(f.vz) < 0.01 && Math.abs(f.yawRate) < 0.01)
      const height = f.z
      run(f, 240, cruise, wind, passengers)
      assert.equal(f.stopped, '')
      assert.ok(Math.abs(f.z - height) < 0.02 && Math.hypot(f.vx, f.vy) > 17)
      const climb = run({ ...f }, 60, { ...cruise, forward: 0.7 }, wind, passengers)
      const descent = run({ ...f }, 60, { ...cruise, collectiveTarget: 0.7 }, wind, passengers)
      assert.ok(climb.vz > 0.35 && descent.vz < -0.35)
    }
  }
})

test('full power reaches 35 m/s through the air, level with either load and in either wind direction', () => {
  for (const passengers of [0, 3])
    for (const wind of [-4, 0, 4]) {
      const f = { ...hover(), z: 28, x: -340, y: 50, yaw: 0 }
      run(f, 1380, { forward: 1, collectiveTarget: 1 }, wind, passengers)
      assert.ok(Math.abs(Math.hypot(f.vx - wind, f.vy) - 35) < 0.05)
      assert.ok(Math.abs(f.vz) < 0.01 && !f.crash)
    }
})

test('low-speed turn and braking stay consistent in a crosswind', () => {
  const f = { ...hover(), z: 24 }
  for (let tick = 0; tick < 240; tick++) {
    run(
      f,
      1,
      {
        forward: tick < 130 ? 0.9 : -0.5,
        right: tick < 90 ? 0.25 : -0.25,
        pedal: tick < 60 ? 0.28 : 0,
        collectiveTarget: 0.57,
      },
      4,
    )
  }
  // Automatic anti-torque changes the heading and hence the ground track.
  const expected = [10.151778, -14.770796, 22.646921, 1.666778, -1.252475, 0.051671, -1.434348]
  const actual = [f.x, f.y, f.z, f.vx, f.vy, f.vz, f.yaw]
  actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < 1e-6))
})

test('cruise preserves vertical momentum on entry and settles without a fixed altitude', () => {
  for (const vz of [-2, 3]) {
    const f = { ...hover(), lever: 1, vz }
    const controls = { forward: 1, collectiveTarget: 1 }
    run(f, 1, controls)
    assert.ok(Math.abs(f.vz - vz) < 0.2)
    run(f, 360, controls)
    assert.ok(Math.abs(f.vz) < 0.01 && Math.sign(f.z - 18) === Math.sign(vz))
  }
})

test('banking bends the flight path with the nose leading forward and the tail leading in reverse', () => {
  for (const direction of [-1, 1]) {
    const cruise = { forward: direction, collectiveTarget: direction === 1 ? 1 : 0.6 }
    const start = run({ ...hover(), z: 50 }, 360, cruise)
    const angles = []
    for (const right of [-1, 1]) {
      const f = run({ ...start }, 180, { ...cruise, right })
      const angle = (f.yaw - start.yaw) * direction * right
      const slip = f.vy * Math.cos(f.yaw) - f.vx * Math.sin(f.yaw)
      assert.ok(f.roll * right > 0.3 && angle > 0.5 && angle < 0.9)
      assert.ok(Math.abs(slip) < 1.5 && Math.hypot(f.vx, f.vy) > 14)
      angles.push(angle)
      run(f, 90, cruise)
      assert.ok(Math.abs(f.yawRate) < 0.01 && Math.abs(f.roll) < 0.01)
      assert.equal(f.stopped, '')
    }
    assert.ok(Math.abs(angles[0] - angles[1]) < 0.06)
  }
})

test('lateral cyclic slides near hover and pedals can oppose a turn at speed', () => {
  for (const vx of [-1, 0, 1]) {
    const f = run({ ...hover(), yaw: 0, vx }, 180, { right: 0.75 })
    assert.ok(f.vy > 6 && Math.abs(f.yaw) < 1e-6)
  }
  for (const direction of [-1, 1]) {
    const f = run({ ...hover(), yaw: 0, vx: direction * 12 }, 60, { right: 1 })
    assert.ok(f.yawRate * direction > 0.3)
    run(f, 45, { right: 1, pedal: -direction })
    assert.ok(f.yawRate * direction < 0 && f.roll > 0.4)
  }
})

test('collective changes nudge the nose, then trim out without side thrust or a return to the old heading', () => {
  const degree = Math.PI / 180
  for (const collectiveTarget of [0, 0.24, 0.7, 1]) {
    const f = { ...hover(), z: 65 }
    const start = f.yaw
    const direction = Math.sign(f.lever - collectiveTarget)
    run(f, 15, { collectiveTarget })
    assert.ok(f.yawRate * direction > 0.3 * degree)
    run(f, 60, { collectiveTarget })
    const angle = (f.yaw - start) * direction
    assert.ok(angle > 0.2 * degree && angle < 1.2 * degree)
    assert.ok(Math.abs(f.yawRate) < 0.1 * degree)
    const settled = f.yaw
    run(f, 180, { collectiveTarget })
    assert.ok(!f.grounded && Math.abs(f.yaw - settled) < 0.02 * degree)
    assert.equal(Math.hypot(f.vx, f.vy), 0)
  }
})

test('trim leaves steady pedal authority and side drift intact at every power setting', () => {
  for (const lever of [0, 0.24, 0.54, 0.7, 1]) {
    const f = { ...hover(), lever }
    run(f, 60, { pedal: 0.25 })
    const expected = (0.25 * 4.2 / 3.85) * (1 - (1 - 3.85 * dt) ** 60)
    assert.ok(Math.abs(f.yawRate - expected) < 1e-9 && f.vx < 0)
  }
})

test('disc cushion, airspeed, governor, breeze and cabin weight affect flight', () => {
  const low = run({ ...hover(), z: 1 }, 60)
  assert.ok(low.vz > 0.2 && run(hover(), 60).vz === 0)
  assert.ok(run({ ...hover(), vx: 12 }, 60).vz > 0.2)
  assert.ok(run(hover(), 60, {}, 4).vx > 0)
  assert.ok(run(hover(), 60, {}, 0, 3).vz < -1)
  const full = run({ ...hover(), lever: 1 }, 30)
  assert.ok(full.rpm < 1 && full.rpm > 0.9)
  const rpm = full.rpm
  run(full, 60, { lever: -1 })
  assert.ok(full.rpm > rpm)
})

test('roof, bridge, water, tree and impact outcomes', () => {
  const roof = { x: -18, y: -72 }
  for (const p of [roof, bridge]) {
    const z = ground(p.x, p.y)
    assert.ok(z > 0)
    const f = run({ ...hover(), x: p.x, y: p.y, z: z + 0.3, vz: -0.5, lever: 0.49 }, 120)
    assert.equal(f.stopped, '')
    assert.ok(f.grounded && clearance(f) === 0)
  }
  const tree = trees.find((t) => Math.hypot(t.x, t.y) < 100 && t.h > 6)
  const brush = run({ ...hover(), x: tree.x, y: tree.y, z: 1 }, 1)
  assert.equal(brush.impact.surface, 'leaves')
  run(brush, 200, { collectiveTarget: 1 })
  assert.ok(!brush.crash && brush.z > 10)
})

test('a glancing roof strike keeps along-wall momentum and leaves the pilot in control', () => {
  const f = run({ ...hover(), x: -18, y: -58, z: 2.5, vx: 4, vy: -5 }, 5)
  assert.equal(f.impact.surface, 'metal')
  assert.ok(!f.crash && f.vy > 0 && f.vx > 3.6 && f.roll !== 0)
  run(f, 120, { collectiveTarget: 1 })
  assert.ok(f.z > 8 && !f.stopped)
})

test('a creek skim can be pulled out, staying in the water sinks the cabin', () => {
  for (const lift of [0, 1]) {
    const f = run({ ...hover(), z: -0.99, y: creek(0), vz: -1 }, 3)
    assert.ok(!f.crash && f.impact.surface === 'water' && f.vz > 0)
    run(f, 300, { collectiveTarget: lift })
    if (lift) assert.ok(!f.crash && f.z > 10 && !f.wet)
    else assert.ok(f.stopped === 'Water landing' && f.z < -1.8)
  }
})

test('rough landings visibly rebound before settling, without credit for a soft landing', () => {
  const f = run({ ...hover(), z: 0.2, vz: -5, lever: 0 }, 5)
  assert.ok(f.vz > 1 && f.z > 0 && !f.crash && f.bouncing)
  run(f, 80)
  assert.ok(f.grounded && !f.softLanding && f.landingRate > 4)
})

test('a direct hit shows a tumbling wreck, second impact and rotor spin-down before stopping', () => {
  const f = run({ ...hover(), x: -18, y: -58, z: 2.5, vy: -18 }, 1)
  assert.equal(f.crash.reason, 'Rotor strike')
  const first = f.impact
  assert.ok(f.vy > 0 && !f.stopped)
  run(f, 70, { collectiveTarget: 1 })
  assert.ok(f.crash.settled && f.impact !== first && f.rpm < 0.5 && Math.abs(f.roll) > 0.6 && !f.stopped)
  run(f, 100)
  assert.equal(f.stopped, 'Rotor strike')
  assert.equal(f.rpm, 0)
  const end = f.time
  run(f, 60)
  assert.equal(f.time, end)
})

test('a button held through a menu or a change of seat is ignored until it comes up, and the sticks never are', () => {
  const pad = {
    axes: [1, -0.1, 0.02, 0.03],
    buttons: Array.from({ length: 10 }, () => ({ pressed: false, value: 0 })),
  }
  pad.buttons[0] = { pressed: true, value: 1 }
  pad.buttons[7].value = 0.6
  for (const trigger of [true, false]) {
    const held = carriedPresses(pad, trigger)
    const now = freshInput(pad, held)
    assert.equal(now.axes, pad.axes)
    assert.equal(now.buttons[0].pressed, false)
    // In the air the collective picks up from the lever by itself.
    assert.equal(now.buttons[7].value, trigger ? 0 : 0.6)
    // Another button works meanwhile.
    pad.buttons[3] = { pressed: true, value: 1 }
    assert.ok(freshInput(pad, held).buttons[3].pressed)
    pad.buttons[3] = { pressed: false, value: 0 }
    pad.buttons[0] = { pressed: false, value: 0 }
    freshInput(pad, held)
    pad.buttons[0] = { pressed: true, value: 1 }
    assert.ok(freshInput(pad, held).buttons[0].pressed)
  }
})

test('analogue input, dead zones and keyboard release', () => {
  const pad = {
    axes: [0, -1, 0.5, -0.5],
    buttons: Array.from({ length: 10 }, () => ({ pressed: false, value: 0 })),
  }
  pad.buttons[6].value = pad.buttons[7].value = 0.6
  const read = padControls(pad)
  assert.equal(read.lever, 0)
  assert.equal(read.forward, 1)
  assert.equal(read.pedal, 0)
  const sample = createInput()
  assert.ok(sample(new Set(['KeyW']), 0.32).lever > 0)
  assert.equal(sample(new Set(), 0.32).lever, 0)
})

test('right stick tilt never feeds cyclic or pedals', () => {
  const pad = { axes: [0, 0, 0, -1], buttons: [] }
  assert.ok(Object.values(padControls(pad)).every((axis) => axis === 0))
  pad.axes[3] = 0.1
  pad.axes = [0.5, -0.5, 0, 1]
  const tilt = padControls(pad)
  assert.ok(tilt.right > 0 && tilt.forward === tilt.right)
  assert.equal(tilt.pedal, 0)
  assert.equal(tilt.lever, 0)
  for (const side of [-1, 1]) {
    pad.axes[2] = side
    assert.deepEqual(padControls(pad), { ...tilt, pedal: side })
  }
  pad.axes = [0, 0, 1, 0]
  const yaw = padControls(pad)
  assert.ok(yaw.forward === 0 && yaw.right === 0)
})

test('trigger travel sets a position, with finer control around hover, and yaw stays independent', () => {
  assert.equal(collectivePosition(0), 0)
  assert.equal(collectivePosition(0.05), 0)
  for (let i = 6; i <= 100; i++) assert.ok(collectivePosition(i / 100) > collectivePosition((i - 1) / 100))
  assert.ok(collectivePosition(0.5) - collectivePosition(0.49) < 0.005)
  assert.equal(collectivePosition(0.5), 0.54)
  assert.equal(collectivePosition(1), 1)
  assert.ok(collectivePosition(0.51) - collectivePosition(0.5) < 0.005)
  const sample = createInput()
  const f = initialFlight()
  const pad = { axes: [0, 0, 0, -1], buttons: Array.from({ length: 10 }, () => ({ pressed: false, value: 0 })) }
  const pull = (v, ticks) => {
    pad.buttons[7].value = v
    for (let i = 0; i < ticks; i++) step(f, sample(new Set(), f.lever, pad))
  }
  pull(0.56, 100)
  assert.ok(f.z > 0 && f.lever === collectivePosition(0.56))
  pull(0.5, 40)
  assert.equal(f.lever, 0.54)
  pad.axes[2] = 0.8
  pull(0.5, 30)
  assert.ok(f.yawRate > 0)
  pull(0, 1)
  assert.equal(f.lever, 0)
  pull(0, 8)
  assert.equal(f.lever, 0)
})

test('follow view keeps body axes aligned even in reverse or sideways flight', () => {
  for (const yaw of [-7, -Math.PI / 2, 0, 1, Math.PI, 8]) {
    const x = Math.cos(yaw),
      y = Math.sin(yaw)
    for (const [vx, vy] of [
      [-x, -y],
      [-y, x],
      [0, 0],
    ]) {
      const f = { ...hover(), yaw, vx, vy }
      const v = framing(f, 0, 1280, 800, false, false, behind(yaw))
      const ahead = v.groundVector(x, y),
        right = v.groundVector(-y, x)
      assert.ok(Math.abs(ahead.x) < 1e-9 && ahead.y < 0)
      assert.ok(Math.abs(right.y) < 1e-9 && right.x > 0)
      const transit = framing(f, 1, 1280, 800, false, false, behind(yaw))
      assert.equal(transit.sin, v.sin)
      // At 18 m the approach already has enough room for this speed.
      // Changing direction should not zoom the camera.
      assert.equal(transit.zoom, v.zoom)
    }
  }
})

test('camera follows the short arc, trails sustained turns and settles without overshooting', () => {
  const start = Math.PI - 0.01,
    yaw = Math.PI / 2 - 0.01
  const half = followRotation(start, yaw, 0.1)
  assert.ok(half > start && half < start + 0.02)
  assert.ok(Math.abs(followRotation(half, yaw, 0.1) - followRotation(start, yaw, 0.2)) < 1e-9)
  for (const pedal of [-1, 1]) {
    const f = hover()
    let rotation = behind(f.yaw)
    for (let tick = 0; tick < 300; tick++) {
      step(f, { ...neutral(), pedal: tick < 180 ? pedal : 0 })
      const next = followRotation(rotation, f.yaw, dt)
      const lag = (next - behind(f.yaw)) * pedal
      assert.ok((rotation - next) * pedal >= 0 && lag >= 0 && lag < 0.4)
      if (tick === 179) assert.ok(lag > 0.2)
      rotation = next
    }
    assert.ok(Math.abs(rotation - behind(f.yaw)) < 0.005)
  }
})

test('low cruise keeps the route ahead visible without pulling back past cruise distance', () => {
  for (const [w, h] of [
    [1140, 680],
    [844, 390],
    [390, 844],
  ]) {
    const view = (z, speed, steep = false) => {
      const f = { ...hover(), z, vy: -speed }
      return framing(f, nextZoom(f, 0, 5), w, h, false, steep, 0)
    }
    const low = view(4, 18)
    assert.ok(low.project(0, -36, 0).y > 0)
    assert.ok(low.zoom <= view(4, 12).zoom)
    for (const speed of [35, 39])
      for (const steep of [false, true]) {
        const fast = view(2, speed, steep)
        assert.ok(fast.project(0, -speed * (steep ? 1.4 : 2), 0).y > 0)
        assert.ok(fast.zoom >= view(30, 0, steep).zoom)
      }
    assert.ok(view(80, 0).zoom < view(4, 0).zoom)
    for (const z of [2, 10, 25, 45, 80, 155]) {
      let previous = view(z, 0).zoom
      for (const speed of [2, 5, 9, 12, 15, 18, 24, 30, 35, 39]) {
        const current = view(z, speed)
        assert.ok(current.zoom <= previous)
        previous = current.zoom
      }
    }
  }
})

test('speed pullback is direction independent, opens promptly and eases back into hover', () => {
  const f = { ...hover(), vx: 18 }
  const open = nextZoom(f, 0, 0.6)
  assert.ok(open > 0.8 && open < 1)
  assert.equal(open, nextZoom({ ...f, vx: 0, vy: -18 }, 0, 0.6))
  assert.equal(open, nextZoom({ ...f, vx: -18 }, 0, 0.6))
  const braking = nextZoom(hover(), open, 0.6)
  assert.ok(braking > 0.35 && braking < open)
  assert.ok(nextZoom(hover(), braking, 4) < 0.005)
})

test('aircraft and approach marker stay framed through yaw, zoom and resize', () => {
  for (const [w, h] of [
    [1280, 800],
    [844, 390],
    [380, 800],
  ])
    for (const z of [0, 5, 10, 12, 18, 30, 65, 164])
      for (const steep of [false, true]) {
        const f = { ...hover(), z }
        const a = framing(f, 0, w, h, false, steep)
        const b = framing({ ...f, yaw: 1 }, 0, w, h, false, steep)
        assert.deepEqual(a.project(4, 3, 0), b.project(4, 3, 0))
        assert.ok(a.project(0, 0, z + 3).y > 0)
        // Keep the landing point clear of the instruments on final.
        // Farther up the close view favours the aircraft. Overhead
        // must line up the two at every height.
        if (z <= 12) assert.ok(a.project(0, 0, 0).y < h * .8)
        else {
          const overhead = framing(f, 0, w, h, false, steep, undefined, 0, 1)
          assert.deepEqual(overhead.project(0, 0, 0), overhead.project(0, 0, z))
        }
        assert.ok(framing(f, 1, w, h, true, steep).zoom <= a.zoom)
      }
})

test('each scenery cell and the aircraft contain complete triangles', async () => {
  const { landscape, helicopter } = await import('../src/games/chopperValley/geometry.ts')
  for (const { m, x, y } of landscape()) assert.equal(m.data.length % 15, 0, 'cell ' + x + ',' + y)
  assert.equal(helicopter(initialFlight()).length % 15, 0)
})

test('skids straddling the mill edge cannot snap the aircraft to the ground below', () => {
  for (const y of [-63, -63.55, -81, -80.45]) {
    const f = run({ ...hover(), x: -18, y, z: 6.001, vz: -0.4, lever: 0.48 }, 1)
    assert.ok(f.impact && !f.crash && !f.grounded && f.vz > 0)
    assert.ok(f.z > 5.9)
  }
})

test('releasing RT removes lift for either load, easing back can still land gently', () => {
  for (const passengers of [0, 3]) {
    const flying = run(initialFlight(), 180, { collectiveTarget: 1 }, 0, passengers)
    const released = run({ ...flying }, 1, { collectiveTarget: collectivePosition(0) }, 0, passengers)
    assert.equal(released.lever, 0)
    assert.ok(released.vz < flying.vz)
    run(released, 320, { collectiveTarget: 0 }, 0, passengers)
    assert.equal(released.stopped, 'Hard landing')
    const target = collectivePosition(passengers ? 0.66 : 0.4)
    run(flying, 1800, { collectiveTarget: target }, 0, passengers)
    assert.ok(flying.grounded && flying.softLanding && !flying.stopped)
  }
})

test('a bounce preserves the first impact during a powered descent', () => {
  for (const passengers of [0, 3]) {
    const f = run(initialFlight(), 180, { collectiveTarget: 1 }, 0, passengers)
    run(f, 1200, { collectiveTarget: passengers ? 0.499 : 0.445 }, 0, passengers)
    assert.ok(f.grounded && f.touchdown && !f.stopped)
    assert.ok(f.landingRate > 1.8 && !f.softLanding)
  }
})

test('trigger handoff waits for matching travel and keyboard release, without changing pedal input', () => {
  const sample = createInput()
  const pad = { buttons: Array.from({ length: 10 }, () => ({ value: 0, pressed: false })), axes: [0, 0, 0.5, 0] }
  const pull = (value, key = false) => {
    pad.buttons[7].value = value
    return sample(new Set(key ? ['KeyW'] : []), 0.54, pad)
  }
  assert.equal(pull(0).collectiveTarget, undefined)
  assert.equal(pull(0.35).collectiveTarget, undefined)
  assert.equal(pull(0.5).collectiveTarget, 0.54)
  assert.ok(pull(0.45).pedal > 0)
  assert.equal(pull(0.8, true).collectiveTarget, undefined)
  assert.equal(pull(0.8).waitForRelease, true)
  assert.equal(pull(0).waitForRelease, false)
  assert.equal(pull(0.5).collectiveTarget, 0.54)
})

test('trigger climb increases through full travel and neutral yaw settles promptly', () => {
  const climb = (pressure) => run(initialFlight(), 180, { collectiveTarget: collectivePosition(pressure) }).z
  assert.ok(climb(1) > climb(0.9))
  const f = hover(),
    sample = createInput()
  for (let i = 0; i < 30; i++) step(f, sample(new Set(['KeyD']), f.lever))
  const release = f.yaw
  for (let i = 0; i < 100; i++) step(f, sample(new Set(), f.lever))
  assert.ok(f.yaw - release > 0 && f.yaw - release < Math.PI / 12)
})

test('parked trucks, fence rails and sloping roofs cannot award clean landings', () => {
  for (const [x, y] of [
    [-12, -0.8],
    [11, 3],
    [-17, 6],
  ]) {
    const f = run({ ...hover(), x, y, z: ground(x, y) + 0.05, lever: 0.48, vz: -1 }, 40)
    assert.ok(f.impact && !f.crash && !f.grounded)
    assert.equal(f.touchdown, 0)
  }
})

test('rotor audio loop stays inside headroom and has no click at wraparound', async () => {
  const { rotorLoop } = await import('../src/games/chopperValley/audio.ts')
  for (const rate of [44100, 48000]) {
    const data = rotorLoop(rate)
    assert.ok(data.every((x) => Math.abs(x) < 1))
    assert.ok(data.some((x) => Math.abs(x) > 0.25))
    assert.ok(Math.abs(data.at(-1) - data[0]) < 0.14)
  }
})

test('the tail clears all landing zones in every approach direction', () => {
  for (const pad of pads) {
    for (let x = -3; x <= 3; x++) {
      for (let y = -3; y <= 3; y++) {
        for (let a = 0; a < 16; a++) {
          const f = { ...hover(), x: pad.x + x, y: pad.y + y, z: pad.z + 0.005, yaw: (a * Math.PI) / 8, vz: -0.45 }
          step(f, neutral())
          assert.ok(f.grounded && !f.stopped, pad.name + ' ' + [x, y, a, f.stopped].join(' '))
        }
      }
    }
  }
})

test('full climb clears 150 m loaded or empty and leaves a controlled descent', () => {
  for (const people of [0, 3]) {
    const f = run(initialFlight(), 5200, { collectiveTarget: 1 }, 0, people)
    assert.ok(f.z > 150 && f.z < 170 && Math.abs(f.vz) < 0.01 && !f.stopped)
    run(f, 120, { collectiveTarget: hoverLever(people) - 0.05 }, 0, people)
    assert.ok(f.vz < -0.5 && !f.stopped)
  }
})

test('sustained outbound cruise loses only outward speed and can fly back from every edge', () => {
  for (const [x, y, yaw] of [
    // The open eastbound route north of Box Canyon still reaches the edge.
    [850, -305, 0],
    [-620, -30, Math.PI],
    [0, -580, -Math.PI / 2],
    [0, 580, Math.PI / 2],
  ]) {
    const f = run({ ...hover(), yaw, x, y, z: 140, lever: 1 }, x ? 2500 : 1600, { forward: 1, collectiveTarget: 1 })
    assert.equal(f.stopped, '')
    const edge = Math.max(Math.abs(f.x), Math.abs(f.y))
    const limit = x < 0 ? -west : x > 0 ? east : boundary
    const reached = x ? limit - 1 : 675
    assert.ok(edge > reached && edge <= limit && Math.abs(x ? f.vx : f.vy) < 0.1)
    run(f, 170, { forward: -1, collectiveTarget: 0.62 })
    assert.ok(Math.max(Math.abs(f.x), Math.abs(f.y)) < edge - 6 && !f.stopped)
  }
  const drift = run({ ...hover(), z: 140, x: east - 0.1, y: 0, vx: 13, vy: 6 }, 4)
  assert.ok(drift.vx < 0.11 && drift.vy > 5.5 && !drift.stopped)
})

test('the former southeast shortcut meets rising granite before the edge and leaves room to turn back', () => {
  const f = run({ ...hover(), x: 550, y: 423, z: 150, yaw: 0, lever: 1 },
    2500, { forward: 1, collectiveTarget: 1 })
  assert.ok(!f.crash && !f.impact && f.x > 900 && f.x < 1120 && Math.abs(f.vx) < .1)
  assert.ok(terrainHeight(f.x + 10, f.y) > f.z)
  const x = f.x
  run(f, 170, { forward: -1, collectiveTarget: .62 })
  assert.ok(f.x < x - 6 && !f.crash && !f.impact)
})

test('holding forward and full power against the ridge climbs over it', () => {
  for (const y of [60, 76, 90]) {
    const f = { ...hover(), x: 660, y, z: 30, yaw: 0 }
    run(f, 60 * 25, { forward: 1, collectiveTarget: 1 })
    assert.ok(!f.crash && f.z > 90 && f.x > 720, `${y}: ${f.x.toFixed()}, ${f.z.toFixed()}`)
  }
})

test('stopping short of a climbable ridge holds height at hover power without a warning', () => {
  const f = { ...hover(), x: 660, y: 76, z: 40, yaw: 0 }
  assert.ok(!rimWarning(f))
  run(f, 600, { forward: 1 })
  assert.ok(!f.crash && Math.hypot(f.vx, f.vy) < 1 && f.z > 20)
  assert.equal(rimWarning(f), '')
  run(f, 180, { forward: -.6 })
  assert.ok(!rimWarning(f))
})

test('only a mountain blocking flight at the ceiling prompts a turn back', () => {
  const wall = run({ ...hover(), x: 792, y: 555, z: 149, yaw: Math.PI / 2, lever: 1 }, 900, { forward: 1, collectiveTarget: 1 })
  assert.equal(rimWarning(wall), 'Mountain too high to cross here · Turn back')
  assert.ok(!rimWarning(run({ ...hover(), x: 0, y: 0, z: 60 }, 300, { forward: 1 })))
})

test('lanes stay clear of buildings and run on graded ground, landing elevations match the survey', () => {
  for (const lane of lanes)
    for (const [i, [x, y]] of lane.entries()) {
      if (lane === turnoffLane && i) {
        const [a, b] = lane[i - 1]
        const rise = terrainHeight(x, y) - terrainHeight(a, b)
        assert.ok(Math.abs(rise) <= .21 * Math.hypot(x - a, y - b))
      } else assert.equal(terrainHeight(x, y), 0)
      for (const b of houses)
        assert.ok(Math.abs(x - b.x) >= b.w / 2 + 1.9 || Math.abs(y - b.y) >= b.d / 2 + 1.9, b.use)
    }
  for (const pad of pads) assert.equal(ground(pad.x, pad.y), pad.z, pad.name)
  assert.equal(ground(dam.x, dam.y), dam.crest)
  assert.equal(ground(dam.x - 8, dam.y), dam.pool)
  assert.ok(terrainHeight(0, boundary + 16) > 100)
})

test('towers, orchards and trees on the ridge register contacts', () => {
  const tree = trees.find((t) => t.z > 24 && t.z < 45)
  assert.ok(nearbyTrees(tree.x, tree.y).includes(tree))
  assert.ok(run({ ...hover(), x: tree.x, y: tree.y, z: tree.z + 1 }, 1).impact)
  for (const { x, y, h } of [...fixtures, ...crops]) assert.ok(obstruction(x, y) >= h)
  const f = run({ ...hover(), x: -164, y: -120, z: 48 }, 1)
  assert.ok(f.impact && !f.crash)
})

test('road test vehicles stay on the surveyed lanes', async () => {
  const { updateTraffic } = await import('../src/games/chopperValley/traffic.ts')
  const f = { ...hover(), traffic: createTraffic() }
  for (let i = 0; i <= 2500; i++) {
    f.time = i / 10
    updateTraffic(f, 0)
    for (const car of f.traffic) {
      assert.ok(Math.abs(car.c ** 2 + car.s ** 2 - 1) < 1e-6)
      // The hidden return trip runs beyond the surveyed road. In the
      // gallery test the road surface below the ridge, not the overburden.
      if (car.y >= tunnel.end) continue
      assert.ok(Math.abs(ground(car.x, car.y, car.z) - car.z) < 0.1)
      if (car.y < tunnel.end - 1) assert.equal(obstruction(car.x, car.y, 1), 0)
    }
  }
})

test('traffic yields to a helicopter parked on the bridge, then moves off', () => {
  const f = { ...initialFlight(), traffic: createTraffic(), x: bridge.x, y: bridge.y, z: bridge.height }
  run(f, 720)
  const truck = f.traffic.find((car) => car.kind === 'timber' && car.pace < 0.01)
  assert.ok(truck && !f.impact && f.grounded)
  const y = truck.y
  run(f, 240, { collectiveTarget: 1 })
  assert.ok(truck.y > y + 4 && !f.crash)
})

test('catching a single skid rocks the helicopter level and preserves the first tilt', () => {
  const f = run({ ...hover(), z: 0.31, roll: 0.43, discRoll: 0.4, lever: 0.3, vz: -1 }, 4)
  assert.ok(f.bouncing && f.vz > 0 && f.z > 0.2 && f.rollRate < 0)
  run(f, 140)
  assert.ok(f.grounded && !f.crash && !f.softLanding && f.landingTilt > 0.38)
})

test('the reusable actor stream blends wires before smoke and resets after a crash', async () => {
  const { LiveMesh, helicopter } = await import('../src/games/chopperValley/geometry.ts')
  const stream = new LiveMesh()
  const f = run({ ...hover(), z: 0.02, vz: -8, lever: 0 }, 26)
  const view = framing(f, 0, 1140, 680, false)
  const draw = (flight) => helicopter(flight, 0, view, stream)
  const normal = draw(initialFlight()).slice()
  const wreck = draw(f)
  assert.ok(f.crash && wreck.length > stream.solidLength && wreck.every(Number.isFinite))
  assert.equal(stream.solidLength % 15, 0)
  // The wire ribbons share the transparent pass with the crash smoke.
  // Keep the wires out of both the depth buffer and the shadow maps.
  const wire = kind => kind > 28 && kind < 29
  for (let i = 4; i < stream.solidLength; i += 5) assert.ok(!wire(wreck[i]))
  let smoke = stream.solidLength
  while (wire(wreck[smoke + 4])) smoke += 5
  assert.ok(smoke > stream.solidLength && smoke < wreck.length)
  assert.equal(smoke % 15, 0)
  for (let i = smoke + 4; i < wreck.length; i += 5) assert.equal(wreck[i] & 15, 13)
  assert.deepEqual(draw(initialFlight()), normal)
})

test('baked surfaces carry continuous road wear and canopy shade without covering the landing paint', async () => {
  const { bakeSurface, surfaceWidth, surfaceHeight, surfaceOrigin } = await import('../src/games/chopperValley/surface.ts')
  const map = bakeSurface()
  assert.equal(map.length, surfaceWidth * surfaceHeight * 2)
  const sample = (x, y, channel) =>
    map[2 * ((Math.floor(y) + surfaceHeight / 2) * surfaceWidth + Math.floor(x) + surfaceOrigin) + channel]
  for (const lane of lanes) for (const [x, y] of lane) assert.ok(sample(x, y, 1) > 200)
  for (const tree of trees) {
    assert.ok(sample(tree.x, tree.y, 0) > 160)
    if (tree.z > 0) {
      assert.ok(Math.abs(terrainHeight(tree.x + 2, tree.y) - terrainHeight(tree.x - 2, tree.y)) <= 2.8)
      assert.ok(Math.abs(terrainHeight(tree.x, tree.y + 2) - terrainHeight(tree.x, tree.y - 2)) <= 2.8)
    }
  }
  assert.ok(sample(0, 0, 0) < 80)
})

test('the lookout disc stays level and the fishing pier leaves the far bank and channel open', () => {
  const p = pads.find((p) => p.name === 'Fire lookout')
  for (let k = 0; k < 72; k++) {
    const a = (k * Math.PI) / 36
    assert.ok(Math.abs(terrainHeight(p.x + 7.8 * Math.cos(a), p.y + 7.8 * Math.sin(a)) - p.z) < 0.001)
  }
  const channel = creek(628)
  assert.equal(ground(628, channel - 8), -1)
  assert.equal(ground(628, channel + 5), 0.22)
  assert.equal(ground(628, channel), -1)
  for (const s of [-1, 1]) assert.ok(obstruction(dam.x, dam.y + 15 * s) > dam.crest + 4)
})

test('crew keep a supporting boot planted through strides, step turns and patrol loops', async () => {
  const { patrol, plant } = await import('../src/games/chopperValley/gait.ts')
  for (const route of [4, 5, 6, 7, 8, 12]) {
    const last = new Map()
    let strikes = 0, pushes = 0, turns = 0
    for (let tick = 0; tick < 32 * 60; tick++) {
      const g = patrol(tick * dt, route, route)
      const c = Math.cos(g.facing), s = Math.sin(g.facing)
      let supports = 0
      for (const side of [-1, 1]) {
        const { foot, base, pitch, height, level, reach } = plant(g, side, g.shift, g.pelvis)
        assert.ok(Number.isFinite(reach))
        const heel = height - 0.097 * pitch, toe = height + 0.219 * pitch
        assert.ok(Math.min(heel, toe) >= -1e-9)
        const planted = Math.min(heel, toe) < 1e-9
        // Follow a fixed footprint in world space, including the heel or
        // toe pivot when the rest of the sole is rolling off the ground.
        const pivot = pitch > 0 ? -0.097 : 0.219
        assert.ok(Math.abs(base + pivot * level - pivot) < 1e-9)
        const x = g.along + c * foot.x - s * foot.y
        const y = s * foot.x + c * foot.y
        const prev = last.get(side)
        if (prev) {
          const distance = Math.hypot(x - prev.x, y - prev.y)
          assert.ok(distance < 0.09)
          if (prev.planted && planted) {
            assert.ok(distance < 1e-8)
            assert.ok(Math.cos(g.facing + foot.yaw - prev.yaw) > 1 - 1e-8)
          }
        }
        if (planted) {
          supports++
          if (heel > 0.02) pushes++
          if (toe > 0.02) strikes++
        } else if (g.pivot > 0.5 && foot.clearance > 0.03) turns++
        last.set(side, { x, y, yaw: g.facing + foot.yaw, planted })
      }
      assert.ok(supports >= 1)
    }
    assert.ok(strikes && pushes && turns)
  }
})

test('runners push off into flight, brake within the route and walk back on planted feet', async () => {
  const { patrol, plant } = await import('../src/games/chopperValley/gait.ts')
  for (const [route, index] of [[5, 11], [6, 12], [8, 14], [12, 2]]) {
    let last = patrol(0, route, index, true)
    let air = 0, flights = 0, peak = 0, returnSpeed = 0
    const plants = new Map()
    for (let tick = 1; tick <= 24 * 60; tick++) {
      const g = patrol(tick * dt, route, index, true)
      const speed = (g.along - last.along) / dt
      assert.ok(Math.abs(g.along) <= route / 2 + 1e-8)
      assert.ok(g.running ? speed >= -1e-8 : speed <= 1e-8)
      if (g.pivot > 0 && last.pivot > 0) assert.ok(Math.abs(speed) < 1e-8 && g.run === 0)
      peak = Math.max(peak, speed)
      returnSpeed = Math.max(returnSpeed, -speed)
      let support = false
      for (const side of [-1, 1]) {
        const { foot, reach } = plant(g, side, g.shift, g.pelvis)
        assert.ok(Number.isFinite(reach) && foot.clearance >= 0)
        const x = g.along + Math.cos(g.facing) * foot.x - Math.sin(g.facing) * foot.y
        const y = Math.sin(g.facing) * foot.x + Math.cos(g.facing) * foot.y
        const grounded = foot.clearance < 1e-9
        const prior = plants.get(side)
        if (prior) {
          const displacement = Math.hypot(x - prior.x, y - prior.y)
          assert.ok(displacement < (grounded && prior.grounded ? 1e-8 : 0.17))
        }
        plants.set(side, { x, y, grounded })
        support ||= grounded
      }
      if (!support) {
        assert.ok(g.run > 0 && speed > 1)
        air++
      } else if (air) {
        assert.ok(air >= 4 && air <= 9)
        flights++
        air = 0
      }
      last = g
    }
    assert.ok(flights >= 6 && peak > 2.4 && peak < 3.3)
    assert.ok(returnSpeed > 1 && returnSpeed < 1.5)
  }
})

test('both pastures alternate grazing and walking, scatter on a low pass and settle after departure', async () => {
  const { updateWildlife, cattleHeight } = await import('../src/games/chopperValley/wildlife.ts')
  for (const index of [0, 1]) {
    const f = initialFlight()
    const { cows, pen } = f.wildlife.herds[index]
    const target = cows[4]
    const x = target.x, y = target.y
    Object.assign(f, { x: x + 1, y, z: 46 })
    function advance(ticks) {
      for (let i = 0; i < ticks; i++) {
        f.time += dt
        updateWildlife(f, dt)
      }
    }
    advance(180)
    assert.ok(cows.some(b => b.walk && b.speed > 0.5))
    assert.ok(cows.some(b => b.grazing === 1 && b.speed === 0))
    assert.ok(cows.every(b => !b.alarm && !b.alert))
    assert.equal(obstruction(x, y), 0)
    f.z = 5
    advance(20)
    assert.equal(target.alert, 1)
    assert.equal(target.grazing, 0)
    advance(65)
    assert.ok(cows.some(b => b.trot === 1))
    assert.ok(f.wildlife.herds[1 - index].cows.every(b => !b.alert))
    advance(120)
    assert.ok(Math.hypot(target.x - x, target.y - y) > 6)
    assert.equal(cattleHeight(f.wildlife, x, y, 1), 0)
    assert.equal(cattleHeight(f.wildlife, target.x, target.y, 0), 1.43)
    f.z = 50
    advance(270)
    assert.ok(cows.every(b => !b.alarm && !b.alert && !b.trot))
    assert.ok(cows.some(b => b.grazing === 1))
    assert.ok(cows.every(b => b.x >= pen.west && b.x <= pen.east && b.y >= pen.north && b.y <= pen.south))
  }
})

test('moving livestock stay inside rails and clear of troughs and the south pad under repeated passes', async () => {
  const { updateWildlife } = await import('../src/games/chopperValley/wildlife.ts')
  const f = { ...initialFlight(), z: 4 }
  for (const { pen, cows } of f.wildlife.herds) {
    for (let i = 0; i < 1200; i++) {
      f.time += dt
      f.x = (pen.west + pen.east) / 2 + 16 * Math.sin(f.time * 0.62)
      f.y = (pen.north + pen.south) / 2 + 23 * Math.cos(f.time * 0.44)
      updateWildlife(f, dt)
      for (const b of cows) {
        assert.ok(b.x >= pen.west && b.x <= pen.east && b.y >= pen.north && b.y <= pen.south)
        assert.equal(obstruction(b.x, b.y, 0.85), 0)
        assert.ok(Math.hypot(b.x - 12, b.y - 503) >= 10)
        for (const other of cows) if (other !== b) assert.ok((b.x - other.x) ** 2 + (b.y - other.y) ** 2 > 1.9 ** 2)
      }
    }
  }
})

test('gulls and hawks bank, beat clear of the aircraft, and return gradually to the feeding circuit', async () => {
  const { updateWildlife } = await import('../src/games/chopperValley/wildlife.ts')
  for (const hawk of [false, true]) {
    const f = initialFlight()
    const bird = f.wildlife.flocks.find(g => g.hawk === hawk).birds[0]
    Object.assign(f, { x: bird.x + 4, y: bird.y, z: bird.z })
    const start = bird.beat
    let bank = 0
    for (let i = 0; i < 720; i++) {
      if (i === 90) f.z = 145
      const { x, y, z } = bird
      f.time += dt
      updateWildlife(f, dt)
      assert.ok(Math.hypot(x - bird.x, y - bird.y, z - bird.z) < 0.45)
      bank = Math.max(bank, Math.abs(bird.bank))
      if (i === 59) {
        assert.ok(bird.dx < -5 && bird.dz > 3 && bird.effort === 1)
        assert.ok(bird.beat - start > (hawk ? 11 : 19))
      }
      if (i === 95) assert.ok(bird.alarm > 0 && bird.dz > 5)
    }
    assert.ok(bank > 0.4)
    assert.ok(!bird.effort && !bird.alarm && Math.hypot(bird.dx, bird.dy, bird.dz) < 0.2)
  }
})

test('active flight scatters wildlife to either side of a fast pass and reset starts with undisturbed animals', () => {
  const pass = (z) => run({ ...hover(), x: -5, y: -6, z, vy: -35, lever: 1 }, 60, { forward: 1 })
  const gulls = (f) => f.wildlife.flocks.find(group => group.x === -12).birds
  const low = gulls(pass(6))
  assert.ok(low.some(b => b.dx > 5) && low.some(b => b.dx < -5))
  assert.ok(low.every(b => b.dz > 2))
  assert.ok(gulls(pass(50)).every(b => !b.alarm && !b.dx && !b.dy && !b.dz))
  const stockyard = run({ ...hover(), x: -16, y: 78, z: 6, vy: 14, yaw: Math.PI / 2 }, 125)
  assert.ok(stockyard.wildlife.herds[0].cows.some(b => b.trot === 1))
  const fresh = initialFlight()
  assert.ok(fresh.wildlife.herds.every(group => group.cows.every(b => !b.alert && b.grazing === 1)))
  assert.ok(gulls(fresh).every(b => !b.effort && !b.alarm))
})

test('every Riverside departure places the bag beside the aircraft and supports exit and takeoff', () => {
  for (const [i, site] of pads.entries()) {
    const parked = initialFlight(undefined, i, true)
    assert.deepEqual([parked.x, parked.y, parked.z], [site.x, site.y, site.z], site.name)
    assert.equal(ground(parked.kit.x, parked.kit.y), parked.kit.z, site.name)
    assert.ok(Math.hypot(parked.kit.x - site.x, parked.kit.y - site.y) < 6, site.name)
    for (let j = 0; j < 195; j++) step(parked, { ...neutral(), interact: j === 1 })
    assert.equal(parked.pilot.mode, 'walking', site.name)
    assert.equal(parked.pilot.z, site.z, site.name)
    const flying = initialFlight(undefined, i)
    for (let j = 0; j < 160; j++) step(flying, { ...neutral(), lever: 1 })
    assert.ok(!flying.crash && flying.z > site.z + 4, site.name)
  }
})
