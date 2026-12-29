import { camera as weddingSpot, weddingAction, lastLine } from '../../src/games/chopperValley/wedding.ts'
import dialogue from '../../src/games/chopperValley/dialogue.json' with { type: 'json' }
import { test, expect } from './helpers/test.mjs'
import { advanceFlight, expectFocusRing, installFlightClock, installFlightPad, menuStick, pauseFlight, presentFlight, simulateFlight, startOnDayOne } from './helpers/chopperValley.mjs'
import { hold, tap } from './helpers/controller.mjs'
import { advanceSimulation } from './helpers/simulation.mjs'
import { saveKey, summerSession } from '../../src/games/chopperValley/autosave.ts'
import { firstMorning, wakeForCall } from '../../src/games/chopperValley/workingDay.ts'
import { checkBoard, acceptOffer, settle } from '../../src/games/chopperValley/daybook.ts'
import { newSummer, workShare } from '../../src/games/chopperValley/season.ts'
import { summerPlan } from '../../src/games/chopperValley/summerSchedule.ts'
import { cameraSubjects as subjects, cameraDrop } from '../../src/games/chopperValley/aerial.ts'
import { readTown } from '../../src/games/chopperValley/communitySave.ts'
import { projects } from '../../src/games/chopperValley/community.ts'
import { millDoor, operatorSpot } from '../../src/games/chopperValley/millStation.ts'
import { sill } from '../../src/games/chopperValley/buildings/rooms.ts'
import { stand } from '../../src/games/chopperValley/footwork.ts'
import { highLine, sections } from '../../src/games/chopperValley/lineSurvey.ts'
import { spanView } from '../../src/games/chopperValley/view.ts'
import { hoverLever, neutral } from '../../src/games/chopperValley/flight.ts'
import { jobSites, order, selectJob } from '../../src/games/chopperValley/jobs.ts'
import { smokeSource, surveyAreas } from '../../src/games/chopperValley/fieldSurvey.ts'

function shift(number, setup, changes = {}, balance = firstMorning().balance) {
  const season = { ...newSummer(7), ...changes }
  season.plan = summerPlan(season, number)
  const store = {
    data: JSON.stringify({ morning: { ...firstMorning(), number, season, balance } }),
    getItem() { return this.data },
    setItem(key, value) { this.data = value },
  }
  const session = summerSession(store)
  session.flight.time = 20
  setup?.(session.flight, session)
  session.save()
  return store.data
}

function evening(f) {
  checkBoard(f.day, f.time)
  for (const job of f.day.jobs) if (!job.overnight) {
    acceptOffer(f.day, job, f.time)
    settle(f.day, job, job.agreed, f.time, job.id)
  }
}

async function load(page, data) {
  // The first advance below presents the settled view. Avoid drawing the
  // full valley repeatedly while the software renderer starts up.
  await installFlightClock(page, { deferFirstDraw: true })
  if (data) await page.addInitScript(([key, value]) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, value)
  }, [saveKey, data])
  await startOnDayOne(page)
  await page.goto('/chopper-valley/blackwood')
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toBeVisible({ timeout: 15000 })
  await pauseFlight(page)
  const advance = ms => advanceFlight(page, ms)
  const button = name => page.getByRole('button', { name, exact: typeof name === 'string' })
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey)
  await advance(2650)
  return { hud, advance, button, read }
}

test('Kit says whether to take extra work, and landmarks can be chosen without leaving the report', async ({ page }) => {
  const { advance, button, read } = await load(page, shift(2, evening, { worked: 1, income: 17000, costs: 9000, owing: 1192500 }))
  await page.keyboard.press('e')
  await advance(160)
  const report = page.getByRole('dialog')
  await expect(report).toContainText('Kit · No need for extra work')
  const offer = button('Fly by landmarks tomorrow')
  await offer.click()
  await expect(report).toContainText('Kit’s evening report')
  await expect(offer).toHaveAttribute('aria-pressed', 'true')
  expect((await read()).state.day.shift.landmarks).toBe(true)
  await button('Sleep until morning').click()
  await advance(300)
  await expect.poll(async () => (await read()).morning.season.landmarks).toBe(true)
})

test('Kit asks a pilot who is running short to take extra work', async ({ page }) => {
  const { advance, button } = await load(page, shift(41, f => {
    evening(f)
    f.day.morning.balance = 6000
  }, { worked: 34, income: 500000, costs: 470000, owing: 930000 }))
  await page.keyboard.press('e')
  await advance(160)
  await expect(page.getByRole('dialog')).toContainText('Kit · Take some extra work today')
  await expect(page.getByRole('dialog')).toContainText(/finish summer about \$[\d,]+ short/)
  await button('Stay up').click()
  await advance(250)
  await page.keyboard.press('j')
  await advance(120)
  await button('Extra work').click()
  await expect(page.getByRole('dialog')).toContainText('Kit · Take some extra work today.')
})

test('after the last drop at Town green the controls help Jason fly home', async ({ page }, info) => {
  const data = shift(6, f => {
    evening(f)
    const { x, y, z } = jobSites().find(site => site.name === 'Town green')
    Object.assign(f, { x, y, z, time: 52, grounded: true, rpm: 1, lever: 0 })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
    Object.assign(f.pilot, { x, y, z, mode: 'seated', focus: 0 })
    f.rooms.resume(f, 0)
  })
  const { hud, advance } = await load(page, data)
  await expect(hud).toHaveAttribute('data-pad', 'Riverside')
  await expect(page.locator('.valley-task')).toContainText('Fly back to Riverside')
  await expect(page.locator('body')).not.toContainText(/shut down|ground idle/i)
  await page.keyboard.down('i')
  await advance(80)
  await page.keyboard.up('i')
  await advance(2400)
  await expect(hud).toHaveAttribute('data-engine', 'idle')
  await expect(page.locator('.chopper-valley-prompt')).toContainText('Tap to fly')
  await expect(page.locator('body')).not.toContainText(/shut down/i)
  await page.screenshot({ path: info.outputPath('return-flight.png') })
})

test('the only pilot cannot turn in before the first essential delivery', async ({ page }) => {
  const { hud, advance, button } = await load(page)
  await page.keyboard.press('j')
  await advance(120)
  await expect(page.locator('.valley-order').first()).toBeFocused()
  await expect(page.getByRole('dialog')).toContainText('Day 1 of 60')
  await expect(page.locator('.valley-request').first()).toContainText('Ken needs that spare relay to get the valves working.')
  await expect(page.getByRole('dialog')).toContainText('$12,000')
  await expect(button('Extra work')).toBeVisible()
  await page.keyboard.press('Escape')
  await advance(250)
  await page.keyboard.press('e')
  await advance(160)
  await expect(page.getByRole('dialog')).toContainText('Work remaining')
  await expect(button('Sleep until morning')).toHaveCount(0)
  await expect(button('Stay up')).toBeFocused()
  await button('Stay up').click()
  await advance(300)
  await expect(hud).toHaveAttribute('data-day', '1')
})

test('Bo asks for the case at Receiving and gives new directions once it’s collected', async ({ page }) => {
  const { advance } = await load(page, shift(14, f => {
    f.day.shift.service.stage = 'return'
    f.kit.place = 'truck'
  }))
  await page.keyboard.press('j')
  await advance(120)
  const note = page.locator('.summer-note').filter({ hasText: 'Bo Ward' })
  await expect(note).toContainText('I’m by the helicopter. Bring the case round when you’re ready.')
  await expect(note).not.toContainText('Receiving')
})

test('the guest register follows the couple back from their night at the cabin', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 })
  const { advance } = await load(page, shift(36))
  await page.keyboard.press('j')
  await advance(120)
  const booking = page.locator('[data-menu-id="job-bell-home"]')
  await expect(booking).toContainText('Coffee on the step')
  await expect(booking).toContainText('Ben Bell')
  await expect(booking).toContainText('Lara Bell')
  await expect(booking).toContainText('South cove')
  await expect(booking).toContainText('Town green')
  await expect(page.getByRole('dialog')).toContainText('Day 36 of 60')
  await expect(page.locator('.summer-stake')).toContainText('Due at the end of summer.')
  await booking.focus()
  await expect(booking).toBeInViewport()
  expect(await booking.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
})

function boardLayout(page) {
  return page.locator('.valley-book > section, .valley-book-head, .summer-tabs button, .valley-ledger, .valley-book-buttons, .valley-pad')
    .evaluateAll(elements => elements.map(element => element.getBoundingClientRect().toJSON()))
}

test('the job board keeps its tabs, accounts and actions in place across views', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1080 })
  const { advance, button } = await load(page, shift(3))
  await page.keyboard.press('j')
  await advance(120)
  const board = page.getByRole('dialog', { name: 'Job board' })
  const accounts = board.getByRole('complementary', { name: 'Daily accounts' })
  await expect(accounts).toBeInViewport({ ratio: 1 })
  const layout = await boardLayout(page)
  for (const [tab, content] of [['Extra work', 'Accept photo job'], ['Dispatch help', 'SUV deliveries'],
    ['Blackwood', 'Blackwood reputation'], ['Jobs', 'A window seat']]) {
    await button(tab).click()
    await expect(button(tab)).toBeFocused()
    await expect(button(tab)).toHaveAttribute('aria-pressed', 'true')
    await expect(board.getByRole('region', { name: tab })).toContainText(content)
    await expect(board.getByRole('heading', { name: 'Job board' })).toBeVisible()
    await expect(accounts).toBeInViewport({ ratio: 1 })
    expect(await boardLayout(page)).toEqual(layout)
  }
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect(button('Extra work')).toBeFocused()
  await button('Flying rules').click()
  await page.keyboard.press('Escape')
  await expect(button('Flying rules')).toBeFocused()
  await expect(button('Extra work')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(board).toHaveCount(0)
})

