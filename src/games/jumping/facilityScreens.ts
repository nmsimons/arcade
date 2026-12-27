import { areaPassTarget } from './hubRules.ts'
import { DIGITAL_GREEN } from './digitalDisplay.ts'
import { DOT_ADVANCE, DOT_LINE, DOT_ROWS, dotTextWidth } from './dotText.ts'
import { drawScreenLines, type ScreenLine } from './screenLayer.ts'
import type { WorldPaint } from './worldPaint.ts'

/**
 * The facility's screens (docs/jumping-facility.md, The evaluation board and Course doors): plain steel cabinets
 * on the wall, each with dark glass in a slim frame and status lamps in it. The evaluation board is the big one,
 * with a lamp beside each wing's row; a level door's placard is a small one with a single lamp and three lines of
 * data.
 */
export interface BoardBox { x: number; y: number; w: number; h: number }

/** A line on the board: the heading (its label and value), a wing (its name and passes or SEALED), or a note. */
export type BoardRow =
  | { kind: 'heading'; label: string; value: string }
  | { kind: 'wing'; name: string; status: string; lamp: 'sealed' | 'open' | 'complete' }
  | { kind: 'note'; text: string }

/**
 * The board's rows, read from the lines the facility writes for it (`evaluationLines`): the heading first, then
 * a wing per line, `NAME n/m` or `NAME SEALED`. Any other line, such as the release notice or the studio's name
 * for the board, is a note.
 */
export function boardRows(lines: readonly string[]): BoardRow[] {
  return lines.map((line, i): BoardRow => {
    const heading = i === 0 && /^(EVALUATION) (.+)$/.exec(line)
    if (heading) return { kind: 'heading', label: heading[1], value: heading[2] }
    const wing = /^(.+) (SEALED|(\d+)\/(\d+))$/.exec(line)
    if (wing) return { kind: 'wing', name: wing[1], status: wing[2],
      lamp: wing[2] === 'SEALED' ? 'sealed' : +wing[3] >= areaPassTarget(+wing[4]) ? 'complete' : 'open' }
    return { kind: 'note', text: line }
  })
}

const STEEL = '#69746d', GLASS = '#0a100d'
const DIM = '#5d9a62'
const LAMP = { sealed: '#3b3328', open: '#e3ad48', complete: DIGITAL_GREEN }

/**
 * A cabinet's frame, in world units: its top rail, sides and bottom rail, the left side (wider where it holds a
 * column of lamps). The glass sits straight in it: no edge, bezel or outline, as doors and terrain have none.
 */
export interface Frame { top: number; side: number; bottom: number; lamps: number }
/** The evaluation board's: a slim frame, its left side wide enough for the wings' lamps. */
export const BOARD_FRAME: Frame = { top: 6, side: 6, bottom: 6, lamps: 15 }
/** A door placard's: a slim frame whose bottom rail holds its one lamp. */
export const PLACARD_FRAME: Frame = { top: 4, side: 4, bottom: 9, lamps: 4 }
/** A placard shows at most three lines, so its lettering stays full size. */
export const PLACARD_LINES = 3

/** A cabinet's glass, inside its frame, from its top-left. */
export function screenOf(b: BoardBox, f: Frame = BOARD_FRAME): BoardBox {
  const x = f.lamps, y = f.top
  return { x, y, w: Math.max(0, b.w - f.side - x), h: Math.max(0, b.h - f.bottom - y) }
}

interface Layout { size: number; pad: number; heading: number; rows: { row: BoardRow; y: number }[] }
/** Heading, gap and wing rows, fitted to the available glass. */
export function boardLayout(b: BoardBox, rows: readonly BoardRow[], fontSize = 14): Layout {
  const glass = screenOf(b), pad = Math.min(10, glass.w / 10, glass.h / 6)
  const body = rows.filter(row => row.kind !== 'heading').length, headed = rows[0]?.kind === 'heading'
  // The heading takes a line and a half (a gap under it); each other row a line.
  const lines = body + (headed ? 1.6 : 0), size = Math.max(6, Math.min(fontSize, (glass.h - pad * 2) / Math.max(1, lines) / 1.3))
  const line = size * 1.3, top = glass.y + pad
  let y = top
  const placed: Layout['rows'] = []
  for (const row of rows) {
    placed.push({ row, y })
    y += row.kind === 'heading' ? line * 1.6 : line
  }
  return { size, pad, heading: top, rows: placed }
}

