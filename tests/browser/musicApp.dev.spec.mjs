import { test, expect } from './helpers/test.mjs'

// The development music studio (docs/music.md): it plays, crossfades between songs like a level change and
// stops; every song file, and the generative parts, render to audible audio that does not clip; and songs, patches
// and kits are saved to and deleted from public/music through the dev server.
test('the music studio plays, crossfades to another song, stops, and renders every song cleanly', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  await page.goto('/music')
  const position = page.locator('.music-lab-position'), songs = page.locator('.music-lab-presets li button')
  await expect(songs.first()).toBeVisible()
  await songs.filter({ hasText: 'Piano roll demo' }).click()
  await expect(position).toHaveText('Stopped')
  await page.getByRole('button', { name: 'Play' }).click()
  await expect(position).toContainText(/Bar \d+\.\d · \S+ · A minor/)
  await songs.filter({ hasText: 'Synth demo' }).click()
  await expect(position).toContainText('D dorian')
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(position).toHaveText('Stopped')

  const levels = await page.evaluate(async () => {
    const { MusicEngine } = await import('/src/music/musicEngine.ts')
    const { DEFAULT_PRESET } = await import('/src/music/musicPreset.ts')
    const { listMusic } = await import('/src/music/musicFiles.ts')
    const library = await listMusic(), results = []
    const generative = { ...DEFAULT_PRESET, name: 'Generative parts', parts: { ...DEFAULT_PRESET.parts, pulse: { ...DEFAULT_PRESET.parts.pulse, level: .5 } } }
    for (const song of [...library.songs.map(s => s.data), generative]) {
      const rate = 24000, seconds = 8, ctx = new OfflineAudioContext(2, rate * seconds, rate), engine = new MusicEngine(ctx, song)
      engine.start(0, .3); engine.tick(seconds, true)
      const buffer = await ctx.startRendering()
      let peak = 0, sum = 0, bad = 0
      for (let c = 0; c < 2; c++) for (const v of buffer.getChannelData(c).subarray(rate)) { if (!Number.isFinite(v)) bad++; peak = Math.max(peak, Math.abs(v)); sum += v * v }
      results.push({ name: song.name, peak, rms: Math.sqrt(sum / (2 * rate * (seconds - 1))), bad })
    }
    return results
  })
  expect(levels.length).toBeGreaterThanOrEqual(3)
  for (const { name, peak, rms, bad } of levels) {
    expect(bad, name).toBe(0)
    expect(peak, `${name} clips`).toBeLessThan(.99)
    expect(20 * Math.log10(rms), `${name} is too quiet`).toBeGreaterThan(-32)
  }
  expect(errors).toEqual([])
})

test('every FM patch renders on its own near the other instruments, cleanly', async ({ page }) => {
  await page.goto('/music')
  const levels = await page.evaluate(async () => {
    const { MusicEngine } = await import('/src/music/musicEngine.ts')
    const { DEFAULT_PRESET, newTrack, readPreset } = await import('/src/music/musicPreset.ts')
    const { withPatch } = await import('/src/music/musicLibrary.ts')
    const { listMusic } = await import('/src/music/musicFiles.ts')
    const parts = Object.fromEntries(Object.entries(DEFAULT_PRESET.parts).map(([name, part]) => [name, { ...part, level: 0 }]))
    const results = []
    for (const { data } of (await listMusic()).patches.filter(p => p.data.instrument === 'fm')) {
      // A bar of arpeggiated quarter notes, dry, at a track's default level.
      const low = /bass/i.test(data.name), notes = Array.from({ length: 8 }, (_, k) => ({ pitch: (low ? 36 : 60) + [0, 4, 7, 12][k % 4], start: k * 4, length: 4, velocity: .8 }))
      const track = { ...withPatch(newTrack('FM', 'synth'), data), notes, loopBars: 2, reverb: 0, delay: 0 }
      const rate = 24000, seconds = 5, ctx = new OfflineAudioContext(2, rate * seconds, rate)
      const engine = new MusicEngine(ctx, readPreset({ ...DEFAULT_PRESET, tempo: 100, parts, tracks: [track] }))
      engine.start(0, .1); engine.tick(seconds, true)
      const buffer = await ctx.startRendering()
      let peak = 0, sum = 0, bad = 0
      for (let c = 0; c < 2; c++) for (const v of buffer.getChannelData(c).subarray(0, rate * 4.8)) { if (!Number.isFinite(v)) bad++; peak = Math.max(peak, Math.abs(v)); sum += v * v }
      results.push({ name: data.name, peak, rms: Math.sqrt(sum / (2 * rate * 4.8)), bad })
    }
    return results
  })
  expect(levels.length).toBeGreaterThanOrEqual(15)
  for (const { name, peak, rms, bad } of levels) {
    expect(bad, name).toBe(0)
    expect(peak, `${name} peaks too high`).toBeLessThan(.5)
    expect(20 * Math.log10(rms), `${name} is out of step with the other instruments`).toBeGreaterThan(-25)
    expect(20 * Math.log10(rms), `${name} is out of step with the other instruments`).toBeLessThan(-16)
  }
})

