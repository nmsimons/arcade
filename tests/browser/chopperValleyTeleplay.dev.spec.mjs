import { readFile } from 'node:fs/promises'
import { test, expect } from './helpers/test.mjs'
import { draftKey } from '../../dev/chopper-valley/teleplay/manuscript.mjs'
import { saveKey } from '../../src/games/chopperValley/savedDay.ts'
import dialogue from '../../src/games/chopperValley/dialogue.json' with { type: 'json' }

const path = '/dev/chopper-valley/teleplay/'
const unit = (page, key) => page.locator('[id="game-' + key + '"]')
const button = (page, name) => page.getByRole('button', { name, exact: true })
const episode = (page, number) => page.getByLabel('Episode', { exact: true }).selectOption(String(number))
const download = async (page, id) => {
  await page.click('#file-menu')
  const saved = page.waitForEvent('download')
  await page.click('#' + id)
  return readFile(await (await saved).path(), 'utf8')
}

// Never send a test edit to a developer's checkout. The Node test exercises
// the real write endpoint against a separate temporary book.
test.beforeEach(async ({ context }) => {
  await context.route('**/__arcade/blackwood-dialogue', route => {
    if (route.request().method() !== 'GET') return route.abort()
    return route.fulfill({ json: { dialogue, revision: 'one', token: 'session' } })
  })
})

test('find, revise, export and recover dialogue across episodes without touching the summer', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, 'real summer'), saveKey)
  await page.goto(path)
  await expect(page.locator('#episode option')).toHaveCount(8)
  await page.selectOption('#character', 'MINA')
  await page.selectOption('#filter', 'game')
  await page.fill('#search', 'How long have')
  await page.locator('#list .result').click()
  await expect(page.locator('#episode')).toHaveValue('3')
  const q = unit(page, 'mina.question')
  const edited = 'You have time for coffee?'
  await q.locator('.speech').click()
  await page.locator('textarea').fill(edited)
  await button(page, 'Direction').click()
  await page.getByRole('textbox', { name: 'Direction' }).fill('looking at Pepper')
  await button(page, '+ Speech').click()
  await page.locator('.who').last().fill('Jason')
  await page.locator('textarea').last().fill('If it comes with a lid.')
  await page.keyboard.press('Enter')
  await expect(q.locator('.words')).toHaveText([edited, 'If it comes with a lid.'])
  await button(page, 'Undo').click()
  await expect(q.locator('.words')).toHaveCount(1)
  await button(page, 'Redo').click()
  await page.reload()
  await expect(q.locator('.words')).toHaveText([edited, 'If it comes with a lid.'])
  await q.locator('.speech').first().click()
  await page.locator('textarea').first().fill('Canceled')
  await page.keyboard.press('Escape')
  const script = await download(page, 'fountain')
  expect(script).toContain('MINA\n(looking at Pepper)\n' + edited + '\n\nJASON\nIf it comes with a lid.')
  expect(script).not.toContain('Canceled')
  expect(script).not.toContain('[[')
  expect((await download(page, 'season-fountain')).match(/END OF EPISODE/g)).toHaveLength(8)
  const backup = await download(page, 'download')
  expect(Object.keys(JSON.parse(backup).revisions)).toEqual(['game-mina.question'])
  await q.locator('.speech').first().click()
  await button(page, 'Restore').click()
  await expect(q.locator('.words')).toHaveCount(1)
  await page.locator('#backup-file').setInputFiles({
    name: 'draft.json', mimeType: 'application/json', buffer: Buffer.from(backup),
  })
  await button(page, 'Open draft').click()
  await expect(q.locator('.words')).toHaveText([edited, 'If it comes with a lid.'])
  expect(await page.evaluate(key => localStorage.getItem(key), saveKey)).toBe('real summer')
})

