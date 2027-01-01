import { test, expect } from '@playwright/test'

// The 3D renderer's replay leaves out the kept scenes' passes that can touch no pixel of the canvas
// (world3d/cull3d.ts). That is exact only if a pass's box bounds every vertex it draws: checked here on the real
// kept scenes of the largest built-in rooms. And the draws a view needs then depend on what it shows, not on the
// level's size: the same view of Spelunk III replays as many passes with its terrain repeated four times.
test('the kept scenes\' boxes bound every vertex they draw, and a view replays as many of them in a level four times as wide', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async () => {
    const [{ retainedScenes }, { parseLevel }, { createRun }, { leftOutThrough }, space, { FLOATS_PER_VERTEX }] = await Promise.all([
      import('/src/games/jumping/world3d/frame3d.ts'), import('/src/games/jumping/level.ts'), import('/src/games/jumping/challenge.ts'),
      import('/src/games/jumping/world3d/cull3d.ts'), import('/src/games/jumping/world3d/space.ts'), import('/src/games/jumping/webgl/geometry.ts'),
    ])
    const load = async file => (await fetch(`/levels/jumping/${file}`)).json()
    const WORDS = FLOATS_PER_VERTEX + 1
    /** Every vertex of every boxed pass inside its box (to float rounding): the passes checked and the worst overshoot. */
    const bounded = scene => {
      const floats = new Float32Array(scene.vertices)
      let passes = 0, worst = 0, where = ''
      for (const pass of scene.passes) {
        if (!('box' in pass)) continue
        passes++
        for (const range of [pass.draw, pass.wind, pass.cover]) if (range) for (let v = range.first; v < range.first + range.count; v++) {
          const x = floats[v * WORDS], y = floats[v * WORDS + 1], b = pass.box
          const over = Math.max(b.x0 - x, x - b.x1, b.y0 - y, y - b.y1)
          if (over > worst) { worst = over; where = `${pass.kind} at ${x.toFixed(2)},${y.toFixed(2)} outside ${JSON.stringify(b)}` }
        }
      }
      return { passes, worst, where }
    }
    // The planes the kept scenes are drawn on (frame3d.ts): the wall, the cut, and the ground cover's rows.
    const PLANES = { backdrop: space.WALL_Z, terrain: space.CUT_Z, cover0: -6, cover1: 30, cover2: 66, cover3: 102 }
    /** The passes the replay draws for `view` (gl3d.ts passes), each scene on its plane. */
    const replayed = (scenes, view) => {
      let drawn = 0, all = 0
      for (const [name, scene] of scenes) {
        const d = space.planeDevice(view, PLANES[name]), plane = { scale: d.a, e: d.e, f: d.f }
        for (let i = 0; i < scene.passes.length; i++) {
          all++
          const last = leftOutThrough(scene.passes, i, plane, view)
          if (last >= 0) { all += last - i; i = last; continue }
          drawn++
        }
      }
      return { drawn, all }
    }
    const zoom = 1.95, out = { bounds: {}, budget: {} }
    for (const file of ['exit2.jump-level.json', 'world1.jump-level.json', 'Spelunk3.jump-level.json', 'fulltilt.jump-level.json', 'escapade.jump-level.json']) {
      const level = parseLevel(await load(file)), { scenes } = retainedScenes(level, createRun(level), zoom)
      out.bounds[file] = Object.fromEntries([...scenes].map(([name, scene]) => [name, bounded(scene)]))
    }
    // Spelunk III, and its terrain four times side by side, walled apart (scripts/profile-jumping-level.mjs --repeat).
    const source = await load('Spelunk3.jump-level.json'), wall = 200, pitch = source.width + wall, wide = structuredClone(source)
    wide.width = 4 * pitch - wall
    for (let k = 1; k < 4; k++) wide.platforms.push({ x: k * pitch - wall, y: 0, w: wall, h: source.height }, ...source.platforms.map(p => ({ ...structuredClone(p), x: p.x + k * pitch })))
    const one = parseLevel(source), four = parseLevel(wide)
    const scenesOne = retainedScenes(one, createRun(one), zoom).scenes, scenesFour = retainedScenes(four, createRun(four), zoom).scenes
    for (const [x, y] of [[0, 3200], [1800, 2400], [3600, 0]]) {
      const view = { x, y, zoom, width: 2496, height: 1560 }
      out.budget[`${x}:${y}`] = { one: replayed(scenesOne, view), four: replayed(scenesFour, view), fourLast: replayed(scenesFour, { ...view, x: x + 3 * pitch }) }
    }
    return out
  })
  await test.info().attach('cull', { body: JSON.stringify(result, null, 1), contentType: 'application/json' })
  for (const [file, scenes] of Object.entries(result.bounds)) for (const [name, { passes, worst, where }] of Object.entries(scenes)) {
    expect(passes, `${file} ${name}`).toBeGreaterThan(0)
    // Float32 vertices against float64 boxes: rounding only, far below the replay's margin of 2 canvas pixels.
    expect(worst, `${file} ${name}: ${where}`).toBeLessThan(.01)
  }
  for (const [at, { one, four, fourLast }] of Object.entries(result.budget)) {
    // The level holds four times the passes; the view draws about as many as in the single room.
    expect(four.all, at).toBeGreaterThan(3 * one.all)
    for (const wide of [four, fourLast]) expect(wide.drawn, `${at}: ${JSON.stringify({ one, four, fourLast })}`).toBeLessThanOrEqual(Math.ceil(one.drawn * 1.05) + 4)
  }
})

