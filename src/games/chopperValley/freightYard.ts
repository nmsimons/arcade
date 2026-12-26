import { plinth } from './finishes.ts'
import { lettering } from './lettering.ts'
import { dock, dockRamps, loadingDecks, heads, office, pallets, truckStand, signalY, tunnel, tunnelLight, warehouse } from './blackwood.ts'
import type { Cell, Mesh } from './geometry.ts'
import type { Flight, Point } from './flight.ts'
import { terrainHeight } from './relief.ts'

const steel = 0x364748,
  trim = 0xe6dcc2,
  fir = 0x24584f,
  yellow = 0xffb31c

function portal(m: Mesh) {
  const { x, mouth: y, back: end, roof } = tunnel
  m.material = 1
  m.sheet(x - 8, 640, 0, 16, y - 640, 0)
  // Back the underside of the cutaway all the way to the eye, even
  // when looking sideways through the mountain in the wide view.
  m.material = 1
  m.sheet(x - 64, 640, -0.14, 128, 80, 0x008080)
  m.material = 0
  m.sheet(x - 8, y, -.08, 16, end - y, 0x283135)
  // Close the underside of both banks as the arch leaves a wide view.
  m.material = 16 // retaining faces behind the cut through the hill
  const plane = y - 1.2
  // Meet every diagonal of the 8 m rock mesh. A straight chord here
  // can poke through the hillside as a black triangle beside the arch.
  for (const left of [x-24, x-16, x+8, x+16]) {
    const split = left + (plane - 640)
    for (const [a,b] of [[left,split],[split,left+8]])
      m.quad([a, plane, -0.14], [b, plane, -0.14],
        [b, plane, terrainHeight(b, plane)], [a, plane, terrainHeight(a, plane)], 0x293438)
  }
  // Meet the concrete wings at the mouth. Extending the cut into
  // the wall leaves two faces at exactly the same depth.
  for (const edge of [x - 8, x + 8]) {
    m.vertex([edge, 640, 0], 0x777d76)
    m.vertex([edge, y, 0], 0x777d76)
    m.vertex([edge, y, roof * (y - 640) / 8], 0x777d76)
  }
  const entrance = m.data.length
  // Cast concrete wings, coping and the barrel vault share a spring line.
  for (const s of [-1, 1]) {
    const edge = x + (s < 0 ? -8 : 3)
    m.material = plinth
    m.box(edge, y, 0, 5, end - y, roof - 0.04, 0x888e85)
    m.material = 8
    m.box(x + s * 6.9 - 0.52, y - 0.42, 0, 1.04, 0.55, 8.7, 0xa8aea2)
    for (let i = 0; i < 5; i++) {
      const a = x + s * 3.23,
        b = x + s * 3.94,
        h = i * 0.79
      m.quad([a, y - 0.04, h], [b, y - 0.04, h + 0.4], [b, y - 0.04, h + 0.8], [a, y - 0.04, h + 0.4], yellow)
      m.quad(
        [a, y - 0.04, h + 0.4],
        [b, y - 0.04, h + 0.8],
        [b, y - 0.04, h + 1.19],
        [a, y - 0.04, h + 0.79],
        0x202622,
      )
    }
    m.box(x + s * 2.97 - 0.04, y + 0.03, 0, 0.08, end - y, 3.62, 0x414747)
    m.box(x + s * 2.86 - 0.09, y + 0.06, 0, 0.18, end - y, 0.29, 0x898781)
    m.box(x + s * 2.9 - .045, y+.06, .69, .09, end-y, .124, 0xb9a77a)
    for (let i = 1; i < end - y; i += 4) {
      m.box(x + s * 2.87 - .085, y + i - .08, 3.29, .17, 1.66, .245, 0x393b38)
      m.material = 28
      m.box(x + s * 2.82 - 0.055, y + i, 3.35, 0.11, 1.5, 0.12, 0xffcb66)
      m.material = 8
    }
  }
  for (let i = 0; i < 16; i++) {
    const point = (k: number, r: number, v: number): Point => [
      x + r * Math.cos((k * Math.PI) / 16),
      v,
      3.6 + r * Math.sin((k * Math.PI) / 16),
    ]
    const a = point(i, 3, y),
      b = point(i + 1, 3, y)
    m.quad(a, b, point(i + 1, 3, end), point(i, 3, end), 0x333b3b)
    m.quad(a, b, [b[0], y, roof], [a[0], y, roof], 0x90968e)
    m.quad(
      point(i, 3, y - 0.06),
      point(i + 1, 3, y - 0.06),
      point(i + 1, 3.56, y - 0.06),
      point(i, 3.56, y - 0.06),
      i % 2 ? 0xc3c4b4 : 0xb3b6a9,
    )
  }
  m.box(x - 8, y + 0.025, 6.65, 16, 3.975, roof - 6.65, 0x828a80)
  m.box(x - 8.2, y - 0.5, 8.68, 16.4, 1.05, 0.39, 0xc6c6b8)
  m.box(x - 5.3, y - 0.19, 7.29, 10.6, 0.2, 1.21, fir)
  lettering(m, 'BLACKWOOD TUNNEL', x, y - 0.21, 7.48, 0.156)
  for (const side of [-1, 1]) {
    const u = x + side * 2.63
    m.box(u-.58, y-.47, 8.55, 1.16, .36, .14, steel)
    m.material = 28
    m.box(u-.45, y-.421, 8.483, .9, .17, .077, 0xffdb91)
    m.material = 8
  }
  // Back the cut in the mountain even at a high viewing angle.
  m.quad([x - 8, end, 0], [x + 8, end, 0], [x + 8, end, 10.5], [x - 8, end, 10.5], 0x070f17)
  // One structure in flight. The portal section handles ground views.
  m.part(entrance, tunnel)
  // Local section through the tunnel, only for a camera inside the rock.
  // Keep its bounds inside the portal cell until the colour pass.
  m.material = 29
  m.quad([x - 1, y, 0], [x + 1, y, 0], [x + 1, y, 2], [x - 1, y, 2], 0x13202a)
  m.material = 0
}

