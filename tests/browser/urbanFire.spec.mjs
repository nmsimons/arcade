import { advanceSimulation } from './helpers/simulation.mjs'
import { test, expect } from './helpers/test.mjs'
import { hold, tap } from './helpers/controller.mjs'

// Hosted runners use software WebGL. Keep the full 60 Hz simulation but
// draw fewer intermediate frames and use the laptop viewport for driving.
test.describe.configure({ timeout: 120_000 })
test.use({ viewport: { width: 800, height: 500 } })

async function setup(page, controller = false) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.addInitScript(controller => {
    if (controller) {
      window.testPad = { index: 1, id: 'Urban Fire controller', mapping: 'standard', connected: true,
        axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [null, window.testPad] })
    }
    window.tireAudio={started:0,stopped:0}
    window.impactAudio={started:0}
    window.urbanWork={cities:0,draws:0}
    localStorage.setItem('urban-fire:crossing:resolution','Performance')
    // Observe the real projection and geometry sent to WebGL. The effect
    // canvas is transparent and uses a separate full-size backing store.
    const gl=WebGL2RenderingContext.prototype
    const names=new WeakMap()
    const uniform=gl.getUniformLocation, pair=gl.uniform2f, upload=gl.bufferData
    gl.getUniformLocation=function(program,name){
      const loc=uniform.call(this,program,name)
      if(loc)names.set(loc,name)
      return loc
    }
    gl.uniform2f=function(loc,x,y){
      if(names.get(loc)==='center')window.cameraCenter={x,y,width:this.drawingBufferWidth,height:this.drawingBufferHeight}
      if(names.get(loc)==='projection')window.zoom=x*innerWidth/2
      return pair.call(this,loc,x,y)
    }
    gl.bufferData=function(target,data,usage){
      if(usage===this.STATIC_DRAW)window.urbanWork.cities++
      if(usage===this.STREAM_DRAW){
        // Measure the silver hull and cream hood on the actual 3D jeep.
        // The effects canvas no longer rotates an aiming guide with it.
        const hull=[], hood=[]
        for(let i=0;i<data.length;i+=7){
          const rgb=(Math.round(data[i+3]*255)<<16)|(Math.round(data[i+4]*255)<<8)|Math.round(data[i+5]*255)
          if(rgb===0xc9cfb6)hull.push(i)
          if(rgb===0xd5d8bd)hood.push(i)
        }
        const mid=(indices,axis)=>{
          const values=indices.map(i=>data[i+axis])
          return (Math.min(...values)+Math.max(...values))/2
        }
        const x=mid(hull,0),y=mid(hull,1)
        const dx=mid(hood,0)-x,dy=mid(hood,1)-y
        window.jeepPose={x,y,a:dx/Math.hypot(dx,dy)}
      }
      return upload.call(this,target,data,usage)
    }
    for(const method of ['start','stop']){
      const original=AudioBufferSourceNode.prototype[method]
      AudioBufferSourceNode.prototype[method]=function(...args){
        if(this.loop&&this.buffer?.numberOfChannels===2)window.tireAudio[method==='start'?'started':'stopped']++
        if(method==='start'&&!this.loop&&Math.abs((this.buffer?.duration??0)-.34)<.0001)window.impactAudio.started++
        return original.apply(this,args)
      }
    }
    const proto = CanvasRenderingContext2D.prototype
    for (const method of ['clearRect', 'arc', 'ellipse', 'fillText', 'stroke']) {
      const original = proto[method]
      proto[method] = function (...args) {
        if (['Urban Fire battlefield','The Crossing battlefield'].includes(this.canvas.getAttribute('aria-label'))) {
          if (method === 'clearRect') {
            window.urbanWork.draws++
            window.urbanFrame = { width: this.canvas.width, height: this.canvas.height, center:window.cameraCenter, jeep:window.jeepPose, zoom:window.zoom, enemies: [], shots: [], hud: [], skids:0 }
          }
          const frame = window.urbanFrame
          if (frame) {
            const { a, b, c, d, e, f } = this.getTransform(), transform = { a, b, c, d, e, f }
            // Count one center vent per canopy, independent of its panel count.
            if (method === 'arc' && args[2] === 46 * .06) frame.enemies.push(transform)
            // Each shaded jeep round has one cream nose at its collision pose.
            if (method === 'ellipse' && this.fillStyle === '#f5edcf') frame.shots.push(transform)
            if (method === 'fillText') frame.hud.push({ text: args[0], transform })
            if (method === 'stroke' && this.strokeStyle === '#101714' && Math.abs(this.lineWidth - 2.1) < .001) frame.skids++
          }
        }
        return original.apply(this, args)
      }
    }
  }, controller)
  await page.goto('/urban-fire')
  await expect(page.getByRole('heading', { name: 'Urban Fire', exact: true })).toBeVisible()
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
  await page.clock.runFor(32)
}
const frame = async page => { await page.clock.runFor(32); return page.evaluate(() => window.urbanFrame) }
const position = f => ({ x: f.jeep.x, y: f.jeep.y })
const hudCanvas = page => page.getByLabel('Urban Fire battlefield')

