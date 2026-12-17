import { test, expect } from './helpers/test.mjs'

const games=[['hard-vacuum','Hard Vacuum'],['bumper-ball','BUMPER BALL'],['no-exit','No Exit'],['final-approach','Final Approach'],['urban-fire','Urban Fire'],['sling-load','Sling Load'],['hello-world',null],['lab','Orientation']]
for(const [path,title]of games) test(`${path}: direct route, rendering and exit`,async({page})=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message))
  for(const prefix of path==='lab'?['']:['', '/games']) {
    await page.goto(`${prefix}/${path}`)
    await expect(page).toHaveURL(new RegExp(`/${path}$`))
    // A fresh save wakes in the facility's first place.
    if(title)await expect(page.getByRole(path==='lab'?'img':'heading',{name:title,exact:true})).toBeVisible()
    else await expect(page.getByRole('button',{name:'Back',exact:true})).toBeVisible()
    await expect(page.locator('canvas:not([aria-hidden="true"])')).toBeVisible()
    await page.evaluate(()=>new Promise(requestAnimationFrame))
    await page.keyboard.press('Escape')
    // L.A.B. opens on its start screen, where Escape continues into the facility's own address. There
    // Escape pauses, and the pause screen leads back to the arcade.
    if(path==='lab'){
      await expect(page).toHaveURL(/\/lab\/facility$/)
      await expect(page.getByRole('img',{name:title,exact:true})).toBeFocused()
      await page.keyboard.press('Escape')
      await page.getByRole('dialog',{name:'Game paused',exact:true}).getByRole('button',{name:'Back to arcade',exact:true}).click()
    }
    await expect(page.getByRole('heading',{name:'Bring a Controller'})).toBeVisible()
    await expect(page.getByRole('button',{name:'L.A.B. Experiments',exact:true})).toBeFocused()
  }
  expect(errors).toEqual([])
})

test('LAB opens at /lab from the selector and retired URLs return to the arcade',async({page})=>{
  await page.goto('/')
  await page.getByRole('button',{name:'L.A.B. Experiments',exact:true}).click()
  await expect(page).toHaveURL(/\/lab$/)
  await expect(page.getByRole('img',{name:'Orientation',exact:true})).toBeVisible()
  for(const path of ['/untitled-jumping-game','/untitled-jumping-game/builder','/games/untitled-jumping-game','/games/lab']) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('heading',{name:'Bring a Controller',exact:true})).toBeVisible()
  }
})

test('the facility is the game: the development-only library returns to /lab, and /lab/facility plays without the start screen',async({page})=>{
  await page.goto('/lab/library')
  await expect(page).toHaveURL(/\/lab$/)
  await expect(page.getByRole('img',{name:'Orientation',exact:true})).toBeVisible()
  await expect(page.getByRole('dialog',{name:'Game start',exact:true})).toBeVisible()
  await expect(page.locator('.jumping-level-card')).toHaveCount(0)
  await page.goto('/lab/facility')
  await expect(page).toHaveURL(/\/lab\/facility$/)
  await expect(page.getByRole('img',{name:'Orientation',exact:true})).toBeFocused({timeout:30000})
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('selector loads no games and navigation restores keyboard focus',async({page})=>{
  const scripts=[];page.on('request',r=>{if(r.resourceType()==='script')scripts.push(r.url())})
  await page.goto('/')
  await expect(page.getByRole('button',{name:'L.A.B. Experiments',exact:true})).toBeFocused()
  expect(scripts.filter(url=>/Game-[^/]+\.js/.test(url))).toEqual([])
  await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowRight');await page.keyboard.press('Enter')
  await expect(page.getByRole('heading',{name:'BUMPER BALL',exact:true})).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('button',{name:'Bumper Ball',exact:true})).toBeFocused()
  await page.goForward()
  await expect(page.getByRole('heading',{name:'BUMPER BALL',exact:true})).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button',{name:'Bumper Ball',exact:true})).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('button',{name:'Urban Fire',exact:true})).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/urban-fire$/)
})

test('a direct Hard Vacuum visit does not request unrelated game implementations',async({page})=>{
  const scripts=[];page.on('request',r=>{if(r.resourceType()==='script')scripts.push(r.url())})
  await page.goto('/hard-vacuum')
  await expect(page.getByRole('heading',{name:'Hard Vacuum',exact:true})).toBeVisible()
  expect(scripts.some(url=>/HardVacuumGame-[^/]+\.js/.test(url))).toBe(true)
  expect(scripts.filter(url=>/(HelloWorld|Kickball|FinalApproach|NoExit|SlingLoad|UrbanFire)Game-[^/]+\.js/.test(url))).toEqual([])
})

test('slow chunk loading is announced and failed chunks have working reload recovery',async({page})=>{
  let release
  const gate=new Promise(resolve=>{release=resolve})
  await page.route('**/assets/HardVacuumGame-*.js',async route=>{await gate;await route.abort('failed')})
  const navigation=page.goto('/hard-vacuum')
  await expect(page.getByRole('status')).toContainText('Loading game')
  await expect(page.getByRole('button',{name:'Back to game selector',exact:true})).toBeFocused()
  release();await navigation
  await expect(page.getByRole('alert')).toContainText('This game could not be loaded')
  await page.unroute('**/assets/HardVacuumGame-*.js')
  await page.getByRole('button',{name:'Reload game',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Hard Vacuum',exact:true})).toBeVisible()
})
