import { test, expect } from './helpers/test.mjs'
import { finishJumpingEntrance, useLevelFixtures } from './helpers/jumpingLevels.mjs'
import { blankTrial } from '../../src/games/jumping/level.ts'
import { CROSSFADE, MUSIC_LEVEL } from '../../src/music/gameMusic.ts'
import { GAME_SONG } from '../../src/games/jumping/songChoice.ts'

// L.A.B.'s music (docs/jumping-music.md, src/music/gameMusic.ts): a song from the music library on its own channel of
// the game's audio context. It plays through screen changes without restarting, is turned down while paused, stops
// while another tab or window has the focus, and stops with the rest of the audio on leaving L.A.B.
async function setup(page, query, music) {
  const level = blankTrial()
  level.name = 'Music test'
  if (music) level.music = music
  await useLevelFixtures(page, [level])
  await page.addInitScript(() => {
    // Every node played straight to the speakers, with a meter on each: the effects' master and the music channel.
    window.contexts = []; window.outputs = []
    const Context = window.AudioContext
    window.AudioContext = class extends Context { constructor(...args) { super(...args); window.contexts.push(this) } }
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (target, ...rest) {
      if (target instanceof AudioDestinationNode) {
        const meter = this.context.createAnalyser(); meter.fftSize = 4096; connect.call(this, meter)
        window.outputs.push({ node: this, meter })
      }
      return connect.call(this, target, ...rest)
    }
    window.musicOutput = () => {
      // The effects' master connects as audio unlocks; the music once its song has loaded.
      const music = window.outputs[1]
      if (!music) return null
      const data = new Float32Array(music.meter.fftSize); music.meter.getFloatTimeDomainData(data)
      return { gain: music.node.gain.value, rms: Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length), outputs: window.outputs.length }
    }
  })
  await page.goto(`/lab/library?renderControl=1${query}`)
  await expect(page.getByRole('button', { name: /^Play Music test$/ })).toBeVisible()
}

test('the game plays its song through pauses and the studio, turned down while paused, stopped while away, and ended on leaving', async ({ page }) => {
  await setup(page, '&music=1')
  const song = page.waitForResponse(response => response.url().endsWith(`/music/songs/${GAME_SONG}`) && response.ok())
  await page.getByRole('button', { name: 'Play Music test', exact: true }).click(); await finishJumpingEntrance(page)
  await page.keyboard.press('ArrowRight')
  await song
  const music = () => page.evaluate(() => window.musicOutput())
  // It fades in to its level and is heard.
  await expect.poll(async () => (await music())?.gain ?? 0, { timeout: 15_000 }).toBeGreaterThan(MUSIC_LEVEL * .95)
  await expect.poll(async () => (await music())?.rms ?? 0).toBeGreaterThan(MUSIC_LEVEL * .005)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Game paused' })).toBeVisible()
  await expect.poll(async () => (await music()).gain).toBeLessThan(MUSIC_LEVEL * .35)
  await expect.poll(async () => (await music()).rms).toBeGreaterThan(0)
  await page.getByRole('button', { name: /^Resume/ }).click()
  await expect.poll(async () => (await music()).gain).toBeGreaterThan(MUSIC_LEVEL * .95)
  // Another tab or window taking the focus stops it (and pauses the game); coming back starts it again, turned down
  // while the game is still paused.
  const focus = has => page.evaluate(has => {
    document.hasFocus = () => has; window.dispatchEvent(new Event(has ? 'focus' : 'blur'))
  }, has)
  await focus(false)
  await expect(page.getByRole('dialog', { name: 'Game paused' })).toBeVisible()
  await expect.poll(async () => (await music()).gain).toBeLessThan(MUSIC_LEVEL * .01)
  await expect.poll(async () => (await music()).rms).toBe(0)
  await focus(true)
  await expect.poll(async () => (await music()).rms).toBeGreaterThan(0)
  await expect.poll(async () => (await music()).gain).toBeGreaterThan(MUSIC_LEVEL * .25)
  expect((await music()).gain).toBeLessThan(MUSIC_LEVEL * .35)
  await page.getByRole('button', { name: /^Resume/ }).click()
  await expect.poll(async () => (await music()).gain).toBeGreaterThan(MUSIC_LEVEL * .95)
  // The studio is another screen of the same game: the music plays on, on the same channel, never restarted.
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Level studio', exact: true }).click()
  await expect(page).toHaveURL(/\/builder\/built-in$/)
  await expect.poll(async () => (await music()).gain).toBeGreaterThan(MUSIC_LEVEL * .95)
  expect((await music()).outputs).toBe(2)
  expect(await page.evaluate(() => window.contexts.length)).toBe(1)
  await page.evaluate(() => { history.pushState({}, '', '/'); dispatchEvent(new PopStateEvent('popstate')) })
  await expect.poll(() => page.evaluate(() => window.contexts.every(c => c.state === 'closed'))).toBe(true)
})

for (const [query, who] of [['', 'automated browsers'], ['&music=0', '?music=0']]) test(`${who} play the game without music`, async ({ page }) => {
  await setup(page, query)
  await page.getByRole('button', { name: 'Play Music test', exact: true }).click(); await finishJumpingEntrance(page)
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => page.evaluate(() => window.contexts[0]?.state)).toBe('running')
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => window.outputs.length)).toBe(1)
})

