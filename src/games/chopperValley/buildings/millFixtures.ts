import type { Mesh } from '../geometry.ts'
import { apronX, craneDesk, operator, runwayEnds, runwayX, safetyLine } from '../lumber.ts'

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
    for (const x of [-2.74, -1.32, 2.66]) m.box(x, side * .74 - .06, 0, .13, .12, .41, yellow)
  }
  for (let i = 0; i < 19; i++) {
    const x = -2.64 + i * .293
    m.tube([x, -.63, .253], [x, .63, .253], .107, i % 2 ? rail : 0xb6c5bb)
  }
}

export function sortingBay(m: Mesh, side: number) {
  m.sheet(-2.04, -.847, .012, 4.08, 1.694, paint(side))
  m.sheet(-1.93, -.756, .022, 3.86, 1.512, 0x596661)
  for (const i of sides) {
    m.box(1.29 * i - .098, -.74, .025, .196, 1.48, .125, 0x75452b)
    for (const j of sides) {
      const u = 1.82 * i
      m.box(u - .072, .69 * j - .074, 0, .144, .148, .4, iron)
      m.sheet(u - .075, .69 * j - .075, .404, .15, .15, stripes(side))
    }
    const u = i * .86
    for (const j of sides)
      m.quad([u, 0, .032], [u + .35 * i, j * .35, .032], [u + .21 * i, j * .35, .032], [u - .14 * i, 0, .032], cream)
  }
  // The bars identify each rack without relying on its paint colour.
  for (let i = 0; i < (side < 0 ? 1 : 2); i++) m.sheet((side < 0 ? -.07 : -.23) + i * .32, -.43, .033, .15, .86, cream)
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
  for (const s of sides) {
    for (let j = 0; j < 7; j++) m.sheet(1.03 * s - .032, -1.72 + j * .75, .012, .064, .39, 0xf3db92)
    const x = runwayX * s
    const start = runwayEnds[0] - .29, length = runwayEnds[1] + .28 - start
    m.box(x - .14, start, 4.2, .28, length, .17, steel)
    m.box(x - .045, start, 4.37, .09, length, .086, rail)
  }
  hazard(m, .65, 3.82, .014, 16)
  m.sheet(apronX - .95, safetyLine - .61, .012, 1.9, 1.37, teal)
  m.sheet(apronX - .86, safetyLine - .52, .018, 1.72, 1.19, 0x769a88)
  // A painted route from the main aisle to the operating side of the desk.
  m.sheet(operator.x - .92, operator.y - .44, .012, 1.84, 1.08, yellow)
  m.sheet(operator.x - .845, operator.y - .38, .018, 1.69, .95, steel)
  for (const s of sides) {
    m.sheet(1, operator.y + .16 + s * .41, .014, craneDesk.x - 1.92, .06, yellow)
    for (let i = 0; i < 4; i++) {
      const x = 1.15 + i * .88, y = operator.y + .19
      m.quad([x, y + s * .22, .014], [x + .153, y + s * .22, .014], [x + .36, y, .014], [x + .207, y, .014], yellow)
    }
  }
}
