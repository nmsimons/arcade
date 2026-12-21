import { eyeRange, inverseFocal, inFrame, localScale, occlusionFade } from './visibility.ts'
import { ease } from './gait.ts'
import { waterShader } from './waterShader'
import { dirtDetail, groundShader } from './groundShader'
import { groundPaint, paintSize } from './groundPaint'
import { roadShader } from './wattle/roadShader'
import { tileStream } from './tileStream'
import { groveStream } from './groveStream'
import type { Region } from './region'
import { bakeSurface, surfaceHeight, surfaceOrigin, surfaceWidth } from './surface'
import { bridge, trees } from './valley'
import { LiveMesh, helicopter, landscape, treeMesh } from './geometry'
import { lakeBuildings } from './lakeBuildings'
import { dam, poolEdge } from './lake'
import type { Flight } from './flight'
import type { View } from './view'

// Horizontal travel of the sun ray per metre of height. Use the same ray
// for light, shadow projection and the shadow pass's cell bounds.
const sunX = 0.022,
  sunY = -0.009
const landscapeSize = 2048
// Ten metres across the player, with the outer metre reserved for blending.
const closeRadius = 5, closeSize = 1024
const closeStep = (2 * closeRadius) / closeSize
const light = `
#ifdef LARGE_REGION
const float sunDepth = 660.;
#else
const float sunDepth = 220.;
#endif
const vec2 sunSlope = vec2(${sunX},${sunY});
vec3 sun(vec3 p){
  return vec3((p.xy-lightCenter-p.z*sunSlope)/radius,-p.z/sunDepth);
}`
const orientation = `
uniform vec2 azimuth;
uniform float lens;
uniform vec3 center;
vec2 cameraPlane(vec2 p){
  return mat2(azimuth.x,azimuth.y,-azimuth.y,azimuth.x)*p;
}`
// The flight camera looks down into terrain. At eye level the skyline
// is visible, so fill the same pixel grid with a sky behind the valley.
const skyVertex = `#version 300 es
uniform vec2 projection,elevation,azimuth;
out vec3 ray;
void main(){
  vec2 corner=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  vec2 p=(corner-vec2(0.,.04))/projection;
  float front=p.y*elevation.x-elevation.y;
  ray=vec3(vec2(azimuth.x*p.x+azimuth.y*front,azimuth.x*front-azimuth.y*p.x),
           -elevation.x-p.y*elevation.y);
  gl_Position=vec4(corner,1.,1.);
}`
const skyColor = `vec3 skyColor(vec3 dir){
  vec3 sky=mix(vec3(.79,.846,.84),vec3(.22,.54,.82),sqrt(max(0.,dir.z)));
  float light=max(0.,dot(dir,normalize(vec3(.022,-.009,1.))));
  sky+=vec3(.38,.29,.15)*pow(light,18.)+vec3(.72,.63,.4)*smoothstep(.9993,.9995,light);
  return sky;
}`
const skyFragment = `#version 300 es
precision highp float;
in vec3 ray;
out vec4 pixel;
${skyColor}
void main(){
  vec3 dir=normalize(ray);
  pixel=vec4(skyColor(dir),1.);
}`
const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in float paint;
layout(location=2) in float kind;
layout(location=3) in vec4 instance;

