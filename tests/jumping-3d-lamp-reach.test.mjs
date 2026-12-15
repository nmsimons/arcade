import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { lampDark, readRegion, regionDark } from '../src/games/jumping/world3d/lampReach.ts'
import { lampShadowGeometry } from '../src/games/jumping/lightingGpuShadows.ts'
import { groupTerrain, lightReachesView } from '../src/games/jumping/lightingModel.ts'
import { parseLevel } from '../src/games/jumping/level.ts'

const box = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 })
const square = (x0, y0, x1, y1) => [x0, y0, x1, y0, x1, y1, x0, y1]
// Whether the segment from the lamp to (x, y) crosses a blocker strictly before it ends: the mask's shadow there.
const crossed = (lx, ly, x, y, blockers) => {
  for (let k = 0; k < blockers.length; k += 4) {
    const ax = blockers[k], ay = blockers[k + 1], sx = blockers[k + 2] - ax, sy = blockers[k + 3] - ay, rx = x - lx, ry = y - ly
    const d = rx * sy - ry * sx
    if (d === 0) continue
    const t = ((ax - lx) * sy - (ay - ly) * sx) / d, u = ((ax - lx) * ry - (ay - ly) * rx) / d
    if (t > 0 && t < 1 && u >= 0 && u <= 1) return true
  }
  return false
}
const inside = (poly, x, y) => {
  if (poly.length < 6) return false
  let sign = 0
  for (let i = 0; i < poly.length / 2; i++) {
    const j = (i + 1) % (poly.length / 2), c = (poly[j * 2] - poly[i * 2]) * (y - poly[i * 2 + 1]) - (poly[j * 2 + 1] - poly[i * 2 + 1]) * (x - poly[i * 2])
    if (c !== 0) { if (sign && Math.sign(c) !== sign) return false; sign = Math.sign(c) }
  }
  return true
}

test('a wall wholly between a lamp and a region darkens it; a gap of any width leaves it lit', () => {
  const region = square(100, -20, 140, 20)
  assert.equal(regionDark(0, 0, region, [50, -100, 50, 100]), true)
  // Two pieces meeting end to end, and two overlapping, block as one wall does.
  assert.equal(regionDark(0, 0, region, [50, -100, 50, 0, 50, 0, 50, 100]), true)
  assert.equal(regionDark(0, 0, region, [50, -100, 50, 1, 60, -1, 60, 100]), true)
  // A pinhole a thousandth of a unit wide lets light into the region: the lamp is kept.
  assert.equal(regionDark(0, 0, region, [50, -100, 50, 0, 50, .001, 50, 100]), false)
  // A wall that covers half the region, or stops short of it, leaves the rest lit.
  assert.equal(regionDark(0, 0, region, [50, -100, 50, 5]), false)
  assert.equal(regionDark(0, 0, region, [50, -100, 50, 100].map((v, i) => i % 2 ? v : 120)), false)
  // A wall through the region lights the part of it in front of the wall.
  assert.equal(regionDark(0, 0, region, [120, -100, 120, 100]), false)
  // A wall behind the lamp blocks nothing; a lamp inside the region is never dark.
  assert.equal(regionDark(0, 0, region, [-50, -100, -50, 100]), false)
  assert.equal(regionDark(120, 0, region, [50, -100, 50, 100, 130, -100, 130, 100]), false)
  assert.equal(regionDark(0, 0, region, []), false)
})

test('blockers that cross each other darken only where one of them is nearer than the region', () => {
  const region = square(100, -20, 140, 20)
  // Below the axis a wall at x 60, above it another; between them a third piece crossing the lower wall closes the gap.
  const lower = [60, -30, 60, 0], upper = [60, 4, 60, 15]
  assert.equal(regionDark(0, 0, region, [...lower, ...upper, 50, -10, 70, 8]), true)
  // The crossing piece run on into the region: past x 100 it is behind the region's near side, and the light between
  // the walls (about 1.4 to 3.8 degrees) reaches the region over it.
  assert.equal(regionDark(0, 0, region, [...lower, ...upper, 50, -10, 130, 10]), false)
  assert.equal(regionDark(0, 0, region, [...lower, ...upper]), false)
})

test('a region judged dark is dark at every point of it, for random walls and regions', () => {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  let dark = 0
  for (let trial = 0; trial < 400; trial++) {
    const blockers = []
    for (let i = 0; i < 1 + Math.floor(random() * 6); i++) {
      const x = 30 + random() * 60, y = -80 + random() * 160, a = random() * Math.PI, l = 20 + random() * 120
      blockers.push(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l)
    }
    const x0 = 80 + random() * 60, y0 = -60 + random() * 80
    const region = readRegion(0, 0, 1, 0, .2 + random() * 1.2, random() * 10, box(x0, y0, x0 + 5 + random() * 40, y0 + 5 + random() * 40))
    if (!regionDark(0, 0, region, blockers)) continue
    dark++
    for (let i = 0; i < 2000; i++) {
      const x = x0 - 5 + random() * 60, y = y0 - 5 + random() * 60
      if (inside(region, x, y)) assert.ok(crossed(0, 0, x, y, blockers), `trial ${trial}: (${x}, ${y}) is lit`)
    }
  }
  assert.ok(dark > 20, `only ${dark} regions were dark: the check exercised too little`)
})

