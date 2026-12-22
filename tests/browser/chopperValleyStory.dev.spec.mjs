import { book, storyEvent } from './helpers/blackwood.mjs'
import { test, expect } from './helpers/test.mjs'

const editor = '/chopper-valley/story'
const slot = 'chopper-valley:blackwood:day:1'
const field = (page, label) => page.getByLabel(label, { exact: true })
const button = (page, name) => page.getByRole('button', { name, exact: true })
const paper = (page) => page.locator('.bw-paper')

test('create a day, a trip and a conversation, check the draft and submit the complete story together', async ({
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
  await field(page, 'Request').fill('A clear morning. Let’s go and look at the rapids.')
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
  await expect(field(page, 'Request')).toHaveValue(/rapids/)
  await button(paper(page), 'New scene').click()
  await field(modal, 'Title').fill('Mist on the river')
  await button(modal, 'Create scene').click()
  await field(page, 'Opening line').fill('Is this the first flight?')
  await field(page, 'Pilot').fill('You’re up early.')
  await field(page, 'Robin replies').fill('I’ve been here since Tuesday.')
  await field(page, 'On your return').fill('Is it still Tuesday?')
  await button(page, 'Save').click()
  await expect(button(page, 'Saved')).toBeDisabled()
  expect(posted.revision).toBeTruthy()
  const { days, missions, scenes } = posted.story
  const trip = missions[days.at(-1).jobs[0]]
  expect(trip.title).toBe('Before sunrise')
  expect(trip.weather).toBe('windy')
  expect(trip.fare).toBeUndefined()
  expect(trip.sights[1]).toBe('Box Canyon')
  expect(scenes[trip.before].choices[0].recall).toBe('Is it still Tuesday?')
})

test('playing through an answer can lead to a new job request on a later day', async ({ page }) => {
  const personal = book.scenes['meet-crag'].choices.find((c) => c.id === 'personal')
  const follow = personal.replies.find((c) => c.id === 'first')
  const offer = book.scenes['after-crag'].choices.find((c) => c.id === 'second')
  await page.goto(editor + '#scenes/meet-crag')
  const reader = page.locator('.bw-reading')
  await reader.getByText(personal.prompt).click()
  await reader.getByText(follow.prompt).click()
  await expect(reader).toContainText(follow.answer)
  await button(reader, 'Talk again').click()
  await expect(reader).toContainText(follow.recall)
  await page.goto(editor + '#scenes/after-crag')
  await button(paper(page).locator('[data-choice="second"]'), 'Create a callback').first().click()
  const modal = page.getByRole('dialog')
  await expect(modal).toContainText(offer.prompt)
  await field(modal, 'Title').fill('Spare seat')
  await field(modal, 'Effect').selectOption('request')
  await field(modal, 'Change request for').selectOption('return')
  await button(modal, 'Create callback').click()
  await expect(field(page, 'Earlier choice')).toHaveValue('after-crag.second')
  await expect(field(page, 'Already completed this cycle')).toHaveValue('crag')
  await field(page, 'Alternate request').fill('I’ve got that mountain out of my system.')
  await expect(page.locator('.bw-reader .bw-request')).toContainText('mountain')
  await expect(page.locator('.bw-line')).toContainText(storyEvent('passing').line)
  await expect(button(page, 'Save')).toBeEnabled()
})

test('full script shows alternative jobs and replies and jumps to the exact line', async ({ page }) => {
  const personal = book.scenes['meet-return'].choices.find((c) => c.id === 'personal')
  const reply = personal.replies.find((c) => c.id === 'first')
  await page.goto(editor + '#days/4')
  await button(page, 'Full script').click()
  const script = page.getByRole('dialog', { name: 'Full script' })
  await expect(script).toContainText(storyEvent('passing-note').line)
  await expect(script).toContainText(book.missions.return.request)
  await expect(script).not.toContainText(reply.recall)
  await field(script, 'Return lines').check()
  await expect(script).toContainText(reply.recall)
  await page.setViewportSize({ width: 390, height: 844 })
  await button(script, 'Previous script').click()
  await expect(script).toContainText(book.days[2].title)
  await button(script, 'Next script').click()
  await expect(script).toContainText(book.days[3].title)
  expect(await script.locator('.bw-pages').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
  await script.getByText(reply.prompt).click()
  await expect(script).toHaveCount(0)
  await expect(page).toHaveURL(/#scenes\/meet-return$/)
  await expect(page.locator('input:focus')).toHaveValue(reply.prompt)
})

test('unpublished memories, dialogue and job board are playable without touching the real save', async ({
  page,
  context,
}) => {
  test.setTimeout(65000)
  await page.addInitScript((key) => localStorage.setItem(key, 'regular day'), slot)
  await page.goto(editor + '#events/passing-note')
  const request = 'Got a ride for two sore feet? I can do the talking.'
  await field(page, 'Alternate request').fill(request)
  const launch = context.waitForEvent('page')
  await button(page, 'Meet Doug in game').click()
  const scene = await launch
  try {
    await expect(scene).toHaveURL(/practice=day-4&draft=/)
    await expect(scene.locator('.valley-talk p')).toContainText(storyEvent('passing').line, { timeout: 25000 })
    await scene.keyboard.press('q')
    await expect(scene.locator('.valley-talk')).toHaveCount(0)
    await scene.keyboard.press('j')
    await expect(scene.locator('.valley-order').first()).toContainText(request)
    await expect(scene.locator('.valley-order').first()).not.toContainText('Bring the pickup')
    await expect(scene.locator('.valley-order').first()).toContainText('Land within')
    expect(await scene.evaluate((k) => localStorage.getItem(k), slot)).toBe('regular day')
  } finally {
    await scene.close()
  }
  expect(await page.evaluate((k) => localStorage.getItem(k), slot)).toBe('regular day')
})

test('recast a witness, then create and fly into an unscheduled cliff rescue with its own script', async ({
  page,
  context,
}) => {
  test.setTimeout(65000)
  await page.goto(editor + '#missions/ledge')
  const patient = field(page, 'Person to rescue')
  await expect(patient.locator('option[value=sal],option[value=anita]')).toHaveCount(0)
  await patient.selectOption('doug')
  const witness = paper(page).locator('.bw-warning')
  const scene = storyEvent('find-robin-doug').scene
  await witness.getByText(book.scenes[scene].title).click()
  await field(page, 'Speaker').selectOption('robin')
  await page.goto(editor + '#missions/ledge')
  await expect(witness).toHaveCount(0)
  await button(page, 'Undo').click()
  await button(page, 'Undo').click()
  await expect(patient).toHaveValue(book.missions.ledge.client)
  await button(page, 'New mission').click()
  const modal = page.getByRole('dialog')
  await field(modal, 'Title').fill('A falling out')
  await field(modal, 'Mission type').selectOption('cliff')
  await field(modal, 'Person to rescue').selectOption('doug')
  await button(modal, 'Create mission').click()
  const request = 'Doug went up the wall with two good ankles. He’d appreciate a lift down with one.'
  await field(page, 'Request').fill(request)
  await field(page, 'Search clue').fill('Blue jacket')
  await field(page, 'Injury').selectOption('leg-1')
  const open = 'I’ve given it some thought. I don’t mind heights. I mind the last six inches.'
  await button(page.locator('.bw-views'), 'Dialogue').click()
  await page.locator('.bw-reader').getByText('Edit scene').click()
  await field(page, 'Opening line').fill(open)
  const launching = context.waitForEvent('page')
  await button(page, 'Meet Doug in game').click()
  const game = await launching
  try {
    const talk = game.locator('.valley-talk')
    await expect(talk).toContainText(open, { timeout: 25000 })
    await expect(talk).toContainText('Doug North')
    await game.keyboard.press('q')
    await expect(talk).toHaveCount(0)
    await game.keyboard.press('j')
    const order = game.locator('.valley-order')
    await expect(order).toHaveCount(1)
    await expect(order).toContainText(request)
    await expect(order).toContainText('Doug and rig both ropes')
  } finally {
    await game.close()
  }
})

test('find a character or a line and open the reader on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(editor)
  await button(page.locator('nav'), 'People').click()
  const drawing = storyEvent('drawing')
  await field(page, 'Search the story').fill(drawing.title.toLowerCase())
  await page.locator('.bw-list').getByText(drawing.title, { exact: true }).click()
  await expect(field(page, 'Callback title')).toHaveValue(drawing.title)
  await button(page, 'Read').click()
  await expect(page.locator('.bw-line')).toContainText(drawing.line)
  for (const [width, height] of [
    [390, 844],
    [620, 360],
  ]) {
    await page.setViewportSize({ width, height })
    for (const name of ['.bw-top', '.bw-paper', '.bw-side']) {
      expect(await page.locator(name).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
    }
    await expect(button(page, 'Meet Robin in game')).toBeVisible()
  }
  await button(page, 'Close reader').click()
  await expect(page.locator('.bw-side')).toBeHidden()
})
