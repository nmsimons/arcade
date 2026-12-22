import { test, expect } from './helpers/test.mjs'
import { advanceFlight, installFlightClock, pauseFlight } from './helpers/chopperValley.mjs'
import { saveKey, workingSession } from '../../src/games/chopperValley/autosave.ts'
import { stand } from '../../src/games/chopperValley/footwork.ts'
import { doorway } from '../../src/games/chopperValley/pilot.ts'
import { truckStep } from '../../src/games/chopperValley/pickup.ts'

async function save(page) {
  return page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pagehide'))
    return JSON.parse(localStorage.getItem('chopper-valley:blackwood:day:1')).state
  })
}

test('the pilot can greet Daisy in the cabin using X and resume the same moment', async ({ page }, info) => {
  await page.setViewportSize({ width: 1100, height: 680 })
  await installFlightClock(page)
  await page.goto('/chopper-valley/blackwood')
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-day', '1', { timeout: 15000 })
  await pauseFlight(page)
  await advanceFlight(page, 2800)
  await expect(hud).toHaveAttribute('data-room', 'Pilot’s Cabin')
  // A short walk leaves the pilot in range of both the bed and Daisy.
  await page.keyboard.down('w')
  await advanceFlight(page, 530)
  await page.keyboard.up('w')
  await advanceFlight(page, 610)
  await page.keyboard.press('x')
  await advanceFlight(page, 1160)
  await expect(page.getByText('Daily report', { exact: true })).toBeHidden()
  const before = await save(page)
  expect(before.daisy.pet).toBeGreaterThan(0.7)
  expect(before.daisy.sit).toBeGreaterThan(0.87)
  expect(Math.abs(before.daisy.x - before.pilot.x)).toBeGreaterThan(0.55)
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
  expect(after.daisy.pet).toBeGreaterThan(before.daisy.pet)
  expect(after.daisy.x).toBeCloseTo(before.daisy.x, 2)
  await page.keyboard.down('a')
  await advanceFlight(page, 260)
  await page.keyboard.up('a')
  expect((await save(page)).daisy.pet).toBe(0)
})

for (const truck of [false, true]) {
  test(
    'call Daisy out of the ' + (truck ? 'pickup with D-pad left' : 'helicopter with Z'),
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
      Object.assign(f.daisy, { x: mark.x - Number(truck), y: mark.y + Number(!truck), z: 0, nap: 0, awake: true })
      f.rooms.resume(f, 0)
      session.save()
      await page.setViewportSize({ width: truck ? 980 : 1100, height: 640 })
      await installFlightClock(page)
      await page.addInitScript(
        ([key, data, controller]) => {
          if (!localStorage.getItem(key)) localStorage.setItem(key, data)
          if (!controller) return
          const pad = (window.pad = {
            index: 0,
            id: 'Blackwood',
            connected: true,
            mapping: 'standard',
            axes: [0, 0, 0, 0],
            buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
          })
          Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] })
        },
        [saveKey, saved, truck],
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
          await advanceFlight(page, 100)
        }
      }
      await page.goto('/chopper-valley/blackwood')
      await expect(page.locator('canvas[data-day]')).toHaveAttribute('data-day', '1', { timeout: 15000 })
      await pauseFlight(page)
      await advanceFlight(page, 300)
      await press(3, 'e')
      await advanceFlight(page, 4500)
      expect((await save(page)).daisy.ride.stage).toBe('riding')
      await press(3, 'e')
      await advanceFlight(page, 4150)
      const tip = page.locator('.chopper-valley-tip')
      await expect(tip).toContainText(truck ? 'D-pad ← Call Daisy out' : 'Z Call Daisy out')
      if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath('waiting.png') })
      const before = await save(page)
      expect(before.pilot.mode).toBe('walking')
      expect(before.daisy.ride.stage).toBe('riding')
      await press(14, 'z')
      await advanceFlight(page, 1410)
      const middle = await save(page)
      expect(middle.daisy.ride.stage).toBe('leaving')
      expect(middle.daisy.ride.door).toBe(1)
      expect(middle.daisy.ride.side).toBe(truck ? -1 : 1)
      await advanceFlight(page, 2490)
      const after = await save(page)
      expect(after.daisy.ride).toBeUndefined()
      expect(after.pilot.mode).toBe('walking')
      expect(after.sliders).toEqual(before.sliders)
      expect(after.kit).toEqual(before.kit)
      expect(Math.hypot(after.pilot.x - after.daisy.x, after.pilot.y - after.daisy.y)).toBeLessThan(1.65)
      if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath('together.png') })
    },
  )
}
