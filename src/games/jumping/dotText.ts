/** Screen layouts use world units. Only the start of a line snaps to the
 * drawing surface, so moving the camera cannot change a word's width. */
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

export function dotTextLeft(text: string, x: number, dot: number, align: CanvasTextAlign) {
  const width = dotTextWidth(text) * dot
  return align === 'right' || align === 'end' ? x - width : align === 'center' ? x - width / 2 : x
}

/** Fill a row's adjacent dots as one rectangle, and each line as one path. */
export function drawDotText(ctx: CanvasRenderingContext2D, text: string, x: number, top: number, dot: number, align: CanvasTextAlign = 'left') {
  let left = dotTextLeft(text, x, dot, align)
  const g = pixelGrid(ctx)
  if (g.aligned) {
    left = (Math.round(left * g.scale + g.e + PIXEL_TOLERANCE) - g.e) / g.scale
    top = (Math.round(top * g.scale + g.f + PIXEL_TOLERANCE) - g.f) / g.scale
  }
  ctx.beginPath()
  dotRuns(text, (x, y, w) => ctx.rect(left + x * dot, top + y * dot, w * dot, dot))
  ctx.fill()
}

export function dotRuns(text: string, emit: (x: number, y: number, w: number) => void) {
  ;[...text].forEach((char, i) => {
    const rows = glyph(char), x0 = i * DOT_ADVANCE
    rows.forEach((row, r) => {
      for (let c = 0; c < DOT_COLUMNS; c++) {
        if (row[c] !== '#') continue
        let end = c
        while (end + 1 < DOT_COLUMNS && row[end + 1] === '#') end++
        emit(x0 + c, r, end - c + 1)
        c = end
      }
    })
  })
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