test('songs and kits are saved to and deleted from the library as files', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  const answers = []
  page.on('dialog', dialog => dialog.accept(dialog.type() === 'prompt' ? answers.shift() : undefined))
  const cleanUp = () => page.evaluate(async () => {
    const { deleteMusic } = await import('/src/music/musicFiles.ts')
    await deleteMusic('songs', 'zz-music-studio-test-song.json'); await deleteMusic('kits', 'zz-music-studio-test-kit.json')
  })
  await page.goto('/music')
  const songs = page.locator('.music-lab-presets li button')
  await songs.filter({ hasText: 'Piano roll demo' }).click()
  try {
    answers.push('Zz music studio test song')
    await page.getByRole('button', { name: 'Save as…' }).click()
    await expect(songs.filter({ hasText: 'Zz music studio test song' })).toBeVisible()
    await expect(page.locator('.music-lab-file')).toHaveText('public/music/songs/zz-music-studio-test-song.json · saved')
    // Edit the drums' kick: the kit shows as edited until it is saved as a new kit.
    await page.getByRole('listbox', { name: 'Tracks' }).getByRole('option').filter({ hasText: 'Drums' }).click()
    const sound = page.locator('.music-lab-sound output')
    await expect(sound).toHaveText('')
    const kickPitch = page.locator('.kit-editor .synth-editor-group').filter({ hasText: 'Kick' }).getByRole('slider').first()
    await kickPitch.focus(); await page.keyboard.press('ArrowRight')
    await expect(sound).toHaveText('edited')
    await expect(page.locator('.music-lab-file')).toContainText('unsaved changes')
    answers.push('Zz music studio test kit')
    await page.getByRole('button', { name: 'Save as new kit…' }).click()
    await expect(sound).toHaveText('')
    const soundChoice = page.getByRole('combobox', { name: 'Sound' })
    await expect(soundChoice).toHaveText('Zz music studio test kit')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.locator('.music-lab-file')).toContainText('· saved')
    const saved = await page.evaluate(async () => (await (await fetch('/music/songs/zz-music-studio-test-song.json', { cache: 'no-store' })).json()).tracks.find(t => t.name === 'Drums'))
    expect([saved.patch, saved.kit.kick.pitch]).toEqual(['Zz music studio test kit', 1])
    await page.getByRole('button', { name: 'Delete from library' }).click()
    // The track keeps its copy, now a sound the library no longer has.
    await expect(soundChoice).toHaveText('Zz music studio test kit (not in the library)')
    await soundChoice.click()
    await expect(page.getByRole('option', { name: 'Zz music studio test kit', exact: true })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(songs.filter({ hasText: 'Zz music studio test song' })).toHaveCount(0)
  } finally { await cleanUp() }
  expect(errors).toEqual([])
})

