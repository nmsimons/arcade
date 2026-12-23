import { test, expect } from './helpers/test.mjs'
import { freshExpedition, SAVE_KEY } from '../../src/games/hardVacuum/expedition.ts'
import { flightCameraZoom } from '../../src/games/hardVacuum/flightCamera.ts'
import { GL_DOCK_LABEL_OFFSET } from '../../src/games/hardVacuum/campaignFloor.ts'
import { pauseSimulation, advanceSimulation } from './helpers/simulation.mjs'

const surface='canvas[data-vacuum-scene]'
test('the campaign, survey and training use WebGL even with old Canvas settings',async({page})=>{
  test.skip(!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2',{stencil:true})), 'WebGL2 unavailable')
  await page.addInitScript(()=>{
    localStorage.setItem('hard-vacuum:renderer','canvas')
    const get=HTMLCanvasElement.prototype.getContext
    window.displayContexts=[]
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      if(this.isConnected)window.displayContexts.push(type)
      return get.call(this,type,...args)
    }
  })
  await page.goto('/hard-vacuum?renderer=canvas')
  await page.getByRole('button',{name:'Launch expedition'}).press('Enter')
  const canvas=page.locator(surface)
  await expect(canvas).toBeFocused()
  await page.keyboard.press('m')
  await expect(page.getByRole('dialog',{name:'Station survey'})).toBeVisible()
  await expect(canvas).toBeVisible()
  await page.setViewportSize({width:812,height:512})
  await expect(canvas).toHaveAttribute('width','812')
  await expect(canvas).toHaveAttribute('height','512')
  await page.keyboard.press('Escape')
  await page.keyboard.press('p')
  await expect(page.getByRole('button',{name:/WebGL|Canvas/})).toHaveCount(0)
  await page.getByRole('button',{name:/Flight training/}).click()
  await expect(canvas).toBeFocused()
  await expect(page.locator('canvas')).toHaveCount(1)
  expect(await page.evaluate(()=>[...new Set(window.displayContexts)])).toEqual(['webgl2'])
})

