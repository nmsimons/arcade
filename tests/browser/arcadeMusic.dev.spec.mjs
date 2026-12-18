import { test, expect } from './helpers/test.mjs'
import { MUSIC_LEVEL } from '../../src/music/gameMusic.ts'

// Every game's music (docs/music.md): a song from the shared library on a channel of its own in the game's audio
// context, turned down while paused, with the pause menu's volume and mute kept per game, and stopped on leaving.
// Hard Vacuum, Bumper Ball and Urban Fire choose no song yet, so these tests name one in the address, as a player
// trying a song would (`?music=synth-demo.json`).
async function meterMusic(page) {
  await page.addInitScript(() => {
    // Every node played straight to the speakers, with a meter; the music channel is the one gameMusic.ts connects.
    window.outputs = []
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (target, ...rest) {
      if (target instanceof AudioDestinationNode) {
        const meter = this.context.createAnalyser(); meter.fftSize = 4096; connect.call(this, meter)
        window.outputs.push({ node: this, meter, music: /\/src\/music\/gameMusic\.ts/.test(new Error().stack ?? '') })
      }
      return connect.call(this, target, ...rest)
    }
    window.musicOutput = () => {
      const channels = window.outputs.filter(output => output.music), music = channels.at(-1)
      if (!music) return null
      const data = new Float32Array(music.meter.fftSize); music.meter.getFloatTimeDomainData(data)
      return { gain: music.node.gain.value, rms: Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length), channels: channels.length,
        closed: music.node.context.state === 'closed' }
    }
  })
}

const GAMES = [
  { name: 'Hard Vacuum', path: '/hard-vacuum', key: 'hard-vacuum:music',
    start: page => page.getByRole('button', { name: 'Launch expedition', exact: true }).click(),
    pause: page => page.keyboard.press('p'), paused: page => page.getByRole('dialog', { name: 'Expedition paused' }),
    resume: page => page.getByRole('button', { name: /^Resume/ }).click(), leave: page => page.getByRole('button', { name: 'Save & exit', exact: true }).click() },
  { name: 'Bumper Ball', path: '/bumper-ball', key: 'bumper-ball:music',
    start: page => page.getByRole('button', { name: 'Quick game', exact: true }).click(),
    pause: page => page.keyboard.press('p'), paused: page => page.getByRole('dialog', { name: 'Bumper Ball paused' }),
    resume: page => page.getByRole('button', { name: 'Resume', exact: true }).click(), leave: page => page.getByRole('button', { name: 'Back', exact: true }).click() },
  { name: 'Urban Fire', path: '/urban-fire', key: 'urban-fire:music',
    start: page => page.getByRole('button', { name: 'Deploy', exact: true }).click(),
    pause: page => page.keyboard.press('p'), paused: page => page.getByRole('dialog', { name: 'Paused' }),
    resume: page => page.getByRole('button', { name: 'Resume', exact: true }).click(), leave: page => page.getByRole('button', { name: 'Back', exact: true }).click() },
]

for (const game of GAMES) test(`${game.name} plays a song on its own channel, turned down and set from its pause menu`, async ({ page }) => {
  await meterMusic(page)
  const song = page.waitForResponse(response => response.url().endsWith('/music/songs/synth-demo.json') && response.ok())
  await page.goto(`${game.path}?music=synth-demo.json`)
  await game.start(page)
  await song
  const music = () => page.evaluate(() => window.musicOutput())
  // It fades in to its level and is heard.
  await expect.poll(async () => (await music())?.gain ?? 0, { timeout: 15_000 }).toBeGreaterThan(MUSIC_LEVEL * .95)
  await expect.poll(async () => (await music()).rms).toBeGreaterThan(MUSIC_LEVEL * .005)
  // Paused, it plays at 30%, and the menu sets the player's volume in tenths and mutes it.
  await game.pause(page)
  const paused = game.paused(page)
  await expect(paused).toBeVisible()
  await expect.poll(async () => (await music()).gain).toBeCloseTo(MUSIC_LEVEL * .3, 3)
  const volume = paused.getByRole('slider', { name: 'Music volume' }), mute = paused.getByRole('switch', { name: 'Mute music' })
  await expect(volume).toHaveValue('1')
  await volume.focus(); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft')
  await expect(volume).toHaveValue('0.8')
  await expect.poll(async () => (await music()).gain).toBeCloseTo(MUSIC_LEVEL * .3 * .8, 3)
  await mute.click()
  await expect(mute).toBeChecked()
  await expect.poll(async () => (await music()).gain).toBeLessThan(MUSIC_LEVEL * .001)
  await mute.click()
  await game.resume(page)
  await expect.poll(async () => (await music()).gain).toBeCloseTo(MUSIC_LEVEL * .8, 3)
  // Kept for this game alone, on this device.
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), game.key)).toEqual({ volume: .8, muted: false })
  expect(await page.evaluate(() => localStorage.getItem('jumping:music'))).toBeNull()
  expect((await music()).channels).toBe(1)
  // Leaving the game stops its music (Bumper Ball closes its audio context; the others fall silent).
  await game.pause(page); await game.leave(page)
  await expect(page).toHaveURL(/\/$/)
  await expect.poll(async () => { const { rms, closed } = await music(); return closed || rms === 0 }).toBe(true)
})

test('a game that chooses no song plays none, and its pause menu offers no music controls', async ({ page }) => {
  await meterMusic(page)
  const requested = []
  page.on('request', request => { if (request.url().includes('/music/songs/')) requested.push(request.url()) })
  await page.goto('/urban-fire?music=1')
  await page.getByRole('button', { name: 'Deploy', exact: true }).click()
  await page.keyboard.press('p')
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible()
  await expect(page.getByRole('slider', { name: 'Music volume' })).toHaveCount(0)
  await expect(page.getByRole('switch', { name: 'Mute music' })).toHaveCount(0)
  await page.waitForTimeout(500)
  expect(requested).toEqual([])
  expect(await page.evaluate(() => window.musicOutput())).toBeNull()
})

test('the arcade offers the music studio in development, and the old address leads to it', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Music studio', exact: true }).click()
  await expect(page).toHaveURL(/\/music$/)
  await expect(page.getByRole('heading', { name: 'Music studio' })).toBeVisible()
  await page.goto('/lab/music')
  await expect(page).toHaveURL(/\/music$/)
  await expect(page.getByRole('heading', { name: 'Music studio' })).toBeVisible()
})
