import { test, expect } from './helpers/test.mjs'
import dialogue from '../../src/games/chopperValley/dialogue.json' with { type: 'json' }
import { advanceFlight, installFlightClock, pauseFlight, presentFlight, talkInPerson } from './helpers/chopperValley.mjs'
import { scenes } from '../../src/games/chopperValley/summerDialogue.ts'
import { saveKey, summerSession } from '../../src/games/chopperValley/autosave.ts'
import { firstMorning } from '../../src/games/chopperValley/workingDay.ts'
import { newSummer } from '../../src/games/chopperValley/season.ts'
import { summerPlan } from '../../src/games/chopperValley/summerSchedule.ts'
import { stand } from '../../src/games/chopperValley/footwork.ts'
import { stageWork } from '../../src/games/chopperValley/dailyLife.ts'
import { cabinClearing, dipBars, pullUpBar, riverside, turnoff } from '../../src/games/chopperValley/district.ts'
import { worldPoint } from '../../src/games/chopperValley/buildings/axes.ts'
import { sill } from '../../src/games/chopperValley/buildings/rooms.ts'
import { yard } from '../../src/games/chopperValley/home.ts'
import { porch } from '../../src/games/chopperValley/turnoff.ts'

test.describe.configure({ timeout: 90_000 })

const home = { stage: 'home', roof: 'fixed', stove: 'fixed' }
async function visit(page, cabin, position, inside = false, extras, number = 10) {
  const season = { ...newSummer(7), cabin, ...(extras && { owned: 9, owing: 0, extras }) }
  season.plan = summerPlan(season, number)
  const store = {
    data: JSON.stringify({ morning: { ...firstMorning(), number, season, ...(extras && { balance: 500000 }) } }),
    getItem() { return this.data },
    setItem(_, value) { this.data = value },
  }
  const session = summerSession(store)
  const f = session.flight
  f.time = 20
  Object.assign(f.truck, { ...yard, c: 1, s: 0 })
  const start = typeof position === 'function' ? position(f) : position
  Object.assign(f.pilot, { yaw: Math.PI / 2, z: turnoff.z + (inside ? sill : 0) }, start)
  stand(f.pilot)
  f.rooms.resume(f, 0)
  session.save()
  await page.setViewportSize({ width: 1024, height: 640 })
  await installFlightClock(page)
  await page.addInitScript(([key, data]) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, data)
  }, [saveKey, store.data])
  await page.goto('/chopper-valley/blackwood')
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-day', String(number), { timeout: 15000 })
  await pauseFlight(page)
  await advanceFlight(page, 900)
  return hud
}

test('Kit reads the mail on Evie’s couch at Bell Cottage', async ({ page }, info) => {
  const hud = await visit(page, undefined, f => {
    f.day.dusk = f.time
    stageWork(f, f.staff.find(a => a.profile.id === 'kit'), 'evening')
    return { ...worldPoint(riverside.cottage.lot, -1.35, 1.68), z: sill }
  })
  await expect(hud).toHaveAttribute('data-room', 'Lounge')
  await expect(page.locator('body')).toContainText('Reading the mail on Evie’s couch')
  await page.screenshot({ path: info.outputPath('evie.png') })
})

test('the cabin sits above the bends between the hayfields', async ({ page }, info) => {
  const hud = await visit(page, undefined, f => {
    Object.assign(f, { x: -66, y: 192, z: 138, yaw: 1.65, grounded: false, rpm: 1, lever: .55 })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
    return { mode: 'seated', focus: 0 }
  })
  await expect(hud).toHaveAttribute('data-flight', 'flying')
  await page.setViewportSize({ width: 1536, height: 960 })
  await page.keyboard.press('p')
  await advanceFlight(page, 400)
  await expect(page.getByRole('button', { name: 'Resume flight' })).toBeHidden()
  await page.screenshot({ path: info.outputPath('hill.png') })
})

test('a gentle descent onto the unmarked grass by the cabin incurs no fine', async ({ page }, info) => {
  const hud = await visit(page, { stage: 'home', roof: 'fixed', stove: 'fixed' }, f => {
    Object.assign(f, cabinClearing, { yaw: .45, z: cabinClearing.z + .2, vz: -.58, grounded: false, rpm: 1, lever: .45 })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
    return { mode: 'seated', focus: 0 }
  })
  await expect(hud).toHaveAttribute('data-flight', 'flying')
  await page.keyboard.press('p')
  await advanceFlight(page, 1200)
  await expect(hud).toHaveAttribute('data-flight', 'landed')
  await expect(page.locator('.valley-task')).not.toContainText(/fine|Repairs needed/)
  await page.screenshot({ path: info.outputPath('clearing.png') })
})