test('static battlefield resources survive deployment and pause, and a paused frame only redraws on resize',async({page})=>{
  await setup(page)
  const uploads=await page.evaluate(()=>window.urbanWork.cities)
  expect(uploads).toBeGreaterThan(0)
  await page.getByRole('button',{name:'Deploy',exact:true}).click();await frame(page)
  await page.keyboard.press('p');await frame(page)
  const before=await page.evaluate(()=>({...window.urbanWork}))
  await advanceSimulation(page,2000)
  expect(await page.evaluate(()=>window.urbanWork)).toEqual(before)
  await page.setViewportSize({width:900,height:700})
  // Browser resize delivery is asynchronous and is not controlled by the
  // mocked clock. Wait for the actual resized frame while advancing animation.
  await expect.poll(async()=>{
    const current=await frame(page)
    return [current.width,current.height]
  }).toEqual([900,700])
  expect(await page.evaluate(()=>window.urbanWork.draws)).toBeGreaterThan(before.draws)
  await page.keyboard.press('p');await frame(page)
  expect(await page.evaluate(()=>window.urbanWork.cities)).toBe(uploads)
})
function centered(f) {
  for (const [axis, ratio] of [['x', f.center.width / f.width], ['y', f.center.height / f.height]]) {
    const pixel = f.center[axis] * f.zoom * ratio
    expect(pixel).toBeCloseTo(Math.round(pixel), 5)
    expect(Math.abs(f.jeep[axis] * f.zoom * ratio - pixel)).toBeLessThan(.501)
  }
  for (const h of f.hud) expect(h.transform).toEqual({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })
}

test('hard corners leave temporary rubber and squeal, while parked steering and pause stay quiet',async({page})=>{
  await setup(page);await page.getByRole('button',{name:'Deploy',exact:true}).click()
  await page.keyboard.down('ArrowRight');await advanceSimulation(page,400);await page.keyboard.up('ArrowRight')
  expect((await frame(page)).skids).toBe(0)
  expect(await page.evaluate(()=>window.tireAudio.started)).toBe(0)
  // Reach the open cross street before turning out of the workshop alley.
  await page.keyboard.down('ArrowUp');await advanceSimulation(page,2800)
  expect((await frame(page)).skids).toBe(0)
  await page.keyboard.down('ArrowRight');await advanceSimulation(page,500)
  await page.keyboard.up('ArrowRight');await page.keyboard.up('ArrowUp')
  const turning=await frame(page)
  expect(turning.skids).toBeGreaterThan(5)
  expect(turning.hud.some(item=>/TACTICAL|MINIMAP/.test(item.text))).toBe(false)
  expect(await page.evaluate(()=>window.tireAudio.started)).toBeGreaterThan(0)
  await page.keyboard.press('p');const paused=await frame(page)
  const audio=await page.evaluate(()=>window.tireAudio)
  expect(audio.stopped).toBe(audio.started)
  await advanceSimulation(page,4000)
  expect((await frame(page)).skids).toBe(paused.skids)
  await page.keyboard.press('p');await advanceSimulation(page,4500)
  expect((await frame(page)).skids).toBe(0)
})

