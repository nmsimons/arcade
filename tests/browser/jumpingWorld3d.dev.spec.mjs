import { test, expect } from '@playwright/test'
import { finishJumpingEntrance, openLevelLink, useLevelFixtures } from './helpers/jumpingLevels.mjs'
import { readBuiltinLevel } from '../helpers/jumping-builtin-levels.mjs'
import { installAthleteHeadObserver } from './helpers/athleteHead.mjs'

// Stabilization item 7 (docs/jumping-3d-stabilization.md): proof that the 3D renderer is the one drawing. A renderer
// object on the page, or the comparison bar reading "3D", says only that 3D could draw. Here each scene is played with
// normal controls on a paused clock, one animation frame at a time, and after every frame the 3D renderer's own count
// of frames it finished (World3DFrame.frames) must have gone up by exactly one, with no frame turned down and none
// drawn by today's renderer. The level opens with `?renderer=3d`, the development comparison, which plays in its own
// preview save (world3d/compare.ts PREVIEW_SAVE).
//
// The 3D renderer needs hardware WebGL, so these run on the GPU only:
//   JUMPING_WEBGL=1 npm run test:browser -- --project=development-webgl jumpingWorld3d.dev.spec.mjs
// Elsewhere each 3D test reports itself skipped, and says why. The last two tests keep the ordinary paths honest:
// today's WebGL renderer and Canvas, asked for by name, still draw every frame.

const LEVEL = {
  boxes: '06b6058e-4448-4c6a-81a2-e936a70fda0a', escapade: 'ab914f1b-985f-4992-9e03-44506d00cb33', ladders: 'd5e4ea37-a26f-46b9-8c84-d2b36840368b',
  buoyancy: '7fdfaebe-18c3-431e-b9f4-3faba6b18cfe', lockOut: '243237ee-296d-40f6-abd4-950eee0bbffc', exitII: 'b42dcd81-427a-4c2b-9c9b-a231874bef5b',
}
const NEEDS_GPU = 'Not checked here: the 3D renderer needs hardware WebGL (JUMPING_WEBGL=1, project development-webgl)'
const PREVIEW = 'arcade.player.lab-3d-preview.'

test.beforeEach(async ({ page }, info) => {
  // The address names the renderer, whatever the project's saved setting: the Canvas project would only repeat these.
  test.skip(info.project.name.endsWith('edge-canvas'), 'Runs in the WebGL project: the address names the renderer here')
  // Each WebGL frame is also copied to the game's 2D canvas, where a test can read its pixels (debugFrames.ts).
  await page.addInitScript(() => { try { localStorage.setItem('jumping:debug-frames', '1') } catch { /* Counted without pixels. */ } })
})

/** Opens `level` as the only course, drawn by `renderer`, on a paused clock, with the entrance over. */
async function open(page, level, renderer = '3d') {
  const watch = { errors: [], said: [] }
  page.on('pageerror', error => watch.errors.push(error.message))
  page.on('console', message => { if (/3D renderer|WebGL renderer/.test(message.text())) watch.said.push(message.text()) })
  await useLevelFixtures(page, [level])
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await openLevelLink(page, { query: `?renderer=${renderer}&motionDebug=1`, pauseAt: new Date('2026-01-01T01:00:00Z') })
  await finishJumpingEntrance(page)
  return watch
}

