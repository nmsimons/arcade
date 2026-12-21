import type { Flight, Point } from './flight.ts'
import type { BoardingPose } from './crew.ts'
import type { Mesh } from './geometry.ts'
import { pilotPose } from './footwork.ts'
import { ease } from './gait.ts'

type Actor = Flight['staff'][number]
export type HandProp = 'map'|'clipboard'|'mug'|'glasses'|'radio'|'ratchet'

// Work is a hand target in the same shoulder frame as a climb. Glance
// before the next reach, pause to inspect, move on to the next part.
export function workingPose(a:Actor, clock:number): BoardingPose {
  const pose:BoardingPose=pilotPose(a)
  const j=a.trip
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
  switch (j.motion) {
    case 'cot': {
      // Turn first, sit onto the edge of the mattress, ease the sore
      // foot out towards Sal and steady the body with the other hand.
      const sit=ease((j.elapsed-.61)/.71)
      if (!sit) return pilotPose(a)
      pose.hipX=-.58*sit
      pose.hips=.971-.069*sit-.055*Math.sin(sit*Math.PI)
      pose.duck=.43*Math.sin(sit*Math.PI)+(.14+.045*check)*sit
      pose.look=-.37*sit
      pose.kneeOut=.4*sit
      pose.twist=-.093*sit
      pose.gripWeight=()=>sit
      pose.hand = side=>side<0 ? [-.67,-.226,.84] : [-.187,.162,1.022]
      const feet=pose.foot!
      pose.foot=side=>{
        const start=feet(side)
        return {
          x:start.x*(1-sit)+(side<0?-.214:.008)*sit,
          y:start.y*(1-sit)+side*.157*sit, pitch:-.17*sit,
          clearance:start.clearance*(1-sit)+(side<0?.23+.013*weight:.36)*sit, yaw:.094*side*sit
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
    case 'rest': {
      pose.shift=(.06+.01*weight)*strength
      pose.duck=.071+.036*attention
      pose.look=(-.22*attention-.03)*strength
      pose.hand = side=>side<0 ? [.23,-.09,1.04] : [.24,-.03,1.06]
      break
    }
    case 'signal': {
      const wave = ease(.68+Math.sin(phase*.94))
      pose.gripWeight = side=>side>0 ? strength*wave : 0
      pose.look = .23*wave-.08
      pose.twist = -.17*wave
      pose.duck = .04+.05*check
      pose.hand = ()=>[.16+.08*check,.34+.25*Math.sin(t*6.5),2.01+.065*Math.cos(t*12.99)]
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
      const sip=ease(1.8*Math.sin(phase*.51)-.57)
      pose.look=(.11*sip-.18)*strength
      pose.prop='mug'
      pose.gripWeight=side=>side<0?strength:0
      pose.hand=()=>[.312-.092*sip,-.194+.109*sip,1.11+.355*sip+.019*weight]
      break
    }
    case 'watch': {
      const up=ease(1.44*Math.cos(phase*.62)+.32)
      pose.prop='glasses'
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

// Attach props to the solved glove so even the last centimetre of reach
// follows the arm through a turn or a change of stance.
export function drawProp(m:Mesh,prop:HandProp,at:Point,place:(x:number,y:number,z:number)=>Point) {
  m.transform=([x,y,z])=>place(x+at[0],y+at[1],z+at[2])
  switch(prop){
    case 'map':
    case 'clipboard': {
      const map=prop==='map', width=map?.299:.233
      m.transform=([x,y,z])=>place(at[0]+.745*x-.667*z,at[1]+y,at[2]+.667*x+.745*z)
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
    case 'radio':
      m.box(-.037,-.028,-.102,.078,.058,.205,0x26414e)
      m.box(.012,.009,.095,.016,.014,.119,0x26414e)
      break
    case 'glasses':
      for(const y of [.053,.16])m.tube([-.06,y,.052],[.138,y,.052],.055,0x22333e,7)
      m.box(-.033,.067,.046,.108,.11,.04,0x233946)
      break
    case 'mug':
      m.cone(0,.073,-.048,.058,.065,.128,0xf6ddb7,8)
      m.cone(0,.073,.08,.046,.045,.006,0x6a432f,8)
      break
    case 'ratchet':
      m.box(-.089,-.018,.012,.241,.037,.032,0x99b4bc)
      m.box(.119,-.032,-.08,.065,.066,.123,0x66848b)
      break
  }
}
