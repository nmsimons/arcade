import { test, expect } from './helpers/test.mjs'
import { advanceFlight, installFlightClock, pauseFlight, simulateFlight, startOnDayOne } from './helpers/chopperValley.mjs'
import { saveKey, workingSession } from '../../src/games/chopperValley/autosave.ts'
import { stand } from '../../src/games/chopperValley/footwork.ts'
import { doorway } from '../../src/games/chopperValley/pilot.ts'
import { truckStep } from '../../src/games/chopperValley/pickup.ts'
import { streetGround } from '../../src/games/chopperValley/valley.ts'

// Exterior views from the cabin can include the entire forest on software GL.
test.describe.configure({ timeout: 90_000 })

async function save(page) {
  return page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pagehide'))
    return JSON.parse(localStorage.getItem('chopper-valley:blackwood:day:2')).state
  })
}

test('the pilot can greet Pepper in the cabin using X and resume the same moment', async ({ page }, info) => {
  await page.setViewportSize({ width: 1100, height: 680 })
  await installFlightClock(page, { deferFirstDraw: true })
  await startOnDayOne(page)
  await page.goto('/chopper-valley/blackwood')
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-day', '1', { timeout: 15000 })
  await pauseFlight(page)
  await advanceFlight(page, 2800)
  await expect(hud).toHaveAttribute('data-room', 'Pilot’s Cabin')
  // A short walk leaves the pilot in range of both the bed and Pepper.
  await page.keyboard.down('w')
  await advanceFlight(page, 530)
  await page.keyboard.up('w')
  await advanceFlight(page, 610)
  await page.keyboard.press('x')
  await advanceFlight(page, 1160)
  await expect(page.getByText('Daily report', { exact: true })).toBeHidden()
  const before = await save(page)
  expect(before.pepper.pet).toBeGreaterThan(0.7)
  expect(before.pepper.sit).toBeGreaterThan(0.87)
  expect(Math.abs(before.pepper.x - before.pilot.x)).toBeGreaterThan(0.55)
  if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath('greeting.png') })
  await page.reload()
  await expect
    .poll(
      async () => {
        await page.clock.runFor(120)
        return hud.count()
      },
      { timeout: 15000, intervals: [80, 120, 250] },
    )
    .toBe(1)
  await advanceFlight(page, 320)
  const after = await save(page)
  expect(after.pepper.pet).toBeGreaterThan(before.pepper.pet)
  expect(after.pepper.x).toBeCloseTo(before.pepper.x, 2)
  await page.keyboard.down('a')
  await advanceFlight(page, 260)
  await page.keyboard.up('a')
  expect((await save(page)).pepper.pet).toBe(0)
})

