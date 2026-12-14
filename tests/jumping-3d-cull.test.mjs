import assert from 'node:assert/strict'
import test from 'node:test'
import { CULL_MARGIN, leftOutThrough, reachesCanvas } from '../src/games/jumping/world3d/cull3d.ts'
import { CUT_Z, WALL_Z, planeBounds, planeDevice } from '../src/games/jumping/world3d/space.ts'

// The 3D renderer's replay leaves out what can touch no pixel of the canvas (world3d/cull3d.ts).
const view = { x: 1000, y: 2000, zoom: 1.5, width: 1920, height: 1200 }
const plane = z => { const d = planeDevice(view, z); return { scale: d.a, e: d.e, f: d.f } }
const box = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 })

test('art is judged on its own plane: the wall and the cut each show what lies past the other\'s edge', () => {
  const cut = planeBounds(view, CUT_Z), wall = planeBounds(view, WALL_Z)
  // The wall, further back, sees past the cut to the left, right and below; the camera looks down on the room, so
  // above it is the cut that sees further.
  assert.ok(wall.x < cut.x && wall.x + wall.w > cut.x + cut.w && wall.y + wall.h > cut.y + cut.h && cut.y < wall.y)
  const left = box(wall.x + 2, cut.y + 100, cut.x - 4, cut.y + 200), right = box(cut.x + cut.w + 4, cut.y + 100, wall.x + wall.w - 2, cut.y + 200)
  const below = box(cut.x + 100, cut.y + cut.h + 4, cut.x + 200, wall.y + wall.h - 2)
  for (const b of [left, right, below]) {
    assert.equal(reachesCanvas(b, plane(WALL_Z), view), true, 'kept on the wall, where it is in view')
    assert.equal(reachesCanvas(b, plane(CUT_Z), view), false, 'left out at the cut, where it is not')
  }
  const above = box(cut.x + 100, cut.y + .5, cut.x + 200, wall.y - 2)
  assert.equal(reachesCanvas(above, plane(CUT_Z), view), true)
  assert.equal(reachesCanvas(above, plane(WALL_Z), view), false)
  // Wholly past the wall's edge: nowhere in view.
  assert.equal(reachesCanvas(box(wall.x - 50, cut.y + 100, wall.x - 5, cut.y + 150), plane(WALL_Z), view), false)
})

test('art touching the canvas, or within the margin of its edge, is kept; art further out is left out', () => {
  const p = plane(CUT_Z), toWorld = px => (px - p.e) / p.scale, toWorldY = py => (py - p.f) / p.scale
  const y0 = toWorldY(100), y1 = toWorldY(200)
  // Ending half a pixel inside the left edge, and within the margin outside it.
  assert.equal(reachesCanvas(box(toWorld(-40), y0, toWorld(.5), y1), p, view), true)
  assert.equal(reachesCanvas(box(toWorld(-40), y0, toWorld(-CULL_MARGIN + .25), y1), p, view), true)
  assert.equal(reachesCanvas(box(toWorld(-40), y0, toWorld(-CULL_MARGIN - .25), y1), p, view), false)
  // Beyond the right and bottom edges.
  assert.equal(reachesCanvas(box(toWorld(view.width + CULL_MARGIN - .25), y0, toWorld(view.width + 40), y1), p, view), true)
  assert.equal(reachesCanvas(box(toWorld(view.width + CULL_MARGIN + .25), y0, toWorld(view.width + 40), y1), p, view), false)
  assert.equal(reachesCanvas(box(toWorld(10), toWorldY(view.height + CULL_MARGIN + .25), toWorld(20), toWorldY(view.height + 40)), p, view), false)
  // Larger than the canvas on every side: kept.
  assert.equal(reachesCanvas(box(toWorld(-1e4), toWorldY(-1e4), toWorld(1e4), toWorldY(1e4)), p, view), true)
  // No plane: the camera's own transform.
  assert.equal(reachesCanvas(box(view.x - 10, view.y - 10, view.x + 1, view.y + 1), undefined, view), true)
  assert.equal(reachesCanvas(box(view.x - 10, view.y - 10, view.x - 2, view.y + 1), undefined, view), false)
})

/** The replay's walk (gl3d.ts passes): the passes it draws. */
function replay(passes, planes) {
  const drawn = []
  for (let i = 0; i < passes.length; i++) {
    const p = passes[i].plane, last = leftOutThrough(passes, i, p === undefined ? undefined : planes[p], view)
    if (last >= 0) { i = last; continue }
    drawn.push(i)
  }
  return drawn
}
const range = { first: 0, count: 3 }
const seen = box(view.x + 10, view.y + 10, view.x + 50, view.y + 50), unseen = box(view.x - 500, view.y - 500, view.x - 400, view.y - 400)

