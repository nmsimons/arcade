import { DOT_ADVANCE, DOT_LINE, DOT_ROWS, dotSize, dotTextLines, drawDotText } from './dotText.ts'
import type { NamedObject } from './objectNames.ts'
import { drawLabStamp } from '../../branding/lab.ts'
import { DIGITAL_GREEN, drawDigitalHousing } from './digitalDisplay.ts'
import { paintNormally } from './worldPaint.ts'
import { drawSubpixelRaster } from './subpixelRaster.ts'
import { labStampWear } from './stampWear.ts'
import { wallWear, type WallWear } from './wallWear.ts'
import { clearGraffitiMarks, GRAFFITI_FADED, GRAFFITI_THINNEST, graffitiMarks, type GraffitiMarks } from './graffitiWear.ts'
import type { WorldPaint } from './worldPaint.ts'
/** A non-solid text area, positioned by its top-left corner in world coordinates. */
export interface WallText extends NamedObject {
  x: number; y: number; w: number; h: number
  text: string; fontSize: number; align: 'left' | 'center' | 'right'
  rotation?: number // Clockwise degrees around the center of the text area.
  style?: 'official' | 'graffiti' | 'lab-stamp' | 'terminal'
  /** Official lettering's ink at night, which only the facility's door names have (hub.ts). Never in a level's file. */
  nightInk?: string
}
export const WALL_TEXT_COLOR = '#718074'
export const OFFICIAL_FONT = 'UJG Official'
export const WALL_TEXT_FONT = `"${OFFICIAL_FONT}", sans-serif`
/** Message screens, the evaluation board and placards letter in a bundled monospace (Share Tech Mono). */
export const SCREEN_FONT = 'UJG Screen'
export const MESSAGE_SCREEN_FONT = `"${SCREEN_FONT}", ui-monospace, monospace`
export const GRAFFITI_FONT = 'UJG Graffiti'
export const GRAFFITI_COLOR = '#94433f'
export const NIGHT_GRAFFITI_COLOR = '#f4d35e'
export const WALL_TEXT_LINE_HEIGHT = 1.3
export const MESSAGE_SCREEN_COLOR = DIGITAL_GREEN
export const MESSAGE_SCREEN_PADDING = 12

export function wallTextPoint(text: WallText, x: number, y: number) {
  const angle = (text.rotation ?? 0) * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle)
  return { x: text.x + text.w / 2 + (x - text.w / 2) * c - (y - text.h / 2) * s,
    y: text.y + text.h / 2 + (x - text.w / 2) * s + (y - text.h / 2) * c }
}
export function wallTextLocalPoint(text: WallText, x: number, y: number) {
  const angle = (text.rotation ?? 0) * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle)
  const dx = x - text.x - text.w / 2, dy = y - text.y - text.h / 2
  return { x: text.w / 2 + dx * c + dy * s, y: text.h / 2 - dx * s + dy * c }
}
export function wallTextBounds(text: WallText) {
  const angle = (text.rotation ?? 0) * Math.PI / 180, c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle))
  const w = text.w * c + text.h * s, h = text.w * s + text.h * c
  return { x: text.x + (text.w - w) / 2, y: text.y + (text.h - h) / 2, w, h }
}
/** Keep the rotated area inside the room, including after resizing near a wall. */
export function fitWallText(text: WallText, width: number, height: number): WallText {
  const center = { x: text.x + text.w / 2, y: text.y + text.h / 2 }
  const angle = (text.rotation ?? 0) * Math.PI / 180, c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle))
  const divide = (n: number, d: number) => d < 1e-10 ? Infinity : n / d
  const h = Math.max(24, Math.min(text.h, 1200, divide(width - 40 * c, s), divide(height - 40 * s, c)))
  const w = Math.max(40, Math.min(text.w, 2000, divide(width - h * s, c), divide(height - h * c, s)))
  const fitted = { ...text, x: center.x - w / 2, y: center.y - h / 2, w, h }
  const bounds = wallTextBounds(fitted)
  fitted.x += Math.max(0, Math.min(width - bounds.w, bounds.x)) - bounds.x
  fitted.y += Math.max(0, Math.min(height - bounds.h, bounds.y)) - bounds.y
  return fitted
}

/** Preserve explicit line breaks; wrap words and split words wider than the area. */
export function wallTextLines(text: string, width: number, measure: (text: string) => number): string[] {
  const lines: string[] = []
  for (const paragraph of text.replace(/\r\n?/g, '\n').split('\n')) {
    let line = ''
    for (const word of paragraph.trim().split(/[ \t]+/)) {
      const candidate = line ? `${line} ${word}` : word
      if (measure(candidate) <= width) { line = candidate; continue }
      if (line) { lines.push(line); line = '' }
      for (const character of word) {
        if (line && measure(line + character) > width) { lines.push(line); line = '' }
        line += character
      }
    }
    lines.push(line)
  }
  return lines
}

