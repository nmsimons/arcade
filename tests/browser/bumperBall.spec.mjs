import { test, expect } from './helpers/test.mjs'
import { hold, tap } from './helpers/controller.mjs'

// Observe actual canvas output without exposing or changing simulation state.
async function setup(page) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype
    for (const method of ['fillRect', 'arcTo', 'arc', 'roundRect', 'rect', 'fillText']) {
      const original = proto[method]
      proto[method] = function (...args) {
        if (method === 'fillRect' && this.fillStyle === '#243e43' && args[2] === this.canvas.width && args[3] === this.canvas.height) {
          window.bumperFrame = { width: this.canvas.width, height: this.canvas.height, walls: [], fixtures: [], cars: {}, text: [], layers: [] }
        }
        const frame = window.bumperFrame
        if (frame) {
          const { a, b, c, d, e, f } = this.getTransform()
          const transform = { a, b, c, d, e, f }
          if (method === 'arcTo') frame.walls.push(args)
          if (method === 'arc' && args[2] === 20 && this.strokeStyle === '#596e75' && this.lineWidth === 1.5) {
            frame.fixtures.push({ x: args[0], y: args[1], radius: args[2], transform })
          }
          if (method === 'roundRect' && args[2] === 90 && args[3] === 260 && this.fillStyle instanceof CanvasGradient) {
            frame.fixtures.push({ x: args[0], y: args[1], width: args[2], height: args[3], transform })
          }
          if (method === 'arc' && args[2] === 30) {
            frame.ball = { x: args[0], y: args[1] }
            frame.layers.push('ball')
          }
          if (method === 'rect' && args[2] === 90 && args[3] === 260) frame.layers.push('net')
          // The chassis stays centered while the suspension and tires animate.
          if (method === 'roundRect' && args[0] === -14 && args[1] === -8 && args[2] === 29 && args[3] === 16) frame.cars[this.strokeStyle] = transform
          if (method === 'fillText') frame.text.push({ value: args[0], x: args[1], y: args[2], transform })
        }
        return original.apply(this, args)
      }
    }
  })
  await page.goto('/bumper-ball')
  await expect(page.getByRole('heading', { name: 'BUMPER BALL', exact: true })).toBeVisible()
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
}

async function frame(page) {
  await page.clock.runFor(32)
  return page.evaluate(() => window.bumperFrame)
}

function playerPosition(output) {
  const camera = output.fixtures[0].transform
  const player = output.cars['#409eff']
  return { x: (player.e - camera.e) / camera.a, y: (player.f - camera.f) / camera.d }
}

function expectCentered(output, minimumZoom = 1) {
  const player = output.cars['#409eff']
  // Browser canvas transforms use single-precision components internally.
  expect(Math.abs(player.e - output.width / 2)).toBeLessThan(.501)
  expect(Math.abs(player.f - output.height / 2)).toBeLessThan(.501)
  const camera = output.fixtures[0].transform
  expect(camera.e).toBeCloseTo(Math.round(camera.e), 3)
  expect(camera.f).toBeCloseTo(Math.round(camera.f), 3)
  expect(camera.a).toBeGreaterThanOrEqual(minimumZoom / 2)
  expect(camera.d).toBe(camera.a)
  for (const text of output.text) {
    expect(text.transform).toEqual({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })
  }
}

test('the goal netting is rendered above the ball', async ({ page }) => {
  await setup(page)
  await page.getByRole('button', { name: 'Quick game', exact: true }).click()
  const output = await frame(page)
  expect(output.layers.filter(layer => layer === 'net')).toHaveLength(2)
  expect(output.layers.lastIndexOf('ball')).toBeGreaterThanOrEqual(0)
  expect(output.layers.indexOf('net')).toBeGreaterThan(output.layers.lastIndexOf('ball'))
})

