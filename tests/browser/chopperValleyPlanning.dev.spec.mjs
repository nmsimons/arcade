import { greetInPractice } from './helpers/blackwood.mjs'
import { advanceFlight, installFlightClock, pauseFlight } from './helpers/chopperValley.mjs'
import { test, expect } from './helpers/test.mjs'
import { story } from '../../src/games/chopperValley/story/book.ts'
import { price, dayQuote } from '../../src/games/chopperValley/story/rates.ts'
import { money } from '../../src/games/chopperValley/daybook.ts'
import { jobSites } from '../../src/games/chopperValley/jobs.ts'
import { routeFrame } from '../../src/games/chopperValley/routeChart.ts'

// These fixtures exercise the original repeating calendar.
const editor = '/chopper-valley/story?classic'
const slot = 'chopper-valley:blackwood:day:2'
const field = (page, label) => page.getByLabel(label, { exact: true })
const button = (page, name) => page.getByRole('button', { name, exact: true })
const saveDraft = (page) =>
  page.evaluate(() => JSON.parse(sessionStorage.getItem('blackwood-story:unsaved')).story)
const fare = (m, radio = false) => money(price(m, jobSites(), radio).fare)
async function capture(page, info, name) {
  if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath(name + '.png') })
}

test('start with a job, change its parcel, people, route and weather, then quote it as a call', async ({
  page,
}) => {
  await page.goto(editor)
  await expect(button(page.locator('nav'), 'Missions')).toHaveAttribute('aria-pressed', 'true')
  await expect(field(page, 'Mission title')).toHaveValue(story.missions.relay.title)
  const total = field(page, 'Calculated fare')
  await expect(total).toHaveText(fare(story.missions.relay))
  await field(page, 'Parcel').selectOption('shears')
  await expect(field(page, 'To')).toHaveValue('Dam works')
  await field(page, 'From').selectOption('Freight depot')
  await field(page, 'To').selectOption('Fire lookout')
  await field(page, 'Route weather').selectOption('windy')
  await field(page, 'Add a person').selectOption('nate')
  await field(page, 'Role for Nate Hart').selectOption('receiver')
  const m = {
    ...story.missions.relay,
    parcel: 'shears',
    from: 'Freight depot',
    to: 'Fire lookout',
    weather: 'windy',
  }
  await expect(total).toHaveText(fare(m))
  await button(page, 'Radio +20%').click()
  await expect(total).toHaveText(fare(m, true))
  const timing = field(page, 'Timing for ' + story.missions.relay.title + ' on day 1')
  await expect(timing).toHaveValue('board')
  await timing.selectOption('check-in')
  await expect(button(page, 'Save')).toBeEnabled()
  await page.reload()
  await expect(total).toHaveText(fare(m, true))
  const draft = await saveDraft(page)
  expect(draft.missions.relay.contacts).toContainEqual({ role: 'receiver', person: 'nate' })
  expect(draft.missions.relay.fare).toBeUndefined()
  expect(draft.days[0].jobs).toEqual([])
  expect(draft.days[0].calls.at(-1)).toEqual({ id: 'relay', when: 'check-in' })
})

test('north and south stops stay on the editor map through resizes and changes of display density', async ({
  page,
  context,
}) => {
  const view = await context.newCDPSession(page)
  await page.goto(editor + '#missions/crag')
  await field(page, 'From').selectOption('Freight depot')
  await field(page, 'To').selectOption('Logging camp')
  const stops = ['Freight depot', 'Logging camp'].map((name) => jobSites().find((s) => s.name === name))
  const chart = page.getByRole('img', { name: 'Chart of Freight depot → Logging camp' })
  for (const [width, height, deviceScaleFactor] of [
    [1377, 883, 1],
    [1377, 883, 1.5],
    [393, 843, 2],
    [883, 673, 1],
  ]) {
    await view.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false })
    await expect
      .poll(async () => {
        const [w, h] = await chart.evaluate((c) => [c.clientWidth, c.clientHeight])
        const { x, y, zoom } = routeFrame(stops, w, h, 'editor')
        const points = stops.map((p) => [x + p.x * zoom, y + p.y * zoom])
        return chart.evaluate(
          (c, { points, ratio }) => {
            if (c.width !== Math.round(c.clientWidth * ratio) || c.height !== Math.round(c.clientHeight * ratio))
              return { css: [c.clientWidth, c.clientHeight], pixels: [c.width, c.height], ratio }
            const ctx = c.getContext('2d')
            return points.map(([u, v]) =>
              Array.from(ctx.getImageData(u * ratio, v * ratio, 1, 1).data.slice(0, 3)),
            )
          },
          { points, ratio: deviceScaleFactor },
        )
      })
      .toEqual([
        [23, 55, 47],
        [235, 103, 40],
      ])
  }
})