/** A plain steel cabinet and its screen's dark glass, in cabinet-local units: two flat fills, no outlines. */
function drawCabinet(ctx: CanvasRenderingContext2D, b: BoardBox, f: Frame) {
  const screen = screenOf(b, f)
  ctx.fillStyle = STEEL; ctx.fillRect(0, 0, b.w, b.h)
  ctx.fillStyle = GLASS; ctx.fillRect(screen.x, screen.y, screen.w, screen.h)
}

/** A dot's size for lettering of this font size: the 7-dot capitals stand about as tall as the old face's. */
const DOT_PER_SIZE = .1
/** The evaluation board's dot at its usual 14 font size, in world units. */
export const BOARD_DOT = 14 * DOT_PER_SIZE
/** The widest row's dots: a label and its value with at least one character's gap between them. */
const rowDots = (row: BoardRow) => row.kind === 'note' ? dotTextWidth(row.text)
  : dotTextWidth(row.kind === 'heading' ? row.label : row.name) + DOT_ADVANCE + 1 + dotTextWidth(row.kind === 'heading' ? row.value : row.status)

/** Leave room for the value even on a narrow board. */
function readoutDot(b: BoardBox, layout: Layout) {
  const glass = screenOf(b)
  return Math.min(layout.size * DOT_PER_SIZE, (glass.w - layout.pad * 2) / Math.max(1, ...layout.rows.map(({ row }) => rowDots(row))))
}
/** A row's baseline: a font size under its top, or the lettering's height where its dots are bigger than that asks. */
const rowBase = (layout: Layout, y: number, dot: number) => y + Math.max(layout.size, DOT_ROWS * dot)

/** The lit parts: each row's dot lettering, sharp on the pixel grid (dotText.ts), and each wing's lamp. */
function drawReadout(ctx: CanvasRenderingContext2D, b: BoardBox, layout: Layout, dot: number) {
  const glass = screenOf(b), left = glass.x + layout.pad, right = glass.x + glass.w - layout.pad
  const lines: ScreenLine[] = []
  const text = (text: string, x: number, y: number, align: CanvasTextAlign, color: string) =>
    lines.push({ text, x, top: y - DOT_ROWS * dot, dot, align, color })
  for (const { row, y } of layout.rows) {
    const base = rowBase(layout, y, dot)
    if (row.kind === 'heading') { text(row.label, left, base, 'left', DIGITAL_GREEN); text(row.value, right, base, 'right', DIGITAL_GREEN) }
    else if (row.kind === 'wing') {
      const ink = row.lamp === 'sealed' ? DIM : DIGITAL_GREEN
      text(row.name, left, base, 'left', ink); text(row.status, right, base, 'right', ink)
    } else text(row.text, left, base, 'left', DIGITAL_GREEN)
  }
  drawScreenLines(ctx, glass, lines)
}

/** A lamp: an unlit lens, then lit amber while its wing or course is open, and green once complete. */
type LampState = 'sealed' | 'open' | 'complete'
interface Lamp { x: number; y: number; r: number }
const lampHousing = (ctx: CanvasRenderingContext2D, lamp: Lamp) => {
  ctx.fillStyle = LAMP.sealed; ctx.beginPath(); ctx.arc(lamp.x, lamp.y, lamp.r, 0, Math.PI * 2); ctx.fill()
}
const litLamp = (ctx: CanvasRenderingContext2D, lamp: Lamp, state: LampState) => {
  if (state === 'sealed') return
  ctx.fillStyle = LAMP[state]; ctx.beginPath(); ctx.arc(lamp.x, lamp.y, lamp.r, 0, Math.PI * 2); ctx.fill()
}
/** A wing's lamp, level with the middle of its row's lettering. */
function lampAt(layout: Layout, y: number, dot: number) {
  return { x: BOARD_FRAME.lamps / 2 + .5, y: rowBase(layout, y, dot) - layout.size * .38, r: Math.min(4, layout.size * .3) }
}
function drawLampHousings(ctx: CanvasRenderingContext2D, layout: Layout, dot: number) {
  for (const { row, y } of layout.rows) if (row.kind === 'wing') lampHousing(ctx, lampAt(layout, y, dot))
}
function drawLitLamps(ctx: CanvasRenderingContext2D, layout: Layout, dot: number) {
  for (const { row, y } of layout.rows) if (row.kind === 'wing') litLamp(ctx, lampAt(layout, y, dot), row.lamp)
}

