import { test, expect } from './helpers/test.mjs'

test('the title paints before the map downloads and Controls leaves the simulation idle', async ({ page }) => {
  const story = []
  page.on('request', request => {
    if (new URL(request.url()).pathname.endsWith('/stories/blackwood.json')) story.push(request.url())
  })
  await page.addInitScript(() => {
    const watch = new MutationObserver(() => {
      if (!document.querySelector('#valley-play')) return
      watch.disconnect()
      requestAnimationFrame(() => performance.mark('title-frame'))
    })
    watch.observe(document, { childList: true, subtree: true })
  })
  await page.goto('/chopper-valley')
  await expect(page.getByRole('link', { name: 'Start day 1' })).toBeFocused()
  // Use the production build's actual chunk URLs, including shared terrain code.
  await expect.poll(() => page.evaluate(() => {
    const [title] = performance.getEntriesByName('title-frame')
    const maps = [...document.querySelectorAll('meta[name="chopper-valley-module"]')]
    return !!title && maps.length > 0 && maps.every(meta => {
      const url = new URL(meta.content, location.origin).href
      const [download] = performance.getEntriesByName(url, 'resource')
      return download && download.startTime >= title.startTime
    })
  })).toBe(true)
  await page.getByRole('button', { name: 'Controls' }).click()
  await expect(page.getByRole('dialog', { name: 'Controls' })).toBeVisible()
  await page.keyboard.press('Escape')
  expect(story).toEqual([])
  await page.getByRole('link', { name: 'Free flight' }).click()
  await expect(page.getByRole('link', { name: 'Start flight' })).toBeFocused()
  expect(story).toHaveLength(1)
})