test("a lamp's read region is its wedge grown by the shaders' reach, inside the box", () => {
  const region = readRegion(0, 0, 1, 0, Math.PI / 4, 0, box(-100, -100, 100, 100))
  // The 90 degree wedge to the right: the apex and the two far corners.
  assert.ok(inside(region, 50, 0) && inside(region, 99, 98) && !inside(region, -1, 0) && !inside(region, 50, 60))
  const grown = readRegion(0, 0, 1, 0, Math.PI / 4, 5, box(-100, -100, 100, 100))
  // Each edge moved out by 5: a point 4 units outside an edge is in it, 6 is not.
  assert.ok(inside(grown, 50 - 4 * Math.SQRT2, 50) && !inside(grown, 50 - 6 * Math.SQRT2, 50) && inside(grown, -3, 0))
  // A wedge as wide as a half turn is not convex: the box stands for it.
  assert.deepEqual(readRegion(0, 0, 1, 0, Math.PI / 2, 0, box(-1, -1, 1, 1)), [-1, -1, 1, -1, 1, 1, -1, 1])
  assert.deepEqual(readRegion(0, 0, 1, 0, .3, 0, box(-50, -10, -20, 10)), [])
})

// A view of a level and the lamps that light it, as frame3d.ts plans them: a lamp that reaches the view by its cone,
// with its field over the view and a margin, kept unless the region it can be read at is dark.
const MASK_ZOOM = .5
function plan(level, lights, view, ball = 0) {
  const groups = groupTerrain(level.platforms), room = [0, 0, level.width, level.height]
  const mask = { ...view, width: Math.ceil(view.w * MASK_ZOOM), height: Math.ceil(view.h * MASK_ZOOM), zoom: MASK_ZOOM }
  const margin = Math.max(view.w, view.h) * .25, rect = { x: view.x - margin, y: view.y - margin, w: view.w + margin * 2, h: view.h + margin * 2 }
  const reaching = lights.filter(light => lightReachesView(light, view))
  return reaching.map(light => {
    const reach = Math.max(...[rect.x, rect.x + rect.w].flatMap(x => [rect.y, rect.y + rect.h].map(y => Math.hypot(x - light.x, y - light.y)))) + 1
    const blockers = []
    lampShadowGeometry(groups, { ...light, fade: 1 }, { x: rect.x, y: rect.y, zoom: 1, width: rect.w, height: rect.h }, reach, new WeakMap(), [], blockers)
    return { light, blockers, mask, groups, dark: lampDark(light, blockers, mask, room, ball, 1) }
  })
}
const spelunk = async () => parseLevel(JSON.parse(await readFile('public/levels/jumping/Spelunk3.jump-level.json', 'utf8')))
// Spelunk III's terrain four times side by side, walled apart, each copy with its lamps: 44 in all.
function repeated(level, n) {
  const wall = 200, pitch = level.width + wall, platforms = [...level.platforms], lights = []
  for (let k = 0; k < n; k++) {
    if (k) platforms.push({ x: k * pitch - wall, y: 0, w: wall, h: level.height }, ...level.platforms.map(p => ({ ...p, x: p.x + k * pitch })))
    lights.push(...level.lighting.lights.map(light => ({ ...light, id: `${light.id}-${k}`, x: light.x + k * pitch })))
  }
  return { level: { ...level, width: n * pitch - wall, platforms }, lights }
}
const START_VIEW = { x: 0, y: 3000, w: 1400, h: 900 }

test('a lamp judged dark sends no light to any place it can be read at in Spelunk III', async () => {
  const level = await spelunk(), lamps = plan(level, level.lighting.lights, START_VIEW, 30)
  for (const { light, blockers, mask, dark } of lamps) {
    if (!dark) continue
    // Every point of the view inside the lamp's wedge (grown well past the margins) is behind one of its blockers.
    const angle = light.direction * Math.PI / 180, half = light.spread * Math.PI / 360
    const region = readRegion(light.x, light.y, Math.cos(angle), Math.sin(angle), half, 40, box(mask.x - 20, mask.y - 20, mask.x + mask.w + 20, mask.y + mask.h + 20))
    for (let x = mask.x - 20; x <= mask.x + mask.w + 20; x += 4) for (let y = mask.y - 20; y <= mask.y + mask.h + 20; y += 4) {
      if (inside(region, x, y) && x >= 0 && y >= 0 && x <= level.width && y <= level.height) assert.ok(crossed(light.x, light.y, x, y, blockers), `${light.id} lights (${x}, ${y})`)
    }
  }
})