/** What the last animation frame left: each renderer's count of frames it finished, and what the game reports of play. */
const sample = page => page.evaluate(() => {
  const w = window.jumpingWorld3D, today = window.jumpingWorldFrame, text = selector => document.querySelector(selector)?.textContent ?? ''
  return { drawn: w?.frames ?? 0, declined: w?.declined ?? null, today: today?.frames ?? 0, todayDeclined: today?.declined ?? null,
    shown: document.querySelector('.jumping-webgl-canvas')?.style.visibility ?? '', state: text('.jumping-state'), grade: text('.jumping-grade-status'),
    clock: text('[data-testid="level-time"]'), ending: text('[role="status"][aria-label="Bus departure"]') }
})
/** Where the robot is, from the game's motion diagnostics (`?motionDebug=1`). */
const where = page => page.evaluate(() => { const last = window.jumpingMotion.read().recent.at(-1); return last ? { x: last.x, y: last.y } : null })
/** The frame on the game's canvas: how many of its pixels are not black, and a hash of them all. */
const picture = page => page.evaluate(() => {
  const canvas = document.querySelector('.jumping-game > canvas[role="img"]'), probe = document.createElement('canvas')
  probe.width = canvas.width; probe.height = canvas.height
  const ctx = probe.getContext('2d', { willReadFrequently: true }); ctx.drawImage(canvas, 0, 0)
  const data = ctx.getImageData(0, 0, probe.width, probe.height).data
  let lit = 0, hash = 2166136261
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] + data[i + 1] + data[i + 2] > 30) lit++
    hash = Math.imul(hash ^ data[i], 16777619); hash = Math.imul(hash ^ data[i + 1], 16777619); hash = Math.imul(hash ^ data[i + 2], 16777619)
  }
  return { pixels: data.length / 4, lit, hash: hash >>> 0 }
})

/**
 * Plays up to `frames` animation frames with `keys` held, one 16 ms frame at a time, adding each frame's sample to
 * `steps`. Stops early once `until` holds for a frame, and returns whether it did.
 */
async function play(page, steps, frames, keys = [], until) {
  for (const key of keys) await page.keyboard.down(key)
  let met = false
  for (let i = 0; i < frames && !met; i++) {
    await page.clock.runFor(16)
    const step = await sample(page)
    steps.push(step)
    met = !!(await until?.(step, i))
  }
  for (const key of keys) await page.keyboard.up(key)
  return met
}

