import { trafficWait, visit } from './boarding.ts'
import type { Flight } from './flight.ts'
import { searchBeam, searchLamp } from './searchlight.ts'
import { lamps, litLens } from './roadLamps.ts'
import { roadFrame } from './roadFrame.ts'
import type { Vehicle } from './traffic.ts'
import type { Parked } from './parking.ts'
import type { LiveMesh } from './geometry.ts'
import type { View } from './view.ts'
import { inFrame } from './visibility.ts'
import { tunnel } from './blackwood.ts'

// A lamp pair takes one slot. A handful of nearby drivers can illuminate
// the same bend without extra terrain passes. The lenses stay bright even
// when the projected light is too far away to see from the aircraft.
export const maxBeams = 5

export { searchLamp }

export function travelling(car: Vehicle) {
  return (
    car.trip.headlights &&
    car.y <= tunnel.end + car.length / 2 &&
    (car.kind === 'bus' || !visit(car.waiting - trafficWait)?.progress)
  )
}

type RoadVehicle = Flight['truck'] | Vehicle | Parked
const lights = (car: RoadVehicle) => lamps['kind' in car ? car.kind : 'id' in car ?
  car.id === 'market' ? 'sedan' : car.id === 'tools' ? 'car' : 'utility' : 'pickup']

export function lenses(m: LiveMesh, car: RoadVehicle, brake = 'braking' in car && car.braking) {
  const set = lights(car)
  const scale = Math.max(1, Math.min(2.1, 7 / m.pixelsPerMetre))
  for (const side of [-1, 1]) {
    litLens(m, set.beam, side, 0xfff3c0, scale)
    // The brake lights are already in the running gear on a close pass.
    if (!brake || scale > 1) litLens(m, set.brake, side, brake ? 0xff7740 : 0xd6331e, scale)
  }
}

export function movingLights() {
  const source = new Float32Array(maxBeams * 4)
  const direction = new Float32Array(maxBeams * 4)
  let count = 0
  function road(car: RoadVehicle, v: View, reach: number) {
    const [front, width, height] = lights(car).beam
    if (!inFrame(v, car.x, car.y, car.z, reach + front)) return
    const [x, y, z] = roadFrame(car).place([front, 0, height])
    const q = count++ * 4
    source.set([x, y, z, width], q)
    const slope = car.slope + ('pitch' in car ? car.pitch * 0.35 : 0)
    direction.set([car.c, car.s, slope, 1 / reach], q)
  }
  function update(f: Flight, v: View, dusk = 0) {
    count = 0
    if (searchLamp(f)) {
      const b = searchBeam(f)
      source.set([b.x, b.y, b.z, 0])
      direction.set([b.dx, b.dy, b.dz, 0])
      count++
    }
    // Move the bright part beyond the bonnet as daylight fades. Cull
    // against the full beam even when its vehicle is outside the view.
    const reach = 40 + 10 * dusk
    if (f.truck.headlights) road(f.truck, v, reach)
    // A small cargo light just inside the rear doors. Negative width
    // distinguishes the pool at the bumper from a pair of headlamps.
    if (dusk > 0 && (f.truck.cargoOpen || f.truck.cargoHandle) && inFrame(v, f.truck.x, f.truck.y, f.truck.z, 7)) {
      const d = f.truck
      const open = Math.min(1, Math.max(0, ((d.cargoHandle?.time ?? 0) - .236) / .26))
      const [x, y, z] = roadFrame(d).place([-2.07, -.18, 1.78])
      const q = count++ * 4
      source.set([x, y, z, -1], q)
      direction.set([-d.c, -d.s, 0, d.cargoOpen ? 1 - open : open], q)
    }
    if (dusk > 0 || f.day?.dusk != null) for (const car of f.parking.moved) {
      if (count >= maxBeams) break
      const driver = f.staff.find(a => a.trip?.driving?.id === car.id)
      if (driver?.trip?.driving?.phase === 'road') road(car, v, reach)
    }
    for (const car of f.traffic) {
      if (count >= maxBeams) break
      if (travelling(car)) road(car, v, reach)
    }
    return count
  }
  return { source, direction, update }
}

export const lightUniforms = `
uniform int lightCount;
uniform vec4 emitters[${maxBeams}], directions[${maxBeams}];
`

// Project on the actual surfaces. The verge, the far bank, a wall or a
// person crossing the road can all catch the light. Three flat values
// separate the bright centre from the spill at the edge of each beam.
export const headlights = `
  if(lightCount>0 && material!=6 && material!=7){
    #ifdef FULL_MOON
    float night=smoothstep(.08,.61,dusk);
    #else
    const float night=0.;
    #endif
    float roadLight=0.;
    float search=0.;
    for(int i=0;i<lightCount;i++){
      vec4 source=emitters[i];
      vec3 d=world-source.xyz;
      vec3 axis=directions[i].xyz;
      if(source.w<0.){
        float spill=dot(d.xy,axis.xy);
        float falloff=1.-smoothstep(1.3,3.3,length(d));
        float side=smoothstep(-.42,.42,spill);
        float warm=falloff*directions[i].w*side*(.54+.46*max(0.,dot(n,-normalize(d))));
        c=mix(c,max(c,paint*vec3(1.17,.9,.59)+vec3(.105,.061,.025)),warm);
      }else if(source.w==0.){
        float along=dot(axis,d);
        if(along<=0. || along>190.)continue;
        vec3 crossTrack=d-axis*along;
        float radius=min(19.,1.28+along*.216);
        float r=dot(crossTrack,crossTrack)/(radius*radius);
        if(r>=1.)continue;
        float bounce=.38+.62*max(0.,dot(n,-axis));
        // Distance to the illuminated surface, not height above sea
        // level. Climbing over a ridge can't cut the entire light off.
        search=(r<.51?.91:r<.82?.56:.24)*bounce*(1.-smoothstep(37.,190.,along));
      }else{
        float along=dot(d.xy,axis.xy);
        float depth=along*directions[i].w;
        if(along<.02 || depth>1.)continue;
        float rise=d.z-along*axis.z;
        if(rise>.56+.047*along || rise< -1.6-.14*along)continue;
        float across=abs(dot(d.xy,vec2(axis.y,-axis.x)))-source.w;
        float spread=.248+.19*along;
        float r=across*across/(spread*spread)+(depth-.3)*(depth-.3)/.49;
        if(r>=1.)continue;
        float bounce=mix(.65+.17*night,1.,max(0.,dot(n.xy,-axis.xy)));
        float band=r<.34?.97:r<.66?.64:.27;
        roadLight=max(roadLight,bounce*band);
      }
    }
    float light=.37+.63*night;
    vec3 warm=vec3(.128,.087,.042)*night;
    // Leave room for the warm centre on snow and white road markings.
    vec3 litPaint=paint-.68*night*max(paint-.65,vec3(0.));
    vec3 enamel=litPaint*vec3(1.02,.9,.711)+vec3(.229,.175,.099)+warm;
    c=mix(c,max(c,enamel),roadLight*light);
    vec3 flood=litPaint*vec3(.962,.902,.759)+vec3(.157,.15,.139)+warm;
    c=mix(c,max(c,flood),search*light);
  }
`
