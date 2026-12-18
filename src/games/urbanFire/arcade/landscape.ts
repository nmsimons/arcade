import { CITY, ROADS } from '../cityPlan.ts'
import { isMovableProp } from '../cityLifePlan.ts'
import { excavate } from '../crossing/craters.ts'
import { servicePad } from '../crossing/garages.ts'
import { buildingPainter } from '../crossing/landscape.ts'
import { createMesh, type Mesh } from '../crossing/mesh.ts'
import { rollingStock } from '../crossing/railway.ts'
import { streets } from '../crossing/streets.ts'
import { blast } from '../crossing/streetscape.ts'
import type { District } from './district'

// Continue the avenue grid past the checkpoints. The rail yard and broken
// spans give the north and south ends different silhouettes at speed.
function outskirts(mesh: Mesh) {
  const { cell, rect, solid, oriented } = mesh
  const building = buildingPainter(mesh)
  for (let i = -5; i < 10; i++) {
    const x = i * 320
    cell(x, -200)
    rect(x, -278, 320, 148, 0x625f51, 0.8)
    for (const y of [-240, -171]) {
      for (let j = 0; j < 320; j += 16) rect(x + j, y - 16, 6, 32, 0x403b32, 1)
      for (const side of [-9, 9]) rect(x, y + side, 320, 2, 0xc3bfa4, 1.2)
    }
    cell(x, 1210)
    rect(x, 1220, 320, 235, 0x306672, 1, 2)
    for (const y of [1205, 1455]) {
      solid(x, y, 320, 15, 4, 0x858571)
      for (let j = 0; j < 320; j += 40) solid(x + j, y + 4, 5, 7, 9, 0x383d38)
    }
    for (const y of [-520, -802, 1520, 1790]) {
      cell(x, y)
      building({ x: x + 21, y, width: 206, height: 146, kind: 'warehouse' }, i + 6)
    }
  }
  for (let i = 0; i < 20; i++) {
    if (i === 8 || i === 14) continue
    oriented(i * 116 - 320, i < 8 ? -171 : -240, Math.PI / 2, () =>
      rollingStock(mesh, {
        x: -15,
        y: -54,
        width: 30,
        height: 109,
        kind: ['diesel', 'hopper', 'boxcar', 'tanker'][i % 4],
      }),
    )
  }
  for (const [i, x] of ROADS.avenues.entries()) {
    cell(x, 1205)
    for (const [y, h] of i % 2
      ? [[1200, 280]]
      : [
          [1200, 72],
          [1388, 92],
        ]) {
      solid(x - 53, y, 106, h, 5, 0x394649)
      for (const side of [-1, 1]) solid(x + side * 50 - 2, y, 4, h, 14, 0xb2b399, 5)
      for (let dy = 4; dy < h - 12; dy += 27) rect(x - 1, y + dy, 2, 13, 0xeabf69, 5.1)
    }
    if (!(i % 2)) for (let j = 0; j < 7; j++) solid(x - 48 + j * 14, 1269, 12, 9 + ((j * 17) % 29), 4.8, 0x7f7966)
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++)
      for (const y of [8, 291, 652, 1000]) {
        const x = side < 0 ? -382 - i * 288 : 1730 + i * 288
        cell(x, y)
        building({ x, y, width: 185, height: y === 8 ? 118 : 154, kind: i % 2 ? 'warehouse' : 'apartments' }, i)
      }
}