test('bumpers browse the board and sticks follow the cards without accepting anything', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await installFlightPad(page)
  const press = button => tap(page, button)
  const { button, read } = await load(page, shift(3))
  await press(12)
  const jobs = page.locator('.valley-order')
  await expect(jobs.first()).toBeFocused()
  // Rotating a compact display can make the whole card taller than the
  // board. The highlighted fare should still fill the reading area.
  await page.setViewportSize({ width: 568, height: 320 })
  await page.clock.runFor(80)
  expect(await jobs.first().evaluate(card => {
    const pane = card.closest('[data-controller-scroll]').getBoundingClientRect()
    const rect = card.getBoundingClientRect()
    return (Math.min(rect.bottom, pane.bottom) - Math.max(rect.top, pane.top)) / pane.height
  })).toBeGreaterThan(.85)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.clock.runFor(80)
  const layout = await boardLayout(page)
  await press(12)
  await expectFocusRing(button('Jobs'))
  await press(13)
  await expect(jobs.first()).toBeFocused()
  await press(3)
  await expect(jobs.last()).toBeFocused()
  await press(2)
  await expect(page.getByRole('heading', { name: 'Flying rules' })).toBeVisible()
  await press(1)
  await expect(jobs.last()).toBeFocused()
  await hold(page, 5, 1, 540)
  await hold(page, 5, 0)
  await expect(button('Extra work')).toBeFocused()
  expect(await boardLayout(page)).toEqual(layout)
  const photo = button('Accept photo job')
  const mill = button('Go to the mill')
  for (const choice of [photo, mill]) await expect(choice).toBeInViewport({ ratio: 1 })
  await press(0)
  await expect(photo).toBeFocused()
  await menuStick(page, 1, 0)
  await expect(mill).toBeFocused()
  await press(2)
  await expect(button('Crane practice')).toBeFocused()
  expect(await boardLayout(page)).toEqual(layout)
  await menuStick(page, 0, 1)
  await expect(button('Orange tents')).toBeFocused()
  await press(15)
  await expect(button('Blue roof')).toBeFocused()
  await press(1)
  await expect(mill).toBeFocused()
  await press(5)
  await expect(button('Dispatch help')).toBeFocused()
  expect(await boardLayout(page)).toEqual(layout)
  await press(4)
  await expect(mill).toBeFocused()
  await press(4)
  await expect(jobs.last()).toBeFocused()
  expect(await boardLayout(page)).toEqual(layout)
  // In a shorter window, the right stick can reach the bottom of both
  // columns. Changing tabs should leave the accounts where we were reading.
  await page.setViewportSize({ width: 1100, height: 610 })
  await page.clock.runFor(80)
  const tabs = page.locator('.summer-tabs')
  const position = await tabs.boundingBox()
  await menuStick(page, 0, 0, 1, 400)
  expect(await tabs.boundingBox()).toEqual(position)
  await expect(page.locator('.valley-flight-log')).toBeInViewport({ ratio: 1 })
  const scrolled = await boardLayout(page)
  await press(5)
  expect(await boardLayout(page)).toEqual(scrolled)
  await press(1)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const { day } = (await read()).state
  expect(day.selected).toBe(-1)
  expect(day.jobs.map(job => job.offer)).toEqual(['board', 'board'])
  expect(day.shift.orders.active).toBeUndefined()
  expect(day.shift.orders.ticks).toBe(0)
})

test('backing out of a decline returns to that booking and never accepts the first card', async ({ page }) => {
  await installFlightPad(page)
  await page.setViewportSize({ width: 667, height: 375 })
  const { button, read } = await load(page, shift(3))
  const press = button => tap(page, button)
  await press(12)
  await press(13)
  await press(13)
  const decline = button(/Decline “A window seat”/)
  await expect(decline).toBeFocused()
  await press(0)
  await expect(page.getByRole('alertdialog')).toContainText('$479')
  await expect(page.getByRole('alertdialog')).toContainText('$15 clean day bonus')
  await expect(page.getByRole('alertdialog')).not.toContainText('$75 share')
  await expect(button('Keep booking')).toBeFocused()
  await press(13)
  await expect(button('Decline trip')).toBeFocused()
  await press(1)
  await expect(decline).toBeFocused()
  await expect(decline).toBeInViewport({ ratio: 1 })
  await press(0)
  await expect(button('Keep booking')).toBeFocused()
  await press(0)
  await expect(decline).toBeFocused()
  expect((await read()).state.day.jobs[0].offer).toBe('board')
  await press(0)
  await press(13)
  await press(0)
  await expect(page.locator('.valley-order').last()).toBeFocused()
  const { day } = (await read()).state
  expect(day.jobs[0].closed).toBe('declined')
  expect(day.jobs[1].offer).toBe('board')
  expect(day.selected).toBe(-1)
})

test('the last optional booking explains the lost share before a pilot gives it up', async ({ page }, info) => {
  await page.setViewportSize({ width: 667, height: 375 })
  const { button, read } = await load(page, shift(14, f => {
    f.day.shift.service.stage = 'ready'
  }))
  await page.keyboard.press('j')
  await button(/Decline “Two extra rolls”/).click()
  const choice = page.getByRole('alertdialog')
  await expect(choice).toContainText('today’s $75 share and the $15 clean day bonus')
  await expect(button('Keep booking')).toBeFocused()
  await expect(button('Decline trip')).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: info.outputPath('last-booking.png') })
  await button('Decline trip').click()
  await expect(page.locator('.summer-stake')).toContainText('No share today')
  expect((await read()).state.day.jobs[0].closed).toBe('declined')
})

test('a day off can be spent at home and settles without a work share', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 680 })
  const { hud, advance, button, read } = await load(page, shift(10))
  await page.keyboard.press('j')
  await advance(100)
  await expect(page.getByRole('dialog')).toContainText('Day off')
  for (const name of ['Extra work', 'Dispatch help', 'Jobs']) {
    await button(name).click()
    expect(await page.locator('.valley-book section').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
  }
  await page.keyboard.press('Escape')
  await advance(200)
  await page.keyboard.press('e')
  await advance(120)
  await button('Sleep until morning').click()
  await advance(3300)
  await expect(hud).toHaveAttribute('data-day', '11')
  const { receipt } = (await read()).morning.season
  expect(receipt.share).toBe(0)
  expect(receipt.cash).toBe(34800)
})

test('Evie leaves the Lost Timber postcard run on the day off and starts with the engine', async ({ page }) => {
  const { hud, advance, button } = await load(page, shift(40))
  await page.keyboard.press('j')
  await advance(120)
  await expect(page.getByRole('dialog')).toContainText('Evie left a postcard job under Extra work')
  await button('Extra work').click()
  const brief = page.getByRole('article').filter({ hasText: 'Forgotten Blackwood' })
  await expect(brief).toContainText('$276')
  await expect(brief).toContainText(/The old engine.*Timber trestle.*Hot springs.*Optional · \+\$36/)
  await button('Accept photo job').click()
  await advance(250)
  await expect(hud).toHaveAttribute('data-pad', 'Mail train')
  await expect(page.getByRole('status')).toContainText('Photo · The old engine · 26 m above')
})

test('Kit quotes the time left and the fare at risk before adding a photo order to a flight', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 })
  const { button, advance } = await load(page, shift(3, (f, s) => {
    s.board('open')
    s.board(0)
    f.day.shift.orders.ticks = 141 * 60
  }))
  await page.keyboard.press('j')
  await advance(120)
  await button('Extra work').click()
  await button('Accept photo job').click()
  const question = page.getByRole('alertdialog')
  await expect(question).toContainText('Above Blackwood · $180')
  await expect(question).toContainText(/Sylvie.*\$48.*another 9s/)
  await expect(button('Go back')).toBeFocused()
  for (const width of [568, 320]) {
    await page.setViewportSize({ width, height: width === 568 ? 320 : 560 })
    for (const el of [question.locator('h3'), question.locator('p'), button('Go back'), button('Take the order')])
      await expect(el).toBeInViewport({ ratio: 1 })
  }
  await page.keyboard.press('Escape')
  await expect(button('Accept photo job')).toBeFocused()
  await button('Accept photo job').click()
  await button('Take the order').click()
  await advance(160)
  await expect(page.locator('.valley-objective[data-slot="A"]')).toContainText('Sylvie')
  await expect(page.locator('.valley-objective[data-slot="B"]')).toContainText('The watch room')
  await page.keyboard.press('j')
  await advance(120)
  await button('Extra work').click()
  await button('Release order').click()
  await expect(question).toContainText('Above Blackwood · $180')
  await expect(button('Go back')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button('Release order')).toBeFocused()
})

test('an incoming rescue pauses the order without losing the two routes or running down its clock', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 })
  const { button, advance, read } = await load(page, shift(2, (f, s) => {
    s.board('open')
    s.board(0)
    s.board({ order: 'photos', acceptRisk: true })
    f.time += 46
  }))
  const a = page.locator('.valley-objective[data-slot="A"]')
  const b = page.locator('.valley-objective[data-slot="B"]')
  await expect(a).toContainText('Doug')
  await expect(a).not.toHaveAttribute('data-held', 'true')
  await expect(b).toContainText('Paused for rescue')
  await expect(page.locator('.valley-radio')).toContainText('Lucia')
  await page.keyboard.press('j')
  await advance(120)
  await button(/Respond to call/).click()
  await advance(150)
  await expect(a).toContainText('Lucia')
  await expect(a).toHaveAttribute('data-focus', 'true')
  await expect(b).toHaveAttribute('data-held', 'true')
  await expect(button(/Switch to job/)).toHaveCount(0)
  await page.keyboard.press('t')
  await advance(200)
  await expect(a).toHaveAttribute('data-focus', 'true')
  const { state } = await read()
  expect(state.day.shift.orders).toMatchObject({ active: 'photos', ticks: 0 })
})

test('a completion notice stays with its job without replacing guidance for the remaining booking', async ({ page }) => {
  const { advance, button } = await load(page, shift(3, (f, s) => {
    s.board('open')
    s.board(0)
    s.board(1)
    settle(f.day, f.day.jobs[1], 31900, f.time, 'Power for the camp')
  }))
  const a = page.locator('.valley-objective[data-slot="A"]')
  await expect(a).toContainText('Meet Sylvie')
  const receipt = page.locator('.valley-job-update')
  await expect(receipt).toContainText('Power for the camp')
  await expect(receipt.locator('b')).toHaveText('B')
  await expect(receipt).toContainText('Complete')
  await expect(receipt).not.toContainText('$')
  await expect(page.locator('canvas[data-day]')).toHaveAttribute('data-cash', '42000')
  await advance(4400)
  await expect(receipt).toHaveCount(0)
  await expect(a).toHaveAttribute('data-focus', 'true')
  await page.keyboard.press('j')
  await advance(100)
  await expect(button(/^Sightseeing.*A window seat/)).toContainText('A · In focus')
})