test('tanks arrive under parachutes, freeze while paused and become active only after landing', async ({ page }) => {
  // Leave space above the central street for the second canopy.
  await page.setViewportSize({width:800,height:625})
  await setup(page);await page.getByRole('button',{name:'Deploy',exact:true}).click()
  const warning=await frame(page)
  expect(warning.enemies).toHaveLength(0)
  expect(warning.hud.some(item=>item.text==='0 HOSTILES · 2 INBOUND')).toBe(true)
  await advanceSimulation(page,1550)
  const descending=await frame(page)
  expect(descending.enemies).toHaveLength(1)
  expect(descending.hud.some(item=>item.text==='0 HOSTILES · 2 INBOUND')).toBe(true)
  await page.keyboard.press('p');await frame(page)
  const frozen=await hudCanvas(page).evaluate(canvas=>canvas.toDataURL())
  await advanceSimulation(page,1800)
  expect(await hudCanvas(page).evaluate(canvas=>canvas.toDataURL())).toBe(frozen)
  await page.keyboard.press('p');await advanceSimulation(page,4200)
  const landed=await frame(page)
  expect(landed.enemies).toHaveLength(0)
  expect(landed.hud.some(item=>item.text==='2 HOSTILES')).toBe(true)
  expect(landed.hud.some(item=>item.text.startsWith('WAVE 01'))).toBe(true)
})

test('fixed battlefield stays centered while driving, zooming, pausing and resizing', async ({ page }) => {
  await setup(page)
  await page.keyboard.press('Enter')
  const before = await frame(page); centered(before)
  // Without firing or taking a hit, neither the jeep nor the firing lane
  // should have any HUD paint on top of them.
  expect(await hudCanvas(page).evaluate(c=>{
    const pixels=c.getContext('2d').getImageData(c.width/2-32,c.height/2-145,64,175).data
    return pixels.every(v=>v===0)
  })).toBe(true)
  await page.keyboard.down('ArrowRight');await advanceSimulation(page,500);await page.keyboard.up('ArrowRight')
  const parked=await frame(page)
  expect(position(parked)).toEqual(position(before))
  expect(parked.jeep).toEqual(before.jeep)
  await page.keyboard.down('ArrowUp'); await advanceSimulation(page,800); await page.keyboard.up('ArrowUp')
  const moved = await frame(page); centered(moved)
  expect(position(moved).y).toBeLessThan(position(before).y - 35)
  await page.keyboard.press('p'); await expect(page.getByRole('heading', { name: 'PAUSED' })).toBeVisible()
  const frozen = position(await frame(page))
  for (const [width, height, zoom] of [[640, 480, .61], [2560, 1600, 2560/1310], [3440, 1440, 1440/810], [1280, 800, 1280/1310]]) {
    await page.setViewportSize({ width, height })
    await expect(hudCanvas(page)).toHaveAttribute('width', String(width))
    await expect(hudCanvas(page)).toHaveAttribute('height', String(height))
    const output = await frame(page); centered(output)
    expect(output.zoom).toBeCloseTo(zoom, 5)
    expect(position(output).x).toBeCloseTo(frozen.x, 3); expect(position(output).y).toBeCloseTo(frozen.y, 3)
  }
  await page.keyboard.press('p'); await expect(page.getByRole('heading', { name: 'PAUSED' })).toHaveCount(0)
  await page.keyboard.press('Escape'); await expect(page).toHaveURL(/\/$/)
})