test('the piano roll draws, moves, deletes and undoes notes on a track, and eight tracks are ready', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  await page.goto('/music')
  // A first visit opens the first song file; open the demo this test draws in by name.
  await page.locator('.music-lab-presets li button').filter({ hasText: 'Piano roll demo' }).click()
  const tracks = page.getByRole('listbox', { name: 'Tracks' }).getByRole('option')
  await expect(tracks).toHaveCount(8)
  await tracks.filter({ hasText: 'Pluck' }).click()
  const count = page.locator('.piano-roll-count'), lanes = page.locator('.piano-roll-lanes'), notes = page.locator('.piano-roll-note')
  await expect(count).toHaveText('0 notes')
  const box = await lanes.boundingBox(), scroller = await page.locator('.piano-roll-scroll').boundingBox()
  const y = scroller.y + scroller.height / 2
  // Draw a note and drag it out to a beat long, then draw a second.
  await page.mouse.move(box.x + 5, y); await page.mouse.down(); await page.mouse.move(box.x + 14 * 4 - 3, y, { steps: 4 }); await page.mouse.up()
  await page.mouse.click(box.x + 14 * 8 + 5, y + 32)
  await expect(count).toHaveText('2 notes')
  const first = await notes.first().boundingBox()
  expect(Math.round(first.width)).toBe(14 * 4 - 1)
  // Move the first a beat later.
  await page.mouse.move(first.x + 4, first.y + 4); await page.mouse.down(); await page.mouse.move(first.x + 4 + 14 * 4, first.y + 4, { steps: 4 }); await page.mouse.up()
  const moved = await page.evaluate(() => JSON.parse(localStorage.getItem('arcade.jumping.music-lab.v1')).draft.tracks[3].notes)
  expect(moved.map(n => n.start)).toEqual([4, 8])
  // Double-click deletes a note; undo brings it back.
  const second = await notes.nth(1).boundingBox()
  await page.mouse.dblclick(second.x + 4, second.y + 4)
  await expect(count).toHaveText('1 note')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(count).toHaveText('2 notes')
  await page.mouse.click(first.x + 4 + 14 * 4, first.y + 4)
  // Delete the selected note from the keyboard, then undo it.
  await page.keyboard.press('Delete')
  await expect(count).toHaveText('1 note')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(count).toHaveText('2 notes')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(count).toHaveText('2 notes')
  const undone = await page.evaluate(() => JSON.parse(localStorage.getItem('arcade.jumping.music-lab.v1')).draft.tracks[3].notes)
  expect(undone.map(n => n.start)).toEqual([0, 8])
  expect(errors).toEqual([])
})

test('automation lanes draw a line under the clip, and the synth matrix adds and removes routes', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  await page.goto('/music')
  await page.getByRole('button', { name: 'Synth demo', exact: true }).click()
  await page.getByRole('combobox', { name: 'Automated setting' }).click()
  await page.getByRole('option', { name: 'Cutoff', exact: true }).click()
  const area = page.locator('.automation-lane-area')
  await area.scrollIntoViewIfNeeded()
  const box = await area.boundingBox()
  await page.mouse.click(box.x + 2, box.y + box.height - 10)
  await page.mouse.click(box.x + 14 * 16, box.y + 10)
  await expect(area.locator('circle')).toHaveCount(2)
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('arcade.jumping.music-lab.v1')).draft.tracks[0])
  const lane = (await saved()).automation.cutoff
  expect(lane.map(p => p.step)).toEqual([0, 16])
  expect(lane[0].value).toBeLessThan(.2); expect(lane[1].value).toBeGreaterThan(.8)
  await area.locator('circle').first().dblclick()
  await expect(area.locator('circle')).toHaveCount(1)
  // The Bass patch has one route; add and remove one.
  const routes = page.locator('.synth-editor-route')
  await expect(routes).toHaveCount(1)
  await page.getByRole('button', { name: 'Add route' }).click()
  await expect(routes).toHaveCount(2)
  await page.getByRole('button', { name: 'Remove route 1' }).click()
  await expect(routes).toHaveCount(1)
  expect((await saved()).synth.matrix).toEqual([{ source: 'lfo1', destination: 'cutoff', amount: .2 }])
  await page.getByRole('button', { name: 'Play' }).click()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Stop' }).click()
  expect(errors).toEqual([])
})
