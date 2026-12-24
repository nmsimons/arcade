import { glazedLeaf } from './buildings/glazing.ts'
import { displayWindow, shopApron, shopSign, windowBox } from './shopWindows.ts'
import { paneGlass, plinth, roofing, siding } from './finishes.ts'
import { awning, type AwningMark } from './roofs.ts'
import { appleBin, varieties } from './apples.ts'
import { at } from './buildings/axes.ts'
import { rollerDoor } from './buildings/shutter.ts'
import { lamps } from './townPaving.ts'
import { island } from './fillingStation.ts'
import { fillingStation } from './fillingStationModel.ts'
import { deliveries } from './access.ts'
import { porchPlan } from './buildings/fixtures.ts'
import { buildings } from './buildings/inventory.ts'
import { flues, neighbours, overhang, type Shop } from './district.ts'
import type { Point } from './flight.ts'
import type { Cell, Mesh } from './geometry.ts'
import { blocks, canopyPlan, produceStand, shopCover, shopFront } from './valley.ts'

const wood = 0xa56736,
  steel = 0x394b50,
  glass = 0x27434d,
  cream = 0xf3e2b8,
  white = 0xfdf3d6,
  amber = 0xf2b734,
  brick = 0xa95837
const shopPaint: Record<string, number> = {
  bakery: 0xc8462a,
  produce: 0x658733,
  hardware: 0x366489,
  hotel: 0x933f31,
}

function tradeMark(use: string, paint: number): AwningMark | undefined {
  const paper = { half: 1.6, ground: paint }
  if (use==='hotel') {
    // The two peaks painted on the porch also read on approach from the air.
    return {...paper,rows:[
      [.14],
      [.33,[-.44,-.44,cream,-.74,-.14]],
      [.54,[-.74,-.14,cream,-1.07,.19],[.62,.62,amber,.29,.95]],
      [.84,[-1.07,.19,cream,-1.54,.66],[.29,.95,amber,.66,1.42]],
      [1]
    ]}
  }
  if (use === 'hardware')
    return { ...paper, rows: [[0.2], [0.42, [-0.76, 0.76, white]], [0.82, [-0.16, 0.16, amber]], [1]] }
  if (use === 'produce')
    return {
      ...paper,
      rows: [
        [0.085],
        [0.235, [0.17, 0.51, white, 0.005, 0.285]],
        [0.27],
        [0.4, [-0.41, 0.41, white, -0.61, 0.61]],
        [0.63, [-0.61, 0.61, white, -0.54, 0.54]],
        [0.86, [-0.54, 0.54, white, -0.25, 0.25]],
        [1],
      ],
    }
  if (use === 'bakery') {
    const loaf = 0xffb544
    return {
      ...paper,
      rows: [
        [0.24],
        [0.37, [-0.86, 0.86, loaf, -1.12, 1.12]],
        [
          0.63,
          [-1.12, -0.48, loaf, -1.12, -0.69],
          [-0.48, -0.35, cream, -0.69, -0.56],
          [-0.35, 0.04, loaf, -0.56, -0.17],
          [0.04, 0.17, cream, -0.17, -0.04],
          [0.17, 0.56, loaf, -0.04, 0.35],
          [0.56, 0.69, cream, 0.35, 0.48],
          [0.69, 1.12, loaf, 0.48, 1.12],
        ],
        [0.76, [-1.12, 1.12, loaf, -0.86, 0.86]],
        [1],
      ],
    }
  }
}

// Pitched tin roofs with a timber soffit. The walking surface uses the
// same span, ridge direction and overhang as these two planes.
function villageRoof(m:Mesh,b:Shop) {
  const along=(b.gable?b.d:b.w)/2, across=(b.gable?b.w:b.d)/2
  const p=(u:number,v:number,z:number):Point=>[b.x+(b.gable?v:u),b.y+(b.gable?u:v),b.h+z]
  const a=along+overhang,w=across+overhang
  const fascia=0xe7cea1
  for(const s of [-1,1]){
    const outer=p(-a,s*w,0), end=p(a,s*w,0), ridge=p(-a,0,b.rise), tip=p(a,0,b.rise)
    m.material = roofing
    m.quad(outer,end,tip,ridge,b.roof)
    m.material = 8
    m.quad(p(-a,s*w,-.15),p(a,s*w,-.15),p(a,0,b.rise-.15),p(-a,0,b.rise-.15),0x865837)
    m.quad(outer,end,p(a,s*w,-.15),p(-a,s*w,-.15),fascia)
    for(const t of [-1,1]){
      m.quad(p(t*a,0,b.rise),p(t*a,s*w,0),p(t*a,s*w,-.15),p(t*a,0,b.rise-.15),fascia)
    }
    for(const q of [p(s*along,-w,0),p(s*along,w,0),p(s*along,0,b.rise)])m.vertex(q,b.wall)
  }
}