test('the controller can set a custom payment in the small report and review it before settling', async ({ page }) => {
  await installFlightPad(page)
  await page.setViewportSize({ width: 568, height: 320 })
  const { button, advance, read, hud } = await load(page, shift(10))
  const press = button => tap(page, button)
  await press(2)
  await expect(button('Sleep until morning')).toBeFocused()
  const amount = page.getByRole('slider', { name: /Extra payment/ })
  await press(2)
  await expect(amount).toBeFocused()
  await expect(amount).toBeInViewport({ ratio: 1 })
  await press(4)
  await expect(amount).toHaveValue('0')
  await press(5)
  await press(5)
  await menuStick(page, -1, 0)
  await expect(amount).toHaveValue('4900')
  await press(15)
  await expect(amount).toHaveValue('5000')
  await press(13)
  await expect(page.locator('.summer-presets button:focus')).toBeVisible()
  await press(2)
  await press(4)
  await press(15)
  await expect(amount).toHaveAttribute('aria-valuetext', '$26.00')
  await press(7)
  await expect(amount).not.toBeInViewport()
  await press(0)
  await expect(amount).toBeFocused()
  await expect(amount).toBeInViewport({ ratio: 1 })
  await press(3)
  await expect(button('Sleep until morning')).toBeFocused()
  await expect(hud).toHaveAttribute('data-day', '10')
  await press(0)
  await advance(3300)
  await expect(hud).toHaveAttribute('data-day', '11')
  const { receipt } = (await read()).morning.season
  expect(receipt.payment).toBe(2600)
  expect(receipt.cash).toBe(32200)
})

test('a night page is audible in the dark, wakes the same evening and requires explicit abandonment', async ({ page }) => {
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start
    window.beeps = 0
    OscillatorNode.prototype.start = function (...args) {
      if (this.type === 'triangle') window.beeps++
      return start.apply(this, args)
    }
  })
  const { hud, advance, button, read } = await load(page, shift(17, evening))
  await page.keyboard.press('e')
  await advance(130)
  await button('$50').click()
  const before = await page.evaluate(() => window.beeps)
  await button('Sleep until morning').click()
  await advance(1590)
  await expect(page.locator('.valley-night-page')).toContainText(/0[123]:[0-5][0-9]/)
  await expect(page.locator('.valley-curtain')).toHaveCSS('opacity', '1')
  expect(await page.evaluate(() => window.beeps)).toBeGreaterThan(before)
  await advance(3620)
  await expect(hud).toHaveAttribute('data-day', '17')
  await expect(hud).toHaveAttribute('data-phase', 'Night')
  await expect(hud).toHaveAttribute('data-room', 'Kit’s Cabin')
  await expect(page.locator('.valley-radio')).toContainText('Joy Rhodes')
  expect((await read()).morning.season.receipt).toBeUndefined()
  await page.keyboard.press('j')
  await advance(100)
  await button('Ignore call…').click()
  await expect(button('Return to rescue')).toBeFocused()
  await page.keyboard.press('Escape')
  await advance(420)
  await page.keyboard.press('j')
  await advance(100)
  await button('Abandon rescue…').click()
  await button('Abandon rescue and restart day').click()
  await advance(3600)
  await expect(hud).toHaveAttribute('data-day', '17')
  await expect(hud).toHaveAttribute('data-phase', 'Morning')
  await expect(hud).toHaveAttribute('data-jobs', '0')
  await expect(hud).toHaveAttribute('data-cash', '42000')
})

// Day 58 has an uninterrupted night and a charter opening the next morning.
// On day 57, Two Flashes wakes the pilot before the shift can settle.
test('the board and receipt agree on the last $25 and what comes back in cash', async ({ page }) => {
  const { advance, button, read } = await load(page, shift(58, evening, { owing: 2500 }))
  await page.keyboard.press('j')
  await advance(120)
  await expect(page.locator('.summer-stake')).toContainText('$25 off the helicopter and $50 in cash')
  await page.keyboard.press('Escape')
  await advance(250)
  await page.keyboard.press('e')
  await advance(120)
  await expect(page.getByText('Dispatch share in cash').locator('+ dd')).toHaveText('+$50.00')
  await button('Sleep until morning').click()
  await advance(3500)
  const { morning } = await read()
  expect(morning.season).toMatchObject({ owned: 58, owing: 0, receipt: { share: 2500, workPay: 5000 } })
  await page.keyboard.press('j')
  await advance(120)
  await expect(page.locator('.summer-stake')).toContainText('today’s $75 in cash')
})

test('the morning after an early payoff has a signed title and a normal shift', async ({ page }) => {
  const { hud, advance, button, read } = await load(page, shift(58, evening, { owing: workShare + 1300 }))
  await page.keyboard.press('e')
  await advance(120)
  await button('Pay off').click()
  await expect(button('Keep it clear')).toHaveAttribute('aria-pressed', 'true')
  await button('Ray · Lift to mill').click()
  await expect(button('Ray · Lift to mill')).toHaveAttribute('aria-pressed', 'true')
  await button('Sleep until morning').click()
  await advance(3500)
  await expect(hud).toHaveAttribute('data-day', '59')
  await page.keyboard.press('j')
  await advance(120)
  await expect(page.locator('.valley-title-slip')).toContainText('Paid in full on day 58')
  await expect(page.locator('.valley-order').first()).toBeEnabled()
  const { morning } = await read()
  expect(morning.season).toMatchObject({ owing: 0, owned: 58, charter: { id: 'return-motor', date: 59, booked: 58 } })
  expect(morning.season.plan.jobs.at(-1)).toMatchObject({ id: 'return-motor', priority: 'outing' })
})

test('a one-cent shortfall can be corrected at the final report and ownership continues into day 61', async ({ page }, info) => {
  const { hud, advance, button, read } = await load(page, shift(60, evening, {
    owing: workShare + 1, keepsakes: { roll: true, bridge: true },
  }))
  await page.keyboard.press('e')
  await advance(120)
  await expect(page.getByText(/Kit suggests/)).toHaveCount(0)
  await button('End season…').click()
  await expect(page.getByRole('alertdialog')).toContainText('owe $0.01')
  await expect(button('Back to report')).toBeFocused()
  await button('Back to report').click()
  await button('Pay off').click()
  await page.locator('.summer-charter button').first().click()
  await button('Finish summer').click()
  await advance(1300)
  await expect(button('Kit’s winter roster')).toBeFocused()
  await expect(page.getByRole('dialog')).toContainText('The helicopter is yours')
  await expect(page.locator('.valley-title-slip')).toContainText('Paid in full on day 60')
  const letters = page.getByRole('complementary', { name: 'Notes left at Dispatch' })
  await expect(letters).toContainText('Nell')
  await expect(letters).toContainText('June')
  await page.screenshot({ path: info.outputPath('letters.png') })
  await button('Kit’s winter roster').click()
  await expect(button('Call Eddie')).toBeDisabled()
  const call = page.getByRole('dialog')
  await expect(call).not.toContainText(dialogue.winter.sheet)
  await page.keyboard.press('x')
  await expect(call).toContainText(dialogue.winter.invitation)
  await button(`“${dialogue.winter.stay}”`).click()
  await page.screenshot({ path: info.outputPath('roster.png') })
  await button('Call Eddie · Stay').click()
  await advance(1300)
  for (const text of [dialogue.winter.newGuy, dialogue.winter.minutes, dialogue.winter.meant]) {
    await expect(call).not.toContainText(text)
    await page.keyboard.press('x')
    await expect(call).toContainText(text)
  }
  await button('Wake up Tuesday').click()
  await advance(3200)
  await expect(hud).toHaveAttribute('data-day', '61')
  expect((await read()).morning.season).toMatchObject({ owing: 0, owned: 60, charter: { id: 'hot-connection', booked: 60 } })
})

test('a hired pilot keeps flying without receiving title', async ({ page }) => {
  const { hud, advance, button, read } = await load(page, shift(60, evening))
  await page.keyboard.press('e')
  await advance(120)
  await button('End season…').click()
  await button('End season without ownership').click()
  await advance(1200)
  await button('Kit’s winter roster').click()
  await button(`“${dialogue.winter.stay}”`).click()
  await button('Call Eddie · Stay').click()
  await advance(1200)
  await expect(page.getByRole('dialog')).not.toContainText(dialogue.winter.newGuy)
  await button('Wake up Tuesday').click()
  await advance(3200)
  await expect(hud).toHaveAttribute('data-day', '61')
  const { season } = (await read()).morning
  expect(season).toMatchObject({ hired: true, owing: 0, plan: { title: 'Tuesday mail' } })
  expect(season.owned).toBeUndefined()
  await page.keyboard.press('j')
  await advance(120)
  await expect(page.getByRole('dialog')).toContainText('Flying for Dispatch')
})

test('heading north keeps the result until a new summer is confirmed', async ({ page }, info) => {
  const { hud, advance, button, read } = await load(page, shift(60, evening))
  await page.keyboard.press('e')
  await advance(120)
  await button('End season…').click()
  await button('End season without ownership').click()
  await advance(1200)
  await expect(page.getByRole('dialog')).toContainText('Dispatch keeps the helicopter')
  await button('Kit’s winter roster').click()
  await button(`“${dialogue.winter.north}”`).click()
  await button('Call Eddie · Go north').click()
  await advance(1200)
  expect((await read()).state.day.shift.winter.choice).toBe('north')
  await button('Drive to the tunnel').click()
  await advance(2300)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('last-drive.png') })
  await page.keyboard.press('j')
  await advance(120)
  await expect(page.getByRole('dialog')).not.toContainText('Leave June open')
  await page.keyboard.press('x')
  await expect(page.getByRole('dialog')).toContainText(dialogue.winter.room)
  await page.keyboard.press('x')
  await expect(page.getByRole('dialog')).toContainText('Leave June open')
  await button('New summer').click()
  await expect(button('Cancel')).toBeFocused()
  await page.keyboard.press('Escape')
  await advance(120)
  expect((await read()).morning.number).toBe(60)
  await button('New summer').click()
  await button('Start day 1').click()
  await advance(3400)
  await expect(hud).toHaveAttribute('data-day', '1')
  await expect(page.getByText('First evening')).toBeVisible()
  expect((await read()).morning.season.owing).toBe(1200000)
})

