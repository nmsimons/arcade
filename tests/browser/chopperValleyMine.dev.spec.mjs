import { test, expect } from './helpers/test.mjs'
import { installFlightClock, installFlightPad, pauseFlight, presentFlight, simulateFlight } from './helpers/chopperValley.mjs'

async function minePractice(page, info, start) {
  test.setTimeout(120_000)
  const slot = 'chopper-valley:blackwood:day:2'
  await installFlightClock(page, { deferFirstDraw: true })
  await installFlightPad(page)
  await page.addInitScript(key => localStorage.setItem(key, 'existing morning'), slot)
  await page.goto('/chopper-valley/blackwood?practice=' + start)
  const hud = page.locator('canvas[data-day]')
  const tip = page.locator('.chopper-valley-tip')
  await expect(hud).toHaveAttribute('data-pilot', start === 'mine-chimney' || start === 'mine-rim' ? 'seated' : 'walking', { timeout: 30_000 })
  await pauseFlight(page)
  const read = () => hud.evaluate(canvas => ({ ...canvas.dataset }))
  async function stick(x, y, ms, button = -1) {
    await page.evaluate(([x, y, button]) => {
      window.testPad.axes = [x, y, 0, 0]
      for (const [index, b] of window.testPad.buttons.entries()) {
        b.pressed = index === button
        b.value = Number(b.pressed)
      }
    }, [x, y, button])
    await simulateFlight(page, ms)
  }
  const rest = (ms = 450) => stick(0, 0, ms)
  async function use(ms = 150) {
    await stick(0, 0, 100, 2)
    await rest(ms)
  }
  async function frame(name) {
    await presentFlight(page)
    if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath(name + '.png') })
  }
  // Let Follow change bearing at each bend. Slow down on approach and
  // take account of the pilot's much shorter steps with a patient.
  async function go(x, y) {
    for (let i = 0; i < 7; i++) {
      const { pilotX, pilotY, rotation, carry } = await read()
      const dx = x - Number(pilotX), dy = y - Number(pilotY)
      const gap = Math.hypot(dx, dy)
      if (gap < .24) return
      const angle = Math.atan2(dy, dx) + Number(rotation)
      const [push, pace] = gap < 6 ? [.5, 1.59] : carry === 'carrying' ? [.86, 1.95] : [.8, 6.68]
      await stick(push * Math.cos(angle), push * Math.sin(angle), Math.max(90, Math.round(1000 * gap / pace - 80)))
      await rest()
    }
    throw Error('Blocked on the way to ' + [x, y])
  }

  return { hud, tip, slot, read, stick, rest, use, go, frame }
}

async function climbToRim(page, info) {
  const controls = await minePractice(page, info, 'mine-trail')
  const { hud, tip, read, stick, rest, go, frame } = controls
  await rest()
  await frame('entrance')
  await expect(tip).toContainText('Jump to the holds')
  async function ascend(top) {
    // Jump while moving into the face. Once attached, the stick is
    // wall-relative even as the camera turns behind the climber.
    const angle = Math.PI / 2 + Number((await read()).rotation)
    const run = (ms, jump = -1) => stick(.8 * Math.cos(angle), .8 * Math.sin(angle), ms, jump)
    await run(195)
    await run(620, 0)
    await expect(hud).toHaveAttribute('data-motion', 'climb')
    await stick(0, -1, 3300)
    await frame('climb-' + top)
    for (let i = 0; i < 55; i++) {
      if ((await read()).motion === 'ground') break
      await stick(0, -.87, 240)
    }
    await rest()
    await expect(hud).toHaveAttribute('data-pilot-z', top + '.00')
  }
  await ascend(19)
  await go(1296, 18)
  await ascend(33)
  await frame('summit')
  await go(1296, 24.05)
  await expect(tip).toContainText('Lower over the rim')
  return controls
}

