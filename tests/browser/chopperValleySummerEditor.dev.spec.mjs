import { test, expect } from './helpers/test.mjs'
import { installFlightClock, pauseFlight, simulateFlight } from './helpers/chopperValley.mjs'

const editor = '/chopper-valley/story'
const field = (page, label) => page.getByLabel(label, { exact: true })
const button = (page, name) => page.getByRole('button', { name, exact: true })

test('summer, mission, timetable and dialogue share one undo history, draft and save', async ({ page }) => {
  let posted
  await page.route('**/__arcade/blackwood-story', async route => {
    if (route.request().method() !== 'POST') return route.continue()
    posted = route.request().postDataJSON()
    await route.fulfill({ json: { revision: 'test', dialogueRevision: 'script' } })
  })
  await page.goto(editor + '#days/60')
  await expect(field(page,'Day title')).toHaveValue('The last watch', { timeout: 15000 })
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('.bw-list a')).toHaveCount(60)
  await field(page,'Day title').fill('Last shift')
  await page.locator('.bw-paper a[href="#missions/last-watch"]').click()
  await field(page,'Mission brief').fill('Bring Nate and the fire log down to town.')
  await button(page.locator('nav'), 'Timeline').click()
  await button(page,'Day 60').click()
  await page.getByRole('button',{name:/Kit Ward · Day 60 · Morning/}).click()
  await field(page,'Kit Ward · Morning').fill('One last coffee')
  await button(page,'Edit morning stops').click()
  await field(page,'Morning stop 1 action').fill('Checking the log')
  await button(page.locator('nav'), 'Dialogue').click()
  await field(page,'Search the story').fill('Welcome to Blackwood')
  await page.locator('.bw-list a[href="#dialogue/tunnel"]').click()
  await field(page,'Kit · Line 1').fill('Good morning, {pilot}!')
  await button(page,'Undo').click()
  await expect(field(page,'Kit · Line 1')).toHaveValue(/Welcome to Blackwood/)
  await button(page,'Redo').click()
  await page.reload()
  await expect(field(page,'Kit · Line 1')).toHaveValue('Good morning, {pilot}!')
  await button(page,'Save').click()
  await expect(button(page,'Saved')).toBeDisabled()
  expect(posted.changes).toEqual({ 'arrival.welcome': 'Good morning, {pilot}!' })
  const { summer } = posted.story
  expect(summer.days[59].title).toBe('Last shift')
  expect(summer.days[59].lives.kit.morning.steps[0].action).toBe('Checking the log')
  expect(summer.edition.fields['last-watch']).toEqual(['request'])
  expect(summer.edition.schedules).toEqual([])
})

test('late summer rehearsal uses the draft and keeps the pilot save separate', async ({page, context}) => {
  test.setTimeout(60000)
  await page.goto(editor+'#missions/last-watch')
  await field(page, 'Mission title').fill('The final page')
  const launch = context.waitForEvent('page')
  await button(page,'Play day 60').click()
  const game = await launch
  try {
    await expect(game.locator('canvas[data-day]')).toHaveAttribute('data-day','60',{timeout:25000})
    await game.keyboard.press('j')
    await expect(game.locator('.valley-order').first()).toContainText('The final page',{timeout:10000})
    expect(await game.evaluate(() => localStorage.getItem('chopper-valley:blackwood:day:2'))).toBeNull()
  } finally { await game.close() }
})

test('on a narrow screen, open a visitor’s real routine, then change a seasonal drawing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto(editor + '#timeline/21/mina/morning')
  await page.getByRole('button', { name: /Mina Cho · Day 21 · Morning/ }).click()
  await expect(page.locator('.bw-inspect')).toContainText('Having breakfast on Town green')
  await page.goto(editor + '#days/22')
  await button(page,'Use One hill left').click()
  await expect(page.locator('.bw-slot a[href="#missions/switchbacks"]')).toBeVisible()
  await expect(button(page,'Save')).toBeEnabled()
  await button(page.locator('nav'),'Dialogue').click()
  await field(page,'Search the story').fill('Welcome to Blackwood')
  await page.locator('.bw-list a[href="#dialogue/tunnel"]').click()
  await field(page,'Kit · Line 1').fill('Hello {unknown}')
  await expect(page.getByRole('alert')).toContainText('braces')
  await expect(button(page,'Save')).toBeDisabled()
  await field(page,'Kit · Line 1').fill('Hello {pilot}')
  await expect(button(page,'Save')).toBeEnabled()
  expect(await page.locator('.bw-top').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
})

test('the tunnel plays unsaved dialogue with the pilot’s name', async ({ page, context }) => {
  test.setTimeout(60000)
  await installFlightClock(page)
  await context.addInitScript(() => { window.flightRendering = { paused: true } })
  await page.goto(editor + '#dialogue/tunnel')
  await field(page, 'Kit · Line 1').fill('Hello {pilot}, I see your headlights!')
  const launch = context.waitForEvent('page')
  await button(page, 'Play arrival').click()
  const game = await launch
  try {
    await expect(game.locator('canvas[data-day]')).toHaveAttribute('data-day', '1', { timeout: 25000 })
    await pauseFlight(game)
    await simulateFlight(game, 2600)
    await game.keyboard.down('w')
    await simulateFlight(game, 5000)
    await expect(game.locator('.valley-task .valley-dialogue')).toContainText('Hello Jason, I see your headlights!', { timeout: 20000 })
    await game.keyboard.up('w')
  } finally { await game.close() }
})

test('shared directions and rescue radio templates are editable and searchable', async ({page}) => {
  await page.goto(editor + '#dialogue/rescue-radio')
  await field(page, 'Kit · Pier · Line 2').fill('There’s a flash! {patient} is waving.')
  await expect(button(page, 'Save')).toBeEnabled()
  await field(page, 'Search the story').fill('the spillway')
  await page.locator('.bw-list a[href="#dialogue/directions"]').click()
  await expect(page.getByLabel(/Kit · Dam works · Line/)).toHaveValue(/spillway/)
  await field(page, 'Search the story').fill('There’s a flash')
  await page.locator('.bw-list a[href="#dialogue/rescue-radio"]').click()
  await expect(field(page, 'Kit · Pier · Line 2')).toHaveValue('There’s a flash! {patient} is waving.')
})
