import { foreground, staticParts, subject, type Part } from './foreground.ts'
import { clearOverhangs } from './cliffRoutes.ts'
import { flightNear, inverseFocal, inFrame, localScale, objectFades, ridgeView, walkingCover } from './visibility.ts'
import { ease } from './gait.ts'
import { shadowLimit, shadowMaps } from './shadowMaps'
import { waterShader } from './waterShader'
import { dirtDetail, groundShader } from './groundShader'
import { groundPaint, paintSize } from './groundPaint'
import { roadShader } from './wattle/roadShader'
import { tileStream } from './tileStream'
import { groveStream } from './groveStream'
import type { Region, Tree } from './region'
import { bakeSurface, surfaceHeight, surfaceOrigin, surfaceWidth } from './surface'
import { tunnel } from './blackwood'
import { terrainHeight, trees } from './valley'
import { LiveMesh, helicopter, landscape, treeMesh } from './geometry'
import { goalPainter, type Goal } from './goals'
import { missionFocus, outlineBounds, outlineFragment } from './goalOutline'
import { lakeBuildings } from './lakeBuildings'
import { roomBackdrop } from './buildings/rooms'
import { drawSortingFloor } from './millScene'
import { bedsideLamp, moonBuildings, moonLamps, moonSky, moonShade, roomLight } from './moonlight'
import { sunlightLost } from './daybook'
import { movingLights, headlights, lightLevel, lightUniforms } from './lights'
import type { Flight } from './flight'
import type { View } from './view'

// Ten metres across the player, with the outer metre reserved for blending.
const closeRadius = 5
const light = `
#ifdef LARGE_REGION
const float sunDepth = 660.;
#else
const float sunDepth = 220.;
#endif
#ifdef FULL_MOON
uniform vec2 sunSlope;
#else
const vec2 sunSlope = vec2(.022,-.009);
#endif
vec3 sun(vec3 p){
  return vec3((p.xy-lightCenter-p.z*sunSlope)/radius,-p.z/sunDepth);
}`
const orientation = `
uniform vec2 azimuth;
uniform float lens;
uniform vec3 center;
uniform float ridgeExit;
// -1 holds back the near bank, +1 draws that bank alone.
uniform highp int bankPass;
#ifndef LARGE_REGION
bool insideRock(){
  return roadEye.z>0. && abs(roadEye.x-${tunnel.x}.)<12. &&
    roadEye.y>${tunnel.mouth-90}. && viewer.z<5. && azimuth.x>-.98;
}
float tunnelSlice(){
  // Stay inside the lining even when the camera orbits beside the cab.
  float outside=max(0.,${tunnel.mouth}.-roadEye.y);
  float side=sign(azimuth.y)*(roadEye.x-${tunnel.x}.);
  float wall=max(.35,2.5-side)/max(.01,abs(azimuth.y));
  float end=max(.25, ${tunnel.end}.-roadEye.y-.12)/max(.01,azimuth.x);
  // The canopy, sign and coping project in front of the portal. Keep
  // the slice in front of them until even the wide lens has cleared.
  return min(min(outside+max(-1.,6.-outside*.58),end),wall*mix(1.,.25,smoothstep(.1,.65,abs(azimuth.y))));
}
#endif
vec2 cameraPlane(vec2 p){
  return mat2(azimuth.x,azimuth.y,-azimuth.y,azimuth.x)*p;
}
// Use the same cut through the foreground for the ground and its contents.
// invW is the projected scale at the surface, or at the foot of a tree.
float ridgeOpacity(vec3 p,float invW,float cover){
  float behind=dot(p.xy,azimuth.yx);
  float rise=(p.z+flightView.y)*elevation.y-behind*elevation.x*.41;
  float cut=smoothstep(6.,8.,behind)*smoothstep(-.7,1.3,rise);
  // Include the lower lip of a bank at shallow angles, then clear the
  // last layer entirely when it is right against the lens.
  float low=smoothstep(6.,10.,behind)*smoothstep(-3.5,-1.,rise);
  float nearBank=smoothstep(1.4,2.4,invW)*shallow*smoothstep(6.,12.,behind)*smoothstep(.2,3.,rise);
  float under=ridgeExit>0.?smoothstep(ridgeExit,ridgeExit+3.,behind)*smoothstep(-3.5,-1.,rise):0.;
  return (1.-.75*cover*mix(cut,low,shallow))*(1.-cover*nearBank)*(1.-under);
}
`
// Even looking down, the upper corners can see beyond the last ridge.
// Every downward ray has the same sky colour. Clear to that colour and
// only run the sky shader when the top of the frame reaches the horizon.
const horizon = [0.79, 0.846, 0.84] as const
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
const skyColor = `
#ifdef FULL_MOON
uniform float dusk;
${moonSky}
#endif
vec3 skyColor(vec3 dir){
  vec3 sky=mix(vec3(${horizon.join(',')}),vec3(.22,.54,.82),sqrt(max(0.,dir.z)));
  float light=max(0.,dot(dir,normalize(vec3(.022,-.009,1.))));
  sky+=vec3(.38,.29,.15)*pow(light,18.)+vec3(.72,.63,.4)*smoothstep(.9993,.9995,light);
  #ifdef FULL_MOON
  if(dusk>0.){
    sky=mix(sky,moonColor(dir),dusk);
    sky+=vec3(.25,.062,.012)*4.*dusk*(1.-dusk);
  }
  #endif
  return sky;
}
`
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
layout(location=4) in vec2 treeCover;

