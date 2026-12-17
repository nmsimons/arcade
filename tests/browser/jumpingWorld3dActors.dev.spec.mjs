import { expect, test } from '@playwright/test'

test('doors and pods keep the lit shells, and a figure shadow cannot cover another figure or gun', async ({ page }) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async () => {
    const load = name => import('/src/games/jumping/' + name + '.ts')
    const { WorldRenderer } = await load('worldRenderer'), { LightingRenderer } = await load('lightingRender')
    const { lightingForLevel } = await load('lightingDefinition'), { parseLevel, blankTrial } = await load('level')
    const { createRun } = await load('challenge'), { createActiveRun } = await import('/tests/helpers/jumping-active-run.mjs')
    const { switchCastOnThings } = await load('world3d/compare'), { Gl3D } = await load('world3d/gl3d')
    const width = 800, height = 400, zoom = 3.5
    const canvas = () => Object.assign(document.createElement('canvas'), { width, height })
    const c = document.body.appendChild(canvas()), probe = canvas().getContext('2d', { willReadFrequently: true })
    const renderer = new WorldRenderer(new LightingRenderer(), c, 'software')
    if (!renderer.world3d) { renderer.dispose(); c.remove(); return null }
    let actors
    const render = Gl3D.prototype.render
    Gl3D.prototype.render = function (plan, ...args) {
      actors = Array.from(plan.meshes.values()).flatMap(m => m.android ? [m.android] : [])
      return render.call(this, plan, ...args)
    }
    function draw(run, x, y) {
      const view = { width, height, x: x - width / zoom / 2, y: y - (height - 30) / zoom, zoom }
      const stats = renderer.render(c.getContext('2d'), run, lightingForLevel(run.level), view, 1 / 60)
      if (stats.renderer !== '3d') throw Error('3D renderer fell back during a transition')
      return actors.map(a => ({ bot: a.bot, z: a.head[2], opacity: a.opacity }))
    }
    try {
      const raw = { ...blankTrial(), version: 2, entrance: { x: 800, y: 600 }, platforms: [{ x: 0, y: 600, w: 1800, h: 250 }],
        robots: [{ kind: 'repulsor', x: 870, y: 600, left: 500, right: 1100 }],
        lighting: { ambient: 0, nightMode: true, lights: [{ id: 'lamp', x: 608, y: 449, direction: 31, spread: 100, power: 'always' }] } }
      const doors = createRun(parseLevel(raw))
      doors.entrance.elapsed = doors.robots[0].entrance.elapsed = .175
      const opening = draw(doors, 835, 600)
      const pods = createRun(parseLevel({ ...raw, entrance: { ...raw.entrance, kind: 'charging-bay' },
        robots: [{ ...raw.robots[0], x: 930, chargingBay: true }] }))
      const asleep = draw(pods, 865, 600)
      pods.entrance.elapsed = pods.robots[0].awakening.elapsed = 3.2
      const emerging = draw(pods, 865, 600)
      // Only figures and sleeves are in this view. Toggling the projected
      // object shadow layer must leave their visible pixels alone.
      const run = createActiveRun(parseLevel({ ...raw, robots: [{ ...raw.robots[0], x: 833 }, { x: 964, y: 600, left: 870, right: 1100 }],
        props: [{ kind: 'box', gadget: 'emp', x: 921, y: 600, size: 40 }] }))
      run.player.heldTool = { kind: 'tractor', size: 40, angle: 0, aiming: true, blocked: false }
      function pixels() {
        draw(run, 886, 600)
        probe.drawImage(c.nextElementSibling, 0, 0)
        return probe.getImageData(0, 0, width, height).data
      }
      const lit = pixels()
      switchCastOnThings()
      try {
        const bare = pixels()
        return { opening, asleep, emerging, changed: lit.reduce((n, v, i) => n + Number(Math.abs(v - bare[i]) > 2), 0) }
      } finally { switchCastOnThings() }
    } finally { Gl3D.prototype.render = render; renderer.dispose(); c.remove() }
  })
  test.skip(!result, 'WebGL 2 unavailable')
  for (const pair of [result.opening, result.asleep, result.emerging]) expect(pair.map(a => a.bot).sort()).toEqual([false, true])
  expect(result.opening.every(a => a.z > 70 && Math.abs(a.opacity - .5) < .001)).toBe(true)
  expect(result.asleep.every(a => a.z > 20)).toBe(true)
  expect(result.emerging.every(a => a.z < 20 && a.z > 0)).toBe(true)
  expect(result.changed).toBe(0)
})