let layouts = new WeakMap<WallText, { text: string; width: number; font: string; scale: number; lines: string[]; baseline: number }>()
const capitalAscents = new Map<string, number>()
export function clearWallTextLayouts() { layouts = new WeakMap(); capitalAscents.clear(); clearGraffitiMarks() }
function capitalAscent(ctx: CanvasRenderingContext2D, font: string, size: number) {
  const saved = capitalAscents.get(font)
  if (saved !== undefined) return saved
  const metrics = ctx.measureText('M')
  let ascent = metrics.actualBoundingBoxAscent
  // Some font rasterizers report an outline ascent several pixels above the
  // visible capital. Calibrate once on a small scratch canvas, never by reading
  // the game canvas or scanning text on every frame. Bound both memory and cache.
  const width = Math.ceil(metrics.width + 8), height = Math.ceil(size * 2 + 8)
  if (typeof document !== 'undefined' && width * height <= 1_000_000) {
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height
    const sample = canvas.getContext('2d', { willReadFrequently: true })!
    const baseline = Math.ceil(size * 1.5) + 4
    sample.font = font; sample.textBaseline = 'alphabetic'; sample.fillText('M', 4, baseline)
    const pixels = sample.getImageData(0, 0, width, height).data
    ink: for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (pixels[(y * width + x) * 4 + 3] > 100) {
      ascent = baseline - y; break ink
    }
    canvas.width = canvas.height = 0
  }
  if (capitalAscents.size >= 64) capitalAscents.delete(capitalAscents.keys().next().value!)
  capitalAscents.set(font, ascent)
  return ascent
}
const screenContents = new WeakMap<WallText, WallText>()
/** Screen geometry uses the same authored area, rotation, clipping and text layout as signs. */
export function messageScreenContent(text: WallText): WallText {
  const pad = Math.min(MESSAGE_SCREEN_PADDING, text.w / 8, text.h / 5)
  let content = screenContents.get(text)
  if (!content || content.text !== text.text || content.w !== text.w - pad * 2 || content.h !== text.h - pad * 2
    || content.fontSize !== text.fontSize || content.align !== text.align) {
    content = { x: pad, y: pad, w: text.w - pad * 2, h: text.h - pad * 2,
      text: text.text, fontSize: text.fontSize, align: text.align, style: 'official' }
    screenContents.set(text, content)
  }
  return content
}
/** A message screen as drawn: how far its housing reaches past its authored area on every side, its dot, its lines and their pitch. */
export interface MessageScreenLayout { growX: number; growY: number; dot: number; step: number; lines: string[] }
/**
 * Lays a message out in dots with every word whole and every line on the screen. Dots are whole canvas pixels, so on a
 * coarse canvas (a small window at one device pixel a point) the authored size can round up until a long word breaks
 * and the last line drops off. The dot then shrinks a pixel at a time, and where one pixel is still too big the
 * housing grows evenly around the message, as a placard's does. A message too long for its screen at its authored
 * size is the author's to fix: its dots shrink, but its housing stays as authored.
 */
export function messageScreenLayout(ctx: CanvasRenderingContext2D, text: WallText): MessageScreenLayout {
  const content = messageScreenContent(text)
  const longest = Math.max(1, ...content.text.split(/\s+/).map(word => word.length))
  const at = (dot: number, width: number) => {
    const lines = dotTextLines(content.text, Math.max(1, Math.floor((width / dot + 1 + 1e-9) / DOT_ADVANCE)))
    const step = Math.max(DOT_LINE, Math.round(content.fontSize * WALL_TEXT_LINE_HEIGHT / dot)) * dot
    // What the message needs of the content area: its longest word across, and from the area's top to its last dot.
    return { dot, lines, step, across: (longest * DOT_ADVANCE - 1) * dot, down: content.fontSize * .25 + (lines.length - 1) * step + DOT_ROWS * dot }
  }
  const fits = (layout: ReturnType<typeof at>) => layout.across <= content.w + 1e-6 && layout.down <= content.h + 1e-6
  const authored = content.fontSize * .1
  let layout = at(dotSize(ctx, authored), content.w)
  while (!fits(layout)) {
    const smaller = dotSize(ctx, layout.dot, layout.dot * .95, 1)
    // Lettering turned off the pixel grid shrinks smoothly, and stops before it is too small to read.
    if (smaller >= layout.dot || smaller < authored * .4) break
    layout = at(smaller, content.w)
  }
  let growX = 0, growY = 0
  if (!fits(layout) && fits(at(authored, content.w))) {
    growX = Math.max(0, layout.across - content.w) / 2
    layout = at(layout.dot, content.w + growX * 2)
    growY = Math.max(0, layout.down - content.h) / 2
  }
  return { growX, growY, dot: layout.dot, step: layout.step, lines: layout.lines }
}