// The apron and raised concrete floor stay beneath the working cutaway.
function depot(m: Mesh) {
  const {x,y,w,d}=warehouse
  const slab=0x949287
  m.material = 8
  m.box(x-w,y-d,0,2*w,2*d,dock.h,slab)
  for(const p of loadingDecks)
    m.box(p.x-p.w,p.y-p.d,0,2*p.w,2*p.d,p.h,slab)
  for(const {x,w,start,end,h} of dockRamps){
    m.quad([x-w,start,h],[x+w,start,h],[x+w,end,0],[x-w,end,0],slab)
    for(const edge of [x-w,x+w]){
      m.vertex([edge,start,0],slab)
      m.vertex([edge,start,h],slab)
      m.vertex([edge,end,0],slab)
    }
  }
  for(const sign of [-1,1]){
    m.box(48.84,y+sign*1.55-.22,.35,.17,.44,.61,0x323d42)
    m.cone(52.39,y+sign*2.43,dock.h,.11,.11,1.1,yellow)
  }
  for (const p of pallets) {
    for (const k of [-0.45, 0, 0.45]) m.box(p.x + k - 0.08, p.y - p.d, dock.h, 0.16, 2 * p.d, 0.14, 0x936434)
    m.box(p.x - p.w, p.y - p.d, dock.h + 0.14, 2 * p.w, 2 * p.d, p.h - dock.h - 0.14, 0xd0a15b)
    for (const k of [-0.33, 0.33])
      m.box(p.x + k - 0.03, p.y - p.d - 0.01, dock.h + 0.14, 0.06, 2 * p.d + 0.02, p.h - dock.h - 0.13, steel)
  }
}

function signalPosts(m: Mesh) {
  m.material = 8
  for (const u of heads) {
    m.cone(u, signalY, 0, 0.33, 0.24, 0.62, 0x888b83)
    m.cone(u, signalY, 0.62, 0.095, 0.095, 4.16, steel)
    m.box(u - 0.46, signalY - 0.13, 2.43, 0.92, 0.23, 2.42, yellow)
    m.box(u - 0.39, signalY - 0.25, 2.51, 0.78, 0.18, 2.26, 0x162329)
    for (const z of [2.95, 3.64, 4.33]) {
      m.tube([u, signalY - 0.25, z], [u, signalY - 0.33, z], 0.27, 0x0c1314, 10)
      m.box(u - 0.29, signalY - 0.47, z + 0.27, 0.58, 0.23, 0.053, steel)
    }
  }
}

export function freightYard(cell: Cell) {
  portal(cell(tunnel.x, tunnel.mouth + 10))
  depot(cell(warehouse.x, warehouse.y))
  signalPosts(cell(office.x, office.y))
  const {x,y:mid,w,d}=truckStand
  const bay=cell(x,mid)
  bay.material=21
  bay.sheet(x-w,mid-d,.033,2*w,2*d,0xff0000)
  bay.material=3
  for(const s of [-1,1])for(const t of [-1,1]){
    bay.sheet(x+s*1.74,mid+t*4.32,.041,-s*1.1,t*.14,yellow)
    bay.sheet(x+s*1.74,mid+t*4.32,.041,-s*.14,-t*1.6,yellow)
  }
  // The highway bed runs right into the bore. Only the gate markings change.
  for (let y = 600; y < tunnel.back; y += 4) {
    const m = cell(tunnel.x, y)
    m.material = 3
    for (const s of [-1, 1]) {
      const a = (v: number) => tunnel.x + s * Math.max(2.53, 2.71 - Math.max(0, v - 618) * 0.009)
        m.quad(
          [a(y) - 0.074, y, 0.04],
          [a(y) + 0.074, y, 0.04],
          [a(y + 4) + 0.074, y + 4, 0.04],
          [a(y + 4) - 0.074, y + 4, 0.04],
          trim,
        )
      if (y < 616) m.sheet(31.935 + s * 0.15, y, 0.041, 0.13, 4, yellow)
    }
    if (y === 612) m.sheet(tunnel.x-2.71, tunnel.stop - 0.37, 0.045, 2.71, 0.37, trim)
  }
}

export function signalLamps(m: Mesh, f: Flight) {
  const aspect = tunnelLight(f.time, f.traffic, false, f.truck)
  const [z, color] =
    aspect === 'green' ? [2.95, 0x19ff91] : aspect === 'amber' ? [3.64, 0xffc51d] : [4.33, 0xff3020]
  m.material = 28
  m.transform = (p) => p
  for (const x of heads) m.tube([x, signalY - 0.33, z], [x, signalY - 0.37, z], 0.239, color, 12)
  m.material = 0
}