test('solid terrain hides the retracted part of the first gate in Coins', async ({ page }) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async () => {
    const { WorldRenderer } = await import('/src/games/jumping/worldRenderer.ts')
    const { LightingRenderer } = await import('/src/games/jumping/lightingRender.ts')
    const { lightingForLevel } = await import('/src/games/jumping/lightingDefinition.ts')
    const { parseLevel } = await import('/src/games/jumping/level.ts')
    const { createActiveRun } = await import('/tests/helpers/jumping-active-run.mjs')
    const run = createActiveRun(parseLevel(await (await fetch('/levels/jumping/Coins.jump-level.json')).json()))
    const gate = run.mechanisms.find(m => m.definition.kind === 'gate' && m.x === 400)
    const view = { x: 275, y: 542, width: 360, height: 538, zoom: 1.36 }
    const canvas = () => Object.assign(document.createElement('canvas'), { width: view.width, height: view.height })
    const c = document.body.appendChild(canvas()), probe = canvas().getContext('2d', { willReadFrequently: true })
    const renderer = new WorldRenderer(new LightingRenderer(), c, 'software')
    try {
      if (!renderer.world3d) return null
      const frame = fraction => {
        gate.y = gate.definition.y - gate.definition.h * fraction
        if (renderer.render(c.getContext('2d'), run, lightingForLevel(run.level), view, 0).renderer !== '3d') throw Error('Expected a 3D frame')
        probe.drawImage(c.nextElementSibling, 0, 0)
        // Same column, above and below the opening. Only the exposed section moves.
        return [144, 292].map(y => probe.getImageData(176, y, 14, 88).data)
      }
      const closed = frame(0), half = frame(.5), open = frame(1)
      const changed = (a, b) => a.reduce((n, v, i) => n + Number(Math.abs(v - b[i]) > 1), 0)
      return { buried: changed(closed[0], half[0]) + changed(closed[0], open[0]), visible: changed(half[1], open[1]) }
    } finally { renderer.dispose(); c.remove() }
  })
  test.skip(!result, 'WebGL 2 unavailable')
  expect(result.buried).toBe(0)
  expect(result.visible).toBeGreaterThan(100)
})

test('collectibles stay behind every solid even when the androids are well behind the play plane', async ({ page }) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async () => {
    const { WorldRenderer } = await import('/src/games/jumping/worldRenderer.ts')
    const { LightingRenderer } = await import('/src/games/jumping/lightingRender.ts')
    const { lightingForLevel } = await import('/src/games/jumping/lightingDefinition.ts')
    const { parseLevel, blankTrial } = await import('/src/games/jumping/level.ts')
    const { createRun, stepRun } = await import('/src/games/jumping/challenge.ts')
    const { NEUTRAL_INPUT } = await import('/src/games/jumping/model.ts')
    const { framePassages } = await import('/src/games/jumping/world3d/passages3d.ts')
    const { project } = await import('/src/games/jumping/world3d/space.ts')
    const { width, height, zoom } = { width: 1120, height: 356, zoom: 3.2 }
    const view = { width, height, zoom, x: 500, y: 500 }
    const canvas = () => Object.assign(document.createElement('canvas'), { width, height })
    const c = document.body.appendChild(canvas()), probe = canvas().getContext('2d', { willReadFrequently: true })
    const renderer = new WorldRenderer(new LightingRenderer(), c, 'software')
    try {
      if (!renderer.world3d) return null
      const run = createRun(parseLevel({ ...blankTrial(), entrance: { x: 530, y: 600 }, platforms: [{ x: 0, y: 600, w: 1800, h: 200 }],
        robots: [{ kind: 'repulsor', x: 590, y: 600, left: 300, right: 730 }, { x: 660, y: 600, left: 500, right: 730 }],
        props: [{ x: 725, y: 600, kind: 'box', size: 40 }, { x: 773, y: 600, kind: 'ball', size: 40 },
          { x: 822, y: 600, kind: 'box', size: 40, gadget: 'tractor' }] }))
      // Both shells are opaque and still in their doorways. Target each helmet at
      // its projected location, and both the cab and a wheel on Shovebot.
      for (let i = 0; i < 44; i++) stepRun(run, NEUTRAL_INPUT)
      const steps = framePassages(run), r = run.robots[0]
      const head = (actor, step) => {
        const [x, y] = step.pose.head, k = actor.size ?? 1
        return project(view, actor.x + x * k * actor.facing, actor.y + y * k, step.z)
      }
      const points = [head(run.entrance.player, steps.player), head(r.entrance.player, steps.robot(r)),
        ...[[660, 575], [643, 591], [725, 580], [773, 580], [822, 596]].map(([x, y]) => project(view, x, y, 0))]
      function pixels() {
        if (renderer.render(c.getContext('2d'), run, lightingForLevel(run.level), view, 0).renderer !== '3d') throw Error('3D fallback')
        probe.drawImage(c.nextElementSibling, 0, 0)
        return probe.getImageData(0, 0, width, height).data
      }
      const bare = pixels(), failures = []
      for (const kind of ['coin', 'stopwatch', 'fast-stopwatch', 'time-bonus', 'time-penalty', 'emp']) {
        run.pickups = points.map(({ x, y }) => ({ definition: { kind, x: view.x + x / zoom, y: view.y + y / zoom, seconds: 5 }, collectedAge: null }))
        for (const age of [null, .04]) {
          for (const pickup of run.pickups) pickup.collectedAge = age
          const withPickups = pixels()
          if (!withPickups.some((v, i) => Math.abs(v - bare[i]) > 20)) throw Error('No visible pickup ' + kind)
          for (const [index, p] of points.entries()) {
            let changed = 0
            for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) {
              const at = ((Math.round(p.y) + y) * width + Math.round(p.x) + x) * 4
              for (let ch = 0; ch < 3; ch++) if (Math.abs(withPickups[at + ch] - bare[at + ch]) > 1) changed++
            }
            if (changed) failures.push({ index, kind, age, changed })
          }
        }
      }
      return failures
    } finally { renderer.dispose(); c.remove() }
  })
  test.skip(!result, 'WebGL 2 unavailable')
  expect(result).toEqual([])
})