test('losing WebGL pauses the live expedition and retry preserves momentum',async({page})=>{
  test.skip(!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2',{stencil:true})), 'WebGL2 unavailable')
  await page.goto('/hard-vacuum')
  await page.getByRole('button',{name:'Launch expedition'}).press('Enter')
  const speed=page.locator('.hud-motion strong')
  await page.keyboard.down('w')
  await expect(speed).toHaveText(/^[1-9]/)
  await page.keyboard.up('w')
  await page.locator(surface).evaluate(c=>c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
  const retry=page.getByRole('button',{name:'Retry graphics'})
  await expect(retry).toBeFocused()
  await expect(page.locator('canvas')).toHaveCount(0)
  await retry.click()
  await expect(page.getByRole('dialog',{name:'Expedition paused'})).toBeVisible()
  await expect(page.locator(surface)).toHaveAttribute('width',String(page.viewportSize().width))
  await page.keyboard.press('Escape')
  await expect(speed).toHaveText(/^[1-9]/)
  await expect(page.locator(surface)).toBeFocused()
})

test('WebGL startup failure offers retry and exit without touching a save', async ({page})=>{
  const bytes=JSON.stringify(freshExpedition())
  await page.addInitScript(({key,bytes})=>{
    localStorage.setItem(key,bytes)
    const get=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(type,...args) {
      if(this.isConnected && type==='2d')window.usedCanvas=true
      return type==='webgl2' ? null : get.call(this,type,...args)
    }
  },{key:SAVE_KEY,bytes})
  await page.goto('/hard-vacuum')
  const retry=page.getByRole('button',{name:'Retry graphics'})
  await expect(retry).toBeFocused()
  await retry.press('Enter')
  await expect(page.getByRole('heading',{name:'WebGL 2 required'})).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  expect(await page.evaluate(()=>!!window.usedCanvas)).toBe(false)
  await page.getByRole('button',{name:'Back to game selector'}).click()
  await expect(page.getByRole('button',{name:'Hard Vacuum',exact:true})).toBeVisible()
  expect(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY)).toBe(bytes)
})

for(const headlight of [false,true])test(headlight
  ? 'the opt-in dark area shader casts shadows and reveals unpowered cable markings'
  : 'current levels render in WebGL without a headlight, Canvas world or repeated texture uploads',
async ({page})=>{
  await page.goto('/')
  test.skip(!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2',{stencil:true})), 'WebGL2 unavailable')
  const result=await page.evaluate(async headlight=>{
    const [{FlightScene},{drawHardVacuumFrame},{createScene,SCENES},{createGameSession},{freshExpedition,SECTORS}]=await Promise.all([
      import('/src/games/hardVacuum/webgl/scene.ts'),
      import('/src/games/hardVacuum/render.ts'),
      import('/benchmarks/scenes.mjs'),
      import('/src/games/hardVacuum/gameSession.ts'),
      import('/src/games/hardVacuum/expedition.ts'),
    ])
    const width=840,height=620
    const canvas=document.createElement('canvas')
    const scene=headlight ? new FlightScene(canvas,{headlight:true}) : new FlightScene(canvas)
    const gl=canvas.getContext('webgl2')
    let batches=0,depthUploads=0
    const upload=gl.uniform4fv.bind(gl)
    gl.uniform4fv=(location,data,...args)=>{
      if(data.length===256)depthUploads++
      upload(location,data,...args)
    }
    const draw=gl.drawArraysInstanced.bind(gl)
    gl.drawArraysInstanced=(...args)=>{batches++;draw(...args)}
    for(const name of ['texImage2D','texSubImage2D','copyTexImage2D','copyTexSubImage2D']){
      gl[name]=()=>{throw Error('World texture upload via '+name)}
    }
    const ctx=new Proxy({},{get:(_,key)=>{throw Error('Unexpected Canvas call '+String(key))},
      set:(_,key)=>{throw Error('Unexpected Canvas property '+String(key))}})
    function drawFlight(session){
      const refs=session.refs
      const before=batches
      drawHardVacuumFrame({...refs,ctx,scene,gameState:session.mode,training:session.training,
        nowMs:session.timeMs,expedition:session.expedition,expeditionRuntime:refs.runtimeRef.current,
        mapOpen:false,canvasSizeRef:{current:{width,height}},RED_ROCK_DETONATION_DELAY:2,
        bots:refs.botsRef.current,shipAppearance:refs.shipAppearanceRef.current,shields:session.expedition.shields})
      if(batches===before)throw Error('No flight vectors submitted')
      const error=gl.getError()
      if(error!==gl.NO_ERROR)throw Error('WebGL error '+error)
    }
    // In ordinary flight, turning the ship must leave the deck unchanged.
    const pilot=createGameSession()
    pilot.command({type:'start'})
    const pixel=new Uint8Array(4)
    function lamp(angle,dx=-64,dy=0){
      pilot.refs.shipRef.current.angle=angle
      drawFlight(pilot)
      gl.readPixels(width/2+dx,height/2+dy,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
      return [...pixel]
    }
    const left=lamp(Math.PI),right=lamp(0)
    pilot.refs.shipRef.current.pos={x:9140,y:2900}
    pilot.refs.rocksRef.current=[]
    const idle=lamp(Math.PI,38,13)
    pilot.refs.shipAppearanceRef.current.thrust=1
    const thrust=lamp(Math.PI,38,13)
    const lit=lamp(Math.PI,-216)
    const rock=pilot.createRock(9030,2900,25,{x:0,y:0},'normal')
    pilot.refs.rocksRef.current.push(rock)
    const shadow=lamp(Math.PI,-216)
    // Sample beyond the solid silhouette at a nonzero world coordinate.
    // Applying the rock's translation twice would put its glow offscreen.
    const {flightCameraZoom}=await import('/src/games/hardVacuum/flightCamera.ts')
    const edge=Math.round((-110-rock.radius)*flightCameraZoom(width,height))-8
    const dark=lamp(0,edge)
    rock.laserGlow=1
    const flash=lamp(0,edge)
    rock.laserGlow=0
    rock.pos.y+=90
    const clear=lamp(Math.PI,-216)
    // Sample the fins of a painted chevron, clear of the wire down its centre.
    pilot.refs.rocksRef.current=[]
    const {feedMarkers}=await import('/src/games/hardVacuum/webgl/headlight.ts')
    const {powerConduits}=await import('/src/games/hardVacuum/powerWiring.ts')
    const run=powerConduits().find(c=>c.target==='breach-link')
    const marker=feedMarkers([run.path]).find(m=>m.dy===-1 && m.y>2900 && m.y<3000)
    pilot.refs.shipRef.current.pos={x:marker.x,y:marker.y-64}
    pilot.refs.shipAppearanceRef.current.thrust=0
    function paint(angle){
      pilot.refs.shipRef.current.angle=angle
      drawFlight(pilot)
      const patch=new Uint8Array(5*16*4)
      gl.readPixels(width/2+2,height/2-68,5,16,gl.RGBA,gl.UNSIGNED_BYTE,patch)
      let blue=0
      for(let i=2;i<patch.length;i+=4)blue=Math.max(blue,patch[i])
      return blue
    }
    const away=paint(0),unpowered=paint(Math.PI/2)
    pilot.expedition.power['breach-power']='breach-power'
    const powered=paint(Math.PI/2)
    for(const name of SCENES){
      const fixture=createScene(name,1)
      for(let i=0;i<8;i++){fixture.control();fixture.session.step()}
      drawFlight(fixture.session)
    }
    const station=createGameSession(freshExpedition(),{seed:42})
    station.command({type:'start'})
    for(const room of SECTORS) {
      station.refs.shipRef.current.pos={x:room.x+room.w/2,y:room.y+room.h/2}
      drawFlight(station)
    }
    const training=createGameSession(undefined,{training:true,seed:42})
    for(const [x,y] of [[680,1720],[1770,1890],[1760,580]]){
      training.refs.shipRef.current.pos={x,y}
      drawFlight(training)
    }
    scene.dispose()
    return {left,right,idle,thrust,lit,shadow,clear,dark,flash,away,unpowered,powered,depthUploads,hasBeam:!!scene.lights.beam}
  },headlight)
  expect(result.hasBeam).toBe(headlight)
  expect(result.thrust).toEqual(result.idle)
  expect(result.clear).toEqual(result.lit)
  expect(result.left[3]).toBe(255)
  expect(result.flash[2]).toBeGreaterThan(result.dark[2]+8)
  if(headlight){
    expect(result.depthUploads).toBeGreaterThan(0)
    expect(result.left[2]).toBeGreaterThan(result.right[2]+8)
    expect(result.lit[2]).toBeGreaterThan(result.shadow[2]+15)
    expect(result.unpowered).toBeGreaterThan(Math.max(result.away,result.powered)+60)
  }else{
    expect(result.depthUploads).toBe(0)
    expect(result.left).toEqual(result.right)
    expect(result.lit).toEqual(result.shadow)
    expect(result.unpowered).toEqual(result.away)
  }
})

test('the inset WebGL docking label remains tappable at high zoom',async({page})=>{
  test.skip(!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2',{stencil:true})), 'WebGL2 unavailable')
  const state=freshExpedition()
  state.position={x:state.campaign.haven.x+40,y:state.campaign.haven.y}
  const width=1920,height=1200,zoom=flightCameraZoom(width,height)
  await page.setViewportSize({width,height})
  await page.addInitScript(({state,key})=>localStorage.setItem(key,JSON.stringify(state)),{state,key:SAVE_KEY})
  await page.clock.install()
  await page.goto('/hard-vacuum')
  const start=page.getByRole('button',{name:'Continue expedition',exact:true})
  await expect(start).toBeVisible()
  await expect(page.locator(surface)).toHaveAttribute('width',String(width))
  await pauseSimulation(page)
  await start.press('Enter')
  await page.clock.runFor(64)
  await page.mouse.click(width/2-40*zoom,height/2+GL_DOCK_LABEL_OFFSET*zoom)
  await advanceSimulation(page,1600)
  await expect(page.getByRole('heading',{name:'Haven outfitter'})).toBeVisible()
})

test('fresh flight training uses WebGL and leaves the campaign graphics preference alone',async({page})=>{
  test.skip(!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2',{stencil:true})), 'WebGL2 unavailable')
  await page.addInitScript(()=>{
    const native=WebGL2RenderingContext.prototype.drawArrays
    window.trainingDraws=0
    WebGL2RenderingContext.prototype.drawArrays=function(...args){
      if(window.campaignCanvas && this.canvas!==window.campaignCanvas && this.canvas.dataset.vacuumScene && args[0]===this.TRIANGLES) window.trainingDraws++
      return native.apply(this,args)
    }
  })
  await page.goto('/hard-vacuum')
  await expect(page.locator(surface)).toBeVisible()
  await page.locator(surface).evaluate(canvas=>{window.campaignCanvas=canvas})
  await page.getByRole('button',{name:'Flight training',exact:true}).click()
  await expect(page.locator(surface)).toBeVisible()
  await expect.poll(()=>page.evaluate(()=>window.trainingDraws)).toBeGreaterThan(10)
  await expect(page.locator('canvas[tabindex]')).toBeFocused()
  await page.keyboard.press('w',{delay:150})
  await page.keyboard.press('Escape')
  await page.getByRole('button',{name:'Leave training'}).click()
  await expect(page.locator(surface)).toHaveAttribute('width',String(page.viewportSize().width))
  expect(await page.evaluate(()=>localStorage.getItem('hard-vacuum:renderer'))).toBeNull()
})

test('the Works press and its housing scroll exactly with the back wall',async({page})=>{
  await page.goto('/')
  test.skip(!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2',{stencil:true})), 'WebGL2 unavailable')
  const result=await page.evaluate(async()=>{
    const [{FlightScene},{drawHardVacuumFrame},{createGameSession},{WALL_SCALE}]=await Promise.all([
      import('/src/games/hardVacuum/webgl/scene.ts'),import('/src/games/hardVacuum/render.ts'),
      import('/src/games/hardVacuum/gameSession.ts'),import('/src/games/hardVacuum/webgl/projection.ts'),
    ])
    const scene=new FlightScene(document.createElement('canvas'))
    const gl=scene.canvas.getContext('webgl2')
    const session=createGameSession(undefined,{seed:42})
    session.command({type:'start'})
    const refs=session.refs
    refs.rocksRef.current=[]
    // One pixel per flight unit. Pan by exactly 200 wall pixels at a
    // frozen simulation tick and sample the same section of the press.
    function sample(offset){
      refs.shipRef.current.pos={x:5200-(300-offset)*WALL_SCALE,y:1170+150*WALL_SCALE}
      drawHardVacuumFrame({...refs,scene,gameState:session.mode,nowMs:0,
        expedition:session.expedition,expeditionRuntime:refs.runtimeRef.current,
        mapOpen:false,canvasSizeRef:{current:{width:900,height:620}},RED_ROCK_DETONATION_DELAY:2,
        bots:refs.botsRef.current,shipAppearance:refs.shipAppearanceRef.current,shields:session.expedition.shields})
      // Include the jaws and right-hand support. The survival pod and
      // dotted radiation boundary on the left move with the flight plane.
      const pixels=new Uint8Array(120*120*4)
      gl.readPixels(710-offset,400,120,120,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      return pixels
    }
    const a=sample(0),b=sample(200)
    scene.dispose()
    let copper=0,changed=0
    for(let i=0;i<a.length;i+=4){
      if(a[i]>a[i+2]+15)copper++
      if(Math.abs(a[i]-b[i])>6)changed++
    }
    return {copper,changed}
  })
  expect(result.copper).toBeGreaterThan(150)
  expect(result.changed).toBeLessThan(60)
})

test('overlapping survey footprints reveal the whole route and keep unexplored space hidden',async({page})=>{
  await page.goto('/')
  test.skip(!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2',{stencil:true})), 'WebGL2 unavailable')
  const result=await page.evaluate(async()=>{
    const {FlightScene}=await import('/src/games/hardVacuum/webgl/scene.ts')
    const scene=new FlightScene(document.createElement('canvas'))
    const ctx=scene.pen,gl=scene.canvas.getContext('webgl2')
    scene.beginSurvey(256,128)
    ctx.save()
    ctx.beginPath();ctx.rect(45,0,200,128);ctx.clip()
    ctx.beginPath()
    for(const x of [80,140]){ctx.moveTo(x+56,64);ctx.arc(x,64,56,0,Math.PI*2)}
    ctx.clip()
    ctx.beginPath();ctx.rect(0,0,256,128);ctx.clip()
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,256,128)
    ctx.restore()
    scene.finish()
    const samples=[35,65,110,165,215].map(x=>{
      const pixel=new Uint8Array(4)
      gl.readPixels(x,64,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
      return pixel[0]>128
    })
    scene.dispose()
    return samples
  })
  expect(result).toEqual([false,true,true,true,false])
})

test('a moving battery stays identical in one draw and a sliding doorway reuses GPU storage',async({page})=>{
  await page.goto('/')
  test.skip(!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2',{stencil:true})), 'WebGL2 unavailable')
  const result=await page.evaluate(async()=>{
    const {FlightScene}=await import('/src/games/hardVacuum/webgl/scene.ts')
    const {LOOSE_CELL}=await import('/src/games/hardVacuum/battery.ts')
    const {doorPanels}=await import('/src/games/hardVacuum/doors.ts')
    const canvas=document.createElement('canvas')
    const scene=new FlightScene(canvas),gl=canvas.getContext('webgl2')
    const boundary=[{x:-150,y:-150},{x:150,y:-150},{x:150,y:150},{x:-150,y:150}], islands=[]
    let draws=0,allocations=0
    const draw=gl.drawArrays.bind(gl),allocate=gl.bufferData.bind(gl)
    gl.drawArrays=(...args)=>{draws++;draw(...args)}
    gl.bufferData=(...args)=>{allocations++;allocate(...args)}
    const frame=(progress,x)=>{
      allocations=0
      scene.begin(240,240,{x:0,y:0},1,boundary,islands)
      const ctx=scene.pen
      ctx.translate(120,120)
      scene.beginBackWall()
      scene.drawPanels()
      scene.endBackWall()
      scene.clipBodies(doorPanels({x:-110,y:-24,w:14,h:48},progress))
      draws=0
      scene.model(ctx,{x,y:0},LOOSE_CELL,[.19,.21,.45],0,5,0,-.15)
      scene.finish()
      const pixels=new Uint8Array(240*240*4)
      gl.readPixels(0,0,240,240,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      return {draws,allocations,pixels}
    }
    const cold=frame(.1,0),warm=frame(.2,0),shifted=frame(.3,20)
    let changed=0,lit=0
    warm.pixels.forEach((v,i)=>{
      if(Math.abs(v-cold.pixels[i])>2)changed++
      if(i%4===0&&v>150)lit++
    })
    const error=gl.getError()
    scene.dispose()
    return {cold:cold.draws,warm:warm.draws,allocations:shifted.allocations,changed,lit,error}
  })
  expect(result.error).toBe(0)
  expect(result.lit).toBeGreaterThan(100)
  expect(result.changed).toBeLessThan(20)
  expect(result.cold).toBeGreaterThan(result.warm)
  expect(result.warm).toBe(1)
  expect(result.allocations).toBe(0)
})

test('nested and recycled stencil bits keep their parent and never retain old clips', async ({page}) => {
  await page.goto('/')
  test.skip(!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2',{stencil:true})), 'WebGL2 unavailable')
  const result = await page.evaluate(async () => {
    const {FlightScene} = await import('/src/games/hardVacuum/webgl/scene.ts')
    const canvas = document.createElement('canvas'), scene = new FlightScene(canvas)
    const gl = canvas.getContext('webgl2'), ctx = scene.pen
    let clears = 0
    const clear = gl.clear.bind(gl)
    gl.clear = bits => { clears++; clear(bits) }
    scene.beginSurvey(120,40)
    ctx.save()
    ctx.beginPath();ctx.rect(0,0,120,20);ctx.clip()
    for(let i=0;i<12;i++) {
      ctx.save()
      ctx.beginPath();ctx.rect(i*10,0,6,40);ctx.clip()
      ctx.fillStyle = i%2 ? '#ff0000' : '#00ff00'
      ctx.fillRect(0,0,120,40)
      ctx.restore()
    }
    ctx.restore()
    scene.finish()
    const pixels = new Uint8Array(120*40*4)
    gl.readPixels(0,0,120,40,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    const color = (x,y) => Array.from(pixels.slice(4*(y*120+x),4*(y*120+x)+2))
    const strips = Array.from({length:12},(_,i)=>[color(i*10+3,30),color(i*10+3,10),color(i*10+8,30)])
    scene.dispose()
    return {clears,strips}
  })
  expect(result.clears).toBe(3)
  for(const [i,[top,bottom,gap]] of result.strips.entries()) {
    expect(top).toEqual(i%2 ? [255,0] : [0,255])
    expect(Math.max(...bottom,...gap)).toBeLessThan(15)
  }
})
