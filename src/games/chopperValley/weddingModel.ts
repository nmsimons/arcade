import { weddingArch, weddingChairs } from './district.ts'
import type { Mesh } from './geometry.ts'

const ivory = 0xfff3d5, gold = 0xffb733, rose = 0xd96554, cedar = 0x96552e, leaf = 0x286047

function flowers(m: Mesh, x: number, y: number, z: number) {
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, dx = Math.cos(a), dy = Math.sin(a)
    m.tube([x, y, z - .17], [x + dx * .23, y + dy * .13, z + .05], .05, i % 2 ? leaf : 0x739049, 5)
    m.cone(x + dx * .15, y + dy * .1, z + i * .017, .052, .088, .09, [ivory, gold, rose, ivory][i % 4], 6)
  }
}

export function dressPier(m: Mesh) {
  const { x, y, half } = weddingArch
  const saved = m.material
  m.material = 8
  for (const s of [-1, 1]) {
    const post = x + s * half
    m.box(post - .09, y - .09, 0, .18, .18, 3.1, cedar)
    m.tube([post, y, 2.18], [post - s * .79, y, 3], .083, cedar, 6)
    m.box(post - .105, y - .11, 1.68, .21, .22, .19, ivory)
    flowers(m, post, y + .12, 1.89)
    flowers(m, post, y + .12, 2.85)
    for (const base of [3.8, 10.8]) {
      const a = x + s * (base < 4 ? 3.43 : 1.47)
      m.cone(a, base, 0, .22, .29, .49, 0xb46f3c, 9)
      m.cone(a, base, .32, .28, .29, .07, 0x524743, 9)
      flowers(m, a, base, .58)
    }
  }
  m.box(x - half - .23, y - .11, 2.93, half * 2 + .46, .22, .18, cedar)
  // Two scallops of greenery with small globe lights.
  const height = (i: number) => 2.95 - .41 * Math.abs(Math.sin(i * Math.PI / 12))
  for (let i = 0; i <= 24; i++) {
    const a = x + (i - 12) * half / 12, z = height(i)
    if (i) m.tube([a - half / 12, y + .17, height(i - 1)], [a, y + .17, z], .094, leaf, 6)
    if (!(i % 3)) flowers(m, a, y + .21, z)
    else m.cone(a, y + .2, z - .2, .049, .067, .126, 0xffed94, 7)
  }
  for (const p of weddingChairs) {
    for (const a of [-.24, .2]) for (const b of [-.23, .2])
      m.box(p.x + a, p.y + b, 0, .048, .048, b > 0 ? .91 : .45, ivory)
    m.box(p.x - .28, p.y - .26, .41, .56, .52, .065, ivory)
    m.box(p.x - .28, p.y + .18, .69, .56, .076, .21, ivory)
    m.box(p.x - .29, p.y + .16, .73, .58, .11, .082, rose)
  }
  m.sheet(x - 1, 5, .022, 2, 6.95, 0xf2ddb2)
  for (const s of [-1, 1]) {
    m.sheet(x + s * .89 - .035, 5, .027, .07, 6.95, rose)
    for (let i = 0; i < 32; i++) {
      m.sheet(x + s * (.96 + Math.sin(i * 34) * .26), 5 + i * .211, .033, .07, .062, [gold, rose, ivory][i % 3])
    }
  }
  m.material = saved
}