test('an off-canvas clip is left out with all it holds and its unclip; an on-canvas one is kept whole', () => {
  const passes = [
    { kind: 'direct', draw: range, depth: 0, texture: -1, light: null, box: seen },
    { kind: 'clip', wind: range, cover: range, evenOdd: false, depth: 0, box: unseen, end: 6 },
    // Inside it, even art whose own box is in view draws nowhere: the clip marked no sample on the canvas.
    { kind: 'direct', draw: range, depth: 1, texture: -1, light: null, box: seen },
    { kind: 'clip', wind: range, cover: range, evenOdd: false, depth: 1, box: seen, end: 5 },
    { kind: 'mesh', name: 'structure', depth: 2 },
    { kind: 'unclip', cover: range, depth: 1, box: seen },
    { kind: 'unclip', cover: range, depth: 0, box: unseen },
    { kind: 'stencil-fill', wind: range, cover: range, evenOdd: false, depth: 0, texture: -1, light: null, box: unseen },
    { kind: 'clip', wind: range, cover: range, evenOdd: false, depth: 0, box: seen, end: 11 },
    { kind: 'thin-max', draw: range, cover: range, color: [0, 0, 0, 1], depth: 1, light: null, box: unseen },
    { kind: 'effect', name: 'glow', depth: 1 },
    // An unclip is never left out on its own box: here the clip it ends was drawn.
    { kind: 'unclip', cover: range, depth: 0, box: unseen },
    { kind: 'scene', name: 'terrain', depth: 0 },
  ]
  assert.deepEqual(replay(passes, []), [0, 8, 10, 11, 12])
})

/** A seeded generator. */
function random(seed) { return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32 }

test('the replay keeps the stencil balanced: every clip it draws is unclipped, no unclip without its clip, in seeded pass lists', () => {
  const planes = [plane(CUT_Z), plane(WALL_Z)]
  let clipsLeftOut = 0, drawnInside = 0
  for (let seed = 1; seed <= 300; seed++) {
    const r = random(seed), passes = [], open = []
    const anyBox = () => r() < .5 ? seen : unseen
    for (let n = 0; n < 60; n++) {
      const pick = r(), planeIndex = r() < .3 ? undefined : r() < .5 ? 0 : 1, depth = open.length
      if (pick < .15 && open.length < 6) { open.push(passes.length); passes.push({ kind: 'clip', wind: range, cover: range, evenOdd: false, depth, box: anyBox(), end: Infinity, plane: planeIndex }) }
      else if (pick < .3 && open.length) { const at = open.pop(); passes[at].end = passes.length; passes.push({ kind: 'unclip', cover: range, depth: open.length, box: passes[at].box, plane: r() < .5 ? planeIndex : passes[at].plane }) }
      else if (pick < .4) passes.push({ kind: 'mesh', name: 'structure', depth })
      else passes.push({ kind: r() < .5 ? 'direct' : 'stencil-fill', draw: range, wind: range, cover: range, evenOdd: false, depth, texture: -1, light: null, box: anyBox(), plane: planeIndex })
    }
    while (open.length) passes[open.pop()].end = passes.length
    const drawn = new Set(replay(passes, planes))
    // What each drawn pass's clips are: those open around it.
    const stack = []
    for (let i = 0; i < passes.length; i++) {
      const pass = passes[i]
      if (pass.kind === 'clip') {
        const outer = stack.every(c => drawn.has(c)), reaches = reachesCanvas(pass.box, pass.plane === undefined ? undefined : planes[pass.plane], view)
        // A clip is drawn exactly when every clip around it was and it reaches the canvas.
        assert.equal(drawn.has(i), outer && reaches, `seed ${seed}: clip ${i}`)
        if (outer && !reaches) clipsLeftOut++
        if (pass.end < passes.length) assert.equal(drawn.has(pass.end), drawn.has(i), `seed ${seed}: unclip ${pass.end} goes with clip ${i}`)
        stack.push(i)
      } else if (pass.kind === 'unclip') stack.pop()
      else {
        const inside = stack.every(c => drawn.has(c))
        const own = pass.kind === 'mesh' || reachesCanvas(pass.box, pass.plane === undefined ? undefined : planes[pass.plane], view)
        assert.equal(drawn.has(i), inside && own, `seed ${seed}: pass ${i}`)
        if (inside && own && stack.length) drawnInside++
      }
    }
  }
  assert.ok(clipsLeftOut > 100 && drawnInside > 100, `${clipsLeftOut} clips left out, ${drawnInside} passes drawn inside clips`)
})
