import { WALL_SCALE } from './projection.ts'
import { boundsOf, type CavernMap } from '../worldGeometry.ts'
import type { Vector2 } from '../types'

// Orthogonal coordinates in the pilot's frame. A sample is a slope, not
// an angle, so each wall can be rasterized directly into its covered span.
const SLOPE=.32
const RANGE=410
const REACH=RANGE*Math.hypot(1,SLOPE)
const SAMPLES=256
const step=2*SLOPE/(SAMPLES-1)
const slopeAt=(i:number)=>i*step-SLOPE

type Routes=readonly (readonly Vector2[])[]
const stencils=new WeakMap<Routes,ReturnType<typeof feedMarkers>>()

// Work from the authored receiver-to-load paths, before collinear segments
// are merged. A single long line in the ward is fed from its middle.
export function feedMarkers(routes:Routes){
  const markers=new Map<string,{x:number;y:number;dx:number;dy:number}>()
  for(const path of routes){
    let next=32
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i]
      const length=Math.hypot(b.x-a.x,b.y-a.y)
      if(!length)continue
      const dx=(b.x-a.x)/length,dy=(b.y-a.y)/length
      for(;next<length;next+=56){
        if(next<7 || next>length-7)continue
        const x=a.x+dx*next,y=a.y+dy*next
        markers.set(Math.round(x*10)+','+Math.round(y*10),{x,y,dx,dy})
      }
      next-=length
    }
  }
  return [...markers.values()]
}

export class Headlight {
  readonly depths=new Float32Array(SAMPLES)
  private x=0
  private y=0
  private dx=1
  private dy=0
  active=false

  bind(gl:WebGL2RenderingContext,u:Record<string,WebGLUniformLocation|null>){
    gl.uniform3f(u.pilot,this.dx,this.dy,Number(this.active))
    if(this.active)gl.uniform4fv(u['beamDepth[0]'],this.depths)
  }

  begin(origin:Vector2,angle:number,active:boolean,map:CavernMap){
    this.x=origin.x;this.y=origin.y
    this.dx=Math.cos(angle);this.dy=Math.sin(angle)
    this.active=active
    this.depths.fill(active ? RANGE : 0)
    if(!active)return
    this.contour(map.boundary)
    for(const polygon of map.obstacles){
      const bounds=boundsOf(polygon)
      if(bounds.right<this.x-REACH || bounds.x>this.x+REACH ||
         bounds.bottom<this.y-REACH || bounds.y>this.y+REACH)continue
      this.contour(polygon)
    }
  }

  contour(points:readonly Vector2[]){
    if(!this.active||!points.length)return
    const last=points[points.length-1]
    let x=last.x-this.x,y=last.y-this.y
    let f=x*this.dx+y*this.dy,s=y*this.dx-x*this.dy
    for(const point of points){
      x=point.x-this.x;y=point.y-this.y
      const a=f,b=s
      f=x*this.dx+y*this.dy;s=y*this.dx-x*this.dy
      if((a<=0&&f<=0)||(a>RANGE&&f>RANGE)||
        (b>SLOPE*a&&s>SLOPE*f)||(b< -SLOPE*a&&s< -SLOPE*f))continue
      const df=f-a,ds=s-b
      // Clip a straddling edge to the forward half-plane before dividing.
      const from=a>0 ? b/a : Math.sign(b-a*ds/df)*SLOPE
      const to=f>0 ? s/f : Math.sign(s-f*ds/df)*SLOPE
      const lo=Math.max(0,Math.ceil((Math.min(from,to)+SLOPE)/step))
      const hi=Math.min(SAMPLES-1,Math.floor((Math.max(from,to)+SLOPE)/step))
      const numerator=a*ds-b*df
      for(let i=lo;i<=hi;i++){
        const hit=numerator/(ds-slopeAt(i)*df)
        if(hit>0 && hit<this.depths[i])this.depths[i]=hit
      }
    }
  }

  // Moving bodies cast from their contact circles, at the interpolated
  // display positions. The first intercept wins even when objects overlap.
  body(pos:Vector2,radius:number){
    if(!this.active)return
    const x=pos.x-this.x,y=pos.y-this.y
    const f=x*this.dx+y*this.dy,s=y*this.dx-x*this.dy
    if(f<=0||f-radius>RANGE||Math.abs(s)>SLOPE*f+radius*1.06)return
    const r2=radius*radius
    for(let i=0;i<SAMPLES;i++){
      const q=slopeAt(i),cross=s-f*q
      const discriminant=r2*(1+q*q)-cross*cross
      if(discriminant<=0)continue
      const hit=(f+s*q-Math.sqrt(discriminant))/(1+q*q)
      if(hit>0&&hit<this.depths[i])this.depths[i]=hit
    }
  }

  // Only the passive reflectors point upstream. On a live circuit the
  // normal moving current replaces them and travels toward the load.
  traceFeed(ctx:CanvasRenderingContext2D,routes:Routes){
    if(!this.active)return
    let markers=stencils.get(routes)
    if(!markers){markers=feedMarkers(routes);stencils.set(routes,markers)}
    ctx.save()
    ctx.lineWidth=1.7;ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle='#c7f5ff'
    for(const {x,y,dx,dy} of markers){
      const reflection=this.reflectance(this.x+(x-this.x)/WALL_SCALE,this.y+(y-this.y)/WALL_SCALE)
      if(!reflection)continue
      ctx.globalAlpha=reflection*.95
      ctx.beginPath()
      ctx.moveTo(x+4*dx-4*dy,y+4*dy+4*dx)
      ctx.lineTo(x-3*dx,y-3*dy)
      ctx.lineTo(x+4*dx+4*dy,y+4*dy-4*dx)
      ctx.stroke()
    }
    ctx.restore()
  }

  // Maintenance paint is only legible in the lit portion of the deck.
  reflectance(x:number,y:number){
    if(!this.active)return 0
    x-=this.x;y-=this.y
    const f=x*this.dx+y*this.dy
    if(f<18||f>=RANGE)return 0
    const slope=(y*this.dx-x*this.dy)/f
    if(Math.abs(slope)>=SLOPE)return 0
    const hit=this.depths[Math.round((slope+SLOPE)/step)]
    return Math.min(1,(f-18)/18,(RANGE-f)/105,(SLOPE-Math.abs(slope))/.07,
      Math.max(0,(hit+1-f)/4))
  }
}

// Keep the beam's shadow edge anti-aliased without interpolating two
// unrelated depths across an open doorway. One uniform upload per pass.
export const beamShader=`
#define HEADLIGHT
uniform vec4 beamDepth[${SAMPLES/4}];
uniform vec3 pilot;
float beamSample(int i,float f) {
  float limit=beamDepth[i/4][i%4];
  return 1.-smoothstep(limit-.75,limit+2.5,f);
}
float headlight(vec2 p,float bias) {
  float f=dot(p,pilot.xy);
  if(pilot.z==0.||f<=12.||f>=${RANGE}.)return 0.;
  float slope=dot(p,vec2(-pilot.y,pilot.x))/f;
  float across=abs(slope)/${SLOPE};
  if(across>=1.)return 0.;
  float sampleIndex=(slope+${SLOPE})/${step};
  int i=clamp(int(sampleIndex),0,${SAMPLES-2});
  float openBeam=mix(beamSample(i,f-bias),beamSample(i+1,f-bias),fract(sampleIndex));
  float cone=(1.-smoothstep(.84,1.,across))*(.56+.44*(1.-smoothstep(.05,.74,across)));
  return openBeam*cone*smoothstep(12.,21.,f)*(1.-smoothstep(130.,${RANGE}.,f));
}`
