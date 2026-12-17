import { WALL_SCALE } from './projection.ts'
import { beamShader, Headlight } from './headlight.ts'
import type { Expedition, ExpeditionRuntime } from '../expedition'
import { SOCKETS } from '../expedition.ts'
import { motorDrive } from '../machinery.ts'
import type { Vector2 } from '../types'
import type { FlightScene } from './scene.ts'

// The same light positions illuminate the deck and the meshes passing over it.
// Bound the shader loop even when every receiver in the station is powered.
export class Lights {
  private lamps=new Float32Array(16)
  readonly beam?:Headlight
  private zoom=1
  private time=0

  constructor(headlight:boolean){
    if(headlight)this.beam=new Headlight()
  }

  update(camera:Vector2,zoom:number,state:Expedition,runtime:ExpeditionRuntime,stationHidden:boolean){
    this.zoom=zoom;this.time=runtime.elapsed
    const lamps=this.lamps
    lamps.fill(0)
    if(stationHidden)return
    let count=0
    const add=(p:Vector2,brightness:number,kind:number)=>{
      const dx=p.x-camera.x,dy=p.y-camera.y
      if(Math.abs(dx)>1450||Math.abs(dy)>990||!brightness)return
      const distance=dx*dx+dy*dy
      let i=Math.min(count,12)
      const farther=(k:number)=>distance<lamps[k]**2+lamps[k+1]**2
      if(count>=16&&!farther(12))return
      while(i>0 && farther(i-4)){
        lamps.copyWithin(i,i-4,i)
        i-=4
      }
      lamps[i]=dx;lamps[i+1]=dy;lamps[i+2]=brightness;lamps[i+3]=kind
      count+=4
    }
    for(const socket of SOCKETS){
      if(!state.power[socket.id])continue
      const {light,travel}=motorDrive(state,runtime,socket.id)
      add(socket.pos,light*(.87+.13*Math.sin(travel*4)),0)
    }
    add(state.campaign.haven,motorDrive(state,runtime,'haven').light,1)
  }

  bind(gl:WebGL2RenderingContext,u:Record<string,WebGLUniformLocation|null>){
    if(u['lamp[0]'])gl.uniform4fv(u['lamp[0]'],this.lamps)
    this.beam?.bind(gl,u)
    gl.uniform1f(u.zoom,this.zoom)
    if(u.seconds)gl.uniform1f(u.seconds,this.time)
  }

  spill(scene:FlightScene,camera:Vector2){
    for(let i=0;i<16;i+=4){
      if(!this.lamps[i+2])continue
      const haven=this.lamps[i+3]
      scene.pool({x:this.lamps[i]+camera.x,y:this.lamps[i+1]+camera.y},haven?295:185,
        haven?'#4ac9b3':'#45ffab',this.lamps[i+2]*(haven?.095:.16))
    }
  }
}

export const lighting = (headlight:boolean)=>`
uniform vec4 lamp[4];
${headlight ? beamShader : ''}
uniform float zoom;
uniform float seconds;
vec3 reflected(vec2 p,vec3 normal){
  vec3 tint=vec3(0.);
  for(int i=0;i<4;i++){
    vec2 d=lamp[i].xy-p;
    float k=max(0.,1.-dot(d,d)/62000.);
    vec3 source=normalize(vec3(d,-76.));
    tint+=mix(vec3(.15,1.,.64),vec3(.18,.78,.82),lamp[i].w)*k*k*lamp[i].z*(.3+max(0.,dot(normal,source)));
  }
  return tint;
}`

export const deckVertex=`#version 300 es
out vec2 local;
uniform vec2 extent;
void main(){
  vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  local=p*extent*vec2(1.,-1.);
  gl_Position=vec4(p,.99,1.);
}`

export const deckFragment=(headlight:boolean)=>`#version 300 es
precision highp float;
in vec2 local;
uniform vec2 camera;
out vec4 result;
uniform float zoom;
${headlight ? beamShader : ''}
void main(){
  // Sunken plates pass more slowly beneath the flight plane. Split corners
  // and sparse registration marks pick up the ship lamps as they pass.
  vec2 p=camera+local*${WALL_SCALE};
  vec2 q=abs(mod(p,vec2(214.,154.))-vec2(107.,77.));
  vec2 edge=vec2(105.,75.)-q;
  float border=min(min(edge.x,edge.y),(edge.x+edge.y-12.)*.707);
  float seam=1.-smoothstep(.25,1.25,abs(border)*zoom);
  float stud=1.-smoothstep(.65,1.6,length(edge-vec2(11.))*zoom);
  float mark=step(q.y,1.2)*step(16.,q.x)*step(q.x,24.)*step(73.,edge.y);
  vec3 plates=vec3(.14,.31,.37)*(seam*.32+stud*.85+mark*.28);
  vec3 tint=plates*.28;
#ifdef HEADLIGHT
  float light=headlight(local,0.);
  tint+=plates*(light*1.8+.14*pilot.z*max(0.,1.-dot(local,local)/175000.));
  tint+=vec3(.102,.225,.302)*light;
#endif
  float shade=.28*(1.-smoothstep(-1.,5.,border));
  result=vec4(tint,shade);
}`