test('a new day can begin with a medical call and run without a custom brief', async ({
  page,
  context,
}, info) => {
  test.setTimeout(60000)
  const n = story.days.length + 1
  await page.goto(editor + '#days/1')
  await button(page, 'New day').click()
  await field(page, 'Title').fill('After the show')
  await button(page, 'Create day').click()
  await button(page, 'New call').click()
  const modal = page.getByRole('dialog')
  await field(modal, 'Title').fill('The return journey')
  await field(modal, 'Mission type').selectOption('medevac')
  await field(modal, 'Person to rescue').selectOption('joy')
  await button(modal, 'Create mission').click()
  await expect(field(page, 'Timing for The return journey on day ' + n)).toHaveValue('check-in')
  await field(page, 'From').selectOption('Stockyard')
  await field(page, 'Injury').selectOption('leg1')
  const request = field(page, 'Mission brief')
  await expect(request).toHaveValue('')
  await expect(request).toHaveAttribute('placeholder', /Joy Rhodes.*Stockyard.*Right leg injury.*Treatment/)
  const words = await request.getAttribute('placeholder')
  await button(page, 'Use as a draft').click()
  await expect(request).toHaveValue(words)
  await field(page, 'From').selectOption('Town green')
  await expect(request).toHaveValue(words)
  await request.fill('')
  await expect(request).toHaveAttribute('placeholder', /Town green/)
  await field(page, 'From').selectOption('Stockyard')
  await expect(button(page, 'Save')).toBeEnabled()
  const fare = await field(page, 'Calculated fare').textContent()
  const launch = context.waitForEvent('page')
  await button(page, 'Play day ' + n).click()
  const game = await launch
  try {
    await expect(game.locator('canvas[data-day]')).toHaveAttribute('data-day', String(n), { timeout: 25000 })
    await expect(game.locator('.valley-task')).toContainText(/Check the job board/, { timeout: 15000 })
    await game.keyboard.press('j')
    const order = game.locator('.valley-order')
    await expect(order).toHaveCount(1)
    await expect(order).toContainText('Emergency')
    await expect(order).toContainText(words)
    await expect(order).toContainText(fare)
    await capture(game, info, 'first-call')
    await order.click()
    await expect(game.locator('.valley-task')).toContainText('Joy')
  } finally {
    await game.close()
  }
})

test('a planner can re-time a call, fix a loop, and see the value of the whole day change', async ({ page }) => {
  await page.goto(editor + '#days/2')
  const total = field(page, 'Potential earnings')
  const first = field(page, 'Timing for ' + story.missions.crag.title + ' on day 2')
  const other = field(page, 'Timing for ' + story.missions.pier.title + ' on day 2')
  const income = (radio) =>
    money(price(story.missions.crag, jobSites()).fare + price(story.missions.pier, jobSites(), radio).fare)
  await expect(total).toHaveText(income(true))
  await other.selectOption('board')
  await expect(total).toHaveText(income(false))
  await other.selectOption('completed')
  await first.selectOption('accepted')
  await expect(page.getByRole('alert')).toContainText('wait for each other')
  await expect(button(page, 'Play day 2')).toBeDisabled()
  await first.selectOption('board')
  await other.selectOption('either')
  await field(page, 'Seconds after check-in for ' + story.missions.pier.title).fill('60')
  await expect(total).toHaveText(income(true))
  await expect(page.locator('.bw-agenda')).toContainText('60 sec')
  await expect(button(page, 'Play day 2')).toBeEnabled()
  expect((await saveDraft(page)).days[1].calls).toEqual([
    { id: 'pier', when: 'either', after: 'crag', seconds: 60 },
  ])
})