test('jeep firing has no in-flight cap, pause freezes combat, and focus loss pauses', async ({ page }) => {
  await setup(page); await page.getByRole('button', { name: 'Deploy', exact: true }).click()
  for (let i = 0; i < 8; i++) { await page.keyboard.press('Space'); await page.clock.runFor(32) }
  expect((await frame(page)).shots).toHaveLength(8)
  await page.keyboard.press('p'); const before = await frame(page)
  const frozenCanvas = await page.locator('canvas[aria-label="Urban Fire battlefield"]').evaluate(canvas=>canvas.toDataURL())
  await advanceSimulation(page,2000)
  const after = await frame(page)
  expect(after.shots).toEqual(before.shots); expect(after.enemies).toEqual(before.enemies)
  expect(await page.locator('canvas[aria-label="Urban Fire battlefield"]').evaluate(canvas=>canvas.toDataURL())).toBe(frozenCanvas)
  await page.getByRole('button', { name: 'Resume' }).click()
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(page.getByRole('heading', { name: 'PAUSED' })).toBeVisible()
})

test('the jeep passes through the workshop alley and meets solid civic cover beyond it', async ({ page }) => {
  await setup(page); await page.getByRole('button', { name: 'Deploy', exact: true }).click()
  const start = position(await frame(page))
  expect((await frame(page)).hud.some(item=>item.text==='ARMOR 4/4  GUN 1')).toBe(true)
  await advanceSimulation(page,1250)
  await page.keyboard.down('ArrowUp'); await advanceSimulation(page,1600)
  expect((await frame(page)).hud.some(item=>item.text==='ARMOR 4/4  GUN 1')).toBe(true)
  expect((await frame(page)).hud.some(item=>/UPGRADED|REPAIRED/.test(item.text))).toBe(false)
  await advanceSimulation(page,3200); await page.keyboard.up('ArrowUp')
  const end = position(await frame(page))
  expect(end.x).toBeCloseTo(start.x, 2)
  expect(start.y - end.y).toBeGreaterThan(380)
  // This reaches the far street after crossing the full alley. The civic wing
  // beyond that street must still stop the car at its real southern facade.
  expect(end.y).toBeGreaterThanOrEqual(502)
  expect(end.y).toBeLessThan(540)
})

test('reversing into the armor garage stops at the back wall and installs one plate', async ({ page }) => {
  await setup(page); await page.getByRole('button', { name: 'Deploy', exact: true }).click()
  const first = await frame(page)
  const start = position(first)
  expect(first.hud.map(h=>h.text)).toContain('Park here · Armor plate')
  await page.keyboard.down('ArrowDown'); await advanceSimulation(page,2500)
  expect((await frame(page)).hud.map(h=>h.text)).toContain('Installing armor plate')
  await advanceSimulation(page,2500)
  const parked = await frame(page)
  const stopped = position(parked)
  expect(stopped.x).toBeCloseTo(start.x, 2)
  expect(stopped.y).toBeCloseTo(1006)
  expect((await frame(page)).hud.map(item=>item.text)).toContain('ARMOR 5/5  GUN 1')
  expect(await page.evaluate(()=>window.impactAudio.started)).toBe(1)
  await advanceSimulation(page,500); await page.keyboard.up('ArrowDown')
  const held = await frame(page)
  expect(held.center).toEqual(parked.center)
  // The visible hull pitches slightly as the suspension settles against the wall.
  expect(position(held).y).toBeCloseTo(stopped.y, 1)
  expect(await page.evaluate(()=>window.impactAudio.started),'holding the throttle against the building stays quiet').toBe(1)
  const hints = /Park here|Ready ·|Re-enter|Repairs|Armor plate|Rapid loader|High velocity|^[AW+]$/
  await advanceSimulation(page,1500)
  expect((await frame(page)).hud.some(h=>hints.test(h.text))).toBe(false)
  await page.keyboard.down('ArrowUp'); await advanceSimulation(page,900); await page.keyboard.up('ArrowUp')
  const left = await frame(page)
  expect(left.center.y).toBeLessThan(stopped.y-35)
  expect(left.hud.some(h=>hints.test(h.text))).toBe(false)
  await page.clock.resume()
  await page.reload()
  await expect(page.getByRole('button',{name:'Deploy',exact:true})).toBeVisible()
  await expect(page.getByText(/Reverse into the mint bay/)).toHaveCount(0)
  await page.getByRole('button',{name:'The Crossing',exact:true}).click()
  await expect(page.getByRole('button',{name:'Start operation'})).toBeVisible()
  await expect(page.getByText(/Stop for repairs/)).toHaveCount(0)
  await page.getByRole('button',{name:'Start operation'}).click()
  await page.waitForFunction(()=>window.urbanFrame?.hud.some(h=>h.text.startsWith('ARMOR ')))
  const crossing=await page.evaluate(()=>window.urbanFrame)
  expect(crossing.hud.some(h=>h.text.startsWith('ARMOR '))).toBe(true)
  expect(crossing.hud.some(h=>hints.test(h.text)||/Service bays north/.test(h.text))).toBe(false)
})