test('single-player menu supports mouse and keyboard without a two-player option', async ({ page }) => {
  await setup(page)
  await expect(page.getByRole('button')).toHaveText(['Quick game', 'Tournament', 'Garage', 'Back'])
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/$/)
  await page.getByRole('button', { name: 'Bumper Ball', exact: true }).click()
  await page.clock.runFor(64)
  await expect(page.getByRole('button', { name: 'Quick game', exact: true })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'BUMPER BALL', exact: true })).toHaveCount(0)
  expectCentered(await frame(page))
})

test('hover responds on the selected button and shares selection with keyboard and controller', async ({ page }) => {
  await setupController(page)
  const play = page.getByRole('button', { name: 'Quick game', exact: true })
  const cup = page.getByRole('button', { name: 'Tournament', exact: true })
  await page.mouse.move(8, 8)
  await expect(play).toBeFocused()
  // The illustrated entry menu brightens the selected button on hover.
  const selectedPaint = await play.evaluate(button => getComputedStyle(button).filter)
  await play.hover()
  await expect.poll(() => play.evaluate(button => getComputedStyle(button).filter)).not.toBe(selectedPaint)
  await cup.hover()
  await expect(cup).toBeFocused()
  await expect(play).not.toBeFocused()

  // A stationary pointer must not take selection cup from either input.
  await page.keyboard.press('ArrowUp')
  await frame(page)
  await expect(play).toBeFocused()
  await tap(page, 13)
  await expect(cup).toBeFocused()
  await tap(page, 12)
  await expect(play).toBeFocused()
  const bounds = await cup.boundingBox()
  await page.mouse.move(bounds.x + bounds.width / 2 + 5, bounds.y + bounds.height / 2)
  await expect(cup).toBeFocused()

  await play.click()
  await frame(page)
  await page.keyboard.press('p')
  const back = page.getByRole('button', { name: 'Back', exact: true })
  const resume = page.getByRole('button', { name: 'Resume', exact: true })
  await expect(resume).toBeFocused()
  await back.hover()
  await expect(back).toBeFocused()
  await resume.hover()
  await expect(resume).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('menu transitions keep the arena visible and move focus without waiting for a game frame', async ({ page }) => {
  await setup(page)
  await frame(page)
  const canvas = page.getByLabel('Bumper Ball arena', { exact: true })
  const expectPainted = async () => {
    // The clock stays paused through each transition. Clearing the backing
    // surface here creates a visible black flash until the next animation frame.
    const alpha = await canvas.evaluate(element => element.getContext('2d')
      .getImageData(element.width / 2, element.height / 2, 1, 1).data[3])
    expect(alpha).toBe(255)
  }
  await expectPainted()
  await page.getByRole('button', { name: 'Quick game', exact: true }).click()
  await expect(canvas).toBeFocused()
  await expectPainted()
  await frame(page)
  for (const input of ['keyboard', 'mouse']) {
    await page.keyboard.press('p')
    await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeFocused()
    await expectPainted()
    await page.keyboard.press('ArrowDown')
    await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeFocused()
    await page.keyboard.press('ArrowUp')
    if (input === 'keyboard') await page.keyboard.press('Enter')
    else await page.getByRole('button', { name: 'Resume', exact: true }).click()
    await expect(canvas).toBeFocused()
    await expectPainted()
    await frame(page)
  }
})

test('larger windows zoom in while preserving the fixed arena, centered player and paused match', async ({ page }) => {
  await setup(page)
  await page.getByRole('button', { name: 'Quick game', exact: true }).click()
  await page.clock.runFor(700)
  await page.keyboard.press('p')
  await expect(page.getByRole('heading', { name: 'PAUSED', exact: true })).toBeVisible()
  const before = await frame(page)
  expect(before.walls).toEqual([[1600, 0, 1600, 30, 30], [1600, 1000, 1570, 1000, 30], [0, 1000, 0, 970, 30], [0, 0, 30, 0, 30]])
  expect(before.fixtures).toHaveLength(12)
  const fixtures = output => output.fixtures.map(({ x, y, radius, width, height }) => ({ x, y, radius, width, height }))
  const relativeOpponent = output => ({
    x: (output.cars['#ef6250'].e - output.cars['#409eff'].e) / output.fixtures[0].transform.a,
    y: (output.cars['#ef6250'].f - output.cars['#409eff'].f) / output.fixtures[0].transform.d,
  })
  for (const [viewport, zoom] of [
    [{ width: 640, height: 480 }, 1],
    [{ width: 1920, height: 1080 }, 1.35],
    [{ width: 2560, height: 1600 }, 2],
    [{ width: 3840, height: 2160 }, 2.7],
    [{ width: 3440, height: 1440 }, 1.8],
    [{ width: 900, height: 700 }, 1],
  ]) {
    await page.setViewportSize(viewport)
    const arena = page.getByLabel('Bumper Ball arena')
    await expect(arena).toHaveAttribute('width', String(viewport.width / 2))
    await expect(arena).toHaveAttribute('height', String(viewport.height / 2))
    await expect(arena).toHaveCSS('image-rendering', 'pixelated')
    await expect(page.locator('canvas[aria-hidden=true]')).toHaveAttribute('width', String(viewport.width))
    const after = await frame(page)
    expectCentered(after)
    expect(after.fixtures[0].transform.a).toBeCloseTo(zoom / 2, 5)
    // Car and fixtures enlarge together, while HUD text remains unscaled.
    expect(Math.hypot(after.cars['#409eff'].a, after.cars['#409eff'].b)).toBeCloseTo(zoom / 2, 5)
    expect(after.walls).toEqual(before.walls)
    expect(fixtures(after)).toEqual(fixtures(before))
    expect(after.ball).toEqual(before.ball)
    for (const axis of ['x', 'y']) {
      expect(playerPosition(after)[axis]).toBeCloseTo(playerPosition(before)[axis], 3)
      expect(relativeOpponent(after)[axis]).toBeCloseTo(relativeOpponent(before)[axis], 3)
    }
    expect(after.text.map(text => text.value)).toEqual(before.text.map(text => text.value))
  }
})

for (const [turn, reverse] of [['ArrowLeft', 'ArrowDown'], ['a', 's']]) test(`${turn}/${reverse} drives the centered blue player to the fixed top wall`, async ({ page }) => {
  // Render the entire drive; the large viewport can exceed 30 seconds on shared CI.
  test.slow()
  if (turn === 'a') await page.setViewportSize({ width: 2560, height: 1600 })
  await setup(page)
  await page.getByRole('button', { name: 'Quick game', exact: true }).click()
  const before = await frame(page)
  expectCentered(before)
  // Turn toward a clear lane so the test reaches a wall without hitting bumpers.
  await page.keyboard.down(turn)
  await page.clock.runFor(400)
  await page.keyboard.up(turn)
  await page.keyboard.down(reverse)
  await page.clock.runFor(1000)
  const moving = await frame(page)
  expectCentered(moving)
  expect(playerPosition(moving).y).toBeLessThan(playerPosition(before).y - 30)
  expect(moving.cars['#ef6250'].e).not.toBe(before.cars['#ef6250'].e)
  await page.clock.runFor(7000)
  await page.keyboard.up(reverse)
  const atWall = await frame(page)
  expectCentered(atWall)
  expect(playerPosition(atWall).y).toBeLessThan(25)
  expect(playerPosition(atWall).y).toBeGreaterThanOrEqual(15)
})

async function setupController(page, mapping = 'standard') {
  await page.addInitScript(mapping => {
    window.testPad = { index: 1, id: 'Bumper Ball test controller', mapping, connected: true,
      axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [null, window.testPad] })
  }, mapping)
  await setup(page)
  await frame(page)
}

const heading = output => Math.atan2(output.cars['#409eff'].b, output.cars['#409eff'].a)
const angleDelta = (after, before) => Math.atan2(Math.sin(heading(after) - heading(before)), Math.cos(heading(after) - heading(before)))

test('controller navigates menus, starts, turns proportionally without stick throttle, pauses, resumes and exits', async ({ page }) => {
  await setupController(page)
  await expect(page.getByText('RT / R2 forward · LT / L2 reverse', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Quick game', exact: true })).toBeFocused()
  await tap(page, 13)
  await expect(page.getByRole('button', { name: 'Tournament', exact: true })).toBeFocused()
  await page.evaluate(() => { window.testPad.axes[1] = -1 })
  await page.clock.runFor(64)
  await page.evaluate(() => { window.testPad.axes[1] = 0 })
  await expect(page.getByRole('button', { name: 'Quick game', exact: true })).toBeFocused()
  await tap(page, 0)
  await expect(page.getByLabel('Bumper Ball arena')).toBeFocused()
  const initial = await frame(page)
  for (const y of [-1, 1, 0]) {
    await page.evaluate(y => { window.testPad.axes[1] = y; window.testPad.axes[0] = .1 }, y)
    await page.clock.runFor(64)
  }
  const neutral = await frame(page)
  expect(playerPosition(neutral)).toEqual(playerPosition(initial))
  expect(heading(neutral)).toBe(heading(initial))
  await page.evaluate(() => { window.testPad.axes[0] = .59 })
  await page.clock.runFor(160)
  await page.evaluate(() => { window.testPad.axes[0] = 0 })
  const halfTurn = await frame(page)
  await page.evaluate(() => { window.testPad.axes[0] = 1 })
  await page.clock.runFor(160)
  await page.evaluate(() => { window.testPad.axes[0] = 0 })
  const fullTurn = await frame(page)
  expect(angleDelta(halfTurn, neutral)).toBeCloseTo(.32, 2)
  expect(angleDelta(fullTurn, halfTurn)).toBeCloseTo(.64, 2)
  expect(playerPosition(fullTurn)).toEqual(playerPosition(initial))
  expectCentered(fullTurn)
  await tap(page, 9)
  await expect(page.getByRole('dialog', { name: 'Bumper Ball paused', exact: true })).toBeVisible()
  await tap(page, 1)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await tap(page, 9)
  await tap(page, 13)
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeFocused()
  await tap(page, 0)
  await expect(page).toHaveURL(/\/$/)
})

for (const [button, name, direction] of [[7, 'RT', -1], [6, 'LT', 1]]) {
  for (const pressure of [.25, 1]) test(`${name} at ${pressure} pressure drives in the correct direction`, async ({ page }) => {
    await setupController(page)
    await tap(page, 0)
    const before = await frame(page)
    await hold(page, button, .02, 100)
    expect(playerPosition(await frame(page))).toEqual(playerPosition(before))
    await hold(page, button, pressure, 250)
    const after = await frame(page)
    expect((playerPosition(after).x - playerPosition(before).x) * direction).toBeGreaterThan(.5)
    expect(playerPosition(after).y).toBeCloseTo(playerPosition(before).y, 3)
    expect(heading(after)).toBe(heading(before))
    expectCentered(after)
  })
}

test('held stick and partial triggers stay neutral when starting and resuming', async ({ page }) => {
  await setupController(page)
  await page.evaluate(() => {
    window.testPad.axes[0] = .7
    for (const index of [6, 7]) window.testPad.buttons[index] = { pressed: false, value: .25 }
  })
  await tap(page, 0)
  const initial = await frame(page)
  await page.clock.runFor(200)
  expect(playerPosition(await frame(page))).toEqual(playerPosition(initial))
  expect(heading(await frame(page))).toBe(heading(initial))
  // Release, then press pause and driving controls together. Pause wins that frame.
  await page.evaluate(() => {
    window.testPad.axes[0] = 0
    for (const index of [6, 7]) window.testPad.buttons[index] = { pressed: false, value: 0 }
  })
  await frame(page)
  await page.evaluate(() => {
    window.testPad.axes[0] = .7
    window.testPad.buttons[7] = { pressed: false, value: .25 }
    window.testPad.buttons[9] = { pressed: true, value: 1 }
  })
  await frame(page)
  await expect(page.getByRole('dialog', { name: 'Bumper Ball paused', exact: true })).toBeVisible()
  await hold(page, 9, 0)
  await tap(page, 9)
  await page.clock.runFor(200)
  const resumed = await frame(page)
  expect(playerPosition(resumed)).toEqual(playerPosition(initial))
  expect(heading(resumed)).toBe(heading(initial))
  await page.evaluate(() => { window.testPad.axes[0] = 0 })
  await hold(page, 7, 0)
  await hold(page, 7, .25, 250)
  expect(playerPosition(await frame(page)).x).toBeLessThan(playerPosition(initial).x)
})

test('disconnecting or losing focus pauses; reconnecting requires neutral controls before driving', async ({ page }) => {
  await setupController(page)
  await tap(page, 0)
  await page.evaluate(() => { window.testPad.connected = false })
  await frame(page)
  await expect(page.getByRole('dialog', { name: 'Bumper Ball paused', exact: true })).toBeVisible()
  const stopped = await frame(page)
  await page.evaluate(() => {
    window.testPad.connected = true
    window.testPad.axes[0] = 1
    window.testPad.buttons[7] = { pressed: true, value: 1 }
  })
  await frame(page)
  await tap(page, 1)
  await page.clock.runFor(200)
  expect(playerPosition(await frame(page))).toEqual(playerPosition(stopped))
  expect(heading(await frame(page))).toBe(heading(stopped))
  await page.evaluate(() => { window.dispatchEvent(new Event('blur')) })
  await expect(page.getByRole('dialog', { name: 'Bumper Ball paused', exact: true })).toBeVisible()
  await page.evaluate(() => { window.dispatchEvent(new Event('focus')) })
  await frame(page)
  await tap(page, 1)
  expect(playerPosition(await frame(page))).toEqual(playerPosition(stopped))
  await page.evaluate(() => { window.testPad.axes[0] = 0 })
  await hold(page, 7, 0)
  await hold(page, 7, 1, 200)
  expect(playerPosition(await frame(page)).x).toBeLessThan(playerPosition(stopped).x)
})

test('unsupported controllers leave keyboard driving and menu navigation available', async ({ page }) => {
  await setupController(page, '')
  await expect(page.getByText('RT / R2 forward · LT / L2 reverse', { exact: true })).toHaveCount(0)
  await page.keyboard.press('Enter')
  const before = await frame(page)
  await hold(page, 7, 1, 200)
  expect(playerPosition(await frame(page))).toEqual(playerPosition(before))
  await page.keyboard.down('ArrowUp')
  await page.clock.runFor(200)
  await page.keyboard.up('ArrowUp')
  expect(playerPosition(await frame(page)).x).toBeLessThan(playerPosition(before).x)
})

const boostLabel = output => output.text.find(text => text.value.startsWith('BOOST'))?.value

test('Space boosts once per press, shows recharge, and freezes the cooldown while paused', async ({ page }) => {
  await setup(page)
  // Space also activates Play: that press must not carry into the match.
  await page.keyboard.press('Space')
  expect(boostLabel(await frame(page))).toBe('BOOST READY · SPACE')
  await page.keyboard.down('ArrowLeft')
  await page.clock.runFor(390)
  await page.keyboard.up('ArrowLeft')
  const before = await frame(page)
  await page.keyboard.down('Space')
  await page.clock.runFor(300)
  const bursting = await frame(page)
  expect(boostLabel(bursting)).toBe('BOOSTING')
  expect(playerPosition(bursting).y - playerPosition(before).y).toBeGreaterThan(40)
  expectCentered(bursting, .83)
  expect(bursting.fixtures[0].transform.a).toBeLessThan(before.fixtures[0].transform.a)
  await page.clock.runFor(300)
  expect(boostLabel(await frame(page))).toMatch(/^BOOST · 2\.[0-9]s$/)
  await page.keyboard.press('p')
  const paused = await frame(page)
  await page.clock.runFor(5000)
  expect(boostLabel(await frame(page))).toBe(boostLabel(paused))
  await page.keyboard.press('p')
  await page.clock.runFor(3000)
  expect(boostLabel(await frame(page))).toBe('BOOST READY · SPACE')
  // OS key repeat after resuming cannot spend the freshly recharged boost.
  await page.keyboard.down('Space')
  expect(boostLabel(await frame(page))).toBe('BOOST READY · SPACE')
  await page.keyboard.up('Space')
  await page.keyboard.press('Space')
  expect(boostLabel(await frame(page))).toBe('BOOSTING')
})

test('controller A boosts after release, cannot retrigger while held, and respects pause priority', async ({ page }) => {
  await setupController(page)
  await expect(page.locator('.bumper-help')).toContainText('A / × boosts')
  await hold(page, 0, 1, 200)
  expect(boostLabel(await frame(page))).toBe('BOOST READY · A / ×')
  await hold(page, 0, 0)
  await page.evaluate(() => { window.testPad.axes[0] = -1 })
  await page.clock.runFor(390)
  await page.evaluate(() => { window.testPad.axes[0] = 0 })
  const before = await frame(page)
  await hold(page, 0, 1, 300)
  const bursting = await frame(page)
  expect(boostLabel(bursting)).toBe('BOOSTING')
  expect(playerPosition(bursting).y - playerPosition(before).y).toBeGreaterThan(40)
  await page.clock.runFor(3300)
  expect(boostLabel(await frame(page))).toBe('BOOST READY · A / ×')
  await hold(page, 0, 0)
  await page.evaluate(() => {
    for (const index of [0, 9]) window.testPad.buttons[index] = { pressed: true, value: 1 }
  })
  await frame(page)
  await expect(page.getByRole('heading', { name: 'PAUSED', exact: true })).toBeVisible()
  expect(boostLabel(await frame(page))).toBe('BOOST READY · A / ×')
  await hold(page, 9, 0)
  await tap(page, 9)
  expect(boostLabel(await frame(page))).toBe('BOOST READY · A / ×')
  await hold(page, 0, 0)
  await tap(page, 0)
  expect(boostLabel(await frame(page))).toBe('BOOSTING')
})

test('an offscreen goal shows the net, freezes on pause and restarts with a fresh diagonal challenge', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 500 })
  await setup(page)
  await page.keyboard.press('Enter')
  // Let the opponent play out the opening against a parked car. A 100 ms
  // animation frame still simulates six normal driving ticks.
  let output
  for (let elapsed = 0; elapsed < 20000; elapsed += 500) {
    for (let i = 0; i < 5; i++) await page.clock.fastForward(100)
    output = await frame(page)
    if (output.text.some(t => t.value === 'PIP SCORED')) break
  }
  expect(output.text.map(t => t.value)).toContain('PIP SCORED')
  const camera = output.fixtures[0].transform
  const ballX = camera.e + camera.a * output.ball.x
  expect(ballX).toBeGreaterThan(output.width / 2)
  expect(ballX).toBeLessThan(output.width - 15)
  await page.keyboard.press('p')
  const paused = await frame(page)
  await page.clock.runFor(1800)
  const frozen = await frame(page)
  expect(frozen.ball).toEqual(paused.ball)
  expect(frozen.text).toEqual(paused.text)
  await page.keyboard.press('p')
  await page.clock.runFor(1600)
  const next = await frame(page)
  expectCentered(next)
  expect(next.text.map(t => t.value)).toContain('1')
  expect(next.ball).toEqual({ x: 800, y: 500 })
  expect(playerPosition(next).y).toBeGreaterThan(500)
  expect(boostLabel(next)).toBe('BOOST READY · SPACE')
})

