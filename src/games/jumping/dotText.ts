/**
 * Dot-matrix lettering for the facility's screens: message screens, the evaluation board and door placards.
 *
 * The world is drawn at a whole number of device pixels per canvas pixel and shown without smoothing
 * (lightingBudget.ts `crispPixelRatio`), so small antialiased text reads as a soft smudge. A screen instead lights a
 * grid of square dots, 5 wide and 7 high per character, like a real character display.
 *
 * A screen's dot keeps its size in world units at every zoom (at least one device pixel, so the lettering stays
 * legible when the camera is far out), so a message wraps, a placard's cabinet fits and a board's rows sit the same
 * whatever the window's size or the camera's zoom. When the screen is upright (no rotation) each lit run's edges are
 * then rounded onto the device pixel grid, measured from a line start that is on it, so the lettering is as sharp as
 * the canvas can draw it: a dot is the nearest whole number of pixels to its size, give or take one where its size
 * falls between. (Until December 10, 2026 the dot itself was rounded to whole pixels, so the lettering doubled or
 * halved in size as the zoom crossed a rounding boundary, and overran its screen at small scales.) The play camera
 * is placed on whole device pixels to match (UntitledJumpingGame.tsx). Dots are plain filled rectangles, so Canvas
 * and the WebGL recorder draw them alike.
 */

import { PIXEL_TOLERANCE, pixelGrid } from './pixelGrid.ts'

/** Columns, rows, and the advance from one character to the next (one dark column between), in dots. */
export const DOT_COLUMNS = 5, DOT_ROWS = 7, DOT_ADVANCE = 6
/** A line's height, in dots: the 7-dot character and a gap of 3 under it. */
export const DOT_LINE = 10