uniform vec4 roadEye;
uniform vec3 viewer;
uniform float shallow;
uniform vec4 flightView;
uniform float swimLevel;
uniform vec2 projection,lightCenter,elevation;
uniform float depthScale;
uniform float radius;
uniform bool depth;
uniform float clock,wind;
uniform vec3 craft;
uniform float downwash;
out vec3 vapor;
out vec3 world;
out vec3 color;
flat out int material;
flat out float treeOpacity;
${orientation}
${light}
void main(){
  // A scale of one is a real eight-metre tree. Non-instanced draws use zero.
  bool tree=instance.w>0.;
  vec3 local=tree?position*instance.w:position;
  float variation=fract(dot(instance.xy,vec2(.2163,.5791)));
  if(tree){
    float angle=variation*6.283185;
    local.xy=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*local.xy;
  }
  world=local+instance.xyz;
  // High bits carry pose/particle data for the animated materials.
  material=(kind>=19. && kind<=21.)?int(kind):int(kind)&15;
  #ifdef LARGE_REGION
  if(kind>=22. && kind<26.)material=int(kind);
  #endif
  int finish=int(kind);
  if(finish==26 || finish==27 || finish==28 || finish==30 || finish==31)material=finish;
  #ifndef LARGE_REGION
  if(kind==29.){
    if(depth || !insideRock()){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    material=finish;
    world.xy=roadEye.xy+azimuth.yx*tunnelSlice()+vec2(azimuth.x,-azimuth.y)*(position.x-${tunnel.x}.)*70.;
    world.z=(position.z-1.)*56.;
  }
  #endif
  vapor=vec3(float((int(kind)>>4)&1)*2.-1.,float((int(kind)>>5)&1)*2.-1.,fract(kind));
  if(kind==40. || kind==41.)vapor.z=-1.;
  // Bend only the flexible part of foliage. All passes share the
  // displacement so nearby crowns keep their shadows in the downwash.
  if(material==10 || (material==4 && tree)){
    vec2 offset=world.xy-craft.xy;
    float h=material==10?4.*fract(kind):max(0.,position.z-2.)*.13;
    float gust=sin(clock*1.6+world.x*.39+world.y*.28);
    float wash=downwash*(1.-smoothstep(3.,12.,length(offset)))*(1.-smoothstep(4.,16.,abs(world.z-craft.z)));
    world.xy+=h*h*(vec2(.055+.038*wind,.045)*gust+wash*offset*.065);
  }
  int rgb=int(paint);
  color=vec3(rgb>>16,(rgb>>8)&255,rgb&255)/255.;
  if(tree)color*=mix(vec3(.76,.89,.99),vec3(1.21,1.1,.87),variation);
  if(bankPass>0 && material!=11){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  vec3 d=world-center;
  vec2 plane=cameraPlane(d.xy);
  // Refract just the swimmer into the top of the water. Retain the
  // original body for lighting, depth order and both shadow passes.
  if(!depth && material==26 && swimLevel>-100. && distance(world.xy,roadEye.xy)<1.65){
    vapor.z=swimLevel-world.z;
    float under=max(0.,vapor.z+.014);
    d.z+=.988*under;
    plane.y+=.57*under*elevation.y/max(.55,elevation.x);
  }
  vec3 cam=vec3(plane.x,plane.y*elevation.x-d.z*elevation.y,-plane.y*elevation.y-d.z*elevation.x);
  // A swimmer's boots are below the bed. Keep the shore and its paint
  // together at the waterline, so the bank cannot cover their head.
  bool shore=material==11 || material==1 || material==20 || material==9;
  if(!depth && roadEye.w==1. && swimLevel>-100. && shore && lens<1.){
    float rear=dot(world.xy-viewer.xy,azimuth.yx);
    float rise=(world.z-swimLevel-.06)*elevation.y-rear*.75*elevation.x;
    cam.y+=max(0.,rise)*smoothstep(.05,1.45,rear);
  }
  // A ground-level view otherwise sees peaks hundreds of
  // metres behind the driver. Keep the foreground terrain continuous,
  // bounding its projected rise beyond the rear of the truck. Leave the
  // world positions, lighting, shadow map and road ahead untouched.
  if(!depth && roadEye.w!=1. && roadEye.z>0. && (material==11 || tree) &&
     !(viewer.y>600. && viewer.z<5. && world.y>=640. && abs(world.x-${tunnel.x}.)<40.)){
    // Use the root for instanced trees so the whole crown moves together.
    vec3 base=tree?instance.xyz:world;
    float behind=dot(base.xy-roadEye.xy,azimuth.yx);
    // Reference the truck bed, not the raised aim point of the wide lens.
    float limit=roadEye.w==2. ? viewer.z+.5 : center.z+1.5;
    float rise=(base.z-limit)*elevation.y;
    float excess=max(0.,rise-behind*.17*elevation.x);
    cam.y+=excess*smoothstep(0.,7.,behind)*roadEye.z;
  }
  // Keep each trunk and crown together, even across a cut through its roots.
  treeOpacity=-1.;
  if(!depth && tree){
    vec3 dRoot=instance.xyz-center;
    float rootW=1.-lens*(dot(dRoot.xy,azimuth.yx)*elevation.y+dRoot.z*elevation.x);
    if(treeCover.y>0.){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    if(flightView.y>0.){
      vec3 root=instance.xyz-craft;
      treeOpacity=min(1.-treeCover.x,ridgeOpacity(root,1./max(.001,rootW),flightView.x));
    }
  }
  // Fill uncovered samples with terrain only. Replaying props here would
  // put an opaque copy behind the faded one.
  if(!depth && flightView.x<0. && material!=11 && material!=14 && material!=1 && material!=2 && material!=20){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  if(!depth && flightView.x<0. && (material==11 || material==14)){
    float approach=-lens*cam.z;
    float edge=.25*max(.31,1.-approach)/lens;
    float rear=dot(world.xy-craft.xy,azimuth.yx);
    float back=max(0.,rear-11.);
    float bottom=smoothstep(7.,14.,rear)*(max(0.,world.z-craft.z+1.)+.014*back*back);
    cam.y+=mix(smoothstep(.38,.66,approach)*max(0.,edge-cam.y),bottom,shallow);
    cam.z=max(cam.z,-.69/lens);
  }
  // Preserve parallel sunlight. The camera instead divides by distance
  // from the eye, with the optical centre just above mid-screen.
  float w=1.+cam.z*lens;
  gl_Position=depth?vec4(sun(world),1.):vec4(cam.xy*projection+vec2(0.,.04*w),cam.z*depthScale,w);
}`
const fragment = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform sampler2DShadow shadowMap, closeMap;
uniform int visibilityProbe;
uniform vec4 pilotAxis;
uniform float pilotRadius;
uniform sampler2D behindObject;
uniform float foregroundFade;
uniform bool scenery;
uniform float swimLevel;
uniform vec3 closeLight;
uniform sampler2D grain,surface,brushes;
#ifdef FULL_MOON
uniform sampler2D lamps;
uniform vec4 litRoom;
uniform vec4 alarmLamp;
#endif
${lightUniforms}
uniform vec2 lightCenter,elevation;
uniform float radius,clock;
uniform vec3 craft;
uniform float downwash;
uniform vec3 viewer;
uniform vec4 flightView;
uniform vec4 roadEye;
in vec3 world;
in vec3 color;
in vec3 vapor;
flat in int material;
flat in float treeOpacity;
uniform float shallow;
out vec4 pixel;
${orientation}
${light}
${skyColor}
float noise(vec2 p){return texture(grain,p/128.).r-.5;}
${dirtDetail}
void shade(){
  // The screen Y flip makes the upper side of the terrain clockwise.
  if(material==11 && gl_FrontFacing)discard;
  if(bankPass!=0 && material==11){
    float rear=dot(world.xy-viewer.xy,azimuth.yx);
    bool bank=rear>0. && world.z>viewer.z+.04;
    if(bank!=(bankPass>0))discard;
  }
  if(visibilityProbe!=0){
    // An edge-on triangle can extrapolate metres past its surface at
    // a single MSAA sample, even through a solid roof. Count only
    // stable, above-water hits on the torso and head or vehicle body.
    vec3 span=fwidth(world);
    if(dot(span,span)>16. || (material==26 && vapor.z>.025))discard;
    if(visibilityProbe==1){
      // A single MSAA sample on the rim of a helmet or shoulder is
      // enough to pass ANY_SAMPLES_PASSED. Require a line of sight to
      // the solid core of the posed head or torso, even on the ropes.
      vec2 d=gl_FragCoord.xy-pilotAxis.xy, axis=pilotAxis.zw-pilotAxis.xy;
      float t=clamp(dot(d,axis)/max(dot(axis,axis),.001),0.,1.);
      if(length(d-axis*t)>pilotRadius || (swimLevel>-100. && vapor.z>-.055))discard;
    }else{
      // Use the centre of the projected cab. A bumper, skid, blade or
      // tail visible around the corner cannot tell us where to steer.
      bool pickup=visibilityProbe==2;
      vec3 p=world-(pickup?viewer:craft);
      vec2 plane=cameraPlane(p.xy);
      // Leave a low roof solid while the top of the cabin is visible.
      // A sliver down one side of the windscreen is less useful.
      float up=(p.z-(pickup?1.1:1.7))*elevation.y-plane.y*elevation.x;
      if(abs(plane.x)>(pickup?.42:.34) || abs(up)>(pickup?.34:.41))discard;
    }
    pixel=vec4(0.);
    return;
  }
  #ifndef LARGE_REGION
  // Slice through solid rock behind the cab, leaving the road, lining
  // and lamps on the far side intact. Never alter the shadow pass.
  if(insideRock() && world.y>=${tunnel.mouth-2}.){
    if(material==29){
      if(world.y<${tunnel.mouth}.-1.13)discard;
      // As the viewer reaches the portal, let the whole arch leave
      // the frame even when the chase camera is pulled far back.
      float outBy=max(0.,${tunnel.mouth-12}.-roadEye.y);
      float radius=2.91+.047*outBy*outBy;
      vec2 section=vec2(world.x-${tunnel.x}.,max(0.,world.z-3.6));
      if(world.z>=0. && world.y<=${tunnel.end}. && dot(section,section)<radius*radius)discard;
      pixel=vec4(color,1.);
      return;
    }
    if((material==1 || material==11 || material==8 || material==28 || material==4) &&
       dot(world.xy-roadEye.xy,azimuth.yx)>tunnelSlice()-.15)discard;
  }
  if(material==29)discard;
  #endif
  float opacity=1.;
  if(scenery && flightView.y>0. && material!=2 && material!=14){
    vec3 p=world-craft;
    opacity=treeOpacity>=0.?treeOpacity:ridgeOpacity(p,gl_FragCoord.w,flightView.x);
    if(opacity<=0.)discard;
    #ifdef SINGLE_SAMPLE
    if(opacity<.5 && mod(floor(gl_FragCoord.x)+2.*floor(gl_FragCoord.y),4.)>0.)discard;
    #endif
  }
  if(material==28){
    pixel=vec4(color,opacity);
    return;
  }
  if(material==13){
    float mask=max(0.,1.-dot(vapor.xy,vapor.xy));
    #ifdef FULL_MOON
    pixel=vec4(color*mix(vec3(1.),vec3(.37,.49,.67),dusk),mask*mask*vapor.z*(1.-.25*dusk));
    #else
    pixel=vec4(color,mask*mask*vapor.z);
    #endif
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
  float size=float(textureSize(shadowMap,0).x);
  float landscapeBias=.00019+(.0004+radius*.000006)*(1.-direct);
  if(material==11)landscapeBias+=radius*.000009;
  bool prop=material==0 || material==3;
  // The backing slope and the climbing ledges meet on the same cliff.
  // At grazing angles a single shadow texel stretches down the wall.
  bool cliff=material==11 && direct<.45;
  bool rockSide=material==14 || cliff;
  float spread=cliff?.5*(1.-smoothstep(.24,.45,direct)):.5;
  bool solid=material==8 || rockSide;
  if(prop || material==4 || solid || material==11 || material==12 || material==20){
    // The bilinear comparison can reach one texel uphill on both axes.
    // Only terrain needs the extra range for near-vertical cliffs.
    float rise=abs(n.x)+abs(n.y);
    if(rockSide)rise*=1.+spread;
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
    // Taper the four sample offsets back to a single lookup on gentler slopes.
    vec3 d=vec3(spread,-spread,0.)/size;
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
  vec3 paint=c;
  #ifdef FULL_MOON
  if(dusk<1.){
  #endif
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
  #ifdef FULL_MOON
  }
  if(dusk>0.){
    vec3 day=c;
    c=paint;
    ${moonShade}
    float lamp=(material==8 || material==9) && vapor.z!=0. ? smoothstep(.32,.64,dusk) : dusk;
    c=mix(day,c,lamp);
    c*=vec3(1.)+vec3(.25,-.065,-.19)*4.*dusk*(1.-dusk);
  }
  #endif
  ${headlights}
  // Lit paint with a slow emissive pulse. Keep some of the underlying
  // surface and shadow visible even at the brightest point.
  float alpha=material==7?vapor.z:material==6?.44+vapor.z:1.;
  if(material==30 || material==31){
    float pulse=.5+.5*cos(clock*3.141593);
    if(material==30){
      float wear=noise(uv*5.2)+.45*noise(uv*2.3);
      c=mix(c,color,.29+.38*pulse);
      c*=.83+.22*pulse+.09*wear;
      alpha=vapor.z*(.73+.24*pulse-.24*smoothstep(.29,.5,wear));
    }else{
      c=color*(.82+.27*pulse);
      alpha=vapor.z*(.75+.25*pulse);
    }
  }
  float eyeRange=flightView.w;
  if(flightView.z>0. && length(eye)>eyeRange*.5){
    vec3 ray=normalize((world-center)*lens-vec3(azimuth.yx*elevation.y,elevation.x));
    c=mix(c,skyColor(ray),flightView.z*smoothstep(eyeRange*.5,eyeRange,length(eye)));
  }
  #ifndef LARGE_REGION
  // Head into darkness before crossing the off-map traffic boundary.
  if(world.y>${tunnel.mouth}. && abs(world.x-${tunnel.x}.)<3.1 && world.z<6.61){
    float shade=smoothstep(${tunnel.mouth}.,${tunnel.end}.,world.y);
    // Preserve the player's silhouette in the last pool of light.
    if(roadEye.z>0.)shade*=mix(.45,1.,smoothstep(1.8,5.,distance(viewer,world)));
    c=mix(c,vec3(.018,.037,.052),shade);
  }
  #endif
  pixel=vec4(c,alpha*opacity);
}
void main(){
  shade();
  if(foregroundFade>0.){
    float fade=foregroundFade;
    if(bankPass>0){
      vec2 plane=cameraPlane(world.xy-viewer.xy);
      fade*=smoothstep(0.,.65,plane.y)*smoothstep(.04,.5,world.z-viewer.z)
        *(1.-smoothstep(1.35,3.4,abs(plane.x)*gl_FragCoord.w));
    }
    pixel.rgb=mix(pixel.rgb,texelFetch(behindObject,ivec2(gl_FragCoord.xy),0).rgb,fade);
  }
}`

export function createRenderer(gl: WebGL2RenderingContext, region?: Region, lighting: boolean | 'cycle' = false) {
  const night = !!lighting && !region
  const tiles = tileStream(gl, region ?? (night ? moonBuildings : lakeBuildings))
  // Use one direction for shading, shadow projection and cell bounds.
  let sunX = 0.022, sunY = -0.009
  const defines = (night ? '\n#define FULL_MOON' : '') +
    (region ? '\n#define LARGE_REGION' : '') +
    (gl.getParameter(gl.SAMPLES) > 1 ? '' : '\n#define SINGLE_SAMPLE')
  const ridgeHeight = region?.terrainHeight ?? terrainHeight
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
      sunSlope: u('sunSlope'),
      dusk: u('dusk'),
      projection: u('projection'),
      lens: u('lens'),
      depthScale: u('depthScale'),
      roadEye: u('roadEye'),
      flightView: u('flightView'),
      ridgeExit: u('ridgeExit'),
      scenery: u('scenery'),
      shallow: u('shallow'),
      swimLevel: u('swimLevel'),
      elevation: u('elevation'),
      azimuth: u('azimuth'),
      center: u('center'),
      clock: u('clock'),
      wind: u('wind'),
      craft: u('craft'),
      downwash: u('downwash'),
      viewer: u('viewer'),
      depth: u('depth'),
      visibilityProbe: u('visibilityProbe'),
      pilotAxis: u('pilotAxis'),
      pilotRadius: u('pilotRadius'),
    }
  }
  const shadow = link('#version 300 es\nflat in highp int material;void main(){if(material==7||material==13)discard;}')
  gl.uniform1i(shadow.depth, 1)
  const sky = link(skyFragment, skyVertex)
  const screenTriangle = `#version 300 es
void main(){
  gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
}`
  // Mix the two finished views once, without stacking opacity through
  // layers of walls and furniture. Only allocate a copy when needed.
  function sceneBlend() {
    const { program } = link(`#version 300 es
precision highp float;
uniform sampler2D landing;
uniform float opacity;
out vec4 pixel;
void main(){
  pixel=vec4(texelFetch(landing,ivec2(gl_FragCoord.xy),0).rgb,opacity);
}`, screenTriangle)
    const opacity = gl.getUniformLocation(program, 'opacity')
    gl.uniform1i(gl.getUniformLocation(program, 'landing'), 5)
    function snapshot() {
      const texture = gl.createTexture()
      gl.activeTexture(gl.TEXTURE5)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      return { texture, width: 0, height: 0 }
    }
    // Both views of a doorway can contain faded scenery. Keep the first
    // view intact while resolving foreground objects in the second.
    const scene = snapshot()
    let background: ReturnType<typeof snapshot> | undefined
    return {
      capture(foreground = false) {
        const target = foreground ? (background ??= snapshot()) : scene
        gl.activeTexture(gl.TEXTURE5)
        gl.bindTexture(gl.TEXTURE_2D, target.texture)
        if (target.width !== gl.drawingBufferWidth || target.height !== gl.drawingBufferHeight) {
          target.width = gl.drawingBufferWidth
          target.height = gl.drawingBufferHeight
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, target.width, target.height, 0, gl.RGB, gl.UNSIGNED_BYTE, null)
        }
        gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, target.width, target.height)
      },
      mix(amount: number) {
        gl.useProgram(program)
        gl.activeTexture(gl.TEXTURE5)
        gl.bindTexture(gl.TEXTURE_2D, scene.texture)
        gl.uniform1f(opacity, amount)
        gl.disable(gl.DEPTH_TEST)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.enable(gl.DEPTH_TEST)
      },
      dispose() {
        gl.deleteTexture(scene.texture)
        if (background) gl.deleteTexture(background.texture)
        gl.deleteProgram(program)
      },
    }
  }
  let blend: ReturnType<typeof sceneBlend> | undefined
  const valley = link(fragment)
  gl.useProgram(valley.program)
  const foregroundFade = gl.getUniformLocation(valley.program, 'foregroundFade')
  const bankPass = gl.getUniformLocation(valley.program, 'bankPass')
  const behindObject = gl.getUniformLocation(valley.program, 'behindObject')
  gl.uniform1i(gl.getUniformLocation(valley.program, 'shadowMap'), 1)
  const closeSampler = gl.getUniformLocation(valley.program, 'closeMap')
  const closeLight = gl.getUniformLocation(valley.program, 'closeLight')
  gl.uniform1i(gl.getUniformLocation(valley.program, 'surface'), 2)
  gl.uniform1i(gl.getUniformLocation(valley.program, 'brushes'), 3)
  const lamps = night ? gl.createTexture() : null
  const litRoom = night ? gl.getUniformLocation(valley.program, 'litRoom') : null
  const alarmLamp = night ? gl.getUniformLocation(valley.program, 'alarmLamp') : null
  const lightRig = movingLights()
  const lightCount = gl.getUniformLocation(valley.program, 'lightCount')
  const emitters = gl.getUniformLocation(valley.program, 'emitters[0]')
  const directions = gl.getUniformLocation(valley.program, 'directions[0]')
  if (lamps) {
    gl.uniform1i(gl.getUniformLocation(valley.program, 'lamps'), 6)
    gl.activeTexture(gl.TEXTURE6)
    gl.bindTexture(gl.TEXTURE_2D, lamps)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, surfaceWidth, surfaceHeight, 0, gl.RED, gl.UNSIGNED_BYTE, moonLamps())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.generateMipmap(gl.TEXTURE_2D)
  }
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
  function depthTarget(unit: number, size: number, comparison = true) {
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
    const previous = gl.getParameter(gl.TEXTURE_BINDING_2D)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, comparison ? gl.LINEAR : gl.NEAREST)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
    if (comparison) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (!complete) {
      gl.bindTexture(gl.TEXTURE_2D, previous)
      dispose()
      return null
    }
    return { frame, texture, size, dispose }
  }
  const mapsForSun = shadowMaps(shadowLimit(gl),
    (size, close) => depthTarget(close ? gl.TEXTURE4 : gl.TEXTURE1, size),
    map => {
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, map.texture)
    })
  const stream = new LiveMesh()
  const paintGoal = goalPainter()
  const focusOn = missionFocus()
  let mask: ReturnType<typeof depthTarget> | undefined
  function outlineProgram() {
    const pass = link(outlineFragment, screenTriangle)
    const u = (name: string) => gl.getUniformLocation(pass.program, name)
    gl.uniform1i(u('silhouette'), 7)
    return { ...pass, bounds: u('bounds'), opacity: u('opacity'), stroke: u('stroke'), tint: u('tint') }
  }
  let outline: ReturnType<typeof outlineProgram> | undefined
  function drawOutline(data: ArrayLike<number>, start: number, end: number, v: View, time: number, focus: NonNullable<ReturnType<typeof focusOn>>) {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight
    const box = outlineBounds(data, start, end, v, w, h)
    if (!box || mask === null) return
    const { left, bottom, width, height } = box
    const size = Math.max(width, height)
    if (!mask || mask.size < size) {
      mask?.dispose()
      mask = depthTarget(gl.TEXTURE7, 2 ** Math.ceil(Math.log2(Math.max(128, size))), false)
      if (!mask) return
    }
    // Replay just this range in the same camera. An integer viewport
    // shift preserves pixel centres without a copy of the scene.
    gl.bindFramebuffer(gl.FRAMEBUFFER, mask.frame)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(0, 0, width, height)
    gl.viewport(-left, -bottom, w, h)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, start / 5, (end - start) / 5)
    gl.disable(gl.SCISSOR_TEST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(left, bottom, width, height)
    const edge = outline ??= outlineProgram()
    gl.useProgram(edge.program)
    gl.uniform4i(edge.bounds, left, bottom, width, height)
    gl.uniform1i(edge.stroke, h < 310 ? 1 : 2)
    gl.uniform1f(edge.clock, time)
    gl.uniform1f(edge.opacity, focus.opacity)
    if (focus.slot === 'B') gl.uniform3f(edge.tint, 1, .7, .42)
    else gl.uniform3f(edge.tint, .24, 1, .9)
    gl.depthMask(false)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.depthMask(true)
    gl.viewport(0, 0, w, h)
    gl.useProgram(valley.program)
  }
  const terrain = gl.createBuffer(),
    actor = gl.createBuffer()
  const cells = region ? [] : landscape(marks).sort((a, b) => a.detail - b.detail || a.x - b.x || a.y - b.y)
  const data = new Float32Array(cells.reduce((n, b) => n + b.m.data.length, 0))
  let offset = 0
  const ranges = cells.map(({ detail, m }) => {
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
      parts: staticParts(m, start),
      start,
      end: offset / 5,
    }
  })
  const blockers = foreground()
  const fades = objectFades()
  const terrainParts = ranges.flatMap(r => r.parts)
  const cliffs = terrainParts.filter(part => part.cliff)
  gl.bindBuffer(gl.ARRAY_BUFFER, terrain)
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  const instances = gl.createBuffer()
  const species = Array.from({ length: 6 }, (_, i) => {
    const mesh = new Float32Array(treeMesh(i % 3, i >= 3).data)
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW)
    return { buffer, mesh, count: mesh.length / 5 }
  })
  // Group trees by their 48 m patch once. Upload each placement once.
  const groves = region && groveStream(region.grove)
  const patches = new Map<number, typeof trees>()
  for (const t of region ? [] : trees) {
    const key = Math.floor(t.x / 48) * 256 + Math.floor(t.y / 48)
    if (!patches.has(key)) patches.set(key, [])
    patches.get(key)!.push(t)
  }
  const stride = 6 // root xyz, scale, bank cover, foreground selection
  type FadedRange = { buffer: WebGLBuffer; first: number; count: number; opacity: number }
  const deferred: (FadedRange & { tree?: Tree })[] = []
  const overlays: (FadedRange & { weight: number })[] = []
  const candidates: Tree[] = []
  const groups = species.map(() => ({ length: 0, shadows: 0, close: 0, data: new Float32Array(256 * stride) }))
  function gather(f: Flight, v: View, x: number, y: number, radius: number, closeX: number, closeY: number, ridge: number) {
    const lens = inverseFocal(v)
    const patch = groves?.(v)
    candidates.length = 0
    for (const g of groups) g.length = g.shadows = g.close = 0
    // At shallow elevation a high stand can project into the frame long
    // before its ground patch reaches the valley's visibility radius.
    const uphill = v.skyBlend ? 0 : (Math.max(0, 84 - 2 * v.centerZ) * v.cos) / v.sin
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
          const kind = t.kind + (far ? 3 : 0)
          const g = groups[kind]
          if (g.length === g.data.length) {
            const data = new Float32Array(g.length * 2)
            data.set(g.data)
            g.data = data
          }
          // A shallow view can include thousands of trees beyond both
          // shadow maps. Pack contact, landscape and colour-only instances
          // in that order so each pass can draw a prefix of the same buffer.
          const u = t.x - sunX * t.z, b = t.y - sunY * t.z
          const margin = 1 + t.h * 0.6
          const close = Math.abs(u - closeX) <= closeRadius + margin && Math.abs(b - closeY) <= closeRadius + margin
          let at = g.length
          if (close || (Math.abs(u - x) <= radius + margin && Math.abs(b - y) <= radius + margin)) {
            if (at !== g.shadows) g.data.copyWithin(at, g.shadows, g.shadows + stride)
            at = g.shadows
            g.shadows += stride
            if (close) {
              if (at !== g.close) g.data.copyWithin(at, g.close, g.close + stride)
              at = g.close
              g.close += stride
            }
          }
          g.data[at] = t.x
          g.data[at + 1] = t.y
          g.data[at + 2] = t.z
          g.data[at + 3] = t.h / 8
          // The upper face of a steep bank can turn away from the eye even
          // beside the aircraft, outside the foreground cut. Probe the ray
          // from the root toward the eye. Fade only nearby trees on that
          // hidden face, keeping distant silhouettes and both shadow maps.
          let cover = 0
          if (ridge && t.z > 0) {
            const front = lens * ((t.x - v.centerX) * v.s + (t.y - v.centerY) * v.c)
            if (front > -0.5) {
              const dx = (v.centerX - t.x) * lens + v.s * v.cos
              const dy = (v.centerY - t.y) * lens + v.c * v.cos
              const dz = (v.centerZ - t.z) * lens + v.sin
              const rise = ridgeHeight(t.x + dx, t.y + dy) - t.z - dz
              cover = ridge * ease(rise * 8) * ease(2 + 4 * front)
            }
          }
          g.data[at + 4] = cover
          // Carry a one-based index through the shadow ordering above.
          // Wait until the whole forest is tested before selecting trees.
          const hit = blockers.tree(t, species[kind].mesh, v, f)
          g.data[at + 5] = hit || fades.active.has(t) ? candidates.push(t) : 0
          g.length += stride
        }
      }
  }
  function uploadGroves() {
    gl.bindBuffer(gl.ARRAY_BUFFER, instances)
    gl.bufferData(gl.ARRAY_BUFFER, groups.reduce((n, g) => n + g.length, 0) * 4, gl.STREAM_DRAW)
    let offset = 0
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i]
      if (!g.length) continue
      if (candidates.length) {
        const { buffer, count } = species[i]
        for (let k = 5; k < g.length; k += stride) {
          if (!g.data[k]) continue
          const tree = candidates[g.data[k] - 1]
          const opacity = fades.opacity.get(tree)
          g.data[k] = opacity === undefined ? 0 : 1
          if (opacity !== undefined) deferred.push({ buffer, first: 0, count, opacity, tree })
        }
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, offset, g.data, 0, g.length)
      offset += g.length * 4
    }
  }
  for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i)
  gl.vertexAttrib4f(3, 0, 0, 0, 0)
  gl.clearColor(...horizon, 1)
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
  // Test the subject's own triangles against the final scene depth.
  // Query results arrive asynchronously. Never wait for the GPU or
  // read a pixel back to the CPU. Keep the line out of the body test.
  const queries = Array.from({ length: 3 }, () => ({
    query: gl.createQuery()!, time: 0,
  }))
  let pending = 0, head = 0, stale = 0, previous = ''
  let flight: Flight | undefined
  let hidden = false
  function visibility(f: Flight, next: string) {
    if (f !== flight || next !== previous) {
      if (f !== flight || !next || !previous) fades.reset()
      flight = f
      previous = next
      stale = pending
      hidden = false
    }
    let first: number | undefined
    while (pending && gl.getQueryParameter(queries[head].query, gl.QUERY_RESULT_AVAILABLE)) {
      const { query, time } = queries[head]
      if (stale) stale--
      else {
        hidden = !gl.getQueryParameter(query, gl.QUERY_RESULT)
        // The GPU can return several samples in a single frame. Include
        // the first covered tick, even if the latest one is much later.
        if (hidden) first ??= time
        else first = undefined
      }
      pending--
      head = (head + 1) % queries.length
    }
    // Only an actual covered sample may backdate the start. A new
    // obstruction found during this turn starts on the current tick.
    fades.begin(first ?? f.time, f.time)
  }
  function testSubject(mode: string, time: number, v: View) {
    const driving = mode === 'driving', seated = mode === 'seated'
    const first = driving ? stream.truckStart : seated ? stream.aircraftStart : stream.bodyStart
    const end = driving ? stream.truckEnd : seated ? stream.shadowLength : stream.torsoEnd
    if (end <= first || pending === queries.length) return
    gl.colorMask(false, false, false, false)
    gl.depthMask(false)
    gl.depthFunc(gl.EQUAL)
    const slot = queries[(head + pending++) % queries.length]
    slot.time = time
    if (!driving && !seated) {
      const sx = gl.drawingBufferWidth / v.w, sy = gl.drawingBufferHeight / v.h
      const a = v.project(...stream.chest), b = v.project(...stream.head)
      gl.uniform4f(valley.pilotAxis, a.x * sx, (v.h - a.y) * sy, b.x * sx, (v.h - b.y) * sy)
      gl.uniform1f(valley.pilotRadius, Math.max(.8, .05 * v.zoom * sx))
    }
    gl.uniform1i(valley.visibilityProbe, driving ? 2 : seated ? 3 : 1)
    gl.beginQuery(gl.ANY_SAMPLES_PASSED, slot.query)
    gl.drawArrays(gl.TRIANGLES, first / 5, (end - first) / 5)
    gl.endQuery(gl.ANY_SAMPLES_PASSED)
    gl.uniform1i(valley.visibilityProbe, 0)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(true)
    gl.colorMask(true, true, true, true)
  }
  // Set aside only the fading objects in the colour pass. Their shadows
  // and every opaque surface, including bystanders, keep normal depth.
  let bound: WebGLBuffer
  function drawBatch(first: number, count: number, parts: Part[], separate: boolean) {
    const end = first + count
    if (separate) {
      for (const part of parts) {
        if (part.first >= end) break
        if (part.end <= first) continue
        const own = fades.opacity.get(part.key)
        const facade = part.facade && fades.opacity.get(part.facade)
        const opacity = facade ?? own
        if (opacity === undefined) continue
        if (part.first > first) gl.drawArrays(gl.TRIANGLES, first, part.first - first)
        const from = Math.max(first, part.first)
        first = Math.min(end, part.end)
        const range = { buffer: bound, first: from, count: first - from, opacity }
        if (own !== undefined && own < opacity) overlays.push({ ...range, weight: own / opacity })
        else deferred.push(range)
      }
    }
    if (first < end) gl.drawArrays(gl.TRIANGLES, first, end - first)
  }
  function bind(buffer: WebGLBuffer) {
    bound = buffer
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0)
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 12)
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 20, 16)
  }
  function drawForeground(bank: number, drawBank: () => void) {
    // Mix every layer against the same clear view. A passenger remains
    // visible through the glass, but multiple panels never stack opacity.
    // Normal depth writes preserve the obstruction for the next query.
    blend ??= sceneBlend()
    blend.capture(true)
    gl.useProgram(valley.program)
    gl.uniform1i(behindObject, 5)
    if (bank) {
      gl.uniform1i(bankPass, 1)
      gl.uniform1f(foregroundFade, .8 * bank)
      drawBank()
      gl.uniform1i(bankPass, 0)
    }
    for (const { buffer, first, count, opacity, tree } of deferred) {
      if (bound !== buffer) bind(buffer)
      if (tree) gl.vertexAttrib4f(3, tree.x, tree.y, tree.z, tree.h / 8)
      gl.uniform1f(foregroundFade, 1 - opacity)
      gl.drawArrays(gl.TRIANGLES, first, count)
      if (tree) gl.vertexAttrib4f(3, 0, 0, 0, 0)
    }
    // An awning can clear the door faster than the facade clears the
    // pilot. Show the remaining wall through it instead of punching a
    // hole straight to the yard. Resolve just its nearest face, then
    // mix two surfaces with the same total building opacity.
    if (overlays.length) {
      gl.colorMask(false, false, false, false)
      for (const { buffer, first, count } of overlays) {
        if (bound !== buffer) bind(buffer)
        gl.drawArrays(gl.TRIANGLES, first, count)
      }
      gl.colorMask(true, true, true, true)
      gl.depthFunc(gl.EQUAL)
      gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA)
      for (const { buffer, first, count, opacity, weight } of overlays) {
        if (bound !== buffer) bind(buffer)
        gl.uniform1f(foregroundFade, 1 - opacity)
        gl.blendColor(0, 0, 0, weight)
        gl.drawArrays(gl.TRIANGLES, first, count)
      }
      gl.depthFunc(gl.LEQUAL)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    }
    gl.uniform1f(foregroundFade, 0)
    bind(actor)
  }
  return {
    draw(f: Flight, v: View, wind = 0, reduced = false, goal?: Goal) {
      const dusk = night && !v.mill ? lighting === 'cycle' && f.day ? ease(sunlightLost(f.day, f.time)) : 1 : 0
      if (night) {
        // One moving light for the shadow atlas and the live scenery.
        // Give the low sun a short warm stretch before the moon takes over.
        const evening = 4 * dusk * (1 - dusk)
        sunX = .022 - .292 * dusk - .86 * evening
        sunY = -.009 - .181 * dusk + .22 * evening
        gl.clearColor(horizon[0] * (1-dusk) + .072*dusk + .25*evening,
          horizon[1] * (1-dusk) + .125*dusk + .062*evening,
          horizon[2] * (1-dusk) + .225*dusk + .012*evening, 1)
      }
      const mode = v.firstPerson || v.mill || f.crash ? '' : f.pilot.mode
      const interior = v.firstPerson || v.mill || !f.rooms?.showing ? 1 : f.rooms.interior
      const crossing = interior < 1
      const enclosed = f.rooms?.showing ? f.rooms.enclosed : 0
      const indoors = v.mill || enclosed === 1
      const tracked = mode && !indoors ? subject(f) : ''
      visibility(f, tracked)
      const threshold = crossing || (enclosed > 0 && !indoors && !f.rooms?.showing?.landing)
      const visible = v.mill ? [] : tiles.visible(v, f.rooms?.showing, f.rooms?.openings)
      const lampsOn = dusk > lightLevel
      const cue = goal && paintGoal(goal, v, f.time)
      const focus = focusOn(f, goal)
      stream.subject = focus?.subject
      const ratio = gl.drawingBufferWidth / v.w
      const actors = (onlyRoom: boolean, view = v) => view.mill && f.day?.shift?.orders.mill
        ? drawSortingFloor(stream, f, f.day.shift.orders.mill, view, ratio)
        : helicopter(f, wind, view, stream, ratio, lampsOn, onlyRoom, cue)
      let live = actors(indoors)
      // A parked aircraft is part of the roof reveal. Keep the walker,
      // their gear and their shadows on the occupied floor throughout.
      const onRoof = f.grounded && f.rooms?.showing?.onRoof(f.x, f.y, f.z)
      gl.bindBuffer(gl.ARRAY_BUFFER, actor)
      gl.bufferData(gl.ARRAY_BUFFER, live, gl.STREAM_DRAW)
      const lens = inverseFocal(v)
      const flying = mode === 'seated' && lens > 0
      const coverage = flying || mode === 'driving'
      const terrainView = flying ? ridgeView(v, f, ridgeHeight) : undefined
      const ridge = (1 - v.overhead) * (terrainView?.cover ?? 0)
      const backdrop = (1 - v.overhead) * (terrainView?.behind ?? 0)
      const density = v.zoom * gl.drawingBufferWidth / v.w
      const strength = reduced ? 0 : ease((density - 8) / 6)
      mapsForSun.prepare(strength > 0, reduced)
      const { landscape: landscapeMap, near: actorMap } = mapsForSun
      const closeStep = (2 * closeRadius) / (landscapeMap.size / 2)
      const r = Math.ceil((v.shadowRadius + 17) / 4) * 4,
        step = (r * 2) / landscapeMap.size
      const x = Math.round(v.centerX / step) * step,
        y = Math.round(v.centerY / step) * step
      // Track the subject in light space, independent of the chase camera's
      // look-ahead. Snap both grids so a slow pan cannot move a parked shadow.
      const p = f.pilot
      const bank = mode === 'walking' && !indoors && !p.bed && p.travel.mode !== 'swim' && !p.travel.hold?.fromWater
        ? walkingCover(v, p, ridgeHeight) : 0
      const px = f.x + p.focus * (p.x - f.x)
      const py = f.y + p.focus * (p.y - f.y)
      const pz = f.z + p.focus * (p.z - f.z)
      const closeX = Math.round((px - sunX * pz) / closeStep) * closeStep
      const closeY = Math.round((py - sunY * pz) / closeStep) * closeStep
      const landing = f.rooms?.showing?.landing
      deferred.length = 0
      overlays.length = 0
      const scan = blockers.begin(f, v, stream, tracked, hidden)
      blockers.clip(cliffs)
      if (scan) {
        blockers.scan(terrainParts)
        for (const t of visible) {
          if (t.landing === undefined) blockers.scan(t.parts)
        }
        if (crossing && tiles.exterior) blockers.scan(tiles.exterior.parts)
        for (const part of stream.parts) {
          if (tracked === 'seated' && part.key === f || tracked === 'driving' && part.key === f.truck) continue
          blockers.moving(part, live)
        }
      }
      if (!indoors) gather(f, v, x, y, r, closeX, closeY, backdrop)
      const sweep = blockers.finish()
      if (cliffs.length && blockers.covered.size) clearOverhangs(blockers.covered, blockers.near)
      fades.update(blockers.covered, blockers.near, sweep)
      if (!indoors) uploadGroves()
      const deferredTrees = deferred.length
      // Test the projected cell boxes for all passes. At survey scale,
      // omit subpixel ground clutter.
      const detail = Math.min(4, Math.max(0, Math.floor(v.zoom - 6)))
      const c = Math.abs(v.c),
        s = Math.abs(v.s)
      const halfW = (v.w * 0.5) / v.zoom,
        halfH = (v.h * 0.52) / v.zoom
      const targets = strength && actorMap ? [landscapeMap, actorMap, null] : [landscapeMap, null]
      // Near ground level keep the near plane within a step of the eye.
      const low = mode === 'walking' || mode === 'driving' ? 1 : 0
      const near = low ? Math.min(flightNear, lens * 0.35) : flightNear
      const scale = v.firstPerson ? 0.075 : lens * near + v.overhead / 1550
      const omitted = fades.opacity.size ? terrainParts.filter(part => fades.opacity.has(part.key)) : []
      // The street needs the roof's shadow right up to the sill. Blend
      // two complete views there, just as on the stairs. Once the roof
      // is gone, draining the yard to the backdrop only needs colour.
      const passes = landing || crossing ? targets.concat(targets) : threshold ? targets.concat(null) : targets
      for (const [index, target] of passes.entries()) {
        const firstView = index < targets.length
        const street = crossing && firstView
        const rooftop = onRoof && !street
        const roomOnly = indoors || (threshold && !crossing && !firstView)
        if (threshold && index === targets.length) {
          deferred.length = deferredTrees
          overlays.length = 0
          live = actors(roomOnly, { ...v, cutaway: true })
          gl.bindBuffer(gl.ARRAY_BUFFER, actor)
          gl.bufferData(gl.ARRAY_BUFFER, live, gl.STREAM_DRAW)
        }
        const opaque = stream.solidLength
        const upstairs = !!landing && firstView
        const depth = target !== null
        const cutBank = !depth && !roomOnly ? bank : 0
        const bankBase = cutBank ? pz : f.z - v.clearance
        const separate = !depth && !roomOnly && fades.opacity.size > 0
        const close = depth && target === actorMap
        const pass = depth ? shadow : valley
        const lightX = close ? closeX : x, lightY = close ? closeY : y
        const radius = close ? closeRadius : r
        gl.useProgram(pass.program)
        gl.bindFramebuffer(gl.FRAMEBUFFER, target?.frame ?? null)
        gl.viewport(0, 0, target?.size ?? gl.drawingBufferWidth, target?.size ?? gl.drawingBufferHeight)
        if (roomOnly && !depth) gl.clearColor(...roomBackdrop, 1)
        gl.clear(gl.DEPTH_BUFFER_BIT | (depth ? 0 : gl.COLOR_BUFFER_BIT))
        if (roomOnly && !depth) gl.clearColor(...horizon, 1)
        gl.uniform2f(pass.lightCenter, lightX, lightY)
        if (night) {
          gl.uniform2f(pass.sunSlope, sunX, sunY)
          gl.uniform1f(pass.dusk, dusk)
        }
        gl.uniform1f(pass.radius, radius)
        gl.uniform3f(pass.craft, f.x, f.y, f.z)
        gl.uniform1f(pass.downwash, f.rpm * f.rpm)
        gl.uniform1f(pass.clock, f.time)
        gl.uniform1f(pass.wind, wind)
        if (!depth) {
          if (v.skyBlend && !roomOnly) {
            gl.useProgram(sky.program)
            if (night) gl.uniform1f(sky.dusk, dusk)
            gl.uniform2f(sky.elevation, v.sin, v.cos)
            gl.uniform2f(sky.azimuth, v.c, v.s)
            gl.uniform2f(sky.projection, (2 * v.zoom) / (v.w * lens), (-2 * v.zoom) / (v.h * lens))
            gl.drawArrays(gl.TRIANGLES, 0, 3)
            gl.useProgram(pass.program)
          }
          gl.uniform1i(closeSampler, actorMap ? 4 : 1)
          if (litRoom) gl.uniform4fv(litRoom, roomLight(street ? undefined : f.rooms?.showing?.lot))
          if (alarmLamp) gl.uniform4fv(alarmLamp, bedsideLamp(f))
          const beams = roomOnly ? 0 : lightRig.update(f, v, dusk)
          gl.uniform1i(lightCount,beams)
          if (beams) {
            gl.uniform4fv(emitters,lightRig.source,0,beams*4)
            gl.uniform4fv(directions,lightRig.direction,0,beams*4)
          }
          gl.uniform3f(closeLight, closeX, closeY, actorMap ? strength : 0)
          gl.uniform4f(pass.roadEye, p.x, p.y, f.region || v.firstPerson ? 0 : p.focus,
            p.mode === 'driving' ? 2 : Number(p.mode === 'walking'))
          gl.uniform1i(pass.scenery, 1)
          gl.uniform1f(pass.ridgeExit, terrainView?.exit ?? 0)
          gl.uniform4f(pass.flightView, ridge, flying ? 0.01 + v.clearance * 0.55 : 0, v.skyBlend, v.radius - 10)
          if (coverage) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
          gl.uniform1f(pass.shallow, v.shallow)
          gl.uniform1f(pass.swimLevel, p.bed || p.travel.mode === 'swim' || p.travel.hold?.fromWater ? p.travel.waterZ : -100)
          gl.uniform3f(pass.viewer, px, py, pz)
          gl.uniform3f(pass.center, v.centerX, v.centerY, v.centerZ)
          gl.uniform2f(pass.elevation, v.sin, v.cos)
          gl.uniform2f(pass.azimuth, v.c, v.s)
          gl.uniform1f(pass.lens, lens)
          gl.uniform1f(pass.depthScale, scale)
          gl.uniform2f(pass.projection, (2 * v.zoom) / v.w, (-2 * v.zoom) / v.h)
        }
        const corners: number[] = []
        function drawBank() {
          bind(terrain)
          for (let i = 0; i < corners.length; i += 2)
            gl.drawArrays(gl.TRIANGLES, corners[i], corners[i + 1] - corners[i])
          if (region) for (const t of visible) {
            const front = v.s * ((v.s > 0 ? t.right : t.left) - px) + v.c * ((v.c > 0 ? t.bottom : t.top) - py)
            if (front < (cutBank ? 0 : 7) || t.hi < bankBase) continue
            bind(t.buffer)
            gl.drawArrays(gl.TRIANGLES, t.first ?? 0, t.count)
          }
        }
        if (cutBank) gl.uniform1i(bankPass, -1)
        let roomBuffer: WebGLBuffer | undefined
        for (const t of visible) {
          if (roomOnly && t.landing === undefined) continue
          if (street && t.landing !== undefined) continue
          if (t.landing !== undefined && t.landing !== upstairs) continue
          // The horizon can extend kilometres past the shadow footprint.
          if (depth && (t.left - sunX * t.hi > lightX + radius + 1 || t.right - sunX * t.lo < lightX - radius - 1 ||
              t.top - sunY * t.lo > lightY + radius + 1 || t.bottom - sunY * t.hi < lightY - radius - 1)) continue
          bind(t.buffer)
          drawBatch(t.first ?? 0, t.count, t.parts, separate)
          if (t.landing !== undefined) roomBuffer = t.buffer
        }
        if (street && tiles.exterior) {
          const { buffer, first, count, parts } = tiles.exterior
          bind(buffer)
          drawBatch(first, count, parts, separate)
        }
        if (!roomOnly) {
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
            // Near the lens an uphill cell can fold down into the bottom
            // of the frame even if its original bounds lie entirely above.
            const foreground = !depth && (flying || cutBank) && front + reach > 0 && front - reach < 1 / lens &&
              cell.z + cell.dz >= bankBase && Math.abs(v.c * dx - v.s * dy) < halfW + c * cell.dx + s * cell.dy
            if (!foreground && Math.abs(v.c * dx - v.s * dy) >
                halfW * (span + lens * halfDepth) + c * cell.dx + s * cell.dy +
                (depth ? 2 + 0.025 * (cell.z + cell.dz) : 0)) continue
            // Test the upper and lower planes separately. At a shallow angle the
            // far side of a tile is wider but also farther up the screen.
            const height = front * v.sin - dz * v.cos
            const top = halfH * (0.48 / 0.52)
            if (!foreground && height + top * span + reach * Math.abs(v.sin - top * lens * v.cos)
                + cell.dz * Math.abs(v.cos + top * lens * v.sin) + extra < 0) continue
            if (height - halfH * span - reach * Math.abs(v.sin + halfH * lens * v.cos)
                - cell.dz * Math.abs(v.cos - halfH * lens * v.sin) > extra) continue
            if ((backdrop || cutBank) && foreground) {
              if (corners.at(-1) !== cell.start) corners.push(cell.start, cell.end)
              else corners[corners.length - 1] = cell.end
            }
            if (cell.start !== end) {
              if (end > start) drawBatch(start, end - start, omitted, separate)
              start = cell.start
            }
            end = cell.end
          }
          if (end > start) drawBatch(start, end - start, omitted, separate)
          if (cutBank) {
            // Keep the real rock as the backdrop just behind the pilot.
            // Only its depth changes. The same triangles will be blended
            // at their true depth once the people and props are drawn.
            gl.uniform1i(bankPass, 1)
            gl.depthRange(.5 + scale, .5 + 2 * scale)
            drawBank()
            gl.depthRange(0, 1)
            gl.uniform1i(bankPass, 0)
          }
          if (!depth && backdrop) {
            // A camera inside a mountain can have no backdrop at all.
            // Fill only uncovered samples behind the rest of the world.
            gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
            gl.depthRange(0.995, 1)
            gl.uniform4f(pass.flightView, -1, 0, v.skyBlend, v.radius - 10)
            if (v.skyBlend) {
              gl.enable(gl.SCISSOR_TEST)
              gl.scissor(0, 0, gl.drawingBufferWidth, Math.ceil(gl.drawingBufferHeight * 0.5))
            }
            drawBank()
            gl.depthRange(0, 1)
            gl.disable(gl.SCISSOR_TEST)
            gl.uniform4f(pass.flightView, ridge, 0.01 + v.clearance * 0.55, v.skyBlend, v.radius - 10)
            gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
          }
          gl.enableVertexAttribArray(3)
          gl.vertexAttribDivisor(3, 1)
          gl.enableVertexAttribArray(4)
          gl.vertexAttribDivisor(4, 1)
          let offset = 0
          for (let i = 0; i < groups.length; i++) {
            const group = groups[i]
            const length = close ? group.close : depth ? group.shadows : group.length
            const start = offset
            offset += group.length * 4
            if (!length) continue
            const shape = species[i]
            bind(shape.buffer)
            gl.bindBuffer(gl.ARRAY_BUFFER, instances)
            gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride * 4, start)
            gl.vertexAttribPointer(4, 2, gl.FLOAT, false, stride * 4, start + 16)
            gl.drawArraysInstanced(gl.TRIANGLES, 0, shape.count, length / stride)
          }
          gl.disableVertexAttribArray(3)
          gl.vertexAttribDivisor(3, 0)
          gl.disableVertexAttribArray(4)
          gl.vertexAttribDivisor(4, 0)
        }
        bind(actor)
        if (!depth) {
          gl.uniform1i(pass.scenery, 0)
          if (coverage) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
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
        // Each stair pass includes its own people and doors in both the
        // colour and shadow maps. Keep the pilot in both passes.
        const skipStart = upstairs ? stream.storeyStart : stream.storeyEnd
        const startSolid = upstairs ? stream.storeyEnd : stream.upperStoreyEnd
        if (startSolid) drawBatch(0, skipStart / 5, stream.parts, separate)
        if (!depth && v.firstPerson) {
          // Keep the pilot in the sun pass without drawing the inside of the helmet.
          gl.drawArrays(gl.TRIANGLES, startSolid / 5, (stream.bodyStart - startSolid) / 5)
          gl.drawArrays(gl.TRIANGLES, stream.pilotEnd / 5, (endSolid - stream.pilotEnd) / 5)
        } else drawBatch(startSolid / 5, (endSolid - startSolid) / 5, stream.parts, separate)
        if (!depth && !rooftop && live.length > opaque) {
          gl.depthMask(false)
          gl.drawArrays(gl.TRIANGLES, opaque / 5, (live.length - opaque) / 5)
          gl.depthMask(true)
        }
        if (!depth && focus) {
          const { subjectStart: a, subjectEnd: b } = stream
          if (b > a && (b <= skipStart || (a >= startSolid && b <= endSolid))) {
            drawOutline(live, a, b, v, f.time, focus)
          } else if (roomBuffer) {
            const cut = f.rooms?.showing
            const mesh = upstairs ? cut?.landing?.mesh : cut?.mesh
            const prop = mesh?.parts.find(part => part.key === focus.subject)
            if (mesh && prop) {
              bind(roomBuffer)
              drawOutline(mesh.data, prop.first * 5, prop.end * 5, v, f.time, focus)
              bind(actor)
            }
          }
        }
        if (cutBank || (separate && (deferred.length || overlays.length))) drawForeground(cutBank, drawBank)
        if (!depth && tracked && !roomOnly && firstView) testSubject(tracked, f.time, v)
        if (!depth && (landing || threshold)) {
          blend ??= sceneBlend()
          if (firstView) blend.capture()
          else blend.mix(landing ? landing.opacity : 1 - (crossing ? interior : enclosed))
        }
        gl.disable(gl.BLEND)
      }
    },
    dispose() {
      for (const { query } of queries) gl.deleteQuery(query)
      mapsForSun.dispose()
      mask?.dispose()
      if (outline) gl.deleteProgram(outline.program)
      gl.deleteTexture(brushes)
      gl.deleteTexture(noise)
      gl.deleteTexture(surface)
      if(lamps)gl.deleteTexture(lamps)
      gl.deleteBuffer(actor)
      gl.deleteBuffer(instances)
      for (const s of species) gl.deleteBuffer(s.buffer)
      tiles.dispose()
      blend?.dispose()
      gl.deleteBuffer(terrain)
      gl.deleteProgram(sky.program)
      gl.deleteProgram(valley.program)
      gl.deleteProgram(shadow.program)
    },
  }
}
