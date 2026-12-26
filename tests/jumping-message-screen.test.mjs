import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { DOT_ROWS, dotTextWidth } from '../src/games/jumping/dotText.ts'
import { messageScreenContent, messageScreenLayout } from '../src/games/jumping/wallText.ts'
import { playWorldScale } from '../src/games/jumping/playScale.ts'

const context = (scale, turn = 0) => ({ getTransform: () => ({ a: scale * Math.cos(turn), b: scale * Math.sin(turn), c: -scale * Math.sin(turn), d: scale * Math.cos(turn), e: 13.4, f: 7.7 }) })
const directory = new URL('../public/levels/jumping/', import.meta.url)
const levels = readdirSync(directory).filter(file => file.endsWith('.jump-level.json')).map(file => JSON.parse(readFileSync(new URL(file, directory), 'utf8')))
const terminals = levels.flatMap(level => (level.texts ?? []).filter(text => text.style === 'terminal').map(text => ({ level, text })))
const words = text => text.split(/\s+/).filter(Boolean)
function checkWhole(text, scale, turn) {
  const layout = messageScreenLayout(context(scale, turn), text), content = messageScreenContent(text), where = `${text.name} at ${scale}`
  assert.deepEqual(words(layout.lines.join(' ')), words(text.text), `${where}: every word whole, none missing`)
  assert.ok(Math.max(...layout.lines.map(dotTextWidth)) * layout.dot <= content.w + layout.growX * 2 + 1e-6, `${where}: lines fit across`)
  assert.ok(text.fontSize * .25 + (layout.lines.length - 1) * layout.step + DOT_ROWS * layout.dot <= content.h + layout.growY * 2 + 1e-6, `${where}: the last line is on the screen`)
  return layout
}

test('every terminal in the collection shows its whole message at every size the game is drawn at', () => {
  assert.ok(terminals.length >= 2)
  for (const { level, text } of terminals) {
    for (let scale = .3; scale <= 3; scale += .01) checkWhole(text, scale)
    // Including the windows where the first story text broke, at one device pixel a point, and phones and Retina.
    for (const [w, h, dpr] of [[1280, 800, 1], [1366, 650, 1], [1440, 900, 1], [1680, 920, 1], [1920, 1080, 1], [1440, 900, 2], [844, 390, 3], [390, 844, 3]])
      checkWhole(text, playWorldScale(level, w, h, dpr, 2))
  }
})

test('a terminal is drawn as authored wherever its message fits, and grows only as far as one-pixel dots need', () => {
  const text = terminals.find(({ text }) => text.w === 130).text
  for (const scale of [.7, .9, 1.33, 1.8, 2]) assert.deepEqual([messageScreenLayout(context(scale), text).growX, messageScreenLayout(context(scale), text).growY], [0, 0], `at ${scale}`)
  const coarse = messageScreenLayout(context(.5), text)
  assert.equal(coarse.dot, 2, 'one canvas pixel')
  assert.equal(coarse.growX * 2, dotTextWidth('CONNECTION:') * 2 - messageScreenContent(text).w)
  assert.equal(coarse.growY, 0)
})

test('a turned terminal shrinks its dots smoothly, and one too long for its own size keeps its housing', () => {
  const text = { x: 0, y: 0, w: 130, h: 60, text: 'OPERATOR CONNECTION:\nNO RESPONSE', fontSize: 14, align: 'left', style: 'terminal', name: 'turned' }
  assert.equal(checkWhole(text, .5, .1).growX, 0)
  const crowded = { ...text, h: 40, text: 'A MESSAGE FAR TOO LONG FOR THE SMALL SCREEN IT WAS PUT ON, WHICH ONLY ITS AUTHOR CAN SHORTEN' }
  const layout = messageScreenLayout(context(1), crowded)
  assert.deepEqual([layout.growX, layout.growY], [0, 0])
})