test('from the cabin, pick up the ball, toss to Pepper, take it back and aim a full throw', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1080, height: 648 })
  await installFlightClock(page, { deferFirstDraw: true })
  await startOnDayOne(page)
  await page.goto('/chopper-valley/blackwood')
  await expect(page.locator('canvas[data-day]')).toHaveAttribute('data-day', '1', { timeout: 15000 })
  await pauseFlight(page)
  await advanceFlight(page, 2800)
  // Walk through the cabin door and stop on the path beside the ball.
  await page.keyboard.down('w')
  await simulateFlight(page, 510)
  await page.keyboard.down('a')
  await simulateFlight(page, 780)
  await page.keyboard.up('a')
  await simulateFlight(page, 4760)
  await page.keyboard.up('w')
  await advanceFlight(page, 460)
  const tip = page.locator('.chopper-valley-tip')
  await expect(tip).toContainText('X Pick up ball')
  await page.keyboard.down('x')
  await advanceFlight(page, 1800)
  await page.keyboard.up('x')
  await expect(tip).toContainText('Hold to throw farther')
  expect((await save(page)).ball.place).toBe('hand')
  if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath('carry.png') })
  await page.keyboard.press('x')
  await advanceFlight(page, 475)
  const first = await save(page)
  expect(first.ball.place).toBe('flying')
  const speed = ({ vx, vy }) => Math.hypot(vx, vy)
  expect(speed(first.ball)).toBeLessThan(5)
  await advanceFlight(page, 5800)
  await expect(tip).toContainText('Take ball from Pepper')
  expect((await save(page)).ball.place).toBe('mouth')
  await page.keyboard.press('x')
  await advanceFlight(page, 1300)
  const waiting = await save(page)
  expect(waiting.ball.place).toBe('hand')
  // Switch to a standard pad. X aims and releases without opening
  // the chart. A normal keyboard walk can still steer the wind-up.
  await page.evaluate(installPad)
  await simulateFlight(page, 250)
  await page.evaluate(() => {
    window.pad.buttons[2] = { pressed: true, value: 1 }
  })
  await page.keyboard.down('a')
  await advanceFlight(page, 1060)
  await expect(tip).toContainText('Release X')
  const ready = await save(page)
  expect(ready.ball.play.power).toBe(1)
  expect(Math.cos(ready.pilot.yaw - waiting.pilot.yaw)).toBeLessThan(0.54)
  if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath('aim.png') })
  await page.keyboard.up('a')
  await page.evaluate(() => {
    window.pad.buttons[2] = { pressed: false, value: 0 }
  })
  await advanceFlight(page, 290)
  const second = await save(page)
  expect(second.ball.place).toBe('flying')
  expect(speed(second.ball)).toBeGreaterThan(2 * speed(first.ball))
  expect(Math.cos(Math.atan2(second.ball.vy, second.ball.vx) - ready.pilot.yaw)).toBeGreaterThan(0.995)
})

function installPad() {
  const pad = (window.pad = {
    index: 0,
    id: 'Blackwood',
    connected: true,
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
  })
  Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] })
}

test('when the driver’s door is blocked the pilot slides across from the passenger side and drives away', async ({ page }, info) => {
  let saved = null
  const session = workingSession({ getItem: () => saved, setItem: (_, value) => (saved = value) })
  const f = session.flight
  f.time = 5
  Object.assign(f.truck, { x: -18, y: 12, c: 1, s: 0, z: streetGround(-18, 12) })
  const mark = truckStep(f.truck, 1)
  Object.assign(f.pilot, mark, { z: f.truck.z })
  stand(f.pilot)
  Object.assign(f.pepper, { x: mark.x - 1.13, y: mark.y - 0.13, z: f.truck.z, nap: 0, awake: true })
  f.rooms.resume(f, 0)
  session.save()
  await page.setViewportSize({ width: 1100, height: 680 })
  await installFlightClock(page, { deferFirstDraw: true })
  await page.addInitScript(([key, data]) => localStorage.setItem(key, data), [saveKey, saved])
  await startOnDayOne(page)
  await page.goto('/chopper-valley/blackwood')
  await expect(page.locator('canvas[data-day]')).toHaveAttribute('data-day', '1', { timeout: 15000 })
  await pauseFlight(page)
  const tip = page.locator('.chopper-valley-tip')
  await advanceFlight(page, 400)
  await expect(tip).toContainText('Drive SUV')
  await page.keyboard.press('e')
  for (const time of [1700, 700, 500, 600, 2200]) {
    await advanceFlight(page, time)
    if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath(`across-${time}.png`) })
  }
  await expect(tip).toContainText('Exit SUV')
  await expect(tip).not.toContainText('Passenger seat')
  await page.keyboard.down('w')
  await advanceFlight(page, 1400)
  await page.keyboard.up('w')
  const { truck, pepper } = await save(page)
  expect(Math.hypot(truck.x + 18, truck.y - 12)).toBeGreaterThan(1)
  expect(truck.shotgun).toBe(false)
  expect(pepper.ride.side).toBe(1)
})

