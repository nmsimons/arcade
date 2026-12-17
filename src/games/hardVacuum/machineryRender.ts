import { station } from './stationData.ts'
import type { Expedition, ExpeditionRuntime } from './expedition'
import { motorDrive, type Drive, type Feed } from './machinery'
import { REGION_ENTRY_SIGNS, wayfindingLayout } from './stationWayfinding'
import { OUTER_LOCK } from './campaignWorld'
import { scenes } from './webgl/bridge'
import type { Machine } from './webgl/fixtures'
import { inRenderView, type RenderView } from './renderView'

type Context = CanvasRenderingContext2D
type Mechanism = (ctx: Context, drive: Drive, volume?: boolean) => void
const tau = Math.PI * 2
const sides = [-1, 1]
const green = '#76dfbf', ice = '#70b9ea', copper = '#f9a55f', violet = '#b7a5ff', gold = '#ffcc71'

// Each drawing is local to its mounting. Retain the vector work, including
// the moving parts, and animate transforms instead of rebuilding geometry.
function plate(build: (p: Path2D) => void) {
  let path: Path2D | undefined
  let stream: Path2D | undefined
  return (ctx:Context) => {
    const scene=scenes.get(ctx)
    if(scene)return stream??=scene.newPath(build)
    if (!path) { path = new Path2D(); build(path) }
    return path
  }
}

function stroke(ctx: Context, geometry: (ctx:Context) => Path2D, color: string, alpha: number, width = 1) {
  ctx.globalAlpha = alpha
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke(geometry(ctx))
}

function arc(p: Path2D, r: number, a = 0, b = tau) {
  p.moveTo(r * Math.cos(a), r * Math.sin(a))
  p.arc(0, 0, r, a, b)
}

function outline(p: Path2D, ...pairs: number[]) {
  p.moveTo(pairs[0], pairs[1])
  for (let i = 2; i < pairs.length; i += 2) p.lineTo(pairs[i], pairs[i + 1])
}

function polar(p: Path2D, count: number, radius: number, length: number) {
  for (let i = 0; i < count; i++) {
    const a = i * tau / count, x = Math.cos(a), y = Math.sin(a)
    outline(p, x * radius, y * radius, x * (radius + length), y * (radius + length))
  }
}

const fanCase = plate(p => {
  arc(p,76)
  arc(p,90)
  p.rect(-99,-99,198,198)
  for(const s of sides) {
    p.rect(99*s,-68,16*s,136)
    outline(p,-115,s*36,-245,s*36)
    for(const y of [-83,83])p.rect(83*s-4,y-4,8,8)
  }
})
const blades = plate(p => {
  for (let i = 0; i < 10; i++) {
    const a = i * tau / 10
    arc(p, 26, a, a + .30)
    p.lineTo(70 * Math.cos(a + .64), 70 * Math.sin(a + .64))
    p.arc(0, 0, 70, a + .64, a + .23, true)
    p.closePath()
  }
})
const fanLights = plate(p => {
  for (const s of [0, Math.PI]) arc(p, 86, s - .54, s + .54)
  arc(p, 10)
})

function extractor(ctx: Context, { travel, light }: Drive, volume = false) {
  stroke(ctx, fanCase, green, .15 + light * .06)
  stroke(ctx, fanLights, green, .1 + light * .32, 2.4)
  if (volume) return
  ctx.rotate(travel * 1.24)
  stroke(ctx, blades, green, .13 + light * .15, 1.3)
  ctx.globalAlpha = .026 + light * .038
  ctx.fillStyle = green
  ctx.fill(blades(ctx))
}

// Three short charge strips follow the empty spaces between Haven's
// approach markers. No moving ring across the pilot's docking lanes.
function anchorage(ctx: Context, { travel, light }: Drive) {
  ctx.strokeStyle=green
  for(let i=0;i<3;i++){
    ctx.rotate(tau/3)
    ctx.globalAlpha=.14
    ctx.strokeRect(-49,151,98,10)
    ctx.fillStyle=green
    ctx.globalAlpha=.07+light*(.31+.15*Math.sin(travel*2))
    ctx.fillRect(-45,154,90,4)
  }
}