test('the controller can rappel straight in and hoist Sam out on the same line', async ({ page }, info) => {
  const { hud, tip, slot, read, stick, rest, use, go, frame } = await minePractice(page, info, 'mine-chimney')
  await page.keyboard.press('p')
  await rest()
  await stick(0, 0, 120, 3)
  await rest(3700)
  await stick(0, 1, 9400)
  await rest(1500)
  await frame('threshold')
  await expect(hud).toHaveAttribute('data-gate', '0.000')
  await expect(hud).toHaveAttribute('data-pilot-z', '13.00')
  await stick(0, 0, 160, 4)
  await frame('survey')
  await expect(hud).toHaveAttribute('data-chart', 'mine')
  await rest(135)
  await go(1354.34, 15.74)
  await frame('slope')
  await go(1359.27, 18.66)
  await frame('hollow')
  await go(1362.35, 23.18)
  await frame('bend')
  await go(1369, 27)
  await expect(hud).toHaveAttribute('data-pilot-z', '9.00')
  await go(1372.35, 26.27)
  await expect(tip).toContainText('Take the wheel')
  await stick(0, 0, 2870, 2)
  await frame('grip')
  await expect(tip).toContainText('rotate left stick')
  await expect(hud).toHaveAttribute('data-gate', '0.000')
  await rest()
  for (let i = 0; i < 6; i++) await use(110)
  await frame('wheel')
  await expect(hud).toHaveAttribute('data-gate', '0.500')
  await stick(0, 0, 100, 1)
  await rest()
  await expect(tip).toContainText('Resume winding')
  await use(680)
  for (let i = 0; i <= 24; i++) {
    const angle = i * Math.PI / 12
    await stick(.9 * Math.cos(angle), .9 * Math.sin(angle), 60)
  }
  await rest(1800)
  await expect(hud).toHaveAttribute('data-gate', '1.000')
  await go(1374, 27)
  await go(1386, 27)
  await frame('cavern')
  await go(1396, 29.25)
  await frame('falls')
  await go(1401.13, 28.36)
  await expect(tip).toContainText('Carry Sam')
  await use(3800)
  await frame('carry')
  await expect(hud).toHaveAttribute('data-carry', 'carrying')
  await go(1396, 29.25)
  await frame('shallows')
  await go(1386, 27)
  await go(1369, 27)
  await go(1362.35, 23.18)
  await frame('return')
  await go(1359.27, 18.66)
  await frame('runnel')
  await go(1354.34, 15.74)
  await go(1354.5, 10.5)
  await frame('hoist-bay')
  await expect(tip).toContainText('Hoist Sam')
  await use(570)
  await expect(hud).toHaveAttribute('data-winch', 'clip')
  await frame('rig')
  await expect(tip).toContainText('rescue collar')
  await rest(560)
  await frame('collar')
  await rest(560)
  await frame('taking-weight')
  for (let i = 0; i < 16 && (await read()).winch === 'clip'; i++) await rest(160)
  await expect(hud).toHaveAttribute('data-winch', 'ride')
  await expect(tip).toContainText('Hoist together')
  await frame('hook')
  await stick(0, -1, 3100)
  await rest()
  const hold = (await read()).pilotZ
  expect(Number(hold)).toBeGreaterThan(20)
  await frame('lift')
  await expect(tip).toContainText('Release to hold')
  await rest(720)
  await expect(hud).toHaveAttribute('data-pilot-z', hold)
  await stick(0, 1, 920)
  expect(Number((await read()).pilotZ)).toBeLessThan(Number(hold) - 1)
  await stick(0, -1, 3950)
  await frame('lip')
  await stick(0, -1, 1450)
  await frame('sky')
  for (let i = 0; i < 25 && (await read()).winch === 'ride'; i++) await stick(0, -1, 195)
  await expect(hud).toHaveAttribute('data-winch', 'board')
  await rest(425)
  await frame('brace')
  await rest(1170)
  await frame('boarding')
  await rest(880)
  await frame('pilot-grip')
  await rest(4900)
  await expect(hud).toHaveAttribute('data-pilot', 'seated')
  await expect(hud).toHaveAttribute('data-hover', 'on')
  await expect(hud).toHaveAttribute('data-carry', 'none')
  await expect(page.locator('.valley-task')).toContainText('Fly Sam to Riverside')
  await frame('rescued')
  expect(await page.evaluate(key => localStorage.getItem(key), slot)).toBe('existing morning')
})

