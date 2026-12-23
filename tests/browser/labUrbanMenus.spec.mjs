import { test, expect } from './helpers/test.mjs'
import { tap, hold } from './helpers/controller.mjs'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const shortcuts = page => page.getByRole('group', { name: 'Controller shortcuts' })

async function open(page, url, id = 'Xbox') {
  await page.setViewportSize({ width: 620, height: 360 })
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.addInitScript(id => {
    window.testPad = { id, index: 0, mapping: 'standard', connected: true, axes: [0,0,0,0],
      buttons: Array.from({length:17}, () => ({pressed:false, value:0})) }
    Object.defineProperty(navigator, 'getGamepads', {value: () => [window.testPad]})
    const fillText = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      if (this.canvas.classList.contains('game-hud')) {
        if (/^\d+, \d+$/.test(text)) window.pin = text
        if (text.includes('Pin or clear')) window.mapGuide = text
      }
      return fillText.call(this, text, ...args)
    }
  }, id)
  await page.goto(url)
  await expect(shortcuts(page)).toBeVisible({timeout:30000})
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
  await page.clock.runFor(80)
  await expect(shortcuts(page)).toBeInViewport({ratio:1})
}

test('L.A.B. reference scrolling, shortcuts and resume respect the active screen', async ({page}) => {
  await open(page, '/lab', 'DualSense Wireless Controller')
  await expect(shortcuts(page)).toContainText('△Controls')
  await tap(page,3)
  const help = page.getByRole('region',{name:'How to play'})
  const offset = () => help.evaluate(el => el.scrollTop)
  expect(await offset()).toBe(0)
  await tap(page,5)
  expect(await offset()).toBeGreaterThan(0)
  await tap(page,4)
  expect(await offset()).toBe(0)
  await tap(page,13)
  expect(await offset()).toBeGreaterThan(0)
  await tap(page,9)
  await expect(button(page,'Controls')).toBeFocused()
  await tap(page,9)
  await page.clock.runFor(300)
  await tap(page,9)
  await expect(button(page,'Resume')).toBeFocused()
  await tap(page,2)
  const report = page.getByRole('region',{name:'Evaluation progress'})
  await expect(report).toBeVisible()
  await page.evaluate(() => {window.testPad.axes[3]=.6})
  await page.clock.runFor(420)
  await page.evaluate(() => {window.testPad.axes[3]=0})
  expect(await report.evaluate(el=>el.scrollTop)).toBeGreaterThan(0)
  await tap(page,1)
  await expect(button(page,'Progress')).toBeFocused()
  await tap(page,1)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('L.A.B. keeps the full music slider and value inside the focused row', async ({page}) => {
  await open(page, '/lab?music=1')
  await tap(page,9)
  await page.clock.runFor(300)
  await tap(page,9)
  const slider = page.getByRole('slider', {name:'Music volume'})
  const row = page.locator('.jumping-music-volume')
  await expect(slider).toBeVisible()
  for (let i=0; i<8 && !await slider.evaluate(el => el === document.activeElement); i++) await tap(page,13)
  await expect(slider).toBeFocused()
  for (const value of ['100%', 'Muted']) {
    if (value === 'Muted') {
      await tap(page,13)
      await expect(page.getByRole('switch', {name:'Mute music'})).toBeFocused()
      await tap(page,0)
      await tap(page,12)
    }
    await expect(row.locator('output')).toHaveText(value)
    for (const [width,height] of [[1728,1000],[1280,800],[760,680],[620,360],[520,340],[360,640]]) {
      await page.setViewportSize({width,height})
      await page.clock.runFor(64)
      await expect(slider).toBeFocused()
      await expect(row).toBeInViewport({ratio:1})
      const fits = await row.evaluate(el => {
        const bounds = el.getBoundingClientRect()
        const inset = parseFloat(getComputedStyle(el).paddingRight)
        return [...el.children].every(child => {
          const box = child.getBoundingClientRect()
          return box.left >= bounds.left + inset - 1 && box.right <= bounds.right - inset + 1
            && child.scrollWidth <= child.clientWidth + 1
        })
      })
      expect(fits, `${value} at ${width}×${height}`).toBe(true)
    }
  }
})

test('Urban Fire uses visual columns and restores focus after reading controls or returning from The Crossing', async ({page}) => {
  await open(page, '/urban-fire')
  await tap(page,13)
  await expect(button(page,'The Crossing')).toBeFocused()
  await tap(page,15)
  await expect(button(page,'Controls')).toBeFocused()
  await tap(page,13)
  await expect(button(page,'Back')).toBeFocused()
  await tap(page,3)
  await expect(page.getByRole('dialog',{name:'Driving controls'})).toBeVisible()
  await expect(shortcuts(page)).toBeInViewport({ratio:1})
  await tap(page,1)
  await expect(button(page,'Controls')).toBeFocused()
  await tap(page,2)
  await expect(button(page,'Start operation')).toBeFocused()
  await tap(page,1)
  await expect(button(page,'The Crossing')).toBeFocused()
})

test('The Crossing supports guide paging, map pins, inspection and return to pause without a mouse', async ({page}) => {
  test.setTimeout(60000)
  await open(page, '/urban-fire?mission=crossing')
  await tap(page,3)
  await expect(shortcuts(page)).toBeInViewport({ratio:1})
  const title = page.getByRole('heading')
  await expect(title).toHaveText('Civic Hospital')
  await tap(page,5)
  await expect(title).not.toHaveText('Civic Hospital')
  await tap(page,4)
  await expect(title).toHaveText('Civic Hospital')
  await tap(page,3)
  await expect(page.locator('.sr-guide nav [aria-pressed=true]')).not.toHaveText('Landmarks')
  await tap(page,1)
  await expect(button(page,'Town guide')).toBeFocused()
  await tap(page,12); await tap(page,12); await tap(page,0)
  await tap(page,9)
  await expect(button(page,'Resume')).toBeFocused()
  await tap(page,2)
  const map = page.getByRole('img', {name:'South River tactical map'})
  await expect(map).toBeVisible()
  expect(await page.evaluate(()=>window.mapGuide)).toContain('B Back')
  await hold(page,15,1,300); await hold(page,15,0)
  await tap(page,0)
  const pin = await page.evaluate(()=>window.pin)
  expect(pin).toMatch(/^\d+, \d+$/)
  await tap(page,3)
  await expect(page.getByRole('dialog',{name:'South River town guide'})).toBeVisible()
  await tap(page,1)
  await expect(map).toBeVisible()
  await page.evaluate(()=>{window.pin=null})
  await tap(page,0)
  expect(await page.evaluate(()=>window.pin)).toBeNull()
  await tap(page,1)
  await expect(button(page,'Tactical map')).toBeFocused()
  await tap(page,1)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
