import { test, expect } from './helpers/test.mjs'

// The development music studio (docs/music.md): it plays, crossfades between songs like a level change and
// stops; clips launch from the session grid on the next bar; every song file, and the generative parts, render to
// audible audio that does not clip; and songs, patches and kits are saved to and deleted from public/music through
// the dev server.
const draft = page => page.evaluate(() => JSON.parse(localStorage.getItem('arcade.jumping.music-lab.v1')).draft)
/** Open a song file from the bar's song list. */
async function openSong(page, name) {
  await page.getByRole('combobox', { name: 'Song' }).click()
  await page.getByRole('option', { name, exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Song' })).toHaveText(name)
}
async function fileMenu(page, item) {
  await page.getByRole('button', { name: 'File' }).click()
  await page.getByRole('menuitem', { name: item, exact: true }).click()
}
/** The piano roll's step width and row height, as zoomed. */
const roll = async page => {
  const lanes = page.locator('.piano-roll-lanes')
  return { lanes, step: Number(await lanes.getAttribute('data-step-width')), row: Number(await lanes.getAttribute('data-row-height')) }
}

test('the music studio plays, crossfades to another song, stops, and renders every song cleanly', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  await page.goto('/music')
  const position = page.locator('.music-lab-position')
  await openSong(page, 'Piano roll demo')
  await expect(position).toHaveText('Stopped')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(position).toContainText(/Bar \d+\.\d · \S+ · A minor/)
  await openSong(page, 'Synth demo')
  await expect(position).toContainText('D dorian')
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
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
      const track = { ...withPatch(newTrack('FM', 'synth'), data), clips: [{ bars: 2, notes }], reverb: 0, delay: 0 }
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
  await openSong(page, 'Piano roll demo')
  const status = page.locator('.music-lab-file')
  try {
    answers.push('Zz music studio test song')
    await fileMenu(page, 'Save as…')
    await expect(page.getByRole('combobox', { name: 'Song' })).toHaveText('Zz music studio test song')
    await expect(status).toHaveText('saved')
    await expect(status).toHaveAttribute('title', 'public/music/songs/zz-music-studio-test-song.json')
    // Edit the drums' kick: the kit shows as edited until it is saved as a new kit.
    await page.getByRole('columnheader').filter({ hasText: 'Drums' }).getByRole('button').click()
    const sound = page.locator('.music-lab-sound output')
    await expect(sound).toHaveText('')
    const kickPitch = page.locator('.kit-editor .synth-editor-group').filter({ hasText: 'Kick' }).getByRole('slider').first()
    await kickPitch.focus(); await page.keyboard.press('ArrowRight')
    await expect(sound).toHaveText('edited')
    await expect(status).toHaveText('unsaved changes')
    answers.push('Zz music studio test kit')
    await page.getByRole('button', { name: 'Save as new kit…' }).click()
    await expect(sound).toHaveText('')
    const soundChoice = page.getByRole('combobox', { name: 'Sound' })
    await expect(soundChoice).toHaveText('Zz music studio test kit')
    await fileMenu(page, 'Save ⌘S')
    await expect(status).toHaveText('saved')
    const saved = await page.evaluate(async () => (await (await fetch('/music/songs/zz-music-studio-test-song.json', { cache: 'no-store' })).json()).tracks.find(t => t.name === 'Drums'))
    expect([saved.patch, saved.kit.kick.pitch]).toEqual(['Zz music studio test kit', 1])
    await page.getByRole('button', { name: 'Delete from library' }).click()
    // The track keeps its copy, now a sound the library no longer has.
    await expect(soundChoice).toHaveText('Zz music studio test kit (not in the library)')
    await soundChoice.click()
    await expect(page.getByRole('option', { name: 'Zz music studio test kit', exact: true })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await fileMenu(page, 'Delete song…')
    await expect(status).toHaveText('unsaved changes')
    await page.getByRole('combobox', { name: 'Song' }).click()
    await expect(page.getByRole('option', { name: 'Zz music studio test song', exact: true })).toHaveCount(0)
    await expect(page.getByRole('option', { name: 'Zz music studio test song (not saved)' })).toBeVisible()
    await page.keyboard.press('Escape')
  } finally { await cleanUp() }
  expect(errors).toEqual([])
})

test('the piano roll draws, moves, deletes and undoes notes in a new clip, and eight tracks are ready', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  await page.goto('/music')
  // A first visit opens the first song file; open the demo this test draws in by name.
  await openSong(page, 'Piano roll demo')
  await expect(page.locator('.session-head-name')).toHaveCount(8)
  // Pluck has no clips: double-click its first slot for one.
  await page.getByRole('button', { name: 'Empty slot: Pluck, scene 1' }).dblclick()
  const count = page.locator('.piano-roll-count'), notes = page.locator('.piano-roll-note')
  await expect(count).toHaveText('0 notes')
  const { lanes, step, row } = await roll(page)
  expect(step).toBeGreaterThan(4)
  const box = await lanes.boundingBox(), scroller = await page.locator('.piano-roll-scroll').boundingBox()
  const y = scroller.y + scroller.height / 2
  // Draw a note and drag it out to a beat long, then draw a second.
  await page.mouse.move(box.x + 2, y); await page.mouse.down(); await page.mouse.move(box.x + 2 + step * 3, y, { steps: 4 }); await page.mouse.up()
  await page.mouse.click(box.x + step * 8 + 2, y + row * 2)
  await expect(count).toHaveText('2 notes')
  const first = await notes.first().boundingBox()
  expect(Math.abs(first.width - (step * 4 - 1))).toBeLessThan(1)
  // Move the first a beat later.
  await page.mouse.move(first.x + 2, first.y + 2); await page.mouse.down(); await page.mouse.move(first.x + 2 + step * 4, first.y + 2, { steps: 4 }); await page.mouse.up()
  expect((await draft(page)).tracks[3].clips[0].notes.map(n => n.start)).toEqual([4, 8])
  // Double-click deletes a note; undo brings it back.
  const second = await notes.nth(1).boundingBox()
  await page.mouse.dblclick(second.x + 2, second.y + 2)
  await expect(count).toHaveText('1 note')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(count).toHaveText('2 notes')
  await page.mouse.click(first.x + 2 + step * 4, first.y + 2)
  // Delete the selected note from the keyboard, then undo it.
  await page.keyboard.press('Delete')
  await expect(count).toHaveText('1 note')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(count).toHaveText('2 notes')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(count).toHaveText('2 notes')
  expect((await draft(page)).tracks[3].clips[0].notes.map(n => n.start)).toEqual([0, 8])
  // Zoomed in, the clip no longer fits; fitting brings it back.
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect.poll(async () => (await roll(page)).step).toBeCloseTo(step * 1.4, 1)
  await page.getByRole('button', { name: 'Taller rows' }).click()
  await expect.poll(async () => (await roll(page)).row).toBeGreaterThan(row)
  await page.getByRole('button', { name: 'Fit to width' }).click()
  await expect.poll(async () => (await roll(page)).step).toBeCloseTo(step, 1)
  expect(errors).toEqual([])
})

test('clips launch from the grid on the next bar, scenes launch rows, and clips copy, move and delete', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  await page.goto('/music')
  await openSong(page, 'Piano roll demo')
  await page.getByRole('spinbutton', { name: 'Tempo' }).fill('140')
  const slot = (track, scene) => page.locator('.session-slot').filter({ has: page.locator(`[data-slot-id="${track}:${scene - 1}"]`) })
  // Launched while stopped, a clip starts the music on its own.
  await page.getByRole('button', { name: /^Launch Keys .* \(scene 1\)$/ }).click()
  await expect(page.locator('.music-lab-position')).toContainText('Bar')
  await expect(slot(0, 1)).toHaveClass(/is-playing/)
  await expect(page.locator('.session-slot.is-playing')).toHaveCount(1)
  // A copy of it in the slot below, launched, waits for the bar.
  await page.locator('[data-slot-id="0:0"]').click()
  await page.keyboard.press('ControlOrMeta+d')
  await expect(slot(0, 2)).toHaveClass(/is-filled/)
  await page.getByRole('button', { name: /^Launch Keys .* \(scene 2\)$/ }).click()
  await expect(slot(0, 2)).toHaveClass(/is-queued/)
  await expect(slot(0, 2)).toHaveClass(/is-playing/, { timeout: 4000 })
  await expect(slot(0, 1)).not.toHaveClass(/is-playing/)
  // The first scene's launcher brings back its whole row.
  await page.getByRole('button', { name: 'Launch scene 1' }).click()
  await expect(page.locator('.session-slot.is-playing')).toHaveCount(await page.locator('.session-row').first().locator('.session-slot.is-filled').count(), { timeout: 4000 })
  // Drag the copy across to Pluck, then delete it, and undo that.
  await page.locator('[data-slot-id="0:1"]').dragTo(page.locator('[data-slot-id="3:3"]'))
  await expect(slot(0, 2)).toHaveClass(/is-empty/)
  await expect(slot(3, 4)).toHaveClass(/is-filled/)
  expect((await draft(page)).tracks[3].clips.map(c => !!c)).toEqual([false, false, false, true])
  await expect(page.locator('[data-slot-id="3:3"]')).toBeFocused()
  await page.keyboard.press('Delete')
  await expect(slot(3, 4)).toHaveClass(/is-empty/)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(slot(3, 4)).toHaveClass(/is-filled/)
  // A clip takes its track's colour until it is given one of its own; the grid shows the colour, not the notes.
  await page.locator('[data-slot-id="0:0"]').click()
  const colour = () => slot(0, 1).evaluate(e => e.style.getPropertyValue('--clip'))
  expect(await colour()).toBe('#4f6f5b')
  await page.getByRole('button', { name: 'Clip colour' }).click()
  await page.getByRole('menuitem', { name: 'Rust' }).click()
  await expect.poll(colour).toBe('#a4573a')
  expect((await draft(page)).tracks[0].clips[0].color).toBe('#a4573a')
  await expect(slot(0, 1).locator('svg:not(.lucide)')).toHaveCount(0)
  await page.getByRole('button', { name: 'Stop clips' }).click()
  await expect(page.locator('.session-slot.is-playing')).toHaveCount(0, { timeout: 4000 })
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  expect(errors).toEqual([])
})

