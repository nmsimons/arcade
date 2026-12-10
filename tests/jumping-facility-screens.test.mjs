import test from 'node:test'
import assert from 'node:assert/strict'
import { BOARD_DOT, BOARD_FRAME, PLACARD_DOT, PLACARD_FRAME, PLACARD_LINES, PLACARD_MARGIN, boardLayout, boardRows, drawEvaluationBoard, drawPlacard, placardCabinet, placardLamp, screenOf } from '../src/games/jumping/facilityScreens.ts'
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
 * The lettering a recording lit at `scale` with dots of `dot`: each line of dot text is one path of rectangles
 * (dotText.ts), read back as the string whose dots, drawn at the origin at the same scale, are the same rectangles
 * moved. Returns [text or null, exposure, ink, dot, top, left].
 */
function lettering(calls, candidates, dot = BOARD_DOT, scale = 1) {
  const lines = []
  let open = null
  for (const c of calls) {
    if (c[0] === 'beginPath') open = []
    else if (c[0] === 'rect' && open) open.push(c.slice(2))
    else if (c[0] === 'clip') open = null
    else if (c[0] === 'fill' && open?.length) {
      const x = Math.min(...open.map(r => r[0])), y = Math.min(...open.map(r => r[1]))
      const key = rects => rects.map(r => r.map(v => Math.round(v * 1000) / 1000).join()).sort().join('|')
      const actual = key(open.map(([rx, ry, w, h]) => [rx - x, ry - y, w, h]))
      const text = candidates.find(candidate => {
        const twin = recorder(scale); drawDotText(twin.ctx, candidate, 0, 0, dot)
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
  // Read back with the board's dot, every row is a whole line of text: one dot size for them all.
  assert.ok(read.every(line => line[3] === BOARD_DOT), 'every row in one dot size')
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
  const open = lit(placard(['TIME --', 'GRADE --', 'ATTEMPTS 0'], false)), read = lettering(open, WORDS, cabinet().dot)
  assert.deepEqual(read.map(line => line[0]), ['TIME --', 'GRADE --', 'ATTEMPTS 0'])
  // Lettered from the cabinet's corner (here at scale 1), within the glass.
  for (const [, , , dot, top] of read) assert.ok(top > glass.y && top + 7 * dot <= glass.y + glass.h, `cap top ${top}`)
  assert.deepEqual(open.filter(c => c[0] === 'arc').map(c => [c[2], c[3].x, c[3].y]), [['#e3ad48', lamp.x, lamp.y]])
  assert.deepEqual(lit(placard(['TIME 0:31.20', 'GRADE B', 'ATTEMPTS 3'], true)).filter(c => c[0] === 'arc').map(c => c[2]), [DIGITAL_GREEN])
  assert.equal(lit(placard([], false)).length, 0, 'a dark door\'s placard is dark glass and an unlit lamp')
  assert.ok(lamp.y - lamp.r > glass.y + glass.h && lamp.y + lamp.r < cabinet().h, 'the lamp sits in the bottom rail')
})

test('a placard shows three lines at its full size, never shrinking to fit more, in a cabinet the same whatever it shows', () => {
  const lit = lines => lettering(placard(lines, true, 2.1), WORDS, cabinet(2.1).dot, 2.1)
  const three = lit(['TIME 1:23.45', 'GRADE A', 'ATTEMPTS 12']), four = lit(['TIME 1:23.45', 'GRADE A', 'ATTEMPTS 12', 'EXTRA'])
  assert.equal(PLACARD_LINES, 3)
  assert.deepEqual(four, three, 'a fourth line is not drawn')
  assert.deepEqual(lit(['TIME --'])[0], lit(['TIME --', 'GRADE --', 'ATTEMPTS 0'])[0], 'one line or three, the lettering is the same size and place')
  const steel = calls => calls.filter(c => c[0] === 'fillRect').map(c => c[3])
  assert.deepEqual(steel(placard([], false, 2.1)), steel(placard(['TIME 1:23.45', 'GRADE A', 'ATTEMPTS 12'], true, 2.1)), 'a dark placard is the same size')
})

test('a placard letters at the evaluation board\'s size at every zoom, its glass fitted round its lines with the same margin on every side', () => {
  // The play camera's scales: about 0.9 to 1.3 canvas pixels a unit on a Retina screen at the 2x art pixel (the
  // default), 2.1 to 2.5 there at Auto, and the steps between. December 10, 2026: the dot was rounded to whole pixels,
  // so a placard's lettering and cabinet doubled as the zoom crossed 1.07 (1 pixel a dot to 2).
  const passed = ['TIME 1:23.45', 'GRADE A', 'ATTEMPTS 12'], fresh = ['TIME --', 'GRADE --', 'ATTEMPTS 0']
  // Its size unrounded: the glass 79 dots across (the 71 of the widest line and the margins) and 35 down, in its frame.
  const steel = { w: PLACARD_FRAME.lamps + 79 * PLACARD_DOT + PLACARD_FRAME.side, h: PLACARD_FRAME.top + 35 * PLACARD_DOT + PLACARD_FRAME.bottom }
  for (const scale of [.89, 1.05, 1.1, 1.33, 2.1, 2.25, 2.53]) {
    const fit = cabinet(scale, passed), { glass, dot } = fit
    assert.equal(dot, PLACARD_DOT, `the board's dot at ${scale}`)
    const read = [...lettering(placard(passed, true, scale), WORDS, dot, scale), ...lettering(placard(fresh, false, scale), WORDS, dot, scale)]
    assert.deepEqual(read.map(line => line[0]), [...passed, ...fresh])
    const r = recorder(scale); drawEvaluationBoard(r.ctx, BOARD, LINES, r.paint)
    assert.equal(lettering(r.calls, ['EVALUATION'], BOARD_DOT, scale)[0][0], 'EVALUATION', `the board's dots match at ${scale}`)
    // The same cabinet whatever the zoom, to within the pixel its glass is rounded to.
    assert.ok(Math.abs(fit.w - steel.w) * scale <= 1 + 1e-9 && Math.abs(fit.h - steel.h) * scale <= 1 + 1e-9, `cabinet ${fit.w}x${fit.h} at ${scale}`)
    const px = v => Math.round(v * scale * 1000) / 1000
    assert.ok(Number.isInteger(px(glass.x)) && Number.isInteger(px(glass.y)) && Number.isInteger(px(glass.w)) && Number.isInteger(px(glass.h)), `the glass on whole pixels at ${scale}`)
    const [first, , last] = read, margin = PLACARD_MARGIN * dot
    for (const [side, gap] of Object.entries({ left: first[5] - glass.x, top: first[4] - glass.y,
      right: glass.x + glass.w - (first[5] + 71 * dot), bottom: glass.y + glass.h - (last[4] + 7 * dot) }))
      assert.ok(Math.abs(gap - margin) * scale <= 1 + 1e-9, `${side} margin ${gap} at ${scale}`)
    assert.ok(fit.w <= PLACARD.w && fit.h <= PLACARD.h, `inside the placard's room at ${scale}`)
  }
  assert.equal(PLACARD_DOT, BOARD_DOT)
  // Where the room is short, the dot shrinks to fit and the cabinet stays inside it.
  const tight = placardCabinet(recorder(2.1).ctx, { x: 0, y: 0, w: 110, h: 70 })
  assert.ok(tight.w <= 110 + 1 / 2.1 && tight.dot < PLACARD_DOT)
  // Far out, a dot is still a whole pixel, so the lettering stays legible.
  assert.equal(cabinet(.5).dot, 2)
})

test('the level studio sizes a placard as the game does, at any zoom of its own', async () => {
  const { withDotReferenceScale } = await import('../src/games/jumping/dotText.ts')
  // The game at 0.5 canvas pixels a unit (a 1x screen at the 2x art pixel), where its one-pixel floor makes a dot 2
  // units, and at 1.05 (a Retina laptop); the studio zoomed out and in.
  for (const scale of [.5, 1.05]) {
    const game = cabinet(scale, ['BOOT CAMP', 'TIME 0:42.17'])
    for (const studio of [.3, .55, 1.7, 3.2]) {
      const drawn = withDotReferenceScale(scale, () => cabinet(studio, ['BOOT CAMP', 'TIME 0:42.17']))
      assert.equal(drawn.dot, game.dot, `dot at studio zoom ${studio} for the game at ${scale}`)
      assert.ok(Math.abs(drawn.w - game.w) < 1 / scale && Math.abs(drawn.h - game.h) < 1 / scale,
        `cabinet at studio zoom ${studio}: ${drawn.w}x${drawn.h} against ${game.w}x${game.h}`)
    }
  }
  // Without it, the studio's own zoom sets the one-pixel floor, and the cabinet's size with it.
  assert.notEqual(cabinet(.3).w, cabinet(1.05).w)
})

test('the board letters at the same size at every zoom, and far out its rows make room for their one-pixel dots', () => {
  // December 10, 2026: the dot was rounded to whole pixels, so the board's lettering doubled as the zoom crossed 1.07,
  // and on a 1x screen at the 2x art pixel (0.3 to 0.65 canvas pixels a unit) its rows ran into each other.
  const rows = scale => {
    const r = recorder(scale); drawEvaluationBoard(r.ctx, BOARD, LINES, r.paint)
    const lines = [], open = []
    for (const c of r.calls) {
      if (c[0] === 'beginPath') open.length = 0
      else if (c[0] === 'rect') open.push(c.slice(2))
      else if (c[0] === 'fill' && open.length && c[1] === .65)
        lines.push([Math.min(...open.map(q => q[0])), Math.min(...open.map(q => q[1])), Math.max(...open.map(q => q[1] + q[3]))])
    }
    return lines
  }
  const height = lines => lines.map(([, top, bottom]) => bottom - top)
  const reference = rows(1.05)
  for (const scale of [.75, .89, 1.1, 1.33, 2.1, 2.53]) {
    const lines = rows(scale)
    assert.equal(lines.length, reference.length)
    // Each is rounded to its own pixels, within a pixel of where its dots put it: so within a pixel at each scale.
    const near = (a, b) => Math.abs(a - b) <= 1 / scale + 1 / 1.05 + 1e-9
    lines.forEach(([x, top], i) => assert.ok(near(x, reference[i][0]) && near(top, reference[i][1]), `line ${i} in place at ${scale}`))
    height(lines).forEach((h, i) => assert.ok(near(h, height(reference)[i]), `line ${i} the same height at ${scale}`))
  }
  for (const scale of [.3, .4, .5, .65]) {
    // Each row's lettering (its label and its value share a row) is clear of the next row's.
    const tops = [...new Set(rows(scale).map(([, top]) => top))].sort((a, b) => a - b)
    const lines = rows(scale), bottomOf = top => Math.max(...lines.filter(l => l[1] === top).map(l => l[2]))
    for (let i = 1; i < tops.length; i++) assert.ok(bottomOf(tops[i - 1]) < tops[i], `rows ${i - 1} and ${i} apart at ${scale}`)
  }
})