test('accept a paid brief over the lookout, aim straight down and save a print using only the pad', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 640, height: 360 })
  await installFlightPad(page)
  const press = button => tap(page, button)
  // Include an older hotel print so both gallery directions are available.
  const hotel = await page.evaluate(() => document.createElement('canvas').toDataURL('image/jpeg'))
  const data = shift(3, (f, s) => {
    s.board('open')
    s.board(0)
    const t = subjects.lookout
    Object.assign(f, { x: t.x, y: t.y, z: t.z + cameraDrop + t.height, yaw: -Math.PI / 2,
      autoHover: true, grounded: false, rpm: 1, lever: .54 })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
    Object.assign(f.pilot, { mode: 'seated', focus: 0, x: f.x, y: f.y, z: f.z })
    f.rooms.resume(f, 0)
  }, { postcard: { day: 1, id: 'dam', score: 85, at: 41, image: hotel } })
  const { hud, advance, read, button } = await load(page, data)
  await expect(button('Resume flight')).toBeFocused()
  await press(0)
  await advance(270)
  await press(12)
  await press(5)
  await expect(button('Extra work')).toBeFocused()
  await expect(page.locator('.summer-strip')).toContainText('Fire lookout')
  await expect(page.locator('.summer-intro')).toContainText('4m 00s left')
  await press(3)
  await expect(button('Accept photo job')).toBeFocused()
  await hold(page, 0, 1, 460)
  await hold(page, 0, 0)
  await press(4)
  await press(3)
  await expect(button('Go back')).toBeFocused()
  await menuStick(page, 1, 0)
  await expect(button('Take the order')).toBeFocused()
  await hold(page, 0, 1, 310)
  await expect(hud).toHaveAttribute('data-lens', '')
  await hold(page, 0, 0)
  await advance(120)
  await expect(hud).toHaveAttribute('data-hover', 'on')
  await expect(page.locator('.valley-objective[data-slot="A"]')).toContainText('Sylvie')
  await expect(page.locator('.valley-objective[data-slot="B"]')).toContainText('The watch room')
  await press(0)
  await advance(130)
  await expect(hud).toHaveAttribute('data-lens', 'open')
  await page.evaluate(() => { window.testPad.axes[1] = 1 })
  await advance(810)
  await page.evaluate(() => { window.testPad.axes[1] = 0 })
  await expect(hud).toHaveAttribute('data-prints', '0')
  // Keep WebGL live through the exposure. The shutter needs an actual
  // frame before the HUD is drawn, with no need to redraw every tick.
  await advanceSimulation(page, 1540)
  await expect(hud).toHaveAttribute('data-prints', '1')
  const shot = (await read()).state.day.shift.orders.prints[0]
  expect(shot.id).toBe('lookout')
  expect(shot.score).toBeGreaterThan(90)
  expect(shot.image).toMatch(/^data:image\/jpeg;base64,/)
  await advance(670)
  await press(12)
  await press(5)
  const print = page.getByRole('img', { name: 'The watch room' })
  await expect(print).toHaveAttribute('src', shot.image)
  const roof = await print.evaluate(async el => {
    await el.decode()
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    ctx.drawImage(el, 0, 0)
    return [...ctx.getImageData(144, 96, 1, 1).data]
  })
  expect(roof[0]).toBeGreaterThan(roof[1] + 30)
  expect(roof[0]).toBeGreaterThan(roof[2] + 30)
  await press(3)
  await expect(page.getByRole('dialog', { name: 'Aerial photographs' })).toContainText('First proof')
  const proof = page.getByRole('img', { name: 'The watch room from above' })
  await expect(proof).toHaveAttribute('src', shot.image)
  await press(4)
  await expect(page.getByRole('img', { name: 'Spillway from above' })).toHaveAttribute('src', hotel)
  await expect(page.getByRole('dialog')).toContainText('Hotel lounge')
  await press(5)
  await expect(proof).toHaveAttribute('src', shot.image)
  await hold(page, 1, 1, 500)
  await hold(page, 1, 0)
  await expect(button('View print · The watch room')).toBeFocused()
  await expect(button('View print · The watch room')).toBeInViewport({ ratio: 1 })
})

test('walk in from Mill yard, start at the levers and step away without losing the hanging bundle', async ({ page }) => {
  test.setTimeout(90_000)
  const data = shift(1, (f, s) => {
    s.board('open')
    s.board({ order: 'rack', acceptRisk: true })
    Object.assign(f.pilot, millDoor, { mode: 'walking', y: millDoor.y + 1.96, yaw: -Math.PI / 2, focus: 1 })
    f.rooms.resume(f, 0)
    stand(f.pilot)
  })
  const { hud, advance, read } = await load(page, data)
  async function walk(key, ms) {
    await page.keyboard.down(key)
    await simulateFlight(page, ms)
    await page.keyboard.up(key)
    await advance(440)
  }
  await expect(page.getByText(/Cole Timber south door/)).toBeVisible()
  await walk('w', 2700)
  await expect(hud).toHaveAttribute('data-room', 'Saw line')
  await expect(page.getByText(/Crane controls · Yellow console/)).toBeVisible()
  await walk('d', 3010)
  await expect(page.getByText(/Operate crane/)).toBeVisible()
  await expect(hud).toHaveAttribute('data-crane', '')
  expect((await read()).state.day.shift.orders.ticks).toBe(0)
  await page.keyboard.press('e')
  await advance(1150)
  await expect(hud).toHaveAttribute('data-crane', 'empty')
  await expect(hud).toHaveAttribute('data-pilot-x', operatorSpot.x.toFixed(2))
  await walk('a', 846)
  await advance(735)
  await page.keyboard.press('e')
  await advance(1260)
  await expect(hud).toHaveAttribute('data-crane', 'loaded')
  await page.keyboard.press('q')
  await advance(490)
  await expect(hud).toHaveAttribute('data-crane', '')
  await expect(hud).toHaveAttribute('data-room', 'Saw line')
  await walk('a', 1200)
  await expect(page.getByText(/Crane controls · Yellow console/)).toBeVisible()
  await walk('d', 1200)
  await expect(page.getByText(/Resume crane/)).toBeVisible()
  await page.keyboard.press('e')
  await advance(570)
  await expect(hud).toHaveAttribute('data-crane', 'loaded')
  await expect(hud).toHaveAttribute('data-cash', '42000')
})

function atCrane(day, booked = false) {
  return shift(day, (f, s) => {
    s.board('open')
    if (booked) s.board({ order: 'rack', acceptRisk: true })
    Object.assign(f.pilot, operatorSpot, { mode: 'walking', z: millDoor.z + sill, focus: 1 })
    f.rooms.resume(f, 0)
    stand(f.pilot)
  })
}

test('the crane leaves a wrong delivery on the rack and lets you pick it up and correct it', async ({ page }) => {
  const data = atCrane(2, true)
  const target = JSON.parse(data).state.day.shift.orders.mill.pattern[0]
  const { hud, advance, read } = await load(page, data)
  const move = async (keys, ms) => {
    for (const key of keys) await page.keyboard.down(key)
    await simulateFlight(page, ms)
    for (const key of keys) await page.keyboard.up(key)
  }
  await page.keyboard.press('e')
  await simulateFlight(page, 710)
  await move('a', 848)
  await simulateFlight(page, 1200)
  await page.keyboard.press('e')
  await simulateFlight(page, 1250)
  await expect(hud).toHaveAttribute('data-crane', 'loaded')
  await move(target < 0 ? 'sd' : 'wd', 811)
  await move('d', 1622)
  await simulateFlight(page, 1200)
  await page.keyboard.press('e')
  await advance(1390)
  const wrong = (await read()).state.day.shift.orders.mill
  expect(wrong.placed).toBe(0)
  expect(wrong.rest.y * target).toBeLessThan(-1.8)
  await page.keyboard.press('e')
  await simulateFlight(page, 1350)
  await expect(hud).toHaveAttribute('data-crane', 'loaded')
  await move(target < 0 ? 'w' : 's', 1144)
  await simulateFlight(page, 1200)
  await page.keyboard.down('e')
  await advance(1450)
  await expect(hud).toHaveAttribute('data-crane', 'lower')
  await page.keyboard.up('e')
  await advance(1150)
  const fixed = (await read()).state.day.shift.orders.mill
  expect(fixed.placed).toBe(1)
  expect(fixed.seats[0].y * target).toBeGreaterThan(1.8)
  expect(fixed.rest).toBeUndefined()
  await expect(hud).toHaveAttribute('data-crane', 'empty')
  await expect(hud).toHaveAttribute('data-cash', '42000')
})

test('the mill console offers paid work and practice on site without booking on approach', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 })
  const { hud, advance, button, read } = await load(page, atCrane(1))
  await page.keyboard.press('e')
  await advance(180)
  const dialog = page.getByRole('dialog', { name: 'Cole Timber' })
  await expect(dialog).toBeVisible()
  await expect(button(/Start rack/)).toBeFocused()
  for (const action of [/Start rack/, /Crane practice/, 'Step away'])
    await expect(button(action)).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Escape')
  await advance(250)
  await expect(dialog).toBeHidden()
  expect((await read()).state.day.shift.orders.active).toBeUndefined()
  await page.keyboard.press('e')
  await advance(180)
  await page.keyboard.press('Enter')
  await advance(780)
  await expect(hud).toHaveAttribute('data-crane', 'empty')
  expect((await read()).state.day.shift.orders.active).toBe('rack')
})

