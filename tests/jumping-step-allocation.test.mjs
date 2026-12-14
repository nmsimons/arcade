import assert from 'node:assert/strict'
import test from 'node:test'
import { boxShape } from '../src/games/jumping/propGeometry.ts'
import { groundAt, platformSurfaces } from '../src/games/jumping/terrain.ts'
import { robotHulls, robotTouchesProps } from '../src/games/jumping/robotPhysics.ts'
import { polygonIntersects } from '../src/games/jumping/geometry.ts'

// The simulation's hottest queries were rewritten to make less garbage each step. Each must answer exactly as the
// form it replaced, written out here, on the same seeded inputs: physics stays bit for bit the same.
const random = (seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)(11)

test('a tilted prop has the same outline and bounds as the list-built one', () => {
  const reference = b => {
    const w = b.size * (b.gadget ? .4 : 1), h = b.size * (b.gadget ? .2 : 1), rx = w / 2, ry = h / 2
    const quarter = Math.round(b.angle / (Math.PI / 2))
    if (Math.abs(b.angle - quarter * (Math.PI / 2)) < 1e-8) {
      const width = quarter % 2 ? h : w, height = quarter % 2 ? w : h
      return { looseProp: true, x: b.x - width / 2, y: b.y - ry - height / 2, w: width, h: height }
    }
    const c = Math.cos(b.angle), s = Math.sin(b.angle)
    const points = [[-rx, -ry], [rx, -ry], [rx, ry], [-rx, ry]].map(([x, y]) => [b.x + x * c - y * s, b.y - ry + x * s + y * c])
    const x = Math.min(...points.map(p => p[0])), y = Math.min(...points.map(p => p[1]))
    return { looseProp: true, x, y, w: Math.max(...points.map(p => p[0])) - x, h: Math.max(...points.map(p => p[1])) - y, polygon: points.map(p => [p[0] - x, p[1] - y]) }
  }
  for (let i = 0; i < 2000; i++) {
    const b = { x: random() * 4000 - 2000, y: random() * 3000, size: 10 + random() * 90, gadget: random() < .2, angle: i % 7 === 0 ? Math.PI / 2 * (i % 4) : (random() - .5) * 8 }
    assert.deepEqual(boxShape(b), reference(b))
  }
})

test('the ground under a point is the same surface, accepted or not, as walking every surface of every platform', () => {
  const reference = (platforms, x, y, reach = 26, accepts) => {
    let found = null
    for (const platform of platforms) {
      if (x < platform.x || x > platform.x + platform.w) continue
      for (const surface of platformSurfaces(platform, x)) if (Math.abs(surface.y - y) <= reach && (!accepts || accepts(surface)) && (!found || surface.y < found.y)) found = surface
    }
    return found
  }
  const platforms = []
  for (let i = 0; i < 40; i++) {
    const x = random() * 1000, y = random() * 600, w = 20 + random() * 200, h = 10 + random() * 120
    if (i % 3 === 0) platforms.push({ x, y, w, h })
    else if (i % 3 === 1) platforms.push({ x, y, w, h, profile: [[0, random() * 10], [w / 2, random() * 30], [w, random() * 10]] })
    else {
      // A ramp or a notched block: several upward faces over one x.
      const notch = random() * h * .8
      platforms.push({ x, y, w, h, polygon: [[0, h], [0, notch], [w * .3, 0], [w * .6, notch * .5], [w * .6, h * .5], [w * .8, h * .5], [w, notch], [w, h]] })
    }
  }
  const accepts = [undefined, s => Math.abs(s.angle) < .4, s => s.y > 200]
  for (let i = 0; i < 4000; i++) {
    const x = random() * 1200 - 100, y = random() * 700 - 50, reach = [26, .2, 55, Infinity][i % 4], accept = accepts[i % 3]
    assert.deepEqual(groundAt(platforms, x, y, reach, accept), reference(platforms, x, y, reach, accept))
  }
})

