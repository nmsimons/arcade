import type { Greeting } from './greeting.ts'
import type { Flight, Point } from './flight.ts'
import type { BoardingPose } from './crew.ts'
import { nozzleGrip, type Grip } from './hands.ts'
import { Mesh } from './geometry.ts'
import { pilotPose } from './footwork.ts'
import { ease } from './gait.ts'
import type { Injury } from './injury.ts'
import { watchPose } from './watchChange.ts'
import { rockPose } from './climbingTrip.ts'
import { seatedPose } from './chairs.ts'
import { offerPaw } from './stanley.ts'
import { fuelHandle } from './fillingStation.ts'

type Actor = Flight['staff'][number]
export type HandProp = 'map'|'clipboard'|'mug'|'sandwich'|'glasses'|'radio'|'ratchet'|'letter'|'coil'|'camera'|'basket'|'purse'|'groceries'

// The examiner's hand and the seated patient's gaze share one rhythm.
const eyeTest = (t: number) => Math.sin(1.62*t)

// Mirror the last step from either end of the bakery aisle. Each takes
// the other's left shoulder, one hand high and one low. Keep the soles
// planted through the squeeze and reverse the steps on the way out.
export function embrace(a: Actor, time: number): BoardingPose {
  const { foot, ...rest } = pilotPose(a)
  const close = ease((time - 2.55) / .85) * ease((7.06 - time) / .94)
  const arms = ease((time - 2.18) / .73) * ease((7.19 - time) / .92)
  return {
    ...rest, hipX: .38 * close, shift: .115 * close, duck: .087 * close,
    look: -.19 * close, twist: -.08 * close, elbowOut: .78 * arms, elbowDown: .9 * (1 - arms),
    gripWeight: () => arms,
    hand: side => [.51 + .42 * close, side * (.43 - .25 * close) - .09 * close, side > 0 ? 1.46 : 1.2],
    foot(side) {
      const delay = side > 0 ? 0 : .38
      const step = ease((time - 2.4 - delay) / .47) * ease((7.16 - time - delay) / .5)
      const at = foot(side)
      return { ...at, x: at.x + (.32 + .053 * side) * step, y: at.y + .072 * step,
        clearance: at.clearance + .25 * step * (1 - step) }
    },
  }
}

// Both the assisted transfer and the examination end up on the same
// mattress edge. A walking patient starts from a mark in the aisle.
export const cotEdge = -.58
export function cotSeat(injury?: Injury, hipX = 0) {
  const sore = injury?.kind === 'leg' ? injury.side : 0
  return {
    hipX, hips: .925, duck: .14, reach: 0, kneeOut: .17, look: -.37,
    hand: s => s === sore ? [hipX + .393,.162*s,1.022] : [hipX - .09,.226*s,.87],
    foot: s => ({ x: hipX + (s === sore ? .588 : .366), y:.157*s, yaw:.094*s, pitch:-.17, clearance: s === sore ? .475 : .408 }),
  } satisfies BoardingPose
}

