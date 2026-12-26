import { surfaceTools } from '../finishes.ts'
import { worldPoint } from './axes.ts'
import type { Lot } from './inventory.ts'
import type { Mesh } from '../geometry.ts'
import type { Floor } from './interiors.ts'

// Local point, half width (zero for a lamp) and angle of the window.
type Source = (x: number, y: number, z: number, half?: number, turn?: number) => void
const diffuser = 8 + 7 * 64
const firstLining = 8
// The high-deck rescue hall has 67 panes, two lamps and one storey header.
export const sourceLimit = 72

// One header per storey. Its index travels with the finish, so the ceiling
// and the floor upstairs can be millimetres apart without sharing light.
export function storeyLight(data: number[], lot: Lot, baseZ: number) {
  const first = data.length / 4
  const material = 8 + (firstLining + first) * 64
  const across = Math.abs(Math.sin(lot.turn)) > .5
  if (first >= sourceLimit) return { material: 8, emit: () => undefined }
  data.push(first + 1, lot.x, lot.y, across ? 1 : 0)
  const emit: Source = (x, y, z, width = 0, angle = 0) => {
    if (data.length >= sourceLimit * 4) return
    const p = worldPoint(lot, x, y)
    const side = Math.abs(Math.sin(lot.turn + angle)) > .5
    data.push(p.x, p.y, baseZ + z, side ? -width : width)
    data[4 * first] = data.length / 4
  }
  return { material, emit }
}
export type StoreyLight = ReturnType<typeof storeyLight>

// Short enamel pendants. Keep the fitting above door heads and clear of
// the mill crane. The same fixtures can be seen from the street.
export function pendants(m: Mesh, f: Floor, source?: Source) {
  const material = m.material
  const h = f.height
  for (const { x, y, w, d } of f.rooms) {
    if (Math.min(w, d) < 1.45 || w * d < 4) continue
    const big = Math.max(w, d) > 6
    const a = big ? .232 : .161
    const z = h - Math.max(.16, Math.min(h - 2.33, big ? .55 : .334))
    const count = big ? 2 : 1
    for (let i = 0; i < count; i++) {
      const offset = (i + .5) / count - .5
      const u = x + (w > d ? w * offset : 0), v = y + (w > d ? 0 : d * offset)
      const stair = f.stair
      if (stair && Math.abs(u - stair.x) < stair.w / 2 + a && Math.abs(v) < stair.d / 2 + a) continue
      const iron = 0x354443
      m.cone(u, v, h - .069, .075, .107, .055, iron)
      m.tube([u,v,h - .045], [u,v,z + .122], .012, iron, 4)
      m.cone(u, v, z + .061, .085, .05, .102, iron)
      m.cone(u, v, z, a, .079, .106, f.id === 'bakery' ? 0xb9482b : 0x20615d, 10)
      m.cone(u, v, z - .021, a, a, .021, 0xdeaf6a, 10)
      m.material = source ? diffuser : material
      m.cone(u, v, z - .071, a * .56, a * .94, .052, 0xffedd0, 10)
      m.tube([u,v,z - .071], [u,v,z - .066], a * .56, 0xffedcb, 10)
      m.material = material
      source?.(u, v, z - .065)
    }
  }
}

