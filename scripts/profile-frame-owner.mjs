// Which renderer drew each measured animation frame (stabilization item 7, docs/jumping-3d-stabilization.md).
// A renderer object on the page says only that the renderer could draw. Each renderer counts the frames it finished
// (World3DFrame.frames, WebGLWorldFrame.frames), so a frame is the 3D renderer's when 3D's count went up during it.
// scripts/profile-jumping-level.mjs counts every measured frame this way and refuses an episode measured as 3D in
// which any frame was not 3D's. tests/browser/jumpingWorld3d.dev.spec.mjs makes the same check in played scenes.

/**
 * Runs in the page, before the game (Playwright `addInitScript`): `window.perfDrawn` then counts whose frame each
 * animation frame was. Call `callback(time)` as each animation-frame callback starts, and `close()` once measuring ends.
 */
export function watchFrameOwners() {
  const read = () => ({ world3d: window.jumpingWorld3D?.frames ?? 0, today: window.jumpingWorldFrame?.frames ?? 0 })
  const watch = window.perfDrawn = {
    frames: 0, by3d: 0, byToday: 0, byNeither: 0,
    /** Why the 3D renderer left a frame, by reason, when the page has one. */
    declined: {},
    time: null, last: null,
    /** The counts alone, to send out of the page. */
    counts: () => ({ frames: watch.frames, by3d: watch.by3d, byToday: watch.byToday, byNeither: watch.byNeither, declined: { ...watch.declined } }),
    /** A callback of the animation frame at `time` is starting: the first one of a frame closes the frame before. */
    callback(time) {
      if (time === watch.time) return
      watch.close(); watch.time = time; watch.last = read()
    },
    /** The open frame is over: whose count went up during it? */
    close() {
      if (watch.time === null) return
      const now = read(), last = watch.last
      watch.time = null; watch.frames++
      if (now.world3d > last.world3d) { watch.by3d++; return }
      if (now.today > last.today) watch.byToday++; else watch.byNeither++
      const world3d = window.jumpingWorld3D
      if (world3d) { const reason = world3d.declined ?? 'not asked to draw'; watch.declined[reason] = (watch.declined[reason] ?? 0) + 1 }
    },
  }
}

/**
 * Why an episode's frames are not the renderer's it was measured as, or null when they are. `renderer` is the
 * profiler's: `3d`, or today's by any other name (`webgl`, `canvas`, none). Today's WebGL renderer may leave frames to
 * Canvas, so only the 3D renderer's share is judged: all of a 3D episode, none of any other.
 */
export function frameOwnerProblem(renderer, drawn) {
  if (!drawn?.frames) return 'No animation frame was counted, so nothing shows which renderer drew'
  if (renderer !== '3d') return drawn.by3d ? `The 3D renderer drew ${drawn.by3d} of ${drawn.frames} frames measured as ${renderer ?? 'webgl'}` : null
  if (drawn.by3d === drawn.frames) return null
  const reasons = Object.entries(drawn.declined).map(([reason, count]) => `${count} ${reason}`).join(', ')
  return `The 3D renderer drew ${drawn.by3d} of ${drawn.frames} measured frames (today's WebGL ${drawn.byToday}, neither ${drawn.byNeither}${reasons ? `; turned down: ${reasons}` : ''})`
}