test("a wheeled bot touches the same props as its hulls do, near them or far away", () => {
  const reference = (robot, props, distance = 0) => {
    const hulls = robotHulls({ ...robot, x: robot.x + robot.facing * distance })
    return props.some(prop => hulls.some(hull => polygonIntersects(hull, prop, .001)))
  }
  let touching = 0
  for (let i = 0; i < 3000; i++) {
    const robot = { definition: { kind: 'shovebot' }, x: random() * 600, y: random() * 400, angle: (random() - .5) * .8, facing: random() < .5 ? -1 : 1, phase: random() < .3 ? 'windup' : 'patrol' }
    const props = Array.from({ length: i % 5 }, () => boxShape({ x: random() * 700 - 50, y: random() * 500, size: 20 + random() * 50, angle: (random() - .5) * 2 }))
    const distance = [0, 3, -.1, 40][i % 4]
    const expected = reference(robot, props, distance)
    assert.equal(robotTouchesProps(robot, props, distance), expected)
    if (expected) touching++
  }
  assert.ok(touching > 50, `only ${touching} touching cases`)
})

test('a crate left out of the supports by name rests on the same support as when it is filtered away', async () => {
  const { flatBoxSupport } = await import('../src/games/jumping/boxSupport.ts')
  let found = 0
  for (let i = 0; i < 1500; i++) {
    // Flat tops near y 300, some loose crates tilted within their resting tolerance, overlapping along x.
    const solids = Array.from({ length: 5 }, () => {
      const x = 80 + random() * 200, w = 20 + random() * 60, top = 300 + (random() < .5 ? 0 : random() * .01)
      return random() < .5 ? { x, y: top, w, h: 40 } : { looseProp: true, x, y: top, w, h: 40 }
    })
    const own = solids[i % solids.length]
    const b = { kind: 'box', x: 100 + random() * 200, y: 300 + (random() < .8 ? 0 : random() * .5), size: 40, angle: 0, gadget: false }
    const expected = flatBoxSupport(b, solids.filter(s => s !== own), true)
    assert.equal(flatBoxSupport(b, solids, true, own), expected)
    if (expected !== null) found++
  }
  assert.ok(found > 20, `only ${found} supported cases`)
})

test('a sleeping prop\'s support query against every solid finds the same hits, in order, from bounds read once', async () => {
  // propPhysics.ts once copied every solid but the prop for each sleeping prop's query, every step.
  const { default: Matter } = await import('matter-js')
  const { flatBounds, registerRoundBody, roundQuery, roundQueryNear } = await import('../src/games/jumping/roundCollision.ts')
  const { Bodies, Body } = Matter
  let hits = 0
  for (let scene = 0; scene < 60; scene++) {
    const bodies = []
    for (let i = 0; i < 80; i++) {
      const x = random() * 1200, y = random() * 800, kind = random()
      const body = kind < .3 ? Bodies.circle(x, y, 8 + random() * 30) : kind < .6 ? Bodies.polygon(x, y, 3 + Math.floor(random() * 5), 10 + random() * 40)
        : Bodies.rectangle(x, y, 10 + random() * 200, 10 + random() * 60)
      if (kind < .3) registerRoundBody(body)
      Body.setAngle(body, (random() - .5) * 3)
      bodies.push(body)
    }
    const bounds = flatBounds(bodies)
    for (let q = 0; q < 20; q++) {
      const skip = bodies[Math.floor(random() * bodies.length)]
      const probe = random() < .5 ? skip : Bodies.rectangle(random() * 1200, random() * 800, 20 + random() * 120, 20 + random() * 80)
      const expected = roundQuery(probe, bodies.filter(other => other !== skip)), found = roundQueryNear(probe, bodies, bounds, skip)
      assert.deepEqual(found, expected); hits += found.length
    }
  }
  assert.ok(hits > 200, `${hits} hits compared`)
})