export function streetBuilding(cell: Cell, b: (typeof blocks)[number]) {
  const { x, y, w, d, h, use } = b
  const m = cell(x, y)
  m.material = 8
  const north = y < 121,
    sign = north ? 1 : -1
  const left = x - w / 2,
    top = y - d / 2,
    front = y + (sign * d) / 2
  const service = b.lot.envelope?.shutter
  const paint = (shopPaint[use] ?? (use === 'station' ? 0xaa3825 : 0x356481))
  const wall = b.wall
  m.material = plinth
  m.box(left-.09,top-.09,0,w+.18,d+.18,.49,0x877869)
  m.material = 8
  villageRoof(m,b)
  for (const s of [-1, 1]) {
    const side = x + (s * w) / 2,
      back = y + (s * d) / 2
    for (const [base, cap, color] of [
      [0.49, use==='hotel'?3.17:h - 0.23, wall],
      ...(use==='hotel'?[[3.17,h-.23,0xe4c38a]]:[]),
      [h - 0.23, h, cream],
    ]) {
      m.material = cap === h ? 8 : siding
      m.quad([side, top, base], [side, top + d, base], [side, top + d, cap], [side, top, cap], color)
      m.quad([left, back, base], [left + w, back, base], [left + w, back, cap], [left, back, cap], color)
    }
  }
  // An opening shares a transom and sill with the cutaway. The
  // stock is drawn inside, leaving only the trim on the street side.
  for (const pane of b.windows) {
    const {x:u,y:v,z,w:span,h:height,turn}=pane
    const display=use!=='hotel' && !turn && z<2
    const shade = use==='hotel' && z>4 && span>2
    at(m,x+sign*u,y+sign*v,0,b.lot.turn+turn,()=>{
      const l=-span/2, r=span/2, split=z+height*.69
      const depth=shopFront.glass
      const paneFace=(a:number,b:number,lo:number,hi:number,tint:number)=>
        m.quad([a,depth,lo],[b,depth,lo],[b,depth,hi],[a,depth,hi],tint)
      m.material = paneGlass
      paneFace(l,r,z,split,display ? 0x345264 : glass)
      paneFace(l,r,split,z+height,display ? 0x668b97 : 0x52717a)
      m.material = 8
      if (display) displayWindow(m, pane, use)
      if (!turn && z > 3.6 && z < 4.6 && (use === 'hotel' || use === 'bakery')) windowBox(m, pane)
      if (!service) {
        // Return the jambs over the edge of the siding. The brass sash
        // catches the light without turning the plaster into glass.
        for (const u of [l - .054, r - .017]) m.box(u, .014, z - .014, .071, .141, height + .047, cream)
        m.box(l - .083, .012, z + height - .008, span + .166, .162, .076, cream)
        if (!display) m.box(l, .109, split - .033, span, .05, .061, cream)
      }
      if (shade) for (const edge of [l-.41,r+.05])
        m.box(edge,.005,z,.36,.09,height,b.roof)
      if(!service && span>1.2) {
        if(!display) m.box(-.04,.072,z,.08,.081,height,cream)
        m.box(l-.105,.014,z-.124,span+.21,.186,.124,cream)
      }
    })
  }
  for(const s of [-1,1]){
    // A beam just below each eave ties the gable to the walls.
    const back=y+s*d/2
    if(b.gable || use==='hotel') m.box(left-.11,back-.08,h-.36,w+.22,.16,.2,use==='hotel'?0x7f4c32:paint)
    const rise=b.rise
    at(m,b.gable?x:x+s*w/2,b.gable?back:y,h,
       b.gable ? s>0?0:Math.PI : -s*Math.PI/2,()=>{
      const z=rise*.27
      m.box(-.62,.006,z,1.24,.083,.49,0x425352)
      for(const dz of [.13,.315]) m.box(-.63,.079,z+dz,1.26,.044,.063,0x958a72)
    })
  }
  // Align the actual pedestrian entrances with the surveyed thresholds.
  // The boot-height stone plinth is proud of the wall by 18 cm.
  function entry(u:number, v:number, direction:number, width:number, color:number) {
    const face = v + direction*.216
    const from = m.data.length
    glazedLeaf(m, u-width/2, face-.035, .04, width, .07, 2.12, color, .11, 1, .96, 0x365866)
    m.box(u-width*.32-.082,face+direction*.015-.087,.89,.164,.174,.06,amber)
    m.hinge(from, [u + width / 2, face, 0], -direction)
    m.box(u-width/2-.18, v+direction*.27-.29,2.21,width+.36,.58,.115,cream)
    m.sheet(u-width*.56,v+direction*.65-.42,.026,width*1.12,.84,0x626853)
  }
  entry(x,y-sign*d/2,-sign,.96,paint)
  if (service) {
    const apron = x + sign*service.x, door = x + sign*service.doorX
    const bay = service.width
    // Seat the shutter behind the jambs. The panel still clears the
    // stone base, and a wall step keeps the pilot outside the glazing.
    rollerDoor(m,service,apron,front+sign*.13,.05,sign)
    entry(door,front,sign,service.doorWidth,service.panel)
    for (const t of [-1,1]) {
      m.box(apron + t*(bay/2+.112)-.105,front-.26,0,.21,.36,service.height+.19,cream)

    }
    // The lintel laps the top of the roller door. With the shutter up,
    // its underside must clear the lining at the head of the opening.
    m.box(apron-bay/2-.22,front-.31,service.height+.03,bay+.44,.51,.18,cream)
    if (use==='station') {
      // A single warm flame over the walk-in entrance.
      const v=front-.063
      const tip=(u:number,z:number):Point=>[door+u,v,z]
      // Two tongues of flame meeting at the base. The light core shares
      // its edge with the amber outer so there is no flicker at altitude.
      m.quad(tip(-.53,3.18),tip(-.46,3.74),tip(-.21,3.44),tip(0,3.18),amber)
      m.quad(tip(-.21,3.44),tip(.03,4.17),tip(.54,3.18),tip(0,3.18),amber)
      for (const s of [-1,1])
        for(const p of [tip(s<0?-.53:.54,3.18),tip(s*.29,2.82),tip(0,3.18)])m.vertex(p,amber)
      m.quad(tip(-.29,2.82),tip(0,3.18),tip(.29,2.82),tip(0,2.69),cream)
    }
  } else {
    for (const side of [-1, 1]) {
      const a = x + ((side - 1) * shopFront.half) / 2
      const from = m.data.length
      const hinge = front + sign * .16
      glazedLeaf(m, a, hinge-.04, .075, shopFront.half, .08, 2.675, paint, .1, .65, 1.8, 0x3e6574)
      m.box(a+.12, hinge-.059, .198, 1.04, .118, .344, paint-0x15110c)
      m.box(a+.083, hinge-.083, 2.005, 1.114, .166, .064, paint)
      m.box(
        x + side * shopFront.handle - 0.044,
        hinge + sign * .04 - (shopFront.pull - .2),
        0.98,
        0.088,
        (shopFront.pull - .2) * 2,
        0.57,
        white,
      )
      m.hinge(from, [x + side * shopFront.half, hinge, 0], -side * sign)
    }
    // Feet and lintel on the street side of the door lining. Stay
    // entirely outside the measured opening between the two hinges.
    at(m, x, front, 0, b.lot.turn, () => {
      for (const s of [-1,1]) {
        const u = s * (shopFront.half + .07)
        m.box(u - .058, .014, .036, .116, .13, 2.74, paint)
        m.box(u - .077, .012, .028, .154, .15, .478, cream)
      }
      m.box(-1.439, .026, 2.77, 2.878, .199, .109, cream)
    })
    const cover = canopyPlan(b)
    const colors = use === 'bakery' || use === 'produce' ? [paint, white, paint, white] : [paint]
    awning(
      m,
      x,
      cover.width,
      front,
      front + cover.depth * sign,
      shopCover.back,
      shopCover.lip,
      shopCover.fascia,
      colors,
      tradeMark(use, paint),
    )
    shopSign(m, b, front + cover.depth * sign, shopCover.lip, paint)
    if (use==='hotel') {
      const y=cover.postY, beam=0x71462e
      for(const [i, u] of cover.posts.entries()) {
        const post = m.data.length
        m.box(u-.13,y-.13,0,.26,.26,.56,0xa79579)
        m.box(u-.092,y-.092,.56,.184,.184,1.94,beam)
        m.tube([u,y,1.94],[u+Math.sign(x-u)*.65,y,2.53],.101,beam,4)
        m.overhang(post, `post-${i}`)
      }
      const span=cover.width-.26
      const rim = m.data.length
      // Continue the front rim down onto the two posts, with a clear
      // path under the porch straight through the pair of front doors.
      m.box(x-span/2,y-.129,2.47,span,.258,.164,beam)
      for(const v of [y-.129,y+.129]) m.quad([x-span/2,v,2.634],[x+span/2,v,2.634],
        [x+span/2,v,2.738],[x-span/2,v,2.738],beam)
      m.overhang(rim)
    }
  }
  if (use === 'produce') {
    const stand = produceStand
    for (let i = 0; i < stand.count; i++) {
      const a = stand.left + i * stand.spacing
      appleBin(m, a + stand.width / 2, stand.front + stand.depth / 2, stand.width, stand.depth, 0.92, varieties[i])
    }
  }
  for(const chimney of flues)if(chimney.building===b) {
    const {x,y,w,d,h:top}=chimney
    m.box(x-w+.05,y-d+.05,h-.11,w*2-.1,d*2-.1,top-h-.03,brick)
    m.box(x-w,y-d,top-.14,w*2,d*2,.14,0xe6c895)
    m.sheet(x-.2,y-.19,top+.005,.4,.38,steel)
  }
}