for (const driving of [true, false]) test(driving
  ? 'a throttle held while getting in drives straight off, with nothing to release first'
  : 'a stick held while the job board closes walks straight on, with nothing to release first', async ({ page }) => {
  let saved = null
  const session = workingSession({ getItem: () => saved, setItem: (_, value) => (saved = value) })
  const f = session.flight
  f.time = 5
  Object.assign(f.truck, { x: 363, y: 119, z: streetGround(363, 119), c: 1, s: 0 })
  const mark = truckStep(f.truck, -1)
  Object.assign(f.pilot, mark, { z: f.truck.z })
  stand(f.pilot)
  Object.assign(f.pepper, { x: mark.x - 1.13, y: mark.y - 0.13, z: f.truck.z, nap: 0, awake: true })
  f.rooms.resume(f, 0)
  session.save()
  await page.setViewportSize({ width: 1100, height: 680 })
  await installFlightClock(page, { deferFirstDraw: true })
  await page.addInitScript(installPad)
  await page.addInitScript(([key, data]) => localStorage.setItem(key, data), [saveKey, saved])
  await startOnDayOne(page)
  await page.goto('/chopper-valley/blackwood')
  await expect(page.locator('canvas[data-day]')).toHaveAttribute('data-day', '1', { timeout: 15000 })
  await pauseFlight(page)
  const press = (i, pressed) => page.evaluate(([i, pressed]) => {
    window.pad.buttons[i] = { pressed, value: Number(pressed) }
  }, [i, pressed])
  await advanceFlight(page, 400)
  if (driving) {
    // Y, then the throttle, held all the way into the seat.
    await press(3, true)
    await simulateFlight(page, 100)
    await press(3, false)
    await press(7, true)
    await advanceFlight(page, 6500)
    await expect(page.getByText(/Release (controls|RT)/)).toHaveCount(0)
    const { truck } = await save(page)
    expect(truck.x - f.truck.x).toBeGreaterThan(2)
    return
  }
  const before = (await save(page)).pilot
  expect(before.mode).toBe('walking')
  await press(12, true)
  await simulateFlight(page, 100)
  await press(12, false)
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.evaluate(() => { window.pad.axes[0] = -1 })
  await simulateFlight(page, 100)
  await press(1, true)
  await simulateFlight(page, 200)
  await expect(page.getByRole('dialog')).toBeHidden()
  // B is still down from closing the board and the stick was never centred.
  await advanceFlight(page, 1000)
  await expect(page.getByText(/Release (controls|RT)/)).toHaveCount(0)
  const after = (await save(page)).pilot
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(1)
})

test('right-hand Y boards as a passenger and the triggers cannot drive Pepper’s SUV', async ({ page }, info) => {
  let saved = null
  const session = workingSession({ getItem: () => saved, setItem: (_, value) => (saved = value) })
  const f = session.flight
  f.time = 5
  const mark = truckStep(f.truck, 1)
  Object.assign(f.pilot, mark, { z: 0 })
  stand(f.pilot)
  Object.assign(f.pepper, { x: mark.x - 1.13, y: mark.y - 0.13, z: 0, nap: 0, awake: true })
  f.rooms.resume(f, 0)
  session.save()
  await page.setViewportSize({ width: 1100, height: 680 })
  await installFlightClock(page, { deferFirstDraw: true })
  await page.addInitScript(installPad)
  await page.addInitScript(([key, data]) => localStorage.setItem(key, data), [saveKey, saved])
  await startOnDayOne(page)
  await page.goto('/chopper-valley/blackwood')
  await expect(page.locator('canvas[data-day]')).toHaveAttribute('data-day', '1', { timeout: 15000 })
  await pauseFlight(page)
  const tip = page.locator('.chopper-valley-tip')
  const button = async (i, pressed) => {
    await page.evaluate(([i, pressed]) => {
      window.pad.buttons[i] = { pressed, value: Number(pressed) }
    }, [i, pressed])
    // Only the controller state changes here. Keep every simulation tick
    // and draw the world at the boarding and exit checkpoints.
    await simulateFlight(page, 100)
  }
  await advanceFlight(page, 400)
  await expect(tip).toContainText('Ride shotgun')
  await button(3, true)
  await button(3, false)
  await advanceFlight(page, 4800)
  await expect(tip).toContainText('Passenger seat')
  await expect(tip).toContainText('Exit SUV')
  if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath('shotgun.png') })
  for (const trigger of [7, 6]) {
    await button(trigger, true)
    await simulateFlight(page, 1000)
    await button(trigger, false)
    const { truck, pepper } = await save(page)
    expect([truck.x, truck.y, truck.power, truck.speed]).toEqual([f.truck.x, f.truck.y, 0, 0])
    expect(pepper.ride.side).toBe(-1)
    expect(pepper.ride.atWheel).toBe(1)
  }
  await button(3, true)
  await button(3, false)
  await advanceFlight(page, 3700)
  const after = await save(page)
  expect(after.pilot.mode).toBe('walking')
  expect(after.pepper.ride).toBeUndefined()
})

