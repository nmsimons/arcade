import { test, expect } from './helpers/test.mjs'
import { advanceFlight, installFlightClock, installFlightPad, pauseFlight, simulateFlight, startTurbine } from './helpers/chopperValley.mjs'
import { saveKey, summerSession } from '../../src/games/chopperValley/autosave.ts'
import { checkJobs, jobSites, order, selectJob, waitHere } from '../../src/games/chopperValley/jobs.ts'
import { leaveErrand } from '../../src/games/chopperValley/passenger.ts'
import { handleMark, slider } from '../../src/games/chopperValley/boarding.ts'
import { beginScene } from '../../src/games/chopperValley/exchanges.ts'
import { summerPlan } from '../../src/games/chopperValley/summerSchedule.ts'
import { arrivalMorning, summerMorning } from '../../src/games/chopperValley/workingDay.ts'
import { hoverLever, neutral } from '../../src/games/chopperValley/flight.ts'
import { engine } from '../../src/games/chopperValley/engine.ts'
import { escortInside, onDuty, treatmentCot } from '../../src/games/chopperValley/admission.ts'
import { riverside } from '../../src/games/chopperValley/district.ts'
import { worldPoint } from '../../src/games/chopperValley/buildings/axes.ts'
import { stand } from '../../src/games/chopperValley/footwork.ts'
import dialogue from '../../src/games/chopperValley/dialogue.json' with { type: 'json' }

test.describe.configure({ timeout: 60_000 })
async function checkReply(page) {
  const prompt = page.locator('.chopper-valley-prompt .valley-reply')
  await expect(prompt).toContainText('Reply')
  const { width, height } = page.viewportSize()
  const box = await page.locator('.chopper-valley-tip').boundingBox()
  expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(2)
  expect(box.y).toBeGreaterThan(height / 2)
  expect(box.y + box.height).toBeLessThan(height)
  const words = await page.locator('.valley-dialogue').boundingBox()
  expect(words.y + words.height).toBeLessThanOrEqual(box.y)
}

async function start(page) {
  await page.setViewportSize({ width: 900, height: 560 })
  await installFlightClock(page, { deferFirstDraw: true })
  await page.goto('/chopper-valley/blackwood')
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-day', /[1-5]/, { timeout: 20000 })
  await pauseFlight(page)
  return hud
}

async function resume(page, morning, setup) {
  let data = JSON.stringify({ morning })
  const s = summerSession({ getItem: () => data, setItem: (_, value) => { data = value } })
  setup(s.flight, s)
  s.save()
  await page.addInitScript(([key, value]) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, value)
  }, [saveKey, data])
  return start(page)
}

async function pad(page, down, time) {
  await page.evaluate(down => {
    window.testPad.buttons[2] = { pressed: down, value: Number(down) }
  }, down)
  await simulateFlight(page, time)
}

test('the first radio reply takes a fresh X tap and holding the map stays silent', async ({ page }, info) => {
  await installFlightPad(page)
  const hud = await start(page)
  await simulateFlight(page, 2600)
  await page.keyboard.down('w')
  await advanceFlight(page, 5000)
  await page.keyboard.up('w')
  const line = page.locator('.valley-task .valley-dialogue')
  await expect(line).toContainText(dialogue.arrival.welcome.replace('{pilot}', 'Jason'))
  await checkReply(page)
  await page.screenshot({ path: info.outputPath('tunnel.png') })
  await pad(page, true, 420)
  await expect(hud).toHaveAttribute('data-chart', 'valley')
  await pad(page, false, 150)
  await expect(page.locator('.chopper-valley-prompt .valley-reply')).toContainText('Tap X / □')
  await pad(page, true, 96)
  await expect(line).toContainText('Kit · ')
  await pad(page, false, 120)
  await expect(page.locator('.chopper-valley-tip .valley-dialogue')).toHaveText('Jason · ' + dialogue.firstLook.how)
  await expect(page.locator('.valley-reply')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('jason-driving.png') })
  if (await hud.getAttribute('data-speech')) await expect(hud).toHaveAttribute('data-speech', 'jason · ' + dialogue.firstLook.how)
  await advanceFlight(page, 3600)
  await expect(line).toContainText(dialogue.firstLook.wool)
})

