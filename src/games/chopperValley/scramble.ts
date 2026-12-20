import type { Point, Flight } from './flight.ts'
import type { pilotPose } from './footwork.ts'
import type { BoardingPose } from './crew.ts'
import { ease } from './gait.ts'
import { naturalGround, onBank } from './valley.ts'

type Pilot = Flight['pilot']
export type Scramble = {
  hands: [Point, Point]
  grip:[number,number]
  start: Point
  progress: number
  free: number
  weight: number
  along: number
  across: number
}

const mix = (a:number,b:number,t:number)=>a+(b-a)*t
const distance = (a:Point, b:Point) => Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])

// A steep rock only takes a step. Save the hand-over-hand motion
// for a face that actually continues up the hillside.
const steppingStone = (p: Pilot) => !p.floor && p.z < 0.82 && onBank(p.x, p.y)

// Above a walking slope, face into the rock. Stick direction still
// sets world travel, including backing down and stepping sideways.
export function faceSlope(p:Pilot,dt:number) {
  if (!p.terrain || p.tread?.(p.x,p.y) || steppingStone(p)) return
  let x=p.gradeX,y=p.gradeY
  if (Math.hypot(x,y) < (p.travel.scramble ? 1.02 : 1.17)) {
    if(p.speed<.02) return
    // Turn on the top of a steep descent. Waiting until the first
    // boot is over the lip would pivot that foot through the ridge.
    const ground=p.floor??naturalGround
    const a=p.x+.88*p.vx/p.speed, b=p.y+.88*p.vy/p.speed
    const z=ground(a,b)
    if (p.z-z<.84) return
    x=(ground(a+.15,b)-ground(a-.15,b))/.3
    y=(ground(a,b+.15)-ground(a,b-.15))/.3
    if (Math.hypot(x,y)<1.17) return
  }
  p.turn=null
  const angle=Math.atan2(y,x)-p.yaw
  const yaw=Math.atan2(Math.sin(angle),Math.cos(angle))
  p.yaw+=Math.max(-dt*8.4,Math.min(dt*8.4,yaw*(1-Math.exp(-dt*18))))
  const side=p.vy*Math.cos(p.yaw)-p.vx*Math.sin(p.yaw)
  return .55*side/Math.max(1.2,p.speed)
}

// Pick a hold just above the local surface. Sample the triangle under
// the palm too, since the heel can be on the far side of a crease.
export function scramble(p:Pilot,dt:number) {
  const t=p.travel
  let state=t.scramble
  const grade=Math.hypot(p.gradeX,p.gradeY)
  if(!state && (grade<.36 || steppingStone(p)))return
  const u=grade ? p.gradeX/grade : 0, v=grade ? p.gradeY/grade : 0
  const floor=p.floor??naturalGround
  // A boot can still be on the lower triangle when a glove reaches
  // the steeper one. Look a forearm ahead to meet that rise.
  const face = (floor(p.x+.68*u,p.y+.68*v)-p.z)/.68
  const pitch = Math.max(grade,face)
  const weight=p.terrain && !p.tread?.(p.x,p.y) && t.mode === 'ground' ? ease((pitch-.95)/.66):0
  if (!weight) {
    if (!state) return
    state.weight=Math.max(0,state.weight-dt*7)
    if(!state.weight)t.scramble=null
    return
  }
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  const along=u*c+v*s,across=v*c-u*s
  const clearance=.048*Math.hypot(1,pitch)
  const speed=Math.hypot(p.vx,p.vy,p.vx*p.gradeX+p.vy*p.gradeY)
  function hold(side:number, lead=0): Point {
    const tangent=side*.285*along-.1*across
    const up=(1.13+.145*along+.081*side*across-clearance)/pitch
    const x=p.x+u*up-v*tangent+p.vx*lead
    const y=p.y+v*up+u*tangent+p.vy*lead
    return [x,y,floor(x,y)+clearance]
  }
  const a=hold(-1),b=hold(1)
  if (!state) {
    state=t.scramble={hands:[a,b],grip:[0,0],start:a,free:0,progress:1,weight:0,along,across}
  }
  state.weight+=Math.max(-dt*7,Math.min(dt*7,weight-state.weight))
  state.along=along
  state.across=across
  for(let i=0;i<2;i++){
    const amount=ease((.92+across*(i*2-1))/.72)
    state.grip[i]+=Math.max(-dt*6,Math.min(dt*6,amount-state.grip[i]))
  }
  // Move one hand at a time. Tying the load to distance from a fixed
  // world point keeps the other palm still on a pause or reversal.
  const [left,right]=state.hands
  if(state.progress===1) {
    const l=distance(hold(-1,.067),left),r=distance(hold(1,.067),right)
    if(Math.max(l,r)<.223)return
    state.free=l>=r?0:1
    state.start=state.hands[state.free]
    state.progress=0
  }
  const side=state.free?1:-1
  state.progress=Math.min(1,state.progress+dt*(3.9+1.48*ease(speed/1.95)))
  const reach=ease(state.progress)
  const lift=.113*Math.sin(Math.PI*reach)
  const next=hold(side, .107+.14*(1-state.progress))
  const start=state.start
  state.hands[state.free]=[
    mix(start[0],next[0],reach)-u*lift,
    mix(start[1],next[1],reach)-v*lift,
    mix(start[2],next[2],reach)+lift*.58,
  ]
}

export function scramblingPose(p:Pilot, pose:ReturnType<typeof pilotPose>,state:Scramble):BoardingPose {
  const {weight:w,along,across}=state
  const {gait,action}=pose
  const c=Math.cos(p.yaw), s=Math.sin(p.yaw)
  // Stay low and open the uphill knee to the outside. The downhill
  // hand balances on a traverse, both can brace on a steep pitch.
  gait.shift=mix(gait.shift,-.085*across,w)
  gait.height+=.043*w*gait.walk
  gait.pelvis*=1-.63*w
  action.lean=mix(action.lean,along*.34-.155*gait.run-.045*gait.walk,w)
  action.bank=mix(action.bank,.155*across,w)
  action.hipRoll*=1-.43*w
  action.swing*=1-.85*w
  action.radio*=1-w
  return {
    ...pose,
    kneeOut:w*(.55+1.48*Math.max(0,along)),
    look:w*(.21*along-.08+.26*Math.min(0,p.vx*c+p.vy*s)),
    elbowDown:.61*w,
    hand(side) {
      const [x,y,z]=state.hands[side>0?1:0]
      return [(x-p.x)*c+(y-p.y)*s,(y-p.y)*c-(x-p.x)*s,z-p.z]
    },
    gripWeight(side) {
      return ease(Math.min(w,state.grip[side>0?1:0]))
    }
  }
}
