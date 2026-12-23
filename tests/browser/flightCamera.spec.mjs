import { observeFlightDrawing } from './helpers/hardVacuumDrawing.mjs'
import { test, expect } from './helpers/test.mjs'
import { advanceSimulation, pauseSimulation } from './helpers/simulation.mjs'
import { freshExpedition, newExpedition, SAVE_KEY } from '../../src/games/hardVacuum/expedition.ts'

async function start(page,training=false,state=newExpedition()) {
  await observeFlightDrawing(page)
  await page.addInitScript(({key,state})=>{
    localStorage.setItem(key,JSON.stringify(state))
    window.inspectFlightDrawing=(pen,scene)=>{
      const begin=scene.begin,letters=pen.fillText,model=scene.model
      const matrix=ctx=>{
        const {a,b,c,d,e,f}=ctx.getTransform()
        return {a,b,c,d,e,f}
      }
      scene.begin=function(width,height,pos,zoom,boundary,...rest){
        window.flightFrame={width,height,labels:[],boundary,position:{...pos},camera:{
          a:zoom,d:zoom,b:0,c:0,e:width/2-pos.x*zoom,f:height/2-pos.y*zoom,
        }}
        return begin.call(this,width,height,pos,zoom,boundary,...rest)
      }
      pen.fillText=function(text,x,y,...args){
        window.flightFrame.labels.push({text,x,y,transform:matrix(this)})
        return letters.call(this,text,x,y,...args)
      }
      scene.model=function(ctx,pos,...rest){
        const frame=window.flightFrame,m=matrix(ctx)
        const e=pos.x*m.a+pos.y*m.c+m.e,f=pos.x*m.b+pos.y*m.d+m.f
        if(Math.abs(e-frame.width/2)<.01 && Math.abs(f-frame.height/2)<.01){
          frame.ship={...frame.position,transform:{...m,e,f}}
        }
        return model.call(this,ctx,pos,...rest)
      }
    }
  },{key:SAVE_KEY,state})
  await page.clock.install();await page.goto('/hard-vacuum')
  await expect(page.getByRole('button',{name:'Continue expedition',exact:true})).toBeVisible()
  await pauseSimulation(page)
  await page.getByRole('button',{name:training ? 'Flight training' : 'Continue expedition',exact:true}).press('Enter')
}

async function frame(page) {
  await page.clock.runFor(32)
  return page.evaluate(()=>window.flightFrame)
}
function centered(output,zoom) {
  expect(output.camera.a).toBeCloseTo(zoom,5)
  expect(output.camera.d).toBe(output.camera.a)
  expect(output.camera.b).toBe(0);expect(output.camera.c).toBe(0)
  expect(output.ship.transform.e).toBeCloseTo(output.width/2,2)
  expect(output.ship.transform.f).toBeCloseTo(output.height/2,2)
  expect(output.ship.transform.a).toBeCloseTo(zoom,5)
}
const saved=page=>page.evaluate(key=>localStorage.getItem(key),SAVE_KEY)