test('Kit stays in the upper left during takeoff and a pilot can fly on without answering', async ({ page }, info) => {
  const hud = await resume(page, { ...arrivalMorning(7), arriving: 'flight' }, f => {
    const kit = f.staff.splice(f.staff.findIndex(a => a.profile.id === 'kit'), 1)[0]
    leaveErrand(f, kit)
    f.riders.push({ person: kit, mode: 'riding', path: [], side: -1, seat: 1, clock: 0, ground: 0, wait: 0 })
    Object.assign(f.pilot, { mode: 'seated', focus: 0, x: f.x, y: f.y, z: f.z })
    f.rooms.resume(f, 0)
  })
  await advanceFlight(page, 350)
  await startTurbine(page)
  await page.keyboard.down('w')
  await advanceFlight(page, 1900)
  await page.keyboard.up('w')
  await expect(hud).toHaveAttribute('data-flight', 'flying')
  const line = page.locator('.valley-task .valley-dialogue')
  await expect(line).toContainText(dialogue.firstLook.six)
  await expect(page.locator('.valley-subtitles')).toHaveCount(0)
  const box = await line.boundingBox()
  expect(box.x).toBeLessThan(100)
  expect(box.y).toBeLessThan(280)
  await checkReply(page)
  await page.screenshot({ path: info.outputPath('kit-in-flight.png') })
  await simulateFlight(page, 7200)
  await expect(line).toHaveCount(0)
  await expect(hud).toHaveAttribute('data-flight', 'flying')
})

test('Lucia’s hospital handoff goes straight into her question without a second greeting', async ({ page }, info) => {
  const morning = summerMorning(7)
  morning.number = 2
  delete morning.season.plan
  const hud = await resume(page, morning, (f, s) => {
    f.time = 25
    const i = f.day.jobs.findIndex(j => j.id === 'pier')
    const job = f.day.jobs[i]
    job.offer = 'radio'
    selectJob(f, i)
    const r = job.rescue
    onDuty(f, r, true)
    job.aboard = true
    job.transport = 'helicopter'
    r.stage = 'treated'
    const { x, y, z, yaw } = treatmentCot
    r.admission = { x, y, carried: true }
    const lucia = f.staff.find(a => a.profile.id === 'lucia')
    Object.assign(lucia, { x, y, z, yaw })
    escortInside(lucia, r.admission, order(job).arrival)
    stand(lucia)
    const { lot } = riverside.surgery
    Object.assign(f.pilot, worldPoint(lot, -6.16, -3.32), { z, mode: 'walking', yaw: lot.turn })
    f.rooms.resume(f, 0)
    stand(f.pilot)
    Object.assign(f.pepper, worldPoint(lot, -4.16, -3.12), { z, awake: true, nap: 0, trail: [], ride: undefined })
    for (let i = 0; i < 118; i++) s.tick(neutral(), 0)
  })
  await advanceFlight(page, 400)
  await expect(hud).toHaveAttribute('data-room', 'Treatment')
  await expect(page.getByText(/Greet Lucia/)).toHaveCount(0)
  await advanceFlight(page, 3400)
  const line = page.locator('.valley-subtitles')
  await expect(line).toContainText('Lucia · Where do I sign?')
  await expect(page.locator('.chopper-valley-prompt .valley-reply')).toContainText('Tap X')
  await expect(page.getByText(/Greet Lucia/)).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('treatment.png') })
  await page.keyboard.press('x')
  await advanceFlight(page, 220)
  await expect(line).toHaveText('Jason · ' + dialogue.climb.rescue)
  await expect(page.locator('.valley-reply')).toHaveCount(0)
  await expect(page.getByText(/Greet Lucia/)).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('jason-on-foot.png') })
})