test('each CPU strategy has its own driver, paint and car silhouette', async ({ page }) => {
  await page.goto('/bumper-ball')
  const rival = page.locator('.cpu-rival')
  const silhouettes = new Set()
  for (const [role, driver, car, color] of [
    ['Classic', 'Pip the beagle', 'Soda Pop', 0xf1423e],
    ['Striker', 'Kit the fox', 'Hotwire', 0xff631f],
    ['Keeper', 'Gus the bear', 'Lockbox', 0xcf2048],
    ['Banker', 'Dot the raccoon', 'Ricochet', 0xff4383],
  ]) {
    await page.getByRole('radio', { name: role }).click()
    await expect(rival.getByRole('img', { name: driver })).toBeVisible()
    await expect(rival).toContainText(car)
    const { paint, area } = await rival.locator('canvas').evaluate((canvas, color) => {
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
      let paint = 0, area = 0
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] < 240) continue // Ignore the shadow.
        area++
        if ((pixels[i] << 16 | pixels[i + 1] << 8 | pixels[i + 2]) === color) paint++
      }
      return { paint, area }
    }, color)
    expect(paint).toBeGreaterThan(100)
    silhouettes.add(area)
  }
  expect(silhouettes.size).toBe(4)
})

test('a bank shot replay freezes during pause and Space skips without boosting the new kickoff', async ({ page }) => {
  await setup(page)
  const banker = page.getByRole('radio', { name: 'Banker' })
  await banker.click()
  await expect(banker).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Enter')
  const replaying = output => output.text.some(t => t.value.startsWith('REPLAY'))
  let output
  for (let i = 0; i < 30; i++) {
    for (let j = 0; j < 5; j++) await page.clock.fastForward(100)
    output = await frame(page)
    if (replaying(output)) break
  }
  expect(replaying(output)).toBe(true)
  expect(output.fixtures[0].transform.a).toBeLessThan(.5)
  await page.keyboard.press('p')
  const paused = await frame(page)
  await page.clock.runFor(4800)
  expect((await frame(page)).ball).toEqual(paused.ball)
  await page.keyboard.press('p')
  expect(replaying(await frame(page))).toBe(true)
  await page.keyboard.press('Space')
  const resumed = await frame(page)
  expect(replaying(resumed)).toBe(false)
  expect(boostLabel(resumed)).toBe('BOOST READY · SPACE')
  expect(resumed.text.map(t => t.value)).toContain('DOT · BANKER')
  expect(resumed.ball).toEqual({ x: 800, y: 500 })
})

