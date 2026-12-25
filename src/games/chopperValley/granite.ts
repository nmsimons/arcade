import { chimney, chimneyRim, overChimney, upperPitch } from './mine.ts'
import { channel, crags, riverLevel, width } from './canyon.ts'
import { cracks, pitches, type Pitch } from './cliffRoutes.ts'
import type { Point } from './flight.ts'
import type { Cell } from './geometry.ts'
import { terrainHeight } from './relief.ts'
import { triangle } from './riverbed.ts'
import { summit } from './summit.ts'

type Facet = [Point, Point, Point, number]
type Block = { x: number; y: number; radius: number; top: number; faces: Facet[]; pitch?: Pitch }
const slate = [0x686875, 0x797982, 0x857f7a, 0x746e6a, 0x878788]
const quartz = [0x9b9486, 0xa49985, 0x8a867e, 0xa89a83, 0xa59579]

// The solid contact and the draw pass share the same triangles. Only the
// handful of blocks in the local four-metre bin take part in a footfall.
export function granite(rand: () => number) {
  const rocks: Block[] = []
  const bins = new Map<number, Block[]>()
  function block(x: number, y: number, radius: number, top: number, pitch?: Pitch) {
    const b: Block = { x, y, radius, top, faces: [], pitch }
    rocks.push(b)
    for (let i = Math.floor((x - radius) / 4); i <= Math.floor((x + radius) / 4); i++)
      for (let j = Math.floor((y - radius) / 4); j <= Math.floor((y + radius) / 4); j++) {
        const key = i * 512 + j
        let bin = bins.get(key)
        if (!bin) bins.set(key, bin = [])
        bin.push(b)
      }
    return b.faces
  }
  function height(x: number, y: number, z: number) {
    // Skids and the outdoor survey use the rim. Walking and falling
    // pilots use the shaft floor in walkingFloor().
    if (overChimney(x, y)) return chimney.z
    const bin = bins.get(Math.floor(x / 4) * 512 + Math.floor(y / 4))
    if (bin) for (const b of bin) {
      if (z >= b.top || Math.abs(x - b.x) > b.radius || Math.abs(y - b.y) > b.radius) continue
      for (const [a, u, v] of b.faces) z = Math.max(z, triangle(x, y, a, u, v))
    }
    return z
  }
  // The lip above each crack is level. Split the shoulders off at
  // different angles, leaving room for the top-out and the next start.
  function balcony(p: Pitch) {
    const { x, y, normal, bottom, w, seed } = p
    const top = bottom + p.height
    const ridge = crags[p.group] === summit
    const left = 9 + 5 * rand(), right = 9 + 4 * rand()
    // Only the strip under the climber is level. Stagger the leading
    // edge of each buttress and carry its fracture down the shoulder.
    const sides = [
      [-w,0,0], [w,0,0], [5+rand(),-.3+1.1*rand(),0], [right-2,-1.3+3*rand(),-1.7*rand()],
      [right,3.3+2*rand(),-3.6*rand()], [right-.8,11,-2*rand()],
      [5,13,0],[-5,12,0],[-left+1,10,-1.4*rand()],[-left,3+rand(),-2*rand()],
      [-left+2.5,-1+rand()*2,-rand()*2], [-5.3, .95*rand(),0],
    ]
    const faces = block(x,y+4*normal,18,top,p)
    const snowy = top>130
    const crown: Point = [x, y+4.2*normal, snowy ? top-.37 : top]
    const start = Math.max(crags[p.group].z-5,bottom-18)
    const levels = [start, bottom + p.height*.29, top - Math.min(p.height*.35,3.2),top]
    const rings = levels.map((level,k)=>sides.map(([u,v,rise],i):Point=>{
      const phase = 3*i+k*1.6+seed
      const tilt = Math.sin(phase)
      const lean = i<2 || k===3 ? 0 : Math.min(1,(Math.abs(u)-w)*.34)
      const shift = v+lean*(Math.cos(phase)*1.27-.91) + (p.group === 0 ? Math.min(5, Math.max(0,Math.abs(u)-w)*1.04) : 0)
      const slope = snowy ? -Math.max(0,v)*.088 : 0
      return [x - normal*(u+lean*tilt*1.55), y + normal*(p.group===0 ? Math.max(-.12,shift) : shift),
        level + (k===3 ? rise+slope : lean*tilt*1.56)]
    }))
    const cap = rings[3]
    const rim = x === upperPitch.x && y === upperPitch.y
      ? chimneyRim.map(([u, v]): Point => [chimney.x + u, chimney.y + v, chimney.z]) : undefined
    for(let i=0;i<sides.length;++i) {
      const j=(i+1)%sides.length
      // Leave the same headroom for sunlight as on the adjoining snowfield.
      const color = snowy ? 0xd7e5fa : ridge ? 0xa09b94 : 0xa99f8f
      const tint = color - Math.round(7*rand())*0x010101
      if (rim) faces.push([cap[i], cap[j], rim[j], tint], [cap[i], rim[j], rim[i], tint + 0x040302])
      else faces.push([cap[i],cap[j],crown,tint])
      if(!i)continue
      for(let k=1;k<rings.length;++k) {
        const a = rings[k-1][i], b = rings[k-1][j], c = rings[k][j], d = rings[k][i]
        const tint = slate[(seed+k+i)%slate.length] + 0x0c0c0a
        faces.push([a,b,c,tint],[a,c,d,tint+0x040303])
      }
    }
  }
  for (const p of pitches) balcony(p)

  // Angular, slanted crowns with a broken shoulder below. Some are
  // just stepping stones, others are the ends of whole beds of rock.
  function slab(x: number, y: number, base: number, top: number, a: number, b: number, color: number, bevel = 0.32, pitch?: Pitch) {
    const size = Math.max(a,b)
    const faces = block(x,y,1.45*size,top,pitch)
    const n = a > 3 ? 8 : 6
    const turn = rand() * Math.PI
    const lean = (rand()-.5)*.61, drift = (rand()-.5)*.47
    const h=top-base
    const depth = Math.min(h*.38, size*(.46+.44*rand()))
    const center: Point = [x + lean*a, y + drift*b, top]
    const points = Array.from({length:n},(_,i)=>{
      const angle = turn + (i+.31*rand()) * Math.PI*2/n
      const dx = Math.cos(angle)*a*(.82+rand()*.28)
      const dy = Math.sin(angle)*b*(.82+rand()*.28)
      const s = 1-bevel*(.59+.82*rand())
      const q = s*(.39+.36*rand())
      const knee = h > size*2.5 ? Math.min(h*.64,depth*2.3+size*rand()) : .74*h
      return [
        [x+dx,y+dy,base],
        [x+dx*(.92+.13*rand()),y+dy,top-knee],
        [x+lean*a*.57+dx*s,y+drift*b*.57+dy*s,top-depth*(.52+.69*rand())],
        [center[0]+dx*q,center[1]+dy*q,top-depth*(.06+rand()*.42)],
      ] as Point[]
    })
    for(let i=0;i<n;i++){
      const a = points[i], b = points[(i+1)%n]
      const light = color + Math.floor(rand()*12-6)*0x010101
      for(let j=1;j<4;j++){
        const tint = light + [0,-0x090908,0,0x0c0a06][j]
        faces.push([a[j-1],b[j-1],b[j],tint],[a[j-1],b[j],a[j],tint+0x040303])
      }
      faces.push([a[3],b[3],center,color+0x15140f])
    }
  }
  // Tilted blocks emerge from the same split as the handholds, from
  // small broken flakes at a pitch end to full-height ribs at its foot.
  // They taper back into the recess before the pilot steps onto the lip.
  for (const [index,p] of pitches.entries()) {
    if (p.group===0) continue
    for (const side of [-1,1]) {
      const {x,y,normal,w,bottom,height} = p
      const size = 1.35+rand()*1.45
      const shift=side*(w+size+1.15)
      const high = bottom+height*(.47+rand()*.49)
      const tint = slate[Math.floor(rand()*5)]
      slab(x+shift,y+normal*.7,bottom-.75,high,size,1.24,tint,.17,p)
      const other = pitches[index+1]
      if (other?.group===p.group && (other.x-x)*side > .5)continue
      if (side*normal>0 || rand()>.4) {
        const u = x+side*(w+1.6+rand())
        const v = y+normal*(1.6+rand())
        slab(u,v,bottom+height-1.9,bottom+height+.34+rand()*.86,1.15,1.46,quartz[1],.32,p)
      }
    }
  }
  // Stepped returns flank the pale seams of each climb. Keep the
  // central ledge and the face above it clear of these lower blocks.
  for(const [x,y,h,a,b] of [
    [969,-87,86,10,13],[973,-93,104,9,12],[999,-97,115,9,10],
    [1009,-91,80,12,11],[1021,-93,45,14,13],[1018,-82,28,10,11],
    [970,-77,41,11,10],[970,-68,21,7,8],[962,-76,61,7,10],
  ])slab(x,y,-5,h,a,b,slate[Math.floor(rand()*slate.length)],.26)
  for (const { x, y, z, normal, pitches: route } of crags) {
    if (route === summit.pitches) continue
    if (x === 736) continue
    const h = route.reduce((height, [, , rise]) => height + rise, 0)
    for (const side of [-1, 1]) {
      const shoulder = z + (0.56 + rand() * 0.52) * h
      slab(x + side * 11.6, y + 10*normal, z - 8, shoulder, 6, 9.3, slate[2], 0.18)
      slab(x + side * 9.4, y + 3*normal, z - 7, z + h * (0.32 + 0.23 * rand()), 5.3, 6.4, quartz[2])
      slab(x + side * 15.4, y + 2*normal, z - 8, z + h * 0.27, 5, 5, slate[1])
      for (let i = 0; i < 11; i++) {
        const u = x + side * (5.6 + rand() * 12)
        const v = y - normal * rand() * 6
        if (x === 736 && v < 0) continue
        const r = 0.5 + 1.5 * rand()
        const base = terrainHeight(u, v)
        slab(u, v, base - r * 1.8, base + r * (0.62 + 0.8 * rand()), r, 0.81 * r, quartz[i % 5])
      }
    }
  }

  // The slot ends in a dark cleft. The descending channel threads
  // between two split teeth and vanishes under the last shelf.
  for (const [x,y,z,a,b] of [
    [1322,-54,41,9,9], [1335,-59,64,11,13], [1330,-49,22,6,5],
    [1356,-39,87,13,11], [1352,-23,47,9,7], [1348,-6,58,12,11],
    [1341,-7,38,6,6], [1331,-10,17,5,4], [1315,-47,12,6,4],
    [946,-69,49,12,9], [959,-67,32,11,8], [876,-48,14,12,7],
    [1111,-75,59,19,15], [1099,-67,28,12,12], [1121,-64,31,11,9],
    [1156,69,41,10,11], [1148,72,23,7,10], [1245,-96,51,14,17],
    [1012,79,51,13,13], [1030,89,30,11,11], [1047,114,62,15,13],
  ]) slab(x, y, x > 1300 ? -37 : -4, z, a, b, slate[Math.floor(rand()*4)], 0.19)

  // Rock gardens divide the whitewater into narrow chutes. Two low
  // sills run right across the channel and expose a sequence of steps.
  for (const [x, side, r] of [
    [679,-1,2.1], [685,0.64,1.9], [690,-0.24,1.75], [694,-0.97,3.5],
    [705,0.84,2.6], [709,-0.6,1.6], [722,0.55,2.6], [728,-1,3.1],
    [731,-0.27,1.55], [734,0.67,2.45], [747,-0.85,2.26], [761,0.98,3.3],
    [772,-0.32,2.6], [783,0.66,2.7], [790,-0.63,2.8], [793,0.14,2.2],
    [802,0.71,2.5], [809,-0.2,1.7], [814,0.7,1.7], [821,-1,2.6],
    [1305,0.62,1.8], [1311,-0.9,3.3], [1318,0.86,2.7], [1321,-0.6,2.1], [1328,-0.84,2.9],
  ]) {
    const y = channel(x) + side * width(x)
    const z = riverLevel(x)
    slab(x,y,z - 6,z + r * 0.72,r * 1.22,r,slate[0])
    for (let i = 0; i < 6; i++) {
      const u = x + (rand() - 0.32) * r * 3.4
      const v = y + (rand() - 0.5) * r * 2.2
      const s = (0.19 + rand() * 0.46) * r
      slab(u,v,z - 5,z + s * 0.48,s,s * 0.81,slate[i%5])
    }
  }
  // Split boulders at the bridge abutments leave the current clear.
  for (const [x,y,r] of [[988,-11,2.3],[985,-12.4,1.8],[988,-13.8,.9],
    [1006,-33,2.1],[1003,-36,2.2],[1009,-32.2,1.7]])
    slab(x,y,-11,-6.81+r*.61,r*1.19,r,slate[2])

  // Rockfall at the narrows leaves a footpath between the river and the
  // cliff. These are the same solid facets seen by tyres and boots.
  slab(748, -5.80, 8, 18.1, 3.6, 1.92, slate[1])
  slab(748, -2.09, 13, 19.3, 3.2, 1.98, slate[3])

  // Broken outcrops on the cut banks at Lost Timber.
  for (const [x, y, r] of [
    [1257, 609, 2.9], [1265, 610, 1.2], [1255, 622, 1.9], [1354, 604, 3.4], [1359, 608, 1.85],
    [1389, 609, 1.5], [1392, 625, 2.4], [1361, 627, 1.7], [1364, 625, .94],
    [1243, 671, 2.36], [1242, 674, 1.12], [1254, 671, .94], [1251, 670.8, 1.92],
    [1271, 683, 2.47], [1272, 679, 1.1], [1271, 692, 1.45], [1242, 692, 2.2],
    [1244, 699, 1.56], [1242, 700, 2.32], [1245, 701, .84],
    [1250, 713.7, 1.55], [1252, 713.6, .79], [1266, 712, 1.78], [1268, 710, 1.16],
  ]) {
    const z = terrainHeight(x, y)
    slab(x, y, z - 3 * r, z + r * .72, r * 1.2, r, quartz[rocks.length % quartz.length])
  }

  function draw(cell: Cell) {
    for (const b of rocks) {
      const m = cell(b.x,b.y)
      const start = m.data.length
      m.material = 14
      for (const [a,u,v,color] of b.faces) {
        m.vertex(a,color)
        m.vertex(u,color)
        m.vertex(v,color)
      }
      // A pitch owns its cap, sides, climbing face and individual holds.
      // The ledge supporting the next pitch is a separate obstruction.
      m.part(start, b.pitch ?? b)
      m.material = 0
    }
    for (const p of pitches) cracks(cell, p)
  }
  return { height, draw }
}