for (const truck of [false, true]) {
  test(
    'call Pepper out of the ' + (truck ? 'pickup with D-pad left' : 'helicopter with Z'),
    async ({ page }, info) => {
      let saved = null
      const session = workingSession({
        getItem: () => saved,
        setItem: (_, value) => {
          saved = value
        },
      })
      const f = session.flight
      f.time = 5
      if (truck) Object.assign(f.truck, { x: 363, y: 94 })
      else Object.assign(f, { x: -677, y: 54 })
      const mark = truck ? truckStep(f.truck, -1) : doorway(f, 1)
      Object.assign(f.pilot, mark, { z: 0, yaw: truck ? Math.PI / 2 : Math.PI })
      stand(f.pilot)
      Object.assign(f.pepper, { x: mark.x - Number(truck), y: mark.y + Number(!truck), z: 0, nap: 0, awake: true })
      f.rooms.resume(f, 0)
      session.save()
      await page.setViewportSize({ width: truck ? 980 : 1100, height: 640 })
      await installFlightClock(page, { deferFirstDraw: true })
      if (truck) await page.addInitScript(installPad)
      await page.addInitScript(
        ([key, data]) => {
          if (!localStorage.getItem(key)) localStorage.setItem(key, data)
        },
        [saveKey, saved],
      )
      const press = async (button, key) => {
        if (!truck) return page.keyboard.press(key)
        for (const pressed of [true, false]) {
          await page.evaluate(
            ([button, pressed]) => {
              window.pad.buttons[button] = { pressed, value: Number(pressed) }
            },
            [button, pressed],
          )
          await simulateFlight(page, 100)
        }
      }
      await startOnDayOne(page)
      await page.goto('/chopper-valley/blackwood')
      await expect(page.locator('canvas[data-day]')).toHaveAttribute('data-day', '1', { timeout: 15000 })
      await pauseFlight(page)
      await advanceFlight(page, 300)
      await press(3, 'e')
      await advanceFlight(page, 4500)
      expect((await save(page)).pepper.ride.stage).toBe('riding')
      await press(3, 'e')
      await advanceFlight(page, 4150)
      const tip = page.locator('.chopper-valley-tip')
      await expect(tip).toContainText(truck ? 'D-pad ← Call Pepper out' : 'Z Call Pepper out')
      if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath('waiting.png') })
      const before = await save(page)
      expect(before.pilot.mode).toBe('walking')
      expect(before.pepper.ride.stage).toBe('riding')
      await press(14, 'z')
      await advanceFlight(page, 1410)
      const middle = await save(page)
      expect(middle.pepper.ride.stage).toBe('leaving')
      expect(middle.pepper.ride.door).toBe(1)
      expect(middle.pepper.ride.side).toBe(truck ? -1 : 1)
      await advanceFlight(page, 2490)
      const after = await save(page)
      expect(after.pepper.ride).toBeUndefined()
      expect(after.pilot.mode).toBe('walking')
      expect(after.sliders).toEqual(before.sliders)
      expect(after.kit).toEqual(before.kit)
      expect(Math.hypot(after.pilot.x - after.pepper.x, after.pilot.y - after.pepper.y)).toBeLessThan(1.65)
      if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath('together.png') })
    },
  )
}