test('the grid’s columns are fixed, tracks move by dragging or the menu, clips swap and paste, and right-click opens the studio’s menus', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  await page.goto('/music')
  await openSong(page, 'Piano roll demo')
  const names = () => page.locator('.session-head-name').allTextContents()
  const before = await names()
  const widths = await page.locator('.session-head').evaluateAll(heads => heads.slice(0, -1).map(h => Math.round(h.getBoundingClientRect().width)))
  expect(new Set(widths)).toEqual(new Set([96]))
  // The browser's own menu is off in the studio, but not in text fields.
  const prevented = selector => page.locator(selector).first().evaluate(e => !e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))
  expect(await prevented('.piano-roll-toolbar')).toBe(true)
  expect(await prevented('input[aria-label="Clip name"]')).toBe(false)
  // Drag the first track's name past the third: it moves, with its clips.
  const keysClips = (await draft(page)).tracks[0].clips
  const third = await page.locator('.session-head').nth(2).boundingBox()
  await page.locator('.session-head-name').first().dragTo(page.locator('.session-head').nth(2), { targetPosition: { x: third.width - 5, y: 10 } })
  await expect.poll(names).toEqual([before[1], before[2], before[0], ...before.slice(3)])
  expect((await draft(page)).tracks[2].clips).toEqual(keysClips)
  // The track's menu moves it back, and deletes and duplicates tracks.
  await page.locator('.session-head').nth(2).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Move left' }).click()
  await page.locator('.session-head').nth(1).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Move left' }).click()
  await expect.poll(names).toEqual(before)
  await page.locator('.session-head').nth(1).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Duplicate track' }).click()
  await expect.poll(names).toEqual([before[0], before[1], `${before[1]} copy`, ...before.slice(2)])
  await page.locator('.session-head').nth(2).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Delete track' }).click()
  await expect.poll(names).toEqual(before)
  // A clip dropped on another swaps with it; one copied pastes into an empty slot; the menu deletes it.
  const label = (t, s) => page.locator(`[data-slot-id="${t}:${s}"]`).getAttribute('aria-label')
  const [a, b] = [(await draft(page)).tracks[0].clips[0], (await draft(page)).tracks[1].clips[0]]
  await page.locator('[data-slot-id="0:0"]').dragTo(page.locator('[data-slot-id="1:0"]'))
  await expect.poll(async () => (await draft(page)).tracks[1].clips[0]).toEqual(a)
  expect((await draft(page)).tracks[0].clips[0]).toEqual(b)
  await page.locator('[data-slot-id="1:0"]').click()
  await page.keyboard.press('ControlOrMeta+c')
  await page.locator('[data-slot-id="1:5"]').click()
  await page.keyboard.press('ControlOrMeta+v')
  await expect.poll(() => label(1, 5)).not.toContain('Empty slot')
  expect((await draft(page)).tracks[1].clips[5]).toEqual(a)
  await page.locator('[data-slot-id="1:5"]').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Colour' }).hover()
  await page.getByRole('menuitem', { name: 'Violet' }).click()
  expect((await draft(page)).tracks[1].clips[5].color).toBe('#6a5a8f')
  await page.locator('[data-slot-id="1:5"]').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Delete clip' }).click()
  await expect.poll(() => label(1, 5)).toContain('Empty slot')
  // An empty slot's menu makes a clip.
  await page.locator('[data-slot-id="2:6"]').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'New clip' }).click()
  await expect(page.locator('.piano-roll')).toBeVisible()
  expect((await draft(page)).tracks[2].clips[6]).toEqual({ bars: 4, notes: [] })
  expect(errors).toEqual([])
})