function drawMessageScreen(ctx: CanvasRenderingContext2D, text: WallText, paint: WorldPaint) {
  ctx.save(); ctx.translate(text.x + text.w / 2, text.y + text.h / 2); ctx.rotate((text.rotation ?? 0) * Math.PI / 180)
  const layout = messageScreenLayout(ctx, text), w = text.w + layout.growX * 2, h = text.h + layout.growY * 2
  ctx.translate(-w / 2, -h / 2)
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip()
  paint(ctx, 0, () => drawDigitalHousing(ctx, w, h), true, { x: 0, y: 0, w, h })
  const authored = messageScreenContent(text), content = { ...authored, w: authored.w + layout.growX * 2, h: authored.h + layout.growY * 2 }
  // Dot lettering (dotText.ts), sharp on the pixel grid when the screen is upright.
  paint(ctx, .65, () => drawScreenMessage(ctx, content, layout), true, { x: content.x, y: content.y, w: content.w, h: content.h })
  ctx.restore()
}

/**
 * A message screen's lettering: lit dots, wrapped to the screen's width at the author's line breaks and between
 * words, and placed as its printed lettering was (the cap top a quarter of the font size down, lines
 * WALL_TEXT_LINE_HEIGHT apart, in whole dots).
 */
function drawScreenMessage(ctx: CanvasRenderingContext2D, content: WallText, { dot, step, lines }: MessageScreenLayout) {
  const x = content.align === 'center' ? content.x + content.w / 2 : content.align === 'right' ? content.x + content.w : content.x
  // Clip a dot wider than the text area: a dot rounded onto the pixel grid may start a fraction past its edge.
  ctx.save(); ctx.beginPath(); ctx.rect(content.x - dot, content.y - dot, content.w + dot * 2, content.h + dot * 2); ctx.clip()
  ctx.fillStyle = MESSAGE_SCREEN_COLOR
  const top = content.y + content.fontSize * .25
  for (let i = 0; i < lines.length && i * step < content.h; i++) drawDotText(ctx, lines[i], x, top + i * step, dot, content.align)
  ctx.restore()
}

/**
 * Readable phosphor is confined to the screen; ordinary lettering still follows room light. L.A.B. stamps wear
 * with the room's stains (`wear`, from `wallWear(level)`).
 */
export function drawWallTexts(ctx: CanvasRenderingContext2D, texts: readonly WallText[], nightMode = false, paint: WorldPaint = paintNormally, wear: WallWear = wallWear()) {
  for (const text of texts) {
    if (text.style === 'terminal') drawMessageScreen(ctx, text, paint)
    // A door's night ink shows its own color, whatever the light on the wall.
    else paint(ctx, nightMode && text.nightInk ? 1 : 0, () => drawPrintedWallTexts(ctx, [text], nightMode, undefined, wear))
  }
}
/**
 * Wall art (an L.A.B. stamp, lettering, or graffiti with its drips and worn ink), with the transform already at its
 * area's top-left corner, drawn through a cached raster placed at its exact sub-pixel position
 * (subpixelRaster.ts), so it moves with the wall rather than a pixel at a time. `key` and `art` name everything
 * else the drawing depends on: when either changes, the raster is redrawn.
 */
function drawRastered(ctx: CanvasRenderingContext2D, text: WallText, key: string, art: object | null, paint: (target: CanvasRenderingContext2D) => void) {
  drawSubpixelRaster(ctx, text, 'art', { x: 0, y: 0, w: text.w, h: text.h }, key, art, paint)
}

/** An L.A.B. stamp, worn with the room (`labStampWear`). */
function drawStamp(ctx: CanvasRenderingContext2D, text: WallText, ink: string, wear?: WallWear) {
  const worn = labStampWear(text, wear)
  drawRastered(ctx, text, ink, worn, target => {
    target.beginPath(); target.rect(0, 0, text.w, text.h); target.clip()
    drawLabStamp(target, 0, 0, text.w, text.h, ink, worn)
  })
}

/**
 * Painted graffiti: its lettering and drips, with flaked marks cut out and faded patches thinned (`graffitiMarks`).
 * `letter` draws the lettering at the target's transform. The clips share only their edges, so no paint is laid
 * twice where they meet.
 */
