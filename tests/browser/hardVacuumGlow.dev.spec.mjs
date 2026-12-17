import { test, expect } from './helpers/test.mjs'

async function capture(page, setting) {
  await page.goto('/?glow='+setting)
  return page.evaluate(async()=>{
    const [{drawPowerCell,drawExpeditionObject},{drawPlayerShip,freshShipAppearance},{drawStationBotModel},{freshBots},
      {freshExpedition},{drawRadiationShield},{drawHaven},{drawTeleporter},{drawHardVacuumFrame},{createGameSession}] = await Promise.all(
      ['objectModels','shipRender','stationBotModels','stationBots','expedition','radiationRender','havenRender','teleportRender','render','gameSession']
        .map(name=>import('/src/games/hardVacuum/'+name+'.ts')))
    const state=freshExpedition(), bot=freshBots(state).units[0]
    const session=createGameSession(state,{seed:42,cosmeticRandom:()=>.23})
    session.command({type:'start'})
    const refs=session.refs, pos=refs.shipRef.current.pos
    const metrics = []
    for (const scale of [1,2]) {
      const canvas=document.createElement('canvas')
      canvas.width=800*scale; canvas.height=480*scale
      const ctx=canvas.getContext('2d')
      let shadows=0
      for (const method of ['stroke','fill']) {
        const native=ctx[method].bind(ctx)
        ctx[method]=(...args)=>{ if(ctx.shadowBlur>0)shadows++; native(...args) }
      }
      ctx.fillStyle='#081211'; ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.scale(scale,scale)
      const ship={pos:{x:400,y:240},radius:15,angle:.4}
      drawPlayerShip(ctx,ship,{...freshShipAppearance(),bank:.55,thrust:.97},{time:1.42,shields:2,maxShields:2,hitAge:100,rechargeAge:Infinity,recharging:true,rechargeProgress:.7,laser:false})
      drawRadiationShield(ctx,ship,{intensity:1,pulse:.96,draining:true,source:{pos:{x:0,y:40}}},1)
      drawHaven(ctx,{pos:{x:150,y:233},angle:.5,deployment:1},.7,0,0,12)
      drawTeleporter(ctx,{...state,teleporterInstalled:true,campaign:{...state.campaign,haven:{x:150,y:233}}},{elapsed:1.08,teleport:{time:.45,from:{x:80,y:55}}})
      for (const [i,light] of [0,.3,1].entries()) {
        const x=365+145*i
        drawPowerCell(ctx,{x,y:77},[.7,.4,.2],light)
        drawStationBotModel(ctx,{...bot,pos:{x,y:398},angle:.3,vel:{x:130,y:80},flash:light,phase:'watch',anchored:false},2)
      }
      drawExpeditionObject(ctx,'emitter',{x:560,y:240},{active:true,time:.7})
      drawExpeditionObject(ctx,'pod',{x:700,y:240},{active:true,time:.7})
      metrics.push({image:canvas.toDataURL(),shadows})
    }

    const canvas=document.createElement('canvas')
    canvas.width=960; canvas.height=640
    const ctx=canvas.getContext('2d')
    refs.rocksRef.current = ['blue','red','red'].map((kind,i)=>{
      const rock=session.createRock(pos.x-155+i*120,pos.y+190,24,{x:0,y:0},kind)
      if (i===2) rock.redFuseS=1.5
      return rock
    })
    const now=Date.now
    try {
      Date.now=()=>1234567890123
      drawHardVacuumFrame({...refs,ctx,gameState:session.mode,nowMs:1000,expedition:session.expedition,
        expeditionRuntime:refs.runtimeRef.current,mapOpen:false,canvasSizeRef:{current:{width:960,height:640}},
        RED_ROCK_DETONATION_DELAY:2,bots:refs.botsRef.current,shipAppearance:refs.shipAppearanceRef.current,shields:0})
      metrics.push({image:canvas.toDataURL()})
    } finally { Date.now=now }
    return metrics
  })
}

test('vector lighting cuts blur passes and preserves the local glow around each moving subject', async ({page})=>{
  const shadow=await capture(page,'shadow')
  const vector=await capture(page,'vector')
  for (const [i,actual] of vector.entries()) {
    const expected=shadow[i]
    if (expected.shadows!==undefined) {
      expect(expected.shadows).toBeGreaterThan(30)
      expect(actual.shadows).toBeLessThan(expected.shadows*.15)
    }
    const worst=await page.evaluate(async urls=>{
      const [a,b]=await Promise.all(urls.map(async url=>{
        const img=new Image()
        img.src=url; await img.decode()
        const c=document.createElement('canvas')
        c.width=img.width; c.height=img.height
        const ctx=c.getContext('2d')
        ctx.drawImage(img,0,0)
        return ctx.getImageData(0,0,c.width,c.height)
      }))
      let max=0
      for (let y=0;y<a.height;y+=32) for(let x=0;x<a.width;x+=32) {
        let total=0
        for(let v=y;v<y+32;v++)for(let u=x;u<x+32;u++) {
          const k=4*(v*a.width+u)
          for(let j=k;j<k+3;j++) total+=Math.abs(a.data[j]-b.data[j])
        }
        max=Math.max(max,total/(32*32*3))
      }
      return max
    },[expected.image,actual.image])
    // Allow for browser-specific blur kernels. Use 4/255 for manual review.
    expect(worst,'32px region in view '+i).toBeLessThan(8)
  }
})