test('a level that names its own song plays that one', async ({ page }) => {
  await setup(page, '&music=1', 'synth-demo.json')
  const requested = []
  page.on('request', request => { if (request.url().includes('/music/songs/')) requested.push(request.url().split('/').at(-1)) })
  const song = page.waitForResponse(response => response.url().endsWith('/music/songs/synth-demo.json') && response.ok())
  await page.getByRole('button', { name: 'Play Music test', exact: true }).click(); await finishJumpingEntrance(page)
  await page.keyboard.press('ArrowRight')
  await song
  await expect.poll(async () => (await page.evaluate(() => window.musicOutput()))?.gain ?? 0, { timeout: 15_000 }).toBeGreaterThan(MUSIC_LEVEL * .95)
  // The click on Play unlocks audio while the library is still showing, so the game song may start first; the
  // level's own then takes over, and nothing after it.
  await page.waitForTimeout(500)
  expect(requested.at(-1)).toBe('synth-demo.json')
})

test('a change of song crossfades once the new one has loaded; a missing one leaves the music as it was; none fades out', async ({ page }) => {
  // Two crossfades are waited out in full.
  test.setTimeout(60_000)
  await setup(page, '&music=1')
  const state = await page.evaluate(async ([crossfade, gameSong]) => {
    document.hasFocus = () => true
    const { GameMusic } = await import('/src/music/gameMusic.ts')
    const ctx = new AudioContext(); await ctx.resume()
    const wait = seconds => new Promise(resolve => setTimeout(resolve, seconds * 1000))
    const until = async (check, seconds = 10) => { for (let t = 0; t < seconds && !check(); t += .05) await wait(.05); return check() }
    // Without the game, the music channel is the only thing played to the speakers.
    const level = () => {
      const meter = window.outputs[0]?.meter
      if (!meter) return 0
      const data = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(data)
      return Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length)
    }
    const music = new GameMusic(ctx, '/', 'synth-demo.json'), seen = {}
    seen.first = await until(() => music.song === 'synth-demo.json' && music.playing) && music.song
    seen.heard = await until(() => level() > 0)
    // A song that is not there: nothing changes.
    music.setSong('no-such-song.json'); await wait(1)
    seen.afterMissing = music.song
    // Another song: it takes over at once, while the old one fades out beside it, then goes.
    music.setSong(gameSong)
    seen.switched = await until(() => music.song === gameSong) && music.song
    seen.fadingBeside = music.leaving.size
    await wait(crossfade + 1)
    seen.fadedAway = music.leaving.size
    seen.playingAfter = music.playing && level() > 0
    // None: it fades out and stays out.
    music.setSong(null)
    seen.none = music.song
    await wait(crossfade + 1)
    seen.silentAfter = level()
    music.dispose(); await ctx.close()
    return seen
  }, [CROSSFADE, GAME_SONG])
  expect(state).toEqual({ first: 'synth-demo.json', heard: true, afterMissing: 'synth-demo.json', switched: GAME_SONG, fadingBeside: 1, fadedAway: 0,
    playingAfter: true, none: null, silentAfter: 0 })
})

test('Settings turns the music down in steps and mutes it, and the setting is kept', async ({ page }) => {
  await setup(page, '&music=1')
  const song = page.waitForResponse(response => response.url().endsWith(`/music/songs/${GAME_SONG}`) && response.ok())
  await page.getByRole('button', { name: 'Play Music test', exact: true }).click(); await finishJumpingEntrance(page)
  await page.keyboard.press('ArrowRight')
  await song
  const music = () => page.evaluate(() => window.musicOutput())
  await expect.poll(async () => (await music())?.gain ?? 0, { timeout: 15_000 }).toBeGreaterThan(MUSIC_LEVEL * .95)
  await page.keyboard.press('Escape')
  const paused = page.getByRole('dialog', { name: 'Game paused' })
  await paused.getByRole('button', { name: 'Settings' }).click()
  const volume = paused.getByRole('slider', { name: 'Music volume' }), mute = paused.getByRole('switch', { name: 'Mute music' })
  await expect(volume).toHaveValue('1')
  // Down the menu to the slider, then left: one press, one step of a tenth.
  while (!await volume.evaluate(element => element === document.activeElement)) await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft')
  await expect(volume).toHaveValue('0.8')
  await expect(volume).toHaveAttribute('aria-valuetext', '80%')
  // Paused, the music plays at 30% of its level, times the player's volume.
  await expect.poll(async () => (await music()).gain).toBeCloseTo(MUSIC_LEVEL * .3 * .8, 3)
  await page.keyboard.press('ArrowDown')
  await expect(mute).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(mute).toBeChecked()
  await expect(volume).toHaveAttribute('aria-valuetext', '80%, muted')
  await expect.poll(async () => (await music()).gain).toBeLessThan(MUSIC_LEVEL * .001)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /^Resume/ }).click()
  await page.waitForTimeout(600)
  expect((await music()).gain).toBeLessThan(MUSIC_LEVEL * .001)
  // Kept on this device: a new visit starts muted, at 80% once unmuted.
  await page.goto('/lab/library?renderControl=1&music=1')
  await page.getByRole('button', { name: 'Play Music test', exact: true }).click(); await finishJumpingEntrance(page)
  await page.keyboard.press('Escape')
  await paused.getByRole('button', { name: 'Settings' }).click()
  await expect(mute).toBeChecked()
  await mute.click()
  await expect(mute).not.toBeChecked()
  await expect(volume).toHaveValue('0.8')
})

test('without music, Settings offers no music controls', async ({ page }) => {
  await setup(page, '')
  await page.getByRole('button', { name: 'Play Music test', exact: true }).click(); await finishJumpingEntrance(page)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Game paused' })).toBeVisible()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('slider', { name: 'Music volume' })).toHaveCount(0)
  await expect(page.getByRole('switch', { name: 'Mute music' })).toHaveCount(0)
})
