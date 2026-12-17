import { clamp, clear, distance } from '../../navigation.ts'
import type { Vector2 } from '../../types'
import { stretch } from '../craters.ts'
import { coast, level, type Region, type TerrainData } from '../region.ts'

export const surfaces = {
  shells: {
    name: 'Crater',
    key: 'C',
    rx: 33,
    ry: 33 * stretch,
    max: 160,
    help: 'A raised lip and a hollow center. The blast cuts through roads and curbs.',
  },
  rubble: {
    name: 'Debris',
    key: 'D',
    rx: 26,
    ry: 16,
    max: 120,
    help: 'Loose concrete and brick. The jeep can drive over the pile.',
  },
  rough: {
    name: 'Rough ground',
    key: 'G',
    rx: 96,
    ry: 58,
    max: 420,
    help: 'Uneven dirt slows the wheels and rocks the suspension.',
  },
}
export type Layer = keyof typeof surfaces
export const layers = Object.keys(surfaces) as Layer[]
export type Piece = Vector2 & { kind: Layer; rx: number; ry: number }
export type Handle = 'x' | 'y' | 'move' | 'add'
export const brush = (kind: Layer): Piece => ({ kind, x: 0, y: 0, rx: surfaces[kind].rx, ry: surfaces[kind].ry })

export function readTerrain(data: Partial<TerrainData>): Piece[] {
  const result: Piece[] = []
  for (const kind of layers) {
    // Missing layers are legacy street-only drafts. Empty arrays intentionally clear them.
    const list = data[kind] === undefined ? level[kind] : data[kind]
    if (!Array.isArray(list) || list.length > (kind === 'shells' ? 160 : 300)) throw Error('Too many terrain features')
    for (const row of list) {
      if (!Array.isArray(row) || row.length !== (kind === 'shells' ? 3 : 4) || !row.every(Number.isFinite))
        throw Error('Invalid terrain')
      const [x, y, rx, ry = rx * stretch] = row
      if (
        x < 0 ||
        y < 0 ||
        x > coast ||
        y > level.height ||
        rx < 8 ||
        rx > surfaces[kind].max ||
        (kind !== 'shells' && (ry < 8 || ry > surfaces[kind].max))
      )
        throw Error('Invalid terrain dimensions')
      result.push({ kind, x, y, rx, ry })
    }
  }
  return result
}
export function writeTerrain(pieces: Piece[]): TerrainData {
  const result: TerrainData = { shells: [], rubble: [], rough: [] }
  for (const { kind, x, y, rx, ry } of pieces) result[kind].push(kind === 'shells' ? [x, y, rx] : [x, y, rx, ry])
  return result
}

export function handles(a: Piece) {
  return ([-1, 1] as const).flatMap((sign) => [
    { x: a.x + a.rx * sign, y: a.y, mode: 'x' as const },
    { x: a.x, y: a.y + a.ry * sign, mode: 'y' as const },
  ])
}

export function pickPiece(pieces: Piece[], p: Vector2, zoom: number) {
  let hit: number | undefined,
    best = Infinity
  pieces.forEach((a, i) => {
    const d = Math.hypot((p.x - a.x) / a.rx, (p.y - a.y) / a.ry)
    if ((d <= 1 || distance(p, a) * zoom < 6) && a.rx * a.ry <= best) {
      best = a.rx * a.ry
      hit = i
    }
  })
  return hit
}
export function center(a: Piece, p: Vector2, grid: number): Piece {
  const step = grid || 1
  return {
    ...a,
    x: clamp(Math.round(p.x / step) * step, 0, coast),
    y: clamp(Math.round(p.y / step) * step, 0, level.height),
  }
}
export function resizePiece(a: Piece, p: Vector2, handle: Exclude<Handle, 'move'>): Piece {
  const size = (n: number) => clamp(Math.round(Math.abs(n)), 8, surfaces[a.kind].max)
  const dx = p.x - a.x,
    dy = p.y - a.y
  if (a.kind === 'shells') {
    const rx = size(handle === 'y' ? dy / stretch : handle === 'x' ? dx : Math.hypot(dx, dy / stretch))
    return { ...a, rx, ry: rx * stretch }
  }
  return { ...a, rx: handle === 'y' ? a.rx : size(dx), ry: handle === 'x' ? a.ry : size(dy) }
}

export function approach(region: Region, a: Piece) {
  const obstacles = [...region.banks, ...region.blocks, ...region.vehicles]
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8,
      c = Math.cos(angle),
      s = Math.sin(angle)
    const run = 1 / Math.hypot(c / a.rx, s / a.ry) + 72
    const p = { x: a.x - run * c, y: a.y - run * s, angle }
    if (
      p.x >= 16 &&
      p.y >= 16 &&
      p.x < coast - 16 &&
      p.y < level.height - 16 &&
      clear(p, a, obstacles, 14) &&
      !level.patrols.some(([, x, y]) => distance(p, { x: +x, y: +y }) < 50)
    )
      return p
  }
}