test('a pilot at the levers can decline the risk to a customer and practise with a controller', async ({ page }) => {
  await installFlightPad(page)
  await page.setViewportSize({ width: 568, height: 320 })
  const { hud, advance, button, read } = await load(page, atCrane(3))
  const press = index => tap(page, index)
  await press(2)
  await expect(button(/Start rack/)).toBeFocused()
  await expect(button('Step away')).toBeInViewport({ ratio: 1 })
  await press(0)
  await expect(page.getByRole('alertdialog')).toContainText('Sylvie')
  await expect(button('Go back')).toBeFocused()
  await press(1)
  await press(13)
  await expect(button(/Crane practice/)).toBeFocused()
  await press(0)
  await advance(610)
  await expect(hud).toHaveAttribute('data-crane', 'empty')
  const hasOverlay = () => hud.evaluate(c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(v => v))
  expect(await hasOverlay()).toBe(true)
  await simulateFlight(page, 5000)
  expect(await hasOverlay()).toBe(false)
  // A connected controller must not limit keyboard speed to a walking pace.
  await page.keyboard.down('a')
  await simulateFlight(page, 846)
  await page.keyboard.up('a')
  await advance(1200)
  await hold(page, 2, 1)
  await advance(850)
  await expect(hud).toHaveAttribute('data-crane', 'hook')
  await hold(page, 2, 0)
  await advance(1270)
  await expect(hud).toHaveAttribute('data-crane', 'loaded')
  expect(await hasOverlay()).toBe(false)
  await press(1)
  await advance(450)
  const book = (await read()).state.day.shift.orders
  expect(book.practice).toBe('rack')
  expect(book.ticks).toBe(0)
  expect(book.mill.operating).toBe(false)
})

async function walkToMill(page, night = false) {
  test.setTimeout(90_000)
  await installFlightClock(page, { deferFirstDraw: true })
  await installFlightPad(page)
  await page.goto('/chopper-valley/blackwood?start=mill-yard' + (night ? '&night=full' : ''))
  const hud = page.locator('canvas[data-pilot]')
  await expect(hud).toHaveAttribute('data-pilot', 'seated', { timeout: 15000 })
  await pauseFlight(page)
  await simulateFlight(page, 1750)
  await tap(page, 3)
  await advanceFlight(page, 3400)
  await expect(hud).toHaveAttribute('data-pilot', 'walking')

  // Aim each stick movement from the actual camera bearing. Let go at
  // each corner so the follow camera can turn before the next leg.
  // The HUD tracks every turn. Draw at the door and at the controls.
  async function walkTo(x, y, run = false) {
    const { pilotX, pilotY, rotation } = await hud.evaluate(c => ({ ...c.dataset }))
    const angle = Math.atan2(y - pilotY, x - pilotX) + Number(rotation)
    const pressure = run ? .8 : .51
    await page.evaluate(([x, y, run]) => {
      window.testPad.axes = [x, y, 0, 0]
      window.testPad.buttons[5] = { pressed: run, value: Number(run) }
    }, [pressure * Math.cos(angle), pressure * Math.sin(angle), run])
    await simulateFlight(page, Math.round(1000 * Math.hypot(x - pilotX, y - pilotY) / (run ? 6.55 : 1.64)))
    await page.evaluate(() => {
      window.testPad.axes.fill(0)
      window.testPad.buttons[5] = { pressed: false, value: 0 }
    })
    await simulateFlight(page, 660)
  }
  await walkTo(8, -70) // around the tail
  await walkTo(3, -61.6, true) // past the pallet stacks
  await walkTo(millDoor.x, millDoor.y + 1.8, true)
  await walkTo(millDoor.x, operatorSpot.y + .2)
  await presentFlight(page)
  await expect(hud).toHaveAttribute('data-room', 'Saw line')
  await expect(hud).toHaveAttribute('data-crane', '')
  await walkTo(operatorSpot.x, operatorSpot.y)
  await presentFlight(page)
  return hud
}

test('night free flight lets the pilot walk into Cole Timber without opening the mill', async ({ page }) => {
  const hud = await walkToMill(page, true)
  await expect(page.getByText(/Closed for the night/)).toBeVisible()
  await tap(page, 2)
  await advanceFlight(page, 680)
  await expect(hud).toHaveAttribute('data-room', 'Saw line')
  await expect(hud).toHaveAttribute('data-crane', '')
  await expect(page.getByText(/Practise crane|Resume crane|Mill orders/)).toHaveCount(0)
})

test('free flight connects the Mill yard helipad to the practice controls on foot', async ({ page }) => {
  const hud = await walkToMill(page)
  await expect(page.getByText(/Practise crane/)).toBeVisible()
  await tap(page, 2)
  await advanceFlight(page, 680)
  await expect(hud).toHaveAttribute('data-crane', 'empty')
  await tap(page, 1)
  await advanceFlight(page, 500)
  await expect(page.getByText(/Resume crane/)).toBeVisible()
  expect(await page.evaluate(key => localStorage.getItem(key), saveKey)).toBeNull()
})

test('Leon locks on from the apron and the controller can pause with the lumber in the air', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 })
  await page.addInitScript(() => {
    window.pad = { id: 'Mill controller', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] })
  })
  const { hud, advance } = await load(page, atCrane(3, true))
  async function stick(x, ms, button = -1) {
    await page.evaluate(([x, button]) => {
      window.pad.axes[0] = x
      window.pad.buttons.forEach((b, i) => {
        b.pressed = i === button
        b.value = Number(b.pressed)
      })
    }, [x, button])
    await simulateFlight(page, ms)
  }
  await stick(0, 100, 2)
  await expect(hud).toHaveAttribute('data-crane', 'empty')
  await stick(-1, 845)
  await stick(0, 1170)
  await stick(0, 100, 2)
  await stick(0, 410)
  await expect(hud).toHaveAttribute('data-crane', 'rig')
  await advance(700)
  await expect(hud).toHaveAttribute('data-crane', 'loaded')
  await stick(0, 160, 1)
  await expect(hud).toHaveAttribute('data-crane', '')
  await expect(hud).toHaveAttribute('data-cash', '42000')
  await stick(0, 165)
  await stick(0, 165, 2)
  await advance(160)
  await expect(hud).toHaveAttribute('data-crane', 'loaded')
})

async function reopen(page, hud, day) {
  await page.clock.resume()
  await page.reload()
  await expect(hud).toHaveAttribute('data-day', String(day), { timeout: 15000 })
  await page.clock.pauseAt(new Date('2026-01-01T02:00:00Z'))
  await advanceFlight(page, 2700)
}

test('safe stops start enabled, are persistent and reversible from Dispatch help', async ({ page }, info) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 640, height: 360 })
  const { hud, advance, button, read } = await load(page, shift(2))
  for (const enable of [false, true]) {
    await page.keyboard.press('j')
    await advance(110)
    await button('Dispatch help').click()
    const on = button('Enable safe stops'), off = button('Turn off safe stops')
    await (enable ? on : off).click()
    await advance(100)
    await expect(enable ? off : on).toBeInViewport()
    expect((await read()).state.day.shift.savedJobs).toBe(enable ? 0 : undefined)
    if (!enable) await reopen(page, hud, 2)
    else await page.screenshot({ path: info.outputPath('safe-stops.png') })
  }
})

for (const town of [true, false]) test(town
  ? 'the chart stays available for Doug’s pickup without Kit repeating directions to Town green'
  : 'Kit gives landmarks, the held chart restores the route, and a call gets the bearing back', async ({ page }, info) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 800, height: 500 })
  const data = shift(town ? 2 : 4, (f, s) => {
    s.board('open')
    s.board(0)
    const x = 0, y = 0
    Object.assign(f, { x, y, z: 57, autoHover: true, hoverAnchor: { x, y }, grounded: false, rpm: 1, lever: hoverLever(0) })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
    Object.assign(f.pilot, { mode: 'seated', focus: 0, x, y, z: f.z })
    f.rooms.resume(f, 0)
  }, { worked: 1 })
  const { button, advance, read } = await load(page, data)
  await page.keyboard.press('p')
  await advance(3100)
  await page.keyboard.press('j')
  await advance(100)
  await button('Fly by landmarks').click()
  await expect(button('Restore full route')).toBeVisible()
  await page.screenshot({ path: info.outputPath('directions.png') })
  await page.keyboard.press('Escape')
  await advance(180)
  const task = page.locator('.valley-task')
  const pickup = 'Meet Doug North at Town green'
  await expect(task).toContainText(town ? pickup : 'Hold C for chart')
  if (town) await expect(task).not.toContainText(/Kit ·|Pike Hardware|Main Street/)
  await page.screenshot({ path: info.outputPath('landmarks.png') })
  await page.keyboard.down('c')
  await advance(300)
  await expect(page.getByText(/Hold C for chart/)).toHaveCount(0)
  await page.keyboard.up('c')
  await advance(200)
  await expect(task).toContainText(town ? pickup : 'canyon footbridge')
  await page.keyboard.press('j')
  await advance(80)
  if (town) {
    await expect(button('Say again, Kit')).toHaveCount(0)
  } else {
    await button('Say again, Kit').click()
    await advance(180)
    await expect(task).toContainText(/m east.*canyon footbridge/)
    await page.keyboard.press('j')
    await advance(100)
  }
  expect((await read()).state.day.shift.landmarks).toBe(true)
  await button('Restore full route').click()
  expect((await read()).state.day.shift.landmarks).toBeUndefined()
})

function overSight(number, pass, index, yaw = 0, changes = {}) {
  return shift(number, (f, s) => {
    s.board('open')
    // One run of each survey shares the shutter with a held order for Evie.
    if (pass === 'crossing' || (pass === 'smoke' && changes.seed === 3)) {
      expect(s.board({ order: 'photos', acceptRisk: true })).toBe(true)
    }
    s.board(f.day.jobs.findIndex(j => j.terms.pass === pass))
    const job = f.day.jobs[f.day.selected]
    job.aboard = true
    job.visits = index
    for (const [i, id] of order(job).party.entries()) {
      const [person] = f.staff.splice(f.staff.findIndex(p => p.profile.id === id), 1)
      f.riders.push({ person, mode: 'riding', path: [], side: -1, seat: i ? -1 : 1, clock: 0, ground: 0, wait: 0 })
    }
    const { x, y, z } = jobSites().find(p => p.name === job.terms.sights[index])
    Object.assign(f, { x, y, yaw, z: z + 63, autoHover: true, hoverAnchor: { x, y }, grounded: false, rpm: 1, lever: hoverLever(f.riders.length) })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
    Object.assign(f.pilot, { mode: 'seated', focus: 0, x, y, z: f.z })
    f.rooms.resume(f, 0)
  }, changes)
}

