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

test('Ascent and Ascent II keep the lid upright and the climber visible inside both ends of the shaft', async ({ page }) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const results = await page.evaluate(async () => {
    const load = name => import('/src/games/jumping/' + name + '.ts')
    const { WorldRenderer } = await load('worldRenderer'), { LightingRenderer } = await load('lightingRender')
    const { lightingForLevel } = await load('lightingDefinition'), { parseLevel } = await load('level')
    const { createActiveRun } = await import('/tests/helpers/jumping-active-run.mjs')
    const { NEUTRAL_INPUT, STEP } = await load('model')
    const { createRun, stepRun } = await load('challenge')
    const next = parseLevel(await (await fetch('/levels/jumping/ascent2.jump-level.json')).json())
    const raw = await (await fetch('/levels/jumping/Ascent.jump-level.json')).json()
    const { x, top, bottom } = raw.climbables.ladders.find(l => l.hatch)
    const view = { width: 320, height: 320, zoom: 2, x: x - 80, y: top - 50 }
    const canvas = () => Object.assign(document.createElement('canvas'), { width: view.width, height: view.height })
    const probe = canvas().getContext('2d', { willReadFrequently: true }), samples = []
    for (const mode of ['off', 'software']) {
      const c = document.body.appendChild(canvas()), renderer = new WorldRenderer(new LightingRenderer(), c, mode)
      view.x = x - 80; view.y = top - 50
      try {
        if (mode === 'software' && !renderer.world3d) continue
        const run = createActiveRun(parseLevel({ ...raw, entrance: { x, y: bottom } }))
        function draw(scene) {
          const stats = renderer.render(c.getContext('2d'), scene, lightingForLevel(scene.level), view, STEP)
          if (mode === 'software' && stats.renderer !== '3d') throw Error('Expected a solid climber')
          probe.drawImage(mode === 'off' ? c : c.nextElementSibling, 0, 0)
        }
        function upright() {
          const pull = probe.getImageData(186, 36, 22, 46).data
          return pull.some((r, i) => i % 4 === 0 && r > pull[i + 1] + 12 && r > pull[i + 2] + 50)
        }
        const shaft = y => probe.getImageData(150, y, 20, 26).data
        const changed = (a, b) => a.reduce((n, v, i) => n + Number(i % 4 === 0 && Math.abs(v - b[i]) > 20), 0)
        function exitFrame(time) {
          for (let i = 0; i < 1200 && !run.finished && !(run.exit?.elapsed >= time); i++) stepRun(run, { ...NEUTRAL_INPUT, climb: true }, STEP)
          if (!run.exit?.hatch) throw Error('Could not climb to the hatch')
          draw(run)
          return shaft(60)
        }
        // Only the climber moves in the shaft once the lid is upright.
        const above = changed(exitFrame(.42), exitFrame(.66))
        exitFrame(Infinity)
        const departing = upright()
        const arrival = createRun(next)
        view.x = next.entrance.x - 80; view.y = next.entrance.y - 50
        draw(arrival)
        const arriving = upright()
        stepRun(arrival, NEUTRAL_INPUT, .35)
        draw(arrival)
        const climbing = shaft(128)
        for (let i = 0; i < 240 && !arrival.started; i++) stepRun(arrival, NEUTRAL_INPUT, STEP)
        if (!arrival.started) throw Error('Did not reach the deck')
        draw(arrival)
        samples.push({ mode, departing, arriving, landed: upright(), above, below: changed(climbing, shaft(128)) })
      } finally { renderer.dispose(); c.remove() }
    }
    return samples
  })
  for (const { mode, departing, arriving, landed, above, below } of results) {
    expect([departing, arriving, landed], mode + ' upright lid throughout the transition').toEqual([true, true, true])
    expect(above, mode + ' climber above the ceiling').toBeGreaterThan(60)
    expect(below, mode + ' climber beneath the deck').toBeGreaterThan(60)
  }
})
