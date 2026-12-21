import { buildings, type Lot } from './buildings/inventory.ts'
import { worldPoint } from './buildings/axes.ts'
import { walkAt } from './buildings/walking.ts'
import { lamps } from './townPaving.ts'
import { dam, poolEdge } from './lake.ts'
import { lakeBuildings, lots } from './lakeBuildings.ts'
import { surfaceWidth, surfaceHeight, surfaceOrigin } from './surface.ts'

// The public areas stay lit. Workshop floors, shops and paddocks go dark.
const lighted = new Set([
  'cottage',
  'chalet',
  'cabin',
  'farmhouse',
  'hotel',
  'surgery',
  'mess',
  'bunkhouse',
  'pilot',
  'watch',
  'signal',
  'station',
  'hangar',
  'wharf',
])
const buildingUse = (lot: Lot) => lot.envelope?.use ?? lot.id

// The shop can be dark from the street and still have a work light
// when someone goes in. The occupied interior includes the whole floor,
// including the farmhouse kitchen wing. Cache its bounds on first entry.
type LightBounds = [number, number, number, number]
const litRooms = new Map<object, LightBounds>()
const dark: LightBounds = [0, 0, 0, 0]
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
const panes = new Set([0x27434d, 0x345264, 0x31515a, 0x2c4649, 0x274453])
const transoms = new Set([0x52717a, 0x668b97, 0x54737a, 0x587682])

// Only touch the transient tile. Door geometry, the reusable window mesh
// and the daylight paint shared by other renderers stay intact.
export const moonBuildings = {
  ...lakeBuildings,
  tile(i: number, j: number) {
    const tile = lakeBuildings.tile(i, j)
    const d = tile.data
    for (const [key, [first, end]] of tile.facades!) {
      const lot = key as Lot
      const use = buildingUse(lot)
      const flat = use === 'bakery' || use === 'hardware'
      if (!lighted.has(use) && !flat) continue
      for (let k = first * 5; k < end * 5; k += 15) {
        const top = transoms.has(d[k + 3])
        if (!top && !panes.has(d[k + 3])) continue
        const x = (Math.min(d[k], d[k + 5], d[k + 10]) + Math.max(d[k], d[k + 5], d[k + 10])) / 2
        const y = (Math.min(d[k + 1], d[k + 6], d[k + 11]) + Math.max(d[k + 1], d[k + 6], d[k + 11])) / 2
        const upper = d[k + 2] - lot.z > 3.1
        // June and Martin live above their shops. Leave the display
        // windows and the street-level transom dark after closing.
        if (flat && !upper) continue
        // Keep a single lit room in a cottage. Guests upstairs at the
        // Switchback leave a mix of bright and curtained rooms.
        const bay = Math.round(x - lot.x) + Math.round(y - lot.y)
        if (
          use === 'hotel'
            ? upper && Math.abs(bay) % 4 < 2
            : use === 'station' || use === 'hangar'
              ? x > lot.x - 1
              : use !== 'surgery' && use !== 'watch' && x > lot.x + 0.08
        )
          continue
        // Keep the daytime paint. The fractional part of the facade
        // material carries a lighting group for the dusk transition.
        const group = use === 'surgery' || use === 'station' ? (top ? 5 : 4) : top ? 3 : upper ? 2 : 1
        for (let t = k; t < k + 15; t += 5) d[t + 4] = 8 + group / 8
      }
    }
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

// A high full moon stays above the view. Sparse stars stay fixed to
// angular cells in the sky as the player banks or yaws.
export const moonSky = `
const vec3 nightSky=vec3(.072,.125,.225);
float starSeed(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
vec3 moonColor(vec3 dir){
  vec2 p=mat2(.92,.39,-.39,.92)*vec2(atan(dir.y,dir.x)*44.,dir.z*44.);
  vec2 id=floor(p);
  vec2 spot=vec2(starSeed(id),starSeed(id+31.));
  float d=length(fract(p)-(.16+.68*spot));
  vec3 c=nightSky;
  if(d<.028+.036*spot.x && dir.z>0. && starSeed(id+17.)>.64)c+=vec3(.48,.48,.48)*(.24+.76*spot.y);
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
  vec3 indigo=vec3(.12,.19,.335)*sky;
  vec3 silver=vec3(.27,.405,.575)*beam;
  c=vec3(.016,.034,.079)+moonBase*(indigo+silver)+vec3(.021,.045,.083)*edgeLight*lit;
  if(material==4)c+=vec3(.009,.027,.038)*up;
  if(material==5||material==6||material==26||material==27){
    c=mix(c,color*vec3(.87,.75,.74)*(.63+.37*direct),material==5?.68:.49);
    c+=vec3(.088,.113,.168)*max(0.,edgeLight)*lit;
    if(material==5 && color.b>color.r)c+=vec3(.072,.140,.19)*up;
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
    c+=vec3(.002,.026,.045)*(.44+.56*up);
    c+=vec3(.064,.104,.131)*lit*shine;
    if(glint>.51-.125*shine && angle<.38)
      c+=vec3(.39,.51,.55)*lit*(.19+.81*shine);
  }
  if(world.z<32. && material!=2){
    vec2 st=(world.xy+vec2(${surfaceOrigin}.,${surfaceHeight / 2}.))/vec2(${surfaceWidth}.,${surfaceHeight}.);
    float light=texture(lamps,st).r;
    float above=world.x<${poolEdge}.?world.z-${dam.pool + 2}.:world.z;
    float spill=light*clamp(1.-max(0.,above-1.55)*.29,0.,1.);
    c+=vec3(1.,.53,.175)*spill*(.15+moonBase*.73);
  }
  if(all(lessThan(abs(world.xy-litRoom.xy),litRoom.zw))){
    vec3 lamplight=color*vec3(1.02,.83,.61)*(.57+.22*up+.21*lit);
    c=mix(c,lamplight,.84);
  }
  if(material!=5&&material!=6&&material!=7&&material!=26&&material!=27){
    float mist=smoothstep(38.,360.,rangeToEye);
    c=mix(c,vec3(.128,.224,.359),mist*.58);
  }
  if(material==8 && vapor.z>0.){
    int group=int(round(vapor.z*8.));
    c=(group==1?vec3(255,183,94):group==2?vec3(220,140,82):group==3?vec3(255,224,160):
       group==4?vec3(237,196,133):vec3(255,237,190))/255.;
  }
  if((material==8 || material==9) && vapor.z<0.)c=color;
`
