import { readFile } from 'node:fs/promises'
import { test, expect } from './helpers/test.mjs'
import { SAVE_KEY } from '../../src/games/hardVacuum/expedition.ts'
import { decode, diagnose } from '../../src/games/hardVacuum/studio/document.ts'

const button = (page,name) => page.getByRole('button',{name,exact:true})
const frame = page => page.frameLocator('iframe[title="Station flight test"]')

test('edit a campaign room, launch there in WebGL and return without touching the expedition',async({page})=>{
  await page.goto('/hard-vacuum')
  await button(page,'Station Studio').click()
  await expect(button(page,'Checks passed')).toBeVisible()
  await page.evaluate(key=>localStorage.setItem(key,'preserve me'),SAVE_KEY)
  await button(page,'The Breach').click()
  await page.getByLabel('Room name').fill('Dry dock')
  await button(page,'Test from this room').click()
  await expect(frame(page).locator('.hud-room')).toHaveText(/Dry dock/i)
  await expect(frame(page).locator('canvas[data-vacuum-scene]')).toBeVisible()
  await page.keyboard.down('w')
  await expect(frame(page).locator('.hud-motion strong')).toHaveText(/^[1-9]/)
  await page.keyboard.up('w')
  await button(page,'Return to Studio').click()
  expect(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY)).toBe('preserve me')
  await expect(page.getByLabel('Room name')).toHaveValue('Dry dock')
  await page.keyboard.press('Control+z')
  await expect(page.getByLabel('Room name')).toHaveValue('The Breach')
  await page.keyboard.press('Control+Shift+z')
  await page.reload()
  await expect(button(page,'Dry dock')).toBeVisible()
})

test('create and fly a powered two-room draft, export it and reopen the file', async({page})=>{
  await page.addInitScript(()=>{
    for(const key of ['showSaveFilePicker','showOpenFilePicker'])Object.defineProperty(window,key,{value:undefined})
  })
  await page.goto('/hard-vacuum?studio')
  await button(page,'Orison').click()
  await button(page,'New station').click()
  const box=await page.locator('.ss-map').boundingBox()
  const click=(dx,dy=0)=>page.mouse.click(box.x+box.width/2+dx,box.y+box.height/2+dy)
  await click(-160)
  await page.keyboard.press('r')
  await click(160)
  await button(page,'Test flight').click()
  await expect(page.getByText(/Connect the detached rooms/)).toBeVisible()
  await page.keyboard.press('t')
  await click(-160)
  await click(160)
  await expect(page.getByLabel('Radiation conduits')).not.toBeChecked()
  await button(page,'Receiver').click()
  await click(-185,22)
  await button(page,'Door').click()
  await click(0)
  await page.getByLabel('Power feed').selectOption('bus-1')
  await expect(button(page,'Checks passed')).toBeVisible()
  await page.getByLabel('Test conditions').selectOption('powered')
  await button(page,'Test flight').click()
  await expect(frame(page).locator('.hud-room')).toHaveText(/Room 1/i)
  await button(page,'Return to Studio').click()
  const downloading=page.waitForEvent('download')
  await button(page,'Save file').click()
  const path=await (await downloading).path()
  const draft=decode(await readFile(path,'utf8'))
  expect(diagnose(draft)).toEqual([])
  expect(draft.circuits[0].gates).toEqual([draft.gates[0].id])
  await button(page,'Untitled station').click()
  await button(page,'Orison · Original campaign').click()
  await button(page,'Orison').first().click()
  await page.locator('input[type=file]').setInputFiles(path)
  await expect(page.locator('.ss-project')).toHaveText('Untitled station')
  await expect(button(page,'Room 2')).toBeVisible()
})

test('refuse to overwrite an external change and keep the open draft intact',async({page})=>{
  await page.addInitScript(()=>{
    window.stationText=''
    const file={
      name:'Layout.station.json',
      getFile:async()=>new File([window.stationText],'Layout.station.json'),
      createWritable:async()=>({
        write:async text=>{window.stationText=text},
        close:async()=>{},
      }),
    }
    Object.defineProperty(window,'showSaveFilePicker',{value:async()=>file})
    Object.defineProperty(window,'showOpenFilePicker',{value:async()=>[file]})
  })
  await page.goto('/hard-vacuum?studio')
  await button(page,'Save file').click()
  await expect(page.getByRole('status')).toContainText('Saved Layout')
  await page.getByLabel('Station name').fill('Draft')
  await page.evaluate(()=>{window.stationText='an external change'})
  await button(page,'Save file').click()
  await expect(page.getByRole('status')).toContainText('changed on disk')
  expect(await page.evaluate(()=>window.stationText)).toBe('an external change')
  await button(page,'Draft').click()
  await button(page,'Open file…').click()
  await expect(page.getByRole('status')).toContainText(/JSON|Unexpected token/i)
  await expect(page.getByLabel('Station name')).toHaveValue('Draft')
})
