import { test, expect } from './helpers/test.mjs'
import { readFile } from 'node:fs/promises'
import { providers, login } from './helpers/googleAccount.mjs'
import { setup, tap } from './helpers/controller.mjs'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const dialog = page => page.getByRole('dialog', { name: 'Player account' })
const panel = page => page.locator('.account-panel').last()
const sync = page => expect(page.locator('.account-status')).toContainText('Synced with Google Drive')
const controls = 'button, a[href]'

// Compare the label's actual position too. A changing bottom border can move
// the label without changing the rectangle of a button with a minimum height.
async function geometry(root) {
  return root.evaluate((el, selector) => {
    const box = node => {
      const { x, y, width, height } = node.getBoundingClientRect()
      return [x, y, width, height]
    }
    return [box(el), ...Array.from(el.querySelectorAll(selector), control => {
      const range = document.createRange()
      range.selectNodeContents(control)
      const s = getComputedStyle(control)
      return [control.textContent, ...box(control), ...box(range), s.font, s.padding, s.borderWidth]
    })]
  }, controls)
}

async function checkInteraction(page, root) {
  await page.mouse.move(1, 1)
  await page.evaluate(() => document.fonts.ready)
  const resting = await geometry(root)
  for (const control of await root.locator('button:enabled, a[href]').all()) {
    await control.hover()
    expect(await geometry(root)).toEqual(resting)
    await control.focus()
    expect(await geometry(root)).toEqual(resting)
    await expect(control).toHaveCSS('font-family', /Archivo/)
    const colors = await control.evaluate(el => {
      const s = getComputedStyle(el)
      return [s.backgroundColor, s.color]
    })
    expect(colors).not.toContain('rgb(32, 56, 43)')
    expect(colors).not.toContain('rgb(25, 43, 35)')
    // Release the pointer outside the button so no action is triggered.
    await page.mouse.down()
    expect(await geometry(root)).toEqual(resting)
    await page.mouse.move(1, 1)
    await page.mouse.up()
  }
}

test('account actions keep their geometry and type across hover, focus and press', async ({ page }) => {
  await providers(page)
  await page.setViewportSize({ width: 1200, height: 960 })
  await page.goto('/')
  await checkInteraction(page, page.locator('.arcade-account-bar'))
  await button(page, 'Sign in').click()
  await expect(page.getByRole('list', { name: 'Cloud save setup' })).toBeVisible()
  await expect(button(page, 'Sign in with Google')).toBeEnabled()
  await expect(button(page, 'Sign in with Microsoft')).toBeEnabled()
  await checkInteraction(page, panel(page))
  await button(page, 'Sign in with Google').click()
  await expect(button(page, 'Connect Google Drive')).toBeEnabled()
  await checkInteraction(page, panel(page))
  await page.evaluate(async () => {
    const { gameStorage } = await import('/src/accounts/profileStorage.ts')
    gameStorage().setItem('arcade.jumping.times.v1', '{"tower":15}')
    gameStorage('').setItem('arcade.jumping.times.v1', '{"tower":25}')
  })
  await button(page, 'Connect Google Drive').click()
  await sync(page)
  await checkInteraction(page, panel(page))
  await button(page, 'Account settings').click()
  await expect(button(page, 'Reconnect Google Drive')).toHaveCount(0)
  await checkInteraction(page, panel(page))
  await page.keyboard.press('Escape')
  await button(page, 'Manage saves').click()
  await checkInteraction(page, panel(page))
  await button(page, 'Import guest progress').click()
  await checkInteraction(page, panel(page))
  await page.keyboard.press('Escape')
  await expect(button(page, 'Import guest progress')).toBeFocused()
  await button(page, 'Cloud history').click()
  await checkInteraction(page, panel(page))
  await page.keyboard.press('Escape')
  await expect(button(page, 'Cloud history')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Manage saves')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Alice Example')).toBeFocused()
})