test('Sylvie’s birthday trip respects the previous evening’s landmark choice and asks for the lookout once', async ({ page }, info) => {
  const morning = summerMorning(7)
  morning.number = 3
  morning.season.worked = 2
  morning.season.landmarks = true
  morning.season.plan = summerPlan(morning.season, 3)
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      if (this.canvas.dataset.day && text === 'Fire lookout') window.lookoutMarked = true
      return draw.call(this, text, ...rest)
    }
  })
  const hud = await resume(page, morning, (f, s) => {
    f.time = 30
    s.board('open')
    const i = f.day.jobs.findIndex(j => j.terms.pass === 'birthday')
    expect(s.board(i)).toBe(true)
    for (const [n, id] of order(f.day.jobs[i]).party.entries()) {
      const [person] = f.staff.splice(f.staff.findIndex(a => a.profile.id === id), 1)
      leaveErrand(f, person)
      f.riders.push({ person, mode: 'riding', path: [], side: -1, seat: n ? -1 : 1, clock: 0, ground: 0, wait: 0 })
    }
    const tower = jobSites().find(p => p.name === 'Fire lookout')
    const x = tower.x + 127, y = tower.y, z = tower.z + 48, yaw = Math.PI
    Object.assign(f, { x, y, z, yaw, autoHover: true, hoverAnchor: { x, y }, grounded: false, rpm: 1,
      steadyTime: 1, lever: hoverLever(f.riders.length), engine: engine(false) })
    Object.assign(f.pilot, { x, y, z, yaw, mode: 'seated', focus: 0 })
    f.rooms.resume(f, 0)
    f.day.until = 0
  })
  await page.keyboard.press('p')
  await advanceFlight(page, 550)
  await expect(hud).toHaveAttribute('data-pad', 'Fire lookout')
  await expect(page.locator('.valley-dialogue')).toContainText('Sylvie · ' + dialogue.spillway.detour)
  await checkReply(page)
  await page.screenshot({ path: info.outputPath('sylvie-request.png') })
  await page.setViewportSize({ width: 390, height: 844 })
  await advanceFlight(page, 100)
  await checkReply(page)
  await page.screenshot({ path: info.outputPath('sylvie-request-portrait.png') })
  await page.keyboard.press('x')
  await advanceFlight(page, 300)
  const answer = page.locator('.chopper-valley-tip .valley-dialogue')
  await expect(answer).toContainText('Jason · ' + dialogue.spillway.tower)
  const box = await answer.boundingBox()
  expect(Math.abs(box.x + box.width / 2 - 195)).toBeLessThan(2)
  expect(box.y).toBeGreaterThan(422)
  await page.screenshot({ path: info.outputPath('jason-flying-portrait.png') })
  await page.setViewportSize({ width: 900, height: 560 })
  await advanceFlight(page, 100)
  await page.screenshot({ path: info.outputPath('jason-flying.png') })
  await advanceFlight(page, 4800)
  await expect(page.locator('.valley-dialogue')).toContainText('Sylvie · ' + dialogue.spillway.count)
  await advanceFlight(page, 5100)
  await expect(page.locator('.valley-task')).toContainText('Fly over Fire lookout')
  expect(await page.evaluate(() => !!window.lookoutMarked)).toBe(false)
  await page.screenshot({ path: info.outputPath('sylvie-landmarks.png') })
  await page.keyboard.press('j')
  await advanceFlight(page, 130)
  await page.getByRole('button', { name: 'Restore full route' }).click()
  await page.keyboard.press('Escape')
  await advanceFlight(page, 300)
  expect(await page.evaluate(() => window.lookoutMarked)).toBe(true)
  await expect(page.locator('.valley-task')).not.toContainText('Sylvie ·')
  await page.screenshot({ path: info.outputPath('sylvie-route.png') })
})

test('Mel directs the delivery in the mess hall and X replies without dropping the carton', async ({ page }, info) => {
  const morning = summerMorning(7)
  morning.number = 4
  delete morning.season.plan
  await installFlightPad(page)
  await resume(page, morning, (f, s) => {
    f.time = 30
    s.board('open')
    expect(s.board(f.day.jobs.findIndex(j => j.id === 'filters'))).toBeTruthy()
    const mel = f.staff.find(a => a.profile.id === 'mel')
    Object.assign(f.pilot, { x: mel.x + 1.2, y: mel.y, z: mel.z, mode: 'walking', yaw: Math.PI })
    Object.assign(f.kit, { place: 'hands', shelf: 0 })
    f.rooms.resume(f, 0)
    stand(f.pilot)
    f.day.until = 0
  })
  await advanceFlight(page, 750)
  const line = page.locator('.valley-subtitles')
  await expect(line).toContainText('Mel · ' + dialogue.rolls.sink)
  await expect(page.locator('.chopper-valley-prompt .valley-reply')).toContainText('Tap X / □')
  await expect(page.getByText(/Greet Mel|Set down filter carton/)).toHaveCount(0)
  await expect(page.locator('.valley-task')).toContainText('beside the sink')
  await page.screenshot({ path: info.outputPath('mel-handoff.png') })
  await pad(page, true, 160)
  await expect(line).toHaveText('Jason · ' + dialogue.rolls.what)
  await pad(page, false, 140)
  await advanceFlight(page, 2650)
  await expect(line).toHaveText('Mel · ' + dialogue.rolls.butter)
  await expect(page.locator('.valley-task')).toContainText('beside the sink')
})

