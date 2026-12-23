import type { Mesh } from '../geometry.ts'
import { apronX, bearerZ, craneDesk, operator, runwayEnds, runwayX, safetyLine } from '../lumber.ts'

export const steel = 0x34464a, iron = 0x233035, rail = 0x90a5a1, cream = 0xffedc5
export const yellow = 0xffb528, shade = 0xbb6719, teal = 0x146f71, mint = 0x73ffc0
export const paint = (bay: number) => bay < 0 ? 0x328ec1 : 0xe85822
export const stripes = (bay: number) => bay < 0 ? 0x73ddff : 0xff9d56
const sides = [-1, 1]

export function hazard(m: Mesh, left: number, y: number, z: number, count: number) {
  m.sheet(left, y, z, count * .36 + .13, .18, iron)
  for (let i = 0; i < count; i++) {
    const x = left + i * .36
    m.quad([x, y, z + .006], [x + .17, y, z + .006], [x + .33, y + .18, z + .006], [x + .16, y + .18, z + .006], yellow)
  }
}

export function rollerTable(m: Mesh) {
  m.box(-2.79, -.54, .04, 5.53, 1.08, .18, iron)
  for (const side of sides) {
    m.box(-2.82, side * .68 - .07, 0, 5.64, .14, .35, teal)
    m.sheet(-2.82, side * .68 - .03, .36, 5.64, .06, rail)
    for (const x of [-2.74, -1.32, 2.66]) m.box(x, side * .74 - .06, 0, .13, .12, .355, yellow)
  }
  for (let i = 0; i < 19; i++) {
    const x = -2.64 + i * .293
    m.tube([x, -.63, .253], [x, .63, .253], .107, i % 2 ? rail : 0xb6c5bb)
  }
  // Chain drive sits inside the table's side channel.
  for (const side of sides) for (let i = 0; i < 5; i++)
    m.sheet(-2.55 + i * 1.27, side * .68 - .05, .367, .075, .1, steel)
}

export function timberSkids(m: Mesh) {
  for (const s of sides) {
    m.box(1.12 * s - .12, -.85, 0, .24, 1.7, .068, 0x8e5c36)
    m.box(-2.2, s * .26 - .15, .068, 4.4, .3, bearerZ - .068, 0xb77b48)
    for (const j of sides) m.sheet(1.12 * s - .058, .26 * j - .028, bearerZ + .005, .116, .056, steel)
  }
}

export function sortingBay(m: Mesh, side: number) {
  m.sheet(-2.25, -1.03, .012, 4.5, 2.06, paint(side))
  m.sheet(-2.12, -.91, .022, 4.24, 1.82, 0x596661)
  for (const i of sides) {
    m.box(-2.08, .21 * i - .16, .025, 4.16, .32, bearerZ - .025, 0x835331)
    m.sheet(-1.91, .21 * i + .052, bearerZ + .004, 2.51, .023, 0x9e6d48)
    m.sheet(.91, .21 * i - .075, bearerZ + .004, .86, .017, 0x633b29)
    for (const j of sides) {
      const u = 1.12 * i
      m.box(u - .095, .78 * j - .074, 0, .19, .148, .12, iron)
      m.sheet(u - .096, .78 * j - .075, .124, .192, .15, stripes(side))
    }
  }
  // Stencil each rack beyond the ends of the boards. The marks stay
  // readable under a full stack and don't depend on colour vision.
  m.sheet(2.35, -.54, .012, .92, 1.08, paint(side))
  for (let i = 0; i < (side < 0 ? 1 : 2); i++) m.sheet((side < 0 ? 2.73 : 2.57) + i * .32, -.34, .022, .16, .68, cream)
}

// The saw throws chips across the concrete. A few longer slivers lie
// against the roller bed and the feet of the timber stacks.
function shavings(m: Mesh, x: number, y: number, width: number, depth: number) {
  for (let j = 0; j < 22; j++) {
    const u = x + width * .48 * Math.cos(j * 2.4 + y)
    const v = y + depth * .38 * Math.sin(j * 5.1 + x)
    const length = .116 + .07 * Math.sin(j * 1.8)
    const slope = Math.cos(j * 4 + x) * length * .56
    const z = .007 + (j % 3) * .001
    m.quad([u, v, z], [u + length, v + slope, z], [u + length, v + slope + .019, z],
      [u, v + .04, z], j % 3 ? 0xc8ab7e : 0x967d61)
  }
}

export function cranePost(m: Mesh) {
  m.box(-.19, -.18, 0, .38, .36, .225, iron)
  m.box(-.104, -.12, .225, .208, .24, 3.94, steel)
  for (let i = 0; i < 3; i++) m.box(-.11, -.129, .4 + i * .31, .22, .258, .16, yellow)
  m.box(-.18, -.14, 4.16, .36, .28, .34, shade)
}

export function craneConsole(m: Mesh) {
  m.box(-.73, -.355, 0, 1.46, .68, 1, steel)
  m.box(-.8, -.395, 1, 1.6, .79, .12, yellow)
  m.box(-.66, -.375, 1.12, 1.27, .7, .03, iron)
  for (const x of [-.28, .28]) {
    m.cone(x, .145, 1.15, .079, .065, .049, steel)
    m.sheet(x - .15, -.275, 1.16, .3, .15, 0x82c7a8)
  }
  m.cone(.64, -.125, 1.12, .11, .12, .12, 0xf24820)
  for (let i = 0; i < 4; i++) m.box(-.53, .325, .25 + i * .085, 1.06, .02, .04, iron)
}

// Rails above the floor and markings underfoot have no walking footprint.
export function sortingFloor(m: Mesh) {
  shavings(m, 5.16, -3.61, 3.15, .76)
  shavings(m, -4.29, 1.12, 4.07, .68)
  shavings(m, -2.83, 2.46, 2.44, .54)
  shavings(m, -5.9, -3.53, 2.44, .52)
  for (const s of sides) {
    for (let j = 0; j < 7; j++) m.sheet(1.03 * s - .032, -1.72 + j * .75, .012, .064, .39, 0xf3db92)
    const x = runwayX * s
    const start = runwayEnds[0] - .29, length = runwayEnds[1] + .28 - start
    m.box(x - .14, start, 4.2, .28, length, .17, steel)
    m.box(x - .045, start, 4.37, .09, length, .086, rail)
    for (let i = 0; i <= 7; i++)
      m.box(x + s * .09 - .028, -3.56 + i, 4.37, .056, .067, .038, iron)
  }
  hazard(m, .65, 3.82, .014, 16)
  m.sheet(apronX - .95, safetyLine - .61, .012, 1.9, 1.37, teal)
  m.sheet(apronX - .86, safetyLine - .52, .018, 1.72, 1.19, 0x769a88)
  // Safety mat and the edges of the clear path behind the operator.
  m.sheet(operator.x - .92, operator.y - .44, .012, 1.84, 1.08, yellow)
  m.sheet(operator.x - .845, operator.y - .38, .018, 1.69, .95, steel)
  for (const s of sides) m.sheet(1, operator.y + .16 + s * .41, .014, craneDesk.x - 1.92, .06, yellow)
}
