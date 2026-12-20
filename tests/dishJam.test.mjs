import test from 'node:test'
import assert from 'node:assert/strict'
import { address, blocker, cells, loads, occupant, placement, play, preview, score, start } from '../src/games/dishJam/puzzle.ts'

const run = (state, actions) => actions.split(' ').reduce(play, state)
const ready = game => score(game.load, game.board).solved
function landing(game) {
  const view = preview(game)
  return placement(game, view, score(game.load, view.board))
}

test('a long dish marks the last visible slot when turned off the rack', () => {
  const held = run(start(loads[4]), 'select right right')
  assert.equal(landing(held).outside, true)
  assert.ok(landing(held).conflicts.every(p => address(p) === 'C1'))
  const turned = play(held, 'turn')
  assert.equal(landing(turned).kind, 'fit')
  assert.deepEqual(landing(turned).footprint.map(address), ['C1', 'C2', 'C3'])
  assert.equal(landing(play(turned, 'cycle')), undefined)
})

test('preview warns only about blocked water involving the held dish on either rack', () => {
  const pan = run(start(loads[1]), 'select select')
  const bowl = play(pan, { index: 3 })
  assert.equal(landing(bowl).kind, 'dry')
  assert.deepEqual(landing(bowl).dry.map(address), ['A1'])
  const placed = play(bowl, 'select')
  assert.equal(landing(placed), undefined)
  const blue = play(placed, 'select')
  assert.equal(landing(blue).kind, 'fit')
  const red = play(placed, { rack: 'lower', point: { x: 0, y: 0 } })
  assert.deepEqual(landing(red).dry.map(address), ['A1'])
  assert.equal(landing(play(red, 'down')).kind, 'fit')
})

test('Tea for One accepts either direction, rejects overhangs and keeps the grabbed handle fixed', () => {
  const held = run(start(loads[0]), 'select turn')
  assert.equal(preview(held).conflicts.length, 1)
  assert.equal(play(held, 'select'), held)
  const placed = run(held, 'turn right select')
  assert.equal(blocker(placed.board, { x: 0, y: 0 }), undefined)
  assert.equal(blocker(placed.board, { x: 1, y: 0 }), 'red')
  const win = run(placed, 'select select')
  assert.ok(ready(win))
  const pivot = run(win, 'cycle cycle cycle select turn')
  assert.equal(pivot.hand.part, 1)
  assert.equal(address(cells('red', preview(pivot).pose)[1]), 'A1')
  assert.deepEqual(play(pivot, 'cancel').board, win.board)
})

test('Double Dip has seven bowl placements. Turning the red pan opens B2–C2 alone', () => {
  const pans = run(start(loads[1]), 'select down right turn turn select select right right turn select select select')
  const possibilities = board => {
    const fits = []
    for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) for (const turn of [0, 1]) {
      const bowl = { x, y, turn }
      const points = cells('bowl', bowl)
      if (points.some(p => p.y >= 2 || p.x >= 3)) continue
      fits.push(score(loads[1], { ...board, bowl }).solved ? points.map(address).join('-') : null)
    }
    return fits
  }
  assert.deepEqual(possibilities(pans.board), Array(7).fill(null))
  const miss = run(pans, 'select right down select')
  assert.deepEqual(score(miss.load, miss.board), { loaded: 4, reached: 3, solved: false, dry: [{ dish: 'bowl', by: 'red', point: { x: 1, y: 1 } }] })
  const held = run(miss, 'cycle cycle select turn turn left')
  assert.deepEqual(possibilities(preview(held).board).filter(Boolean), ['B2-C2'])
  const win = play(held, 'select')
  assert.deepEqual(win.board, preview(held).board)
  assert.ok(ready(win))
  assert.deepEqual(play(win, 'undo').board, miss.board)
  assert.deepEqual(run(win, 'undo redo').board, win.board)
})

test('Bake Sale uses an empty corner, three open loops and four separate wells', () => {
  const win = run(start(loads[2]), [
    'select right right turn turn select',
    'select down down turn turn turn select',
    'select down right right turn turn select',
    'select right down down select',
    'select select',
  ].join(' '))
  assert.ok(ready(win))
  const held = run(win, 'select right down')
  assert.equal(score(win.load, preview(held).board).dry.length, 3)
  assert.deepEqual(play(held, 'undo').board, win.board)
  assert.deepEqual(run(win, 'reset undo').board, win.board)
  assert.deepEqual(run(win, 'reset undo redo').board, {})
  const returned = run(win, 'select cycle select')
  assert.equal(returned.board.tin, undefined)
  assert.deepEqual(play(returned, 'undo').board, win.board)
  const changed = run(returned, 'undo left select right select')
  assert.equal(changed.future.length, 0)
  assert.equal(ready(changed), false)
})

test('a handle claims a slot even though it passes water', () => {
  const overlap = run(start(loads[1]), 'select select select up right')
  assert.deepEqual(preview(overlap).conflicts.map(address), ['B1'])
  assert.equal(play(overlap, 'select'), overlap)
  assert.deepEqual(run(overlap, 'cancel undo').board, {})
})

test('the grill occupies three slots but only its center passes water in every orientation', () => {
  for (let turn = 0; turn < 4; turn++) {
    const board = { grill: { x: 2, y: 2, turn } }
    const points = cells('grill', board.grill)
    assert.deepEqual(points.map(p => blocker(board, p)), ['grill', undefined, 'grill'])
    assert.deepEqual(occupant(board, 'lower', points[1]), { id: 'grill', part: 1 })
  }
})

test('the relish dish leaves a corner open and turns around the grabbed well', () => {
  const initial = play(start(loads[4]), { index: 4 })
  const placed = play(initial, 'select')
  assert.deepEqual(cells('relish', placed.board.relish).map(address), ['A1', 'B1', 'A2'])
  assert.equal(occupant(placed.board, 'upper', { x: 1, y: 1 }), undefined)
  const held = play(placed, { rack: 'upper', point: { x: 1, y: 0 } })
  const turned = play(held, 'turnBack')
  assert.deepEqual(cells('relish', preview(turned).pose).map(address), ['B2', 'B1', 'C2'])
  assert.deepEqual(run(turned, 'select undo').board, placed.board)
})

test('a blocked mug does not mark the egg cups dry', () => {
  const board = { red: { x: 0, y: 0, turn: 0 }, mug: { x: 0, y: 0, turn: 0 }, eggs: { x: 0, y: 1, turn: 0 } }
  const result = score(loads[3], board)
  assert.equal(result.reached, 2)
  assert.deepEqual(result.dry.map(d => d.dish), ['mug'])
})
