import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { DOT_ROWS, dotTextWidth } from '../src/games/jumping/dotText.ts'
import { messageScreenContent, messageScreenLayout } from '../src/games/jumping/wallText.ts'
const directory = new URL('../public/levels/jumping/', import.meta.url)
const levels = readdirSync(directory).filter(file => file.endsWith('.jump-level.json')).map(file => JSON.parse(readFileSync(new URL(file, directory), 'utf8')))
const terminals = levels.flatMap(level => (level.texts ?? []).filter(text => text.style === 'terminal').map(text => ({ level, text })))
const words = text => text.split(/\s+/).filter(Boolean)
function checkWhole(text) {
  const layout = messageScreenLayout(text), content = messageScreenContent(text), where = text.name
  assert.deepEqual(words(layout.lines.join(' ')), words(text.text), `${where}: every word whole, none missing`)
  assert.ok(Math.max(...layout.lines.map(dotTextWidth)) * layout.dot <= content.w + 1e-6, `${where}: lines fit across`)
  assert.ok(text.fontSize * .25 + (layout.lines.length - 1) * layout.step + DOT_ROWS * layout.dot <= content.h + 1e-6, `${where}: the last line is on the screen`)
  return layout
}

test('every built-in terminal fits its entire message at the authored size without growing the cabinet', () => {
  assert.ok(terminals.length >= 2)
  for (const { text } of terminals) {
    const layout = checkWhole(text)
    assert.equal(layout.dot, text.fontSize * .1)
    assert.deepEqual(checkWhole({ ...text, rotation: 15 }), layout)
  }
})

test('a message too wide for its housing shrinks only as much as needed for whole words', () => {
  const text = { x: 0, y: 0, w: 106, h: 100, text: 'OPERATOR CONNECTION:\nNO RESPONSE', fontSize: 14, align: 'left', style: 'terminal', name: 'turned' }
  const layout = checkWhole(text)
  assert.ok(layout.dot < 1.4)
  assert.ok(layout.dot / .95 * dotTextWidth('CONNECTION:') > messageScreenContent(text).w)
})
