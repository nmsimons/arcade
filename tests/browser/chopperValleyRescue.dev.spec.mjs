import { book } from './helpers/blackwood.mjs'
import { test, expect } from './helpers/test.mjs'
import { advanceFlight, installFlightClock, pauseFlight } from './helpers/chopperValley.mjs'

// Advancing the flight clock still renders the approach to each patient.
test.describe.configure({ timeout: 60_000 })

const slot = 'chopper-valley:blackwood:day:1'
async function practise(page, name) {
  await installFlightClock(page)
  await page.addInitScript((slot) => {
    window.pad = {
      index: 0,
      id: 'Blackwood',
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] })
    localStorage.setItem(slot, 'the regular save')
  }, slot)
  await page.goto('/chopper-valley/blackwood?practice=' + name)
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-pilot', 'walking', { timeout: 15000 })
  await pauseFlight(page)
  const advance = (ms) => advanceFlight(page, ms)
  await advance(370)
  const stick = async (x, y, ms, button = -1) => {
    await page.evaluate(
      ([x, y, button]) => {
        window.pad.axes = [x, y, 0, 0]
        for (const [index, b] of window.pad.buttons.entries()) {
          b.pressed = index === button
          b.value = Number(b.pressed)
        }
      },
      [x, y, button],
    )
    await advance(ms)
  }
  return { stick, hud, read: () => hud.evaluate((canvas) => ({ ...canvas.dataset })) }
}

for (const [name, day, title, person, injury, path] of [
  ['arm', 2, 'The last cast', 'Lucia Solis', 'right arm', [[626, 56], [627.6, 9], [628, -5.2]]],
  ['head', 12, 'A quiet ride', 'Sylvie Marin', 'head', [[-1276, 236], [-1263.7, 245.5]]],
]) {
  test(`${title} shows both jobs, then offers talk and rescue at the patient`, async ({page}, info) => {
    const {stick, hud, read} = await practise(page, name)
    await expect(hud).toHaveAttribute('data-day', String(day))
    await page.keyboard.press('j')
    await advanceFlight(page, 120)
    const order = page.getByRole('button', {name: new RegExp(title)})
    await expect(page.locator('.valley-order')).toHaveCount(2)
    await expect(order).toHaveAttribute('aria-pressed', 'true')
    await expect(order).toContainText(person)
    await expect(order).toContainText(injury)
    await expect(order.locator('.valley-order-route span').last()).toHaveText('Riverside')
    if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({path:info.outputPath(name+'-board.png')})
    await page.keyboard.press('Escape')
    await stick(0,0,390)
    // Aim from the current Follow camera. Release the stick at each
    // bend to let the pilot stop and take the new bearing.
    for (const [x,y] of path) {
      for (let i = 0; i < 6; i++) {
        const {pilotX, pilotY, rotation} = await read()
        const dx = x - Number(pilotX), dy = y - Number(pilotY)
        const gap = Math.hypot(dx,dy)
        if (gap < .29) break
        const angle = Math.atan2(dy,dx) + Number(rotation)
        const [push, pace] = gap > 6 ? [.8,6.68] : [.5,1.59]
        await stick(push*Math.cos(angle),push*Math.sin(angle),Math.max(90,1000*gap/pace-68))
        await stick(0,0,520)
      }
    }
    const tip = page.locator('.chopper-valley-tip')
    const lead = 'Lead ' + person.split(' ')[0] + ' back'
    await expect(page.locator('.valley-task')).toContainText(name === 'arm' ? 'Right arm injury' : 'Head injury')
    await expect(tip).toContainText('X / □  ' + lead)
    await expect(tip).toContainText('RT / R2  Carry ' + person.split(' ')[0])
    await expect(tip).toContainText('D-pad →  Talk')
    if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({path:info.outputPath(name+'-rescue.png')})
    await stick(0,0,220,15)
    await expect(page.getByRole('region', {name:'Talking to '+person})).toBeVisible()
    await stick(0,0,160,1)
    await stick(0,0,200,2)
    await expect(page.locator('.valley-task')).toContainText(person.split(' ')[0]+' found')
    await stick(0,0,240)
    if (name === 'arm') {
      await stick(0,0,180,7)
    } else {
      await page.keyboard.press('g')
      await advanceFlight(page, 180)
    }
    await expect(hud).toHaveAttribute('data-carry','lift')
    await stick(0,0,2900)
    await expect(hud).toHaveAttribute('data-carry','carrying')
    await expect(tip).toContainText('Set ' + person.split(' ')[0] + ' down')
    await stick(0,0,170,0)
    await expect(hud).toHaveAttribute('data-motion','ground')
    if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({path:info.outputPath(name+'-carry.png')})
    await expect(hud).toHaveAttribute('data-jobs', '0')
    expect(await page.evaluate(k => localStorage.getItem(k), slot)).toBe('the regular save')
  })
}