test('the L.A.B. menu cannot restyle the account or act behind it', async ({ page }) => {
  await providers(page)
  await page.goto('/lab/library')
  await button(page, 'Sign in').click()
  await expect(page.locator('.jumping-ui').first()).toHaveAttribute('inert', '')
  await expect(dialog(page)).toHaveCSS('font-family', /Archivo/)
  await expect(button(page, 'Sign in with Google')).toBeEnabled()
  await expect(button(page, 'Sign in with Microsoft')).toBeEnabled()
  await checkInteraction(page, panel(page))
  await page.keyboard.press('Backquote')
  await page.keyboard.press('y')
  await expect(page.getByRole('dialog', { name: 'Developer panel' })).toHaveCount(0)
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Sign in')).toBeFocused()
  await page.keyboard.press('F8')
  await expect(button(page, 'Close account')).toBeFocused()
  await expect(button(page, 'Close account')).toHaveCSS('outline-width', '3px')
  await page.keyboard.press('Escape')
  await expect(page.locator('.jumping-ui').first()).not.toHaveAttribute('inert')
})

test('short screens keep navigation in reach, including long names and background checks', async ({ page }) => {
  const { drive } = await providers(page)
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await login(page)
  await button(page, 'Connect Google Drive').click()
  await sync(page)
  await page.evaluate(() => {
    const key = 'arcade.account.v1', record = JSON.parse(localStorage.getItem(key))
    record.identity.name = 'VeryLongPlayerName'.repeat(8)
    localStorage.setItem(key, JSON.stringify(record))
  })
  await page.reload()
  await expect(page.locator('.arcade-account-bar')).toContainText('Saved to Google Drive')
  const player = page.locator('.arcade-account-bar button')
  await expect(player).toHaveAccessibleName('VeryLongPlayerName'.repeat(8))
  await page.evaluate(() => document.fonts.ready)
  const header = page.locator('.arcade-heading')
  const before = await header.boundingBox()
  let finish
  const checking = new Promise(resolve => { finish = resolve })
  drive.before = () => checking
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(header.locator('.account-brief')).toHaveText('Syncing…')
  expect(await header.boundingBox()).toEqual(before)
  finish()
  drive.before = undefined
  await expect(header.locator('.account-brief')).toHaveText('Saved to Google Drive')
  expect(await header.boundingBox()).toEqual(before)
  await page.locator('.arcade-account-bar button').click()
  await button(page, 'Account settings').click()
  for (const [width, height] of [[320, 568], [740, 360]]) {
    await page.setViewportSize({ width, height })
    await page.keyboard.press('End')
    const last = dialog(page).getByRole('link', { name: 'Terms of service' })
    await expect(last).toBeFocused()
    await expect(last).toBeInViewport({ ratio: 1 })
    await expect(button(page, 'Back to cloud saves')).toBeInViewport({ ratio: 1 })
    await expect(button(page, 'Close account')).toBeInViewport({ ratio: 1 })
    expect(await dialog(page).locator('.account-panel, .account-body').evaluateAll(nodes =>
      nodes.every(el => el.scrollWidth <= el.clientWidth))).toBe(true)
    const requests = drive.requests.length
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect.poll(() => drive.requests.length).toBeGreaterThan(requests)
    await sync(page)
    await expect(last).toBeFocused()
    await expect(last).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Home')
  }
})

