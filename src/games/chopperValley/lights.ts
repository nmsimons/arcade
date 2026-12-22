import { trafficWait, visit } from './boarding.ts'
import { basis, type Flight } from './flight.ts'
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
export const lightLevel = 0.32

export function searchLamp(f: Flight) {
  const stage = f.engine.stage
  return f.searchlight && !f.crash && (stage === 'idle' || stage === 'running')
}

export function travelling(car: Vehicle) {
  return (
    car.trip.headlights &&
    car.y <= tunnel.end + car.length / 2 &&
    (car.kind === 'bus' || !visit(car.waiting - trafficWait)?.progress)
  )
}

function lampPosition(kind: Vehicle['kind'] | 'pickup', length: number) {
  if (kind === 'pickup') return { front: 2.225, width: 0.601, height: 0.772 }
  if (kind === 'timber') return { front: 3.492, width: 0.791, height: 1.071 }
  if (kind === 'bus') return { front: length / 2 + 0.05, width: 0.833, height: 0.758 }
  if (kind === 'ambulance') return { front: length / 2 + 0.05, width: 0.727, height: 0.858 }
  return { front: length / 2 + 0.05, width: 0.642, height: 0.675 }
}

type RoadVehicle = Flight['truck'] | Vehicle | Parked
export function lenses(m: LiveMesh, car: RoadVehicle, brake = 'braking' in car && car.braking) {
  const material = m.material
  m.material = 28
  const kind = 'kind' in car ? car.kind : 'pickup'
  const length = 'length' in car ? car.length : 4.296
  const { front, width, height } = lampPosition(kind, length)
  const scale = Math.max(1, Math.min(2.1, 7 / m.pixelsPerMetre))
  for (const side of [-1, 1]) {
    const y = side * width
    if (kind === 'pickup')
      m.tube([front - 0.004, y, height], [front + 0.012, y, height], 0.104 * scale, 0xfff3c0, 8)
    else
      m.box(
        front - 0.018,
        y - 0.108 * scale,
        height - 0.064 * scale,
        0.033,
        0.216 * scale,
        0.128 * scale,
        0xfff2c1,
      )
    const rear = kind === 'pickup' ? 0.704 : kind === 'timber' ? 0.686 : width
    const z = kind === 'timber' ? 0.656 : 0.728
    const tail = kind === 'pickup' ? -2.188 : kind === 'timber' ? -3.519 : -length / 2 - 0.047
    m.box(
      tail,
      side * rear - 0.077 * scale,
      z - 0.047 * scale,
      0.029,
      0.154 * scale,
      0.094 * scale,
      brake ? 0xff7740 : 0xd6331e,
    )
  }
  m.material = material
}

export function movingLights() {
  const source = new Float32Array(maxBeams * 4)
  const direction = new Float32Array(maxBeams * 4)
  let count = 0
  function road(car: RoadVehicle) {
    const { front, width, height } =
      'kind' in car ? lampPosition(car.kind, car.length) : lampPosition('pickup', 4.296)
    const [x, y, z] = roadFrame(car).place([front, 0, height])
    const q = count++ * 4
    source.set([x, y, z, width], q)
    direction.set([car.c, car.s, car.slope + ('pitch' in car ? car.pitch * 0.35 : 0), 0], q)
  }
  function update(f: Flight, v: View) {
    count = 0
    if (searchLamp(f)) {
      // A stabilised lamp on the chin. It looks down past the skids
      // at a hover, reaching forward a little more on approach.
      const pitch = 0.44 + Math.min(0.32, Math.hypot(f.vx, f.vy) * 0.014)
      const [dx, dy, dz] = basis(f.yaw, f.pitch, f.roll)(1.76, 0, -0.91)
      source.set([f.x + dx, f.y + dy, f.z + 1.45 + dz, 0])
      direction.set([Math.cos(f.yaw) * Math.sin(pitch), Math.sin(f.yaw) * Math.sin(pitch), -Math.cos(pitch), 0])
      count++
    }
    if (f.truck.headlights && inFrame(v, f.truck.x, f.truck.y, f.truck.z, 42)) road(f.truck)
    if (f.day?.dusk != null) for (const car of f.parking.moved) {
      if (count >= maxBeams) break
      const driver = f.staff.find(a => a.trip?.driving?.id === car.id)
      if (driver?.trip?.driving?.phase === 'road' && inFrame(v, car.x, car.y, car.z, 42)) road(car)
    }
    for (const car of f.traffic) {
      if (count >= maxBeams) break
      if (travelling(car) && inFrame(v, car.x, car.y, car.z, 39)) road(car)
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
    float roadLight=0.;
    float search=0.;
    for(int i=0;i<lightCount;i++){
      vec4 source=emitters[i];
      vec3 d=world-source.xyz;
      vec3 axis=directions[i].xyz;
      if(source.w==0.){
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
        if(along<.02 || along>40.)continue;
        float rise=d.z-along*axis.z;
        if(rise>.56+.047*along || rise< -1.6-.14*along)continue;
        float across=abs(dot(d.xy,vec2(axis.y,-axis.x)))-source.w;
        float spread=.248+.19*along;
        float r=across*across/(spread*spread)+(along-12.)*(along-12.)/784.;
        if(r>=1.)continue;
        float bounce=.65+.35*max(0.,dot(n.xy,-axis.xy));
        float band=r<.34?.97:r<.66?.64:.27;
        roadLight=max(roadLight,bounce*band);
      }
    }
    #ifdef FULL_MOON
    float light=.37+.63*smoothstep(.08,.61,dusk);
    #else
    float light=.37;
    #endif
    vec3 enamel=paint*vec3(1.02,.9,.711)+vec3(.229,.175,.099);
    c=mix(c,max(c,enamel),roadLight*light);
    vec3 flood=paint*vec3(.962,.902,.759)+vec3(.157,.15,.139);
    c=mix(c,max(c,flood),search*light);
  }
`