test('Before the Rain sends Jason to the kitchen and back to Ruth with the tin', async ({ page }, info) => {
  await visit(page, undefined, worldPoint(turnoff, 1.91, -.98), true)
  await page.keyboard.press('j')
  await advanceFlight(page, 200)
  await expect(page.getByText(/Before the Rain/)).toBeVisible()
  await page.getByRole('button', { name: 'Help Ruth' }).click()
  await advanceFlight(page, 400)
  await expect(page.locator('body')).toContainText('Pick up Ruth’s photographs')
  await page.screenshot({ path: info.outputPath('tin.png') })
  await page.keyboard.press('e')
  await advanceFlight(page, 300)
  await expect(page.locator('body')).toContainText('porch swing')
  await page.keyboard.press('j')
  await advanceFlight(page, 200)
  await expect(page.getByText(/Give the tin to Ruth Cole/)).toBeVisible()
})

test('Ruth offers the place before Jason decides to take the key', async ({ page }, info) => {
  await visit(page, { stage: 'found' }, f => {
    const ruth = f.staff.find(p => p.profile.id === 'ruth')
    return { x: ruth.x - 1, y: ruth.y, z: ruth.z }
  }, true)
  await page.keyboard.press('e')
  await advanceFlight(page, 320)
  await expect(page.locator('body')).toContainText('when it rains')
  await page.screenshot({ path: info.outputPath('offer.png') })
  await page.keyboard.press('e')
  await advanceFlight(page, 320)
  await expect(page.locator('body')).toContainText('Pike Hardware has the grate')
})

test('Bo offers two separate home upgrades at bedtime', async ({ page }, info) => {
  await visit(page, home, worldPoint(turnoff, -1.933, -2.487), true, {})
  await page.keyboard.press('e')
  await advanceFlight(page, 300)
  const gym = page.getByRole('button', { name: /Outdoor gym/ })
  const pad = page.getByRole('button', { name: /Home helipad/ })
  await gym.click()
  await expect(gym).toHaveAttribute('aria-pressed', 'true')
  await pad.click()
  await expect(gym).toHaveAttribute('aria-pressed', 'false')
  await expect(pad).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: info.outputPath('orders.png') })
  await page.getByRole('button', { name: 'Sleep until morning' }).click()
  await advanceFlight(page, 4500)
  await page.keyboard.press('j')
  await advanceFlight(page, 160)
  await expect(page.getByText(/pump is on the west side/)).toBeVisible()
})

test('the new parallel bars are usable alongside the pull-up bar', async ({ page }, info) => {
  const hud = await visit(page, home, { x: dipBars.x, y: dipBars.y - 1.02 }, false, { gym: true })
  await expect(page.locator('body')).toContainText('Do dips')
  await page.keyboard.press('e')
  await advanceFlight(page, 1600)
  await expect(hud).toHaveAttribute('data-motion', 'dips')
  await page.screenshot({ path: info.outputPath('dips.png') })
})

test('the paid helipad sits in the clearing with the windsock and bowser', async ({ page }, info) => {
  const hud = await visit(page, home, f => {
    Object.assign(f, cabinClearing, { x: cabinClearing.x + 5, y: cabinClearing.y - 9, yaw: 1.48, z: cabinClearing.z + 16, grounded: false, rpm: 1, lever: .55 })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
    return { mode: 'seated', focus: 0 }
  }, false, { helipad: true, gym: true })
  await expect(hud).toHaveAttribute('data-flight', 'flying')
  await page.setViewportSize({ width: 1344, height: 840 })
  await page.keyboard.press('p')
  await advanceFlight(page, 350)
  await expect(page.locator('.valley-task')).toContainText('Day off')
  await expect(page.locator('body')).not.toContainText('shut down')
  await page.screenshot({ path: info.outputPath('helipad.png') })
})