test('the upper siding and the falls ladder are separate places to explore on foot', async ({ page }, info) => {
  const { hud, tip, read, stick, rest, use, go, frame } = await climbToRim(page, info)
  await stick(0, 0, 120, 1)
  await rest(1630)
  await frame('rim')
  await expect(hud).toHaveAttribute('data-motion', 'hang')
  await stick(0, 1, 1640)
  await rest()
  await frame('rappel')
  await expect(hud).toHaveAttribute('data-motion', 'abseil')
  const held = await read()
  await rest(520)
  await expect(hud).toHaveAttribute('data-pilot-z', held.pilotZ)
  await stick(0, 1, 3000)
  await rest()
  await frame('threshold')
  await expect(hud).toHaveAttribute('data-gate', '0.000')
  await expect(hud).toHaveAttribute('data-pilot-z', '13.00')
  await stick(0, 0, 160, 4)
  await frame('survey')
  await expect(hud).toHaveAttribute('data-chart', 'mine')
  await rest(135)
  await go(1357, 11)
  const run = Number((await read()).rotation)
  await stick(Math.cos(run), Math.sin(run), 600)
  await expect(tip).toContainText('Running jump')
  await stick(Math.cos(run), Math.sin(run), 369, 0)
  await frame('jump')
  await expect(hud).toHaveAttribute('data-motion', 'air')
  await stick(Math.cos(run), Math.sin(run), 400)
  await rest()
  expect(Number((await read()).pilotX)).toBeGreaterThan(1368)
  await go(1375, 11)
  await frame('siding')
  const angle = Math.PI + Number((await read()).rotation)
  await stick(Math.cos(angle), Math.sin(angle), 600)
  await stick(Math.cos(angle), Math.sin(angle), 369, 0)
  await stick(Math.cos(angle), Math.sin(angle), 400)
  await rest()
  expect(Number((await read()).pilotX)).toBeLessThan(1364)
  await go(1354.34, 15.74)
  await frame('slope')
  await go(1359.27, 18.66)
  await frame('hollow')
  await go(1362.35, 23.18)
  await frame('bend')
  await go(1369, 27)
  await expect(hud).toHaveAttribute('data-pilot-z', '9.00')
  await go(1372.35, 26.27)
  await use(1800)
  for (let i = 0; i < 12; i++) await use(130)
  await rest(700)
  await go(1374, 27)
  await go(1387, 27)
  await go(1389, 19)
  await go(1389, 17.76)
  await stick(0, -1, 4300)
  await rest()
  await expect(hud).toHaveAttribute('data-pilot-z', '13.00')
  await go(1389, 13)
  await go(1389, 16.24)
  await expect(tip).toContainText('Walk into the ladder')
  const top = await read()
  const approach = Math.atan2(17.32 - Number(top.pilotY), 1389 - Number(top.pilotX)) + Number(top.rotation)
  const descend = ms => stick(.86 * Math.cos(approach), .86 * Math.sin(approach), ms)
  await descend(1850)
  await frame('descent')
  await expect(hud).toHaveAttribute('data-motion', 'ladder')
  await expect(tip).toContainText('Release to stop')
  expect(Number((await read()).pilotZ)).toBeLessThan(12.36)
  await descend(2200)
  await rest()
  await expect(hud).toHaveAttribute('data-pilot-z', '9.00')
})

test('the pilot can hoist alone, brake in the shaft and reverse on the 50 m line', async ({ page }, info) => {
  const { hud, tip, read, stick, rest, frame } = await minePractice(page, info, 'mine-chimney')
  await page.keyboard.press('p')
  await rest()
  await expect(tip).toContainText('50 m line to the gallery')
  const door = async () => stick(0, 0, 120, 3)
  await door()
  await rest(3500)
  await stick(0, 1, 4620)
  await frame('lamp-opening')
  await stick(0, 1, 480)
  await frame('lamp-on')
  await stick(0, 1, 4000)
  await rest(1400)
  await expect(hud).toHaveAttribute('data-motion', 'ground')
  await expect(hud).toHaveAttribute('data-pilot-z', '13.00')
  await door()
  await rest(185)
  await frame('solo-fastening')
  await expect(tip).toContainText('Clipping in')
  await expect(page.locator('.valley-task')).toContainText('Sam is still in the mine')
  await rest(645)
  await frame('solo-ready')
  await expect(hud).toHaveAttribute('data-pilot-z', '13.00')
  await expect(tip).toContainText('Hoist')
  await stick(0, -1, 2610)
  await rest()
  const held = (await read()).pilotZ
  expect(Number(held)).toBeGreaterThan(23)
  await expect(page.locator('.valley-task')).toContainText('Sam is still in the mine')
  await frame('solo-hoist')
  await rest(710)
  await expect(hud).toHaveAttribute('data-pilot-z', held)
  await stick(0, 1, 1010)
  expect(Number((await read()).pilotZ)).toBeLessThan(Number(held) - 2.9)
  await stick(0, -1, 4200)
  await frame('solo-above-rim')
  await stick(0, -1, 6500)
  await expect(hud).toHaveAttribute('data-pilot', 'seated')
  await expect(hud).toHaveAttribute('data-hover', 'on')
})

