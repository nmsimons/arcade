import { Gradient, Path, rgba, triangulate } from './paths.ts'
import { inkVertex, inkFragment } from './inkShaders.ts'
import { program, locations } from './program.ts'
import type { Lights } from './lighting.ts'

type GL=WebGL2RenderingContext
type Color=ReturnType<typeof rgba>
type Paint=string|Gradient
const clear:Color=[0,0,0,0]
const stride=24
const alphabet=Array.from({length:95},(_,i)=>String.fromCharCode(32+i)).join('')+'·↑↓←→₂×–—°…↔‘’“”−↵●■▲◆✓○□△'

// Rasterize the fixed typeface once. World lettering is submitted as glyph
// instances. No frame, map or dynamic text is copied from a 2D surface.
function makeFont(gl:GL){
  const font=gl.createTexture()
  if(!font) throw new Error('Cannot allocate flight lettering')
  const sheet=document.createElement('canvas')
  sheet.width=512;sheet.height=1024
  const pen=sheet.getContext('2d')
  if(!pen)throw new Error('Cannot prepare flight lettering')
  pen.textAlign='center';pen.textBaseline='middle';pen.fillStyle='#fff'
  for(let row=0;row<2;row++){
    pen.font=(row ? 'bold ' : '')+'40px monospace'
    for(let i=0;i<alphabet.length;i++){
      pen.fillText(alphabet[i],(i%16)*32+16,row*512+(i>>4)*64+32,30)
    }
  }
  gl.bindTexture(gl.TEXTURE_2D,font)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sheet)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  return font
}

class State {
  a=1;b=0;c=0;d=1;e=0;f=0
  globalAlpha=1
  shadowBlur=0
  shadowColor='#0000'
  strokeStyle:Paint='#fff'
  fillStyle:Paint='#fff'
  lineWidth=1
  lineCap='butt'
  lineJoin='round'
  lineDashOffset=0
  dash:number[]=[]
  font='10px monospace'
  textAlign='left'
  textBaseline='alphabetic'
  clipBit=0

  // Save and restore run for every drawing group. Keep the state stack
  // monomorphic and reuse its slots even for deeply nested clips.
  copyFrom(s:State){
    this.a=s.a;this.b=s.b;this.c=s.c;this.d=s.d;this.e=s.e;this.f=s.f
    this.globalAlpha=s.globalAlpha
    this.shadowBlur=s.shadowBlur;this.shadowColor=s.shadowColor
    this.strokeStyle=s.strokeStyle;this.fillStyle=s.fillStyle
    this.lineWidth=s.lineWidth;this.lineCap=s.lineCap;this.lineJoin=s.lineJoin
    this.lineDashOffset=s.lineDashOffset;this.dash=s.dash
    this.font=s.font;this.textAlign=s.textAlign;this.textBaseline=s.textBaseline
    this.clipBit=s.clipBit
  }
}
const defaults=new State()

/** The small immediate-mode vocabulary used by the original flight drawings.
 * Paths retain their authored transforms, including a new transform between
 * subpaths. Everything goes to a single interleaved stream of GL instances. */
export class FlightInk extends State {
  private readonly gl:GL
  private readonly shader:WebGLProgram
  private readonly lighting
  reflective=false
  private readonly meshProgram:WebGLProgram
  private readonly vao:WebGLVertexArrayObject
  private readonly buffer:WebGLBuffer
  private readonly fontTexture:WebGLTexture
  private readonly size:WebGLUniformLocation|null
  private readonly stream=new Float32Array(stride*4096)
  private readonly stack:State[]=[]
  private readonly path=new Path()
  private readonly temp=new Path()
  private readonly rectangle=new Path()
  private depth=0
  private used=0
  private width=0
  private height=0
  private cleanBits=0
  private ref=1
  private mask=1
  private lastX=0
  private lastY=0

