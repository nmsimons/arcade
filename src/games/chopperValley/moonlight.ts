import type { Lot } from './buildings/inventory.ts'
import { worldPoint } from './buildings/axes.ts'
import { walkAt } from './buildings/walking.ts'
import { lamps } from './townPaving.ts'
import { reflectivePaint } from './finishes.ts'
import { pumps } from './fillingStation.ts'
import { dam, poolEdge } from './lake.ts'
import { circuitFor, lakeBuildings, lots } from './lakeBuildings.ts'
import { riverside } from './district.ts'
import { homeLot } from './home.ts'
import type { Flight } from './flight.ts'
import { surfaceWidth, surfaceHeight, surfaceOrigin } from './surface.ts'

import { indoorLight, lightCapacity, lightWindows } from './buildings/windowLights.ts'

// Cache the footprint, including the farmhouse kitchen wing. The height
// of the first lit floor is independent of the pilot's position.
type LightBounds = [number, number, number, number]
const litRooms = new Map<object, LightBounds>()
const dark: LightBounds = [0, 0, 0, 0]
const lampsByBed = new Map<Lot, { x: number; y: number }>()

// The bedside lamp comes on as Kit pages the radio. Leave the rest of
// the cabin in moonlight long enough to read the time and look around.
export function bedsideLamp(f: Flight): LightBounds {
  const alarm = f.day?.shift?.alarm
  const lot = homeLot(f.day)
  if (!alarm || f.rooms?.showing?.lot !== lot) return dark
  const time = f.time - alarm.time
  if (time > 32) return dark
  let lamp = lampsByBed.get(lot)
  if (!lamp) {
    const stand = walkAt(lot)(0).floor.props.find(p => p.item === 'nightstand')!
    lamp = worldPoint(lot, stand.x, stand.y)
    lampsByBed.set(lot, lamp)
  }
  const pulse = Math.max(0, Math.cos(6.2 * time)) ** 6
  return [lamp.x, lamp.y, Math.min(1, (32 - time) / 7), time < 6 ? pulse : 0]
}
export function roomLight(key?: object): LightBounds {
  if (!key) return dark
  const cached = litRooms.get(key)
  if (cached) return cached
  const lot = lots.find(l => l === key)
  if (!lot) return dark
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const slab of walkAt(lot)(0).floor.slabs) {
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        const { x, y } = worldPoint(lot, slab.x + sx * slab.w / 2, slab.y + sy * slab.d / 2)
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
  }
  // Coordinates are wall centrelines. Include the cap and window sills.
  const bounds: LightBounds = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 + 0.14, (y1 - y0) / 2 + 0.14]
  litRooms.set(lot, bounds)
  return bounds
}
// Only touch the transient tile. Door geometry, the reusable window mesh
// and the daylight paint shared by other renderers stay intact.
export const moonBuildings = {
  ...lakeBuildings,
  tile(i: number, j: number) {
    const tile = lakeBuildings.tile(i, j)
    for (const [lot, [first, end]] of tile.facades!) lightWindows(tile.data, lot as Lot, circuitFor(lot as Lot), first, end)
    return tile
  },
}

// Use the live itinerary, including late shifts, patient handoffs and
// departures. The pilot can look around without switching on a business.
export function occupiedFloors(f: Flight, switches = new Int32Array(lightCapacity)) {
  switches.fill(0)
  switches[circuitFor(homeLot(f.day))] = 1
  for (const { trip } of f.staff) {
    if (!trip?.inside) continue
    switches[circuitFor(trip.inside) + trip.level] = 1
  }
  return switches
}