test('controller deploys, turns, uses triggers, fires and resumes without stale inputs', async ({ page }) => {
  await setup(page, true)
  await hold(page, 7, .7); await tap(page, 0)
  const start = position(await frame(page))
  const parkedHeading=(await frame(page)).jeep
  await page.evaluate(()=>{window.testPad.axes[0]=.6});await advanceSimulation(page,200)
  expect((await frame(page)).jeep).toEqual(parkedHeading)
  await page.evaluate(()=>{window.testPad.axes[0]=0})
  await advanceSimulation(page,300); expect(position(await frame(page)).y).toBeCloseTo(start.y, 3)
  await hold(page, 7, 0); await frame(page); await hold(page, 7, .7); await advanceSimulation(page,500)
  expect(position(await frame(page)).y).toBeLessThan(start.y - 10)
  await hold(page, 7, 0)
  await advanceSimulation(page,700)
  const reverseStart = position(await frame(page))
  await hold(page, 6, 1); await advanceSimulation(page,700); await hold(page, 6, 0)
  expect(position(await frame(page)).y).toBeGreaterThan(reverseStart.y + 10)
  await page.evaluate(() => { window.testPad.axes[0] = .6 }); await advanceSimulation(page,200)
  const turned = await frame(page); expect(Math.abs(turned.jeep.a)).toBeGreaterThan(.15)
  await page.evaluate(() => { window.testPad.axes[0] = 0 })
  // Sample just after the press, before the round reaches the alley wall.
  await hold(page,0,1,32); await hold(page,0,0,16)
  expect((await frame(page)).shots).toHaveLength(1)
  await tap(page, 9); await expect(page.getByRole('heading', { name: 'PAUSED' })).toBeVisible()
  await tap(page, 1); await expect(page.getByRole('heading', { name: 'PAUSED' })).toHaveCount(0)
  await page.evaluate(() => { window.testPad.connected = false }); await frame(page)
  await expect(page.getByRole('heading', { name: 'PAUSED' })).toBeVisible()
})

test('full throttle skips service, held fire repeats, and pause requires a fresh press',async({page})=>{
  await setup(page)
  await page.getByRole('button',{name:'Deploy',exact:true}).click()
  await page.keyboard.down('ArrowUp')
  await advanceSimulation(page,1250)
  await page.keyboard.up('ArrowUp')
  expect((await frame(page)).hud.map(h=>h.text)).toContain('ARMOR 4/4  GUN 1')
  await page.keyboard.down('Space')
  await advanceSimulation(page,450)
  expect((await frame(page)).shots).toHaveLength(3)
  await page.keyboard.press('p')
  await frame(page)
  await page.keyboard.press('p')
  await advanceSimulation(page,1600)
  expect((await frame(page)).shots).toHaveLength(0)
  await page.keyboard.up('Space')
  await page.keyboard.press('Space')
  expect((await frame(page)).shots).toHaveLength(1)
})