for (const [date, name] of [[42, 'Jo'], [54, 'Val']]) {
  test(name + ' answers a night searchlight pass with two flashes', async ({ page }, info) => {
    test.setTimeout(90_000)
    const setup = shift(date, (f, s) => {
      evening(f)
      wakeForCall(f, {})
      f.time += 5
      const index = f.day.jobs.findIndex(j => j.overnight)
      s.board(index)
      const r = f.day.jobs[index].rescue
      const p = f.staff.find(a => a.profile.id === r.id)
      const yaw = date === 42 ? -Math.PI / 2 : 0
      const x = p.x - 23 * Math.cos(yaw), y = p.y - 23 * Math.sin(yaw), z = p.z + 45
      Object.assign(f, { x, y, yaw, z, autoHover: true, hoverAnchor: { x, y }, grounded: false, rpm: 1, lever: hoverLever(0) })
      Object.assign(f.engine, { stage: 'running', turbine: 1 })
      Object.assign(f.pilot, { mode: 'seated', focus: 0, x, y, z })
      f.rooms.resume(f, 0)
    })
    const { hud, advance } = await load(page, setup)
    await page.keyboard.press('p')
    await advance(110)
    await expect(page.locator('.valley-task')).toContainText('searchlight')
    await page.keyboard.press('l')
    await advance(550)
    await expect(hud).toHaveAttribute('data-light', 'on')
    await expect(page.locator('.valley-task')).not.toContainText('Two flashes')
    await page.screenshot({ path: info.outputPath(name + '.png') })
    await advance(290)
    await page.screenshot({ path: info.outputPath(name + '-between.png') })
    await advance(340)
    await expect(page.locator('.valley-task')).toContainText('Two flashes')
    await expect(hud).toHaveAttribute('data-flight', 'flying')
    await page.screenshot({ path: info.outputPath(name + '-second.png') })
  })
}

async function watchNotes(page) {
  // Three full WebGL resizes can take a while on a software renderer.
  test.setTimeout(90_000)
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      if (['For Dad', 'FOR JASON', 'Fran & Nate'].includes(args[0])) window.printCaption = args[0]
      return draw.apply(this, args)
    }
  })
}

function atTable(f, room, x, y, yaw) {
  Object.assign(f.pilot, { mode: 'walking', x, y, z: sill, yaw, focus: 1 })
  stand(f.pilot)
  f.rooms.resume(f, 0)
  expect(f.rooms.name).toBe(room)
}

test('the extra rolls come with a handwritten note at the pilot’s kitchen table', async ({ page }, info) => {
  await watchNotes(page)
  await page.setViewportSize({ width: 800, height: 500 })
  const data = shift(59, f => atTable(f, 'Kitchen', -27.764, 21.54, -2.5), { keepsakes: { breakfasts: 5, roll: true } })
  const { advance } = await load(page, data)
  await advance(650)
  expect(await page.evaluate(() => window.printCaption)).toBe('FOR JASON')
  await page.screenshot({ path: info.outputPath('rolls.png') })
})

test('Jason’s wedding print goes up in the Switchback lounge on day 45', async ({ page }, info) => {
  await watchNotes(page)
  const wedding = shift(42, f => {
    Object.assign(f.pilot, weddingSpot, { z: 0, yaw: -Math.PI / 2 })
    stand(f.pilot)
    f.rooms.resume(f, 0)
    for (let i = 0; i < lastLine; i++) expect(weddingAction(f)).toBe(true)
  })
  const { hud, read, advance } = await load(page, wedding)
  await page.keyboard.press('e')
  await advance(260)
  await page.clock.runFor(50)
  const portrait = (await read()).state.day.shift.ceremony.photo
  expect(portrait.image).toMatch(/^data:image\/jpeg;base64,/)
  expect(portrait.withJason).toBe(false)

  const later = shift(45, f => atTable(f, 'Lounge', 319.634, 135.368, -.63), { keepsakes: { portrait } })
  await page.addInitScript(([key, data]) => localStorage.setItem(key, data), [saveKey, later])
  await reopen(page, hud, 45)
  await page.clock.runFor(60)
  expect(await page.evaluate(() => window.printCaption)).toBe('Fran & Nate')
  await page.screenshot({ path: info.outputPath('wedding-lounge.png') })
})

test('Sylvie takes a real print from the occupied side window and the pilot stays at the controls', async ({ page }, info) => {
  test.setTimeout(90_000)
  const works = jobSites().find(p => p.name === 'Dam works')
  const yaw = Math.atan2(subjects.dam.y - works.y, subjects.dam.x - works.x) - Math.PI / 2
  const { hud, advance, read, button } = await load(page, overSight(3, 'birthday', 1, yaw))
  await page.keyboard.press('p')
  await advance(2100)
  await page.clock.runFor(40)
  await expect(hud).toHaveAttribute('data-lens', '')
  await expect(hud).toHaveAttribute('data-pad', 'Town green')
  const shot = (await read()).state.day.shift.birthday
  expect(shot.image).toMatch(/^data:image\/jpeg;base64,/)
  expect(shot.image.length).toBeGreaterThan(3500)
  await page.keyboard.press('j')
  await advance(130)
  await button('Extra work').click()
  await button('Sylvie’s photo').click()
  await expect(page.getByRole('dialog', { name: 'Aerial photographs' })).toContainText('Sylvie’s window seat')
  await expect(page.locator('.valley-postcard img')).toHaveAttribute('src', shot.image)
  await page.screenshot({ path: info.outputPath('birthday.png') })

  await watchNotes(page)
  const later = shift(31, f => atTable(f, 'Lounge', 319.634, 135.368, -.63), { keepsakes: { birthday: shot } })
  await page.addInitScript(([key, data]) => localStorage.setItem(key, data), [saveKey, later])
  await reopen(page, hud, 31)
  await page.clock.runFor(60)
  expect(await page.evaluate(() => window.printCaption)).toBe('For Dad')
  await page.screenshot({ path: info.outputPath('lounge.png') })
})

for (const [pass, seed, drill] of [['smoke', 7, true], ['channel', 3], ['crossing', 7], ['smoke', 7], ['smoke', 3]]) {
  test('the free sight finds the ' + pass + ' with keyboard controls and no automatic sight credit · ' + seed + (drill ? ' · Nate’s drill' : ''), async ({ page }, info) => {
    test.setTimeout(90_000)
    const smoke = pass === 'smoke', date = drill ? 7 : smoke ? 54 : 49, index = smoke ? 0 : 1
    await page.setViewportSize(smoke ? { width: 800, height: 480 } : { width: 1080, height: 680 })
    const { hud, advance, read } = await load(page, overSight(date, pass, index, 0, { seed }))
    await page.keyboard.press('p')
    await advance(2400)
    await page.keyboard.press('Space')
    await advance(170)
    await expect(hud).toHaveAttribute('data-lens', pass)
    await page.screenshot({ path: info.outputPath(pass + (smoke ? seed : '') + '.png') })
    if (pass === 'crossing' || (smoke && seed === 3)) {
      const orders = (await read()).state.day.shift.orders
      expect(orders.active).toBe('photos')
      expect(orders.prints).toHaveLength(0)
      expect(orders.camera.open).toBe(false)
    }
    await page.keyboard.press('Space')
    await advance(180)
    await expect(hud).toHaveAttribute('data-lens', pass)
    const { x, y, pierX, pierY } = surveyAreas[pass]
    async function aim(key, metres) {
      await page.keyboard.down(key)
      await simulateFlight(page, Math.round(Math.abs(metres) * 1000 / 26))
      await page.keyboard.up(key)
    }
    if (smoke) {
      await page.keyboard.press('b')
      await advance(100)
      await expect(hud).toHaveAttribute('data-lens', '')
      await page.keyboard.press('Space')
      await advance(150)
      const source = smokeSource((await read()).state.day)
      await aim(source.x < x ? 'ArrowLeft' : 'ArrowRight', source.x - x)
      await aim('ArrowUp', source.y - y)
      await page.keyboard.press('Space')
      await advance(140)
      await expect(hud).toHaveAttribute('data-lens', '')
      await expect(hud).toHaveAttribute('data-pad', drill ? 'Town green' : 'Fire lookout')
      const line = page.locator('.valley-dialogue')
      await expect(line).toContainText(drill ? dialogue.smoke.right : dialogue.smoke.heap)
      await expect(hud).not.toHaveAttribute('data-mill-watch')
      await page.keyboard.press('x')
      await advance(240)
      await expect(line).toContainText(drill ? dialogue.smoke.bet : dialogue.smoke.ruth)
      if (!drill) {
        await expect(hud).toHaveAttribute('data-mill-watch')
        await page.keyboard.press('h')
        await advance(240)
        await expect(hud).not.toHaveAttribute('data-mill-watch')
        await expect(line).toContainText(dialogue.smoke.ruth)
      }
      return
    }
    await aim(pierX < x ? 'ArrowLeft' : 'ArrowRight', pierX - x)
    await aim('ArrowDown', pierY - y + 8)
    await page.keyboard.press('Space')
    await advance(60)
    await expect(hud).toHaveAttribute('data-lens', pass)
    const state = (await read()).state.day
    expect(state.jobs[state.selected].firstPier).toBe(1)
    await aim('ArrowUp', 16)
    await page.keyboard.press('Space')
    await advance(60)
    await expect(hud).toHaveAttribute('data-lens', '')
    const marked = (await read()).state.day
    expect(marked.jobs[marked.selected].visits).toBe(2)
  })
}

