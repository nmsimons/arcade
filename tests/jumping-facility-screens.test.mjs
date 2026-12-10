import test from 'node:test'
import assert from 'node:assert/strict'
import { BOARD_FRAME, PLACARD_FRAME, PLACARD_LINES, PLACARD_MARGIN, boardLayout, boardRows, drawEvaluationBoard, drawPlacard, placardCabinet, placardLamp, screenOf } from '../src/games/jumping/facilityScreens.ts'
import { DIGITAL_GREEN } from '../src/games/jumping/digitalDisplay.ts'
import { drawDotText } from '../src/games/jumping/dotText.ts'

// The facility's screens (facilityScreens.ts): the evaluation board, a cabinet with a screen of rows and a lamp per
// wing, and level doors' placards, small cabinets with one lamp and two lines of data. Both are plain steel.
const LINES = ['EVALUATION 14 / 33', 'BOOT CAMP 8/8', 'FREIGHT 5/6', 'CONSTRUCTION 1/4', 'GRAVITY SEALED', 'SECURITY SEALED', 'PUZZLES SEALED', 'ASSESSMENT SEALED']
const BOARD = { id: 'evaluation', x: 770, y: 950, w: 460, h: 250 }

function recorder(scale = 1) {
  const calls = []
  let exposure = null
  const ctx = { fillStyle: '', strokeStyle: '', font: '', textAlign: 'left', textBaseline: 'alphabetic', shadowColor: '', shadowBlur: 0,
    getTransform: () => ({ a: scale, b: 0, c: 0, d: scale, e: 0, f: 0 }) }
  for (const name of ['save', 'restore', 'beginPath', 'moveTo', 'lineTo', 'closePath', 'rect', 'clip', 'translate', 'scale', 'roundRect'])
    ctx[name] = (...args) => calls.push([name, exposure, ...args])
  ctx.fillRect = (x, y, w, h) => calls.push(['fillRect', exposure, ctx.fillStyle, { x, y, w, h }])
  ctx.arc = (x, y, r) => calls.push(['arc', exposure, ctx.fillStyle, { x, y, r }])
  ctx.fill = () => calls.push(['fill', exposure, ctx.fillStyle])
  ctx.fillText = (text, x, y) => calls.push(['fillText', exposure, ctx.fillStyle, text, x, y])
  const paint = (_ctx, level, draw) => { const before = exposure; exposure = level; draw(); exposure = before }
  return { ctx, calls, paint }
}
/**
 * The lettering a recording lit: each line of dot text is one path of squares (dotText.ts), read back as the string
 * whose dots, drawn at the origin, are the same squares moved. Returns [text or null, exposure, ink, dot, top, left].
 */
function lettering(calls, candidates) {
  const lines = []
  let open = null
  for (const c of calls) {
    if (c[0] === 'beginPath') open = []
    else if (c[0] === 'rect' && open) open.push(c.slice(2))
    else if (c[0] === 'clip') open = null
    else if (c[0] === 'fill' && open?.length) {
      const dot = Math.min(...open.map(r => r[3])), x = Math.min(...open.map(r => r[0])), y = Math.min(...open.map(r => r[1]))
      const key = rects => rects.map(r => r.map(v => Math.round(v * 1000) / 1000).join()).sort().join('|')
      const actual = key(open.map(([rx, ry, w, h]) => [rx - x, ry - y, w, h]))
      const text = candidates.find(candidate => {
        const twin = recorder(); drawDotText(twin.ctx, candidate, 0, 0, dot)
        const rects = twin.calls.filter(t => t[0] === 'rect').map(t => t.slice(2))
        const tx = Math.min(...rects.map(r => r[0])), ty = Math.min(...rects.map(r => r[1]))
        return key(rects.map(([rx, ry, w, h]) => [rx - tx, ry - ty, w, h])) === actual
      }) ?? null
      lines.push([text, c[1], c[2], dot, y, x]); open = null
    }
  }
  return lines
}
const draw = (lines = LINES, board = BOARD) => {
  const r = recorder(); drawEvaluationBoard(r.ctx, board, lines, r.paint); return r.calls
}