// One metre samples. Bake light falling on the ground once at load time.
// The two values at a light's edge keep the graphic shape of a pool of light.
export function moonLamps() {
  const data = new Uint8Array(surfaceWidth * surfaceHeight)
  function pool(x: number, y: number, w: number, h: number, power: number) {
    x += surfaceOrigin - 0.5
    y += surfaceHeight / 2 - 0.5
    for (let j = Math.floor(y - h); j <= y + h; j++)
      for (let i = Math.floor(x - w); i <= x + w; i++) {
        const r = ((i - x) / w) ** 2 + ((j - y) / h) ** 2
        if (r > 1) continue
        const k = j * surfaceWidth + i
        data[k] = Math.max(data[k], power * (r < 0.24 ? 1 : r < 0.65 ? 0.67 : 0.32))
      }
  }
  // Only fixed exterior fixtures cast permanent pools. The hospital
  // entrance has its own pair of lamps, independent of the ward lights.
  const hospital = riverside.surgery
  const door = worldPoint(hospital.lot, 0, hospital.d / 2 + 1.1)
  pool(door.x, door.y, 7.1, 4.7, 179)
  for (const x of lamps) pool(x, 125.72, 5.91, 6.55, 210)
  for (const p of pumps) pool(p.x, p.y, 5.2, 6.8, 224)
  pool(8.3, 3.8, 7.3, 5.4, 178)

  return data
}

// Distant scenery uses the same sky gradient for haze. Only the open
// sky and its reflection should contain stars.
export const moonSky = `
const vec3 nightSky=vec3(.072,.125,.225);
#ifdef SKY_PASS
uniform vec2 meteor;
// The porch camera holds still for both passes. Draw on the same pixel
// grid as the fixed stars, behind any trees or ridge on the horizon.
vec3 streak(float t){
  vec2 size=projection.zw;
  vec2 travel=mix(vec2(.41,-.31),vec2(-.34,-.26),meteor.y)*size;
  vec2 start=mix(vec2(.18,.78),vec2(.77,.84),meteor.y)*size;
  vec2 delta=gl_FragCoord.xy-start-travel*t;
  float tail=clamp(-dot(delta,travel)/dot(travel,travel),0.,min(.36,t));
  vec2 offset=delta+travel*tail;
  float core=1.-smoothstep(.15,1.32,length(offset));
  float halo=1./(1.+.45*dot(offset,offset));
  float fade=smoothstep(0.,.12,t)*(1.-smoothstep(.67,1.,t))*(1.-smoothstep(0.,.36,tail));
  return fade*(vec3(1.,.95,.82)*core+vec3(.42,.59,.88)*halo);
}
float starSeed(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float starlight(vec3 dir){
  if(dir.z<=0.)return 0.;
  // An equal-area disk keeps the pattern continuous even looking straight up.
  const float radius=38.;
  vec2 id=floor(dir.xy*inversesqrt(1.+dir.z)*radius);
  float light=starSeed(id+17.);
  if(light<.5)return 0.;
  vec2 point=(id+.29+.42*vec2(starSeed(id),starSeed(id+31.)))/radius;
  float z=1.-dot(point,point);
  if(z<=0.)return 0.;
  vec3 star=vec3(point*sqrt(1.+z),z);
  // Every fragment in the cell projects the same centre. Only the pixel
  // containing it lights up, even during a slow pan.
  vec3 camera=star*skyBasis();
  vec2 clip=skyOrigin+projection.xy*camera.xy/camera.z;
  vec2 starPixel=floor((clip+1.)*.5*projection.zw);
  if(any(notEqual(starPixel,floor(gl_FragCoord.xy))))return 0.;
  // Fade the faintest stars when a few pixels span a whole cell.
  float coarse=smoothstep(.25,.55,2.*radius/(projection.x*projection.z));
  return mix(.54+.46*smoothstep(.5,1.,light),smoothstep(.76,.94,light),coarse);
}
#endif
vec3 moonColor(vec3 dir){
  // Keep the pale horizon behind the ridges, with deeper blue above it.
  vec3 c=mix(nightSky,vec3(.014,.026,.082),smoothstep(0.,.36,dir.z));
  #ifdef SKY_PASS
  if(dusk>.48)c=mix(c,vec3(.93,.96,1.),starlight(dir)*smoothstep(.48,.86,dusk));
  if(meteor.x>0. && meteor.x<1.)c+=streak(meteor.x);
  #endif
  return c;
}
`