// A pass out of view reads no texture, so the textures the kept scenes paint with are kept uploaded for them while
// the scenes are drawn: left to the sweep (Gl3D.sweepTextures), one would be deleted while the camera was away and
// uploaded again mid-play when it came back.
test('the kept scenes\' textures stay uploaded while the passes that read them are out of view', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async () => {
    const [{ World3DFrame }, { parseLevel }, { createRun }] = await Promise.all([
      import('/src/games/jumping/world3d/frame3d.ts'), import('/src/games/jumping/level.ts'), import('/src/games/jumping/challenge.ts'),
    ])
    const out = {}
    for (const file of ['exit2.jump-level.json', 'Spelunk3.jump-level.json', 'fulltilt.jump-level.json']) {
      const level = parseLevel(await (await fetch(`/levels/jumping/${file}`)).json()), run = createRun(level)
      const canvas = document.createElement('canvas'), frame = new World3DFrame(canvas, true)
      if (!frame.available) { out[file] = { unavailable: true }; continue }
      // A corner of the room, so most of each kept scene lies out of view.
      const view = { x: 0, y: level.height - 400, zoom: 1.95, width: 640, height: 400 }
      canvas.width = view.width; canvas.height = view.height
      const lighting = { nightMode: false, ambient: 0, lights: [] }
      const missing = () => {
        const kept = frame.gl.textures, absent = new Set()
        for (const scene of frame.retained.scenes.values()) for (const paint of scene.textures) if (!kept.has(paint.source)) absent.add(paint.source)
        return absent.size
      }
      frame.render(run, view, lighting, [], [], 1 / 60)
      const textures = new Set([...frame.retained.scenes.values()].flatMap(scene => scene.textures.map(paint => paint.source))).size
      const first = missing()
      // Past the sweep's 300 frames, without drawing them all (software WebGL is slow): the frame count jumps to
      // just before a sweep, 360 frames on, and the next frame drawn sweeps.
      frame.gl.frame += 359 - frame.gl.frame % 120
      frame.render(run, view, lighting, [], [], 1 / 60)
      out[file] = { textures, first, later: missing(), declined: frame.declined }
      frame.dispose()
    }
    return out
  })
  await test.info().attach('textures', { body: JSON.stringify(result, null, 1), contentType: 'application/json' })
  let textures = 0
  for (const [file, r] of Object.entries(result)) {
    if (r.unavailable) continue
    textures += r.textures
    expect(r.first, `${file}: ${JSON.stringify(r)}`).toBe(0)
    expect(r.later, `${file}: ${JSON.stringify(r)}`).toBe(0)
  }
  test.skip(Object.values(result).every(r => r.unavailable), 'WebGL 2 unavailable')
  expect(textures, JSON.stringify(result)).toBeGreaterThan(0)
})