test('Ray’s invitation and the field guide are in the regular fifth evening, with no extra dialog to dismiss', async ({ page }, info) => {
  const morning = summerMorning(7)
  morning.number = 5
  morning.season.plan = summerPlan(morning.season, 5)
  await resume(page, morning, (f, s) => {
    f.time = 20
    s.board('open')
    for (const [i, j] of f.day.jobs.entries()) {
      expect(s.board(i)).toBeTruthy()
      const task = order(j), site = jobSites().find(p => p.name === task.to)
      j.aboard = true
      j.transport = 'helicopter'
      const person = f.staff.find(a => a.profile.id === task.client)
      if (j.rescue) {
        Object.assign(person, treatmentCot)
        j.rescue.admission = { ...treatmentCot, carried: true }
        escortInside(person, j.rescue.admission)
        j.rescue.stage = 'treated'
      } else waitHere(person, { x: site.x + 2, y: site.y, z: site.z }, 0, 'Stepping clear')
      checkJobs(f)
      expect(j.paid).toBeTruthy()
    }
  })
  await advanceFlight(page, 500)
  await expect(page.locator('.valley-subtitles')).toContainText(dialogue.incidental.rayWaitingRoom)
  await page.keyboard.press('e')
  await advanceFlight(page, 160)
  const guide = page.locator('[data-paper="guide"]')
  await expect(guide).toContainText('Lou’s field guide')
  await expect(guide.locator('s')).toHaveText('555-0148')
  await expect(guide.locator('i')).toContainText('Riverside')
  await guide.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('day-five.png') })
  await page.getByRole('button', { name: 'Sleep until morning' }).click()
  await advanceFlight(page, 3400)
  await expect(page.locator('canvas[data-day]')).toHaveAttribute('data-day', '6')
  await expect(page.locator('.valley-dialogue')).toHaveCount(0)
})

test('morning dialogue sits above foot controls and X only answers once', async ({ page }, info) => {
  const morning = summerMorning(7)
  morning.number = 4
  delete morning.season.plan
  await page.addInitScript(([key, data]) => localStorage.setItem(key, data), [saveKey, JSON.stringify({ morning })])
  const hud = await start(page)
  await advanceFlight(page, 4000)
  await expect(hud).toHaveAttribute('data-day', '4')
  await expect(hud).toHaveAttribute('data-pilot', 'walking')
  const subtitle = page.locator('.valley-subtitles')
  await expect(subtitle).toContainText(dialogue.cabin.inches)
  await expect(page.locator('.chopper-valley-prompt .valley-reply')).toContainText('Tap X')
  for (const [width, height] of [[1280, 800], [800, 500], [390, 844]]) {
    await page.setViewportSize({ width, height })
    await advanceFlight(page, 90)
    await checkReply(page)
    const box = await subtitle.boundingBox()
    expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(2)
    expect(box.y).toBeGreaterThan(height / 2)
    expect(box.y + box.height).toBeLessThan(height)
    await page.screenshot({ path: info.outputPath('cabin-' + width + '.png') })
  }
  await page.keyboard.down('x')
  await simulateFlight(page, 200)
  await expect(subtitle).toHaveText('Jason · ' + dialogue.rolls.feet)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await simulateFlight(page, 2900)
  await page.keyboard.up('x')
  await expect(subtitle).toHaveText('Kit · ' + dialogue.rolls.potholder)
})