test('try a day in the editor, answer a call first, then finish in any order without changing a save or draft', async ({
  page,
}, info) => {
  await page.goto(editor + '#days/9')
  const quote = await field(page, 'Potential earnings').textContent()
  await button(page, 'Try dispatch').click()
  const run = page.getByRole('complementary', { name: 'Dispatch rehearsal' })
  const earnings = field(run, 'Fares earned')
  const { clinic, hiking, 'field-glasses': glasses } = story.missions
  await button(run, 'Check in').click()
  await expect(run).not.toContainText(glasses.title)
  await button(run, 'Accept ' + hiking.title).click()
  await expect(run).toContainText('On the radio · ' + glasses.title)
  await expect(run).toContainText('Fran McKay')
  await capture(page, info, 'rehearsal')
  await button(run, 'Answer ' + glasses.title).click()
  await button(run, 'Finish ' + glasses.title).click()
  await expect(earnings).toHaveText(fare(glasses, true))
  await button(run, 'Accept ' + clinic.title).click()
  await button(run, 'Finish ' + clinic.title).click()
  await button(run, 'Finish ' + hiking.title).click()
  await expect(earnings).toHaveText(quote)
  await expect(run).toContainText('All jobs paid')
  await expect(run.getByRole('listitem')).toHaveCount(8)
  await button(run, 'Restart rehearsal').click()
  await expect(earnings).toHaveText('$0')
  await expect(button(run, 'Check in')).toBeVisible()
  expect(
    await page.evaluate(
      (key) => [localStorage.getItem(key), sessionStorage.getItem('blackwood-story:unsaved')],
      slot,
    ),
  ).toEqual([null, null])
})

test('try both ways of triggering a call and check the rehearsal resets on changing the timing', async ({
  page,
}) => {
  await page.goto(editor + '#days/2')
  await button(page, 'Try dispatch').click()
  const run = page.getByRole('complementary', { name: 'Dispatch rehearsal' })
  await button(run, 'Check in').click()
  await button(run, 'Wait 45 seconds').click()
  const call = button(run, 'Answer ' + story.missions.pier.title)
  await expect(call).toBeVisible()
  await field(page, 'Seconds after check-in for ' + story.missions.pier.title).fill('90')
  await expect(call).toHaveCount(0)
  await button(run, 'Check in').click()
  await expect(button(run, 'Wait 90 seconds')).toBeVisible()
  await button(run, 'Accept ' + story.missions.crag.title).click()
  await button(run, 'Finish ' + story.missions.crag.title).click()
  await expect(call).toBeVisible()
  await expect(button(run, 'Wait 90 seconds')).toHaveCount(0)
})

test('rehearse a delivery, compare the next morning with and without it and play both versions', async ({
  page,
  context,
}, info) => {
  test.setTimeout(80000)
  await page.addInitScript((k) => {
    if (!localStorage.getItem(k)) localStorage.setItem(k, 'regular day')
  }, slot)
  await page.goto(editor + '#days/9')
  await button(page, 'Try dispatch').click()
  const run = page.getByRole('complementary', { name: 'Dispatch rehearsal' })
  const later = run.getByRole('region', { name: 'What changes later' })
  await button(run, 'Check in').click()
  await button(run, 'Accept A long walk home').click()
  await expect(run).toContainText(story.missions['field-glasses'].request)
  await button(run, 'Answer Keep an eye out').click()
  await expect(later).toHaveCount(0)
  await button(run, 'Finish Keep an eye out').click()
  await expect(later).toContainText(story.missions.ledge.briefs[0].request)
  await button(run, 'Finish A long walk home').click()
  await button(run, 'Accept Back to the surgery').click()
  await button(run, 'Finish Back to the surgery').click()
  await expect(later).toContainText('Edit brief')
  await capture(page, info, 'later')
  for (const delivered of [true, false]) {
    if (!delivered) await button(later, 'Without this job').click()
    const words = delivered ? story.missions.ledge.briefs[0].request : story.missions.ledge.request
    await expect(later).toContainText(words)
    const launch = context.waitForEvent('page')
    await button(later, 'Play this version of day 10').click()
    const game = await launch
    try {
      await expect(game.locator('canvas[data-day]')).toHaveAttribute('data-day', '10', { timeout: 25000 })
      await expect(game.locator('.valley-task')).toContainText(/Check the job board/, { timeout: 15000 })
      await game.keyboard.press('j')
      await expect(game.locator('.valley-order')).toContainText(words)
      await capture(game, info, delivered ? 'sighting' : 'ordinary')
    } finally {
      await game.close()
    }
  }
  await button(run, 'Restart rehearsal').click()
  await expect(later).toHaveCount(0)
  expect(
    await page.evaluate((k) => [localStorage.getItem(k), sessionStorage.getItem('blackwood-story:unsaved')], slot),
  ).toEqual(['regular day', null])
})