// Work is a hand target in the same shoulder frame as a climb. Glance
// before the next reach, pause to inspect, move on to the next part.
function taskPose(a:Actor, clock:number): BoardingPose {
  if (a.trip?.climbing) {
    const j=a.trip
    return j.path[j.next-1].climb==='ladder' ? watchPose(a,j) : rockPose(j)??pilotPose(a)
  }
  const pose:BoardingPose=pilotPose(a)
  const j=a.trip
  const load = j?.path.at(-1)
  const bags = j && load?.groceries && !j.path.slice(j.next - 1, -1).some(p => p.action)
  if (j && (load?.basket || bags)) {
    const offer = j.period !== 'arrival' && j.next === j.path.length ?
      ease(j.elapsed / .7) * ease((5 - j.elapsed) / 1.5) : 0
    const swing = Math.min(1, a.speed / 1.5) * Math.sin(clock * 5)
    pose.prop = bags ? 'groceries' : 'basket'
    pose.hand = () => [.17 + .053 * swing + .28 * offer, -.39 + .18 * offer, .94 + .21 * offer]
    pose.gripWeight = side => side < 0 ? 1 : 0
    pose.elbowDown = .82
    return pose
  }
  if (j?.aside) {
    pose.look = .28
    return pose
  }
  if (j?.fuel && j.path[j.next-1].nozzle) {
    const tip = fuelHandle(j.fuel,a)
    const dx=tip.x-a.x, dy=tip.y-a.y, c=Math.cos(a.yaw), s=Math.sin(a.yaw)
    pose.hand=()=>[dx*c+dy*s,dy*c-dx*s,tip.z-a.z]
    pose.gripWeight=side=>side>0 ? tip.grip : 0
    pose.grip=side=>side>0 ? nozzleGrip(tip.yaw-a.yaw,tip.grip) : undefined
    pose.elbowDown=.82
    pose.duck=.19*tip.grip+.26*tip.connected
    pose.twist=.11*tip.grip
    pose.look=-.31*tip.grip+.12*tip.connected*Math.sin(clock*1.63)
    pose.glance=tip.connected*(.35+.32*Math.cos(clock*1.07))
    return pose
  }
  if (!j?.motion || j.wait<=0) return pose
  const strength=ease((j.elapsed-.16)/.68)*ease(j.wait/.67)
  if(!strength)return pose
  const t=clock+a.index*4.87
  const phase=t*(.81+.036*(a.index%6))+.4*Math.sin(t*.42)
  const attention=ease(.68+Math.cos(phase*.61)+.28*Math.cos(phase*1.31))
  const check=Math.sin(phase*1.27)
  const weight=Math.sin(phase*.84)
  pose.shift=.027*weight*strength
  pose.duck=(.095+.034*attention)*strength
  pose.twist=.081*check*strength
  pose.glance=(.15*weight+.16*check*(1-attention))*strength
  pose.look=(-.23*attention-.14)*strength
  pose.elbowDown=.64
  pose.gripWeight=()=>strength
  // Binoculars stay down indoors, except for whoever has the fire watch.
  const indoors = j.inside && j.inside.envelope?.use !== 'watch'
  switch (j.motion === 'watch' && indoors ? 'talk' : j.motion) {
    case 'cot': {
      // Only an injured leg is extended towards Sal. With a sling or
      // head dressing, sit squarely and brace with the free hand.
      const sit=ease((j.elapsed-.61)/.71)
      if (!sit) return pilotPose(a)
      const sore = a.injury?.kind === 'leg' ? a.injury.side : 0
      const end = cotSeat(a.injury, cotEdge)
      pose.shift = (pose.gait?.shift ?? 0)*(1-sit)
      pose.hipX=end.hipX*sit
      pose.hips=(pose.gait?.height ?? .971)*(1-sit)+end.hips*sit-.055*Math.sin(sit*Math.PI)
      pose.duck=.43*Math.sin(sit*Math.PI)+(end.duck+.045*check)*sit
      pose.look=end.look*sit
      if (a.injury?.kind === 'head') {
        const watch=ease((j.elapsed-1.52)/.7)
        pose.look=.42*watch
        pose.glance=(.44-.18*eyeTest(clock-.14))*watch
      }
      pose.kneeOut=end.kneeOut*sit
      pose.twist=-.093*sore*sit
      pose.gripWeight=()=>sit
      pose.hand = end.hand
      const pastime=j.recovery?.motion
      if(pastime) {
        pose.glance=.12*weight
        pose.look=-.14-.22*attention
        const free = a.injury?.kind==='head' ? 1 : a.injury?.kind==='arm' ? -a.injury.side : -1
        if(pastime==='letter'||pastime==='list'||pastime==='eat'){
          pose.prop=pastime==='eat'?'sandwich':pastime==='list'?'clipboard':'letter'
          pose.propSide=free
          const sip = pastime==='eat' ? ease(1.8*Math.sin(phase*.51)-.57) : 0
          pose.toMouth = sip * sit
          pose.hand = side => side===free ?
            [cotEdge+.382-.18*sip,(.128-.04*sip)*free,1.16+.047*weight+.265*sip] :
            pastime==='list' ? [cotEdge+.31+.027*check,(.07+.048*Math.sin(phase*4.7))*side,1.22+.047*weight] : end.hand(side)
        }
      }
      const feet=pose.foot!
      pose.foot=side=>{
        const start=feet(side)
        const foot=end.foot(side)
        return {
          x:start.x*(1-sit)+foot.x*sit,
          y:start.y*(1-sit)+foot.y*sit, pitch:start.pitch*(1-sit)+foot.pitch*sit,
          clearance:start.clearance*(1-sit)+(foot.clearance+(side === sore ? 0 : .013*weight))*sit, yaw:foot.yaw*sit
        }
      }
      break
    }
    case 'ankle': {
      pose.hips=.965-.462*strength
      pose.duck=(.66+.078*weight)*strength
      pose.twist=.041*check
      pose.kneeOut=.71*strength
      pose.look=-.47*strength
      pose.hand=side=>[.674+.044*weight,.11*side,.465+.035*check]
      pose.foot=side=>({x:side*.279*strength,y:side*.171,pitch:side<0?-.66*strength:0,clearance:0,yaw:side*.18})
      break
    }
    case 'sling': {
      pose.duck=(.43+.07*attention)*strength
      pose.look=-.32*strength
      pose.hand=side=>side<0 ? [.65+.018*weight,-.11,1.09] : [.71,.038,1.18+.025*check]
      break
    }
    case 'eyes': {
      // Stay upright and give the seated patient a moving point to follow.
      pose.duck=.08*strength
      pose.look=-.055*strength
      pose.hand=side=>side>0 ? [.553,.06+.21*eyeTest(clock),1.56+.042*check] : [.18,-.16,1.03]
      break
    }
    case 'rest': {
      pose.shift=(.06+.01*weight)*strength
      pose.duck=.071+.036*attention
      pose.look=(-.22*attention-.03)*strength
      pose.hand = side=>side<0 ? [.23,-.09,1.04] : [.24,-.03,1.06]
      break
    }
    case 'camp':
    case 'paw':
    case 'kneel': {
      // Lower onto the right knee to reach a coupling. At camp the
      // right boot goes forward instead, with a hand braced on the rock.
      const paw=j.motion==='paw'
      const fix=j.motion!=='camp'
      const down=ease((j.elapsed-.28)/.97)*ease(j.wait/.97)
      const pull=attention*(.53+.47*Math.cos(phase*5.12))
      const floor=fix?.51:.165
      const lean=Math.sin(down*Math.PI)
      const sleep=j.period==='evening'&& !fix
      const nod=sleep?.43+.082*weight:.16*attention
      pose.hips=(pose.gait?.height??.956)*(1-down)+floor*down
      pose.hipX=(fix?-.035:-.145)*down
      pose.duck=down*(fix?.65+.27*pull:.044+nod*.44)+.52*lean
      pose.look=down*(fix?-.33+.09*check:-nod)
      pose.shift=down*(fix?.024+.013*pull:.018*weight)
      pose.kneeOut=down*(fix?.078:.25)
      pose.twist=down*(fix?.104*check-.09:.087*weight)
      const feet=pose.foot!
      pose.foot=side=>{
        const foot=feet(side)
        const right=side>0
        const step=fix?(right?-.66:.38):(right?.796:.247)
        const pitch=right?(fix?-1.21:.76):0
        const x=foot.x+(step-foot.x)*down
        const y=foot.y+(.181*side-foot.y)*down
        const lift=(right?.136:.069)*lean
        const z=a.floor(a.x+x*Math.cos(a.yaw)-y*Math.sin(a.yaw),a.y+y*Math.cos(a.yaw)+x*Math.sin(a.yaw))-a.z
        return {x,y,yaw:foot.yaw*(1-down)+side*down*(fix?.06:.21),pitch:foot.pitch*(1-down)+pitch*down,
          clearance:lift+foot.clearance*(1-down)+Math.max(-.15,Math.min(.15,z))*down}
      }
      pose.gripWeight=()=>down
      if(fix&&!paw)pose.prop='ratchet'
      pose.hand=side=>{
        const lift=.69*(1-down)
        if(paw){
          const shake=offerPaw(j)
          return side>0?[.534+.037*shake,.119,.519-.148*shake+lift]:[.542+.071*check,-.076,.783+.038*weight+lift]
        }
        if(fix)return side<0?[.54+.066*pull,-.087,.606-.161*pull+lift]:[.483,.146,.616+.045*check+lift]
        return side<0?[.22,-.187,.518+.024*weight+lift]:[-.392,.27,.078+lift]
      }
      break
    }
    case 'signal': {
      const wave = ease(.68+Math.sin(phase*.94))
      const free = a.injury?.kind === 'arm' ? -a.injury.side : 1
      pose.gripWeight = side=>side===free ? strength*wave : 0
      if (a.injury?.kind === 'leg') pose.shift = pose.gait?.shift
      pose.look = .23*wave-.08
      pose.twist = -.17*free*wave
      pose.duck = .04+.05*check
      pose.hand = ()=>[.16+.08*check,free*(.34+.25*Math.sin(t*6.5)),2.01+.065*Math.cos(t*12.99)]
      break
    }
    case 'photo': {
      // Check the back of the camera, frame the shot, settle the
      // elbows and press the shutter once before lowering it again.
      const frame=(phase*.135)%1, up=j.period==='arrival'?0:ease((frame-.12)/.12)*ease((.76-frame)/.11)
      const press = ease((frame-.51)/.035)*ease((.58-frame)/.035)
      pose.prop='camera'
      pose.duck=(.14-.108*up)*strength
      pose.look=(-.42+.395*up)*strength
      pose.twist=(.15*check-.09)*strength
      pose.glance=(1-up)*.14*weight*strength
      pose.hand=side=>[.397-.166*up,side*.106,1.19+.395*up+.053*weight*(1-up)-(side>0?.025*press:0)]
      break
    }
    case 'coil': {
      // The left hand carries the weight of the coil. Pull a length
      // out and bring the right hand back to lay it over the bundle.
      const t=phase*3.15, draw=.5-.5*Math.cos(t)
      pose.prop='coil'
      pose.duck=(.105+.064*draw)*strength
      pose.look=(-.24-.155*draw)*strength
      pose.twist=(.16*draw-.07)*strength
      pose.hand=side=>side<0 ? [.37,-.138-.065*draw,1.205+.036*weight] :
        [.39+.048*Math.sin(t),.045+.42*draw,1.185-.22*Math.sin(t)+.036*weight]
      break
    }
    case 'letter': {
      const height=1.21+.082*attention+.028*weight
      pose.prop='letter'
      pose.look=(-.31-.135*attention)*strength
      pose.hand=side=>[.36+.017*weight,side*.104,height+side*.015*check]
      break
    }
    case 'look': {
      const shade=ease(.65+1.35*Math.cos(.53*phase))
      pose.gripWeight=side=>side>0?shade*strength:0
      pose.glance=.32*weight*strength
      pose.look=(.094+.175*check)*strength
      pose.twist=.22*weight*strength
      pose.duck=.042*strength
      pose.hand=()=>[.224,.102+.064*weight,1.709+.028*check]
      break
    }
    case 'talk': {
      const explain=ease(.45+1.55*Math.sin(phase*1.24))
      pose.look=(-.058+.072*Math.sin(phase*3.6))*strength
      pose.duck=(.081-.049*explain)*strength
      pose.glance=.064*check*strength
      pose.gripWeight=side=>(side>0?explain:attention*.63)*strength
      pose.hand=side=>[.334+.115*weight,(.218+.085*check)*side,1.19+.115*Math.sin(phase*3.32+side)]
      break
    }
    case 'list':
    case 'read': {
      const map=j.motion==='read'
      const height=1.17+.045*weight+.095*attention
      const page=.36+.018*check
      pose.prop=map?'map':'clipboard'
      pose.look=(-.28-.19*attention)*strength
      pose.twist=-.082*strength
      pose.hand=side=> {
        if(side<0)return [page,-.142,height]
        if(map)return [page+.014,.167,height+.021*check]
        const write=attention*(.5+.5*Math.sin(phase*5.1))
        return [page-.075+.053*write,.092-.12*write,height+.068+.023*check]
      }
      break
    }
    case 'serve':
    case 'work':
    case 'repair': {
      const repair=j.motion==='repair', serving=j.motion==='serve'
      const reach=serving?.34:repair?.495:.446
      const busy=attention*(.55+.45*Math.cos(phase*(repair?5.82:3.41)))
      pose.duck=(serving?.038:.13+.19*attention+.078*busy)*strength
      pose.twist=(.07*weight+.089*busy)*strength
      pose.look=(serving?-.09:-.21-.16*attention)*strength
      if(repair)pose.prop='ratchet'
      pose.hand=side=>side<0
        ? [reach-.057+.072*attention,-.229+.08*check,1+.069*weight]
        : [reach+.09*busy,.135+.106*weight-.086*busy,1.06+.093*busy+.052*check]
      break
    }
    case 'pour':
    case 'eat': {
      const bite=j.motion==='eat'
      const sip=ease(1.8*Math.sin(phase*.51)-.57)
      pose.look=((bite?-.085:.15)*sip-.12)*strength
      pose.prop=bite?'sandwich':'mug'
      pose.toMouth=sip*strength
      pose.gripWeight=side=>side<0||j.path[j.next-1].chair?strength:0
      pose.hand=side=>side>0?[.448,.179+.06*check,1.16]:
        [.33,-.194,1.19+.019*weight]
      break
    }
    case 'watch': {
      const up=ease(1.44*Math.cos(phase*.62)+.32)
      pose.prop='glasses'
      pose.toEyes=up*strength
      pose.duck=.02*strength
      pose.glance=.034*weight*strength
      pose.look=-.055*strength
      pose.twist=check*.17*strength
      pose.hand=side=>[.32-.079*up,side*.105+.029*check,1.02+.548*up]
      break
    }
    case 'radio':
      pose.prop='radio'
      pose.gripWeight=side=>side<0?strength:0
      pose.hand=()=>[.228,-.199+.05*attention,1.12+.324*attention]
      pose.look=.086*weight*strength
      pose.duck=.022*strength
      break
  }
  return pose
}

