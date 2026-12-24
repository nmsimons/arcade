import { at } from './buildings/axes.ts'
import { glassDepth } from './buildings/windows.ts'
import { plinth, signboard } from './finishes.ts'
import { lettering } from './lettering.ts'
import type { Pane } from './buildings/inventory.ts'
import type { Mesh } from './geometry.ts'
import type { Shop } from './district.ts'

const linen = 0xffedc4, honey = 0xffc15e, walnut = 0x714430

// Echo the green cross painted on the ambulance bay at street level.
export function hospitalEntrance(m: Mesh, front: number) {
  const material = m.material
  const green = 0x135653
  at(m, 0, front, 2.42, Math.PI, () => {
    m.material = signboard
    m.box(-1.79,-.138,0,3.58,.149,.653,green)
    m.box(-1.84,-.169,.632,3.68,.185,.054,linen)
    m.box(-1.826,-.152,-.029,3.652,.17,.052,0xd4c096)
    m.box(1.15,-.159,.06,.53,.032,.53,linen)
    m.box(1.349,-.179,.13,.132,.028,.393,green)
    for (const x of [1.216,1.481]) m.box(x,-.179,.259,.133,.027,.134,green)
    m.material = 40
    lettering(m,'HOSPITAL',-.285,-.16,.115,.084,0xffe6ac)
    // Enamel shades on brass arms stand clear of the swinging doors.
    for (const x of [-1.49,1.49]) {
      m.material = 8
      m.box(x-.083,-.076,-.388,.166,.08,.236,green)
      m.box(x-.031,-.303,-.248,.062,.238,.058,0xbb8952)
      m.cone(x,-.28,-.36,.196,.081,.145,0x236861,8)
      m.material = 40
      m.cone(x,-.28,-.47,.081,.133,.111,0xffdc8d,8)
    }
  })
  m.material = material
}

// The name is on the valance where a walker can read it under the
// upstairs sills. Keep the painted roof of the awning clear for the air.
export function shopSign(m: Mesh, shop: Shop, front: number, lip: number, paint: number) {
  const { use, x } = shop
  const title = use === 'bakery' ? "JUNE'S BAKERY" : use === 'hardware' ? 'PIKE HARDWARE' :
    use === 'hotel' ? 'SWITCHBACK' : ''
  if (!title) return
  const inn = use === 'hotel'
  const h = .38, w = inn ? 3.32 : 3.87
  const start = m.data.length
  const material = m.material
  m.material = signboard
  at(m, x, front, lip-.26, shop.lot.turn + Math.PI, () => {
    m.box(-w/2, -.096, 0, w, .11, h, inn ? 0x354c3b : use==='hardware' ? 0x24424d : paint)
    m.box(-w/2-.04, -.127, h-.018, w+.08, .133, .046, linen)
    m.box(-w/2-.02, -.103, -.018, w+.04, .12, .043, honey)
    const pitch = .061
    lettering(m, title, 0, -.116, (h-5*pitch)/2, pitch, linen)
    for (const side of [-1,1]) {
      const u = side * (w/2 - .18)
      m.box(u-.06, -.118, h/2-.054, .12, .026, .108, honey)
    }
  })
  m.material = material
  m.overhang(start)
}

export function displayWindow(m: Mesh, pane: Pane, use: string) {
  if (use !== 'produce' || pane.x <= 0) return
  const start = m.data.length
  at(m, 0, glassDepth + .004, pane.z + .864, Math.PI, () => lettering(m, 'MARKET', 0, 0, 0, .088, linen))
  m.recess(start)
}