/** Each character's rows, top first, `#` lit. Lowercase shows as capitals, as on a character display. */
const GLYPHS: Record<string, readonly string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  3: ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '..#..', '.#...'],
  ':': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.....'],
  ';': ['.....', '.##..', '.##..', '.....', '.##..', '..#..', '.#...'],
  '/': ['.....', '....#', '...#.', '..#..', '.#...', '#....', '.....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '=': ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
  '_': ['.....', '.....', '.....', '.....', '.....', '.....', '#####'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  "'": ['..#..', '..#..', '.#...', '.....', '.....', '.....', '.....'],
  '"': ['.#.#.', '.#.#.', '.#.#.', '.....', '.....', '.....', '.....'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '[': ['.###.', '.#...', '.#...', '.#...', '.#...', '.#...', '.###.'],
  ']': ['.###.', '...#.', '...#.', '...#.', '...#.', '...#.', '.###.'],
  '<': ['...#.', '..#..', '.#...', '#....', '.#...', '..#..', '...#.'],
  '>': ['.#...', '..#..', '...#.', '....#', '...#.', '..#..', '.#...'],
  '%': ['##...', '##..#', '...#.', '..#..', '.#...', '#..##', '...##'],
  '#': ['.#.#.', '.#.#.', '#####', '.#.#.', '#####', '.#.#.', '.#.#.'],
  '*': ['.....', '..#..', '#.#.#', '.###.', '#.#.#', '..#..', '.....'],
  '&': ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'],
  '@': ['.###.', '#...#', '....#', '.##.#', '#.#.#', '#.#.#', '.###.'],
}
/** A character the font lacks shows as a solid block, so a missing glyph is noticed rather than silently dropped. */
const MISSING = ['#####', '#####', '#####', '#####', '#####', '#####', '#####']
const glyph = (char: string) => GLYPHS[char.toUpperCase()] ?? MISSING

/** Whether the font draws every character of `text` (lowercase as capitals). */
export const dotTextSupported = (text: string) => [...text].every(char => char === '\n' || GLYPHS[char.toUpperCase()] !== undefined)

/** A line's width in dots: each character's advance, less the dark column after the last. */
export const dotTextWidth = (text: string) => text.length ? text.length * DOT_ADVANCE - 1 : 0

const grid = pixelGrid

/**
 * Device pixels per world unit to size dots for instead of the context's own, or null for the context's. The level
 * studio sets it to the game's scale (playScale.ts) while it draws, so where the game's one-pixel floor enlarges a
 * dot, the studio's dot, and with it a placard's cabinet and where a message wraps, match the game's at the studio's
 * own zoom. The scale is per world unit: screens are drawn in world units (translated and turned, never scaled).
 */
let referenceScale: number | null = null
export const dotReferenceScale = () => referenceScale
/** Draw with dots sized for `scale` (or the context's own, for null) until `draw` returns. */
export function withDotReferenceScale<T>(scale: number | null, draw: () => T): T {
  const previous = referenceScale
  referenceScale = scale !== null && Number.isFinite(scale) && scale > 0 ? scale : null
  try { return draw() } finally { referenceScale = previous }
}

/**
 * The size of a dot in the context's units: `dot`, or less where `dots` dots must fit in `width`, the same at every
 * zoom. On an upright screen it is never less than one device pixel, so the lettering stays legible when the camera
 * is far out; only there does the zoom change its size.
 */
export function dotSize(ctx: CanvasRenderingContext2D, dot: number, width = Infinity, dots = 0) {
  const size = Math.min(dot, dots > 0 ? width / dots : Infinity)
  const scale = referenceScale ?? (grid(ctx).aligned ? grid(ctx).scale : null)
  return scale === null ? size : Math.max(size, 1 / scale)
}

/**
 * Lights `text` as dots of size `dot` (from `dotSize`), its cap top at `top`; `x` is its left edge, right edge or
 * centre by `align`. On an upright screen the line starts on a whole device pixel and each run's edges are rounded
 * to whole pixels from there (at least one pixel each way), so the lettering is sharp at its own size. The dots of a
 * run along a row are filled as one rectangle, and the whole line as one path.
 */
export function drawDotText(ctx: CanvasRenderingContext2D, text: string, x: number, top: number, dot: number, align: CanvasTextAlign = 'left') {
  const width = dotTextWidth(text) * dot
  let left = align === 'right' || align === 'end' ? x - width : align === 'center' ? x - width / 2 : x
  const g = grid(ctx)
  // Dots from the line's start to a run's edges, in the context's units: on the pixel grid when upright.
  let edge = (dots: number) => dots * dot
  if (g.aligned) {
    left = (Math.round(left * g.scale + g.e + PIXEL_TOLERANCE) - g.e) / g.scale
    top = (Math.round(top * g.scale + g.f + PIXEL_TOLERANCE) - g.f) / g.scale
    const pixels = dot * g.scale
    edge = dots => Math.round(dots * pixels + PIXEL_TOLERANCE) / g.scale
  }
  const span = (from: number, to: number): [number, number] => {
    const start = edge(from)
    return [start, Math.max(edge(to) - start, g.aligned ? 1 / g.scale : 0)]
  }
  ctx.beginPath()
  ;[...text].forEach((char, i) => {
    const rows = glyph(char), column = i * DOT_ADVANCE
    rows.forEach((row, r) => {
      const [y, h] = span(r, r + 1)
      for (let c = 0; c < DOT_COLUMNS; c++) {
        if (row[c] !== '#') continue
        let end = c
        while (end + 1 < DOT_COLUMNS && row[end + 1] === '#') end++
        const [x0, w] = span(column + c, column + end + 1)
        ctx.rect(left + x0, top + y, w, h)
        c = end
      }
    })
  })
  ctx.fill()
}

/** Breaks `text` into lines of at most `columns` characters: at its own line breaks, then between words. */
export function dotTextLines(text: string, columns: number) {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const word of paragraph.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (next.length <= columns || !line) line = next
      else { lines.push(line); line = word }
      while (line.length > columns) { lines.push(line.slice(0, columns)); line = line.slice(columns) }
    }
    lines.push(line)
  }
  return lines
}
