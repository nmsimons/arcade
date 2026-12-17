import { bakeAssembly } from './assembly.ts'
import { decals, hingeAngle, leaves } from './armor.ts'
import type { HavenPanel } from '../havenGeometry.ts'
import { deckFragment, deckVertex, Lights } from './lighting.ts'
import { WALL_DEPTH, WALL_SCALE, WALL_FOCAL } from './projection.ts'
import { locations, program } from './program.ts'
import { FlightInk } from './ink.ts'
import { Path, rgba } from './paths.ts'
import type { Part, V3, Vector2 } from '../../model3d.ts'
import type { Rock } from '../types.ts'
import { drawLock, drawMachine } from './fixtures.ts'
import { scenes } from './bridge.ts'
import { bakeMesh, rotation, stencilTriangles } from './geometry.ts'
import { maskVertex, maskFragment, meshVertex, meshFragment } from './shaders.ts'

type GL = WebGL2RenderingContext
type Context = CanvasRenderingContext2D
type Contours = readonly (readonly Vector2[])[]
type Buffer = { vao: WebGLVertexArrayObject; vbo: WebGLBuffer; count: number }
const zero: V3 = [0,0,0], identity = rotation(zero)
function upload(gl:GL,data:Float32Array,layout:number[],usage:number=gl.STATIC_DRAW):Buffer {
  const vao=gl.createVertexArray(), vbo=gl.createBuffer()
  if(!vao || !vbo) throw new Error('WebGL mesh allocation failed')
  const stride=layout.reduce((a,b)=>a+b,0)
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER,vbo)
  gl.bufferData(gl.ARRAY_BUFFER,data,usage)
  let offset=0
  layout.forEach((length,i)=>{
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i,length,gl.FLOAT,false,stride*4,offset*4)
    offset+=length
  })
  return {vao,vbo,count:data.length/stride}
}

function release(gl:GL,b:Buffer) { gl.deleteVertexArray(b.vao); gl.deleteBuffer(b.vbo) }
function draw(gl:GL,b:Buffer) { gl.bindVertexArray(b.vao); gl.drawArrays(gl.TRIANGLES,0,b.count) }


/** One opaque, depth-tested flight surface. No world-sized texture copies or
 * GPU readbacks. Only the WebGL flight surface owns these GPU resources. */
export class FlightScene {
  private readonly gl: GL
  private readonly ink:FlightInk
  // Flight and survey share a single stream of GPU drawing commands.
  readonly pen:Context
  readonly lights:Lights
  private readonly floor:WebGLProgram
  private readonly mesh: WebGLProgram
  private readonly stencil: WebGLProgram
  private readonly uniforms
  private readonly deckUniforms
  private readonly maskUniforms
  private readonly cache=new Map<V3[] | readonly Part[],Buffer>()
  private readonly seen=new WeakSet<readonly Part[]>()
  private terrain?: { boundary: readonly Vector2[]; islands:Contours; relief?:Contours; mask:Buffer; walls:Part }
  private doors?: { contours:Contours; mask:Buffer; capacity:number }
  private camera:Vector2 = {x:0,y:0}
  private zoom=1
  private width=0
  private height=0