// Light the arrow already painted on the approach when its door gets power.
const signals = REGION_ENTRY_SIGNS.flatMap(sign => {
  const feed:Feed | undefined = sign.region==='freight' ? 'breach-power' : sign.region==='heart' ? 'heart-route' : undefined
  if (!feed) return []
  const {arrow}=wayfindingLayout(sign)
  return [{feed,pos:sign.pos,arrow}]
})

// The carriage rides a recessed rail at the edge of the loading bay.
const rail = plate(p => {
  for (const s of sides) {
    for (const y of [19, 28, 38]) outline(p, -350, y*s, 350, y*s)
    p.rect(350*s, -43, 13*s, 86)
    for (const y of [-25, 0, 25]) p.rect(353*s,y-7,7*s,14)
  }
})
const bogie = plate(p => {
  p.rect(-63,-23,126,46)
  p.rect(-58,-17,116,34)
  for (const s of sides) {
    p.rect(-48,24*s,96,6*s)
    outline(p, -54*s,-14, -24*s,14, -6*s,-14)
  }
})
const shoes = plate(p => {
  for (const s of sides) {
    outline(p, -42, 27*s, 13, 27*s)
    outline(p, 27, 27*s, 42, 27*s)
  }
})
function conveyor(ctx: Context, { travel, light }: Drive, volume = false) {
  stroke(ctx, rail, ice, .14 + light * .06)
  ctx.fillStyle = ice
  ctx.globalAlpha = .07 + .45 * light
  for (const s of sides) for (const y of [-25, 0, 25]) ctx.fillRect(353*s,y-7,7*s,14)
  if (volume) return
  ctx.translate(-265 * Math.cos(travel * .62), 0)
  stroke(ctx, bogie, ice, .16 + light * .14, 1.3)
  ctx.globalAlpha = .04 + light * .055
  ctx.fillStyle = ice
  ctx.fillRect(-58,-17,116,34)
  stroke(ctx, shoes, ice, .1 + light * .4, 3)
}

const cylinders = plate(p => {
  for (const s of sides) {
    outline(p, -79, 65*s, -79, 127*s, -65, 141*s, 65, 141*s, 79, 127*s, 79, 65*s)
    p.rect(-52, 76*s, 104, 56*s)
    for (let x = -40; x <= 40; x += 10) outline(p, x, 87*s, x, 122*s)
    p.rect(-94*s, -125, 9*s, 250)
    p.rect(21*s, 308*s, 62*s, 11*s)
    for (let n = 0; n < 4; n++) {
      const x = n * 14 - 22
      outline(p,x,141*s,x,182*s,x + 52*s,234*s,x + 52*s,308*s)
      p.rect(x-3,165*s,6,11*s)
    }
  }
})
const ram = plate(p => {
  p.rect(-78,0,156,16)
  p.rect(-74,5,148,6)
  for (const s of sides) outline(p, 62*s,16, 41*s,34, 41*s,70, 28*s,70, 28*s,34, 8*s,16)
})
function press(ctx: Context, { travel, light }: Drive, volume = false) {
  stroke(ctx, cylinders, copper, .16 + light * .05)
  if (volume) return
  const gap = 3 + 48 * Math.pow(.5 + .5 * Math.cos(travel * 2.2), 2)
  for (const s of sides) {
    ctx.save()
    ctx.scale(1, s)
    ctx.translate(0, gap)
    stroke(ctx, ram, copper, .16 + light * .14, 1.4)
    ctx.fillStyle = copper
    ctx.globalAlpha = .06 + light * (.12 + .35 * Math.exp((3-gap) * .17))
    ctx.fillRect(-67, 0, 134, 3)
    ctx.restore()
  }
}