test('simultaneous calls keep the newest person at the top until answered', async ({ page }) => {
  await page.goto(editor + '#days/2')
  const { crag, pier } = story.missions
  for (const m of [pier, crag]) await field(page, 'Timing for ' + m.title + ' on day 2').selectOption('check-in')
  await button(page, 'Try dispatch').click()
  const run = page.getByRole('complementary', { name: 'Dispatch rehearsal' })
  await button(run, 'Check in').click()
  await expect(run).toContainText('2 incoming calls')
  const order = run.getByRole('article').first()
  await expect(order).toContainText(crag.title)
  await button(order, 'Answer ' + crag.title).click()
  await expect(order).toContainText(pier.title)
  await expect(run).toContainText('On the radio · ' + pier.title)
})

test('trace a single person across days or zoom in on one shift, edit the afternoon and return to that moment', async ({
  page,
}, info) => {
  await page.goto(editor + '#timeline/6/fran')
  const table = page.getByRole('table')
  const sel = table.locator('button[aria-pressed=true]')
  await expect(sel).toContainText(story.missions['smoke-test'].title)
  await sel.press('ArrowRight')
  await expect(page).toHaveURL(/#timeline\/7\/fran$/)
  await expect(sel).toContainText(story.missions.relief.title)
  await sel.press('ArrowLeft')
  await button(page, 'Day 06').click()
  await expect(table).toHaveAccessibleName('People on day 6')
  await button(page, 'Active on day 6').click()
  await expect(table).not.toContainText('Anita Bell')
  const fran = table.getByRole('row').filter({ hasText: 'Fran McKay' })
  await fran.getByRole('button', { name: /Day 6 · Afternoon/ }).click()
  const afternoon = field(page, 'Fran McKay · Afternoon')
  const previous = await afternoon.inputValue()
  await afternoon.fill('Watches Ruth take the long way back from the mill.')
  await expect(sel).toContainText('Watches Ruth')
  await button(page, 'Undo').click()
  await expect(afternoon).toHaveValue(previous)
  await button(page, 'Redo').click()
  await page.reload()
  await expect(sel).toContainText('Watches Ruth')
  await expect(page).toHaveURL(/#timeline\/6\/fran\/afternoon$/)
  await capture(page, info, 'timeline')
  await field(page, 'Find a person').fill('captain')
  await expect(table.getByRole('row')).toHaveCount(3)
  await button(page, 'All days').click()
  await expect(sel).toContainText(story.missions.watch.title)
  await expect(sel).toBeInViewport()
})

test('follow the money from the mission to the day and keep it in view while browsing the cast', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(editor + '#missions/field-glasses')
  await page.getByRole('link', { name: 'Radio call on day 9' }).click()
  const quote = dayQuote(story, story.days[8], jobSites())
  await expect(field(page, 'Potential earnings')).toHaveText(money(quote.total))
  await page.goto(editor + '#timeline/9/val')
  const grid = page.locator('.bw-scroll')
  const row = grid.locator('tr[data-pilot=true]')
  await expect(row.locator('td[data-day=true]')).toContainText(
    money(quote.total) + ' · ' + (quote.metres / 1000).toFixed(1) + ' km',
  )
  await expect(grid).toHaveAttribute('data-pin', 'true')
  await expect(grid.locator('[aria-pressed=true]')).toBeInViewport()
  const top = await grid.locator('thead th').first().boundingBox()
  const pilot = await row.locator('td[data-day=true]').boundingBox()
  expect(Math.abs(top.y + top.height - pilot.y)).toBeLessThan(2)
  await page.setViewportSize({ width: 620, height: 360 })
  await expect(grid).toHaveAttribute('data-pin', 'false')
})

test('the selected day and narrow-screen controls remain usable without the drawer hiding the table', async ({
  page,
}) => {
  for (const [width, height] of [
    [390, 844],
    [620, 360],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto(editor + '#timeline/12/kit/afternoon')
    const grid = page.locator('.bw-scroll')
    await expect(grid.locator('button[aria-pressed=true]')).toBeInViewport()
    const header = page.locator('.bw-calendar header')
    const overlap = await header.evaluate((el) => {
      const boxes = Array.from(el.children)
        .filter((c) => c.clientWidth)
        .map((c) => c.getBoundingClientRect())
      return boxes.some((a, i) =>
        boxes.some(
          (b, j) => i !== j && a.x < b.right - 1 && a.right > b.x + 1 && a.y < b.bottom - 1 && a.bottom > b.y + 1,
        ),
      )
    })
    expect(overlap).toBe(false)
    await button(page, 'All days').click()
    const cell = grid.locator('button[aria-pressed=true]')
    await expect(cell).toBeInViewport()
    await cell.click()
    await expect(page.locator('.bw-inspect')).toBeVisible()
    await expect(field(page, 'Kit Ward · Evening')).toBeVisible()
    if (width <= 1050) {
      await button(page, 'Close daily story').click()
      await expect(page.locator('.bw-inspect')).toBeHidden()
    }
  }
})

test('an unsaved call arrives on accepting Robin’s ride without stealing the route or touching the real save', async ({
  page,
  context,
}, info) => {
  test.setTimeout(65000)
  await page.addInitScript((k) => localStorage.setItem(k, 'my own game'), slot)
  await page.goto(editor + '#missions/field-glasses')
  const words = 'The case is on the counter. Leave it by the ladder.'
  await field(page, 'Mission brief').fill(words)
  await field(page, 'Route weather').selectOption('breeze')
  const quote = await field(page, 'Calculated fare').textContent()
  await expect(field(page, 'Timing for ' + story.missions['field-glasses'].title + ' on day 9')).toHaveValue(
    'accepted',
  )
  const launch = context.waitForEvent('page')
  await button(page, 'Play day 9').click()
  const game = await launch
  try {
    await expect(game.locator('canvas[data-day]')).toHaveAttribute('data-day', '9', { timeout: 25000 })
    await expect(game.locator('.valley-task')).toContainText(/Check the job board/, { timeout: 18000 })
    await game.keyboard.press('j')
    const jobs = game.locator('.valley-order')
    await expect(jobs).toHaveCount(2)
    await expect(jobs.filter({ hasText: words })).toHaveCount(0)
    await jobs.filter({ hasText: story.missions.hiking.title }).click()
    await expect(game.locator('.valley-radio')).toContainText('Late request at Town green')
    await expect(game.locator('.valley-task')).toContainText('Robin')
    await capture(game, info, 'incoming')
    await game.keyboard.press('j')
    await expect(jobs).toHaveCount(3)
    const call = jobs.filter({ hasText: words })
    await expect(call).toBeFocused()
    await expect(call).toContainText(quote)
    await expect(call).toContainText('20% included')
    await expect(call).toContainText('West wind')
    await capture(game, info, 'call')
    await game.keyboard.press('Escape')
    await expect(game.locator('.valley-task')).toContainText('Robin')
    await expect(game.locator('.valley-radio')).toContainText('Fran McKay')
    await game.keyboard.press('j')
    await call.click()
    await expect(game.locator('.valley-radio')).toHaveCount(0)
    await expect(game.locator('.valley-task')).toContainText('Pike Hardware')
    expect(await game.evaluate((k) => localStorage.getItem(k), slot)).toBe('my own game')
  } finally {
    await game.close()
  }
})

test('a personal note stays in the editor and a resident offers a wordless greeting', async ({
  page,
  context,
}, info) => {
  test.setTimeout(65000)
  await page.goto(editor + '#timeline/1/kit/morning')
  await field(page, 'Kit Ward · Morning').fill('Do not let the pilot see the old invoice.')
  await expect(page.locator('[data-part="morning"]').first()).not.toContainText(/Mood|New interaction/)
  const launch = context.waitForEvent('page')
  await button(page, 'Visit Kit Ward · Morning').click()
  const game = await launch
  try {
    await greetInPractice(game, 'kit', 'happy')
    await expect(game.locator('body')).not.toContainText(/old invoice|The till/)
    await capture(game, info, 'kit')
  } finally {
    await game.close()
  }
  await expect(field(page, 'Kit Ward · Morning')).toHaveValue(/old invoice/)
})

test('an authored medical pickup has matching details and fare on the real board', async ({
  page,
  context,
}, info) => {
  test.setTimeout(65000)
  await page.goto(editor + '#missions/gate')
  await expect(field(page, 'Mission type')).toHaveValue('medevac')
  await expect(field(page, 'From')).toBeEnabled()
  await expect(field(page, 'To')).toBeDisabled()
  await expect(field(page, 'Injury')).toHaveValue('arm-1')
  await expect(field(page, 'Role for Art Rhodes')).toHaveValue('caller')
  await field(page, 'From').selectOption('Stockyard')
  await field(page, 'Injury').selectOption('leg1')
  await field(page, 'Timing for ' + story.missions.gate.title + ' on day 7').selectOption('check-in')
  const quote = fare({ ...story.missions.gate, from: 'Stockyard', injury: { kind: 'leg', side: 1 } }, true)
  await expect(field(page, 'Calculated fare')).toHaveText(quote)
  const launch = context.waitForEvent('page')
  await button(page, 'Play day 7').click()
  const game = await launch
  try {
    await expect(game.locator('.valley-task')).toContainText(/Check the job board/, { timeout: 25000 })
    await game.keyboard.press('j')
    await capture(game, info, 'joy')
    const job = game.locator('.valley-order').filter({ hasText: story.missions.gate.title })
    await expect(job).toContainText(quote)
    await expect(job).toContainText('Stockyard')
    await expect(job).toContainText('Called in by Art Rhodes')
  } finally {
    await game.close()
  }
})

test('visit an edited resident in the right room, observe the next stop and talk without replacing a save', async ({
  page,
  context,
}, info) => {
  test.setTimeout(60000)
  await page.addInitScript((k) => localStorage.setItem(k, 'my own game'), slot)
  await page.goto(editor + '#timeline/1/doug/morning')
  await button(page, 'Edit morning stops').click()
  await field(page, 'Morning stop 1 place').selectOption('ropes')
  await field(page, 'Morning stop 1 movement').selectOption('letter')
  await field(page, 'Morning stop 1 action').fill('Reading the price tag')
  await field(page, 'Morning stop 1 seconds').fill('3')
  await field(page, 'Morning stop 2 place').selectOption('here')
  await field(page, 'Morning stop 2 action').fill('Counting out the last of his cash')
  await field(page, 'Morning stop 2 seconds').fill('30')
  await button(page, 'Finish editing morning stops').click()
  const draft = await saveDraft(page)
  expect(draft.days[0].lives.doug.morning.steps[0]).toMatchObject({
    at: 'ropes', motion: 'letter', action: 'Reading the price tag', seconds: 3,
  })
  expect(draft.cast.doug.routine).toEqual(story.cast.doug.routine)
  // The rehearsal opens in its own tab. Drive the three-second stop by
  // simulation time even when software rendering falls behind the flight clock.
  await installFlightClock(context, { deferFirstDraw: true })
  const launch = context.waitForEvent('page')
  await button(page, 'Visit Doug North · Morning').click()
  const game = await launch
  try {
    const task = game.locator('.valley-task')
    await expect(task).toHaveText('Doug North · Reading the price tag', { timeout: 25000 })
    await pauseFlight(game)
    await advanceFlight(game, 100)
    await expect(game.locator('canvas[data-day]')).toHaveAttribute('data-room', 'Shop floor')
    await advanceFlight(game, 3100)
    await expect(task).toHaveText('Doug North · Counting out the last of his cash')
    await capture(game, info, 'visiting-doug')
    await game.keyboard.press('e')
    await advanceFlight(game, 100)
    await expect(game.locator('canvas[data-day]')).toHaveAttribute('data-greeting', 'doug')
    await expect(game.locator('canvas[data-day]')).toHaveAttribute('data-mood', 'awkward')
    expect(await game.evaluate((k) => localStorage.getItem(k), slot)).toBe('my own game')
  } finally {
    await game.close()
  }
})

test('travel, partner and delivery conditions stay with the right stops in the timeline', async ({ page }) => {
  await page.goto(editor + '#timeline/1/ken/afternoon')
  await button(page, 'Edit afternoon stops').click()
  // Ken now drives out first, then comes back to fit the relay.
  await expect(field(page, 'Afternoon stop 2 travel')).toHaveValue('hydro')
  await field(page, 'Afternoon stop 1 wait for').selectOption('paid:relay')
  await field(page, 'Afternoon stop 3 wait for').selectOption('martin')
  await button(page, 'Move Afternoon stop 3 earlier').click()
  await button(page, 'Move Afternoon stop 2 earlier').click()
  const stops = async () => (await saveDraft(page)).days[0].lives.ken.afternoon.steps
  expect((await stops())[0].meet).toBe('martin')
  expect((await stops())[1].after).toEqual({ mission: 'relay', when: 'paid' })
  for (let i = 3; i > 1; i--) await button(page, 'Move Afternoon stop ' + i + ' earlier').click()
  expect((await stops())[0].at).toBe('valves')
  expect((await stops())[0].via).toBeUndefined()
  await button(page, 'Move Afternoon stop 1 later').click()
  await field(page, 'Afternoon stop 2 travel').selectOption('hydro')
  expect((await stops())[1].via).toBe('hydro')
  await button(page, 'Remove Afternoon stop 1').click()
  expect((await stops())[0].via).toBeUndefined()
  await button(page, 'Use usual routine').click()
  expect(await stops()).toBeUndefined()
  await expect(button(page, 'Save')).toBeEnabled()
})

test('a customer can book a helicopter, add guests or choose a remote handoff and see the actual quote', async ({ page, context }) => {
  test.setTimeout(60000)
  await page.goto(editor + '#missions/spare-seat')
  const quote = field(page, 'Calculated fare')
  const job = story.missions['spare-seat']
  const direct = field(page, 'Customer requires a helicopter')
  await expect(quote).toHaveText(fare(job, true))
  await expect(direct).not.toBeChecked()
  await direct.check()
  const charter = { ...job, helicopter: true }
  await expect(quote).toHaveText(fare(charter, true))
  await field(page, 'Second passenger').selectOption('lou')
  await field(page, 'Third passenger').selectOption('robin')
  const trio = { ...charter, companions: ['lou', 'robin'] }
  await expect(quote).toHaveText(fare(trio, true))
  await expect(page.locator('.bw-quote')).toContainText('Extra passengers × 2')
  await field(page, 'Timing for ' + job.title + ' on day 1').selectOption('check-in')
  const launch = context.waitForEvent('page')
  await button(page, 'Play day 1').click()
  const game = await launch
  try {
    await expect(game.locator('.valley-task')).toContainText('Check the job board', { timeout: 20000 })
    await game.keyboard.press('j')
    const preview = game.locator('.valley-order').filter({ hasText: job.title })
    await expect(preview).toContainText(fare(trio, true))
    await expect(preview).toContainText('Helicopter only')
    await expect(preview).toContainText('3 passengers')
  } finally {
    await game.close()
  }
  await field(page, 'To').selectOption('Fox ridge')
  await expect(direct).toHaveCount(0)
  await expect(page.getByText('Helicopter required. No road access at Fox ridge.')).toBeVisible()
  await expect(quote).toHaveText(fare({ ...trio, to: 'Fox ridge' }, true))
  await field(page, 'From').selectOption('Spruce hollow')
  await expect(quote).toHaveText(fare({ ...trio, from: 'Spruce hollow', to: 'Fox ridge' }, true))
  await expect(page.locator('.bw-quote')).toContainText('Remote landing · Spruce hollow')
  await field(page, 'Mission type').selectOption('freight')
  await field(page, 'To').selectOption('Lake shore')
  await expect(page.locator('.bw-quote')).toContainText('Remote landing · Lake shore')
  await expect(page.locator('.bw-quote')).not.toContainText('Extra passenger')
})