test('game review applies only checked original speakers and can retry a changed revision', async ({ page }) => {
  const current = structuredClone(dialogue)
  current.mina.question = 'How long have you got this time?'
  current.wedding.firstNight = 'The first night I worked the tower, I told you I was fine.'
  const posts = []
  await page.route('**/__arcade/blackwood-dialogue', route => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: { dialogue: current, token: 'test', revision: 'r' + posts.length } })
    posts.push({ token: request.headers()['x-blackwood-session'], ...request.postDataJSON() })
    if (posts.length === 1) {
      current.wedding.firstNight = 'A rewrite from another tab.'
      return route.fulfill({ status: 409, json: { error: 'Changed on disk.' } })
    }
    return route.fulfill({ json: { revision: 'saved' } })
  })
  await page.goto(path)
  for (const [n, key, text] of [[3, 'mina.question', 'Just coffee?'], [6, 'wedding.firstNight', 'When I took the first watch…']]) {
    await episode(page, n)
    await unit(page, key).locator('.speech').click()
    await page.locator('textarea').fill(text)
    await expect(page.locator('.edit-head')).toContainText('Review in Game edits')
    await page.click('#review')
    await page.locator('#review-dialog .dismiss').click()
  }
  await unit(page, 'wedding.three').locator('.speech').click()
  await page.locator('.who').fill('KIT')
  await page.click('#review')
  await expect(page.locator('#review-list')).toContainText('The speaker changed.')
  const mina = page.locator('#review-list label').filter({ hasText: 'Just coffee?' }).locator('input')
  const fran = page.locator('#review-list label').filter({ hasText: 'When I took' }).locator('input')
  await expect(mina).toBeChecked()
  await expect(fran).toBeChecked()
  expect(posts).toHaveLength(0)
  await mina.uncheck()
  await page.click('#apply-lines')
  await expect(page.locator('#review-message')).toContainText('Changed on disk.')
  await button(page, 'Check again').click()
  await expect(page.locator('#review-list')).toContainText('A rewrite from another tab.')
  await expect(fran).not.toBeChecked()
  await page.click('#apply-lines')
  await expect(page.locator('#review-title')).toHaveText('Dialogue updated')
  await expect(page.locator('#review-list a')).toHaveAttribute('href', '/chopper-valley/blackwood?practice=mina')
  await page.click('#apply-lines')
  await unit(page, 'wedding.firstNight').locator('.speech').click()
  await button(page, 'Use game wording').click()
  await expect(page.locator('textarea')).toHaveValue('A rewrite from another tab.')
  expect(posts).toEqual([
    { revision: 'r0', token: 'test', changes: { 'wedding.firstNight': 'When I took the first watch…' } },
    { revision: 'r1', token: 'test', changes: { 'mina.question': 'Just coffee?' } },
  ])
})

test('the outline works mid-edit, and a stale tab cannot silently replace the newer draft', async ({ page, context }) => {
  await page.goto(path)
  const other = await context.newPage()
  await other.goto(path)
  await expect(other.locator('#episode')).toHaveValue('1')
  await page.locator('.speech').first().click()
  await page.locator('textarea').fill('Easy, Pepper.')
  await page.locator('#list button[data-scene="2"]').click()
  await expect(page.locator('#counter')).toContainText('03 /')
  await expect(other.locator('#alert')).toContainText('another tab')
  await other.locator('.speech').first().click()
  await other.locator('textarea').fill('Second draft.')
  await other.keyboard.press('Enter')
  expect(await other.evaluate(key => localStorage.getItem(key), draftKey)).toContain('Easy, Pepper.')
  expect(await download(other, 'download')).toContain('Second draft.')
})

test('mobile ending choices keep alternate dialogue and the paid-off helicopter independent', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 750 })
  await page.goto(path)
  const choices = async (winter, aircraft) => {
    await page.click('#toggle-index')
    await page.click('#versions')
    await page.locator('input[value="' + winter + '"]').check()
    await page.locator('input[value="' + aircraft + '"]').check()
    await button(page, 'Read the ending').click()
    await expect(page.locator('#episode')).toHaveValue('8')
  }
  await choices('north', 'owner')
  await expect(page.locator('#scene-title')).toBeAttached()
  await expect(page.locator('#scene-keys, #scene-tuesday')).toHaveCount(0)
  await unit(page, 'winter.room').locator('.speech').click()
  await page.locator('textarea').fill('We’ll be there, Ed.')
  await button(page, 'Done').click()
  await choices('stay', 'owner')
  await expect(page.locator('#scene-title, #scene-tuesday')).toHaveCount(2)
  await expect(page.locator('#scene-save-room')).toHaveCount(0)
  await choices('north', 'dispatch')
  await expect(page.locator('#scene-keys')).toHaveCount(1)
  await expect(unit(page, 'winter.room')).toContainText('We’ll be there, Ed.')
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(375)
})
