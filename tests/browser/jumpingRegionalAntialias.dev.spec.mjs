import { test, expect } from './helpers/test.mjs'

for (const software of [false,true]) test(`${software ? 'readback canvas' : 'default canvas'}: regional fade follows its curve without bands, and stays put as the camera moves`, async ({page},info) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async software => {
    const { blankTrial } = await import('/src/games/jumping/level.ts')
    const { createPreviewRun } = await import('/src/games/jumping/challenge.ts')
    const { EnvironmentLighting, portalExposure, environmentBufferBytes } = await import('/src/games/jumping/environmentLighting.ts')
    const level = { ...blankTrial(), version: 2, width: 1800, height: 1200, floor: 1200,
      platforms: [{x:0,y:0,w:250,h:1200},{x:1550,y:0,w:250,h:1200}],
      entrance:{x:500,y:1200},goal:{x:1400,y:1200},
      environment:{kind:'interior',lighting:'regions',baseLighting:'day',walls:[{kind:'cave',x:0,y:300,w:1800,h:900}]},
      lighting:{nightMode:true,ambient:0,lights:[]} }
    const run=createPreviewRun(level),light=new EnvironmentLighting(),original=JSON.stringify(run.level)
    const view={x:300,y:280,zoom:1.5,width:1000,height:800}
    const before=light.render(run,view,software),image=before.ambient.ctx.getImageData(0,0,1000,800)
    const sample=(pixels,x,y,v=view)=>pixels[(Math.round((y-v.y)*v.zoom)*v.width+Math.round((x-v.x)*v.zoom))*4]
    const rows=[]
    for(const y of [360,420,480,540,600]){
      const values=Array.from({length:220},(_,i)=>sample(image.data,700+i/view.zoom,y))
      let equal=0;for(let i=1;i<values.length;i++)if(values[i]===values[i-1])equal++
      rows.push({y,mean:values.reduce((a,b)=>a+b,0)/values.length,expected:portalExposure(y-298)*255,equal:equal/(values.length-1),range:Math.max(...values)-Math.min(...values)})
    }
    const retained=light.fields.ambient.canvas,origin=[light.air.ox,light.air.oy]
    const moved={...view,x:view.x+8/view.zoom,y:view.y+6/view.zoom},movedImage=light.render(run,moved,software).ambient.ctx.getImageData(0,0,1000,800)
    let max=0,total=0,count=0
    for(let y=400;y<=600;y+=2)for(let x=700;x<820;x+=2){const d=Math.abs(sample(image.data,x,y)-sample(movedImage.data,x,y,moved));max=Math.max(max,d);total+=d;count++}
    // A small pan crops the same field: it neither repaints nor moves it.
    const sameAir=light.fields.ambient.canvas===retained&&light.air.ox===origin[0]&&light.air.oy===origin[1]
    const unchanged=JSON.stringify(run.level)===original
    const sheet=document.createElement('canvas');sheet.width=1000;sheet.height=800;sheet.getContext('2d').putImageData(image,0,0)
    document.body.replaceChildren(sheet);document.body.style.margin='0'
    const bytes=environmentBufferBytes(view)
    light.release()
    return{rows,pan:{max,mean:total/count},sameAir,unchanged,bytes,released:retained.width===0&&retained.height===0}
  },software)
  for(const row of result.rows){
    // The fade's mean follows the analytic curve, and a row of constant exposure varies by a grey value or two.
    expect(Math.abs(row.mean-row.expected),JSON.stringify(result)).toBeLessThan(2)
    expect(row.range,JSON.stringify(result)).toBeLessThanOrEqual(3)
  }
  // Drawn at the view's resolution, the browser dithers the gradient: rows of one exposure are not one flat band.
  expect(result.rows.filter(r=>r.equal<.8).length,JSON.stringify(result)).toBeGreaterThanOrEqual(3)
  expect(result.pan.max,JSON.stringify(result)).toBeLessThanOrEqual(2)
  expect(result.pan.mean,JSON.stringify(result)).toBeLessThan(.2)
  expect(result.sameAir).toBe(true);expect(result.unchanged).toBe(true);expect(result.released).toBe(true)
  expect(result.bytes).toBeLessThan(64*1024*1024)
  await info.attach('regional-fade-metrics',{body:JSON.stringify(result,null,2),contentType:'application/json'})
  await page.locator('canvas:not(.jumping-webgl-canvas)').screenshot({path:info.outputPath(`regional-fade-${software?'software':'hardware'}.png`)})
})

