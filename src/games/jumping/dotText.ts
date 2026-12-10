/**
 * Dot-matrix lettering for the facility's screens: message screens, the evaluation board and door placards.
 *
 * The world is drawn at a whole number of device pixels per canvas pixel and shown without smoothing
 * (lightingBudget.ts `crispPixelRatio`), so small antialiased text reads as a soft smudge. A screen instead lights a
 * grid of square dots, 5 wide and 7 high per character, like a real character display. When the screen is upright
 * (no rotation) each dot is a whole number of device pixels and sits on the device pixel grid, so the lettering is
 * as sharp as the canvas can draw it at any zoom; the play camera is placed on whole device pixels to match
 * (UntitledJumpingGame.tsx). Dots are plain filled squares, so Canvas and the WebGL recorder draw them alike.
 *
 * Rounding makes the lettering's size follow the scale a little; the camera's zoom changes only with the window or
 * the level, so it holds still through play. A dot that kept its world size exactly would be uneven (a mix of one- and two-pixel
 * columns), and zooms where it is whole pixels are too far apart to snap the camera to (docs/jumping-campaign.md).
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
 * studio sets it to the game's scale (playScale.ts) while it draws, so a screen's dot, and with it a placard's
 * cabinet and where a message wraps, come out as the game draws them at the studio's zoom; the dots then fall
 * between the studio's pixels, which is fine for editing. The scale is per world unit: screens are drawn in world
 * units (translated and turned, never scaled).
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
 * The size of a dot in the context's units, near `dot` and never wider than lets `dots` dots fit in `width`. On an
 * upright screen it is a whole number of device pixels (at least one), so every dot lands on the pixel grid.
 */
export function dotSize(ctx: CanvasRenderingContext2D, dot: number, width = Infinity, dots = 0) {
  const fit = dots > 0 ? width / dots : Infinity
  if (referenceScale !== null) return wholePixelDot(dot, fit, referenceScale)
  const g = grid(ctx)
  if (!g.aligned) return Math.min(dot, fit)
  return wholePixelDot(dot, fit, g.scale)
}
/** The dot nearest `dot` that is a whole number of pixels (at least one) at `scale` pixels a unit, within `fit`. */
function wholePixelDot(dot: number, fit: number, scale: number) {
  let pixels = Math.max(1, Math.round(dot * scale))
  while (pixels > 1 && pixels / scale > fit + 1e-9) pixels--
  return pixels / scale
}

/**
 * Lights `text` as dots of size `dot` (from `dotSize`), its cap top at `top`; `x` is its left edge, right edge or
 * centre by `align`. On an upright screen the line starts on a whole device pixel. The dots of a run along a row
 * are filled as one rectangle, and the whole line as one path.
 */
export function drawDotText(ctx: CanvasRenderingContext2D, text: string, x: number, top: number, dot: number, align: CanvasTextAlign = 'left') {
  const width = dotTextWidth(text) * dot
  let left = align === 'right' || align === 'end' ? x - width : align === 'center' ? x - width / 2 : x
  const g = grid(ctx)
  if (g.aligned) {
    left = (Math.round(left * g.scale + g.e + PIXEL_TOLERANCE) - g.e) / g.scale
    top = (Math.round(top * g.scale + g.f + PIXEL_TOLERANCE) - g.f) / g.scale
  }
  ctx.beginPath()
  ;[...text].forEach((char, i) => {
    const rows = glyph(char), x0 = left + i * DOT_ADVANCE * dot
    rows.forEach((row, r) => {
      for (let c = 0; c < DOT_COLUMNS; c++) {
        if (row[c] !== '#') continue
        let end = c
        while (end + 1 < DOT_COLUMNS && row[end + 1] === '#') end++
        ctx.rect(x0 + c * dot, top + r * dot, (end - c + 1) * dot, dot)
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