test('recording the grid writes the arrangement, whose regions move, trim, copy, edit and delete, and which plays from the start marker', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  await page.goto('/music')
  await page.getByRole('button', { name: 'Session', exact: true }).click()
  await openSong(page, 'Piano roll demo')
  await page.getByRole('spinbutton', { name: 'Tempo' }).fill('140')
  const position = page.locator('.music-lab-position'), lanes = async () => (await draft(page)).tracks.map(t => (t.arrangement ?? []).map(r => [r.start, r.bars]))
  const record = page.getByRole('button', { name: 'Record' })
  await record.click()
  await expect(record).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Launch scene 1' }).click()
  await expect(position).toContainText('Bar 2.')
  await page.getByRole('button', { name: 'Stop Keys', exact: true }).click()
  await expect(position).toContainText('Bar 4.', { timeout: 8000 })
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(record).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.studio-notice')).toContainText('into the arrangement')
  const recorded = await lanes()
  expect(recorded.map(l => l.length)).toEqual([1, 1, 1, 0, 1, 0, 1, 0])
  const [[keys], [bass]] = recorded
  expect(keys[0]).toBe(0); expect(bass[0]).toBe(0)
  expect(keys[1]).toBeLessThan(bass[1])

  await page.getByRole('button', { name: 'Arrangement', exact: true }).click()
  const regions = page.locator('.arr-region')
  await expect(regions).toHaveCount(5)
  const bar = Number(await page.locator('.arr-canvas').getAttribute('data-bar-width'))
  // Drag the Bass region eight bars on, then trim its end back a bar.
  const bassRegion = page.locator('[data-region="1:0"]'), box = await bassRegion.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + bar * 4, box.y + box.height / 2, { steps: 4 }); await page.mouse.move(box.x + box.width / 2 + bar * 8, box.y + box.height / 2, { steps: 4 })
  await page.mouse.up()
  await expect.poll(async () => (await lanes())[1]).toEqual([[8, bass[1]]])
  const moved = await bassRegion.boundingBox()
  await page.mouse.move(moved.x + moved.width - 2, moved.y + 10); await page.mouse.down()
  await page.mouse.move(moved.x + moved.width - 2 - bar, moved.y + 10, { steps: 4 }); await page.mouse.up()
  await expect.poll(async () => (await lanes())[1]).toEqual([[8, bass[1] - 1]])
  // Its menu duplicates it; the piano roll edits the selected one's own clip; Delete removes it and undo brings it back.
  await bassRegion.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Duplicate' }).click()
  await expect.poll(async () => (await lanes())[1]).toEqual([[8, bass[1] - 1], [8 + bass[1] - 1, bass[1] - 1]])
  await page.getByRole('tab', { name: 'Clip' }).click()
  await page.getByRole('textbox', { name: 'Clip name' }).fill('Riff')
  await expect(page.locator('[data-region="1:1"]')).toContainText('Riff')
  expect((await draft(page)).tracks[1].arrangement.map(r => r.clip.name)).toEqual([undefined, 'Riff'])
  expect((await draft(page)).tracks[1].clips[0].name).toBeUndefined()
  await page.locator('[data-region="1:1"]').click()
  await page.keyboard.press('Delete')
  await expect(regions).toHaveCount(5)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(regions).toHaveCount(6)
  // From bar 9 on the ruler, every track follows the arrangement; a launch from the grid takes a track away, and Back
  // to arrangement brings it back.
  const ruler = await page.locator('.arr-ruler').boundingBox()
  await page.mouse.click(ruler.x + bar * 8.5, ruler.y + 10)
  await expect(page.locator('.arr-marker')).toHaveAttribute('aria-label', 'Starts from bar 9')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(position).toContainText('Bar 9.')
  await expect(page.locator('[data-region="1:0"]')).toHaveClass(/is-playing/)
  await page.getByRole('button', { name: 'Session', exact: true }).click()
  await page.getByRole('button', { name: /^Launch Bass/ }).click()
  const back = page.getByRole('button', { name: 'Back to arrangement' })
  await expect(back).toBeVisible()
  await back.click()
  await expect(back).toBeHidden({ timeout: 5000 })
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await page.getByRole('tab', { name: 'Song' }).click()
  await page.getByRole('combobox', { name: 'Render' }).click()
  await page.getByRole('option', { name: 'The arrangement' }).click()
  await expect(page.getByText('The arrangement from its first bar to its last')).toBeVisible()
  expect(errors).toEqual([])
})