test('the real span has a visible gap and only an explicit report reveals the pickup', async ({ page }) => {
  const w = 960, h = 600
  await page.setViewportSize({ width: w, height: h })
  const data = shift(34, (f, s) => {
    s.board('open')
    s.board(f.day.jobs.findIndex(j => j.id === 'missing-marker'))
    const { x, y, yaw } = sections[0]
    Object.assign(f, { x, y, yaw, z: 43, autoHover: true, grounded: false, rpm: 1, lever: .54 })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
    Object.assign(f.pilot, { mode: 'seated', focus: 0, x, y, z: f.z })
    f.rooms.resume(f, 0)
  }, { seed: 2 })
  const { hud, advance, read } = await load(page, data)
  await page.keyboard.press('p')
  await advance(300)
  await expect(hud).toHaveAttribute('data-pad', 'Span 1')
  await page.keyboard.press('Space')
  await simulateFlight(page, 250)
  await expect(hud).toHaveAttribute('data-lens', 'span')
  // Read the world buffer by itself. Labels, reticle and chart must
  // never substitute for the two physical markers on the catenary.
  const view = spanView(w, h, 0)
  const positions = highLine[0].balls.map(p => view.project(...p))
  const orange = await page.evaluate(positions => {
    window.flightRendering.pending()
    const canvas = document.querySelector('.chopper-valley-world')
    const gl = canvas.getContext('webgl2')
    return positions.map(({ x, y }) => {
      const rgb = new Uint8Array(9 * 9 * 4)
      gl.readPixels(Math.round(x * canvas.width / canvas.clientWidth) - 4,
        Math.round((1 - y / canvas.clientHeight) * canvas.height) - 4, 9, 9, gl.RGBA, gl.UNSIGNED_BYTE, rgb)
      let count = 0
      for (let i = 0; i < rgb.length; i += 4)
        if (rgb[i] > 172 && rgb[i] - rgb[i + 1] > 63 && rgb[i] - rgb[i + 2] > 110) count++
      return count
    })
  }, positions)
  expect(orange[0]).toBe(0)
  expect(orange[1]).toBeGreaterThan(3)
  expect(orange[2]).toBeGreaterThan(3)
  await page.keyboard.press('Space')
  await advance(150)
  await expect(hud).toHaveAttribute('data-lens', 'span')
  await page.keyboard.press('ArrowLeft')
  await advance(50)
  await page.keyboard.press('Space')
  await advance(150)
  await expect(hud).toHaveAttribute('data-lens', '')
  await expect(hud).toHaveAttribute('data-pad', 'Dam works')
  await expect(page.locator('.valley-task')).toContainText('Pick me up at Dam works')
  await expect(page.locator('.chopper-valley-tip')).toContainText('Release auto-hover')
  const report = (await read()).state.day.jobs.find(j => j.id === 'missing-marker')
  expect(report).toMatchObject({ visits: 1, paid: false, aboard: false })
})

test('Pause frees a trapped pilot without restarting the shift or losing paid work', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 })
  const data = shift(6, f => {
    evening(f)
    const p = f.pilot
    Object.assign(p, { x: 1312, y: 42, z: f.terrain(1312, 42) })
    f.rooms.update(f, 1 / 60)
    stand(p)
  })
  const { hud, advance, button, read } = await load(page, data)
  await page.keyboard.press('Escape')
  await advance(120)
  const recover = button('Return to firm ground')
  await expect(recover).toBeInViewport()
  await recover.click()
  await advance(200)
  const { state } = await read()
  expect(state.day.earnings).toBe(JSON.parse(data).state.day.earnings)
  expect(state.day.earnings).toBeGreaterThan(0)
  expect(state.pilot.x).not.toBe(1312)
  await expect(hud).toHaveAttribute('data-day', '6')
  await page.keyboard.press('Escape')
  await advance(120)
  await expect(recover).toHaveCount(0)
})

test('the first flight teaches collective and tilt while the cruise view stays steady through braking', async ({ page }, info) => {
  test.setTimeout(90_000)
  const data = shift(1, f => {
    Object.assign(f, { x: 0, y: 0, z: 80, grounded: false, rpm: 1, lever: 1, yaw: -Math.PI / 2, vy: -34, pitch: .49 })
    Object.assign(f.pilot, { x: 0, y: 0, z: 80, mode: 'seated', focus: 0 })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
  })
  await page.setViewportSize({ width: 1280, height: 720 })
  const { hud, advance, button } = await load(page, data)
  await button('Resume flight').click()
  await page.keyboard.down('ArrowUp')
  await advance(800)
  const help = page.locator('.valley-first-step')
  await expect(help).toContainText('Release W')
  const angle = async () => Number(await hud.getAttribute('data-elevation')) * 180 / Math.PI
  await advance(5400)
  await expect(help).toContainText('Shift + arrows')
  await expect(help).toBeInViewport({ ratio: 1 })
  expect(await angle()).toBeLessThan(19)
  await page.screenshot({ path: info.outputPath('cruise.png') })
  await page.keyboard.down(']')
  await advance(420)
  await page.keyboard.up(']')
  expect(await angle()).toBeGreaterThan(26)
  await page.screenshot({ path: info.outputPath('manual.png') })
  await page.keyboard.press('Backslash')
  await advance(1350)
  expect(await angle()).toBeLessThan(16)
  await page.keyboard.up('ArrowUp')
  await page.keyboard.down('ArrowDown')
  await advance(2800)
  await page.keyboard.up('ArrowDown')
  expect(await angle()).toBeCloseTo(14, 0)
  await page.screenshot({ path: info.outputPath('braking.png') })
})

test('a workshop order can be cancelled, paid for and kept through the next morning', async ({ page }, info) => {
  await page.setViewportSize({ width: 900, height: 560 })
  const { advance, button, read } = await load(page, shift(58, f => {
    f.day.morning.balance = 600000
    evening(f)
  }, { owned: 55, owing: 0 }))
  await page.keyboard.press('e')
  await advance(120)
  const scarf = button(/Orange scarf/)
  const initial = await page.locator('.summer-cash').textContent()
  await scarf.click()
  await expect(scarf).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.summer-cash')).not.toHaveText(initial)
  await page.screenshot({ path: info.outputPath('workshop.png') })
  await scarf.click()
  await expect(page.locator('.summer-cash')).toHaveText(initial)
  await expect(page.locator('.summer-workshop')).toContainText('You can charge more if your gear looks shiny and new.')
  await expect(button(/SUV restored/)).toBeEnabled()
  await button(/Helicopter restored/).click()
  await button('Sleep until morning').click()
  await advance(3500)
  expect((await read()).morning.season.extras).toEqual({ helicopter: true })
})

test('the SUV speedometer and wayfinder grow together on larger screens', async ({ page }, info) => {
  // Three full WebGL resizes can take a while on a software renderer.
  test.setTimeout(90_000)
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.fillText
    window.labels = {}
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
      if (this.canvas.dataset?.day) {
        const transform = this.getTransform()
        const p = transform.transformPoint({ x, y })
        const pixel = this.canvas.width / innerWidth
        window.labels[text] = { x: p.x / pixel, y: p.y / pixel, scale: Math.hypot(transform.a, transform.b) / pixel }
      }
      return draw.call(this, text, x, y, ...rest)
    }
  })
  const { advance } = await load(page, shift(2, f => {
    checkBoard(f.day, f.time)
    selectJob(f, 0)
    const { x, y, z } = f.truck
    Object.assign(f.truck, { ready: true, blend: 1, c: -1, s: 0, speed: 7, pace: 7, lead: 7 })
    Object.assign(f.pilot, { mode: 'driving', x, y, z, focus: 1, yaw: Math.PI })
    f.rooms.resume(f, 0)
  }))
  await page.keyboard.down('ArrowUp')
  for (const [width, height, scale] of [[800, 500, 1], [1920, 1080, 1.2], [2560, 1440, 1.6]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => { window.labels = {} })
    await advance(180)
    await page.screenshot({ path: info.outputPath('driving-' + width + '.png') })
    const labels = await page.evaluate(() => window.labels)
    const wayfinder = Object.keys(labels).find(label => /\d+ m$/.test(label))
    expect(wayfinder, JSON.stringify(labels)).toBeTruthy()
    for (const reading of [labels.mph, labels[wayfinder]]) {
      expect(reading.scale).toBeCloseTo(scale, 2)
      expect(reading.x).toBeGreaterThan(20)
      expect(reading.x).toBeLessThan(width - 20)
      expect(reading.y).toBeGreaterThan(10)
      expect(reading.y).toBeLessThan(height - 10)
    }
  }
})

test('Z calls Pepper from the bank to a swimming pilot', async ({ page }, info) => {
  test.setTimeout(60_000)
  const data = shift(10, (f, session) => {
    Object.assign(f.pilot, { x: 5, y: -7.5, z: 0, yaw: -Math.PI / 2 })
    stand(f.pilot)
    f.rooms.resume(f, 0)
    Object.assign(f.pepper, { x: 5, y: -6.2, z: 0, awake: true, nap: 0 })
    for (let i = 0; i < 300; i++)
      session.tick({ ...neutral(), walk: { x: 0, y: i < 236 ? -1 : 0 } }, 0)
    expect(f.pilot.travel.mode).toBe('swim')
    expect(f.pepper.lost).toBe(true)
  })
  const { advance, read } = await load(page, data)
  const tip = page.locator('.chopper-valley-tip')
  await expect(tip).toContainText('Call Pepper')
  await page.keyboard.press('z')
  await advance(4200)
  await expect(tip.filter({ hasText: 'Call Pepper' })).toBeHidden()
  await page.screenshot({ path: info.outputPath('swimming.png') })
  await page.keyboard.press('p')
  await advance(120)
  const { pepper, pilot } = (await read()).state
  expect(pepper.paddle).toBeGreaterThan(.9)
  expect(Math.hypot(pepper.x - pilot.x, pepper.y - pilot.y)).toBeLessThan(1.6)
})

for (const delay of [80, 900]) {
  test('restoring graphics during wake-up keeps the visible pilot with the save after ' + delay + ' ms', async ({ page }) => {
    test.setTimeout(90_000)
    const { advance, button, hud, read } = await load(page, shift(10))
    await page.keyboard.press('e')
    await advance(120)
    await button('Sleep until morning').click()
    await page.clock.runFor(100)
    const world = page.locator('.chopper-valley-world')
    await world.evaluate(async canvas => {
      const loss = canvas.getContext('webgl2').getExtension('WEBGL_lose_context')
      const lost = new Promise(resolve => canvas.addEventListener('webglcontextlost', () => resolve(), { once: true }))
      window.restoreGraphics = () => loss.restoreContext()
      loss.loseContext()
      await lost
    })
    await expect(page.getByRole('dialog')).toContainText('Graphics unavailable')
    await page.clock.runFor(delay)
    await world.evaluate(async canvas => {
      const restored = new Promise(resolve => canvas.addEventListener('webglcontextrestored', () => resolve(), { once: true }))
      window.restoreGraphics()
      await restored
    })
    await advance(750)
    await expect(button('Resume')).toBeVisible()
    await button('Resume').click()
    await advance(2900)
    await expect(hud).toHaveAttribute('data-day', '11')
    const before = Number(await hud.getAttribute('data-pilot-y'))
    await page.keyboard.down('ArrowUp')
    await advance(1100)
    await page.keyboard.up('ArrowUp')
    const moved = Number(await hud.getAttribute('data-pilot-y'))
    expect(moved).toBeLessThan(before - 1)
    await page.keyboard.press('p')
    await advance(100)
    const save = await read()
    expect(save.morning.number).toBe(11)
    expect(save.state.pilot.y).toBeCloseTo(moved, 1)
  })
}