/** Every frame after `from` was the 3D renderer's: its count went up by one each frame, none turned down, none today's. */
function expectEveryFrame3d(from, steps) {
  let drawn = from.drawn
  for (const [i, step] of steps.entries()) {
    const at = `frame ${i + 1} of ${steps.length} (${step.state || step.ending})`
    expect(step.declined, at).toBe(null)
    expect(step.drawn, at).toBe(++drawn)
    expect(step.today, at).toBe(from.today)
    expect(step.shown, at).toBe('visible')
  }
}
/** Nothing went wrong on the way: no page error, and neither renderer said it handed a frame on or left art out. */
function expectNothingSaid(watch) {
  expect(watch.errors).toEqual([])
  expect(watch.said.filter(text => /today's renderer draws|Canvas draws|left out|context lost/.test(text))).toEqual([])
}
const states = steps => [...new Set(steps.map(step => step.state).filter(Boolean))]
const evidence = (name, body) => test.info().attach(name, { body: JSON.stringify(body, null, 1), contentType: 'application/json' })

/** Opens `level` in 3D, or skips the test where 3D cannot run; returns the watch and the first sample. */
async function open3d(page, level) {
  const watch = await open(page, level)
  test.skip(!await page.evaluate(() => !!window.jumpingWorld3D), NEEDS_GPU)
  return { watch, start: await sample(page) }
}

test('Boxes: catching a crate\'s edge, climbing onto it and pushing it along are 3D frames, every one', async ({ page }) => {
  test.setTimeout(180_000)
  const { watch, start } = await open3d(page, readBuiltinLevel(LEVEL.boxes))
  const steps = []
  // Off the entrance ledge to the left: the robot catches the edge of the tall crate below.
  expect(await play(page, steps, 150, ['ArrowLeft'], step => step.state === 'Hanging'), states(steps).join()).toBe(true)
  // Up: the ledge climb, onto the crate's top.
  expect(await play(page, steps, 60, ['ArrowUp'], step => step.state === 'Climbing'), states(steps).join()).toBe(true)
  expect(await play(page, steps, 150, ['ArrowUp'], step => step.state === 'Ready'), states(steps).join()).toBe(true)
  const onCrate = await where(page)
  // Down its right side to the floor, and back: the crate is pushed along.
  await play(page, steps, 45, ['ArrowRight'])
  const pushing = []
  await play(page, pushing, 200, ['ArrowLeft'])
  steps.push(...pushing)
  const end = await where(page), shown = await picture(page)
  await page.screenshot({ path: test.info().outputPath('boxes-3d.png') })
  await evidence('boxes', { start, end: steps.at(-1), frames: steps.length, states: states(steps), onCrate, endAt: end, shown, said: watch.said })
  expectEveryFrame3d(start, steps)
  expectNothingSaid(watch)
  // On the crate's top (200 tall, on the floor at 880), then pushing it left past where its right side stood (1120).
  expect(onCrate.y).toBeCloseTo(680, 0)
  expect(states(pushing)).toContain('Pushing')
  expect(end.x).toBeLessThan(1110)
  expect(shown.lit).toBeGreaterThan(shown.pixels * .2)
})

test('Escapade at night: standing on a floor switch and dropping through the gate it opens are 3D frames, every one', async ({ page }) => {
  test.setTimeout(240_000)
  const level = readBuiltinLevel(LEVEL.escapade)
  expect(level.lighting.nightMode).toBe(true)
  const { watch, start } = await open3d(page, level)
  const steps = []
  // Right from the entrance, stopping on the switch "Roof 1" (820 to 860): let go at 800 and the robot coasts onto it.
  expect(await play(page, steps, 120, ['ArrowRight'], async () => (await where(page))?.x >= 800)).toBe(true)
  // The switch opens the gate in the floor ahead (900 to 980).
  await play(page, steps, 80)
  const onSwitch = await where(page), lamps = await picture(page)
  // On again: with the gate open the robot drops through it and catches its far edge. Unswitched, the floor is whole.
  const after = []
  await play(page, after, 130, ['ArrowRight'])
  steps.push(...after)
  const end = await where(page)
  await page.screenshot({ path: test.info().outputPath('escapade-3d.png') })
  await evidence('escapade', { start, end: steps.at(-1), frames: steps.length, states: states(steps), onSwitch, endAt: end, lamps, said: watch.said })
  expectEveryFrame3d(start, steps)
  expectNothingSaid(watch)
  expect(onSwitch.x).toBeGreaterThan(820)
  expect(onSwitch.x).toBeLessThan(860)
  expect(states(after)).toContain('Falling')
  expect(end.y).toBeGreaterThan(2400)
  // A night room's lamps light it: the frame is a picture, not a cleared canvas.
  expect(lamps.lit).toBeGreaterThan(1000)
})

test('ladder stops: down a ladder and up it again, stopping on the way, are 3D frames, every one', async ({ page }) => {
  test.setTimeout(180_000)
  const { watch, start } = await open3d(page, readBuiltinLevel(LEVEL.ladders))
  const steps = []
  // To the ladder's head beside the entrance, down it with a stop, on down, a stop, up with a stop, and off its top.
  await play(page, steps, 8, ['ArrowRight']); await play(page, steps, 20)
  for (const [frames, key] of [[50, 'ArrowDown'], [40], [30, 'ArrowDown'], [40], [40, 'ArrowUp'], [40], [90, 'ArrowUp'], [30]])
    await play(page, steps, frames, key ? [key] : [])
  const end = await where(page), shown = await picture(page)
  await page.screenshot({ path: test.info().outputPath('ladder-3d.png') })
  await evidence('ladder', { start, end: steps.at(-1), frames: steps.length, states: states(steps), endAt: end, shown, said: watch.said })
  expectEveryFrame3d(start, steps)
  expectNothingSaid(watch)
  for (const state of ['Ladder · descending', 'Ladder · holding', 'Ladder · ascending']) expect(states(steps)).toContain(state)
  // Back on the platform the ladder hangs from.
  expect(steps.at(-1).state).toBe('Ready')
  expect(end.y).toBeCloseTo(425, 0)
  expect(shown.lit).toBeGreaterThan(shown.pixels * .2)
})

test('water: dropping into a pool among floating and sunk balls, diving and surfacing are 3D frames, every one', async ({ page }) => {
  test.setTimeout(240_000)
  const { watch, start } = await open3d(page, readBuiltinLevel(LEVEL.buoyancy))
  const steps = []
  // Right off the bank: the robot catches the island's edge over the pool, lets go, and is in the water.
  expect(await play(page, steps, 200, ['ArrowRight'], step => step.state === 'Hanging'), states(steps).join()).toBe(true)
  expect(await play(page, steps, 120, ['ArrowRight', 'ArrowDown'], step => /Swimming|Diving|Floating/.test(step.state)), states(steps).join()).toBe(true)
  // Under, towards the heavy ball on the pool's floor, and up again among the floating ones.
  await play(page, steps, 90, ['ArrowRight', 'ArrowDown'])
  const under = await where(page)
  await page.screenshot({ path: test.info().outputPath('water-under-3d.png') })
  await play(page, steps, 100, ['ArrowRight', 'ArrowUp'])
  const end = await where(page), shown = await picture(page)
  await page.screenshot({ path: test.info().outputPath('water-3d.png') })
  await evidence('water', { start, end: steps.at(-1), frames: steps.length, states: states(steps), under, endAt: end, shown, said: watch.said })
  expectEveryFrame3d(start, steps)
  expectNothingSaid(watch)
  expect(states(steps)).toContain('Diving')
  expect(states(steps).some(state => /^Swimming/.test(state))).toBe(true)
  // Below the surface (about 1050) at the dive's end, and back near it.
  expect(under.y).toBeGreaterThan(1100)
  expect(end.y).toBeLessThan(under.y)
  expect(shown.lit).toBeGreaterThan(shown.pixels * .2)
})

test('power loss: a night room whose time runs out powers down in 3D frames, every one', async ({ page }) => {
  test.setTimeout(180_000)
  // Lock Out, with four seconds on its clock in place of 45.
  const level = { ...readBuiltinLevel(LEVEL.lockOut), times: { a: 1, b: 2, c: 3, d: 4 } }
  expect(level.lighting.nightMode).toBe(true)
  const { watch, start } = await open3d(page, level)
  const powered = [], after = []
  await play(page, powered, 100, ['ArrowRight'])
  const lit = await picture(page)
  await play(page, powered, 100, ['ArrowLeft'])
  // The fourth second passes here: the run fails and the room powers down.
  await play(page, after, 60, ['ArrowRight'])
  await play(page, after, 240, ['ArrowLeft'])
  const dark = await picture(page)
  await page.screenshot({ path: test.info().outputPath('power-loss-3d.png') })
  await evidence('power loss', { start, end: after.at(-1), frames: powered.length + after.length, states: states([...powered, ...after]), lit, dark, said: watch.said })
  expectEveryFrame3d(start, [...powered, ...after])
  expectNothingSaid(watch)
  expect(powered.every(step => !/Grade F/.test(step.grade))).toBe(true)
  expect(after.at(-1).grade).toMatch(/Grade F/)
  // Power makes the difference to the picture: the lamps are out.
  expect(lit.lit).toBeGreaterThan(1000)
  expect(dark.hash).not.toBe(lit.hash)
  expect(dark.lit).toBeLessThan(lit.lit)
})

test('a held frame: 3D redraws it, today\'s renderer takes it over on V and gives it back, and play goes on in 3D', async ({ page }) => {
  test.setTimeout(180_000)
  const { watch, start } = await open3d(page, readBuiltinLevel(LEVEL.lockOut))
  const before = [], held = [], todays = [], back = [], resumed = []
  await play(page, before, 40, ['ArrowRight'])
  // P holds the frame: the run stops, and 3D goes on drawing the frame it stopped at.
  await page.keyboard.press('p')
  await play(page, held, 20)
  const heldPicture = await picture(page)
  // V: today's renderer draws the held frame (once at the switch, then each animation frame), and 3D draws none.
  await page.keyboard.press('v')
  const switched = await sample(page)
  await play(page, todays, 20)
  const todaysPicture = await picture(page)
  // V again: 3D has the frame back.
  await page.keyboard.press('v')
  const returned = await sample(page)
  await play(page, back, 20)
  const backPicture = await picture(page)
  // P lets the run go on.
  await page.keyboard.press('p')
  await play(page, resumed, 40, ['ArrowRight'])
  await page.screenshot({ path: test.info().outputPath('held-frame-3d.png') })
  await evidence('held frame', { start, held: held.at(-1), switched, todays: todays.at(-1), returned, back: back.at(-1), resumed: resumed.at(-1),
    heldPicture, todaysPicture, backPicture, said: watch.said })
  expectEveryFrame3d(start, [...before, ...held])
  // Held: the clock stands still.
  expect(new Set(held.slice(6).map(step => step.clock)).size).toBe(1)
  // Today's renderer: its own count goes up a frame at a time, and 3D's stays where the switch left it.
  expect(switched.today).toBe(start.today + 1)
  let today = switched.today
  for (const [i, step] of todays.entries()) {
    expect(step.today, `today's frame ${i + 1}`).toBe(++today)
    expect(step.todayDeclined, `today's frame ${i + 1}`).toBe(null)
    expect(step.drawn, `today's frame ${i + 1}`).toBe(switched.drawn)
    expect(step.shown).toBe('visible')
  }
  // Back: one 3D frame at the switch, then every frame, and none of today's.
  expect(returned.drawn).toBe(switched.drawn + 1)
  expectEveryFrame3d(returned, [...back, ...resumed])
  expectNothingSaid(watch)
  // The held frame is the same picture before and after today's renderer had it; today's is a picture too.
  expect(backPicture.hash).toBe(heldPicture.hash)
  expect(todaysPicture.lit).toBeGreaterThan(1000)
  expect(heldPicture.lit).toBeGreaterThan(1000)
  // And the run went on: the clock moved once P let it go.
  expect(resumed.at(-1).clock).not.toBe(held.at(-1).clock)
})

test('the bus departure: boarding at Exit II and the whole ride away are 3D frames, every one, in the preview save', async ({ page }) => {
  test.setTimeout(420_000)
  // Exit II, entered a short walk from its bus stop.
  const level = { ...readBuiltinLevel(LEVEL.exitII), entrance: { x: 19720, y: 2320 } }
  const { watch, start } = await open3d(page, level)
  const approach = [], ride = []
  expect(await play(page, approach, 500, ['ArrowRight', 'ArrowUp'], step => !!step.ending)).toBe(true)
  // The robot walked aboard itself, so the ending joins its 16.3 s timeline as the doors have closed (busEnding.ts
  // BUS_DEPARTURE_START_SECONDS, 6.2 s) and plays itself from there to the result screen.
  const complete = page.getByRole('dialog', { name: 'Level complete', exact: true })
  const shots = { 'Settling into the back seat': 'bus-aboard-3d.png', 'Riding away': 'bus-riding-3d.png', 'On your way': 'bus-gone-3d.png' }
  const reached = await play(page, ride, 1300, [], async (step, i) => {
    const shot = shots[step.ending]
    if (shot) { delete shots[step.ending]; await page.screenshot({ path: test.info().outputPath(shot) }) }
    return i % 20 === 19 && await complete.isVisible()
  })
  const saves = await page.evaluate(({ preview, id }) => ({
    preview: JSON.parse(localStorage.getItem(`${preview}arcade.jumping.completed.v1`) ?? '{}')[id] ?? null,
    own: localStorage.getItem('arcade.jumping.completed.v1'),
  }), { preview: PREVIEW, id: level.id })
  const phases = [...new Set([...approach, ...ride].map(step => step.ending).filter(Boolean))]
  await evidence('bus', { start, boarded: approach.at(-1), end: ride.at(-1), approachFrames: approach.length, rideFrames: ride.length, phases, saves, said: watch.said })
  expect(reached).toBe(true)
  expectEveryFrame3d(start, [...approach, ...ride])
  expectNothingSaid(watch)
  expect(phases).toEqual(['Settling into the back seat', 'Riding away', 'On your way'])
  // The whole ride was drawn: 10.1 s of it at 16 ms a frame, counted to within the 20 frames between looks for the result.
  expect(ride.length).toBeGreaterThan(610)
  expect(ride.length).toBeLessThan(670)
  // The comparison's own save has the completion; the owner's save was never written.
  expect(saves).toEqual({ preview: true, own: null })
})

test('3D frames report the camera and the robot on the game\'s canvas, where the other specs\' probes look', async ({ page }) => {
  test.setTimeout(180_000)
  // What jumpingTouch, jumpingCamera, jumpingMantle and the other probing specs listen for (debugFrames.ts,
  // helpers/athleteHead.mjs). The 3D renderer records on a plain size, not a canvas, and once reported on that: every
  // such probe saw nothing wherever 3D drew (56 failures in the production WebGL project, 4 in iPhone WebKit).
  await installAthleteHeadObserver(page)
  await page.addInitScript(() => {
    window.reported = { walls: 0, heads: 0, camera: null, player: null }
    window.addEventListener('jumping-wall', ({ detail: { canvas, transform } }) => {
      if (!(canvas instanceof HTMLCanvasElement) || !canvas.matches('.jumping-game > canvas[role="img"]')) return
      window.reported.walls++; window.reported.camera = transform
    })
    window.addEventListener('jumping-athlete-head', ({ detail: { body } }) => {
      const camera = window.reported.camera
      if (!camera) return
      window.reported.heads++; window.reported.player = { x: (body.e - camera.e) / camera.a, y: (body.f - camera.f) / camera.d }
    })
  })
  const { watch, start } = await open3d(page, readBuiltinLevel(LEVEL.lockOut))
  const read = () => page.evaluate(() => ({ walls: window.reported.walls, heads: window.reported.heads, player: window.reported.player }))
  const before = await read(), from = await where(page), steps = []
  await play(page, steps, 40, ['ArrowRight'])
  const after = await read(), to = await where(page)
  await evidence('reports', { start, end: steps.at(-1), before, after, from, to, said: watch.said })
  expectEveryFrame3d(start, steps)
  expectNothingSaid(watch)
  // One wall, so one camera, a frame; the robot's head each frame; and the robot where the simulation has it.
  expect(after.walls - before.walls).toBe(40)
  expect(after.heads - before.heads).toBeGreaterThanOrEqual(40)
  expect(Math.abs(before.player.x - from.x)).toBeLessThan(2)
  expect(Math.abs(after.player.x - to.x)).toBeLessThan(2)
  expect(Math.abs(after.player.y - to.y)).toBeLessThan(2)
  expect(to.x - from.x).toBeGreaterThan(100)
})
test('asked for by name, today\'s WebGL renderer draws every frame and the 3D renderer is not started', async ({ page }) => {
  test.setTimeout(180_000)
  const watch = await open(page, readBuiltinLevel(LEVEL.lockOut), 'webgl')
  test.skip(!await page.evaluate(() => !!window.jumpingWorldFrame), 'Not checked here: today\'s WebGL renderer needs hardware WebGL (JUMPING_WEBGL=1)')
  const start = await sample(page), steps = []
  await play(page, steps, 60, ['ArrowRight'])
  const shown = await picture(page)
  await evidence('webgl', { start, end: steps.at(-1), shown, said: watch.said })
  expect(await page.evaluate(() => 'jumpingWorld3D' in window)).toBe(false)
  let today = start.today
  for (const [i, step] of steps.entries()) {
    expect(step.todayDeclined, `frame ${i + 1}`).toBe(null)
    expect(step.today, `frame ${i + 1}`).toBe(++today)
    expect(step.shown, `frame ${i + 1}`).toBe('visible')
  }
  expectNothingSaid(watch)
  expect(shown.lit).toBeGreaterThan(1000)
})

test('asked for by name, Canvas draws the frame and no WebGL renderer is started', async ({ page }) => {
  test.setTimeout(180_000)
  const watch = await open(page, readBuiltinLevel(LEVEL.lockOut), 'canvas')
  const first = await picture(page), steps = []
  await play(page, steps, 30, ['ArrowRight'])
  const later = await picture(page)
  await evidence('canvas', { first, later, end: steps.at(-1), said: watch.said })
  expect(await page.evaluate(() => 'jumpingWorld3D' in window || 'jumpingWorldFrame' in window || !!document.querySelector('.jumping-webgl-canvas'))).toBe(false)
  expect(watch.errors).toEqual([])
  // A picture, and one that follows play.
  expect(first.lit).toBeGreaterThan(1000)
  expect(later.hash).not.toBe(first.hash)
  expect(steps.at(-1).state).toBe('Running')
})