test('the helicopter line and the chimney rope can be used back to back in either direction', async ({ page }, info) => {
  const { hud, tip, stick, rest, frame, use } = await minePractice(page, info, 'mine-rim')
  await expect(page.getByRole('button', { name: /^Resume/ })).toBeVisible()
  await page.keyboard.press('p')
  const door = () => stick(0, 0, 120, 3)
  await rest()
  await frame('hover')
  await expect(page.locator('.valley-task')).toContainText('Rappel onto the rim')
  await expect(tip).toContainText('50 m line to the rim')
  await door()
  await rest(3700)
  await expect(hud).toHaveAttribute('data-motion', 'rappel')
  await stick(0, 1, 4600)
  await frame('switch')
  await expect(tip).toContainText('B / ○  Rappel into chimney')
  await expect(tip).toContainText('Return to chopper')
  await stick(0, 1, 110, 1)
  await stick(0, 1, 3000)
  await frame('second-rope')
  await expect(hud).toHaveAttribute('data-motion', 'abseil')
  await stick(0, 1, 3800)
  await rest(1500)
  await expect(tip).toContainText('Climb the chimney')
  await use()
  await stick(0, -1, 11500)
  await rest()
  await frame('hoist')
  await expect(tip).toContainText('Return to chopper')
  await door()
  await rest(950)
  await expect(hud).toHaveAttribute('data-motion', 'rappel')
  await stick(0, -1, 13000)
  await expect(hud).toHaveAttribute('data-pilot', 'seated')
  await expect(hud).toHaveAttribute('data-hover', 'on')
})

test('the gallery wall reaches another side of the rim, where the controller can start a second rappel', async ({ page }, info) => {
  const { hud, tip, read, stick, rest, use, frame } = await climbToRim(page, info)
  await stick(0, 0, 120, 1)
  await stick(0, 1, 6500)
  await rest(1500)
  await expect(hud).toHaveAttribute('data-pilot-z', '13.00')
  await expect(tip).toContainText('Climb the chimney')
  await use()
  await expect(hud).toHaveAttribute('data-motion', 'climb')
  await stick(0, -1, 3650)
  await stick(1, 0, 3300)
  await rest()
  await frame('traverse')
  expect(Number((await read()).pilotX)).toBeGreaterThan(1297.88)
  await stick(0, -1, 7200)
  await rest()
  await frame('other-rim')
  await expect(hud).toHaveAttribute('data-motion', 'ground')
  await expect(tip).toContainText('Lower over the rim')
  await stick(0, 0, 120, 1)
  await stick(0, 1, 3100)
  await rest()
  await frame('return')
  await expect(hud).toHaveAttribute('data-motion', 'abseil')
  await use()
  await expect(hud).toHaveAttribute('data-motion', 'climb')
})

test('walking off the rim shows the impact before the usual dream and leaves the real save alone', async ({ page }, info) => {
  const { hud, slot, read, stick, rest, frame } = await climbToRim(page, info)
  const angle = Math.PI / 2 + Number((await read()).rotation)
  await stick(.54 * Math.cos(angle), .54 * Math.sin(angle), 880)
  await expect(hud).toHaveAttribute('data-motion', 'air')
  await frame('fall')
  for (let i = 0; i < 32 && (await read()).flight !== 'crashing'; i++) await rest(65)
  await expect(hud).toHaveAttribute('data-flight', 'crashing')
  await rest(205)
  await frame('impact')
  await rest(760)
  await frame('down')
  await expect(hud).toHaveAttribute('data-pilot-z', '13.00')
  await rest(1480)
  await frame('wake')
  await expect(page.locator('.valley-task')).toContainText('Just a bad dream')
  await expect(hud).toHaveAttribute('data-pilot-x', '1292.00')
  await expect(hud).toHaveAttribute('data-pilot-z', '8.00')
  expect(await page.evaluate(key => localStorage.getItem(key), slot)).toBe('existing morning')
})