test('backups, local recovery and cloud history restore the selected version on small screens', async ({ page }) => {
  const { drive } = await providers(page)
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await login(page)
  const key = 'arcade.jumping.times.v1'
  const current = () => page.evaluate(async key => (await import('/src/accounts/profileStorage.ts')).gameStorage().getItem(key), key)
  await page.evaluate(async key => (await import('/src/accounts/profileStorage.ts')).gameStorage().setItem(key, '{"tower":55}'), key)
  await button(page, 'Connect Google Drive').click()
  await sync(page)
  await button(page, 'Manage saves').click()
  await expect(button(page, 'Import guest progress')).toHaveCount(0)
  await expect(button(page, 'Restore local recovery copy')).toHaveCount(0)
  const downloading = page.waitForEvent('download')
  await button(page, 'Download backup').click()
  const file = await downloading
  expect(file.suggestedFilename()).toBe('bring-a-controller-backup.json')
  const data = JSON.parse(await readFile(await file.path(), 'utf8'))
  expect(data.slots[key]).toBe('{"tower":55}')
  expect(JSON.stringify(data)).not.toContain('alice-token')

  async function confirm(name) {
    const alert = page.getByRole('alertdialog', { name })
    await expect(button(alert, 'Cancel')).toBeFocused()
    await button(alert, name).click()
  }
  const upload = async text => {
    const picker = page.waitForEvent('filechooser')
    await button(page, 'Import backup').click()
    await (await picker).setFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text) })
    await confirm('Import backup')
  }
  await upload('{')
  await expect(page.locator('.account-status')).toContainText('A save file could not be read')
  expect(await current()).toBe('{"tower":55}')
  data.slots[key] = '{"tower":30}'
  await upload(JSON.stringify(data))
  await expect(page.locator('.account-status')).toContainText('Backup imported')
  await sync(page)
  expect(await current()).toBe('{"tower":30}')
  await button(page, 'Restore local recovery copy').click()
  await confirm('Restore local recovery copy')
  await expect(page.locator('.account-status')).toContainText('Recovery copy restored')
  await sync(page)
  expect(await current()).toBe('{"tower":55}')

  await button(page, 'Cloud history').click()
  await expect(page.locator('.account-history [aria-current]')).toContainText('Current')
  const versions = page.locator('.account-history button')
  await expect(versions).toHaveCount(2)
  const restore = versions.first().getByText('Restore', { exact: true })
  expect(await restore.evaluate(el => el.clientHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight)))).toBe(true)
  await versions.first().click()
  await confirm('Restore cloud version')
  await expect(page.locator('.account-status')).toContainText('Cloud version restored')
  await sync(page)
  expect(await current()).toBe('{"tower":30}')
  expect(drive.find('L.A.B. Experiments/personal-bests.json').text).toBe('{"tower":30}')
})

test('unavailable browser storage leaves the account panel usable and does not sync an empty save', async ({ page }) => {
  const { drive } = await providers(page)
  await page.goto('/')
  await login(page)
  await page.evaluate(() => {
    const getItem = Storage.prototype.getItem
    Storage.prototype.getItem = function (key) {
      if (key.startsWith('arcade.player.')) throw new DOMException('Unavailable', 'SecurityError')
      return getItem.call(this, key)
    }
  })
  await button(page, 'Connect Google Drive').click()
  await expect(page.locator('.account-status')).toContainText('Allow site data')
  await button(page, 'Manage saves').click()
  await expect(dialog(page).getByRole('alert')).toContainText('Browser storage is unavailable')
  await expect(button(page, 'Import backup')).toHaveCount(0)
  expect(drive.requests).toHaveLength(0)
  await page.keyboard.press('Escape')
  await expect(button(page, 'Manage saves')).toBeFocused()
})

test('gamepad navigation backs out one step and keeps the selection in the account panel', async ({ page }) => {
  await providers(page)
  await setup(page, undefined, 'standard', '/')
  await expect(button(page, 'Sign in')).toBeVisible()
  await tap(page, 12)
  await expect(button(page, 'Sign in')).toBeFocused()
  await tap(page, 0)
  await expect(button(page, 'Close account')).toBeFocused()
  await expect(button(page, 'Sign in with Google')).toBeEnabled()
  await expect(button(page, 'Sign in with Microsoft')).toBeEnabled()
  await tap(page, 13)
  await expect(button(page, 'Sign in with Microsoft')).toBeFocused()
  await tap(page, 13)
  await expect(button(page, 'Sign in with Google')).toBeFocused()
  await tap(page, 0)
  await expect(button(page, 'Connect Google Drive')).toBeEnabled()
  await page.clock.runFor(100)
  for (let i = 0; i < 5 && !await button(page, 'Manage saves').evaluate(b => b === document.activeElement); i++) await tap(page, 13)
  await expect(button(page, 'Manage saves')).toBeFocused()
  await tap(page, 0)
  await expect(button(page, 'Back to cloud saves')).toBeFocused()
  await tap(page, 1)
  await expect(button(page, 'Manage saves')).toBeFocused()
  await tap(page, 1)
  await expect(dialog(page)).toHaveCount(0)
  await expect(button(page, 'Alice Example')).toBeFocused()
})