test('Orientation at high resolution scrolls the regional light texture in place and resizes it with the view', async ({ page }) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async () => {
    const [{ World3DFrame }, { parseLevel }, { createRun }] = await Promise.all([
      import('/src/games/jumping/world3d/frame3d.ts'), import('/src/games/jumping/level.ts'), import('/src/games/jumping/challenge.ts'),
    ])
    const level = parseLevel(await (await fetch('/levels/jumping/Orientation.jump-level.json')).json())
    const run = createRun(level), canvas = document.createElement('canvas'), frame = new World3DFrame(canvas, true)
    if (!frame.available) return null
    const gl = canvas.getContext('webgl2'), uploads = []
    for (const name of ['texImage2D', 'texSubImage2D']) {
      const original = gl[name].bind(gl)
      gl[name] = (...args) => {
        if (args.at(-1) === frame.environment.boundedAmbient?.canvas) uploads.push(name)
        return original(...args)
      }
    }
    try {
      const draw = (x, width) => {
        const view = { x, y: 440, zoom: 1, width, height: 393 }
        if (!frame.render(run, view, level.lighting, [], [], 1 / 60)) throw Error(frame.declined)
      }
      draw(0, 852)
      draw(1, 852) // Still inside the margin.
      draw(1500, 852)
      draw(3000, 852)
      draw(3000, 1300) // Grow beyond the retained margin.
      return { uploads, error: gl.getError() }
    } finally { frame.dispose() }
  })
  test.skip(!result, 'WebGL 2 unavailable')
  expect(result.error).toBe(0)
  expect(result.uploads).toEqual(['texImage2D', 'texSubImage2D', 'texSubImage2D', 'texImage2D'])
})

test('Orientation keeps static light across travel and survey zoom at tablet resolution', async ({ page }) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async () => {
    const [{ World3DFrame }, { parseLevel }, { createRun }, { EnvironmentLighting }] = await Promise.all([
      import('/src/games/jumping/world3d/frame3d.ts'), import('/src/games/jumping/level.ts'),
      import('/src/games/jumping/challenge.ts'), import('/src/games/jumping/environmentLighting.ts'),
    ])
    const level = parseLevel(await (await fetch('/levels/jumping/Orientation.jump-level.json')).json())
    const run = createRun(level), frame = new World3DFrame(document.createElement('canvas'), true)
    if (!frame.available) return null
    const gl = frame.gl.gl, upload = gl.texSubImage2D.bind(gl), light = new EnvironmentLighting()
    let uploads = 0
    gl.texSubImage2D = (...args) => { uploads++; return upload(...args) }
    try {
      const restZoom = 1180 / 1800 * 1.25 * 2 / 3
      const draw = (x, zoom = restZoom) => {
        const view = { x, y: 100, zoom, restZoom, width: 787, height: 547 }
        if (!frame.render(run, view, level.lighting, [], [], 1 / 60)) throw Error(frame.declined)
      }
      draw(0)
      const first = uploads, masks = frame.gl.maskTarget
      draw(450); draw(2400, restZoom * .82); draw(6200, restZoom / 2); draw(7300); draw(0)
      const sameMasks = !!masks && frame.gl.maskTarget === masks
      // Compare the actual texture, including tile joins, against an independent single canvas.
      const { width, height, rect } = frame.staticRegion
      const view = { x: rect[0], y: rect[1], zoom: restZoom, width, height }
      const reference = light.render(run, view, false, width * height, true).ambient.ctx.getImageData(0, 0, width, height).data
      const pixels = new Uint8Array(width * height * 4), fbo = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, frame.gl.region.texture, 0)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      gl.deleteFramebuffer(fbo)
      let large = 0, max = 0
      for (let i = 0; i < reference.length; i += 4) {
        const d = Math.abs(pixels[i] - reference[i])
        if (d > 3) large++
        max = Math.max(max, d)
      }
      return { error: gl.getError(), first, uploads, sameMasks, large, max }
    } finally { light.release(); frame.dispose() }
  })
  test.skip(!result, 'WebGL 2 unavailable')
  expect(result.error).toBe(0)
  expect(result.first).toBeGreaterThan(0)
  expect(result.uploads).toBe(result.first)
  expect(result.sameMasks).toBe(true)
  expect(result.large, JSON.stringify(result)).toBe(0)
})