test('the helicopter line stays visible against the canyon as the pilot reverses just below the lip', async ({ page }) => {
  test.setTimeout(60_000)
  await page.route('**/mine-lip', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="480" height="288"></canvas>' }))
  await page.goto('/mine-lip')
  const samples = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { practiceSession } = await import('/src/games/chopperValley/autosave.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { neutral } = await import('/src/games/chopperValley/flight.ts')
    const s = practiceSession('mine-chimney')
    const pilot = s.flight.pilot
    const step = (climb = 0, interact = false) => {
      const input = neutral()
      s.tick({ ...input, interact, walk: { ...input.walk, climb } }, 0)
    }
    step(0, true)
    for (let i = 0; i < 230; i++) step()
    for (let i = 0; i < 450 && pilot.z > 29.95; i++) step(-1)
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl, undefined, 'cycle')
    try {
      const samples = []
      for (let k = 0; k < 5; k++) {
        for (let i = 0; i < 8; i++) step(1)
        const view = framing(s.flight, 0, 960, 576, false, false, -1.39, -.13)
        renderer.draw(s.flight, view)
        // Sample the top of the frame where the chopper line crosses from
        // the rock to open air. Count rows with the gold line in the centre.
        const pixels = new Uint8Array(480 * 48 * 4)
        gl.readPixels(0, 240, 480, 48, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        let rows = 0, voids = 0
        for (let y = 0; y < 48; y++) {
          let line = false
          for (let x = 0; x < 480; x++) {
            const i = (480 * y + x) * 4
            const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2]
            if (x > 185 && x < 295 && r > 126 && g > 80 && r > b * 1.6 && g > b * 1.3) line = true
            if (r < 15 && g < 19 && b < 27) voids++
          }
          if (line) rows++
        }
        samples.push({ rows, voids, z: pilot.z })
      }
      return samples
    } finally {
      renderer.dispose()
    }
  })
  for (const { rows, voids, z } of samples) {
    expect(z).toBeGreaterThan(29)
    expect(z).toBeLessThan(31)
    expect(rows).toBeGreaterThan(42)
    expect(voids).toBeLessThan(100)
  }
})