// A little pair of pilot wings on the mat at home. The boards, mat
// and step all sit below the sill and stay in the yard as the door opens.
function cabinSteps(cell: Cell) {
  const lot = neighbours.pilot.lot
  const { width, depth } = porchPlan(lot.id)!
  const m = cell(lot.x, lot.y)
  const material = m.material
  at(m, lot.x, lot.y, lot.z, lot.turn, () => {
    const front = buildings[lot.id].depth / 2
    m.material = plinth
    m.box(-width/2, front, .002, width, depth, .032, 0x614131)
    const boards = [0xab764d, 0xbc8454, 0xa57149, 0xb48157, 0xae794f]
    for (let i = 0; i < 9; i++) {
      const y = front + i * depth / 9
      m.sheet(-width/2, y, .037, width, depth/9 - .013, boards[i % boards.length])
      for (const s of [-1,1]) m.sheet(s*(width/2-.112), y+.081, .039, .02, .02, 0x47392c)
    }
    m.material = plinth + 32
    const center = front + .81
    m.sheet(-.696, center-.383, .043, 1.392, .766, 0x203d49)
    m.sheet(-.664, center-.349, .046, 1.328, .698, 0x365867)
    for (const s of [-1,1]) {
      m.sheet(-.64,center+s*.309-.013,.048,1.28,.026,0xfaae56)
      for (let i = 0; i < 3; i++) {
        const a = s * .116, end = s * (.499 - i * .085), y = center - .103 + .074*i
        m.quad([a,y,.051],[end,y,.051],[end-s*.054,y+.056,.051],[a,y+.056,.051],cream)
      }
    }
    m.cone(0,center,.047,.159,.159,.007,cream,8)
    m.cone(0,center,.054,.114,.114,.003,0xfe7524,8)
  })
  m.material = material
}