test('the board reads the facility\'s lines as a heading, a row per wing with its lamp, and notes', () => {
  assert.deepEqual(boardRows(LINES).slice(0, 5), [
    { kind: 'heading', label: 'EVALUATION', value: '14 / 33' },
    { kind: 'wing', name: 'BOOT CAMP', status: '8/8', lamp: 'complete' },
    { kind: 'wing', name: 'FREIGHT', status: '5/6', lamp: 'open' },
    { kind: 'wing', name: 'CONSTRUCTION', status: '1/4', lamp: 'open' },
    { kind: 'wing', name: 'GRAVITY', status: 'SEALED', lamp: 'sealed' },
  ])
  assert.deepEqual(boardRows(['EVALUATION COMPLETE', 'UNIT RELEASED FOR DISPATCH', 'MOVEMENT WING 2/2']), [
    { kind: 'heading', label: 'EVALUATION', value: 'COMPLETE' },
    { kind: 'note', text: 'UNIT RELEASED FOR DISPATCH' },
    { kind: 'wing', name: 'MOVEMENT WING', status: '2/2', lamp: 'complete' },
  ])
  // The studio shows the board's name alone.
  assert.deepEqual(boardRows(['Evaluation board']), [{ kind: 'note', text: 'Evaluation board' }])
})

test('every row fits on the glass, shrinking to fit a small board, and the lamps sit in the frame beside them', () => {
  for (const board of [BOARD, { ...BOARD, w: 300, h: 150 }]) {
    const rows = boardRows(['EVALUATION COMPLETE', 'UNIT RELEASED FOR DISPATCH', ...LINES.slice(1)]), layout = boardLayout(board, rows), glass = screenOf(board)
    for (const { y } of layout.rows) assert.ok(y >= glass.y && y + layout.size * 1.3 <= glass.y + glass.h + 1e-9, `row at ${y} on ${board.w}x${board.h}`)
    assert.ok(layout.size <= 14)
    assert.ok(glass.x >= BOARD_FRAME.lamps, 'the lamp column is clear of the glass')
  }
  assert.ok(boardLayout({ ...BOARD, h: 150 }, boardRows(LINES)).size < boardLayout(BOARD, boardRows(LINES)).size)
})

test('the screen and lit lamps are emissive; the cabinet and the wall under it take the room\'s light', () => {
  const calls = draw(), lit = calls.filter(c => c[1] === .65)
  const expected = ['EVALUATION', '14 / 33', ...LINES.slice(1).flatMap(line => { const at = line.lastIndexOf(' '); return [line.slice(0, at), line.slice(at + 1)] })]
  const read = lettering(calls, expected)
  assert.deepEqual(read.map(line => line[0]), expected)
  assert.ok(read.every(line => line[1] === .65), 'all lettering is emissive')
  assert.equal(new Set(read.map(line => line[3])).size, 1, 'every row in one dot size')
  // Boot Camp is complete, Freight and Construction open; sealed wings have no lit lamp.
  const lamps = lit.filter(c => c[0] === 'arc').map(c => c[2])
  assert.deepEqual(lamps, [DIGITAL_GREEN, '#e3ad48', '#e3ad48'])
  assert.equal(calls.filter(c => c[0] === 'rect' && c[1] !== .65).length, 0, 'no lettering outside the emissive layer')
  assert.equal(calls.filter(c => c[0] === 'fillText').length, 0, 'dots, not a font')
  // A board with nothing to show is dark glass.
  assert.equal(draw([]).filter(c => c[1] === .65).length, 0)
})

test('a board is a plain cabinet: nothing drawn outside it, and the same whatever its id', () => {
  assert.deepEqual(draw(), draw(LINES, { ...BOARD, id: 'other' }))
  for (const c of draw().filter(c => c[0] === 'fillRect')) {
    const { x, y, w, h } = c[3]
    // Drawn from the board's top-left: no ears, conduit or stains on the wall around it.
    assert.ok(x >= 0 && y >= 0 && x + w <= BOARD.w + 1e-9 && y + h <= BOARD.h + 1e-9, `${JSON.stringify(c[3])} is inside the board`)
  }
  // No outlines, as doors and terrain have none: the frame and the glass are two flat fills, and lamps are lenses alone.
  const unlit = calls => calls.filter(c => c[1] === 0)
  assert.deepEqual(unlit(draw()).filter(c => c[0] === 'fillRect').map(c => c[2]), ['#69746d', '#0a100d'])
  assert.deepEqual(unlit(placard([], false)).filter(c => c[0] === 'fillRect').map(c => c[2]), ['#69746d', '#0a100d'])
  assert.equal(unlit(draw()).filter(c => c[0] === 'arc').length, LINES.length - 1, 'one unlit lens per wing, no ring around it')
  assert.equal(draw().filter(c => c[0] === 'fillRect' && c[1] === .65).length, 0, 'no rule under the heading')
})