test('RT whistles while A still jumps in the search area and the main save stays untouched', async ({
  page,
}) => {
  const { stick, hud } = await practise(page, 'forest')
  await expect(hud).toHaveAttribute('data-day', '5')
  await stick(0.63, -0.57, 1408)
  await stick(0, 0, 481)
  await expect(page.locator('.chopper-valley-tip')).toContainText('X / □  Whistle')
  await stick(0, 0, 210, 7)
  await expect(page.locator('.valley-task')).toContainText('Listening')
  await stick(0, 0, 1250)
  await expect(page.locator('.valley-task')).toContainText('northeast')
  await stick(0, 0, 160, 0)
  await expect(hud).toHaveAttribute('data-motion', 'air')
  await stick(0, 0, 7050)
  await stick(0, 0, 150, 2)
  await expect(page.locator('.valley-task')).toContainText('Listening')
  expect(await page.evaluate((k) => localStorage.getItem(k), slot)).toBe('the regular save')
})

test('two quieter whistles come from Lou’s side after the pilot stops calling', async ({ page }) => {
  await page.route('**/forest-sound', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<body></body>' }),
  )
  await page.goto('/forest-sound')
  const calls = await page.evaluate(async () => {
    const { flightMix } = await import('/src/games/chopperValley/audio.ts')
    const { practiceSession } = await import('/src/games/chopperValley/autosave.ts')
    const { neutral } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { lastSeen } = await import('/src/games/chopperValley/rescue.ts')
    async function listen(yaw) {
      const session = practiceSession('forest')
      const f = session.flight
      Object.assign(f.pilot, lastSeen, { yaw })
      stand(f.pilot)
      const rate = 24000
      const ctx = new OfflineAudioContext(2, rate * 3, rate)
      const mix = flightMix(ctx)
      for (let i = 0; i < 180; i++) {
        session.tick({ ...neutral(), whistle: i === 20 }, 0)
        mix(f, true, i / 60)
      }
      const buffer = await ctx.startRendering()
      const rms = (channel, t) => {
        const samples = buffer.getChannelData(channel).subarray(t * rate, (t + 0.085) * rate)
        return Math.sqrt(samples.reduce((s, x) => s + x * x, 0) / samples.length)
      }
      return [0.48, 0.97, 1.36, 1.539, 1.73, 2.23].map((t) => [rms(0, t), rms(1, t)])
    }
    return [await listen(-Math.PI / 2), await listen(Math.PI / 2)]
  })
  for (const [side, [own, wait, first, gap, second, quiet]] of calls.entries()) {
    expect(own[0]).toBeGreaterThan(0.01)
    expect(Math.abs(own[0] - own[1])).toBeLessThan(0.001)
    expect(Math.max(...wait, ...gap, ...quiet)).toBeLessThan(0.001)
    for (const reply of [first, second]) {
      expect(reply[1 - side]).toBeGreaterThan(0.002)
      expect(reply[1 - side]).toBeGreaterThan(2 * reply[side])
      expect(reply[1 - side]).toBeLessThan(own[0])
    }
  }
})

test('X opens and closes the rear door while Robin is still on the ledge', async ({ page }) => {
  const { stick, hud, read } = await practise(page, 'cliff')
  const tip = page.locator('.chopper-valley-tip')
  await expect(tip).toContainText('X / □  Open rear door')
  await stick(0, 0, 120, 2)
  await stick(0, 0, 2300)
  await expect(tip).toContainText('X / □  Close rear door')
  const atHandle = await read()
  await stick(0, 0, 120, 2)
  await stick(0, 0, 1500)
  await expect(tip).toContainText('X / □  Open rear door')
  // Keyboard X also selects the slider here, even within reach of
  // the cockpit. A held key should operate the latch only once.
  await page.keyboard.down('x')
  await advanceFlight(page, 240)
  await page.keyboard.down('x')
  await advanceFlight(page, 900)
  await page.keyboard.up('x')
  await expect(tip).toContainText('Close rear door')
  await page.keyboard.press('x')
  await advanceFlight(page, 1050)
  await expect(tip).toContainText('Open rear door')
  await expect(hud).toHaveAttribute('data-pilot', 'walking')
  // Follow rotates as the pilot turns to face the latch. Walk clear of the skid.
  const rotation = Number((await read()).rotation)
  await stick(.7 * Math.cos(rotation), .7 * Math.sin(rotation), 590)
  expect(Number((await read()).pilotX)).toBeGreaterThan(Number(atHandle.pilotX) + .5)
  expect(await page.evaluate((k) => localStorage.getItem(k), slot)).toBe('the regular save')
})

