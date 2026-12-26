import {
  trees,
  houses,
  blocks,
  bays,
  fixtures,
  lanes, turnouts,
  throughRoads,
  fences,
  crops,
  orchards,
  appleBins,
  fields,
  vegetables,
  pads,
  penstock,
} from './valley.ts'
import { freightSolids } from './blackwood.ts'
import { cottages } from './lake.ts'
import { footpaths, backPaths, yardTracks } from './paths.ts'
import { forecourt, homes, turnoff } from './district.ts'
import { hospitalDrive } from './roadSurvey.ts'
import { buildings } from './buildings/inventory.ts'
import { boundary, mapCenter, mapRadius } from './relief.ts'
import { tents, picnicSites } from './camp.ts'
import { springWalk } from './lostTimber.ts'
import { tracks } from './canyon.ts'
import { paving } from './fillingStation.ts'
import { powerFootings, standby, switchyards } from './powerGrid.ts'

// One texel per metre. Red stores sky occlusion, green stores worn ground.
// Static marks share the collision survey and cost one filtered fetch in flight.
export const surfaceHeight = 1600
export const surfaceWidth = surfaceHeight + 2 * (mapRadius - boundary)
export const surfaceOrigin = surfaceWidth / 2 - mapCenter
export const surfaceIndex = (x: number, y: number) =>
  2 * ((Math.floor(y) + surfaceHeight / 2) * surfaceWidth + Math.floor(x) + surfaceOrigin)