// Keep the lighting loop out of the main landscape program. Only the
// occupied room is drawn here. A window's signed width selects the
// street or return wall. The pendants leave a warm pool at dusk.
export const roomFragment = `#version 300 es
precision highp float;
centroid in vec3 world;
in vec3 color, vapor;
flat in highp int material;
uniform vec4 sources[${sourceLimit}];
uniform sampler2D grain;
uniform float dusk;
uniform vec4 roomLights;
uniform vec4 alarmLamp;
out vec4 pixel;
${surfaceTools}
void main(){
  vec3 n=-normalize(cross(dFdx(world),dFdy(world)));
  vec3 paint=color;
  float beam=max(0.,dot(n,vec3(.438,.32,.84)));
  vec3 ambient=mix(vec3(.66,.64,.616),vec3(.54,.439,.341),dusk);
  vec3 c=paint*(ambient+vec3(.329,.265,.141)*beam);
  float moon=0.;
  if(material==8 && vapor.x>${firstLining - .5}){
    int start=int(vapor.x+.5)-${firstLining};
    vec4 floorPlan=sources[start];
    float sky=0., glow=0., spill=0.;
    for(int i=start+1;i<int(floorPlan.x);i++){
      vec4 light=sources[i];
      vec3 d=light.xyz-world;
      float distance2=dot(d.xy,d.xy);
      if(distance2>37.)continue;
      float cosine=max(0.,dot(d,n))*inversesqrt(.05+dot(d,d));
      if(light.w==0.){
        float pool=(1.-smoothstep(16.,37.,distance2))/(1.+.46*distance2+.15*d.z*d.z);
        float up=smoothstep(-.65,.1,d.z);
        glow+=pool*(.34+.71*cosine)*mix(.57,1.,up);
        glow+=.21*max(-n.z,0.)*pool*pool;
      }else{
        vec2 v=abs(light.w>0.?d.xy:d.yx);
        float edge=v.x-abs(light.w);
        float z=1.-smoothstep(1.25,2.15,abs(d.z));
        float reach=(1.-smoothstep(.12,5.85,v.y))*(1.-smoothstep(24.,37.,distance2));
        float penumbra=.37+.4*v.y;
        float wash=1.-smoothstep(-penumbra*.8,penumbra,edge);
        sky+=reach*z*(.26+.74*cosine)*wash;
        float stripe=(1.-smoothstep(.19,.36,abs(v.y-1.09)-.56))
          *(1.-smoothstep(-.15,.16,edge))*smoothstep(.035,.159,v.x);
        spill+=stripe*max(n.z,0.)*z*smoothstep(.66,1.19,d.z);
      }
    }
    float direct=clamp(sky,0.,1.17);
    moon=direct;
    vec3 light=mix(vec3(.485,.481,.5),vec3(.373,.314,.321),dusk);
    light+=mix(vec3(.642,.558,.398),vec3(.064,.095,.185),dusk)*direct;
    light+=mix(vec3(.315,.231,.138),vec3(.876,.648,.375),dusk)*min(glow,1.24);
    light+=vec3(.24,.173,.08)*min(spill,1.)*(1.-dusk);
    light+=vec3(.13,.102,.07)*max(0.,n.z);
    if(vapor.y>0.){
      vec2 plank=world.xy-floorPlan.yz;
      if(floorPlan.w>0.)plank=plank.yx;
      float streak=texture(grain,plank*vec2(.83,21.5)/128.).r-.5;
      float join=reveal(plank.x*1.18+floor(plank.y/.41)*.419);
      paint*=1.+.074*streak+.219*join;
    }
    c=mix(c,paint*light+vec3(.024,.022,.023),.87);
  }
  if(material==8 && abs(vapor.x-7.)<.5)c=vec3(1.,.927,.739);
  if((world.z<roomLights.z?roomLights.x:roomLights.y)==0.){
    vec3 dim=paint*(vec3(.14,.21,.34)+vec3(.09,.13,.19)*moon)+vec3(.009,.019,.04);
    c=mix(c,dim,dusk);
  }
  if(alarmLamp.z>0.){
    vec3 d=world-vec3(alarmLamp.xy,roomLights.w+.87);
    vec3 glow=exp(-.54*dot(d,d))*vec3(1.,.49,.16);
    vec3 dim=paint*vec3(.29,.421,.653)+vec3(.012,.029,.061);
    c=mix(c,dim+glow*(paint*.94+.21+.15*alarmLamp.w),alarmLamp.z);
  }
  pixel=vec4(c,1.);
}
`
