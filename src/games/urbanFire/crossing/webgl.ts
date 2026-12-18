import { inView } from '../spatial.ts'
import { deckHeight } from './camera.ts'
import { landscape, vehicleMeshes } from './landscape.ts'
import { actorGeometry, shadowMargin } from './actors.ts'
import type { Camera } from './camera'
import type { Region } from './region'
import type { ActorScene } from './actors'
import type { Batch } from './mesh'
import type { VehicleVisuals } from '../appearance'

// Center the light depth range at 96 to cover water through banked rotors.
const sunlight = `
uniform vec2 sunCenter;
uniform float sunRadius;
vec3 lightSpace(vec3 p){
  return vec3((p.xy - sunCenter + p.z*vec2(.82,.57))/sunRadius,(96.-p.z)/160.);
}`
// Zero uniforms are identity for terrain and streamed actors.
const placement = `
uniform vec4 pose, suspension;
vec3 place(vec3 p){
  mat2 yaw=mat2(1.+pose.z,pose.w,-pose.w,1.+pose.z);
  return vec3(yaw*p.xy+pose.xy,p.z+dot(suspension.xy,p.xy)+suspension.z);
}`
const shadowVertex = `#version 300 es
layout(location=0) in vec3 position;
${placement}
${sunlight}
void main(){gl_Position=vec4(lightSpace(place(position)),1.);}`
const vertex = `#version 300 es
layout(location=0) in vec3 position;
${placement}
layout(location=1) in vec3 paint;
layout(location=2) in float surface;
uniform vec2 center, projection;
out vec3 world;
out vec3 color;
flat out int material;
void main(){
  color = paint + vec3(suspension.w*.32);
  material = int(surface);
  world = place(position);
  gl_Position = vec4((world.xy-center)*projection, -world.z/300., 1.);
}`
const fragment = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 world;
in vec3 color;
flat in int material;
uniform sampler2D grain;
uniform sampler2DShadow shade;
uniform float clock;
out vec4 result;
${sunlight}
float noise(vec2 p) { return texture(grain,p/256.).r-.5; }
void main(){
  vec3 c = color;
  vec2 p = world.xy;
  // Sample fine grain below Nyquist even at the performance resolution.
  float speck = noise(p*.25);
  vec3 normal=normalize(cross(dFdy(world),dFdx(world)));
  vec3 lightDir=normalize(vec3(-.82,-.57,1.));
  if(material == 1){
    float slope = noise(p/140.)*.13 + noise(p/36.)*.065;
    c += vec3(1.,.86,.48)*(slope+noise(p/8.)*.06 + speck*.048);
  } else if(material == 2){
    vec2 flow = p - vec2(clock*12.,0.);
    float swell = noise(flow/vec2(74.,18.));
    float ripple = noise((flow+vec2(clock*7.,clock*3.))/vec2(19.,2.2));
    c += .09*swell+.09*ripple + vec3(.22,.31,.31)*smoothstep(.37,.52,ripple+.32*swell);
  } else if(material == 3){
    // Soften rows when several world units land in a pixel. Field grain
    // uses a coarser mip-filtered pattern anchored to the soil.
    float phase=p.x*.36+noise(p/95.)*.24;
    float rows=sin(phase)*(1.-smoothstep(.7,2.9,fwidth(phase)));
    c += .042*rows+.03*noise(p/8.)+.092*noise(p/44.);
  } else if(material==7){
    float wobble=noise(p/25.)*2.1+noise(p/8.)*.85;
    float across=abs(color.r*255.-128.+wobble);
    bool turn=color.g>.5;
    float edge=(turn?color.g*255.-240.:across-color.g*255.)+noise(p/5.)*3.;
    float wheel=abs(across-11.);
    // Match the packed pavement distance and the flat asphalt shading.
    float road=(color.b*255.-127.)/4.;
    float wear=(turn?1.:smoothstep(0.,24.,road))*(1.-smoothstep(1.5,6.,wheel));
    float grit=noise(p/6.)*.11+noise(p/29.)*.12+speck*.095;
    vec3 clay=vec3(.61,.48,.31)+grit;
    clay+=vec3(.105,.115,.10)*wear*(.85+noise(p/15.)*.55);
    clay-=vec3(.10,.06,.02)*smoothstep(-9.,0.,edge);
    c=mix(clay,vec3(.47,.53,.32)+grit*.6,smoothstep(-2.,3.,edge));
    if(color.b>0. && road<30.){
      float drift=noise(p/11.)*7.+noise(p/3.)*6.+noise(p/1.25)*8.;
      vec3 tar=vec3(55.,68.,71.)*(.66+.56*lightDir.z)/255.+speck*.047+noise(p/24.)*.025;
      if(turn) tar+=vec3(.21,.154,.076)*wear*smoothstep(-29.,6.,road+drift)*(1.-smoothstep(-6.,3.,edge))*(.9+grit*3.);
      c=mix(tar,c,smoothstep(-8.,17.,road+drift));
    }
  } else if(material==6){
    float rut = noise(p/6.)*.26 + noise(p/16.)*.2 + speck*.15;
    c += vec3(1.,.88,.69)*(rut + .038*(world.z-2.9));
  } else if(material!=5){
    float sun=max(0.,dot(normal,lightDir));
    c *= .66 + .56*sun;
    c += speck*.047 + noise(p/24.)*.025;
  }
  // A small receiver bias suppresses self-shadowing on pitched roofs.
  vec3 uv=lightSpace(world)*.5+.5;
  uv.z-=.006;
  vec2 tap=vec2(.48)/vec2(textureSize(shade,0));
  float lit=textureSize(shade,0).x<=1024 ? texture(shade,uv) : .25*(texture(shade,uv+vec3(tap,0.))+texture(shade,uv-vec3(tap,0.))+
                 texture(shade,uv+vec3(tap.x,-tap.y,0.))+texture(shade,uv+vec3(-tap.x,tap.y,0.)));
  if(material!=5){
    c *= mix(vec3(.53,.61,.70),vec3(1.05,1.015,.96),lit);
    if(material==4)c+=.06*color;
  }
  result = vec4(c,1.);
}`

type Bounds = Camera['bounds']
function overlaps(a: Bounds, b: Bounds) {
  return a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top
}

export function createLandscape(gl: WebGL2RenderingContext, region: Region, shadowSize = 2048) {
  return createBattleRenderer(gl, landscape(region), vehicleMeshes(region), shadowSize)
}

export function createBattleRenderer(gl: WebGL2RenderingContext, terrainCells: Batch[], vehicles: Batch[], shadowSize: number) {
  function link(vs: string, fs: string) {
    const program = gl.createProgram()
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const shader = gl.createShader(type)
      if (!shader) throw new Error('Cannot allocate terrain shader')
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const error = gl.getProgramInfoLog(program)
      gl.deleteProgram(program)
      throw new Error(error ?? 'Terrain shader failed')
    }
    return program
  }
  const depth = link(shadowVertex, '#version 300 es\nvoid main(){}')
  const program = link(vertex, fragment)
  function sunUniforms(p: WebGLProgram) {
    const center = gl.getUniformLocation(p, 'sunCenter'),
      radius = gl.getUniformLocation(p, 'sunRadius')
    return (x: number, y: number, r: number) => {
      gl.useProgram(p)
      gl.uniform2f(center, x, y)
      gl.uniform1f(radius, r)
    }
  }
  const setLight = sunUniforms(depth),
    setCamera = sunUniforms(program)
  gl.useProgram(program)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const projection = uniform('projection'),
    center = uniform('center'),
    clock = uniform('clock')
  gl.uniform1i(uniform('shade'), 1)
  const texture = gl.createTexture()
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  const noise = new Uint8Array(256 * 256)
  let seed = 1214
  for (let i = 0; i < noise.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    noise[i] = seed >>> 24
  }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, noise)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)

  let size = 0
  const shadow = gl.createTexture(),
    frame = gl.createFramebuffer()
  function resizeShadow(next: number) {
    if (next === size) return
    size = next
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, shadow)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
  }
  resizeShadow(shadowSize)
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR)
  for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadow, 0)
  gl.drawBuffers([gl.NONE])
  gl.readBuffer(gl.NONE)
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw new Error('Sun depth buffer unavailable')
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)

  function mesh(packed = false) {
    const buffer = gl.createBuffer(),
      vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    for (const i of [0, 1, 2]) gl.enableVertexAttribArray(i)
    const stride = packed ? 16 : 28
    const paint = packed ? gl.UNSIGNED_BYTE : gl.FLOAT
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0)
    gl.vertexAttribPointer(1, 3, paint, packed, stride, 12)
    gl.vertexAttribPointer(2, 1, paint, false, stride, packed ? 15 : 24)
    return { buffer, vao }
  }
  const actors = mesh(),
    terrain = mesh(true)
  // Static paint is authored in RGB8. Keep full floats for moving vehicles
  // whose hit flashes can exceed 1, and for all world coordinates.
  const batches = terrainCells.concat(vehicles)
  const staticCount = terrainCells.length
  const data = new Uint8Array(batches.reduce((n, b) => n + b.vertices.length / 7, 0) * 16)
  const positions = new Float32Array(data.buffer)
  let offset = 0
  const ranges = batches.map(({ vertices, ...bounds }) => {
    const start = offset
    for (let i = 0; i < vertices.length; i += 7, offset++) {
      for (let k = 0; k < 3; k++) {
        positions[offset * 4 + k] = vertices[i + k]
        data[offset * 16 + 12 + k] = Math.round(vertices[i + 3 + k] * 255)
      }
      data[offset * 16 + 15] = vertices[i + 6]
    }
    return { ...bounds, start, end: offset }
  })
  const mobile = ranges.splice(staticCount)
  const ferry = ranges.find((b) => b.ferry)
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)
  gl.clearColor(0.08, 0.12, 0.12, 1)

  function uniforms(p: WebGLProgram) {
    return { pose: gl.getUniformLocation(p, 'pose'), suspension: gl.getUniformLocation(p, 'suspension') }
  }
  const shadowPose = uniforms(depth),
    litPose = uniforms(program)
  function drawCells(bounds: Bounds, s: ActorScene, u: ReturnType<typeof uniforms>) {
    gl.bindVertexArray(terrain.vao)
    let from = 0,
      to = 0
    for (const b of ranges) {
      if ((s.ferryOffset && b.ferry) || !overlaps(b, bounds)) continue
      if (b.start !== to) {
        if (to > from) gl.drawArrays(gl.TRIANGLES, from, to - from)
        from = b.start
      }
      to = b.end
    }
    if (to > from) gl.drawArrays(gl.TRIANGLES, from, to - from)
    if (ferry && s.ferryOffset) {
      gl.uniform4f(u.pose, s.ferryOffset.x, s.ferryOffset.y, 0, 0)
      gl.drawArrays(gl.TRIANGLES, ferry.start, ferry.end - ferry.start)
    }
    for (const { index, body } of s.traffic.models) {
      if (!inView(bounds, body.pos, body.prop.blockId === 'mobile' ? 85 : (body.width + body.length) / 2)) continue
      const angle = body.angle + Math.PI / 2
      gl.uniform4f(u.pose, body.pos.x, body.pos.y, Math.cos(angle) - 1, Math.sin(angle))
      gl.uniform4f(u.suspension, body.roll, -body.pitch, deckHeight(body.pos) - 1, body.hit)
      const r = mobile[index]
      gl.drawArrays(gl.TRIANGLES, r.start, r.end - r.start)
    }
    gl.uniform4f(u.pose, 0, 0, 0, 0)
    gl.uniform4f(u.suspension, 0, 0, 0, 0)
    gl.bindVertexArray(actors.vao)
  }
  return {
    resizeShadow,
    draw(view: Camera, s: ActorScene, v: VehicleVisuals) {
      const { vertices: live } = actorGeometry(s, v, view),
        count = live.length / 7
      gl.bindBuffer(gl.ARRAY_BUFFER, actors.buffer)
      gl.bufferData(gl.ARRAY_BUFFER, live, gl.STREAM_DRAW)
      // Snap the sun's view to its texel grid so shadows don't crawl while driving.
      const { left, top, right, bottom } = view.bounds
      const r = Math.max(right - left, bottom - top) / 2 + shadowMargin
      const texel = (2 * r) / size
      const x = Math.round((left + right) / 2 / texel) * texel,
        y = Math.round((top + bottom) / 2 / texel) * texel
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.viewport(0, 0, size, size)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      setLight(x, y, r)
      drawCells(
        { left: left - shadowMargin, top: top - shadowMargin, right: right + 30, bottom: bottom + 30 },
        s,
        shadowPose,
      )
      gl.drawArrays(gl.TRIANGLES, 0, count)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      setCamera(x, y, r)
      gl.uniform2f(projection, 1 / view.halfWidth, -1 / view.halfHeight)
      gl.uniform2f(center, view.center.x, view.center.y)
      gl.uniform1f(clock, s.progress.elapsed)
      drawCells(view.bounds, s, litPose)
      gl.drawArrays(gl.TRIANGLES, 0, count)
    },
    dispose() {
      gl.useProgram(null)
      for (const m of [actors, terrain]) {
        gl.deleteVertexArray(m.vao)
        gl.deleteBuffer(m.buffer)
      }
      gl.deleteProgram(program)
      gl.deleteProgram(depth)
      gl.deleteFramebuffer(frame)
      gl.deleteTexture(shadow)
      gl.deleteTexture(texture)
    },
  }
}