export const moonShade = `
  vec3 viewRay=normalize((world-center)*lens-vec3(azimuth.yx*elevation.y,elevation.x));
  float rangeToEye=length(eye);
  float luma=dot(c,vec3(.23,.62,.15));
  vec3 moonBase=mix(c,vec3(luma),.42);
  float up=max(n.z,0.);
  float edgeLight=max(0.,dot(n,vec3(-.88,-.28,.28)));
  float sky=.52+.48*up;
  float beam=lit*max(0.,dot(n,normalize(vec3(lightSlope,1.))));
  // Let the moon pick out edges without lighting the whole valley floor.
  vec3 indigo=vec3(.083,.12,.233)*sky;
  vec3 silver=vec3(.146,.213,.387)*beam;
  c=vec3(.011,.020,.052)+moonBase*(indigo+silver)+vec3(.021,.045,.083)*edgeLight*lit;
  if(material==4)c+=vec3(.007,.018,.032)*up;
  if(!rotor && (material==5||material==6||material==26||material==27)){
    c=mix(c,color*vec3(.87,.75,.74)*(.63+.37*direct),material==5?.68:.49);
    c+=vec3(.088,.113,.168)*max(0.,edgeLight)*lit;
  }
  if(material==2){
    // Only a steep enough sightline picks up the moon. Break the
    // specular path into flecks on the same current as the water.
    vec2 drift=vec2(world.x-clock*.73,world.y);
    vec2 ripple=vec2(noise(drift*vec2(.24,.94)),noise(drift*vec2(.48,1.71)+5.));
    vec2 normal=normalize(vec3(lightSlope,1.)-viewRay).xy;
    float angle=length(normal-ripple*.39);
    float shine=1.-smoothstep(.04,.38,angle);
    float glint=noise(drift*vec2(.56,2.62)+ripple*.32)+.22*ripple.x;
    c+=vec3(.002,.017,.032)*(.44+.56*up);
    c+=vec3(.064,.104,.131)*lit*shine;
    if(glint>.51-.125*shine && angle<.38)
      c+=vec3(.39,.51,.55)*lit*(.19+.81*shine);
  }
  if(world.z<32. && material!=2){
    vec2 st=(world.xy+vec2(${surfaceOrigin}.,${surfaceHeight / 2}.))/vec2(${surfaceWidth}.,${surfaceHeight}.);
    float light=texture(lamps,st).r;
    float above=world.x<${poolEdge}.?world.z-${dam.pool + 2}.:world.z;
    float spill=light*clamp(1.-max(0.,above-1.55)*.29,0.,1.);
    c+=vec3(1.,.57,.175)*spill*(.19+moonBase*.87);
  }
  bool insideWall=material==8 && abs(vapor.z-${indoorLight})<.01;
  if(insideWall || ((world.z<roomLights.z?roomLights.x:roomLights.y)>0. && all(lessThan(abs(world.xy-litRoom.xy),litRoom.zw)))){
    vec3 lamplight=color*vec3(1.02,.83,.61)*(.57+.22*up+.21*lit);
    c=mix(c,lamplight,.84);
    if(alarmLamp.z>0.){
      vec3 delta=world-vec3(alarmLamp.xy,roomLights.w+.87);
      float glow=exp(-.54*dot(delta,delta));
      float sill=abs(fract((delta.x+.38*delta.y)*.79)-.5);
      float moon=.17*(1.-smoothstep(.29,.34,sill))*(1.-smoothstep(.2,3.,abs(delta.y+3.3)));
      vec3 dim=color*vec3(.31,.46,.72)*(.82+.18*lit+moon)+vec3(.012,.029,.061);
      dim+=glow*vec3(1.,.49,.16)*(color*.94+.21+.15*alarmLamp.w);
      c=mix(c,dim,alarmLamp.z);
    }
  }
  if(material!=5&&material!=6&&material!=7&&material!=26&&material!=27){
    float mist=smoothstep(38.,360.,rangeToEye);
    c=mix(c,vec3(.089,.154,.284),mist*.58);
  }
  if(material==8 && !insideWall && vapor.z>0.){
    int group=int(round(vapor.z*8.));
    c=(group==1?vec3(255,183,94):group==2?vec3(220,140,82):group==3?vec3(255,224,160):
       group==4?vec3(237,196,133):vec3(255,237,190))/255.;
  }
  // Pick out the lettering and trail blazes at walking distance.
  if(material==8 && abs(vapor.x-${Math.floor(reflectivePaint / 64)}.)<.5)
    c=mix(c,color,.53*(1.-smoothstep(26.,58.,rangeToEye)));
  if((material==8 || material==9) && vapor.z<0.)c=color;
`