test('Jason can stop at the outdoor bar and step down whenever he likes', async ({ page }, info) => {
  const hud = await visit(page, home, { x: pullUpBar.x, y: pullUpBar.y - .52 }, false, { gym: true })
  await page.keyboard.press('e')
  await advanceFlight(page, 1180)
  await expect(hud).toHaveAttribute('data-motion', 'pull-ups')
  await page.screenshot({ path: info.outputPath('workout.png') })
  await page.keyboard.press('e')
  await advanceFlight(page, 200)
  await expect(hud).toHaveAttribute('data-motion', 'ground')
  await page.screenshot({ path: info.outputPath('yard.png') })
  await page.keyboard.press('j')
  await advanceFlight(page, 250)
  await expect(page.getByText(/No rent due/)).toBeVisible()
})

test('roofing comes off the SUV at the porch and the job board remembers the remaining repair', async ({ page }, info) => {
  await visit(page, { stage: 'key', roof: 'loaded' }, { x: porch.x, y: porch.y - 1.85 })
  await page.screenshot({ path: info.outputPath('before.png') })
  await page.keyboard.down('s')
  await advanceFlight(page, 270)
  await page.keyboard.up('s')
  await advanceFlight(page, 250)
  await page.keyboard.press('e')
  await advanceFlight(page, 300)
  await expect(page.locator('body')).toContainText('Roof patched')
  await page.screenshot({ path: info.outputPath('patched.png') })
  await page.keyboard.press('j')
  await advanceFlight(page, 200)
  await expect(page.getByText(/a stove grate at the front of Pike Hardware/)).toBeVisible()
  await page.screenshot({ path: info.outputPath('board.png') })
})

test('the sliding door at the foot of the bed leads directly into the bathroom', async ({ page }, info) => {
  const hud = await visit(page, { stage: 'home', roof: 'fixed', stove: 'fixed' }, worldPoint(turnoff, -3.24, -.74), true)
  await expect(hud).toHaveAttribute('data-room', 'Bedroom')
  // The restored camera faces the headboard, with the bathroom below it.
  await page.keyboard.down('s')
  await advanceFlight(page, 640)
  await page.keyboard.up('s')
  await expect(hud).toHaveAttribute('data-room', 'Bathroom', { timeout: 2000 })
  await page.screenshot({ path: info.outputPath('bathroom.png') })
})

test('Jason moves in by the bed, settles without rent and wakes at the turnoff', async ({ page }, info) => {
  const hud = await visit(page, { stage: 'key', roof: 'fixed', stove: 'fixed' }, worldPoint(turnoff, -1.933, -2.487), true)
  await page.screenshot({ path: info.outputPath('vacant.png') })
  await page.keyboard.press('e')
  await advanceFlight(page, 300)
  await expect(page.locator('body')).toContainText(dialogue.cabin.rent)
  await page.screenshot({ path: info.outputPath('furnished.png') })
  await page.keyboard.press('e')
  await advanceFlight(page, 300)
  await expect(page.getByText('Rent-free')).toBeVisible()
  await page.getByRole('button', { name: 'Sleep until morning' }).click()
  await advanceFlight(page, 4100)
  await expect(hud).toHaveAttribute('data-day', '11')
  await expect(hud).toHaveAttribute('data-room', 'Bedroom')
  await expect(page.locator('body')).toContainText(dialogue.cabin.homecoming)
  await page.screenshot({ path: info.outputPath('morning.png') })
})

test('Jason can stay for breakfast with Mina on a morning without a trail flight', async ({ page }, info) => {
  await visit(page, undefined, { x: 387.67, y: 92.66, z: 0 }, false, undefined, 23)
  for (const scene of ['weekend', 'thisMorning', 'table', 'stairs', 'march', 'pencil']) {
    await talkInPerson(page, scenes[scene], async line => {
      if (!line.endsWith(dialogue.mina.morning) && !line.endsWith(dialogue.mina.answer)) return
      await presentFlight(page)
      await page.screenshot({ path: info.outputPath(scene === 'stairs' ? 'table.png' : 'breakfast.png') })
    })
  }
})

test('Jason can pin Mina’s invitation to the fridge after she leaves', async ({ page }, info) => {
  await visit(page, home, f => {
    f.day.shift.mina = 'race'
    return worldPoint(turnoff, 1.32, -2.3)
  }, true, undefined, 28)
  await page.keyboard.press('e')
  await advanceFlight(page, 400)
  await page.screenshot({ path: info.outputPath('race.png') })
  await page.keyboard.press('j')
  await advanceFlight(page, 350)
  await expect(page.getByText('Turnoff Cabin', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Next June', { exact: true })).toHaveCount(0)
})
