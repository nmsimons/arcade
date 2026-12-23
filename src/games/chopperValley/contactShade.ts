import type { View } from './view.ts'

// Pair opposite samples of the resolved depth buffer. A slope falls away
// as fast as it rises, while a tyre meeting the road cuts out a piece of
// the sky. Reject depth breaks so a distant hill can't outline the pilot.
const sampling = `#version 300 es
precision highp float;
uniform highp sampler2D depths;
uniform vec4 view; // depth scale, inverse focal length, pixels/metre, strength
float depthAt(ivec2 p){
  float d=texelFetch(depths,p,0).x*2.-1.;
  return d/max(.000001,view.x-d*view.y);
}
`

const contactFragment = `${sampling}
uniform vec4 vertical; // focus height, sin(pitch), vertical metres/row, optical centre row
out vec4 occlusion;
float shelter(ivec2 p,float z,float scale,ivec2 delta,float height,float slope){
  vec2 h=z-vec2(depthAt(p+delta),depthAt(p-delta));
  float limit=max(abs(h.x),abs(h.y));
  float width=length(vec2(delta))*scale;
  vec2 slopes=h*inversesqrt(h*h+width*width);
  float reach=smoothstep(.014,.051,limit)*(1.-smoothstep(.16,.65,width));
  reach*=1.-smoothstep(.115,.52,limit-.96*width);
  // At a grazing angle even the 19 mm road bed can look like a wall
  // in depth. Ignore the layered ground and paint only if all three
  // points lie at grade. A tyre or a post still blocks the sky.
  if(abs(height)<.045){
    vec2 beside=height+h*slope+vec2(1.,-1.)*float(delta.y)*vertical.z*(1.+(z-h)*view.y);
    float extent=max(abs(height),max(abs(beside.x),abs(beside.y)));
    reach*=smoothstep(.034,.045,extent);
  }
  float bend=max(0.,slopes.x+slopes.y-.067);
  return reach*bend*smoothstep(.007,.031,width*bend);
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  float z=depthAt(p);
  float scale=(1.+z*view.y)/view.z;
  if(scale>.123){occlusion=vec4(0.);return;}
  // Undo the camera pitch and perspective at this row. Each metre
  // towards the eye raises the sample by slope metres.
  float up=(gl_FragCoord.y-vertical.w)*vertical.z;
  float slope=vertical.y-up*view.y;
  float height=vertical.x+up-z*slope;
  // Clamping just one end of a pair makes flat ground shade the screen edge.
  ivec2 room=min(p,textureSize(depths,0)-1-p);
  // Neighbouring pixels interleave directions. Keep the pattern fixed
  // on the art pixel grid. A moving camera must never generate new noise.
  float angle=3.14159*fract(52.982*fract(dot(vec2(p&3),vec2(.06711,.00584))));
  vec2 axis=vec2(cos(angle),sin(angle));
  float shade=0.;
  for(int i=0; i<9; i++){
    float r=1.25+float(i)*(.82+.145*float(i));
    ivec2 delta=ivec2(round(axis*r));
    if(all(lessThanEqual(abs(delta),room)))shade+=shelter(p,z,scale,delta,height,slope);
    axis=mat2(.36236,.93204,-.93204,.36236)*axis;
  }
  occlusion=vec4(min(.51,.112*shade));
}`

// Resolve the interleaved samples on the receiving surface only. A
// handle, a chair leg or a wheel must never take the wall's shadow.
const resolveFragment = `${sampling}
uniform highp sampler2D shades;
out vec4 tint;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  float z=depthAt(p);
  float scale=(1.+z*view.y)/view.z;
  if(scale>.123){tint=vec4(1.);return;}
  float weight=0., amount=0.;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    ivec2 q=clamp(p+ivec2(i,j),ivec2(0),textureSize(depths,0)-1);
    float dz=abs(z-depthAt(q))/(.012+scale);
    float w=(1.-smoothstep(1.,3.,dz))/(1.+.35*float(i*i+j*j));
    amount+=w*texelFetch(shades,q,0).r;
    weight+=w;
  }
  float shade=view.w*(1.-smoothstep(.046,.123,scale))*amount/weight;
  tint=vec4(1.-vec3(1.,.905,.755)*shade,1.);
}`

// A depth blit requires the same storage format at both ends. Contexts
// without a matching packed buffer still use the two directional maps.
export function contactShade(gl: WebGL2RenderingContext, compile: (fragment: string) => WebGLProgram) {
  if (gl.getParameter(gl.DEPTH_BITS) !== 24 || gl.getParameter(gl.STENCIL_BITS) !== 8) return
  const program = compile(contactFragment)
  const view = gl.getUniformLocation(program, 'view')
  const vertical = gl.getUniformLocation(program, 'vertical')
  gl.uniform1i(gl.getUniformLocation(program, 'depths'), 8)
  const resolve = compile(resolveFragment)
  const resolveView = gl.getUniformLocation(resolve, 'view')
  gl.uniform1i(gl.getUniformLocation(resolve, 'depths'), 8)
  gl.uniform1i(gl.getUniformLocation(resolve, 'shades'), 10)
  let taps: WebGLFramebuffer | null = null
  let shades: WebGLTexture | null = null
  let frame: WebGLFramebuffer | null = null
  let texture: WebGLTexture | null = null
  let width = 0, height = 0

  function release() {
    gl.deleteTexture(shades)
    gl.deleteFramebuffer(taps)
    shades = taps = null
    gl.deleteTexture(texture)
    gl.deleteFramebuffer(frame)
    texture = frame = null
  }
  function resize() {
    release()
    width = gl.drawingBufferWidth
    height = gl.drawingBufferHeight
    if (!width || !height) return
    frame = gl.createFramebuffer()
    texture = gl.createTexture()
    taps = gl.createFramebuffer()
    shades = gl.createTexture()
    if (!frame || !texture || !taps || !shades) return release()
    gl.activeTexture(gl.TEXTURE8)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH24_STENCIL8, width, height)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.TEXTURE_2D, texture, 0)
    gl.drawBuffers([gl.NONE])
    const complete = gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    gl.activeTexture(gl.TEXTURE10)
    gl.bindTexture(gl.TEXTURE_2D, shades)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, width, height)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, taps)
    gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shades, 0)
    const ok = gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
    if (!complete || !ok) release()
  }
  return {
    draw(v: View, scale: number, lens: number, density: number, strength: number) {
      if (width !== gl.drawingBufferWidth || height !== gl.drawingBufferHeight) resize()
      if (!frame) return
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame)
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.DEPTH_BUFFER_BIT, gl.NEAREST)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, taps)
      gl.disable(gl.BLEND)
      gl.useProgram(program)
      gl.uniform4f(view, scale, lens, density, strength)
      gl.uniform4f(vertical, v.centerZ, v.sin, v.cos * v.h / (v.zoom * height), .52 * height)
      gl.disable(gl.DEPTH_TEST)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
      gl.useProgram(resolve)
      gl.uniform4f(resolveView, scale, lens, density, strength)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ZERO, gl.SRC_COLOR)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.enable(gl.DEPTH_TEST)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    },
    dispose() {
      release()
      gl.deleteProgram(program)
      gl.deleteProgram(resolve)
    },
  }
}