test('at Robin’s ledge A jumps, X rigs the rescue and the stick brakes both lines', async ({
  page,
}) => {
  test.setTimeout(90_000)
  const { stick, hud, read } = await practise(page, 'cliff')
  await expect(hud).toHaveAttribute('data-day', '10')
  await stick(0, -0.78, 1140)
  await stick(0, 0, 400)
  await stick(-0.67, 0, 678)
  await stick(0, 0, 250)
  expect(Math.abs(Number((await read()).pilotX) - 990)).toBeLessThan(1)
  await stick(0, -0.78, 878, 0)
  // Hold up to the first mantle. The time spent moving between holds
  // depends on where the pilot caught the crack.
  await stick(0, -0.98, 4800)
  for (let i = 0; i < 16; i++) {
    const { motion, pilotZ } = await read()
    if (motion === 'mantle' || Number(pilotZ) >= 16.98) break
    await stick(0, -0.98, 360)
  }
  await stick(0, 0, 1240)
  await expect(hud).toHaveAttribute('data-motion', 'ground')
  expect(Number((await read()).pilotZ)).toBeCloseTo(17, 1)
  await expect(page.locator('.chopper-valley-tip')).toContainText('X / □  Rig ropes')
  await stick(0, 0, 139, 0)
  await expect(hud).toHaveAttribute('data-motion', 'air')
  await stick(0, 0, 1200)
  await expect(page.locator('.chopper-valley-tip')).toContainText('Rig ropes')
  await stick(0, 0, 139, 2)
  await expect(hud).toHaveAttribute('data-chart', 'local')
  await stick(0, 0, 3600)
  await expect(hud).toHaveAttribute('data-motion', 'abseil')
  await stick(0, 0.8, 1400)
  await stick(0, 0, 410)
  const height = Number((await read()).pilotZ)
  expect(height).toBeGreaterThan(6)
  expect(height).toBeLessThan(13)
  await expect(page.locator('.chopper-valley-tip')).toContainText(/Release to hold · \d+ m to go/)
  await stick(0, 0, 1000)
  expect(Number((await read()).pilotZ)).toBeCloseTo(height, 1)
  await stick(0, 1, 3400)
  await stick(0, 0, 260)
  await expect(hud).toHaveAttribute('data-motion', 'ground')
  expect(Number((await read()).pilotZ)).toBeCloseTo(5, 1)
  expect(await page.evaluate((k) => localStorage.getItem(k), slot)).toBe('the regular save')
})

test('X invites Doug into the pickup and leaves the working save alone', async ({ page }) => {
  const { stick, hud } = await practise(page, 'pickup')
  await expect(hud).toHaveAttribute('data-day', '2')
  await expect(page.locator('.chopper-valley-tip')).toContainText('X / □  Invite into pickup')
  await stick(0, 0, 180, 0)
  await expect(hud).toHaveAttribute('data-motion', 'air')
  await stick(0, 0, 1120)
  await stick(0, 0, 180, 2)
  await stick(0, 0, 11500)
  await expect(page.locator('.valley-task')).toContainText('Doug is in the pickup')
  await expect(hud).toHaveAttribute('data-cash', '42000')
  expect(await page.evaluate(key => localStorage.getItem(key), slot)).toBe('the regular save')
})

test('X opens the bedside ledger and A never turns in', async ({page}) => {
  const {stick, hud} = await practise(page, 'canyon')
  const ledger = page.getByRole('dialog', {name:'Turn in'})
  await stick(0,0,310,0)
  await expect(ledger).toHaveCount(0)
  await stick(0,0,115)
  await stick(0,0,310,2)
  await expect(ledger).toBeVisible()
  await stick(0,0,145)
  await stick(0,0,155,1)
  await expect(ledger).toHaveCount(0)
  await expect(hud).toHaveAttribute('data-day','7')
})

test('Doug can tell a story before boarding without taking over X or A', async ({page}, info) => {
  const {stick, hud} = await practise(page, 'pickup')
  const tip = page.locator('.chopper-valley-tip')
  const talk = page.getByRole('region', {name:'Talking to Doug North'})
  await expect(tip).toContainText('D-pad →  Talk')
  await stick(0,0,430,15)
  const scene = book.scenes[book.missions.crag.before]
  const topic = scene.choices.at(-1)
  await expect(talk).toContainText(scene.opening)
  if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({path:info.outputPath('doug.png')})
  await stick(0,0,83)
  await stick(0,0,340,14)
  await expect(talk.locator('[aria-current=true]')).toContainText(topic.prompt)
  await stick(0,0,710,2)
  await expect(talk).toContainText(topic.answer)
  if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({path:info.outputPath('story.png')})
  await stick(0,0,310,1)
  await expect(talk).toHaveCount(0)
  await expect(tip).toContainText('Invite into pickup')
  await stick(0,0,90)
  await stick(0,0,145,15)
  await expect(talk).toContainText(topic.recall)
  await stick(0,0,153,0)
  await expect(hud).toHaveAttribute('data-motion','air')
  await expect(talk).toHaveCount(0)
  await stick(0,0,1320)
  await expect(tip).toContainText('Invite into pickup')
})