export function township(cell: Cell, includeBuildings = true) {
  cabinSteps(cell)
  fillingStation(cell(island.x, island.y))
  const m = cell(341, 121)
  m.material = 3
  // Delivery pallets, stacked timber and returns by the rear doors.
  for (const [x, y] of deliveries) {
    for (let j = 0; j < 3; j++) {
      const a = x + j * 1.37
      m.box(a, y, 0.02, 1.29, 1.07, 0.14, wood)
      m.box(a + 0.06, y + 0.06, 0.16, 1.17, 0.95, 0.77, j === 1 ? 0xa7926d : 0xb99660)
      for (const b of [0.22, 0.94]) m.box(a + b, y + 0.046, 0.16, 0.074, 0.99, 0.79, 0x524c40)
    }
  }
  // A pool of light at the footpath, the inn and the engine yard.
  // The rest of the lane has open grass and drainage shoulders.
  for (const x of lamps) {
    const lamp = cell(x, 128)
    const start = lamp.data.length
    lamp.material = 8
    lamp.cone(x,128,0,.116,.087,5.2,0x805536,7)
    lamp.box(x-.07,127.16,4.91,.14,1.01,.13,wood)
    lamp.material = 40
    lamp.cone(x,127.3,4.72,.205,.168,.19,cream,7)
    lamp.material = 8
    lamp.cone(x,127.3,4.855,.326,.105,.14,0x415953,7)
    lamp.part(start)
  }
  for (const b of blocks) {
    if (b.lot.envelope?.shop) shopApron(cell(b.x, b.y), b, canopyPlan(b).depth)
    if (includeBuildings) streetBuilding(cell, b)
  }
}