function paintGraffiti(target: CanvasRenderingContext2D, text: WallText, ink: string, marks: GraffitiMarks, letter: (target: CanvasRenderingContext2D) => void) {
  target.beginPath(); target.rect(0, 0, text.w, text.h); target.clip()
  if (marks.gone) target.clip(marks.gone, 'evenodd')
  const paint = () => {
    letter(target)
    if (marks.drips) { target.fillStyle = ink; target.fill(marks.drips) }
  }
  if (marks.faded && marks.thinnest && marks.unfaded) {
    target.save(); target.clip(marks.unfaded, 'evenodd'); paint(); target.restore()
    target.save(); target.clip(marks.faded, 'evenodd'); target.globalAlpha *= GRAFFITI_FADED; paint(); target.restore()
    target.save(); target.clip(marks.thinnest); target.globalAlpha *= GRAFFITI_THINNEST; paint(); target.restore()
  } else paint()
}

function drawPrintedWallTexts(ctx: CanvasRenderingContext2D, texts: readonly WallText[], nightMode = false, ink?: string, wear?: WallWear) {
  for (const text of texts) {
    ctx.save(); ctx.translate(text.x + text.w / 2, text.y + text.h / 2); ctx.rotate((text.rotation ?? 0) * Math.PI / 180)
    ctx.translate(-text.w / 2, -text.h / 2)
    if (text.style === 'lab-stamp') {
      drawStamp(ctx, text, nightMode ? NIGHT_GRAFFITI_COLOR : GRAFFITI_COLOR, wear)
      ctx.restore(); continue
    }
    const graffiti = text.style === 'graffiti'
    const transform = ctx.getTransform(), scale = Math.hypot(transform.c, transform.d) || 1
    const font = graffiti ? `400 ${text.fontSize * scale}px "${GRAFFITI_FONT}", cursive`
      : `400 ${text.fontSize * scale}px ${WALL_TEXT_FONT}`
    ctx.font = font
    ctx.fillStyle = ink ?? (graffiti ? nightMode ? NIGHT_GRAFFITI_COLOR : GRAFFITI_COLOR : nightMode && text.nightInk || WALL_TEXT_COLOR); ctx.textAlign = text.align; ctx.textBaseline = 'alphabetic'
    let layout = layouts.get(text)
    if (!layout || layout.text !== text.text || layout.width !== text.w || layout.font !== font || layout.scale !== scale) {
      // Safari's top baseline includes extra font ascent. Anchor to measured ink
      // instead, retaining the established capital-letter inset for each style.
      // Font hinting changes with size. Measure and draw the same pixel-sized
      // font, converting its layout back to world units for wrapping and zoom.
      const ascent = capitalAscent(ctx, font, text.fontSize * scale) / scale
      const baseline = ascent + text.fontSize * (graffiti ? 1 / 3 : .25)
      layout = { text: text.text, width: text.w, font, scale, lines: wallTextLines(text.text, text.w, value => ctx.measureText(value).width / scale), baseline }
      layouts.set(text, layout)
    }
    const x = text.align === 'center' ? text.w / 2 : text.align === 'right' ? text.w : 0
    const lineHeight = text.fontSize * WALL_TEXT_LINE_HEIGHT
    const lines = layout.lines, baseline = layout.baseline, fill = ctx.fillStyle
    // Avoid measuring a large hinted font then stretching a differently hinted
    // small font. Keep rotation and the existing world-space clip intact.
    const letter = (target: CanvasRenderingContext2D) => {
      target.save(); target.font = font; target.fillStyle = fill; target.textAlign = text.align; target.textBaseline = 'alphabetic'
      target.scale(1 / scale, 1 / scale)
      for (let i = 0; i < lines.length && i * lineHeight < text.h; i++) target.fillText(lines[i], x * scale, (i * lineHeight + baseline) * scale)
      target.restore()
    }
    if (graffiti && !ink) {
      const marks = graffitiMarks(text, { w: text.w, h: text.h, fontSize: text.fontSize, align: text.align, lines, baseline, font: `"${GRAFFITI_FONT}", cursive` },
        lineHeight, wear)
      drawRastered(ctx, text, `${fill}:${font}:${baseline}`, marks, target => paintGraffiti(target, text, String(fill), marks, letter))
    } else {
      // Signs too: drawn straight in, Canvas would put each line's baseline on the pixel grid.
      drawRastered(ctx, text, `${fill}:${font}:${baseline}:${lines.join('\n')}`, null, target => {
        target.beginPath(); target.rect(0, 0, text.w, text.h); target.clip()
        letter(target)
      })
    }
    ctx.restore()
  }
}