/**
 * One evaluation board: `lines` from the facility (`evaluationLines`), none while it has nothing to show. The
 * cabinet receives the room's light; the screen's phosphor and lit lamps are emissive.
 */
export function drawEvaluationBoard(ctx: CanvasRenderingContext2D, board: BoardBox & { id: string }, lines: readonly string[], paint: WorldPaint, fontSize = 14) {
  const b = { x: board.x, y: board.y, w: board.w, h: board.h }, rows = boardRows(lines)
  ctx.save(); ctx.translate(b.x, b.y)
  const layout = boardLayout(b, rows, fontSize), dot = readoutDot(b, layout)
  paint(ctx, 0, () => {
    drawCabinet(ctx, b, BOARD_FRAME)
    drawLampHousings(ctx, layout, dot)
  }, true, { x: 0, y: 0, w: b.w, h: b.h })
  if (lines.length) paint(ctx, .65, () => {
    drawReadout(ctx, b, layout, dot)
    drawLitLamps(ctx, layout, dot)
  }, true, { x: 0, y: 0, w: b.w, h: b.h })
  ctx.restore()
}

/** Match the board at every zoom. */
export const PLACARD_DOT = BOARD_DOT
/** The dots across a placard's longest usual line, a best time under ten minutes. */
const PLACARD_WIDEST = dotTextWidth('TIME 0:00.00')
/** The dark glass around a placard's lettering, in dots, the same on every side. */
export const PLACARD_MARGIN = 4
/** A placard's cabinet as drawn, from the placard's top-left: its size, its glass, and its lettering's dot. */
export interface PlacardCabinet { w: number; h: number; glass: BoardBox; dot: number }
/** Fit three rows plus equal margins, even on an unlit placard. */
export function placardCabinet(b: BoardBox, lines: readonly string[] = []): PlacardCabinet {
  const f = PLACARD_FRAME, across = Math.max(PLACARD_WIDEST, ...lines.slice(0, PLACARD_LINES).map(dotTextWidth)) + PLACARD_MARGIN * 2
  const down = DOT_LINE * (PLACARD_LINES - 1) + DOT_ROWS + PLACARD_MARGIN * 2
  const room = Math.min((b.w - f.lamps - f.side) / across, (b.h - f.top - f.bottom) / down)
  const dot = Math.min(PLACARD_DOT, room)
  const x = f.lamps, y = f.top, w = across * dot, h = down * dot
  return { w: x + w + f.side, h: y + h + f.bottom, glass: { x, y, w, h }, dot }
}
/** Where a placard's lamp sits: in the middle of its cabinet's bottom rail. */
export const placardLamp = (cabinet: Pick<BoardBox, 'w' | 'h'>): Lamp => ({ x: Math.round(cabinet.w * .5), y: cabinet.h - PLACARD_FRAME.bottom / 2, r: 2.4 })
/**
 * A level door's placard: a small cabinet hung from `placard`'s top-left, fitted to its lettering
 * (`placardCabinet`), whose screen shows its course's data (`lines`, none while the door is dark; only the first
 * `PLACARD_LINES`) and whose lamp is dark while the door is dark, amber while its course is open, and green once it
 * is passed. Its lines sit a message screen's pitch apart (`DOT_LINE`).
 */
export function drawPlacard(ctx: CanvasRenderingContext2D, placard: BoardBox & { id: string }, lines: readonly string[], passed: boolean, paint: WorldPaint) {
  const shown = lines.slice(0, PLACARD_LINES)
  ctx.save(); ctx.translate(placard.x, placard.y)
  const cabinet = placardCabinet(placard, shown), { glass, dot } = cabinet, lamp = placardLamp(cabinet)
  const bounds = { x: 0, y: 0, w: cabinet.w, h: cabinet.h }
  paint(ctx, 0, () => {
    ctx.fillStyle = STEEL; ctx.fillRect(0, 0, cabinet.w, cabinet.h)
    ctx.fillStyle = GLASS; ctx.fillRect(glass.x, glass.y, glass.w, glass.h)
    lampHousing(ctx, lamp)
  }, true, bounds)
  if (shown.length) paint(ctx, .65, () => {
    const inset = PLACARD_MARGIN * dot
    drawScreenLines(ctx, glass, shown.map((text, i) => ({
      text, x: glass.x + inset, top: glass.y + inset + i * DOT_LINE * dot, dot, align: 'left', color: DIGITAL_GREEN,
    })))
    litLamp(ctx, lamp, passed ? 'complete' : 'open')
  }, true, bounds)
  ctx.restore()
}