  constructor(gl:GL,mesh:WebGLProgram,headlight:boolean){
    super()
    this.gl=gl
    this.meshProgram=mesh
    this.shader=program(gl,inkVertex,inkFragment(headlight))
    if(headlight)this.lighting=locations(gl,this.shader,['beamDepth[0]','zoom','pilot'])
    this.size=gl.getUniformLocation(this.shader,'resolution')
    this.fontTexture=makeFont(gl)
    const vao=gl.createVertexArray(),buffer=gl.createBuffer()
    if(!vao||!buffer)throw new Error('Cannot allocate vector stream')
    this.vao=vao;this.buffer=buffer
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    gl.bufferData(gl.ARRAY_BUFFER,this.stream.byteLength,gl.STREAM_DRAW)
    for(let i=0;i<6;i++){
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i,4,gl.FLOAT,false,stride*4,i*16)
      gl.vertexAttribDivisor(i,1)
    }
  }

  dispose(){
    const gl=this.gl
    gl.deleteTexture(this.fontTexture);gl.deleteProgram(this.shader)
    gl.deleteVertexArray(this.vao);gl.deleteBuffer(this.buffer)
  }

  illuminate(lights:Lights){
    if(!this.lighting)return
    this.gl.useProgram(this.shader)
    lights.bind(this.gl,this.lighting)
  }

  begin(width:number,height:number){
    if(width!==this.width || height!==this.height){
      this.width=width;this.height=height
      this.gl.useProgram(this.shader)
      this.gl.uniform2f(this.size,width,height)
    }
    this.cleanBits=0xfc
    this.ref=1;this.mask=1
    this.used=0;this.depth=0
    this.copyFrom(defaults)
    this.path.beginPath()
  }

  flush(){
    if(!this.used)return
    const gl=this.gl
    gl.useProgram(this.shader)
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer)
    gl.bufferSubData(gl.ARRAY_BUFFER,0,this.stream,0,this.used)
    gl.disable(gl.DEPTH_TEST)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,this.used/stride)
    gl.enable(gl.DEPTH_TEST)
    gl.useProgram(this.meshProgram)
    this.used=0
  }

  // Bits 0 and 1 belong to the station and doors. Local clips are temporary
  // higher bits. Restoring one never rebuilds the large terrain mask.
  stencil(ref:number,mask:number){
    this.flush()
    this.ref=ref;this.mask=mask
    this.gl.stencilFunc(this.gl.EQUAL,ref,mask)
  }

  clip(){
    const gl=this.gl
    this.flush()
    // The frame clear already zeroed six scratch bits. Spend a fresh bit
    // per clip, recycling only inactive bits when all six have been used.
    if (!this.cleanBits) {
      this.cleanBits=0xfc & ~this.mask
      if (!this.cleanBits) throw new Error('Too many nested flight clips')
      gl.stencilMask(this.cleanBits)
      gl.clear(gl.STENCIL_BUFFER_BIT)
    }
    const bit=this.cleanBits & -this.cleanBits
    this.cleanBits &= ~bit
    gl.colorMask(false,false,false,false)
    gl.stencilMask(bit)
    // A concave polygon uses an even-odd triangle fan. Survey footprints
    // are a union of convex discs, so adjacent visits must keep the bit set.
    const discs=this.path.lines.length>1
    if(discs)gl.stencilFunc(gl.EQUAL,this.ref|bit,this.mask)
    gl.stencilOp(gl.KEEP,gl.KEEP,discs ? gl.REPLACE : gl.INVERT)
    for(const p of this.path.lines){
      for(let i=2;i<p.length-2;i+=2)this.triangle(p,0,i,i+2,clear)
    }
    this.flush()
    gl.stencilMask(255)
    gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP)
    gl.colorMask(true,true,true,true)
    this.clipBit|=bit
    this.stencil(this.ref|bit,this.mask|bit)
  }

  save(){
    const snapshot=this.stack[this.depth]??=new State()
    this.depth++
    snapshot.copyFrom(this)
  }
  restore(){
    if(!this.depth)return
    const old=this.stack[--this.depth]
    if(old.clipBit!==this.clipBit){
      const keep=old.clipBit|3
      this.stencil(this.ref&keep,this.mask&keep)
    }
    this.copyFrom(old)
  }

  translate(x:number,y:number){this.e+=this.a*x+this.c*y;this.f+=this.b*x+this.d*y}
  rotate(angle:number){
    const u=Math.cos(angle),v=Math.sin(angle),{a,b,c,d}=this
    this.a=a*u+c*v;this.b=b*u+d*v;this.c=c*u-a*v;this.d=d*u-b*v
  }
  scale(x:number,y:number){this.a*=x;this.b*=x;this.c*=y;this.d*=y}
  getTransform(){return this}
  setLineDash(dash:number[]){this.dash=dash}
  beginPath(){this.path.beginPath()}
  moveTo(x:number,y:number){
    this.lastX=x;this.lastY=y
    this.path.moveTo(this.a*x+this.c*y+this.e,this.b*x+this.d*y+this.f)
  }
  lineTo(x:number,y:number){
    this.lastX=x;this.lastY=y
    this.path.lineTo(this.a*x+this.c*y+this.e,this.b*x+this.d*y+this.f)
  }
  closePath(){this.path.closePath()}
  rect(x:number,y:number,w:number,h:number){
    this.moveTo(x,y);this.lineTo(x+w,y);this.lineTo(x+w,y+h);this.lineTo(x,y+h);this.closePath()
  }
  quadraticCurveTo(cx:number,cy:number,x:number,y:number){
    const ax=this.lastX,ay=this.lastY
    for(let i=1;i<=16;i++){
      const t=i/16,u=1-t
      this.lineTo(u*u*ax+2*u*t*cx+t*t*x,u*u*ay+2*u*t*cy+t*t*y)
    }
  }
  arc(x:number,y:number,r:number,start:number,end:number,reverse=false){
    const span=reverse && end>start ? end-start-2*Math.PI : !reverse && end<start ? end-start+2*Math.PI : end-start
    const steps=Math.max(4,Math.ceil(Math.abs(span)*Math.sqrt(Math.max(1,r)*1.7)))
    for(let i=0;i<=steps;i++){
      const angle=start+i*span/steps
      this.lineTo(x+r*Math.cos(angle),y+r*Math.sin(angle))
    }
  }
  createLinearGradient(x:number,y:number,u:number,v:number){
    return new Gradient(this.a*x+this.c*y+this.e,this.b*x+this.d*y+this.f,
      this.a*(u-x)+this.c*(v-y),this.b*(u-x)+this.d*(v-y))
  }
  createRadialGradient(x:number,y:number,r:number,_u:number,_v:number,radius:number){
    return new Gradient(this.a*x+this.c*y+this.e,this.b*x+this.d*y+this.f,r/radius,
      Math.hypot(this.a,this.c)*radius,Math.hypot(this.b,this.d)*radius)
  }

  private instance(x:number,y:number,u:number,v:number,a:Color,b:Color,c:Color,
    mode:number,p=0,q=0,r=0,s=0,t=0,weight=1){
    if(this.used===this.stream.length)this.flush()
    let i=this.used
    const data=this.stream,alpha=this.globalAlpha
    data[i++]=x;data[i++]=y;data[i++]=u;data[i++]=v
    data[i++]=a[0];data[i++]=a[1];data[i++]=a[2];data[i++]=a[3]*alpha
    data[i++]=b[0];data[i++]=b[1];data[i++]=b[2];data[i++]=b[3]*alpha
    data[i++]=c[0];data[i++]=c[1];data[i++]=c[2];data[i++]=c[3]*alpha*weight
    data[i++]=mode;data[i++]=p;data[i++]=q;data[i++]=r
    data[i++]=s;data[i++]=t;data[i++]=Number(this.reflective);data[i++]=0
    this.used=i
  }

  private project(path:Path){
    if(path===this.path)return path
    const out=this.temp
    out.beginPath()
    for(const points of path.lines){
      for(let i=0;i<points.length;i+=2){
        const x=points[i],y=points[i+1],u=this.a*x+this.c*y+this.e,v=this.b*x+this.d*y+this.f
        if(i)out.lineTo(u,v);else out.moveTo(u,v)
      }
    }
    return out
  }

  stroke(path=this.path){
    const paint=this.strokeStyle,solid=typeof paint==='string' ? rgba(paint) : undefined
    const zoom=Math.hypot(this.a,this.b),radius=zoom*this.lineWidth*.5
    const sigma=this.shadowBlur*.5,shadow=sigma ? rgba(this.shadowColor) : clear
    const padding=radius+sigma*3+1
    const on=(this.dash[0]??0)*zoom,period=on+(this.dash[1]??0)*zoom
    const weight=sigma ? Math.min(.65,radius/sigma)*(solid?.[3]??.45) : 0
    for(const points of this.project(path).lines){
      let phase=this.lineDashOffset*zoom
      for(let i=2;i<points.length;i+=2){
        const x=points[i-2],y=points[i-1],u=points[i],v=points[i+1]
        if((x!==u||y!==v)&&Math.min(x,u)<this.width+padding&&Math.max(x,u)>-padding&&
           Math.min(y,v)<this.height+padding&&Math.max(y,v)>-padding){
          this.instance(x,y,u,v,solid??(paint as Gradient).at(x,y),solid??(paint as Gradient).at(u,v),
            shadow,radius,phase,period,on,sigma,this.lineCap==='round'||points.length>4 ? 1 : 0,weight)
        }
        if(period)phase+=Math.hypot(u-x,v-y)
      }
    }
  }
  private triangle(p:number[],a:number,b:number,c:number,color:Color){
    this.instance(p[a],p[a+1],p[b],p[b+1],color,clear,clear,-1,0,p[c],p[c+1])
  }
  fill(path=this.path){
    const paint=this.fillStyle
    if(typeof paint!=='string'){
      // Radiation fields are already clipped to the visibility polygon.
      const [x,y,r,w,h]=paint.params,stops=paint.stops
      const mid=stops[1],end=stops[stops.length-1]
      this.instance(x-w,y-h,x+w,y+h,stops[0].color,mid.color,end.color,-2,r,mid.t)
      return
    }
    const color=rgba(paint)
    for(const p of this.project(path).lines){
      if(this.shadowBlur){
        let x=0,y=0
        for(let i=0;i<p.length;i+=2){x+=p[i];y+=p[i+1]}
        this.pool(x*2/p.length,y*2/p.length,this.shadowBlur,rgba(this.shadowColor),.35)
      }
      triangulate(p,(a,b,c)=>this.triangle(p,a,b,c,color))
    }
  }
  pool(x:number,y:number,r:number,color:Color,alpha:number){
    const [red,green,blue,a]=color
    this.instance(x-r,y-r,x+r,y+r,[red,green,blue,a*alpha],[red,green,blue,a*alpha*.37],[red,green,blue,0],-2,0,.42)
  }
  strokeRect(x:number,y:number,w:number,h:number){
    this.rectangle.beginPath();this.rectangle.rect(x,y,w,h);this.stroke(this.rectangle)
  }
  fillRect(x:number,y:number,w:number,h:number){
    this.rectangle.beginPath();this.rectangle.rect(x,y,w,h);this.fill(this.rectangle)
  }
  private lastFont=''
  private lastSize=0
  private fontSize(){
    if(this.font!==this.lastFont){
      this.lastFont=this.font
      this.lastSize=parseFloat(this.font.slice(this.font.lastIndexOf(' ',this.font.indexOf('px'))+1))
    }
    return this.lastSize
  }
  measureText(text:string){return {width:this.fontSize()*.61*text.length}}
  strokeText(text:string,x:number,y:number){
    this.lettering(text,x,y,this.strokeStyle as string,this.lineWidth/2)
  }
  fillText(text:string,x:number,y:number){
    this.lettering(text,x,y,this.fillStyle as string,0)
  }
  private lettering(text:string,x:number,y:number,style:string,outline:number){
    const size=this.fontSize()*Math.hypot(this.a,this.b)
    const advance=size*.61,bold=this.font.startsWith('600')
    const baseline=this.b*x+this.d*y+this.f-(this.textBaseline==='middle'?0:size*.32)
    let left=this.a*x+this.c*y+this.e-text.length*advance*(this.textAlign==='center'?.5:this.textAlign==='right'?1:0)
    if(left>this.width||left+advance*text.length<0||baseline< -size||baseline>this.height+size)return
    const paint=rgba(style)
    for(const ch of text){
      if(ch!==' '){
        const i=alphabet.indexOf(ch),index=i<0?31:i
        const cx=left+advance*.5
        this.instance(cx-size*.4,baseline-size*.8,cx+size*.4,baseline+size*.8,paint,clear,clear,
          -3,(index%16)/16,(index>>4)/16+(bold?.5:0),outline,1/16,1/16)
      }
      left+=advance
    }
  }
}