for(const training of [false,true]) test(`${training ? 'training' : 'expedition'} camera centers moving flight and adapts to resized viewports without changing the world`,async({page},info)=>{
  await start(page,training)
  const initial=await frame(page)
  centered(initial,1.116129)
  const hudFont=await page.locator('.hud-room').evaluate(el=>getComputedStyle(el).fontSize)
  await page.keyboard.down('w');await page.clock.runFor(200);await page.keyboard.up('w')
  const moving=await frame(page)
  centered(moving,1.116129)
  expect(Math.hypot(moving.ship.x-initial.ship.x,moving.ship.y-initial.ship.y)).toBeGreaterThan(.1)
  await page.keyboard.press('Escape')
  const dialog=page.getByRole('dialog',{name:training ? 'Training paused' : 'Expedition paused',exact:true})
  await expect(dialog).toBeVisible()
  const before=await frame(page),save=await saved(page)
  for(const [viewport,zoom] of [
    [{width:360,height:640},.58], [{width:620,height:360},360/620],
    [{width:900,height:620},1], [{width:1920,height:1080},1.296774],
    [{width:3840,height:2160},1.993548], [{width:3440,height:1440},1.529032],
    [{width:800,height:1280},800/900], [{width:1280,height:800},1.116129],
  ]) {
    await page.setViewportSize(viewport)
    // WebGL resizes the drawing buffer at the next rendered frame. The
    // browser's resize event can arrive after the first clock advance.
    await expect.poll(async()=>{
      const {width,height}=await frame(page)
      return {width,height}
    }).toEqual(viewport)
    const output=await frame(page)
    await expect(page.locator('canvas')).toHaveAttribute('width',String(viewport.width))
    await expect(page.locator('canvas')).toHaveAttribute('height',String(viewport.height))
    centered(output,zoom)
    expect(output.boundary).toEqual(before.boundary)
    expect({x:output.ship.x,y:output.ship.y}).toEqual({x:before.ship.x,y:before.ship.y})
    expect(await saved(page)).toBe(save)
    await expect(dialog).toBeVisible()
  }
  await page.keyboard.press('Escape')
  // A live resize changes only the world scale, not desktop HUD text/controls.
  for(const viewport of [{width:900,height:620},{width:1920,height:1080}]) {
    await page.setViewportSize(viewport);await frame(page)
    await expect(page.locator('.hud-room')).toHaveCSS('font-size',hudFont)
    await expect(page.locator('.hud-console')).toHaveCSS('width','296px')
    await page.screenshot({path:info.outputPath(`flight-${viewport.width}.png`)})
  }
  if(!training) {
    await page.keyboard.press('m')
    await expect(page.getByRole('dialog',{name:'Station survey'})).toBeVisible()
    await page.getByRole('button',{name:/Zoom · 2×/}).press('Enter')
    await expect(page.getByRole('button',{name:/Zoom · Fit/})).toBeVisible()
    await page.keyboard.press('Escape')
    centered(await frame(page),1.296774)
  }
})

for(const viewport of [{width:620,height:700},{width:2560,height:1600}]) test(`floor docking hit target matches the rendered label at ${viewport.width}px`,async({page})=>{
  // The large case renders a four-megapixel WebGL buffer in software on CI.
  if(viewport.width===2560) test.setTimeout(60000)
  await page.setViewportSize(viewport)
  const state=freshExpedition();state.position={x:state.campaign.haven.x+40,y:state.campaign.haven.y}
  await start(page,false,state)
  const output=await frame(page),dock=output.labels.find(label=>label.text==='Dock · E')
  expect(dock).toBeDefined()
  const x=dock.x*dock.transform.a+dock.transform.e,y=dock.y*dock.transform.d+dock.transform.f
  await page.mouse.click(x,y-90);await page.clock.runFor(32)
  await expect(page.getByRole('heading',{name:'Haven outfitter'})).toHaveCount(0)
  await page.mouse.click(x,y);await advanceSimulation(page,1600)
  await expect(page.getByRole('heading',{name:'Haven outfitter'})).toBeVisible()
})

test('training floor lettering moves every display frame during a slow coast', async ({ page }) => {
  await page.setViewportSize({width: 961, height: 681})
  await start(page, true)
  await page.keyboard.down('w')
  await page.clock.runFor(240)
  await page.keyboard.up('w')
  // The browser clock ticks every 16 ms. Raw 60 Hz poses would repeat
  // once every 25 frames even though the RAF intervals are perfectly even.
  const positions = []
  for (let i=0; i<55; i++) {
    await page.clock.runFor(16)
    positions.push(await page.evaluate(() => {
      const {x, transform} = window.flightFrame.labels.find(label => label.text === '01 / FLIGHT HANDLING')
      return x*transform.a + transform.e
    }))
  }
  const travel = positions.slice(1).map((x,i) => positions[i]-x)
  expect(Math.min(...travel)).toBeGreaterThan(.2)
  for (let i=1; i<travel.length; i++) expect(Math.abs(travel[i]-travel[i-1])).toBeLessThan(.03)
})