// The response starts after the pilot's raised hand. Keep props, seated
// contact and injuries intact even when a meeting interrupts an activity.
export function workingPose(a:Actor, clock:number, greeting?: Greeting): BoardingPose {
  const pose = taskPose(a,clock)
  const t = greeting ? clock - greeting.started - greeting.reply : -1
  const span = greeting ? greeting.end - greeting.reply : 0
  const nod = greeting ? greeting.nod * ease((t + .07) / .19) * ease((.43 - t) / .31) : 0
  const lift = greeting ? greeting.lift * ease((t + .08) / .32) * ease((span + .21 - t) / .48) : 0
  const j=a.trip
  const stop=j?.wait && j.path[j.next-1]
  if(j && stop && (stop.chair || stop.nozzle || j.motion==='camp' || j.motion==='kneel' || j.motion==='paw')){
    if(stop.chair)seatedPose(pose,j,stop)
    const angle=j.gaze??((j.facing??a.yaw)-a.yaw)
    const glance=Math.atan2(Math.sin(angle),Math.cos(angle))
    const weight=j.gaze===undefined?1:ease(a.attention)
    pose.glance=(pose.glance??0)+weight*Math.max(-.78,Math.min(.78,glance))
    pose.twist=(pose.twist??0)+weight*Math.max(-.24,Math.min(.24,glance*.31))
    if(a.attention)pose.look=.14 - .17*nod
    return pose
  }
  if (!a.attention) return pose
  const focus = ease(a.attention)
  const phase = clock*1.46 + a.index*2.13
  const mix = (from = 0, to = 0) => from + (to-from)*focus
  const mood = greeting?.mood
  const aside = mood === 'anxious' ? .38 : mood === 'awkward' ? -.31 : mood === 'grumpy' ? .49 : 0
  const glance = ease((t + .11) / .23) * ease((span + .21 - t) / .32)
  pose.glance = mix(pose.glance,.047*Math.cos(phase) + aside * glance)
  pose.look = mix(pose.look,.079-.158*nod+.023*Math.sin(phase*1.33))
  if (a.trip?.motion === 'cot') return pose
  if (pose.toMouth) pose.toMouth *= 1 - focus
  if (pose.toEyes) pose.toEyes *= 1 - focus
  pose.duck = mix(pose.duck,.024+.069*nod)
  if (!a.injury) pose.shift = mix(pose.shift,.028*Math.sin(phase*.6)-.018*lift)
  pose.twist = mix(pose.twist,.04*Math.cos(phase*.6)-.129*lift + (mood === 'grumpy' ? .19*glance : 0))
  const hand = pose.hand, grip = pose.gripWeight
  pose.elbowDown = mix(pose.elbowDown,.7)
  pose.gripWeight = side => mix(hand ? grip?.(side) ?? 1 : 0, side<0 ? (pose.prop ? 1 : 0) : .13+.87*lift)
  pose.hand = side => {
    const start = hand?.(side) ?? [.14,.29*side,.92]
    const hold = side<0 && pose.prop
    return [mix(start[0],hold ? .26 : .12+.28*lift), mix(start[1],hold ? -.25 : (.29+.12*lift)*side),
      mix(start[2],hold ? 1+.013*Math.cos(phase) : .92+(.36+.06*Math.sin(phase))*lift)]
  }
  return pose
}