export function districtLandscape(region: District) {
  const mesh = createMesh()
  const { cell, oriented, rect, solid, quad } = mesh
  const building = buildingPainter(mesh)
  cell(0, 0, 'base')
  rect(-6000, -6000, 14000, 14000, 0x71785c, -1, 1)
  rect(-1460, -120, 4540, 1320, 0x726f5f, -0.2)
  streets(mesh, region.lines)
  outskirts(mesh)
  for (const { x, y, width: w, height: h } of CITY.blocks) {
    cell(x, y)
    rect(x + 10, y + 10, w - 20, h - 20, 0x898775, 0)
  }
  for (const { x, y, width: w, height: h, kind } of CITY.lots) {
    cell(x, y)
    const lawn = kind === 'grass'
    rect(
      x,
      y,
      w,
      h,
      lawn ? 0x788350 : kind === 'vacant' ? 0x947c59 : kind === 'parking' ? 0x535e59 : 0x9e9983,
      0.15,
      lawn ? 1 : 0,
    )
    if (kind === 'parking') for (let i = 4; i < w - 2; i += 22) rect(x + i, y + 2, 1.4, 36, 0xc0bfa2, 0.21)
  }
  for (const { x, y, width, height } of region.cuts) {
    cell(x, y)
    rect(x, y, width, height, 0x72786b, 0.72)
  }
  for (const x of ROADS.avenues)
    for (const y of ROADS.streets) {
      cell(x, y)
      for (const sign of [-1, 1]) {
        for (let i = -36; i <= 36; i += 12) rect(x + i - 2, y + sign * 51 - 4, 4, 8, 0xb9b89e, 0.76)
        rect(x + sign * 62 - 1, y + (sign < 0 ? 0 : -37), 2, 37, 0xc9c4a7, 0.76)
      }
    }
  region.blocks.forEach((b, i) => {
    cell(b.x, b.y)
    if (b.angle)
      oriented(b.x + b.width / 2, b.y + b.height / 2, b.angle, () =>
        building({ ...b, x: -b.width / 2, y: -b.height / 2 }, i),
      )
    else building(b, i)
  })
  for (const bay of region.garages)
    if (bay.truck === undefined) oriented(bay.x, bay.y, bay.angle, () => servicePad(mesh, 0, false))
  for (const [i, b] of CITY.edgeBuildings.entries()) {
    cell(b.x, b.y)
    if (b.width < 54 || b.height < 54) solid(b.x, b.y, b.width, b.height, 25, 0x806b53)
    else building(b, i)
  }
  for (const r of CITY.ruins) {
    const { x, y, width, height } = r.site
    cell(x, y)
    rect(x, y, width, height, 0x7c7667, 0.18)
    blast(mesh, r.interior.x, r.interior.y, 18, 0.24, 'roof')
    for (const b of [...r.walls, ...r.roofRemnants]) building({ ...b, kind: 'ruin' }, 0)
    for (const b of r.rubble) solid(b.x, b.y, b.width, b.height, 4, 0x88785f)
  }
  for (const [i, b] of CITY.edgeRubble.entries()) {
    cell(b.x, b.y)
    solid(b.x, b.y, b.width, b.height, 9 + (i % 5), 0x665b4b)
    const x = b.x + b.width / 2,
      y = b.y + b.height / 2
    oriented(x, y, Math.sin(i * 32) * 0.58, () => {
      const w = b.width * 0.68,
        h = b.height * 0.69,
        z = 14 + (i % 6)
      quad([-w / 2, -h / 2, z + 5], [w / 2, -h / 2, z + 1], [w * 0.35, h * 0.5, z], [-w / 2, h * 0.25, z + 3], 0x928773)
      for (let j = 0; j < 7; j++) {
        const u = Math.sin(i * 7 + j * 13) * w * 0.54,
          v = Math.cos(j * 4 + i * 9) * h * 0.53
        solid(u - 3, v - 3, 3 + (j % 4), 3 + (i % 4), z + (j % 3), [0x756c5c, 0x544d40, 0x998d71][j % 3], 10)
      }
    })
  }
  for (const b of CITY.closures) {
    const w = Math.max(b.width, b.height)
    oriented(b.x + b.width / 2, b.y + b.height / 2, b.width > b.height ? 0 : Math.PI / 2, () => {
      solid(-w / 2, -12, w, 24, 5, 0x64665d)
      solid(-w / 2, -7, w, 14, 16, 0xb9b39a)
      for (let i = -w / 2 + 1; i < w / 2 - 10; i += 12) {
        quad([i, -6, 17], [i + 6, -6, 17], [i + 11, 6, 17], [i + 5, 6, 17], 0x363b33)
        rect(i, -10, 8, 3, 0xf2ab41, 5.2)
        rect(i, 7, 8, 3, 0xf2ab41, 5.2)
      }
    })
  }
  for (const [i, b] of CITY.props.entries()) {
    if (isMovableProp(b) || b.kind === 'car' || b.kind === 'truck') continue
    const { x, y, width: w, height: h } = b
    cell(x, y)
    if (b.kind === 'tree') building({ ...b, kind: 'pine' }, i)
    else if (b.kind === 'tent') {
      solid(x, y, w, h, 14, 0xddd9b5)
      rect(x + w / 2 - 2, y + 4, 4, h - 8, 0xb64d36, 15)
      rect(x + 9, y + h / 2 - 2, w - 18, 4, 0xb64d36, 15)
    } else {
      if (b.kind === 'bus') {
        solid(x, y, w, h, 3, 0x4e4034)
        rect(x + 3, y + 2, w - 6, h - 4, 0x252b28, 3.1)
        for (let j = 7; j < w - 4; j += 7) rect(x + j, y + 1, 1.5, h - 2, 0x7d6b4c, 3.2)
        continue
      }
      const top = b.condition === 'burned' ? 3 : 9
      solid(x, y, w, h, top, b.condition === 'burned' ? 0x49392d : 0x89683f)
      rect(x + 2, y + 2, w - 4, h - 4, b.condition === 'burned' ? 0x292722 : 0xb19b70, top + 0.2)
    }
  }
  for (const [x, y, r] of region.shells) {
    cell(x, y)
    blast(mesh, x, y, r, 0, 'crater')
  }
  return excavate(mesh.finish(), region.shells)
}