const bus = plate(p => {
  for (const r of [178,185,230,255]) {
    arc(p, r, .43, 3.6)
    arc(p, r, 3.96, 6.23)
  }
  polar(p, 16, 231, 14)
  for(const side of sides){
    p.rect(252*side,-58,40*side,116)
    p.rect(-74,252*side,148,42*side)
    outline(p,side*30,-294,side*30,-370)
  }
})
const armature = plate(p => {
  for (let i = 0; i < 8; i++) {
    const a = i*tau/8
    arc(p, 195, a, a+.52)
    arc(p, 216, a+.08, a+.59)
    p.lineTo(195*Math.cos(a+.52),195*Math.sin(a+.52))
  }
})
function distributor(ctx: Context, { travel, light }: Drive, volume = false) {
  stroke(ctx, bus, violet, .13 + light * .07)
  if (volume) return
  ctx.rotate(-travel * .31)
  stroke(ctx, armature, violet, .12 + light * .19, 2)
  ctx.globalAlpha = .025 + light * .065
  ctx.fillStyle = violet
  ctx.fill(armature(ctx))
}

// One piston moves inside a sealed oxygen manifold.
const manifold = plate(p => {
  for (const s of sides) {
    outline(p, -36, 144*s, -55, 125*s, -55, -125*s, -36, -144*s)
    outline(p, 36, 144*s, 55, 125*s, 55, -125*s, 36, -144*s)
    for (const x of [-8,8]) outline(p,x,179*s,x,201*s,-100,201*s)
    p.rect(-120,185*s,20,32*s)
    outline(p,-120,201*s,-210,201*s)
    p.rect(-32, 125*s, 64, 19*s)
    p.rect(-15, 144*s, 30, 35*s)
  }
})
function pump(ctx: Context, { travel, light }: Drive, volume = false) {
  stroke(ctx, manifold, green, .16 + light * .08, 1.4)
  if (volume) return
  ctx.translate(0,85*Math.cos(travel*2.4))
  ctx.globalAlpha=.17+light*.22
  ctx.strokeStyle=green
  ctx.strokeRect(-47,-14,94,28)
  ctx.fillStyle=green
  ctx.fillRect(-47,-3,94,6)
}

// The windings share a spindle fixed between the two bearing blocks.
const stator = plate(p => {
  for(const side of sides){
    outline(p,-119,0,-119,96*side,-88,127*side,88,127*side,119,96*side,119,0)
    p.rect(-26,108*side,52,19*side)
    p.rect(-6,88*side,12,20*side)
  }
  p.rect(-38,127,76,21)
  for(const x of [-15,15])outline(p,x,148,x,297)
})
const winding = plate(p => { arc(p, 99); arc(p, 93) })
function induction(ctx: Context, { travel, light }: Drive, volume = false) {
  stroke(ctx, stator, gold, .19 + light * .10, 2)
  if (volume) return
  for (let i = 0; i < 2; i++) {
    const phase = travel + i*tau/4
    ctx.save()
    ctx.scale(Math.max(.04,Math.abs(Math.cos(phase))),1)
    stroke(ctx, winding, gold, .13 + light * (.16 + .13 * Math.cos(phase)), 2.4)
    ctx.restore()
  }
}

// Each feed drives one installation near its load. Size the housing and
// rotor together, and leave the middle of the room for cargo and flight.
type Mount = { x:number; y:number; radius:number; draw:Mechanism; feed:Feed; scale?:number; reverse?:boolean }
const mechanisms={anchorage,conveyor,press,extractor,distributor,induction,pump}
const mounts:Mount[] = station.machines.map(m=>({...m,draw:mechanisms[m.kind],feed:m.feed as Feed}))

const volumes = new Map<Mechanism,Machine>([
  [extractor,'fan'],[press,'press'],[conveyor,'cart'],[distributor,'ring'],[pump,'pump'],[induction,'field'],
])