export function bakeSurface() {
  const data = new Uint8Array(surfaceWidth * surfaceHeight * 2)
  function stamp(x: number, y: number, w: number, d: number, r: number, shade: number, wear: number) {
    const a = x + surfaceOrigin - 0.5,
      b = y + surfaceHeight / 2 - 0.5,
      inv = 1 / (r * r)
    for (let j = Math.max(0, Math.ceil(b - d - r)); j <= Math.min(surfaceHeight - 1, b + d + r); j++) {
      const dy = Math.max(0, Math.abs(j - b) - d)
      for (let i = Math.max(0, Math.ceil(a - w - r)); i <= Math.min(surfaceWidth - 1, a + w + r); i++) {
        const dx = Math.max(0, Math.abs(i - a) - w)
        const k = 1 - (dx * dx + dy * dy) * inv
        if (k <= 0) continue
        const index = (j * surfaceWidth + i) * 2
        data[index] = Math.max(data[index], shade * k * k)
        data[index + 1] = Math.max(data[index + 1], wear * k)
      }
    }
  }
  function trail(r: number, wear: number, points: number[][]) {
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i - 1],
        [u, v] = points[i]
      const steps = Math.max(1, Math.ceil(Math.hypot(u - x, v - y) * (r < 2 ? 2 : 1)))
      for (let k = 0; k <= steps; k++) {
        const t = k / steps
        stamp(x + (u - x) * t, y + (v - y) * t, 0, 0, r, 0, wear)
      }
    }
  }
  for (const { x, y, h, kind } of trees) {
    stamp(x + 0.35, y + 0.17, 0, 0, h * (kind === 2 ? 0.82 : 0.64), 164, 0)
    stamp(x, y, 0, 0, 1.9, 239, 0)
  }
  for (const points of lanes) {
    if (points === hospitalDrive) {
      // Mark the full yard up to the kerb. A gravel shoulder would
      // bleed into the grass beside the visitor bays.
      const { left, right, top, bottom } = forecourt
      stamp((left+right)/2, (top+bottom)/2, (right-left)/2, (bottom-top)/2, .6, 0, 245)
      trail(3.6, 245, points.slice(1))
    } else trail(throughRoads.has(points) ? 4.65 : 3.6, 245, points)
  }
  stamp(turnoff.x + 1, turnoff.y - 14, 3.4, 1.2, 5, 0, 207)
  for(const path of turnouts) trail(4.76,205,path)
  for (const path of footpaths) trail(1.58, 228, path)
  for (const path of backPaths) trail(1.39, 209, path)
  for (const path of yardTracks) trail(2.46, 223, path)
  for (const { access } of switchyards) trail(2.84, 229, access)
  for (const { x, y, path } of standby) if (path) trail(1.33, 195, [[x, y], ...path])
  for (const { x, y, w, d } of powerFootings) stamp(x, y, w, d, 1.42, 168, 134)
  stamp(paving.x, paving.y, paving.w, paving.d, 1.6, 0, 238)
  trail(3.5, 245, [[389, 121], [390, 128], [395, 131], [405, 131], [409, 129], [411, 126], [411, 121]])
  for (const {x,y,w,d} of picnicSites) stamp(x,y,w,d,1.8,60,179)
  trail(1.52, 222, springWalk)
  trail(1.55, 191, [[1376, 595], [1379, 606], [1376, 619]])
  trail(1.45, 196, [[1260, 692], [1256, 701]])
  for (const path of tracks) trail(1.38, 209, path)
  for (const {x,y,w,d} of tents) stamp(x,y,w,d,2.44,194,162)
  for (const { id, x, y } of [...cottages,...homes]) {
    const { width, depth } = buildings[id]
    stamp(x, y, width / 2, depth / 2, 2.9, 218, 117)
  }
  for (const { x, y, w, d } of [...houses, ...blocks]) {
    stamp(x, y, w / 2, d / 2, 4.1, 208, 91)
    stamp(x, y, w / 2, d / 2, 1.65, 255, 119)
  }
  for (const { x, y, w, d } of [...fixtures, ...penstock, ...freightSolids.filter(b => b.y < 640)]) stamp(x, y, w, d, 2.75, 211, 136)
  for (const { gateX, y, d } of orchards)
    trail(2.21, 182, [[gateX, y], [gateX, y + d - 2]])
  for (const { x, y, w, d } of appleBins) stamp(x, y, w, d, 1.53, 203, 146)
  for (const { x, y, w, d, orchard } of crops) {
    if (orchard) {
      stamp(x, y, 0, 0, w * 1.53, 116, 0)
      stamp(x, y, 0, 0, 1.41, 174, 138)
    } else stamp(x, y, w * 0.62, d * 0.62, 1.35, 202, 0)
  }
  // The headlands are the same wheel-worn dirt as the lane coming in
  // through the gate. Shade the cultivated soil under each spreading plant.
  for (const [x, y, w, d, use] of fields)
    if (typeof use === 'object' && 'crop' in use) stamp(x + w / 2, y + d / 2, w / 2 - 2.4, d / 2 - 2.4, 3.1, 0, 202)
  for (const { x, y, size, crop } of vegetables)
    stamp(x, y, 0, 0, (crop === 'cabbage' ? 1.43 : 2.24) * size, 136, 0)
  for (const [x, y] of [
    [-27, 107],
    [-13, 511],
  ])
    stamp(x, y, 2, 0.65, 4.7, 172, 197)
  for (const {x,y,training} of bays) if(!training) stamp(x, y, 1.74, 0.75, 1.94, 0, 197)
  for (const [x, y, n, dx, dy] of fences)
    stamp(x + (n * dx) / 2, y + (n * dy) / 2, Math.abs(n * dx) / 2, Math.abs(n * dy) / 2, 1.25, 90, 0)
  for (const { x, y, z, surface } of pads) {
    if (!z && !surface) stamp(x, y, 0, 0, 11, 69, 255)
    if (surface === 'gravel') stamp(x, y, 5.5, 4.6, 5.3, 52, 219)
  }
  // Worn ground where traffic fans out to turn, unload, or pass a gate.
  for (const [x, y, w, d, r] of [
    [-12, 0, 2.4, 6.6, 4],
    [-9, 5, 2, 2, 5],
    [-26, -78, 17, 16, 6],
    [-6, -72, 3, 7, 4],
    [14, -502, 14, 16, 6],
    [47, 97, 9, 1.7, 5],
    [6, 99, 1, 1, 6],
    [25, 492, 1, 1, 5],
    [633, 72, 5, 1.6, 3.4], [620,49,3.1,1.2,3.1], [109,16,4.1,1.31,2.7], [-70.6,45,3,.77,2.6], [45,503,5,1.6,3.3],
    [-656, 57, 8, 1.5, 5],
    [-658, 62.2, 2.3, 2.3, 2.3],
    [292, 112, 6, 1.4, 3.1],
    [309, 112, 6, 1.4, 3.1],
    [326, 112, 5, 1.9, 3],
    [323, 130, 5, 1.25, 3.2],
    [357, 134, 7.5, 2.8, 4.4],
    [387, 133, 6.3, 2.1, 3.8],
    [43, 566, 7.9, 12.3, 6.7],
    [22, 590, 6, 0.44, 2.4],
    [39, 620, 6, 6, 3],
    [59, 509, 3, 5, 6],
    [-77, -95, 7, 2, 5],
  ])
    stamp(x, y, w, d, r, 0, 205)
  return data
}