test('a timber post fades both ways and can reverse before disappearing', async ({ page }) => {
  await page.route('**/mine-fade', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="480" height="288"></canvas>' }))
  await page.goto('/mine-fade')
  const progress = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { practiceSession } = await import('/src/games/chopperValley/autosave.ts')
    const { mineFloor } = await import('/src/games/chopperValley/mine.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl, undefined, 'cycle')
    const f = practiceSession('mine-trail').flight, p = f.pilot
    f.mine.inside = true
    // Cross the post's sightline by one centimetre. Keep the lens and
    // the lamp steady to isolate actual changes in the timber's colour.
    const boundary = 1371 + .74 + 2.72 * .1
    Object.assign(p, { x: boundary, y: 27, z: 9, yaw: -Math.PI / 2, floor: mineFloor })
    stand(p)
    const v = framing(f, 0, 960, 576, false, false, 0, -.23)
    const samples = []
    try {
      for (let i = 0; i <= 37; i++) {
        f.time += 1 / 60
        p.x = boundary + ((i > 0 && i <= 12) || (i >= 24 && i < 28) ? -.005 : .005)
        renderer.draw(f, v)
        const pixels = new Uint8Array(36 * 100 * 4)
        gl.readPixels(174, 52, 36, 100, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        samples.push(pixels)
      }
      const solid = samples[0], clear = samples[12], changed = []
      for (let i = 0; i < solid.length; i += 4) if (Math.abs(solid[i] - clear[i]) > 22) changed.push(i)
      if (changed.length < 50) throw Error('The probe missed the timber')
      return samples.map(s => changed.reduce((sum, i) => sum + (s[i] - solid[i]) / (clear[i] - solid[i]), 0) / changed.length)
    } finally {
      renderer.dispose()
    }
  })
  for (let i = 1; i < progress.length; i++) expect(Math.abs(progress[i] - progress[i - 1])).toBeLessThan(.23)
  expect(progress[5]).toBeGreaterThan(.35)
  expect(progress[5]).toBeLessThan(.85)
  expect(progress[17]).toBeGreaterThan(.15)
  expect(progress[17]).toBeLessThan(.65)
  expect(progress[23]).toBeLessThan(.02)
  expect(progress[27]).toBeGreaterThan(.3)
  expect(progress[28]).toBeLessThan(progress[27])
  expect(progress[37]).toBeLessThan(.02)
})

test('oblique views keep the stream, ore gate wall, ladder and quartz grotto intact', async ({ page }) => {
  test.setTimeout(60_000)
  await page.route('**/ore-wall', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="720" height="425"></canvas>' }))
  await page.goto('/ore-wall')
  const holes = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { practiceSession } = await import('/src/games/chopperValley/autosave.ts')
    const { mineFloor } = await import('/src/games/chopperValley/mine.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { framing, behind } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: true })
    const renderer = createRenderer(gl, undefined, 'cycle')
    const f = practiceSession('mine-trail').flight, p = f.pilot
    f.mine.inside = true
    p.floor = mineFloor
    const results = []
    // Sample across the cheek of the tunnel on each side of the pilot,
    // from just above the cables to just below the bottom pipe.
    const pixels = new Uint8Array(234 * 121 * 4)
    function gaps(x, y, width, height) {
      gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      let missing = 0
      for (let i = 0; i < width * height * 4; i += 4) {
        if (pixels[i] === 9 && pixels[i + 1] === 14 && pixels[i + 2] === 21) missing++
      }
      return missing
    }
    try {
      for (const [x, y, yaw] of [[1374.82, 24.405, -1], [1373.5, 24.48, -2.14],
        [1368, 29.58, 1.09], [1369, 29.58, 2.17], [1358, 8.4, -1.02], [1358, 13.6, 2.09]]) {
        Object.assign(p, { x, y, z: mineFloor(x, y), yaw })
        stand(p)
        for (const tilt of [-.13, 0, .14]) {
          renderer.draw(f, framing(f, 0, 1440, 850, false, false, behind(yaw), tilt))
          const missing = gaps(243, 184, 234, 121)
          if (missing > 10) results.push({ x, y, yaw, tilt, missing })
        }
      }
      // Looking downhill, the upstream bend crosses the cutaway
      // volume. The water must stay on the slope like the rock below.
      Object.assign(p, { x: 1359.27, y: 18.66, z: mineFloor(1359.27, 18.66), yaw: -.45 })
      stand(p)
      renderer.draw(f, framing(f, 0, 1440, 850, false, false, behind(p.yaw)))
      gl.readPixels(275, 113, 36, 24, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      let water = 0
      for (let i = 0; i < 36 * 24 * 4; i += 4) if (pixels[i + 1] - pixels[i] > 16) water++
      if (water < 500) results.push({ water })
      // Orbit past the foot of the ladder, where the straight lip
      // meets the irregular rock wall four metres above the pilot.
      Object.assign(p, { x: 1389.01, y: 18.24, z: 9, yaw: -2.772 })
      stand(p)
      renderer.draw(f, framing(f, 0, 1440, 850, false, false, behind(p.yaw)))
      const seam = gaps(311, 335, 70, 84)
      if (seam) results.push({ seam })
      // Looking almost exactly along a side wall, the rock in front
      // of the quartz grotto should still open to show the crystals.
      for (const x of [1399, 1399.55]) {
        Object.assign(p, { x, y: 10, z: 13, yaw: -Math.PI / 2 })
        stand(p)
        renderer.draw(f, framing(f, 0, 1440, 850, false, false, behind(p.yaw)))
        gl.readPixels(310, 289, 92, 99, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        let quartz = 0
        for (let i = 0; i < 92 * 99 * 4; i += 4) {
          if (pixels[i + 1] > 185 && pixels[i + 2] > 175) quartz++
        }
        if (quartz < 1800) results.push({ x, quartz })
      }
    } finally {
      renderer.dispose()
    }
    return results
  })
  expect(holes).toEqual([])
})

test('the lower floor stays visible at the ladder and solid rock still occludes the pilot', async ({ page }) => {
  await page.route('**/mine-ledge', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="480" height="284"></canvas>' }))
  await page.goto('/mine-ledge')
  const views = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { practiceSession } = await import('/src/games/chopperValley/autosave.ts')
    const { mineFloor } = await import('/src/games/chopperValley/mine.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { framing, behind, doorwayView } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: false })
    const renderer = createRenderer(gl, undefined, 'cycle')
    const f = practiceSession('mine-trail').flight, p = f.pilot
    f.mine.inside = true
    p.floor = mineFloor
    const pose = (x, y, yaw) => {
      Object.assign(p, { x, y, z: mineFloor(x, y), yaw })
      stand(p)
      return framing(f, 0, 960, 568, false, false, behind(yaw))
    }
    const pixels = new Uint8Array(32 * 76 * 4)
    const blueSuit = v => {
      renderer.draw(f, v)
      gl.readPixels(224, 87, 32, 76, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      let blue = 0
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 2] > 66 && pixels[i + 2] > 2 * pixels[i] && pixels[i + 1] > pixels[i] * 1.8) blue++
      }
      return blue
    }
    try {
      const clear = pose(1389.12, 25, 1.36)
      const from = { x: p.x, y: p.y, z: p.z }
      const ladder = pose(1389.12, 18.15, 1.36)
      // Move an unobstructed camera into the former bad position. Even
      // here, clearing depth for a second pass must not reveal the suit.
      const blocked = doorwayView(clear, from, { x: p.x, y: p.y, z: p.z })
      return { blocked: blueSuit(blocked), ladder: blueSuit(ladder), shelf: blueSuit(pose(1365.75, 11, 0)) }
    } finally {
      renderer.dispose()
    }
  })
  expect(views.blocked).toBeLessThan(5)
  expect(views.ladder).toBeGreaterThan(25)
  expect(views.shelf).toBeGreaterThan(70)
})

test('the ore gate opens inside the mine and the former canyon entrance is solid rock', async ({ page }) => {
  test.setTimeout(120_000)
  await page.route('**/mine-window', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="400" height="236"></canvas>' }))
  await page.goto('/mine-window')
  const result = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { practiceSession } = await import('/src/games/chopperValley/autosave.ts')
    const { mineFloor, gateX } = await import('/src/games/chopperValley/mine.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { eyeView, behind } = await import('/src/games/chopperValley/view.ts')
    const gl = document.querySelector('canvas').getContext('webgl2', { alpha: false, antialias: false })
    const renderer = createRenderer(gl, undefined, 'cycle')
    const f = practiceSession('mine-trail').flight, p = f.pilot
    f.time = 3
    function capture() {
      const pixels = new Uint8Array(400 * 236 * 4)
      renderer.draw(f, eyeView(f, { rotation: behind(p.yaw), tilt: 0, blend: 1 }, 800, 472))
      gl.readPixels(0, 0, 400, 236, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
    try {
      const yaw = 1.04
      Object.assign(p, { x: 1313 - 2.6 * Math.cos(yaw), y: 12 - 2.6 * Math.sin(yaw), yaw })
      p.z = f.ground(p.x, p.y)
      stand(p)
      capture()
      const canyon = capture()
      f.mine.raised = 1
      const after = capture()
      const outside = after.reduce((n, d, i) => n + Number(Math.abs(d - canyon[i]) > 12), 0)
      f.mine.inside = true
      f.mine.raised = 0
      Object.assign(p, { x: gateX - 5, y: 27, z: 9, yaw: 0, floor: mineFloor })
      stand(p)
      const closed = capture()
      f.mine.raised = 1
      const open = capture()
      let gate = 0
      for (let i = 0; i < closed.length; i += 4)
        if (Math.abs(closed[i] - open[i]) + Math.abs(closed[i + 1] - open[i + 1]) > 25) gate++
      return { gate, outside, error: gl.getError() }
    } finally {
      renderer.dispose()
    }
  })
  expect(result.error).toBe(0)
  expect(result.gate).toBeGreaterThan(300)
  expect(result.outside).toBeLessThan(10)
})