for (const controller of [false, true]) test(`June can ask for a card beside the open slider on ${controller ? 'controller' : 'keyboard'}`, async ({ page }) => {
  const morning = summerMorning(7)
  morning.number = 4
  morning.season.plan = summerPlan(morning.season, 4)
  if (controller) await installFlightPad(page)
  await resume(page, morning, (f, s) => {
    f.time = 25
    s.board('open')
    const job = f.day.jobs.find(j => j.id === 'two-rolls')
    s.board(f.day.jobs.indexOf(job))
    const task = order(job), site = jobSites().find(p => p.name === task.to)
    Object.assign(job, { aboard: true, transport: 'helicopter', visits: task.sights.length })
    Object.assign(f, { x: site.x, y: site.y, z: site.z, yaw: 0 })
    Object.assign(slider(f, 1), { open: true, phase: 1 })
    Object.assign(f.pilot, handleMark(f, 1), { z: f.z, mode: 'walking' })
    stand(f.pilot)
    f.rooms.resume(f, 0)
    for (const [i, id] of task.party.entries())
      waitHere(f.staff.find(a => a.profile.id === id), { x: f.x + 3, y: f.y + 2 * i, z: f.z }, 0, 'Stepping clear')
    checkJobs(f)
    expect(job.paid).toBe(true)
  })
  const line = page.locator('.valley-subtitles')
  async function answer() {
    await expect(page.locator('.chopper-valley-prompt .valley-reply')).toContainText(controller ? 'Tap X / □' : 'Tap X')
    await expect(page.getByText(/Close rear door/)).toHaveCount(0)
    if (controller) {
      await pad(page, true, 100)
      await pad(page, false, 100)
    } else {
      await page.keyboard.press('x')
      await simulateFlight(page, 200)
    }
  }
  await simulateFlight(page, 5100)
  await expect(line).toContainText(dialogue.rolls.card)
  await answer()
  await expect(line).toHaveText('Jason · ' + dialogue.rolls.here)
  await simulateFlight(page, 2600)
  await expect(line).toContainText(dialogue.rolls.name)
  await answer()
  await expect(line).toHaveText('Jason · ' + dialogue.rolls.jason)
  await simulateFlight(page, 2800)
  await expect(page.getByText(/Close rear door/)).toBeVisible()
})

test('beside the bed the controller can answer Kit on X or turn in immediately on Y', async ({ page }) => {
  const morning = summerMorning(7)
  morning.number = 20
  morning.season.plan = summerPlan(morning.season, 20)
  await installFlightPad(page)
  await resume(page, morning, f => {
    f.time = 25
    beginScene(f, 'hinges')
  })
  await simulateFlight(page, 300)
  const line = page.locator('.valley-subtitles')
  await expect(page.locator('.chopper-valley-prompt .valley-reply')).toContainText('Tap X / □')
  await expect(page.getByText('Y / △ Go to bed')).toBeVisible()
  await pad(page, true, 120)
  await pad(page, false, 100)
  await expect(line).toContainText('Jason ·')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await simulateFlight(page, 4400)
  await expect(page.locator('.chopper-valley-prompt .valley-reply')).toContainText('Tap X / □')
  await page.evaluate(() => { window.testPad.buttons[3] = { pressed: true, value: 1 } })
  await simulateFlight(page, 140)
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('on foot a controller reply does not also use the bed, open the chart or replay Kit’s line', async ({ page }) => {
  const morning = summerMorning(7)
  morning.number = 4
  delete morning.season.plan
  await installFlightPad(page)
  await page.addInitScript(([key, data]) => localStorage.setItem(key, data), [saveKey, JSON.stringify({ morning })])
  const hud = await start(page)
  await simulateFlight(page, 3800)
  const line = page.locator('.valley-subtitles')
  await expect(page.locator('.chopper-valley-prompt .valley-reply')).toContainText('Tap X / □')
  await pad(page, true, 160)
  await expect(line).toHaveText('Jason · ' + dialogue.rolls.feet)
  await simulateFlight(page, 3120)
  await expect(line).toHaveText('Kit · ' + dialogue.rolls.potholder)
  await expect(hud).not.toHaveAttribute('data-chart', 'valley')
  await pad(page, false, 100)
  await simulateFlight(page, 4600)
  await expect(line).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(hud).toHaveAttribute('data-day', '4')
})