  readonly canvas: HTMLCanvasElement
  // Only a dark area should request the headlight shader variant. Normal
  // flight never builds the shadow strip or runs the beam fragment code.
  constructor(canvas: HTMLCanvasElement, {headlight=false}={}) {
    this.lights=new Lights(headlight)
    this.canvas=canvas
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:true,stencil:true,premultipliedAlpha:true})
    if (!gl || !gl.getContextAttributes()?.stencil) throw new Error('WebGL2 with stencil unavailable')
    this.gl=gl
    this.mesh=program(gl,meshVertex,meshFragment(headlight))
    try { this.stencil=program(gl,maskVertex,maskFragment) }
    catch(error) { gl.deleteProgram(this.mesh); throw error }
    this.floor=program(gl,deckVertex,deckFragment(headlight))
    this.ink=new FlightInk(gl,this.mesh,headlight)
    this.pen=this.ink as unknown as Context
    scenes.set(this.pen,this)
    gl.clearColor(.019,.032,.033,1)
    this.maskUniforms=locations(gl,this.stencil,['camera','pixels'])
    const beamUniforms=headlight ? ['pilot','beamDepth[0]'] as const : []
    this.deckUniforms=locations(gl,this.floor,['camera','extent','zoom',...beamUniforms])
    this.uniforms=locations(gl,this.mesh,['wall','pose','local','offset','anchor','pixels','projection',
      'mineralInk','surface','lamp[0]','zoom','seconds',...beamUniforms])
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.enable(gl.STENCIL_TEST)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  }

  dispose() {
    scenes.delete(this.pen)
    this.ink.dispose()
    const gl=this.gl
    for(const buffer of this.cache.values()) release(gl,buffer)
    if(this.terrain) release(gl,this.terrain.mask)
    if(this.doors) release(gl,this.doors.mask)
    gl.deleteProgram(this.mesh)
    gl.deleteProgram(this.floor)
    gl.deleteProgram(this.stencil)
    this.cache.clear()
  }

  private mask(b:Buffer,bit:number) {
    const gl=this.gl
    gl.useProgram(this.stencil)
    gl.uniform2f(this.maskUniforms.camera,this.camera.x,this.camera.y)
    gl.uniform2f(this.maskUniforms.pixels,2*this.zoom/this.width,-2*this.zoom/this.height)
    gl.colorMask(false,false,false,false)
    gl.disable(gl.DEPTH_TEST)
    gl.stencilMask(bit)
    gl.stencilFunc(gl.ALWAYS,0,bit)
    gl.stencilOp(gl.KEEP,gl.KEEP,gl.INVERT)
    draw(gl,b)
    gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP)
    gl.stencilMask(255)
    gl.enable(gl.DEPTH_TEST)
    gl.colorMask(true,true,true,true)
    gl.useProgram(this.mesh)
  }

  private clear(width:number,height:number) {
    const gl=this.gl
    if (gl.isContextLost()) throw new Error('WebGL context lost')
    this.ink.begin(width,height)
    if(width!==this.width || height!==this.height) {
      this.width=this.canvas.width=width
      this.height=this.canvas.height=height
      gl.viewport(0,0,width,height)
      if(gl.drawingBufferWidth!==width || gl.drawingBufferHeight!==height) throw new Error('WebGL viewport exceeds device limit')
    }
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT)
  }

  beginSurvey(width:number,height:number) {
    this.clear(width,height)
    this.trim()
  }

  begin(width:number,height:number, camera:Vector2, zoom:number, boundary:readonly Vector2[], islands:Contours, relief?:Contours) {
    const gl=this.gl
    this.zoom=zoom
    this.camera=camera
    this.clear(width,height)
    if (this.terrain?.boundary!==boundary || this.terrain.islands!==islands || this.terrain.relief!==relief) {
      if(this.terrain) release(gl,this.terrain.mask)
      const contours=[boundary,...islands]
      // Training fixtures have solid painted faces. Extrude their sides
      // here but leave their front faces inside the drawing stencil.
      this.terrain={boundary,islands,relief,mask:upload(gl,stencilTriangles(contours),[2]),
        walls:wallMesh(relief ? [...contours,...relief] : contours)}
    }
    this.mask(this.terrain.mask,1)
    gl.uniform2f(this.uniforms.pixels,2/width,-2/height)
    this.ink.stencil(1,1)
    this.ink.fillStyle='#081211'
    this.ink.fillRect(0,0,width,height)
  }

  newPath(build:(path:Path2D)=>void){
    const p=new Path() as unknown as Path2D
    build(p)
    return p
  }

  beginBackWall(){
    this.ink.save()
    this.ink.translate(this.camera.x,this.camera.y)
    this.ink.scale(1/WALL_SCALE,1/WALL_SCALE)
    this.ink.translate(-this.camera.x,-this.camera.y)
    const w=this.width*WALL_SCALE/this.zoom,h=this.height*WALL_SCALE/this.zoom
    return {x:this.camera.x-w/2,y:this.camera.y-h/2,w,h}
  }

  drawPanels(){
    this.ink.flush()
    const gl=this.gl
    this.ink.illuminate(this.lights)
    gl.useProgram(this.floor)
    gl.uniform2f(this.deckUniforms.camera,this.camera.x,this.camera.y)
    gl.uniform2f(this.deckUniforms.extent,this.width/(2*this.zoom),this.height/(2*this.zoom))
    this.lights.bind(gl,this.deckUniforms)
    gl.bindVertexArray(null)
    gl.disable(gl.DEPTH_TEST)
    gl.drawArrays(gl.TRIANGLES,0,3)
    gl.enable(gl.DEPTH_TEST)
    gl.useProgram(this.mesh)
    this.lights.bind(gl,this.uniforms)
  }

  // The last few pixels of a conduit bridge the wall and the actual
  // contact. Project the flight endpoint into the current wall coordinates.
  contactLead(p:Vector2){
    this.ink.moveTo(p.x,p.y)
    this.ink.lineTo(p.x+(p.x-this.camera.x)*(WALL_SCALE-1),p.y+(p.y-this.camera.y)*(WALL_SCALE-1))
  }

  endBackWall(){
    this.ink.restore()
    const gl=this.gl
    this.lights.spill(this,this.camera)
    if(this.terrain){
      gl.uniform1i(this.uniforms.wall,1)
      this.anchor(-this.camera.x*this.zoom,-this.camera.y*this.zoom,identity,1,WALL_FOCAL,0,.22,1,0)
      this.parts([this.terrain.walls],0)
      gl.uniform1i(this.uniforms.wall,0)
    }
  }

  // Dynamic coverage uses a separate bit. A gate crossing a wall can never
  // expose a hole in the rock or cut through its own lettering.
  clipBodies(obstacles:Contours) {
    if (!this.terrain || obstacles===this.terrain.islands) return
    if (this.doors?.contours!==obstacles) {
      const gl=this.gl, data=stencilTriangles(obstacles.slice(this.terrain.islands.length))
      // Sliding doors change the stencil coordinates on every tick. Keep
      // the VAO and its storage until the station needs more triangles.
      if (!this.doors) {
        this.doors={contours:obstacles,mask:upload(gl,data,[2],gl.DYNAMIC_DRAW),capacity:data.length}
      } else {
        const doors=this.doors
        gl.bindBuffer(gl.ARRAY_BUFFER,doors.mask.vbo)
        if (data.length>doors.capacity) {
          gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW)
          doors.capacity=data.length
        } else if(data.length) gl.bufferSubData(gl.ARRAY_BUFFER,0,data)
        doors.mask.count=data.length/2
        doors.contours=obstacles
      }
    }
    if (this.doors.mask.count) {
      this.ink.flush()
      this.mask(this.doors.mask,2)
      this.ink.stencil(1,3)
    }
  }

  reflectiveStroke(){
    this.ink.reflective=true
    this.ink.stroke()
    this.ink.reflective=false
  }

  rockFace(){this.ink.stencil(0,1)}
  trim(){this.ink.stencil(0,0)}
  machine = drawMachine.bind(null,this)
  lock = drawLock.bind(null,this)

  pool(pos:Vector2,r:number,color:string,strength:number){
    const m=this.ink
    m.pool(pos.x*m.a+m.e,pos.y*m.d+m.f,r*m.a,rgba(color),strength)
  }

  private retain(key:V3[] | readonly Part[],buffer:Buffer) {
    // Bound transient fragments and rebuilt checkpoint parts on long runs.
    if (this.cache.size>=256) {
      const oldest=this.cache.keys().next().value!
      release(this.gl,this.cache.get(oldest)!)
      this.cache.delete(oldest)
    }
    this.cache.set(key,buffer)
    return buffer
  }

  private geometry(verts:V3[], faces:number[][], edges?:Part['edges'], mineral=false) {
    const b=this.cache.get(verts) ?? this.retain(verts,upload(this.gl,bakeMesh({verts,faces,edges},mineral),[3,3,3,3,1]))
    draw(this.gl,b)
  }

  private anchor(x:number,y:number,pose:Float32Array,size:number,focal:number,recess:number,layer:number,opacity:number,light:number,oreWidth=0,fractured=false) {
    this.ink.flush()
    const gl=this.gl, u=this.uniforms
    gl.uniform2f(u.anchor,x,y)
    gl.uniformMatrix3fv(u.pose,false,pose)
    gl.uniform4f(u.projection,this.zoom*size,focal,layer,recess)
    gl.uniform4f(u.surface,opacity,light,oreWidth,Number(fractured))
  }

  private parts(parts:readonly Part[],time:number) {
    const gl=this.gl, u=this.uniforms
    // Bots rebuild their part lists as they steer or take damage. Reuse
    // those component buffers without uploading a new assembly each frame.
    if(parts.length>1){
      let group=this.cache.get(parts)
      if(!group && this.seen.has(parts) && !parts.some(part=>part.spin)){
        group=this.retain(parts,upload(gl,bakeAssembly(parts),[3,3,3,3,1,4]))
      }
      if(group){
        gl.uniformMatrix3fv(u.local,false,identity)
        gl.uniform3fv(u.offset,zero)
        draw(gl,group)
        return
      }
      this.seen.add(parts)
    }
    for (const part of parts) {
      gl.uniformMatrix3fv(u.local,false,part.rotation || part.spin ? rotation(part.rotation ?? zero,time*(part.spin ?? 0)) : identity)
      gl.uniform3fv(u.offset,part.at)
      const [r,g,b]=rgba(part.color)
      gl.vertexAttrib4f(5,r,g,b,Number(!!part.glow))
      this.geometry(part.verts,part.faces,part.edges)
      if(part.markings)this.parts(decals(part),time)
    }
  }

  // Use the active plane for the mount. Mesh relief affects only the
  // local silhouette and depth test, never the mount's camera motion.
  structure(pos:Vector2,parts:readonly Part[],pose:Float32Array,opacity:number,recess:number,scale=1) {
    const m=this.ink
    this.anchor(pos.x*m.a+m.e-this.width/2,pos.y*m.d+m.f-this.height/2,
      pose,scale*m.a/this.zoom,1650,recess,.45,opacity,0)
    this.parts(parts,0)
  }

  model(ctx:Context,pos:Vector2,parts:readonly Part[],angles:V3,time:number,scale:number,light:number,layer:number) {
    const m=ctx.getTransform()
    this.anchor(m.a*pos.x+m.c*pos.y+m.e-this.width/2,m.b*pos.x+m.d*pos.y+m.f-this.height/2,
      rotation(angles),scale,420,0,layer,ctx.globalAlpha,light)
    this.parts(parts,time)
  }

  armor(panel:HavenPanel,index:number,impact:number){
    const [a]=panel.vertices
    this.anchor((a.x-this.camera.x)*this.zoom,(a.y-this.camera.y)*this.zoom,
      rotation([0,0,hingeAngle(panel)]),1,760,0,.16-index*.011,this.ink.globalAlpha,impact)
    this.parts(leaves[index],0)
  }

  shadow(pos:Vector2,radius:number){
    const r=radius*this.zoom
    this.ink.pool((pos.x-this.camera.x)*this.zoom+this.width/2+.35*r,(pos.y-this.camera.y)*this.zoom+this.height/2+.52*r,
      r*1.55,rgba('#010405'),.82)
  }

  rock(rock:Rock,pos:Vector2,angles:V3,fill:V3,ink:V3,light:number,fractured:boolean,width:number) {
    const gl=this.gl, u=this.uniforms
    this.anchor((pos.x-this.camera.x)*this.zoom,(pos.y-this.camera.y)*this.zoom,rotation(angles),
      1,260,0,-.15,1,light,Math.max(.72,width*.52*this.zoom),fractured)
    gl.uniformMatrix3fv(u.local,false,identity)
    gl.uniform3fv(u.offset,zero)
    gl.vertexAttrib4f(5,fill[0]/255,fill[1]/255,fill[2]/255,0)
    gl.uniform3f(u.mineralInk,ink[0]/255,ink[1]/255,ink[2]/255)
    this.geometry(rock.mesh.verts,rock.mesh.polys,undefined,true)
  }

  finish() {
    this.ink.flush()
    if(this.gl.isContextLost()) throw new Error('WebGL context lost')
  }
}

function wallMesh(contours:Contours):Part {
  const verts:V3[]=[],faces:number[][]=[]
  for(const points of contours) {
    const base=verts.length
    for(const p of points) verts.push([p.x,p.y,0],[p.x,p.y,WALL_DEPTH])
    for(let i=0;i<points.length;i++){
      const a=base+i*2,b=base+((i+1)%points.length)*2
      faces.push([a,b,b+1,a+1])
    }
  }
  return {verts,faces,color:'#618e86',at:zero}
}