export function drawDeckMachinery(ctx: Context, state: Expedition, rt: ExpeditionRuntime, view: RenderView) {
  for (const mount of mounts) {
    const { x, y, radius } = mount
    if (!inRenderView(mount,radius,view)) continue
    ctx.save()
    const drive=motorDrive(state,rt,mount.feed)
    const scale=mount.scale ?? 1
    const scene=scenes.get(ctx), kind=volumes.get(mount.draw)
    if (scene && kind) scene.machine(kind,mount,drive,scale,mount.reverse)
    ctx.translate(x,y)
    ctx.scale(mount.reverse ? -scale : scale,scale)
    mount.draw(ctx,drive,!!scene && !!kind)
    ctx.restore()
  }
  for (const {feed,pos,arrow} of signals) {
    if (!state.power[feed] || !inRenderView(pos,70,view)) continue
    const {light,travel}=motorDrive(state,rt,feed)
    ctx.save()
    ctx.translate(pos.x,pos.y)
    ctx.globalAlpha=light*(.66+.16*Math.sin(travel*2))
    ctx.fillStyle='#65efb2'
    ctx.beginPath()
    arrow.forEach((p,i)=>i ? ctx.lineTo(p.x,p.y) : ctx.moveTo(p.x,p.y))
    ctx.closePath();ctx.fill()
    ctx.restore()
  }
}

// Cutaway of the lock drive, mirrored about the launch lane. These fittings
// sit outside the flight surface. Leave the gate foundations clear above them.
const lockFrame = plate(p => {
  outline(p,-635,2, -600,37, -488,37, -464,61, -331,61, -288,104, -154,104, -92,166, 97,166, 161,102, 161,0)
  outline(p,-628,2, -598,31, -485,31, -461,54, -327,54, -284,97, -150,97, -88,159, 94,159, 154,99, 154,0)
  outline(p,-91,0, -91,140, 81,140, 81,0)
  outline(p,-75,0, -75,115, -63,127, 54,127, 66,115, 66,0)
  for (const s of sides) {
    p.rect(32*s, 4, 23*s, 109)
    p.rect(36*s, 8, 15*s, 41)
    p.rect(36*s, 71, 15*s, 38)
    outline(p, 18*s, 30, 18*s, 120)
    outline(p, 7*s, 30, 7*s, 120)
  }
  for (let i = 0; i < 6; i++) {
    const x = -581 + i * 48
    outline(p, x,3, x+16,20, x+39,20, x+22,3)
  }
  for (const y of [14,25,48,59,72,83]) {
    outline(p,-272,y,-231,y,-224,y+7,-109,y+7,-109,0)
  }
  p.rect(-211,6,21,80)
  p.rect(-149,6,21,80)
})
const lockCable = plate(p => {
  outline(p, -450,43, -322,43, -280,85, -212,85)
  outline(p, -190,85, -149,85)
  outline(p, -128,85, -112,85, -112,6)
})
const lockIndicators = plate(p => {
  for (const s of sides) {
    for (let y = 55; y <= 67; y+=6) outline(p, 38*s,y, 49*s,y)
    outline(p, 60*s,134, 25*s,134)
  }
})
export function drawLockDrive(ctx: Context, view: RenderView, time: number, departing: boolean) {
  if (view.x + view.w < 8730 || view.x > 9540 || view.y + view.h < 2590 || view.y > 3210) return
  scenes.get(ctx)?.lock(time,departing)
  for (const side of sides) {
    ctx.save()
    ctx.translate(OUTER_LOCK.x + OUTER_LOCK.w/2, OUTER_LOCK.y + (side > 0 ? OUTER_LOCK.h : 0))
    ctx.scale(1,side)
    stroke(ctx, lockFrame, green, .22, 1.15)
    stroke(ctx, lockIndicators, departing ? green : copper, .5 + .16 * Math.sin(time * 2), 2.6)
    stroke(ctx, lockCable, green, .18, 3)
    ctx.setLineDash([16, 84])
    ctx.lineDashOffset = time * (departing ? -100 : 50)
    stroke(ctx, lockCable, green, .6, 2)
    ctx.restore()
  }
}
