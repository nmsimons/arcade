import type { Mesh } from '../geometry.ts'
import { lettering } from '../lettering.ts'
import { at } from './axes.ts'
import type { Floor } from './interiors.ts'

// A two-colour chalkboard above June's bread stand. Face local -Y,
// just like the letters on the awning.
function menu(m: Mesh) {
  m.box(-.741, -.056, -.486, 1.482, .064, .972, 0x795039)
  m.box(-.7, -.061, -.444, 1.4, .017, .888, 0x1e4140)
  const chalk = 0xfff1c7
  lettering(m, 'FRESH', 0, -.067, .169, .04, 0xffcc76)
  for (const x of [-.594, .44]) m.box(x, -.069, .251, .154, .01, .017, 0xffcc76)
  lettering(m, 'BREAD', 0, -.067, -.088, .036, chalk)
  lettering(m, 'CAKE   COFFEE', 0, -.067, -.334, .027, chalk)
  m.box(-.415, -.099, -.444, .83, .045, .024, 0x99633a)
  m.box(-.31, -.091, -.42, .13, .023, .022, chalk)
}

// A screen print of the lake and Granite Crown. Build it on a handful
// of coloured planes, so it holds its shape right up to the art grid.
function print(m: Mesh) {
  m.box(-.698, -.048, -.47, 1.396, .056, .94, 0x724329)
  m.box(-.663, -.054, -.435, 1.326, .014, .87, 0xffedcd)
  m.box(-.595, -.061, -.374, 1.19, .012, .748, 0xffcd82)
  m.tube([-.333,-.066,.16], [-.333,-.062,.16], .124, 0xf06438, 16)
  const snow = 0xfff3ce
  function peak(x: number, z: number, left: number, right: number, base: number, depth: number, ink: number) {
    m.vertex([x,depth,z], ink)
    m.vertex([left,depth,base], ink)
    m.vertex([right,depth,base], ink)
  }
  peak(-.318, .056, -.595, .059, -.152, -.069, 0xaf6b5a)
  peak(.102, .288, -.388, .588, -.152, -.074, 0x395669)
  peak(.102, .288, -.034, .398, -.152, -.079, 0x6f9095)
  peak(.102, .288, -.033, .235, .168, -.083, snow)
  m.box(-.595,-.091,-.374,1.19,.01,.223,0x3ca3ac)
  for (let i = 0; i < 3; i++) m.box(-.384-i*.035,-.096,-.206-i*.057,.157+i*.024,.008,.015,snow)
  for (const [x, h] of [[.46,.518],[.315,.37],[.144,.239],[-.512,.321]])
    peak(x, h-.374, x-.26*h, x+.26*h, -.374, -.103, 0x183f42)
}

// Hang from the partition lines of the occupied floor plans, clear of
// the cutaway, display glass and door arcs. Both views use the same art.
export function wallArt(m: Mesh, f: Floor) {
  if (f.level) return
  if (f.id === 'bakery') {
    const shop = f.rooms.find(r => r.name === 'Shop floor')
    if (!shop) return
    const wall = shop.y - shop.d / 2 + .07
    at(m, -1.69, wall, 1.846, Math.PI, () => menu(m))
    at(m, shop.x - shop.w / 2 + .07, 2.5, 1.73, Math.PI / 2, () => print(m))
  } else if (f.id === 'cabin' && f.props.some(p => p.item === 'charts')) {
    const kitchen = f.rooms.find(r => r.name === 'Kitchen')
    if (kitchen) at(m, kitchen.x - .12, kitchen.y - kitchen.d / 2 + .07, 1.69, Math.PI, () => print(m))
  } else if (f.household === 'turnoff') {
    at(m, 3.02, .22, 1.69, Math.PI, () => print(m))
  } else if (f.id === 'hotel') {
    const desk = f.rooms.find(r => r.name === 'Reception')
    if (desk) at(m, desk.x - 1.59, desk.y - desk.d / 2 + .07, 1.84, Math.PI, () => print(m))
  }
}