for (const pad of [false, true]) test(`${pad ? 'X / square' : 'Shift'} swings the back of a moving car around`, async ({ page }) => {
  if (pad) await setupController(page)
  else await setup(page)
  if (pad) {
    await expect(page.locator('.bumper-help')).toContainText('X / □ slides')
    await tap(page, 0)
  } else await page.keyboard.press('Enter')
  await page.keyboard.down('ArrowLeft')
  await page.clock.runFor(400)
  await page.keyboard.up('ArrowLeft')
  await page.keyboard.press('Space')
  await page.clock.runFor(320)
  const before = await frame(page)
  await page.keyboard.down('ArrowLeft')
  if (pad) await hold(page, 2, 1, 160)
  else {
    await page.keyboard.down('Shift')
    await page.clock.runFor(160)
  }
  // Ordinary steering covers at most .768 radians during these 192 ms.
  expect(Math.abs(angleDelta(await frame(page), before))).toBeGreaterThan(.95)
})

test('garage previews, saves and drives a controller-selected car and paint', async ({ page }) => {
  await setupController(page)
  const garage = page.getByRole('button', { name: 'Garage' })
  await tap(page, 13)
  await tap(page, 13)
  await expect(garage).toBeFocused()
  await tap(page, 0)
  const radio = name => page.getByRole('radio', { name, exact: true })
  const preview = () => radio('Comet').locator('canvas').evaluate(c => c.toDataURL())
  const initial = await preview()
  await tap(page, 15)
  await tap(page, 0)
  await expect(radio('Comet')).toHaveAttribute('aria-checked', 'true')
  await tap(page, 13)
  await tap(page, 0)
  await expect(radio('Lagoon')).toHaveAttribute('aria-checked', 'true')
  expect(await preview()).not.toBe(initial)
  await tap(page, 13)
  await expect(page.getByRole('button', { name: 'Use Comet' })).toBeFocused()
  await tap(page, 0)
  await expect(garage).toHaveAttribute('title', 'Comet · Lagoon')
  await page.clock.resume()
  await page.reload()
  await expect(garage).toBeVisible()
  await page.clock.pauseAt(new Date('2026-01-01T02:00:00Z'))
  await garage.click()
  await expect(radio('Comet')).toHaveAttribute('aria-checked', 'true')
  await expect(radio('Lagoon')).toHaveAttribute('aria-checked', 'true')
  await radio('Ox').click()
  await page.keyboard.press('Escape')
  await expect(garage).toHaveAttribute('title', 'Comet · Lagoon')
  await page.keyboard.press('Enter')
  await frame(page)
  await page.keyboard.press('Space')
  await page.clock.runFor(620)
  expect(boostLabel(await frame(page))).toMatch(/^BOOST · 3\.[0-9]s$/)
})