// Match the near rim or first bite to the moving mouth in any stance.
// Rotate the cup about its lip so the handle tips with the wrist.
const mug = { offset: 0.107, radius: 0.065, rim: 0.072 }
export function liftToMouth(hand: Point, mouth: Point, side: number, lift: number, drink: boolean) {
  const tip = drink ? 0.42 * ease((lift - 0.58) / 0.42) : 0
  const x = drink ? mug.radius * Math.cos(tip) + mug.rim * Math.sin(tip) : 0.06
  const y = (drink ? mug.offset : 0.074) * side
  const z = drink ? mug.radius * Math.sin(tip) - mug.rim * Math.cos(tip) : -0.016
  hand[0] += (mouth[0] + x - hand[0]) * lift
  hand[1] += (mouth[1] + y - hand[1]) * lift
  hand[2] += (mouth[2] + z - hand[2]) * lift
  return tip
}

// Where the left glove sits on raised binoculars, in the head's own frame,
// so the eyepieces meet the eyes. The right glove mirrors it.
export const eyepiece = { x: .214, y: .1065, z: .112 }

// Close just the fingers carrying the prop, leaving the other hand free.
export function propGrip(prop: HandProp, amount: number, tilt: number): Grip | undefined {
  if (prop === 'ratchet' || prop === 'basket' || prop === 'groceries') return { axis: [1, 0, 0], amount }
  if (prop === 'camera') return { axis: [0, 0, 1], amount: .78 * amount }
  if (prop === 'purse') return { axis: [1, 0, 0], amount }
  if (prop === 'radio' || prop === 'mug') return { axis: [-Math.sin(tilt), 0, Math.cos(tilt)], amount }
}