uniform vec3 roadEye;
uniform float swimLevel;
uniform vec2 projection,lightCenter,elevation;
uniform float depthScale;
uniform float radius;
uniform bool depth;
uniform int aircraftStart;
uniform float clock,wind;
uniform vec3 craft;
uniform float downwash;
uniform int displaced;
out vec3 vapor;
out vec3 world;
out vec3 color;
flat out int material;
${orientation}
${light}
void main(){
  vec3 local=position*instance.w;
  float variation=fract(dot(instance.xy,vec2(.2163,.5791)));
  if(instance.w!=1.){
    float angle=variation*6.283185;
    local.xy=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*local.xy;
  }
  world=local+instance.xyz;
  if(kind>=1024. && (displaced & (1 << ((int(kind)>>10)-1)))!=0){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  // High bits carry pose/particle data for the animated materials.
  material=(kind>=19. && kind<=21.)?int(kind):int(kind)&15;
  #ifdef LARGE_REGION
  if(kind>=22. && kind<26.)material=int(kind);
  #endif
  // Parked models carry their displacement index above the material.
  int finish=int(kind)&1023;
  if(finish==26 || finish==27)material=finish;
  vapor=vec3(float((int(kind)>>4)&1)*2.-1.,float((int(kind)>>5)&1)*2.-1.,fract(kind));
  // Bend only the flexible part of foliage. All passes share the
  // displacement so nearby crowns keep their shadows in the downwash.
  if(material==10 || (material==4 && instance.w!=1.)){
    vec2 offset=world.xy-craft.xy;
    float h=material==10?4.*fract(kind):max(0.,position.z-2.)*.13;
    float gust=sin(clock*1.6+world.x*.39+world.y*.28);
    float wash=downwash*(1.-smoothstep(3.,12.,length(offset)))*(1.-smoothstep(4.,16.,abs(world.z-craft.z)));
    world.xy+=h*h*(vec2(.055+.038*wind,.045)*gust+wash*offset*.065);
  }
  int rgb=int(paint);
  color=vec3(rgb>>16,(rgb>>8)&255,rgb&255)/255.;
  if(instance.w!=1.)color*=mix(vec3(.76,.89,.99),vec3(1.21,1.1,.87),variation);
  vec3 d=world-center;
  vec2 plane=cameraPlane(d.xy);
  // Refract just the swimmer into the top of the water. Retain the
  // original body for lighting, depth order and both shadow passes.
  if(!depth && material==26 && swimLevel>=-1. && distance(world.xy,roadEye.xy)<1.65){
    vapor.z=swimLevel-world.z;
    float under=max(0.,vapor.z+.014);
    d.z+=.988*under;
    plane.y+=.57*under*elevation.y/max(.55,elevation.x);
  }
  vec3 cam=vec3(plane.x,plane.y*elevation.x-d.z*elevation.y,-plane.y*elevation.y-d.z*elevation.x);
  // A ground-level view otherwise sees peaks hundreds of
  // metres behind the driver. Keep the foreground terrain continuous,
  // bounding its projected rise beyond the rear of the truck. Leave the
  // world positions, lighting, shadow map and road ahead untouched.
  if(!depth && roadEye.z>0. && (material==11 || instance.w!=1.)){
    // Use the root for instanced trees so the whole crown moves together.
    vec3 base=instance.w==1.?world:instance.xyz;
    float behind=dot(base.xy-roadEye.xy,azimuth.yx);
    float rise=(base.z-center.z-1.5)*elevation.y;
    float excess=max(0.,rise-behind*.17*elevation.x);
    cam.y+=excess*smoothstep(0.,7.,behind)*roadEye.z;
  }
  // The eye can pass through the uphill side of a ridge during a
  // turn. Ease that foreground beyond the bottom edge before it
  // reaches the near plane. Move tree roots with the supporting slope.
  if(!depth && lens>0. && lens<1. && (material==11 || instance.w!=1.)){
    vec3 base=instance.w==1.?d:instance.xyz-center;
    vec2 section=vec2(dot(base.xy,azimuth.yx),base.z);
    float approach=lens*dot(section,elevation.yx);
    float height=dot(section,vec2(elevation.x,-elevation.y));
    float edge=.25*max(.2,1.-approach)/lens;
    cam.y+=smoothstep(.38,.73,approach)*max(0.,edge-height);
  }
  // Preserve parallel sunlight. The camera instead divides by distance
  // from the eye, with the optical centre just above mid-screen.
  float w=1.+cam.z*lens;
  gl_Position=depth?vec4(sun(world),1.):vec4(cam.xy*projection+vec2(0.,.04*w),cam.z*depthScale,w);
  // Only the fully obscured subject is drawn again at close depth.
  if(!depth && gl_VertexID>=aircraftStart && material!=13)gl_Position.z=gl_Position.z*.08-.9*w;
}`
const fragment = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform sampler2DShadow shadowMap, closeMap;
uniform bool visibilityProbe;
uniform vec3 closeLight;
uniform sampler2D grain,surface,brushes;
uniform vec2 lightCenter,elevation;
uniform float radius,clock;
uniform vec3 craft;
uniform float downwash;
uniform vec3 viewer;
in vec3 world;
in vec3 color;
in vec3 vapor;
flat in int material;
out vec4 pixel;
${orientation}
${light}
${skyColor}
float noise(vec2 p){return texture(grain,p/128.).r-.5;}
${dirtDetail}
void main(){
  // The screen Y flip makes the upper side of the terrain clockwise.
  if(material==11 && gl_FrontFacing)discard;
  if(visibilityProbe){
    // An edge-on triangle can extrapolate metres past its surface at
    // a single MSAA sample, even through a solid roof. Ignore only
    // these unstable depth hits. An ordinary exposed pixel still counts.
    vec3 span=fwidth(world);
    if(dot(span,span)>16. || (material==26 && vapor.z>1.02))discard;
    pixel=vec4(0.);
    return;
  }
  // The close depth range is reserved for the occlusion reveal.
  // A dock may cover the swimmer, but water must cover submerged limbs.
  if(material==26 && gl_FragCoord.z < .1){
    float level=-1.;
    #ifndef LARGE_REGION
    if(world.x<${poolEdge}.)level=${dam.pool}.;
    #endif
    if(world.z<level)discard;
  }
  if(material==13){
    float mask=max(0.,1.-dot(vapor.xy,vapor.xy));
    pixel=vec4(color,mask*mask*vapor.z);
    return;
  }
  // Blend over the actual colour of the water so pale shallows
  // show through a wet boot. Light falls away in flat steps.
  if(material==26 && vapor.z>0.){
    if(vapor.z>1.02)discard;
    float tint=vapor.z>.62?.16:vapor.z>.25?.34:.55;
    pixel=vec4(vec3(.012,.086,.138)+.27*color,tint);
    return;
  }
  vec3 n=-normalize(cross(dFdx(world),dFdy(world)));
  vec3 p=world-craft;
  float dist=length(p.xy);
  float wash=downwash*smoothstep(0.,2.,p.z+13.)*clamp(1.+p.z/13.,0.,1.);
  vec2 uv=world.xy;
  vec3 c=color;
  bool land=material==1||material==11||material==19||material==20||material==21;
  bool ground=land||material==3||((material==0||material==9)&&world.z<.2);
  vec2 soil=vec2(0.);
  if(ground)soil=texture(surface,(uv+vec2(${surfaceOrigin}.,${surfaceHeight / 2}.))/vec2(${surfaceWidth}.,${surfaceHeight}.)).rg;
  ${groundShader}
  if(ground)c*=1.-vec3(.5,.425,.34)*soil.r;
  ${waterShader}
  ${roadShader}
  // Glazing catches a strip of sky. Leave painted walls, wood and foliage flat.
  if(material==8 && color.b>color.r+.06 && color.r<.29 && abs(n.z)<.1){
    float angle=abs(dot(n.xy,azimuth.yx));
    c+=vec3(.078,.109,.127)*smoothstep(.45,.95,angle);
  }
  vec3 eye=world-viewer;
  vec3 ray=vec3(sunSlope,1.);
  float direct=max(0.,dot(n,normalize(ray)));
  vec3 samplePos=sun(world)*.5+.5;
  float landscapeBias=.00019+(.0004+radius*.000006)*(1.-direct);
  if(material==11)landscapeBias+=radius*.000009;
  bool prop=material==0 || material==3;
  bool rockSide=material==14;
  bool solid=material==8 || rockSide;
  if(prop || material==4 || solid || material==11 || material==12 || material==20){
    // The bilinear comparison can reach one texel uphill on both axes.
    // Only terrain needs the extra range for near-vertical cliffs.
    const float size=${landscapeSize}.;
    float rise=abs(n.x)+abs(n.y);
    if(rockSide)rise*=1.5; // Include the half-texel offsets below.
    float minIncidence=material==11?.055:.16;
    if(material==4){
      // A whole texel can reach through the next bough. Use the actual
      // distance to the uphill corner of the four filtered samples.
      vec2 f=fract(samplePos.xy*size-.5);
      // Leave a small margin for rasterisation and depth rounding.
      rise=dot(n.xy,f)+max(-n.x,0.)+max(-n.y,0.)+.05;
      minIncidence=.09;
    }
    float slope=rise/max(minIncidence,abs(dot(n,ray)));
    landscapeBias=max(landscapeBias,radius*slope/(size*sunDepth));
  }
  samplePos.z-=landscapeBias;
  float lit;
  if(rockSide){
    // A diagonal ledge projects a staircase down the steep face below.
    // Average four half-texel offsets without softening the landing surface.
    vec3 d=vec3(.5,-.5,0.)/${landscapeSize}.;
    lit=.25*(texture(shadowMap,samplePos+d.xxz)+texture(shadowMap,samplePos+d.xyz)+
             texture(shadowMap,samplePos+d.yxz)+texture(shadowMap,samplePos+d.yyz));
  }else lit=texture(shadowMap,samplePos);
  // Do not smear a clamped edge texel over distant slopes outside the shadow atlas.
  float edge=max(abs(samplePos.x-.5),abs(samplePos.y-.5));
  lit=mix(lit,1.,smoothstep(.47,.499,edge));
  // Only actors need the fine map. Keep the landscape on its original
  // grid, including shadows cast by the aircraft and its moving crew.
  if(closeLight.z>0. && (material==5 || material==6 || material==26 || material==27)){
    vec2 offset=world.xy-world.z*sunSlope-closeLight.xy;
    float range=max(abs(offset.x),abs(offset.y));
    if(range<${closeRadius}.){
      vec2 st=.5+offset/(2.*${closeRadius}.);
      // Bias in metres so small details survive the deeper Wattle region.
      float bias=.015+.045*(1.-direct);
      // Four bilinear comparisons soften the last stair steps at eye level.
      float z=.5-(world.z+bias)/(2.*sunDepth);
      vec2 d=vec2(.6,-.6)/vec2(textureSize(closeMap,0));
      float nearLit=.25*(texture(closeMap,vec3(st+d.xx,z))+texture(closeMap,vec3(st+d.xy,z))+
                         texture(closeMap,vec3(st-d.xx,z))+texture(closeMap,vec3(st-d.xy,z)));
      lit=mix(lit,nearLit,closeLight.z*(1.-smoothstep(${closeRadius - 1}.,${closeRadius}.,range)));
    }
  }
  // Grazing sunlight contributes almost nothing on upright panels.
  // A single shadow texel from a rail can otherwise cover a whole door.
  if(material==5 || material==6)lit=mix(.94,lit,smoothstep(.12,.55,direct));
  // Upright posts, ladders and crates receive mostly skylight. Fade out
  // the unstable grazing comparison while retaining shadows on their tops.
  if(prop)lit=mix(.68,lit,smoothstep(.04,.32,direct));
  if(material==4)lit=mix(.57,lit,smoothstep(.02,.39,direct));
  if(solid)lit=mix(.52,lit,smoothstep(.02,.45,direct));
  // A hat brim or a thin bed rail covers several shadow samples on
  // a vertical face. Keep skylight independent of that overhead mask.
  // Faces still turn away from the sun, and cast full shadows on land.
  if(material==26 || material==27){
    float sunlit=smoothstep(.18,.85,direct);
    float shade=material==26?.46:.57;
    lit=mix(.96,shade+(1.-shade)*lit,sunlit);
  }
  if(material==11)direct=mix(direct,1.-color.r,.48);
  c*=(.68+.30*direct)*mix(vec3(.57,.65,.72),vec3(1.04,1.01,.96),lit);
  if(material!=5 && material!=6 && material!=7){
    float rim=dot(n.xy,vec2(-.73,-.48));
    if(material==11)rim*=1.26;
    c+=c*(.23*rim)+vec3(.014,.028,.048)*(1.-abs(n.z));
  }
  if(material==5){
    c*=1.08;
    if(color.b>color.r){
       c+=vec3(.13,.2,.26)*smoothstep(.34,.95,n.z);
       c+=.35*pow(max(0.,dot(n,normalize(vec3(.65,.28,1.)))),18.);
    }
  }
  if(material!=5 && material!=6 && material!=7)c*=1.-.32*exp(-dist*dist*.25)*exp(-abs(p.z)*.65);
  if(material!=5 && material!=6 && material!=7){
    float haze=smoothstep(52.,285.,length(eye));
    c=mix(c,vec3(.66,.77,.79),haze*.35);
    if(material==11 || material==4){
      float air=smoothstep(65.,255.,length(eye))*smoothstep(8.,53.,world.z);
      c=mix(c,vec3(.474,.60,.769),air*.46);
    }
  }
  const float eyeRange=${eyeRange.toFixed(1)};
  if(lens==1. && length(eye)>eyeRange*.5){
    vec3 ray=normalize(eye-vec3(0.,0.,1.63));
    c=mix(c,skyColor(ray),smoothstep(eyeRange*.5,eyeRange,length(eye)));
  }
  // Glass and fast blades share finish 6. Slow blades regain opacity.
  pixel=vec4(c,material==7?vapor.z:material==6?.44+vapor.z:1.);
}`

export function createRenderer(gl: WebGL2RenderingContext, region?: Region) {
  const tiles = tileStream(gl, region ?? lakeBuildings)
  const defines = region ? '\n#define LARGE_REGION' : ''
  function link(fs: string, vs = vertex) {
    const program = gl.createProgram()
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const shader = gl.createShader(kind)!
      gl.shaderSource(shader, source.replace('#version 300 es', '#version 300 es' + defines))
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) ?? 'Shader error')
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) ?? 'Link error')
    gl.useProgram(program)
    const u = (name: string) => gl.getUniformLocation(program, name)
    return {
      program,
      radius: u('radius'),
      lightCenter: u('lightCenter'),
      projection: u('projection'),
      lens: u('lens'),
      depthScale: u('depthScale'),
      roadEye: u('roadEye'),
      swimLevel: u('swimLevel'),
      elevation: u('elevation'),
      azimuth: u('azimuth'),
      center: u('center'),
      clock: u('clock'),
      wind: u('wind'),
      craft: u('craft'),
      downwash: u('downwash'),
      displaced: u('displaced'),
      viewer: u('viewer'),
      depth: u('depth'),
      aircraftStart: u('aircraftStart'),
      visibilityProbe: u('visibilityProbe'),
    }
  }
  const shadow = link('#version 300 es\nflat in highp int material;void main(){if(material==7||material==13)discard;}')
  gl.uniform1i(shadow.depth, 1)
  const sky = link(skyFragment, skyVertex)
  // Resolve each storey with its own depth and shadows. Mixing the two
  // finished views once keeps the shared flight and pilot solid, without
  // accumulating opacity through the layers of walls and furniture.
  function stairBlend() {
    const { program } = link(`#version 300 es
precision highp float;
uniform sampler2D landing;
uniform float opacity;
out vec4 pixel;
void main(){pixel=vec4(texelFetch(landing,ivec2(gl_FragCoord.xy),0).rgb,opacity);}`,
    `#version 300 es
void main(){
  gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
}`)
    const opacity = gl.getUniformLocation(program, 'opacity')
    gl.uniform1i(gl.getUniformLocation(program, 'landing'), 5)
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE5)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    let width = 0, height = 0
    return {
      capture() {
        gl.activeTexture(gl.TEXTURE5)
        if (width !== gl.drawingBufferWidth || height !== gl.drawingBufferHeight) {
          width = gl.drawingBufferWidth
          height = gl.drawingBufferHeight
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, width, height, 0, gl.RGB, gl.UNSIGNED_BYTE, null)
        }
        gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, width, height)
      },
      mix(amount: number) {
        gl.useProgram(program)
        gl.uniform1f(opacity, amount)
        gl.disable(gl.DEPTH_TEST)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.enable(gl.DEPTH_TEST)
      },
      dispose() {
        gl.deleteTexture(texture)
        gl.deleteProgram(program)
      },
    }
  }
  let stairs: ReturnType<typeof stairBlend> | undefined
  const valley = link(fragment)
  gl.useProgram(valley.program)
  gl.uniform1i(gl.getUniformLocation(valley.program, 'shadowMap'), 1)
  const closeSampler = gl.getUniformLocation(valley.program, 'closeMap')
  const closeLight = gl.getUniformLocation(valley.program, 'closeLight')
  gl.uniform1i(gl.getUniformLocation(valley.program, 'surface'), 2)
  gl.uniform1i(gl.getUniformLocation(valley.program, 'brushes'), 3)
  const brushes = gl.createTexture()
  gl.activeTexture(gl.TEXTURE3)
  gl.bindTexture(gl.TEXTURE_2D, brushes)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, paintSize, paintSize, 0, gl.RGBA, gl.UNSIGNED_BYTE, groundPaint())
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.generateMipmap(gl.TEXTURE_2D)
  const noise = gl.createTexture()
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, noise)
  const grain = new Uint8Array(128 * 128)
  let seed = 42
  for (let i = 0; i < grain.length; i++) grain[i] = (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) >>> 24
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 128, 128, 0, gl.RED, gl.UNSIGNED_BYTE, grain)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.generateMipmap(gl.TEXTURE_2D)
  const surface = gl.createTexture()
  gl.activeTexture(gl.TEXTURE2)
  gl.bindTexture(gl.TEXTURE_2D, surface)
  const marks = region ? new Uint8Array(2) : bakeSurface()
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, region ? 1 : surfaceWidth, region ? 1 : surfaceHeight, 0, gl.RG, gl.UNSIGNED_BYTE, marks)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
  gl.generateMipmap(gl.TEXTURE_2D)
  function depthTarget(unit: number, size: number) {
    const frame = gl.createFramebuffer()
    const texture = gl.createTexture()
    function dispose() {
      gl.deleteTexture(texture)
      gl.deleteFramebuffer(frame)
    }
    if (!frame || !texture) {
      dispose()
      return null
    }
    gl.activeTexture(unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (!complete) {
      dispose()
      return null
    }
    return { frame, size, dispose }
  }
  const landscapeMap = depthTarget(gl.TEXTURE1, landscapeSize)
  if (!landscapeMap) throw Error('Depth buffer unavailable')
  // Undefined until needed. A failed allocation leaves this null so a
  // constrained device can keep flying without retrying every frame.
  let actorMap: ReturnType<typeof depthTarget> | undefined
  const stream = new LiveMesh()
  const terrain = gl.createBuffer(),
    actor = gl.createBuffer()
  const cells = region ? [] : landscape(marks).sort((a, b) => a.detail - b.detail || a.x - b.x || a.y - b.y)
  const data = new Float32Array(cells.reduce((n, b) => n + b.m.data.length, 0))
  let offset = 0
  const ranges = cells.map(({ detail, m, span }) => {
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity,
      lo = Infinity,
      hi = -Infinity
    for (let i = 0; i < m.data.length; i += 5) {
      left = Math.min(left, m.data[i])
      right = Math.max(right, m.data[i])
      top = Math.min(top, m.data[i + 1])
      bottom = Math.max(bottom, m.data[i + 1])
      lo = Math.min(lo, m.data[i + 2])
      hi = Math.max(hi, m.data[i + 2])
    }
    const start = offset / 5
    data.set(m.data, offset)
    offset += m.data.length
    return {
      x: (left + right) / 2,
      y: (top + bottom) / 2,
      z: (lo + hi) / 2,
      dx: (right - left) / 2,
      dy: (bottom - top) / 2,
      dz: (hi - lo) / 2,
      detail,
      span,
      start,
      end: offset / 5,
    }
  })
  const crossing = ranges.find((r) => r.span)
  gl.bindBuffer(gl.ARRAY_BUFFER, terrain)
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  const instances = gl.createBuffer()
  const species = Array.from({ length: 6 }, (_, i) => {
    const mesh = treeMesh(i % 3, i >= 3)
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.data), gl.STATIC_DRAW)
    return { buffer, count: mesh.data.length / 5 }
  })
  // Group trees by their 48 m patch once. Only upload a placement for
  // visible trees, then reuse that list in the shadow and colour passes.
  const groves = region && groveStream(region.grove)
  const patches = new Map<number, typeof trees>()
  for (const t of region ? [] : trees) {
    const key = Math.floor(t.x / 48) * 256 + Math.floor(t.y / 48)
    if (!patches.has(key)) patches.set(key, [])
    patches.get(key)!.push(t)
  }
  const groups = species.map(() => ({ length: 0, data: new Float32Array(1024) }))
  function gather(v: View) {
    const patch = groves?.(v)
    for (const g of groups) g.length = 0
    // At shallow elevation a high stand can project into the frame long
    // before its ground patch reaches the valley's visibility radius.
    const uphill = v.firstPerson ? 0 : (Math.max(0, 84 - 2 * v.centerZ) * v.cos) / v.sin
    const reach = Math.ceil((v.radius + uphill + 32) / 48)
    const i = Math.floor(v.centerX / 48),
      j = Math.floor(v.centerY / 48)
    for (let u = i - reach; u <= i + reach; u++)
      for (let a = j - reach; a <= j + reach; a++) {
        const grove = patch ? patch(u, a) : patches.get(u * 256 + a)
        if (!grove) continue
        for (const t of grove) {
          if (!inFrame(v, t.x, t.y, t.z + t.h * .5, 3 + t.h * .66)) continue
          // Change one crown at a time. Keep the same placement, yaw and
          // tint in all passes and in both levels of detail.
          const far = v.zoom * localScale(v, t.x, t.y, t.z) < 6.4 + 4.2 * (t.h % 1)
          const g = groups[t.kind + (far ? 3 : 0)]
          if (g.length === g.data.length) {
            const data = new Float32Array(g.length * 2)
            data.set(g.data)
            g.data = data
          }
          g.data[g.length++] = t.x
          g.data[g.length++] = t.y
          g.data[g.length++] = t.z
          g.data[g.length++] = t.h / 8
        }
      }
    gl.bindBuffer(gl.ARRAY_BUFFER, instances)
    gl.bufferData(gl.ARRAY_BUFFER, groups.reduce((n, g) => n + g.length, 0) * 4, gl.STREAM_DRAW)
    let offset = 0
    for (const g of groups)
      if (g.length) {
        gl.bufferSubData(gl.ARRAY_BUFFER, offset, g.data, 0, g.length)
        offset += g.length * 4
      }
  }
  for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i)
  gl.vertexAttrib4f(3, 0, 0, 0, 1)
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
  function blendSurface(first:number,count:number,opacity:number) {
    gl.colorMask(false, false, false, false)
    gl.drawArrays(gl.TRIANGLES, first, count)
    gl.colorMask(true, true, true, true)
    gl.depthFunc(gl.EQUAL)
    gl.blendColor(0, 0, 0, opacity)
    gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA)
    gl.drawArrays(gl.TRIANGLES, first, count)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.depthFunc(gl.LEQUAL)
  }
  // Test the same triangles against the final scene depth. A single
  // uncovered sample keeps the scene solid, even at the 4x pixel size.
  // Query results arrive asynchronously. Never wait for the GPU or
  // read a pixel back to the CPU. Keep the line out of the body test.
  const queries = Array.from({ length: 3 }, () => ({ query: gl.createQuery()!, time: 0 }))
  let pending = 0, head = 0, stale = 0, subject = ''
  let flight: Flight | undefined
  let fade = occlusionFade(), amount = 0
  function visibility(f: Flight, next: string) {
    if (f !== flight || next !== subject) {
      flight = f
      subject = next
      stale = pending
      fade = occlusionFade()
      amount = 0
    }
    while (pending && gl.getQueryParameter(queries[head].query, gl.QUERY_RESULT_AVAILABLE)) {
      const { query, time } = queries[head]
      if (stale) stale--
      else amount = fade(time, !gl.getQueryParameter(query, gl.QUERY_RESULT))
      pending--
      head = (head + 1) % queries.length
    }
    return amount
  }
  function testSubject(first: number, end: number, time: number) {
    if (end <= first || pending === queries.length) return
    gl.colorMask(false, false, false, false)
    gl.depthMask(false)
    gl.depthFunc(gl.EQUAL)
    const slot = queries[(head + pending++) % queries.length]
    slot.time = time
    gl.uniform1i(valley.visibilityProbe, 1)
    gl.beginQuery(gl.ANY_SAMPLES_PASSED, slot.query)
    gl.drawArrays(gl.TRIANGLES, first / 5, (end - first) / 5)
    gl.endQuery(gl.ANY_SAMPLES_PASSED)
    gl.uniform1i(valley.visibilityProbe, 0)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(true)
    gl.colorMask(true, true, true, true)
  }
  function bind(buffer: WebGLBuffer) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0)
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 12)
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 20, 16)
  }
  return {
    draw(f: Flight, v: View, wind = 0, reduced = false) {
      const mode = v.firstPerson || f.crash ? '' : f.pilot.mode
      const transparency = visibility(f, mode)
      const revealRoom = v.firstPerson ? 1 : f.rooms?.reveal?.(f, v, transparency) ?? f.rooms?.focus ?? 0
      const visible = tiles.visible(v, f.rooms?.showing)
      gather(v)
      const live = helicopter(f, wind, v, stream, gl.drawingBufferWidth / v.w)
      const opaque = stream.solidLength
      // See under the deck through the same two passes used for an
      // occupied roof. Leave the piers, their shade and vehicles solid.
      let reveal = 0
      if (transparency && crossing && f.pilot.mode === 'walking' && f.pilot.z < -1 && Math.abs(f.pilot.y - bridge.y) < 14) {
        const line = ((bridge.height + 0.72) * v.cos) / v.sin
        const d = Math.abs(f.pilot.x + v.s * line - bridge.x)
        const weight = Math.min(1, Math.max(0, (bridge.width * 0.5 + 1.55 - d) / 2.3))
        const immersion = Math.min(1, (-1 - f.pilot.z) / 0.65)
        reveal = 0.693 * weight * weight * (3 - 2 * weight) * immersion * transparency
      }
      // A parked aircraft is part of the roof reveal. Keep the walker,
      // their gear and their shadows on the occupied floor throughout.
      const rooftop = f.grounded && f.rooms?.showing?.onRoof(f.x, f.y, f.z)
      gl.bindBuffer(gl.ARRAY_BUFFER, actor)
      gl.bufferData(gl.ARRAY_BUFFER, live, gl.STREAM_DRAW)
      const lens = inverseFocal(v)
      const r = Math.ceil((v.shadowRadius + 17) / 4) * 4,
        step = (r * 2) / landscapeMap.size
      const x = Math.round(v.centerX / step) * step,
        y = Math.round(v.centerY / step) * step
      // Track the subject in light space, independent of the chase camera's
      // look-ahead. Snap both grids so a slow pan cannot move a parked shadow.
      const p = f.pilot
      const px = f.x + p.focus * (p.x - f.x)
      const py = f.y + p.focus * (p.y - f.y)
      const pz = f.z + p.focus * (p.z - f.z)
      const closeX = Math.round((px - sunX * pz) / closeStep) * closeStep
      const closeY = Math.round((py - sunY * pz) / closeStep) * closeStep
      const density = v.zoom * gl.drawingBufferWidth / v.w
      const strength = reduced ? 0 : ease((density - 8) / 6)
      // Keep the target through zoom changes. Reduced quality lasts until
      // restart, so give the memory back as well as skipping the extra pass.
      if (reduced && actorMap) {
        actorMap.dispose()
        actorMap = undefined
      }
      if (strength && actorMap === undefined) actorMap = depthTarget(gl.TEXTURE4, closeSize)
      // Test the projected cell boxes for all passes. At survey scale,
      // omit subpixel ground clutter.
      const detail = Math.min(4, Math.max(0, Math.floor(v.zoom - 6)))
      const c = Math.abs(v.c),
        s = Math.abs(v.s)
      const halfW = (v.w * 0.5) / v.zoom,
        halfH = (v.h * 0.52) / v.zoom
      const targets = strength && actorMap ? [landscapeMap, actorMap, null] : [landscapeMap, null]
      const landing = f.rooms?.showing?.landing
      const passes = landing ? targets.concat(targets) : targets
      for (const [index, target] of passes.entries()) {
        const upstairs = !!landing && index < targets.length
        const depth = target !== null
        const close = depth && target === actorMap
        const pass = depth ? shadow : valley
        const lightX = close ? closeX : x, lightY = close ? closeY : y
        const radius = close ? closeRadius : r
        gl.useProgram(pass.program)
        gl.bindFramebuffer(gl.FRAMEBUFFER, target?.frame ?? null)
        gl.viewport(0, 0, target?.size ?? gl.drawingBufferWidth, target?.size ?? gl.drawingBufferHeight)
        gl.clear(gl.DEPTH_BUFFER_BIT | (depth ? 0 : gl.COLOR_BUFFER_BIT))
        gl.uniform2f(pass.lightCenter, lightX, lightY)
        gl.uniform1f(pass.radius, radius)
        gl.uniform3f(pass.craft, f.x, f.y, f.z)
        gl.uniform1f(pass.downwash, f.rpm * f.rpm)
        gl.uniform1i(pass.displaced, f.parking.mask)
        gl.uniform1f(pass.clock, f.time)
        gl.uniform1f(pass.wind, wind)
        if (!depth) {
          if (v.firstPerson) {
            gl.useProgram(sky.program)
            gl.uniform2f(sky.elevation, v.sin, v.cos)
            gl.uniform2f(sky.azimuth, v.c, v.s)
            gl.uniform2f(sky.projection, (2 * v.zoom) / v.w, (-2 * v.zoom) / v.h)
            gl.drawArrays(gl.TRIANGLES, 0, 3)
            gl.useProgram(pass.program)
          }
          gl.uniform1i(closeSampler, actorMap ? 4 : 1)
          gl.uniform3f(closeLight, closeX, closeY, actorMap ? strength : 0)
          gl.uniform3f(pass.roadEye, p.x, p.y, f.region || v.firstPerson ? 0 : p.focus)
          gl.uniform1f(pass.swimLevel, p.bed || p.travel.mode === 'swim' || p.travel.hold?.fromWater ? p.travel.waterZ : -2)
          gl.uniform3f(pass.viewer, px, py, pz)
          gl.uniform1i(pass.aircraftStart, 0x7fffffff)
          gl.uniform3f(pass.center, v.centerX, v.centerY, v.centerZ)
          gl.uniform2f(pass.elevation, v.sin, v.cos)
          gl.uniform2f(pass.azimuth, v.c, v.s)
          gl.uniform1f(pass.lens, lens)
          // Keep depth ordering when perspective reaches zero overhead.
          gl.uniform1f(pass.depthScale, v.firstPerson ? 0.075 : lens * 0.18 + v.overhead / 1550)
          gl.uniform2f(pass.projection, (2 * v.zoom) / v.w, (-2 * v.zoom) / v.h)
        }
        for (const t of visible) {
          if (t.landing !== undefined && t.landing !== upstairs) continue
          // The horizon can extend kilometres past the shadow footprint.
          if (depth && (t.left - sunX * t.hi > lightX + radius + 1 || t.right - sunX * t.lo < lightX - radius - 1 ||
              t.top - sunY * t.lo > lightY + radius + 1 || t.bottom - sunY * t.hi < lightY - radius - 1)) continue
          bind(t.buffer)
          gl.drawArrays(gl.TRIANGLES, t.first ?? 0, t.count)
        }
        bind(terrain)
        let start = 0,
          end = 0
        for (const cell of ranges) {
          if (cell.detail && (depth || cell.detail > detail)) break
          const dx = cell.x - v.centerX,
            dy = cell.y - v.centerY,
            dz = cell.z - v.centerZ
          if (
            depth &&
            (Math.abs(cell.x - lightX - sunX * cell.z) > radius + cell.dx + Math.abs(sunX) * cell.dz + 1 ||
              Math.abs(cell.y - lightY - sunY * cell.z) > radius + cell.dy + Math.abs(sunY) * cell.dz + 1)
          )
            continue
          const extra = depth ? 2 + (v.cos + 0.025) * (cell.z + cell.dz) : 0
          const front = v.s * dx + v.c * dy
          const reach = s * cell.dx + c * cell.dy
          const span = 1 - lens * (front * v.cos + dz * v.sin)
          const halfDepth = reach * v.cos + cell.dz * Math.abs(v.sin)
          if (Math.abs(v.c * dx - v.s * dy) >
              halfW * (span + lens * halfDepth) + c * cell.dx + s * cell.dy +
              (depth ? 2 + 0.025 * (cell.z + cell.dz) : 0)) continue
          // Test the upper and lower planes separately. At a shallow angle the
          // far side of a tile is wider but also farther up the screen.
          const height = front * v.sin - dz * v.cos
          const top = halfH * (0.48 / 0.52)
          if (height + top * span + reach * Math.abs(v.sin - top * lens * v.cos)
              + cell.dz * Math.abs(v.cos + top * lens * v.sin) + extra < 0) continue
          if (height - halfH * span - reach * Math.abs(v.sin + halfH * lens * v.cos)
              - cell.dz * Math.abs(v.cos - halfH * lens * v.sin) > extra) continue
          if (reveal && !depth && cell === crossing) continue
          if (cell.start !== end) {
            if (end > start) gl.drawArrays(gl.TRIANGLES, start, end - start)
            start = cell.start
          }
          end = cell.end
        }
        if (end > start) gl.drawArrays(gl.TRIANGLES, start, end - start)
        gl.enableVertexAttribArray(3)
        gl.vertexAttribDivisor(3, 1)
        let offset = 0
        for (let i = 0; i < groups.length; i++) {
          const length = groups[i].length
          if (!length) continue
          const shape = species[i]
          bind(shape.buffer)
          gl.bindBuffer(gl.ARRAY_BUFFER, instances)
          gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 16, offset)
          gl.drawArraysInstanced(gl.TRIANGLES, 0, shape.count, length / 4)
          offset += length * 4
        }
        gl.disableVertexAttribArray(3)
        gl.vertexAttribDivisor(3, 0)
        bind(actor)
        if (!depth) {
          gl.enable(gl.BLEND)
          // Only the nearest submerged face should tint the water.
          // The tiny depth prepass is local to a wet pilot.
          if (!v.firstPerson && f.pilot.bed && stream.pilotEnd > stream.bodyStart) {
            gl.colorMask(false, false, false, false)
            gl.drawArrays(gl.TRIANGLES, stream.bodyStart / 5, (stream.pilotEnd - stream.bodyStart) / 5)
            gl.colorMask(true, true, true, true)
          }
        }
        const endSolid = rooftop ? stream.aircraftStart : depth ? stream.shadowLength : opaque
        // The moving entrance leaves belong only to the ground storey.
        const startSolid = upstairs ? stream.doorEnd : 0
        if (startSolid) gl.drawArrays(gl.TRIANGLES, 0, stream.doorStart / 5)
        if (!depth && v.firstPerson) {
          // Keep the pilot in the sun pass without drawing the inside of the helmet.
          gl.drawArrays(gl.TRIANGLES, startSolid / 5, (stream.bodyStart - startSolid) / 5)
          gl.drawArrays(gl.TRIANGLES, stream.pilotEnd / 5, (endSolid - stream.pilotEnd) / 5)
        } else gl.drawArrays(gl.TRIANGLES, startSolid / 5, (endSolid - startSolid) / 5)
        if (!depth && !rooftop && live.length > opaque) {
          gl.depthMask(false)
          gl.drawArrays(gl.TRIANGLES, opaque / 5, (live.length - opaque) / 5)
          gl.depthMask(true)
        }
        if (!depth && reveal && crossing) {
          bind(terrain)
          blendSurface(crossing.start, crossing.end - crossing.start, 1 - reveal)
          bind(actor)
        }
        if (!depth && tiles.exterior && revealRoom < 1) {
          // Fade just the occupied building. The depth prepass keeps the
          // roof, chimney, windows and inner walls from stacking opacity.
          const {buffer,first,count}=tiles.exterior
          bind(buffer)
          blendSurface(first, count, 1 - revealRoom)
          bind(actor)
          if (rooftop) blendSurface(stream.aircraftStart / 5, (opaque - stream.aircraftStart) / 5, 1 - revealRoom)
        }
        if (!depth && mode && !upstairs) {
          const driving = mode === 'driving'
          const flying = mode === 'seated'
          const first = driving ? stream.truckStart : flying ? stream.aircraftStart : stream.bodyStart
          const end = driving ? stream.truckEnd : flying ? stream.shadowLength : stream.pilotEnd
          testSubject(first, end, f.time)
          if (transparency && first < end && !reveal && !revealRoom) {
            // Keep the foreground intact and show just the missing subject.
            gl.clear(gl.DEPTH_BUFFER_BIT)
            gl.uniform1i(pass.aircraftStart, first / 5)
            blendSurface(first / 5, (end - first) / 5, 0.64 * transparency)
          }
        }
        if (!depth && landing) {
          stairs ??= stairBlend()
          if (upstairs) stairs.capture()
          else stairs.mix(landing.opacity)
        }
        gl.disable(gl.BLEND)
      }
    },
    dispose() {
      for (const { query } of queries) gl.deleteQuery(query)
      landscapeMap.dispose()
      actorMap?.dispose()
      gl.deleteTexture(brushes)
      gl.deleteTexture(noise)
      gl.deleteTexture(surface)
      gl.deleteBuffer(actor)
      gl.deleteBuffer(instances)
      for (const s of species) gl.deleteBuffer(s.buffer)
      tiles.dispose()
      stairs?.dispose()
      gl.deleteBuffer(terrain)
      gl.deleteProgram(sky.program)
      gl.deleteProgram(valley.program)
      gl.deleteProgram(shadow.program)
    },
  }
}
