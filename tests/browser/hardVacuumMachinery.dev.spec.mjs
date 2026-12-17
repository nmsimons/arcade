import { test, expect } from './helpers/test.mjs'

test('each receiver wakes a visible mechanism and idle decks stay still', async ({page})=>{
  await page.goto('/')
  const changes = await page.evaluate(async()=>{
    const [{drawDeckMachinery},{freshRuntime,newExpedition,SOCKETS,powerReceiver}] = await Promise.all([
      import('/src/games/hardVacuum/machineryRender.ts'),import('/src/games/hardVacuum/expedition.ts'),
    ])
    const canvas = document.createElement('canvas')
    canvas.width=600; canvas.height=400
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    return [...SOCKETS,{id:'haven',pos:{x:8000,y:3560}}].map(({id,pos})=>{
      const state=newExpedition(), rt=freshRuntime()
      const view={x:pos.x-600,y:pos.y-400,w:1200,h:800}
      ctx.setTransform(.5,0,0,.5,-view.x*.5,-view.y*.5)
      const capture=time=>{
        rt.elapsed=time
        ctx.clearRect(view.x,view.y,view.w,view.h)
        drawDeckMachinery(ctx,state,rt,view)
        return ctx.getImageData(0,0,600,400).data
      }
      const pixels=(a,b)=>{
        let changed=0
        for(let i=3; i<a.length; i+=4) if(Math.abs(a[i]-b[i])>5) changed++
        return changed
      }
      const cold=capture(0), idle=pixels(cold,capture(3))
      if (id==='haven') state.campaign.havenActivated=true
      else powerReceiver(state,id,id)
      rt.motorStarts={[id]:3}
      const start=pixels(cold,capture(3)), active=capture(5)
      return {id,idle,start,lit:pixels(cold,active),moving:pixels(active,capture(5.6))}
    })
  })
  for (const result of changes) {
    expect(result.idle,result.id).toBe(0)
    expect(result.start,result.id).toBe(0)
    expect(result.lit,result.id).toBeGreaterThan(50)
    expect(result.moving,result.id).toBeGreaterThan(40)
  }
})

test('held ship poses reuse the native-resolution hull and invalidate on bank and zoom', async ({page})=>{
  await page.goto('/')
  const frames = await page.evaluate(async()=>{
    const {drawPlayerShip,freshShipAppearance}=await import('/src/games/hardVacuum/shipRender.ts')
    const canvas=document.createElement('canvas')
    canvas.width=201; canvas.height=199
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    const ship={pos:{x:0,y:0},angle:-.3,radius:15}
    const appearance=freshShipAppearance()
    const frame=(zoom,bank)=>{
      ctx.resetTransform()
      ctx.clearRect(0,0,201,199)
      ctx.translate(100.5,99.5); ctx.scale(zoom,zoom)
      drawPlayerShip(ctx,ship,{...appearance,bank},{time:1,shields:0,maxShields:0,hitAge:Infinity,rechargeAge:Infinity,laser:false})
      return ctx.getImageData(0,0,201,199).data
    }
    const delta=(a,b)=>a.reduce((d,v,i)=>d+Math.abs(v-b[i]),0)
    const fresh=frame(1,0), held=frame(1,0), repeat=frame(1,0), banked=frame(1,1), heldBank=frame(1,1), zoom=frame(2,1)
    return {rest:delta(fresh,held),repeat:delta(held,repeat),bank:delta(held,banked),heldBank:delta(banked,heldBank),zoom:delta(heldBank,zoom)}
  })
  expect(frames.repeat).toBe(0)
  expect(frames.bank).toBeGreaterThan(1000)
  expect(frames.zoom).toBeGreaterThan(1000)
  expect(frames.rest).toBeLessThan(frames.bank)
  expect(frames.heldBank).toBeLessThan(frames.bank)
})

test('both flight renderers leave the deck visible around the installed battery and tapered contacts',async({page})=>{
  await page.goto('/')
  const samples=await page.evaluate(async()=>{
    const [{createGameSession},{drawHardVacuumFrame},{freshExpedition,SOCKETS,powerReceiver},{FlightScene}]=await Promise.all([
      import('/src/games/hardVacuum/gameSession.ts'),import('/src/games/hardVacuum/render.ts'),
      import('/src/games/hardVacuum/expedition.ts'),import('/src/games/hardVacuum/webgl/scene.ts'),
    ])
    const state=freshExpedition(),socket=SOCKETS.find(s=>s.id==='breach-power')
    powerReceiver(state,socket.id,socket.id)
    state.position={x:socket.pos.x,y:socket.pos.y+120}
    const session=createGameSession(state,{seed:42}),refs=session.refs
    session.command({type:'start'})
    refs.shipRef.current.pos={...state.position}
    const ctx=document.createElement('canvas').getContext('2d')
    const width=ctx.canvas.width=900,height=ctx.canvas.height=620
    const surface=document.createElement('canvas')
    const gl=surface.getContext('webgl2',{stencil:true})
    const results=[]
    for(const scene of [undefined,...(gl?[new FlightScene(surface)]:[])]){
      drawHardVacuumFrame({...refs,ctx,scene,gameState:session.mode,nowMs:1000,expedition:session.expedition,
        expeditionRuntime:refs.runtimeRef.current,mapOpen:false,canvasSizeRef:{current:{width,height}},
        RED_ROCK_DETONATION_DELAY:2,bots:refs.botsRef.current,shipAppearance:refs.shipAppearanceRef.current,shields:0})
      const pixels=new Uint8Array(160*52*4)
      if(scene)gl.readPixels(width/2-80,height/2+120-26,160,52,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      else pixels.set(ctx.getImageData(width/2-80,height/2-120-26,160,52).data)
      let black=0,copper=0
      for(let i=0;i<pixels.length;i+=4){
        const r=pixels[i],g=pixels[i+1],b=pixels[i+2]
        if(r===3 && g===7 && b===6)black++
        if(r>110 && r>g*1.25 && g>b*1.3)copper++
      }
      results.push({black,copper})
      scene?.dispose()
    }
    return results
  })
  for(const {black,copper} of samples){
    expect(black).toBeLessThan(8)
    expect(copper).toBeGreaterThan(30)
  }
})