// The same stock is visible through the glass and from inside the shop.
// The fixtures sit on the deep reveal, clear of the door swings. Include
// them only with the furnished model, never in the distant street mesh.
export function displayStock(m: Mesh, use: string, pane: Pane, sill: number) {
  if (pane.turn || pane.z >= 1 || !['bakery','hardware','produce'].includes(use)) return
  const { x, y, z, w } = pane
  const height = z - sill + .25
  const frame = Math.min(w - .19, 2.25)
  // Leave a finger's width between the brass leading edge and the pane.
  at(m, x, y + glassDepth - .215, height, 0, () => {
    // A narrow hardwood shelf on two brass wall brackets.
    m.box(-frame/2, -.143, -.073, frame, .31, .073, 0x9e5e35)
    m.box(-frame/2, .163, -.073, frame, .032, .045, honey)
    for (const side of [-1,1]) {
      const a = side*(frame/2-.14)
      m.box(a-.027,.081,-.36,.054,.105,.31,walnut)
      m.tube([a,.12,-.34],[a,-.098,-.069],.026,0xc48945,5)
    }
    if (use === 'bakery') {
      for (let i = -1; i <= 1; i++) {
        const u = i*.684
        if (x < 0) {
          // Scored tin loaves, with the pale heel inside a darker crust.
          m.box(u-.281,-.12,0,.562,.24,.103,0xb35d21)
          m.cone(u,0,.099,.325,.228,.102,0xe28d33,10,.46)
          for (const a of [-.14,0,.14])
            m.quad([u+a-.061,.14,.123],[u+a-.023,.14,.123],
              [u+a+.071,.067,.214],[u+a+.031,.067,.214],honey)
        } else {
          // Sponge on a footed plate. Match the berry to the icing.
          const pastry = i === 0 ? 0x793b24 : 0xffba52
          const icing = i === -1 ? 0xffa89c : linen
          const foot = i === 0 ? .18 : .071
          m.cone(u,0,0,.12,.052,foot,0x91b4ae,8,.84)
          m.cone(u,0,foot,.211,.26,.036,linen,10,.62)
          m.cone(u,0,foot+.036,.217,.217,.15,pastry,10,.67)
          m.cone(u,0,foot+.111,.22,.22,.023,icing,10,.67)
          m.cone(u,0,foot+.186,.223,.208,.046,icing,10,.67)
          for (const s of [-1,0,1])
            m.cone(u+s*.08,.046,foot+.232,.032,.021,.055,s ? 0xdd3825 : 0xad3425,6)
        }
      }
    } else if (use === 'hardware') {
      if (Math.abs(x) < 3.5) {
        for (let i=-1;i<=1;i++) {
          const u = i*.433
          m.cone(u,0,.01,.165,.171,.361,[0x379990,0xe36630,0xdfa42d][i+1],8,.81)
          for (const h of [0,.36]) m.cone(u,0,h,.176,.176,.034,linen,8,.81)
          m.box(u-.065,.132,.116,.13,.012,.161,linen)
          for(const s of [-1,1]) m.tube([u+s*.17,0,.247],[u+s*.087,0,.505],.013,walnut,4)
          m.box(u-.103,-.023,.481,.206,.046,.046,walnut)
        }
      } else {
        // Tool rack standing on the ledge. A pair of mallets hang by the head.
        m.box(-frame/2,-.122,0,frame,.052,.915,0x8d603c)
        for (const s of [-1,1]) {
          const u = s*.34
          for (const d of [-.103,.103]) m.box(u+d-.023,-.08,.615,.046,.219,.045,walnut)
          m.tube([u,.03,.063],[u,.03,.824],.057,honey,6)
          m.box(u-.228,-.054,.66,.455,.174,.173,0xaec0bd)
        }
      }
    } else {
      for (let i=-2;i<=2;i++) {
        const u = i*.374
        const fruit = i%2 ? 0xed8d23 : 0xc03c28
        m.cone(u,0,0,.131,.131,.267,fruit,8)
        m.cone(u,0,.267,.131,.084,.049,fruit,8)
        m.cone(u,0,.316,.104,.104,.046,honey,8)
        m.box(u-.076,.113,.083,.152,.018,.118,linen)
      }
    }
  })
}

// The country road stays gravel right up to the covered entrances.
// Inset flags and a coir runner stay below the sill and the door sweep.
// Keep them in the yard batch so they remain visible from indoors.
export function shopApron(m: Mesh, b: Shop, depth: number) {
  const inn = b.use === 'hotel'
  const n = inn ? 4 : 3
  const span = Math.floor(b.w * .97)
  const width = b.w / span, step = depth / n
  const material = m.material
  m.material = plinth
  at(m, b.x, b.y, 0, b.lot.turn, () => {
    const y = b.d / 2, x = -b.w / 2
    const flags = inn ? [0xb0a084, 0xa49781, 0xb29b7d, 0xbca587] :
      [0xa6a191, 0x9b998e, 0xb9ab97, 0xadab99]
    m.sheet(x, y, .018, b.w, depth, 0x6c6359)
    for (let j = 0; j < n; j++) {
      const shift = j % 2 ? .5 : 0
      for (let i = 0; i < span + shift; i++) {
        const start = Math.max(0, i - shift), end = Math.min(span, i + 1 - shift)
        const index = (i * 7 + j * 9 + (i >> 1) + i * j * 2) % flags.length
        m.sheet(x + start * width + .011, y + j * step + .011, .022,
          (end - start) * width - .022, step - .022, flags[index])
      }
    }
    m.material = 8
    m.box(-1.28, y, .023, 2.56, .307, .044, 0x95774f)
    m.sheet(-1.25, y + .262, .069, 2.5, .04, honey)
    const w = inn ? 2.18 : 1.89
    const edge = y + .36
    m.material = plinth + 32
    const dye = inn ? 0x822f22 : b.use === 'hardware' ? 0x21424a : 0x386050
    m.sheet(-w / 2, edge, .029, w, .798, dye)
    m.sheet(-w / 2 + .084, edge + .081, .032, w - .168, .636, 0xc58f57)
    for (const side of [-1, 1]) for (const offset of [.135, .219])
      m.sheet(side * (w / 2 - offset) - .018, edge + .08, .035, .036, .64, dye)
  })
  m.material = material
}

// At the flats a flower box is fixed to the existing upstairs sill.
// The leaves are folded once so even the small clumps catch sunlight.
export function windowBox(m: Mesh, pane: Pane) {
  const z = pane.z
  const width = pane.w - .144
  m.box(-width / 2, .071, z - .131, width, .212, .215, 0x734333)
  m.box(-width / 2 - .031, .055, z + .047, width + .062, .249, .067, 0xc05e38)
  for (let i = 0; i < 13; i++) {
    const x = width * ((i + .5) / 13 - .5)
    const start = z + .097, top = start + .166 + .045 * Math.sin(i * 1.74)
    const tip = x + .073 * Math.cos(i * 2.63)
    m.cone(x, .208, start, .153, .049, top - start, i % 3 ? 0x548040 : 0x386742, 5, .75)
    if (i % 4 === 2) continue
    const flower = i % 3 ? 0xed4327 : 0xffbf37
    m.cone(tip, .263, top - .058, .054, .091, .114, flower, 5)
    m.cone(tip, .263, top + .056, .084, .034, .052, i % 3 ? 0xff8456 : 0xffdf82, 5)
  }
}
