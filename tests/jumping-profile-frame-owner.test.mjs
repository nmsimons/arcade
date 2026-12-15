import test from 'node:test'
import assert from 'node:assert/strict'
import { frameOwnerProblem, watchFrameOwners } from '../scripts/profile-frame-owner.mjs'

// Stabilization item 7: the profiler's proof of which renderer drew each measured frame. The watch runs in the
// page; here it runs against a stand-in for the page's two renderers, whose `frames` counts are all it reads.

/** A page with the renderers given, measured over `frames`: each names who draws (`3d`, `today`, or neither) and how many callbacks the frame has. */
function measure(page, frames) {
  const before = globalThis.window
  globalThis.window = page
  try {
    watchFrameOwners()
    let time = 1000
    for (const { by, callbacks = 1, declined } of frames) {
      time += 16.7
      for (let i = 0; i < callbacks; i++) {
        page.perfDrawn.callback(time)
        // The game's tick is one of the frame's callbacks: it draws once.
        if (i === 0) {
          if (by === '3d') { page.jumpingWorld3D.frames++; page.jumpingWorld3D.declined = null }
          else if (page.jumpingWorld3D) page.jumpingWorld3D.declined = declined ?? null
          if (by === 'today') page.jumpingWorldFrame.frames++
        }
      }
    }
    page.perfDrawn.close()
    return page.perfDrawn.counts()
  } finally { globalThis.window = before }
}
const renderers = () => ({ jumpingWorld3D: { frames: 40, declined: null }, jumpingWorldFrame: { frames: 7 } })

test('every measured frame the 3D renderer finished counts as its own, however many callbacks a frame has', () => {
  const drawn = measure(renderers(), [{ by: '3d' }, { by: '3d', callbacks: 3 }, { by: '3d' }, { by: '3d', callbacks: 2 }])
  assert.deepEqual(drawn, { frames: 4, by3d: 4, byToday: 0, byNeither: 0, declined: {} })
  assert.equal(frameOwnerProblem('3d', drawn), null)
})

test('a 3D episode with a frame handed to today\'s renderer is refused, and says how many and why', () => {
  const reason = 'graphics failed: 3D frame target is incomplete.'
  const drawn = measure(renderers(), [{ by: '3d' }, { by: 'today', declined: reason }, { by: 'today', declined: reason }, { by: undefined, declined: 'WebGL unavailable' }, { by: '3d' }])
  assert.deepEqual(drawn, { frames: 5, by3d: 2, byToday: 2, byNeither: 1, declined: { [reason]: 2, 'WebGL unavailable': 1 } })
  assert.equal(frameOwnerProblem('3d', drawn),
    `The 3D renderer drew 2 of 5 measured frames (today's WebGL 2, neither 1; turned down: 2 ${reason}, 1 WebGL unavailable)`)
})

test('a renderer object that never draws is not taken for a renderer that drew', () => {
  // The switch to today's renderer (V in the comparison): 3D is on the page, is not asked, and turns nothing down.
  const drawn = measure(renderers(), [{ by: 'today' }, { by: 'today' }])
  assert.deepEqual(drawn, { frames: 2, by3d: 0, byToday: 2, byNeither: 0, declined: { 'not asked to draw': 2 } })
  assert.match(frameOwnerProblem('3d', drawn), /drew 0 of 2 measured frames/)
})

test('an episode measured as today\'s renderer passes with no 3D frame, on WebGL or Canvas, and is refused with one', () => {
  const todays = measure({ jumpingWorldFrame: { frames: 0 } }, [{ by: 'today' }, { by: undefined }, { by: 'today' }])
  assert.deepEqual(todays, { frames: 3, by3d: 0, byToday: 2, byNeither: 1, declined: {} })
  assert.equal(frameOwnerProblem('webgl', todays), null)
  assert.equal(frameOwnerProblem('canvas', measure({}, [{ by: undefined }, { by: undefined }])), null)
  assert.equal(frameOwnerProblem(null, measure(renderers(), [{ by: '3d' }, { by: 'today' }])), 'The 3D renderer drew 1 of 2 frames measured as webgl')
})

test('an episode with no counted frame proves nothing and is refused', () => {
  assert.match(frameOwnerProblem('3d', measure(renderers(), [])), /No animation frame was counted/)
  assert.match(frameOwnerProblem('3d', undefined), /No animation frame was counted/)
})
