import { book } from './helpers/blackwood.mjs'
import { test, expect } from './helpers/test.mjs'

// These fixtures exercise the original repeating calendar.
const editor = '/chopper-valley/story?classic'
const slot = 'chopper-valley:blackwood:day:2'
const field = (page, label) => page.getByLabel(label, { exact: true })
const button = (page, name) => page.getByRole('button', { name, exact: true })
const paper = (page) => page.locator('.bw-paper')

test('create a day and a trip, check the draft and submit the story without interaction settings', async ({
  page,
}) => {
  let posted
  // Exercise the real read and serialisation paths. Never write to the checkout.
  await page.route('**/__arcade/blackwood-story', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    posted = route.request().postDataJSON()
    await route.fulfill({ json: { revision: 'test-revision' } })
  })
  await page.goto(editor)
  await button(page.locator('nav'), 'Days').click()
  await button(page, 'New day').click()
  await field(page, 'Title').fill('Open season')
  await button(page, 'Create day').click()
  await expect(page.getByRole('alert')).toContainText('Schedule a mission')
  await expect(button(page, 'Save')).toBeDisabled()
  await button(paper(page), 'New mission').click()
  await field(page, 'Title').fill('Before sunrise')
  const modal = page.getByRole('dialog')
  await field(modal, 'Client').selectOption('robin')
  await field(modal, 'Mission type').selectOption('tour')
  await button(page, 'Create mission').click()
  await field(page, 'Mission brief').fill('A clear morning for a flight over the rapids.')
  await field(page, 'Add a sight').selectOption('Box Canyon')
  await button(page, 'Move sight 3 earlier').click()
  await expect(field(page, 'Sight 2')).toHaveValue('Box Canyon')
  await expect(paper(page)).toContainText('Box Canyon →')
  const fare = field(page, 'Calculated fare')
  const weather = field(page, 'Route weather')
  const before = await fare.innerText()
  await weather.selectOption('windy')
  const withWind = '$' + (Number(before.slice(1)) + 20)
  await expect(fare).toHaveText(withWind)
  await button(page, 'Undo').click()
  await expect(fare).toHaveText(before)
  await button(page, 'Redo').click()
  await expect(fare).toHaveText(withWind)
  await page.reload()
  await expect(fare).toHaveText(withWind)
  await expect(field(page, 'Mission brief')).toHaveValue(/rapids/)
  await expect(page.locator('nav')).not.toContainText(/Interactions|Dialogue|Callbacks/)
  await expect(paper(page)).not.toContainText(/New interaction|Before payment|After payment|Mood/)
  await button(page, 'Add alternate brief').click()
  await field(page, 'After completing').selectOption('relay')
  await field(page, 'Alternate brief 1').fill('The lights are on at the dam. Show Robin the view from above.')
  await page.getByLabel(/Also require a visit/).check()
  await button(page, 'Save').click()
  await expect(button(page, 'Saved')).toBeDisabled()
  expect(posted.revision).toBeTruthy()
  const { days, missions } = posted.story
  const trip = missions[days.at(-1).jobs[0]]
  expect(trip.title).toBe('Before sunrise')
  expect(trip.weather).toBe('windy')
  expect(trip.fare).toBeUndefined()
  expect(trip.sights[1]).toBe('Box Canyon')
  expect(trip.briefs).toEqual([{ after: 'relay', visit: true, request: 'The lights are on at the dam. Show Robin the view from above.' }])
  expect(posted.story.version).toBe(3)
  expect(JSON.stringify(posted.story)).not.toMatch(/"(opening|choices|replies|question|heard|scene|scenes|events|mood)":/)
})

test('an earlier job and a visit can change a later mission brief directly on the mission', async ({ page }) => {
  await page.goto(editor + '#missions/return')
  await expect(field(page, 'After completing')).toHaveValue('crag')
  await expect(page.getByLabel(/Also require a visit to Doug/)).toBeChecked()
  await expect(field(page, 'Alternate brief 1')).toHaveValue(book.missions.return.briefs[0].request)
  await field(page, 'After completing').selectOption('spare-seat')
  await expect(page.getByLabel(/Also require a visit to Bo/)).toBeChecked()
  await button(page, 'Remove Alternate brief 1').click()
  await expect(field(page, 'Alternate brief 1')).toHaveCount(0)
  await button(page, 'Undo').click()
  await expect(field(page, 'After completing')).toHaveValue('spare-seat')
})

test('a scheduled rider has a starting place with no activity timer', async ({ page }) => {
  await page.goto(editor + '#timeline/2/doug/morning')
  const pickup = page.getByRole('group', { name: 'Morning pickup' })
  await expect(field(pickup, 'Starting place')).toHaveValue('shopDoor')
  await expect(pickup).toContainText('pick them up on the way')
  await expect(pickup.locator('input[type=number]')).toHaveCount(0)
  await field(pickup, 'Starting place').selectOption('here')
  await expect(pickup).toContainText('Waits for the pilot at Town green')
  await button(page, 'Undo').click()
  await expect(field(pickup, 'Starting place')).toHaveValue('shopDoor')
})

test('recast a client and try an unscheduled cliff rescue without touching the real day', async ({
  page,
  context,
}) => {
  test.setTimeout(65000)
  await page.goto(editor + '#missions/ledge')
  const patient = field(page, 'Person to rescue')
  await expect(patient.locator('option[value=sal],option[value=anita]')).toHaveCount(0)
  await patient.selectOption('doug')
  await expect(patient).toHaveValue('doug')
  await button(page, 'Undo').click()
  await expect(patient).toHaveValue(book.missions.ledge.client)
  await button(page, 'New mission').click()
  const modal = page.getByRole('dialog')
  await field(modal, 'Title').fill('A falling out')
  await field(modal, 'Mission type').selectOption('cliff')
  await field(modal, 'Person to rescue').selectOption('doug')
  await button(modal, 'Create mission').click()
  const request = 'Doug went up the wall with two good ankles. He’d appreciate a lift down with one.'
  await field(page, 'Mission brief').fill(request)
  await field(page, 'Search clue').fill('Blue jacket')
  await field(page, 'Injury').selectOption('leg-1')
  await page.evaluate(k => localStorage.setItem(k, 'regular day'), slot)
  const launching = context.waitForEvent('page')
  await button(page, 'Try mission').click()
  const game = await launching
  try {
    await expect(game.locator('.valley-task')).toContainText(/Check the job board/, { timeout: 25000 })
    await game.keyboard.press('j')
    const order = game.locator('.valley-order')
    await expect(order).toHaveCount(1)
    await expect(order).toContainText(request)
    await expect(order).toContainText('Doug')
    expect(await page.evaluate(k => localStorage.getItem(k), slot)).toBe('regular day')
  } finally {
    await game.close()
  }
})

test('find a character and see their jobs on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(editor)
  await button(page.locator('nav'), 'People').click()
  await field(page, 'Search the story').fill('Robin Lee')
  await page.locator('.bw-list').getByText('Robin Lee', { exact: true }).click()
  await expect(paper(page)).toContainText('Robin Lee')
  await button(page, 'Preview').click()
  await expect(page.locator('.bw-reader')).toContainText(book.missions.hiking.title)
  for (const [width, height] of [
    [390, 844],
    [620, 360],
  ]) {
    await page.setViewportSize({ width, height })
    for (const name of ['.bw-top', '.bw-paper', '.bw-side']) {
      expect(await page.locator(name).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
    }
    await expect(page.locator('.bw-reader')).toBeVisible()
  }
  await button(page, 'Close preview').click()
  await expect(page.locator('.bw-side')).toBeHidden()
})