test('lamps out of reach of the view are left out however many the level has', async () => {
  const level = await spelunk(), single = plan(level, level.lighting.lights, START_VIEW)
  const kept = single.filter(lamp => !lamp.dark).map(lamp => lamp.light.id)
  const { level: wide, lights } = repeated(level, 4)
  assert.equal(lights.length, 44)
  const many = plan(wide, lights, START_VIEW)
  // The cones alone reach the view from other copies too; the rock between stops every one of them.
  assert.ok(many.length > single.length, `${many.length} lamps reach the view by their cones, ${single.length} in one copy`)
  assert.deepEqual(many.filter(lamp => !lamp.dark).map(lamp => lamp.light.id), kept.map(id => `${id}-0`))
  assert.ok(kept.length >= 1)
})

test('a lamp lighting the view through a gap narrower than a texel is kept', async () => {
  // A sealed box round the lamp, the view outside it: dark. Open a slit a hundredth of a unit wide toward the view: lit.
  const sealed = { width: 2000, height: 1000, platforms: [{ x: 300, y: 300, w: 400, h: 20 }, { x: 300, y: 680, w: 400, h: 20 }, { x: 300, y: 300, w: 20, h: 400 }, { x: 680, y: 300, w: 20, h: 400 }] }
  const light = { id: 'boxed', x: 500, y: 500, direction: 0, spread: 60, intensity: 100, power: 'always' }
  const view = { x: 900, y: 300, w: 600, h: 400 }
  assert.equal(plan(sealed, [light], view)[0].dark, true)
  const slit = { ...sealed, platforms: [...sealed.platforms.slice(0, 3), { x: 680, y: 300, w: 20, h: 199.995 }, { x: 680, y: 500.005, w: 20, h: 199.995 }] }
  assert.equal(plan(slit, [light], view)[0].dark, false)
})

test("light landing just outside the mask is kept within the margins the mask's reads can reach", () => {
  // A lamp at the origin aiming along x; the mask from x 100 to 200, y -20 to 20, at two world units a texel.
  const light = { x: 0, y: 0, direction: 0, spread: 120 }, room = [-1000, -1000, 1000, 1000]
  const mask = { x: 100, y: -20, w: 100, h: 40, width: 50, height: 20, zoom: .5 }
  // A wall from far below to y 10.5: the light over it lands a unit above the mask at x 100. Five texels: kept.
  assert.equal(lampDark(light, [50, -1000, 50, 10.5], mask, room, 0, 1), false)
  // Up to y 20 it lands 20 units above: past every margin, dark.
  assert.equal(lampDark(light, [50, -1000, 50, 20], mask, room, 0, 1), true)
  // Light that lands outside the mask is never read there: a read outside takes the mask's edge, dark here.
  assert.equal(lampDark(light, [50, -1000, 50, 20], mask, room, 10, 1), true)
})

test('a ball takes a lamp beside its wedge, so a lamp passing just beside the view is kept when balls are about', () => {
  // A narrow lamp passing under the mask: its wedge misses the mask's margins by under a unit with no ball.
  const light = { x: 0, y: 0, direction: 0, spread: 20 }, behind = [-50, -10, -50, 10]
  const mask = { x: 100, y: 60, w: 100, h: 40, width: 50, height: 20, zoom: .5 }, room = [100, 60, 200, 100]
  assert.equal(lampDark(light, behind, mask, room, 0, 1), true)
  // A ball of radius 10 is lit up to its radius outside the wedge and read from up to twice that off what is seen.
  assert.equal(lampDark(light, behind, mask, room, 10, 1), false)
})

test('matter in the air, which reads no mask, still takes the lamps judged dark', async () => {
  // A lamp judged dark has no mask layer, so only what ignores masks can tell it is gone: shadowless matter takes a
  // lamp's cone whatever stands between (fieldLight). Left out entirely, they would dim dust under Exit II's far lamps.
  const source = await readFile('src/games/jumping/world3d/gl3d.ts', 'utf8')
  assert.match(source, /if \(shadowless > \.5\) return 1\.;/)
  const lampLight = source.slice(source.indexOf('float lampLight('), source.indexOf('float strongestLamp('))
  assert.match(lampLight, /int count = shadowless > \.5 \? lampTotal : lampCount;/)
  assert.match(lampLight, /if \(i >= count\) break;/)
  assert.match(source, /\[\.\.\.plan\.lamps, \.\.\.plan\.unmasked\]/)
})

test('a surface seen beyond the mask reads its edge texel, so light reaching that texel is kept', () => {
  // A narrow lamp passing under the mask (x 100 to 200, y 60 to 100). What is seen of it ends at the mask: dark.
  const light = { x: 0, y: 0, direction: 0, spread: 20 }, behind = [-50, -10, -50, 10]
  const mask = { x: 100, y: 60, w: 100, h: 40, width: 50, height: 20, zoom: .5 }
  assert.equal(lampDark(light, behind, mask, [100, 60, 200, 100], 0, 1), true)
  // A solid nearer than the cut is seen below the mask, in the wedge: it reads the mask's bottom row, which the lamp lights.
  assert.equal(lampDark(light, behind, mask, [100, 0, 200, 100], 0, 1), false)
  // Unless rock between stops the light to that row as well.
  assert.equal(lampDark(light, [50, 10, 50, 1000], mask, [100, 0, 200, 100], 0, 1), true)
})
