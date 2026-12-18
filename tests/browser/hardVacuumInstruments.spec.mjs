import { test, expect } from './helpers/flightTest.mjs'
import { setup, tap, armed } from './helpers/controller.mjs'
import { advanceSimulation } from './helpers/simulation.mjs'
import { freshExpedition } from '../../src/games/hardVacuum/expedition.ts'

test('reverse through the west opening, coast under the limit and dock', async ({page}) => {
  const state=freshExpedition()
  state.position={x:7830,y:3560}
  await setup(page,state)
  await tap(page,0)
  const gauge=page.locator('.hud-motion')
  await expect(gauge).toContainText('Dock limit')
  await page.keyboard.down('s')
  await advanceSimulation(page,1280)
  await page.keyboard.up('s')
  await expect(gauge).toHaveAttribute('data-tone','caution')
  await advanceSimulation(page,3000)
  await expect(gauge).toContainText('Dock ready')
  await page.keyboard.press('e')
  await advanceSimulation(page,1500)
  await expect(page.getByRole('heading',{name:'Haven outfitter'})).toBeVisible()
})

test('a live tow and laser draw appear on the instruments and clear on release and recharge', async ({page}) => {
  const state=armed()
  state.cargo={'rescue-cache':{pos:{x:7710,y:3490},vel:{x:0,y:0},tethered:false}}
  await setup(page,state)
  await tap(page,0)
  await tap(page,2)
  await advanceSimulation(page,400)
  await expect(page.locator('.hud-load')).toContainText('Salvage')
  await tap(page,2)
  await advanceSimulation(page,300)
  await expect(page.locator('.hud-load')).toHaveCount(0)
  await page.keyboard.down('Space')
  await advanceSimulation(page,300)
  await expect(page.locator('.hud-beam strong')).not.toHaveText('100%')
  await page.keyboard.up('Space')
  await advanceSimulation(page,700)
  await expect(page.locator('.hud-beam strong')).toHaveText('100%')
})

test('a stationary survey keeps its backing store and repaints for controls and resize', async ({page}) => {
  await setup(page,armed())
  await tap(page,0)
  await page.evaluate(()=>{
    window.clears=0
    const gl=document.querySelector('canvas').getContext('webgl2'),original=gl.clear.bind(gl)
    gl.clear=bits=>{
      if(bits & gl.COLOR_BUFFER_BIT) window.clears++
      original(bits)
    }
  })
  const count=()=>page.evaluate(()=>window.clears)
  await page.keyboard.press('m')
  await page.clock.runFor(128)
  expect(await count()).toBe(1)
  await page.keyboard.press('z')
  await page.clock.runFor(128)
  expect(await count()).toBe(2)
  await page.keyboard.press('a')
  await page.clock.runFor(128)
  expect(await count()).toBe(3)
  await page.setViewportSize({width:720,height:480})
  await expect.poll(async()=>{
    await page.clock.runFor(128)
    return page.locator('canvas').getAttribute('width')
  }).toBe('720')
  expect(await count()).toBe(4)
  await page.keyboard.press('Escape')
  await page.clock.runFor(128)
  expect(await count()).toBeGreaterThan(5)
  await page.keyboard.press('p')
  await page.clock.runFor(128)
  const paused=await count()
  await page.clock.runFor(128)
  expect(await count()).toBe(paused)
})

test('reverse flight separates course from heading and keeps the cockpit clear on small screens', async ({page}) => {
  const state = armed()
  state.teleporterInstalled=true
  state.upgrades=['radiation']
  state.radiationCharge=100
  await setup(page,state)
  await tap(page,0)
  const dial=page.getByRole('img',{name:'Ship heading and direction of travel'})
  await expect(dial).toBeVisible()
  await expect(dial.locator('.hud-course')).toHaveCount(0)
  await page.keyboard.down('s')
  await advanceSimulation(page,400)
  await page.keyboard.up('s')
  await expect(dial.locator('.hud-course')).toBeVisible()
  await expect(dial.locator('.hud-heading')).toHaveAttribute('style',/rotate\(180deg\)/)
  for(const viewport of [{width:812,height:375},{width:360,height:640},{width:320,height:600}]){
    await page.setViewportSize(viewport)
    // A visible SVG can still have its ship rotated outside the viewBox.
    const bounds=await dial.boundingBox()
    const nose=await dial.locator('.hud-heading').boundingBox()
    expect(nose.x).toBeGreaterThan(bounds.x)
    expect(nose.x+nose.width).toBeLessThan(bounds.x+bounds.width)
    expect(nose.y).toBeGreaterThan(bounds.y)
    expect(nose.y+nose.height).toBeLessThan(bounds.y+bounds.height)
    const boxes=await page.locator('.hud-location,.hud-console,.hv-thumbs button').evaluateAll(els=>els.map(el=>{
      const {left,right,top,bottom}=el.getBoundingClientRect()
      return {left,right,top,bottom}
    }))
    for(const box of boxes){
      expect(box.left).toBeGreaterThanOrEqual(0)
      expect(box.right).toBeLessThanOrEqual(viewport.width)
      expect(box.bottom<viewport.height/2-15 || box.top>viewport.height/2+15).toBe(true)
    }
  }
  await page.keyboard.press('p')
  await expect(page.locator('.hv-summary')).toContainText('Rooms visited')
  await expect(page.locator('.hv-summary')).toContainText('Circuits online')
})