// As hub.ts `placardBounds` hangs one beside a level door: the most room it has.
const PLACARD = { id: 'door', x: 382, y: 840, w: 135, h: 70 }
const placard = (lines, passed, scale = 1) => {
  const r = recorder(scale); drawPlacard(r.ctx, PLACARD, lines, passed, r.paint); return r.calls
}
const cabinet = (scale = 1, lines = []) => placardCabinet(recorder(scale).ctx, PLACARD, lines)
const WORDS = ['TIME 1:23.45', 'GRADE A', 'ATTEMPTS 12', 'TIME --', 'GRADE --', 'ATTEMPTS 0', 'EXTRA']

test('a placard shows its course\'s lines on its glass, and its lamp is green once passed, amber while open, dark while the door is', () => {
  const lit = calls => calls.filter(c => c[1] === .65)
  const { glass } = cabinet(), lamp = placardLamp(cabinet())
  const open = lit(placard(['TIME --', 'GRADE --', 'ATTEMPTS 0'], false)), read = lettering(open, WORDS)
  assert.deepEqual(read.map(line => line[0]), ['TIME --', 'GRADE --', 'ATTEMPTS 0'])
  // Lettered from the cabinet's corner (here at scale 1), within the glass.
  for (const [, , , dot, top] of read) assert.ok(top > glass.y && top + 7 * dot <= glass.y + glass.h, `cap top ${top}`)
  assert.deepEqual(open.filter(c => c[0] === 'arc').map(c => [c[2], c[3].x, c[3].y]), [['#e3ad48', lamp.x, lamp.y]])
  assert.deepEqual(lit(placard(['TIME 0:31.20', 'GRADE B', 'ATTEMPTS 3'], true)).filter(c => c[0] === 'arc').map(c => c[2]), [DIGITAL_GREEN])
  assert.equal(lit(placard([], false)).length, 0, 'a dark door\'s placard is dark glass and an unlit lamp')
  assert.ok(lamp.y - lamp.r > glass.y + glass.h && lamp.y + lamp.r < cabinet().h, 'the lamp sits in the bottom rail')
})

test('a placard shows three lines at its full size, never shrinking to fit more, in a cabinet the same whatever it shows', () => {
  const lit = lines => lettering(placard(lines, true, 2.1), WORDS)
  const three = lit(['TIME 1:23.45', 'GRADE A', 'ATTEMPTS 12']), four = lit(['TIME 1:23.45', 'GRADE A', 'ATTEMPTS 12', 'EXTRA'])
  assert.equal(PLACARD_LINES, 3)
  assert.deepEqual(four, three, 'a fourth line is not drawn')
  assert.deepEqual(lit(['TIME --'])[0], lit(['TIME --', 'GRADE --', 'ATTEMPTS 0'])[0], 'one line or three, the lettering is the same size and place')
  const steel = calls => calls.filter(c => c[0] === 'fillRect').map(c => c[3])
  assert.deepEqual(steel(placard([], false, 2.1)), steel(placard(['TIME 1:23.45', 'GRADE A', 'ATTEMPTS 12'], true, 2.1)), 'a dark placard is the same size')
})

