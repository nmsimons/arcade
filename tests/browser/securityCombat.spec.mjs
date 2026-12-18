import { observeFlightDrawing } from './helpers/hardVacuumDrawing.mjs'
import { test, expect } from './helpers/flightTest.mjs'
import { pauseSimulation } from './helpers/simulation.mjs'
import { freshExpedition, powerReceiver, SAVE_KEY } from '../../src/games/hardVacuum/expedition.ts'

test.use({ viewport: { width: 480, height: 320 } })

test('a security bot warns and shoots while the player parks nearby holding the upgraded laser',async({page},info)=>{
  // Rendering every simulation frame can exceed 30 seconds on shared CI runners.
  test.setTimeout(60000)
  const state=freshExpedition();powerReceiver(state,'works-power','works-power');state.botDoors={}
  state.position={x:5200,y:1030};state.impactShieldInstalled=true;state.shields=2
  state.upgrades.push('radiation');state.radiationCharge=100
  state.upgradeLevels.focus=5;state.upgradeLevels.capacitor=5
  await observeFlightDrawing(page)
  await page.addInitScript(({key,state})=>{
    localStorage.setItem(key,JSON.stringify(state))
    window.inspectFlightDrawing=pen=>{
      const stroke=pen.stroke
      pen.stroke=function(...args) {
        const color=String(this.strokeStyle).replaceAll(' ','')
        if(color==='#ff987840'||color==='#ff9878b0') window.sawSecurityWarning=true
        if(color==='#ffab89' && Math.abs(this.lineWidth-2.2)<.001) window.sawSecurityFire=true
        return stroke.apply(this,args)
      }
    }
  },{key:SAVE_KEY,state})
  await page.clock.install();await page.goto('/hard-vacuum')
  await expect(page.getByRole('button',{name:'Continue expedition',exact:true})).toBeVisible()
  await pauseSimulation(page)
  await page.getByRole('button',{name:'Continue expedition',exact:true}).press('Enter')
  await page.evaluate(()=>{window.sawSecurityWarning=false;window.sawSecurityFire=false})
  await page.keyboard.down('Space')
  // The warning lasts 1.25 s. Sample deployment at 100 ms intervals, then
  // render every frame of the burst so even point-blank shots are visible.
  let remaining=7000
  while(remaining>0 && !await page.evaluate(()=>window.sawSecurityWarning)) {
    await page.clock.fastForward(100)
    remaining-=100
  }
  expect(await page.evaluate(()=>window.sawSecurityFire)).toBe(false)
  const burst=Math.min(remaining,1700)
  await page.clock.runFor(burst)
  for(remaining-=burst;remaining>0;remaining-=100) await page.clock.fastForward(100)
  await page.keyboard.up('Space')
  expect(await page.evaluate(()=>window.sawSecurityWarning)).toBe(true)
  expect(await page.evaluate(()=>window.sawSecurityFire)).toBe(true)
  await page.screenshot({path:info.outputPath('close-range-security.png')})
  await page.keyboard.press('Escape')
  const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY)
  expect(saved.shields).toBeLessThan(2)
})