test('stationary and moving frames reuse the district vertex buffer',async({page})=>{
  await setup(page)
  await page.getByRole('button',{name:'Deploy',exact:true}).click()
  await advanceSimulation(page,200)
  const stopped=await frame(page)
  const uploads=await page.evaluate(()=>window.urbanWork.cities)
  await page.keyboard.down('ArrowDown')
  await advanceSimulation(page,400)
  const moving=await frame(page)
  expect(await page.evaluate(()=>window.urbanWork.cities)).toBe(uploads)
  expect(position(moving).y).toBeGreaterThan(position(stopped).y)
})

test('holding controller confirm across deployment stays safe until release, then fires a burst', async({page})=>{
  await setup(page,true)
  await hold(page,0,1,32)
  await advanceSimulation(page,500)
  await expect(page.getByRole('button',{name:'Deploy',exact:true})).toHaveCount(0)
  expect((await frame(page)).shots).toHaveLength(0)
  await hold(page,0,0)
  await hold(page,0,1,32)
  await advanceSimulation(page,450)
  expect((await frame(page)).shots).toHaveLength(3)
})

test.describe('Retina graphics', () => {
  test.use({ deviceScaleFactor: 2 })

  test('Arcade restores the paused run after WebGL loss and shares graphics settings without touching saves',async({page})=>{
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.addInitScript(()=>{
      for(const key of ['urban-fire:crossing:v1','urban-fire:crossing:studio:v1'])localStorage.setItem(key,'preserve')
    })
    await page.goto('/urban-fire')
    const button=name=>page.getByRole('button',{name,exact:true})
    await button('Graphics · Auto').click()
    await button('Deploy').click()
    const world=page.locator('canvas[aria-hidden=true]')
    await expect(world).toHaveAttribute('width','853')
    await expect(hudCanvas(page)).toHaveAttribute('width','1280')
    await expect(hudCanvas(page)).toHaveCSS('image-rendering', 'pixelated')
    await page.keyboard.down('s')
    await page.waitForTimeout(800)
    await world.evaluate(c=>{
      window.lose=c.getContext('webgl2').getExtension('WEBGL_lose_context')
      window.lose.loseContext()
    })
    await expect(page.getByRole('heading',{name:'Graphics interrupted'})).toBeVisible()
    await page.keyboard.up('s')
    await page.evaluate(()=>window.lose.restoreContext())
    await expect(button('Resume')).toBeVisible()
    await button('Graphics · Performance').click()
    await expect(world).toHaveAttribute('width','1280')
    await button('Resume').click()
    await page.keyboard.press('p')
    expect(await world.evaluate(c=>c.getContext('webgl2').getError())).toBe(0)
    expect(await page.evaluate(()=>['urban-fire:crossing:v1','urban-fire:crossing:studio:v1','urban-fire:crossing:resolution'].map(k=>localStorage.getItem(k)))).toEqual(['preserve','preserve','Full'])
  })
})

test('holding and mashing fire through defeat leaves the report open until a deliberate press', async ({page}) => {
  await setup(page, true)
  await page.getByRole('button', {name:'Deploy',exact:true}).click()
  test.setTimeout(180_000)
  // Leave the jeep in the opening crossfire until its armor is gone.
  const ended = page.getByRole('dialog', { name: 'Mission ended' })
  for (let i=0; i<40; i++) {
    await advanceSimulation(page, 1000)
    if ((await frame(page)).hud.some(h => h.text.startsWith('ARMOR 0/'))) break
  }
  await hold(page, 0, 1)
  await advanceSimulation(page, 2300)
  await expect(ended).toBeVisible()
  await hold(page, 0, 0)
  for (let i=0; i<10; i++) await tap(page, 0)
  await expect(ended).toBeVisible()
  await expect(page.getByRole('button', { name: 'Redeploy' })).toBeFocused()
  await page.clock.runFor(600)
  await tap(page, 0)
  await expect(ended).toHaveCount(0)
  expect((await frame(page)).hud.map(h=>h.text)).toContain('ARMOR 4/4  GUN 1')
})
