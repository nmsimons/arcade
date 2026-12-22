import { test, expect } from './helpers/test.mjs'

const titles = ['L.A.B. Experiments', 'Hard Vacuum', 'Bumper Ball', 'Urban Fire', 'Chopper Valley']

for (const width of [320, 390, 768, 1024, 1280]) {
  test(`homepage presentation and account controls at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: 'Bring a Controller', exact: true })).toBeVisible()
    await expect(page.locator('.arcade-logo')).toBeVisible()
    expect(await page.evaluate(async () => (await document.fonts.load('850 24px Archivo')).length)).toBeGreaterThan(0)
    expect(await page.locator('.arcade-logo').evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true)
    await expect(page.locator('.arcade-choice')).toHaveCount(titles.length)
    const valley = page.getByRole('button', { name: 'Chopper Valley', exact: true })
    await expect(valley.getByText('Work in progress', { exact: true })).toBeVisible()
    await expect(valley).toHaveAccessibleDescription(/Helicopter rescues.*Work in progress/i)
    await expect(page.getByText('Work in progress', { exact: true })).toHaveCount(1)
    await expect(page.getByText(/Dish Jam/i)).toHaveCount(0)
    await expect(page.locator('[data-menu-id="dishJam"], a[href*="dish-jam"]')).toHaveCount(0)
    const version = page.locator('.arcade-footer .arcade-version')
    await expect(version).toBeVisible()
    await expect(version).toHaveText(/^v\d+\.\d+\.\d+(-preview)?$/)
    const covers = page.locator('.arcade-choice .game-art')
    await expect(covers).toHaveCount(titles.length)
    await covers.evaluateAll(images => Promise.all(images.map(image => image.decode())))
    const feature = page.getByRole('button', { name: titles[0], exact: true })
    await expect(feature).toContainText('Featured game')
    await expect(feature).toContainText('Play now')
    const promo = page.getByRole('link', { name: 'Visit piggybanksonline.com', exact: true })
    await expect(promo).toHaveAttribute('href', 'https://piggybanksonline.com')
    await expect(promo).toHaveAttribute('target', '_blank')
    await expect(page.getByRole('heading', { name: 'We also make Piggy Banks' })).toBeVisible()
    await expect(promo).toHaveAccessibleDescription(/budgeting app.*paycheck/i)
    if (width === 1280) await expect(promo).toBeInViewport({ ratio: 0.95 })
    expect(await page.locator('.arcade-overlay').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    const clippedTitles = await page.locator('.arcade-title').evaluateAll(elements =>
      elements.filter(element => element.scrollWidth > element.clientWidth + 1).map(element => element.textContent))
    expect(clippedTitles).toEqual([])

    const signIn = page.getByRole('button', { name: 'Sign in', exact: true })
    await expect(signIn).toBeVisible()
    const buttonBounds = await signIn.boundingBox()
    const statusBounds = await page.locator('.arcade-account-bar > span').boundingBox()
    expect(statusBounds.x + statusBounds.width).toBeLessThanOrEqual(buttonBounds.x)
    expect(Math.abs(statusBounds.y + statusBounds.height / 2 - buttonBounds.y - buttonBounds.height / 2)).toBeLessThanOrEqual(2)
    expect(buttonBounds.x + buttonBounds.width).toBeLessThanOrEqual(width)

    // Every menu action remains reachable, including cards below the fold.
    await expect(page.getByRole('button', { name: titles[0], exact: true })).toBeFocused()
    for (const name of titles.slice(1)) {
      await page.keyboard.press('Tab')
      const card = page.getByRole('button', { name, exact: true })
      await expect(card).toBeFocused()
      await expect(card).toBeInViewport()
    }
    if (width === 768) {
      // In the two-column layout, vertical navigation stays in the same column.
      await page.keyboard.press('ArrowUp')
      await expect(page.getByRole('button', { name: 'Bumper Ball', exact: true })).toBeFocused()
      await page.keyboard.press('ArrowDown')
      await expect(valley).toBeFocused()
    }
    for (const name of ['Visit piggybanksonline.com', 'Downloads', 'Privacy policy', 'Terms of service']) {
      await page.keyboard.press('Tab')
      await expect(page.getByRole('link', { name, exact: true })).toBeFocused()
    }
    await page.keyboard.press('Tab')
    await expect(signIn).toBeFocused()
    await page.keyboard.press('Enter')
    const account = page.getByRole('dialog', { name: 'Player account', exact: true })
    await expect(account).toBeVisible()
    // PR builds omit production clients; configured builds can offer either
    // provider or both. Provider authentication also has dedicated dev tests.
    const unavailable = account.getByText('Sign-in isn’t available here yet. Your games still save on this device.', { exact: true })
    const providers = account.locator('.account-provider')
    if (await unavailable.count()) {
      await expect(unavailable).toBeVisible()
      await expect(providers).toHaveCount(0)
    } else {
      const count = await providers.count()
      expect(count).toBeGreaterThan(0)
      expect(count).toBeLessThanOrEqual(2)
      for (const provider of await providers.all()) {
        await expect(provider).toHaveAccessibleName(/^Sign in with (Microsoft|Google)$/)
        await expect(provider).toBeVisible()
      }
    }
    await page.getByRole('button', { name: 'Close account', exact: true }).click()
    await expect(account).toHaveCount(0)
    await expect(signIn).toBeFocused()
    expect(errors).toEqual([])
  })
}

test('moving the mouse selects a game and a parked cursor leaves keyboard selection alone', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Bumper Ball' }).hover()
  await expect(page.getByRole('button', { name: 'Bumper Ball' })).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('button', { name: 'Hard Vacuum' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Hard Vacuum' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Hard Vacuum' })).toBeFocused()
})

test('homepage policy links open their public documents', async ({ page }) => {
  for (const [name, path] of [['Privacy policy', 'privacy.html'], ['Terms of service', 'terms.html']]) {
    await page.goto('/')
    await page.getByRole('link', { name, exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`/${path.replace('.', '\\.')}$`))
    await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible()
  }
})

test('loading account controls leaves the mobile play target in place', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  let release
  const pending = new Promise(resolve => { release = resolve })
  await page.route('**/assets/AccountControls-*.js', async route => { await pending; await route.continue() })
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const play = page.locator('.arcade-choice-jumping .arcade-play')
    await expect(play).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const before = await play.boundingBox()
    release()
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
    expect((await play.boundingBox()).y).toBeCloseTo(before.y, 0)
  } finally { release() }
})

test('keyboard selection leaves even paper space on all four sides of each tile', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in' }).waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.keyboard.press('Home')
  for (const name of titles) {
    await page.keyboard.press('Tab')
    const tile = page.getByRole('button', { name, exact: true })
    await expect(tile).toBeFocused()
    const { x, y, width, height } = await tile.boundingBox()
    const clip = { x: Math.round(x) - 10, y: Math.round(y) - 10, width: Math.round(width) + 20, height: Math.round(height) + 20 }
    const png = await page.screenshot({ clip })
    // Measure painted gaps, including any shadows outside the CSS border box.
    const gaps = await page.evaluate(async data => {
      const image = new Image()
      image.src = 'data:image/png;base64,' + data
      await image.decode()
      const canvas = document.createElement('canvas')
      const w = canvas.width = image.width, h = canvas.height = image.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(image, 0, 0)
      return [[0, h >> 1, 1, 0], [w - 1, h >> 1, -1, 0], [w >> 1, 0, 0, 1], [w >> 1, h - 1, 0, -1]].map(([x, y, dx, dy]) => {
        let ring = false, gap = 0
        for (let i = 0; i < 14; i++) {
          const [r, g, b] = ctx.getImageData(x + dx * i, y + dy * i, 1, 1).data
          if (r > 175 && g < 120 && b < 90) ring = true
          else if (ring && g > 205) gap++
          else if (gap) break
        }
        return gap
      })
    }, png.toString('base64'))
    expect(gaps, name).toEqual([4, 4, 4, 4])
  }
})