test('a placard letters at the evaluation board\'s size, its glass fitted round its lines with the same margin on every side', () => {
  // The play camera's usual scales: a level wider than the window at about 2.1 device pixels a unit on a Retina
  // laptop, a hub a little narrower at about 2.25, a narrow one at about 2.5, and about 1.05 on a 1x display.
  for (const [scale, pixels] of [[2.1, 3], [2.25, 3], [2.53, 4], [1.05, 1]]) {
    const passed = ['TIME 1:23.45', 'GRADE A', 'ATTEMPTS 12'], fresh = ['TIME --', 'GRADE --', 'ATTEMPTS 0']
    const read = [...lettering(placard(passed, true, scale), WORDS), ...lettering(placard(fresh, false, scale), WORDS)]
    assert.deepEqual(read.map(line => line[0]), [...passed, ...fresh])
    const px = v => Math.round(v * scale * 1000) / 1000
    assert.deepEqual([...new Set(read.map(line => px(line[3])))], [pixels], `${pixels} device pixels a dot on every placard at ${scale}`)
    const r = recorder(scale); drawEvaluationBoard(r.ctx, BOARD, LINES, r.paint)
    assert.equal(px(lettering(r.calls, [])[0][3]), pixels, `the board's dots match at ${scale}`)
    const fit = cabinet(scale, passed), { glass } = fit, [first, , last] = read, margin = PLACARD_MARGIN * pixels
    assert.ok(Number.isInteger(px(glass.x)) && Number.isInteger(px(glass.y)) && Number.isInteger(px(glass.w)) && Number.isInteger(px(glass.h)), `the glass on whole pixels at ${scale}`)
    assert.deepEqual([px(first[5] - glass.x), px(first[4] - glass.y), px(glass.x + glass.w - (first[5] + 71 * first[3])), px(glass.y + glass.h - (last[4] + 7 * last[3]))],
      [margin, margin, margin, margin], `left, top, right and bottom margins at ${scale}`)
    assert.ok(fit.w <= PLACARD.w && fit.h <= PLACARD.h, `inside the placard's room at ${scale}`)
  }
  // Where the room is short, the dot shrinks a pixel at a time and the cabinet stays inside it.
  const tight = placardCabinet(recorder(2.1).ctx, { x: 0, y: 0, w: 110, h: 70 })
  assert.ok(tight.w <= 110 && Math.round(tight.dot * 2.1) === 2)
})

test('the level studio sizes a placard as the game does, at any zoom of its own', async () => {
  const { withDotReferenceScale } = await import('../src/games/jumping/dotText.ts')
  // The game at 1.05 canvas pixels a unit (a Retina laptop at the 2x art pixel); the studio zoomed out and in.
  const game = cabinet(1.05, ['BOOT CAMP', 'TIME 0:42.17'])
  for (const studio of [.3, .55, 1.7, 3.2]) {
    const drawn = withDotReferenceScale(1.05, () => cabinet(studio, ['BOOT CAMP', 'TIME 0:42.17']))
    assert.equal(drawn.dot, game.dot, `dot at studio zoom ${studio}`)
    assert.ok(Math.abs(drawn.w - game.w) < 1 && Math.abs(drawn.h - game.h) < 1, `cabinet at studio zoom ${studio}: ${drawn.w}x${drawn.h} against ${game.w}x${game.h}`)
  }
  // Without it, the studio's own zoom picks the dot, and the cabinet's size with it.
  assert.notEqual(cabinet(.3).w, game.w)
})

test('where whole pixels make the board\'s dots bigger than its rows ask, the rows make room for them', () => {
  // December 10, 2026: rounded up (to one pixel far out, on a 1x screen at the 2x art pixel, or to two at 1.07 and
  // above on a Retina one), the board's dots outgrew its row spacing and its rows ran into each other.
  const rows = scale => {
    const r = recorder(scale); drawEvaluationBoard(r.ctx, BOARD, LINES, r.paint)
    const lines = [], open = []
    for (const c of r.calls) {
      if (c[0] === 'beginPath') open.length = 0
      else if (c[0] === 'rect') open.push(c.slice(2))
      else if (c[0] === 'fill' && open.length && c[1] === .65) lines.push([Math.min(...open.map(q => q[1])), Math.max(...open.map(q => q[1] + q[3]))])
    }
    return lines
  }
  for (const scale of [.3, .4, .5, .65, 1.07, 1.2]) {
    // Each row's lettering (its label and its value share a row) is clear of the next row's.
    const lines = rows(scale), tops = [...new Set(lines.map(([top]) => top))].sort((a, b) => a - b)
    assert.ok(tops.length > 1, `rows drawn at ${scale}`)
    const bottomOf = top => Math.max(...lines.filter(l => l[0] === top).map(l => l[1]))
    for (let i = 1; i < tops.length; i++) assert.ok(bottomOf(tops[i - 1]) < tops[i], `rows ${i - 1} and ${i} apart at ${scale}`)
  }
})