test('tournament entry locks the car and preserves the quick game rival after explicit withdrawal', async ({ page }) => {
  await setupController(page)
  const button = name => page.getByRole('button', { name, exact: true })
  await page.getByRole('radio', { name: 'Keeper' }).click()
  await tap(page, 13)
  await tap(page, 0)
  await expect(button('Start tournament')).toBeFocused()
  await expect(page.getByRole('listitem')).toHaveCount(6)
  const bracket = page.locator('.cup-bracket')
  const entrants = await bracket.locator('svg').evaluateAll(icons => icons.map(icon => icon.getAttribute('aria-label')))
  expect(new Set(entrants).size).toBe(3)
  const rival = await bracket.locator('[aria-current] div:last-child').evaluate(row =>
    [row.querySelector('span').textContent, row.querySelector('small').textContent].join(' · ').toUpperCase())
  await button('Garage').click()
  await page.getByRole('radio', { name: 'Ox' }).click()
  await page.getByRole('radio', { name: 'Orchid' }).click()
  await button('Use Ox').click()
  await expect(page.locator('.cup-car')).toContainText('Ox · Orchid')
  expect(await bracket.locator('svg').evaluateAll(icons => icons.map(icon => icon.getAttribute('aria-label')))).toEqual(entrants)
  await tap(page, 0)
  expect((await frame(page)).text.map(entry => entry.value)).toContain(rival)
  await page.keyboard.press('Escape')
  await expect(button('Resume')).toBeFocused()
  await expect(button('Garage')).toHaveCount(0)
  await frame(page)
  await tap(page, 13)
  await tap(page, 0)
  await expect(button('Stay in tournament')).toBeFocused()
  await tap(page, 1)
  await expect(button('Resume')).toBeFocused()
  await button('Withdraw').click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Withdraw' }).click()
  await expect(button('Quick game')).toBeFocused()
  await expect(page.getByRole('radio', { name: 'Keeper' })).toHaveAttribute('aria-checked', 'true')
  await button('Quick game').click()
  expect((await frame(page)).text.map(entry => entry.value)).toContain('GUS · KEEPER')
})