test('automation lanes draw a line under the clip, and the synth matrix adds and removes routes', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  await page.goto('/music')
  await openSong(page, 'Synth demo')
  const envelopes = page.getByRole('button', { name: 'Envelopes' })
  if (await envelopes.getAttribute('aria-pressed') !== 'true') await envelopes.click()
  await page.getByRole('combobox', { name: 'Automated setting' }).click()
  await page.getByRole('option', { name: 'Cutoff', exact: true }).click()
  const area = page.locator('.automation-lane-area')
  await area.scrollIntoViewIfNeeded()
  const box = await area.boundingBox(), { step } = await roll(page)
  await page.mouse.click(box.x + 2, box.y + box.height - 10)
  await page.mouse.click(box.x + step * 16, box.y + 10)
  await expect(area.locator('circle')).toHaveCount(2)
  const saved = async () => (await draft(page)).tracks[0]
  const lane = (await saved()).clips[0].automation.cutoff
  expect(lane.map(p => p.step)).toEqual([0, 16])
  expect(lane[0].value).toBeLessThan(.2); expect(lane[1].value).toBeGreaterThan(.8)
  await area.locator('circle').first().dblclick()
  await expect(area.locator('circle')).toHaveCount(1)
  // The Bass patch has one route; add and remove one.
  await page.getByRole('tab', { name: /^Track:/ }).click()
  const routes = page.locator('.synth-editor-route')
  await expect(routes).toHaveCount(1)
  await page.getByRole('button', { name: 'Add route' }).click()
  await expect(routes).toHaveCount(2)
  await page.getByRole('button', { name: 'Remove route 1' }).click()
  await expect(routes).toHaveCount(1)
  expect((await saved()).synth.matrix).toEqual([{ source: 'lfo1', destination: 'cutoff', amount: .2 }])
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  expect(errors).toEqual([])
})