test('a failed frame preserves the last save and offers a working reload', async ({ page }) => {
  test.setTimeout(90_000)
  const { advance, read, button, hud } = await load(page, shift(10))
  await page.keyboard.press('p')
  await advance(120)
  const saved = await read()
  await button('Resume').click()
  await advance(120)
  await hud.evaluate(canvas => {
    canvas.getContext('2d').clearRect = () => { throw Error('Interrupted instrument draw') }
  })
  await advance(100)
  await expect(page.getByRole('alert')).toContainText('Your summer is safe')
  await expect(page.getByRole('dialog', { name: 'Flight interrupted' })).toContainText('Interrupted instrument draw')
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  expect(await read()).toEqual(saved)
  await button('Reload last save').click()
  await advance(2650)
  await expect(hud).toHaveAttribute('data-day', '10')
  await page.keyboard.down('ArrowUp')
  await advance(900)
  await page.keyboard.up('ArrowUp')
  const x = Number(await hud.getAttribute('data-pilot-x'))
  const y = Number(await hud.getAttribute('data-pilot-y'))
  expect(Math.hypot(x - saved.state.pilot.x, y - saved.state.pilot.y)).toBeGreaterThan(1)
})

test('Blackwood opens with the bumpers, explains the score and lets Jason put out Sal’s gift', async ({ page }) => {
  await installFlightPad(page)
  const town = readTown({ clean: 6, gifts: { mug: 11 } })
  const { button, read } = await load(page, shift(15, undefined, { town, rescued: 1 }))
  const press = key => tap(page, key)
  await press(12)
  await press(4)
  await expect(button('Blackwood')).toBeFocused()
  const tab = page.getByRole('region', { name: 'Blackwood' })
  await expect(tab).toContainText('8 · Known')
  await press(13)
  await expect(button('How you earned it')).toBeFocused()
  await press(0)
  await expect(tab).toContainText('Clean flying+6')
  await expect(tab).toContainText('Rescues+2')
  await press(13)
  await expect(button('Set out the mug')).toBeFocused()
  await press(0)
  await expect(tab).toContainText('At home')
  await expect(button('Set out the mug')).toHaveCount(0)
  expect((await read()).state.day.shift.favors.displayed).toEqual(['mug'])
  for (const [width, height] of [[667, 375], [390, 730]]) {
    await page.setViewportSize({ width, height })
    await page.clock.runFor(100)
    await expect(button('Blackwood')).toBeInViewport({ ratio: 1 })
    expect(await tab.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
  }
})

test('Martin’s free print comes from the flight camera and leaves the paid contact sheet and clock alone', async ({ page }) => {
  // Match Evie’s camera check. Keep the shutter frames live at a size
  // the hosted software renderer can draw throughout the exposure.
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 640, height: 360 })
  await installFlightPad(page)
  const data = shift(25, (f, session) => {
    session.board('open')
    const t = subjects.approach
    Object.assign(f, { x: t.x, y: t.y, z: t.z + cameraDrop + t.height, yaw: -Math.PI / 2,
      autoHover: true, grounded: false, rpm: 1, lever: .54 })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
    Object.assign(f.pilot, { mode: 'seated', focus: 0, x: f.x, y: f.y, z: f.z })
    f.rooms.resume(f, 0)
  })
  const { advance, button, read, hud } = await load(page, data)
  const press = key => tap(page, key)
  await press(0)
  await advance(240)
  await press(12)
  await press(4)
  await expect(button('Blackwood')).toBeFocused()
  await button('Help Martin').click()
  await advance(250)
  await press(0)
  await advance(130)
  await expect(hud).toHaveAttribute('data-lens', 'open')
  await page.evaluate(() => { window.testPad.axes[1] = 1 })
  await advance(810)
  await page.evaluate(() => { window.testPad.axes[1] = 0 })
  await advanceSimulation(page, 1540)
  const { orders, favors } = (await read()).state.day.shift
  expect(favors.map).toBe('proof')
  expect(orders).toMatchObject({ prints: [], receipts: [], ticks: 0, approach: { id: 'approach' } })
  expect(orders.approach.image).toMatch(/^data:image\/jpeg;base64,/)
  expect(orders.approach.image.length).toBeGreaterThan(3500)
  await advance(710)
  await press(12)
  await press(4)
  await expect(page.getByRole('img', { name: /North bank/ })).toHaveAttribute('src', orders.approach.image)
  await expect(page.getByRole('region', { name: 'Blackwood' })).toContainText('Give Martin the print')
})

test('the map advance is a preview until bedtime and pays the business only once', async ({ page }) => {
  const town = readTown({ clean: 19 })
  const data = shift(30, f => {
    checkBoard(f.day, f.time)
    f.day.shift.favors = { map: 'corrected', rolls: 'delivered' }
  }, { owing: 500000, town }, 140000)
  const { button, advance, read } = await load(page, data)
  const report = async () => {
    await page.keyboard.press('e')
    await advance(160)
  }
  await report()
  await expect(button(/Order Second oven/)).toBeDisabled()
  await button(/Order Waterproof maps/).click()
  await expect(button(/Cancel Waterproof maps/)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.bw-trade').first()).toContainText('Kit’s payoff estimate')
  await expect(page.locator('.bw-preview')).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.bw-preview')).toContainText('Waterproof maps')
  // The maps leave $428, too little for a second order. Compare with
  // the scarf without having to know to cancel the maps first.
  await expect(page.locator('.summer-cash')).toContainText('$428.00')
  await button(/Orange scarf/).click()
  await expect(button(/Order Waterproof maps/)).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.bw-preview')).toContainText('Orange scarf')
  await button(/Order Waterproof maps/).click()
  await expect(button(/Orange scarf/)).toHaveAttribute('aria-pressed', 'false')
  await page.setViewportSize({ width: 667, height: 375 })
  await page.clock.runFor(100)
  await button(/Cancel Waterproof maps/).scrollIntoViewIfNeeded()
  const preview = page.locator('.bw-preview')
  await expect(preview).toBeInViewport({ ratio: 1 })
  await expect(preview.locator('strong')).toHaveText('$428.00')
  await expect(preview.getByText(/Payoff estimate/)).toBeVisible()
  await page.keyboard.press('Escape')
  await advance(160)
  expect((await read()).morning.season.town.invested).toBe(0)
  await report()
  await expect(button(/Order Waterproof maps/)).toHaveAttribute('aria-pressed', 'false')
  await button(/Order Waterproof maps/).click()
  await button('Sleep until morning').click()
  await advance(2750)
  const { morning } = await read()
  expect(morning.number).toBe(31)
  expect(morning.season.receipt.project).toBe('maps')
  expect(morning.season.town).toMatchObject({ invested: projects.maps.price, builds: { maps: { ordered: 30 } } })
  await page.keyboard.press('j')
  await advance(120)
  await button('Blackwood').click()
  await expect(button('Help Martin')).toBeEnabled()
  await expect(page.getByRole('region', { name: 'Blackwood' })).toContainText('Two boxes of maps')
  expect((await read()).morning.season.town.invested).toBe(projects.maps.price)
})

test('a hired winter pilot can change shores before prepaying four market days', async ({ page }) => {
  const town = readTown({ clean: 90, trips: 1, invested: projects.maps.price + projects.trip.price,
    builds: { maps: { ordered: 30, opened: 33 } }, work: { map: 'corrected' } })
  const data = shift(81, evening, { hired: true, owing: 0, town }, 350000)
  const { button, advance, read } = await load(page, data)
  await page.keyboard.press('e')
  await advance(160)
  await button('South cove ↔ Town green').click()
  await button(/Order South cove/).click()
  await expect(button(/Cancel South cove/)).toHaveAttribute('aria-pressed', 'true')
  await expect(button(/Order Market day/)).toHaveAttribute('aria-pressed', 'false')
  await button('Sleep until morning').click()
  await advance(2750)
  const { morning } = await read()
  expect(morning.number).toBe(82)
  expect(morning.season.town.market).toMatchObject({ shore: 'South cove', remaining: 4 })
  expect(morning.season.town.invested).toBe(town.invested + projects.month.price)
  expect(morning.season.plan.jobs.slice(-2).map(j => [j.id, j.agreed])).toEqual([['market-day', 0], ['market-home', 0]])
  await page.keyboard.press('j')
  await advance(120)
  await expect(button(/Market day.*Prepaid/)).toContainText('South cove')
  await button('Blackwood').click()
  await expect(page.getByRole('region', { name: 'Blackwood' })).toContainText('4 round trips prepaid')
})

test('the quoted private tour keeps two selected sights and the recommended pilot fee', async ({ page }) => {
  const town = readTown({ clean: 78, builds: { maps: { ordered: 30, opened: 33 }, oven: { ordered: 34, opened: 36 } } })
  const { button, advance, read } = await load(page, shift(59, undefined, { town }))
  await page.keyboard.press('j')
  await advance(120)
  await expect(page.locator('.bw-premium').first()).toContainText('Recommended pilot +$')
  await button(/Other routes & private tour/).click()
  await expect(button(/Follow the red line/)).toBeEnabled()
  await expect(button(/Breakfast above the lake/)).toBeEnabled()
  await button('Fox ridge').click()
  await expect(button(/Pilot’s choice/)).toHaveCount(0)
  await button('Lake shore').click()
  const book = button(/Pilot’s choice/)
  const price = await book.locator('b').first().textContent()
  await book.click()
  await advance(280)
  const { state, morning } = await read()
  const job = state.day.jobs.find(j => j.tour)
  expect(job.tour).toBe('private')
  expect(job.terms.sights).toEqual(['Fox ridge', 'Lake shore'])
  expect(job.premium).toBeGreaterThan(0)
  expect(price).toContain('$' + job.agreed / 100)
  expect(morning.season.plan.jobs.find(j => j.id === job.id).tour).toBeUndefined()
})
