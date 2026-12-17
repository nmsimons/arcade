import { test, expect } from './helpers/test.mjs'
import { builtinLevelFile } from '../helpers/jumping-builtin-levels.mjs'
import { FACILITY_KEY } from '../../src/games/jumping/facility.ts'

const place = { kind: 'hub', level: 'facility-concourse', arrival: { kind: 'entrance' } }
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), FACILITY_KEY)
const unavailable = page => page.getByRole('dialog', { name: 'Facility unavailable', exact: true })
const start = page => page.getByRole('dialog', { name: 'Game start', exact: true })
const offline = route => route.fulfill({ status: 503, body: 'Unavailable' })

test('a facility start reads the campaign once', async ({ page }) => {
  let requests = 0
  await page.route('**/levels/jumping-campaign.json', route => { requests++; return route.continue() })
  await page.goto('/lab')
  await expect(start(page)).toBeVisible()
  expect(requests).toBe(1)
})

for (const asset of ['jumping-campaign.json', 'jumping/Concourse.jump-level.json', 'jumping/Orientation.jump-level.json']) {
  test(`a missing ${asset} cannot open a locked link and retry checks the original link again`, async ({ page }) => {
    const pattern = `**/levels/${asset}`
    await page.route(pattern, offline)
    const file = builtinLevelFile('d810f5f5-1a01-431f-804b-575b1b731a3d')
    await page.goto(`/lab/levels/built-in/${encodeURIComponent(file)}`)
    await expect(unavailable(page)).toContainText('503')
    await expect(page.getByRole('img', { name: 'A Bigger Swing: reach the exit' })).toHaveCount(0)
    expect(await saved(page)).toBeNull()
    await page.unroute(pattern, offline)
    await unavailable(page).getByRole('button', { name: 'Try again' }).click()
    await expect(start(page)).toContainText('A Bigger Swing is locked')
    await expect(page).toHaveURL(/\/lab$/)
  })
}

test('a successful manifest response missing a referenced hub cannot open a locked link', async ({ page }) => {
  await page.route('**/levels/jumping/index.json', async route => {
    const response = await route.fetch(), manifest = await response.json()
    manifest.levels = manifest.levels.filter(file => file !== builtinLevelFile(place.level))
    await route.fulfill({ response, json: manifest })
  })
  const file = builtinLevelFile('d810f5f5-1a01-431f-804b-575b1b731a3d')
  await page.goto(`/lab/levels/built-in/${encodeURIComponent(file)}`)
  await expect(unavailable(page)).toContainText('not in the collection')
  expect(await saved(page)).toBeNull()
})

test('a partial catalog cannot replace a saved Concourse location with Orientation', async ({ page }) => {
  await page.addInitScript(([key, place]) => localStorage.setItem(key, JSON.stringify({ place })), [FACILITY_KEY, place])
  const pattern = '**/levels/jumping/Concourse.jump-level.json'
  await page.route(pattern, offline)
  await page.goto('/lab')
  await expect(unavailable(page).or(start(page))).toBeVisible()
  expect(await saved(page)).toEqual({ place })
  await page.unroute(pattern, offline)
  await unavailable(page).getByRole('button', { name: 'Try again' }).click()
  await expect(start(page)).toBeVisible()
  await expect(page.getByRole('img', { name: 'Concourse', exact: true })).toBeVisible()
  expect(await saved(page)).toEqual({ place })
})

test('Try again reloads a failed opening level without reloading the page', async ({ page }) => {
  const pattern = '**/levels/jumping/Orientation.jump-level.json'
  await page.route(pattern, offline)
  await page.goto('/lab')
  await expect(unavailable(page)).toContainText('503')
  await page.evaluate(() => { window.originalPage = true })
  await page.unroute(pattern, offline)
  await unavailable(page).getByRole('button', { name: 'Try again' }).click()
  await expect(start(page)).toBeVisible()
  expect(await page.evaluate(() => window.originalPage)).toBe(true)
})

test('a linked course replaces the previous save only after its worker succeeds', async ({ page }) => {
  await page.addInitScript(([key, place]) => localStorage.setItem(key, JSON.stringify({ place })), [FACILITY_KEY, place])
  const pattern = '**/*ropeLayout.worker*'
  await page.route(pattern, offline)
  const file = builtinLevelFile('ff487efc-cbdb-42f0-85c0-8df2b69532b4')
  await page.goto(`/lab/levels/built-in/${encodeURIComponent(file)}`)
  await expect(unavailable(page)).toContainText('could not be prepared')
  expect(await saved(page)).toEqual({ place })
  await page.unroute(pattern, offline)
  await unavailable(page).getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('img', { name: 'Hop Skip Jump I: reach the exit' })).toBeFocused()
  expect((await saved(page)).place.level).not.toBe(place.level)
})