test('cave daylight casts sharp shadows, and a pan repaints only the strip it uncovers', async ({page}) => {
  // Cave daylight's shadows were soft, from sixteen samples across each opening, in a small field stretched to the
  // screen. They are now one sharp shadow from each opening's middle, as sharp as a lamp's, in a field kept at the
  // light field's resolution that scrolls with the camera (December 4, 2026).
  await page.goto('/lab/library')
  const result = await page.evaluate(async () => {
    const { blankTrial } = await import('/src/games/jumping/level.ts')
    const { createPreviewRun } = await import('/src/games/jumping/challenge.ts')
    const { EnvironmentLighting } = await import('/src/games/jumping/environmentLighting.ts')
    // An 80-unit opening in the ceiling (one piece, lit from 1200,298) over a dark room, and a pillar beside its light.
    const level = { ...blankTrial(), version: 2, width: 2400, height: 1200, floor: 1200,
      platforms: [{x:0,y:0,w:1160,h:300},{x:1240,y:0,w:1160,h:300},{x:1240,y:400,w:40,h:800}],
      entrance:{x:300,y:1200},goal:{x:2100,y:1200},
      environment:{kind:'interior',lighting:'regions',baseLighting:'day',walls:[{kind:'cave',x:0,y:300,w:2400,h:900}]},
      lighting:{nightMode:true,ambient:0,lights:[]} }
    const run=createPreviewRun(level),light=new EnvironmentLighting()
    const view={x:1100,y:300,zoom:2,width:1200,height:800}
    const pixels=light.render(run,view).ambient.ctx.getImageData(0,0,view.width,view.height).data
    // Across the pillar's shadow edge, the ray from the opening's middle past its top right corner (1280,400).
    const y=440,edge=1280+80*(y-400)/102,row=Math.round((y-view.y)*view.zoom),across=[]
    for(let x=edge-12;x<=edge+12;x+=.5)across.push(pixels[(row*view.width+Math.round((x-view.x)*view.zoom))*4])
    const lit=Math.max(...across),dark=Math.min(...across),between=across.filter(v=>v>dark+(lit-dark)*.1&&v<lit-(lit-dark)*.1).length
    // Count each opening's paint: within the field's margin nothing repaints; past it, only the strip uncovered.
    const field=light.fields.ambient.ctx
    let painted=0
    // Each painted area starts as plain night ambient, filled in pixels: count those fills' area.
    const fill=field.fillRect;field.fillRect=function(...args){
      if(this.fillStyle==='#595959'&&this.globalCompositeOperation==='source-over'&&this.getTransform().isIdentity)painted+=args[2]*args[3]
      return fill.apply(this,args)}
    for(let i=1;i<=10;i++)light.render(run,{...view,x:view.x+i*1.5})
    const within=painted
    painted=0
    for(let i=1;i<=10;i++)light.render(run,{...view,x:view.x+15+i*8})
    const scrolled=painted,full=light.fields.ambient.canvas.width*light.fields.ambient.canvas.height
    light.release()
    return {lit,dark,between,within,scrolled,full}
  })
  expect(result.lit-result.dark,JSON.stringify(result)).toBeGreaterThan(60)
  // Two pixels of antialiasing at most, at two pixels a world unit, where sixteen samples left a broad penumbra.
  expect(result.between,JSON.stringify(result)).toBeLessThanOrEqual(4)
  expect(result.within,JSON.stringify(result)).toBe(0)
  expect(result.scrolled,JSON.stringify(result)).toBeGreaterThan(0)
  expect(result.scrolled,JSON.stringify(result)).toBeLessThan(result.full/4)
})
