import { buildings, type Lot } from './buildings/inventory.ts'
import { worldPoint } from './buildings/axes.ts'
import { walkAt } from './buildings/walking.ts'
import { lamps } from './townPaving.ts'
import { dam, poolEdge } from './lake.ts'
import { lakeBuildings, lots } from './lakeBuildings.ts'
import { neighbours } from './district.ts'
import type { Flight } from './flight.ts'
import { surfaceWidth, surfaceHeight, surfaceOrigin } from './surface.ts'

import { buildingUse, indoorLight, lighted, lightWindows } from './buildings/windowLights.ts'

// The shop can be dark from the street and still have a work light
// when someone goes in. The occupied interior includes the whole floor,
// including the farmhouse kitchen wing. Cache its bounds on first entry.
type LightBounds = [number, number, number, number]
const litRooms = new Map<object, LightBounds>()
const dark: LightBounds = [0, 0, 0, 0]
let lamp: { x: number; y: number } | undefined

// The bedside lamp comes on as Kit pages the radio. Leave the rest of
// the cabin in moonlight long enough to read the time and look around.
export function bedsideLamp(f: Flight): LightBounds {
  const alarm = f.day?.shift?.alarm
  const lot = neighbours.pilot.lot
  if (!alarm || f.rooms?.showing?.lot !== lot) return dark
  const time = f.time - alarm.time
  if (time > 32) return dark
  if (!lamp) {
    const stand = walkAt(lot)(0).floor.props.find(p => p.item === 'nightstand')!
    lamp = worldPoint(lot, stand.x, stand.y)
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
    for (const [lot, [first, end]] of tile.facades!) lightWindows(tile.data, lot as Lot, first, end)
    return tile
  },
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
  for (const lot of lots) {
    const use = buildingUse(lot)
    if (!lighted.has(use) || use === 'watch') continue
    const depth = lot.envelope?.depth ?? buildings[lot.id].depth
    const d = depth / 2 + 1.1
    const x = lot.x - d * Math.sin(lot.turn),
      y = lot.y + d * Math.cos(lot.turn)
    const pub = use === 'hotel' || use === 'surgery'
    pool(x, y, pub ? 7.1 : 4.6, pub ? 4.7 : 3.7, pub ? 179 : 118)
  }
  for (const x of lamps) pool(x, 125.72, 5.91, 6.55, 210)
  pool(8.3, 3.8, 7.3, 5.4, 178)
  pool(-11, 5.2, 5.4, 4.7, 150)
  pool(-688, 53, 7, 6, 178)
  pool(48, 566, 6, 8, 148)
  return data
}

// Distant scenery uses the same sky gradient for haze. Only the open
// sky and its reflection should contain stars.
export const moonSky = `
const vec3 nightSky=vec3(.072,.125,.225);
#ifdef SKY_PASS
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
  float beam=lit*max(0.,dot(n,normalize(vec3(sunSlope,1.))));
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
    vec2 normal=normalize(vec3(sunSlope,1.)-viewRay).xy;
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
  bool insideWall=material==8 && vapor.z==${indoorLight};
  if(insideWall || all(lessThan(abs(world.xy-litRoom.xy),litRoom.zw))){
    vec3 lamplight=color*vec3(1.02,.83,.61)*(.57+.22*up+.21*lit);
    c=mix(c,lamplight,.84);
    if(alarmLamp.z>0.){
      vec3 delta=world-vec3(alarmLamp.xy,.87);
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
  if((material==8 || material==9) && vapor.z<0.)c=color;
`