// Attach props to the solved glove so even the last centimetre of reach
// follows the arm through a turn or a change of stance.
const props = new Map<HandProp,Mesh>()
export function drawProp(m:Mesh,prop:HandProp,at:Point,place:(x:number,y:number,z:number)=>Point,side=-1,tilt=0) {
  const shift = side<0 ? 0 : prop==='sandwich' ? .146 : .218
  const c = Math.cos(tilt), s = Math.sin(tilt)
  m.transform=([x,y,z])=>place(at[0]+x*c-z*s,at[1]+(prop==='mug' ? -side*y : y-shift),at[2]+z*c+x*s)
  if(!props.has(prop))props.set(prop,buildProp(prop))
  m.stamp(props.get(prop)!)
}
function buildProp(prop:HandProp) {
  const m=new Mesh()
  switch(prop){
    case 'groceries': {
      m.box(-.17, -.097, -.446, .34, .194, .307, 0xd9a661)
      m.box(-.177, -.106, -.195, .354, .212, .058, 0xf7c577)
      m.box(-.171, -.098, -.37, .342, .196, .064, 0x306343)
      for (const side of [-1, 1]) {
        m.tube([side * .085, 0, -.15], [side * .065, 0, 0], .012, 0x603622, 6)
        m.cone(side * .09, .035, -.15, .057, .032, .067, side < 0 ? 0x91ae40 : 0xbe4027, 7)
      }
      m.tube([-.065, 0, 0], [.065, 0, 0], .014, 0x603622, 6)
      break
    }
    case 'basket': {
      const wicker = 0xb16832
      m.box(-.19, -.114, -.32, .38, .228, .134, wicker)
      for (const z of [-.298, -.248, -.199]) m.box(-.197, -.121, z, .394, .242, .018, 0xefad5d)
      m.box(-.17, -.124, -.186, .34, .248, .017, 0xfff2cc)
      for (const x of [-.15, -.03, .09]) m.box(x, -.125, -.184, .039, .25, .018, 0xc3442c)
      for (const x of [-.11, .11]) for (const y of [-.058, .058]) {
        m.tube([x, y, -.164], [x, y, -.114], .052, 0xe59636, 7)
        m.box(x - .027, y - .007, -.115, .054, .014, .008, 0xffdf98)
      }
      m.tube([-.10, 0, 0], [.10, 0, 0], .019, wicker, 6)
      for (const s of [-1, 1]) m.tube([s * .10, 0, 0], [s * .18, 0, -.194], .016, wicker, 6)
      break
    }
    case 'camera':
      m.box(-.047,.005,-.046,.104,.202,.131,0x283c48)
      m.tube([.049,.105,.017],[.132,.105,.017],.061,0x192d39,8)
      m.tube([.13,.105,.017],[.136,.105,.017],.041,0x6bafbe,8)
      m.box(-.038,.014,.083,.087,.184,.012,0xb6bab2)
      // Rear LCD and shutter button, visible over the photographer’s shoulder.
      m.box(-.055,.036,-.029,.01,.132,.092,0x101f29)
      m.box(-.057,.044,-.021,.004,.116,.076,0x62b8c5)
      m.box(-.058,.044,-.021,.004,.116,.031,0x28605a)
      m.cone(.013,.175,.095,.017,.017,.009,0xc54e32,8)
      break
    case 'coil': {
      const loop=(i:number):Point=>[.025*Math.sin(i),.135*Math.sin(i*Math.PI/5),.204*(Math.cos(i*Math.PI/5)-1)]
      for(let i=0;i<10;i++)m.tube(loop(i),loop(i+1),.04,0xf2ad32,5)
      m.box(-.03,-.078,-.049,.093,.156,.094,0x39858c)
      break
    }
    case 'letter':
      m.transform=([x,y,z])=>[.59*x-.81*z,y,.81*x+.59*z]
      m.box(-.084,-.006,0,.172,.226,.011,0xffefc3)
      m.box(.015,.135,.011,.054,.071,.006,0x638a9b)
      break
    case 'map':
    case 'clipboard': {
      const map=prop==='map', width=map?.299:.233
      m.transform=([x,y,z])=>[.745*x-.667*z,y,.667*x+.745*z]
      m.box(-.12,.015,-.015,.282,width,.022,map?0xffebc1:0x965437)
      if(map) {
        m.box(-.12,width*.54,.006,.28,.018,.005,0x59a8a3)
        m.box(.018,width*.54,.006,.098,.098,.005,0x80a660)
      } else {
        m.box(-.097,.034,.008,.233,width-.038,.008,0xffedc6)
        m.box(.119,.084,.015,.042,.086,.018,0x475555)
      }
      break
    }
    case 'purse':
      m.box(-.135, -.052, -.26, .27, .11, .16, 0xd89a21)
      m.box(-.138, -.06, -.173, .276, .12, .069, 0xffcd5a)
      for (const d of [-1, 1]) m.tube([0, 0, .016], [.112 * d, 0, -.13], .014, 0xffd478, 5)
      m.box(.028, -.108, -.21, .08, .066, .176, 0x213e47)
      m.box(.081, -.088, -.036, .016, .015, .159, 0x203444)
      m.box(.043, -.111, -.085, .046, .008, .028, 0x80d3b9)
      break
    case 'radio':
      m.box(-.037,-.028,-.102,.078,.058,.205,0x26414e)
      m.box(.012,.009,.095,.016,.014,.119,0x26414e)
      break
    case 'glasses':
      for(const y of [.053,.16])m.tube([-.06,y,.052],[.138,y,.052],.055,0x22333e,7)
      m.box(-.033,.067,.046,.108,.11,.04,0x233946)
      break
    case 'mug':
      m.cone(0,mug.offset,-.056,.058,mug.radius,mug.rim+.056,0xf6ddb7,8)
      m.cone(0,mug.offset,mug.rim,.046,.045,.006,0x6a432f,8)
      m.tube([0,0,-.043],[0,0,.055],.013,0xf6ddb7,6)
      for (const z of [-.043,.055]) m.tube([0,0,z],[0,.055,z],.013,0xf6ddb7,6)
      break
    case 'sandwich':
      m.box(-.052,.012,-.024,.138,.135,.028,0xe9a85a)
      m.box(-.059,.009,.004,.148,.142,.022,0x93af49)
      m.box(-.052,.012,.026,.138,.135,.028,0xffda91)
      break
    case 'ratchet':
      m.box(-.089,-.018,-.016,.241,.037,.032,0x99b4bc)
      m.box(.119,-.032,-.08,.065,.066,.123,0x66848b)
      break
  }
  return m
}
