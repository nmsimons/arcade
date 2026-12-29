import { foreground, subject, type Part } from './foreground.ts'
import { terrainTolerance } from './distantTerrain.ts'
import { detailStart, sceneryBlocks, visitScenery } from './sceneryBlocks.ts'
import { clearOverhangs } from './cliffRoutes.ts'
import { clipsTerrain, fadeToward, flightNear, groundCover, inFrame, inverseFocal, objectFades, panMargin, ridgeSection, ridgeView, terrainFades } from './visibility.ts'
import { ease } from './gait.ts'
import { meadow, meadowReach } from './meadow.ts'
import { contactShade } from './contactShade.ts'
import { eveningLight } from './eveningLight'
import { alignShadows, atlasShader, canopyShade, radii } from './shadowAtlas.ts'
import { shadowLimit, shadowMaps } from './shadowMaps'
import { mirrorFragment, mirrorScale, waterLight, waterMirror, waterPlane } from './waterMirror.ts'
import { waterShader } from './waterShader'
import { dirtDetail, groundShader } from './groundShader'
import { atmosphere, clouds, daylight, sunlight } from './daylight.ts'
import { finishes, paneGlass, surfaceTools, reflections } from './finishes.ts'
import { groundPaint, paintSize } from './groundPaint'
import { roadShader } from './roadShader'
import { tileStream } from './tileStream'
import { crownMargin, forestPatches, streamedPatches, treeReach } from './groveStream'
import { cascadeJoints, cascadeLevel, castsInto, forestLists, packSpecies, reflectionLevel, reflectionScale, slideStep, treeSlider, treeStrideInstance as stride, type ForestPass } from './forest.ts'
import { detailLevel, type DetailLists } from './simplify.ts'
import { cascadeInner, directionalShadows, frameTest, lightTest, longShadowSlope, liveRuns, nearestScale, rangeList, type LevelOf, visitCell, visitRuns, rockBank, shoreBank, stoneBank, type BoxTest, type Runs } from './runs.ts'
import { treeEye, treeLevel, treeLevels, treeSize, treeStride, type TreeEye } from './treeModels.ts'
import type { Region, Tree } from './region'
import { bakeSurface, surfaceHeight, surfaceOrigin, surfaceWidth } from './surface'
import { tunnel } from './blackwood'
import { terrainHeight, trees } from './valley'
import { belowRidge, chimney, inChimney } from './mine.ts'
import { mineModel } from './mineModel.ts'
import { mineVertex, mineFragment } from './mineLight.ts'
import { Mesh, LiveMesh, helicopter, landscape, treeMesh } from './geometry'
import { goalPainter, type Goal } from './goals'
import { missionFocus, outlineBounds, outlineFragment } from './goalOutline'
import { circuitFor, lakeBuildings } from './lakeBuildings'
import { windowView, windowFragment } from './buildings/windowView.ts'
import { lightCapacity, lightScale, upstairsAt } from './buildings/windowLights.ts'
import { roomFragment } from './buildings/roomDetails.ts'
import { roomBackdrop } from './buildings/rooms'
import { bedsideLamp, moonBuildings, moonLamps, moonSky, moonShade, occupiedFloors, roomLight } from './moonlight'
import { lightLevel, sunlightLost } from './daybook'
import { movingLights, headlights, lightUniforms } from './lights'
import type { Flight } from './flight'
import { doorwayView, type View } from './view'
import { canyonSide, gallerySide, mineExposure } from './mineDoor.ts'
import { chimneyBackground, chimneyExposure, chimneyWindow, mineCutaways, type WindowRect } from './mineView.ts'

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
const vec2 sunSlope = vec2(${sunlight.x},${sunlight.y});
#endif
vec3 sun(vec3 p){
  return vec3((p.xy-lightCenter-p.z*sunSlope)/radius,-p.z/sunDepth);
}`
const orientation = `
uniform vec2 azimuth;
uniform float lens;
uniform vec3 center;
uniform vec2 ridgeExit;
// -1 holds back the near bank, +1 draws that bank alone.
uniform highp int bankPass;
bool groundBank(int m,float stone){
  return m==11 || (roadEye.w==2. && m==0 && stone>0.) ||
    (swimLevel>-100. && (m==1 || m==20 || m==9));
}
// When looking through a ridge, first draw the solid valley (-1),
// the exposed rock section (-3), trees on a receding face (-2), then
// the near slope (+1).
uniform highp int ridgePass;
#ifndef LARGE_REGION
uniform bool insideRock;
float tunnelSlice(){
  // Stay inside the lining even when the camera orbits beside the cab.
  float outside=max(0.,${tunnel.mouth}.-roadEye.y);
  float side=sign(azimuth.y)*(roadEye.x-${tunnel.x}.);
  float wall=max(.32,2.1-side)/max(.01,abs(azimuth.y));
  float end=max(.25, ${tunnel.back}.-roadEye.y-.12-1.6*abs(azimuth.y))/max(.01,azimuth.x);
  // The canopy, sign and coping project in front of the portal. Keep
  // the slice in front of them until even the wide lens has cleared.
  // On a steep look down, leave the top of the arch above the head.
  float roof=2.75*elevation.y/max(.01,elevation.x);
  float sideLimit=wall*mix(1.,.25,smoothstep(.33,1.,abs(azimuth.y)));
  return min(min(outside+max(-1.,6.-outside*.58),end),min(sideLimit,roof));
}
#endif
vec2 cameraPlane(vec2 p){
  return mat2(azimuth.x,azimuth.y,-azimuth.y,azimuth.x)*p;
}
// Use the same cut through the foreground for the ground and its contents.
// invW is the projected scale at the surface, or at the foot of a tree.
float ridgeOpacity(vec3 p,float invW,float cover){
  float behind=dot(p.xy,azimuth.yx);
  float rise=(p.z+flightView.y)*elevation.y-behind*elevation.x*.22;
  float cut=smoothstep(6.,8.,behind)*smoothstep(-4.,1.5,rise);
  // Include the lower lip of a bank at shallow angles, then clear the
  // last layer entirely when it is right against the lens.
  float low=smoothstep(6.,10.,behind)*smoothstep(-3.5,-1.,rise);
  float nearBank=smoothstep(1.4,2.4,invW)*shallow*smoothstep(6.,12.,behind)*smoothstep(.2,3.,rise);
  float under=0.;
  if(ridgeExit.y>0.){
    float deep=1.-smoothstep(7.,14.,ridgeExit.x);
    under=ridgeExit.y*smoothstep(ridgeExit.x-7.*deep,ridgeExit.x+3.-8.*deep,behind)*smoothstep(-3.5-8.*deep,-1.-3.5*deep,rise);
  }
  return (1.-.75*cover*mix(cut,low,shallow))*(1.-cover*nearBank)*(1.-under);
}
`
// Even looking down, the upper corners can see beyond the last ridge.
// Every downward ray has the same sky colour. Clear to that colour and
// only run the sky shader when the top of the frame reaches the horizon.
const horizon = [0.79, 0.846, 0.84] as const
// The sky ray and the projection of a star use opposite directions of
// this orthonormal transform. The water pass has its own smaller viewport.
const skyView = `
uniform vec2 elevation,azimuth;
uniform vec4 projection; // clip scale, viewport size in art pixels
const vec2 skyOrigin=vec2(0.,.04);
mat3 skyBasis(){
  return mat3(vec3(azimuth.x,-azimuth.y,0.),
              vec3(azimuth.yx*elevation.x,-elevation.y),
              vec3(-azimuth.yx*elevation.y,-elevation.x));
}
`
const skyVertex = `#version 300 es
${skyView}
out vec3 ray;
void main(){
  vec2 corner=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  ray=skyBasis()*vec3((corner-skyOrigin)/projection.xy,1.);
  gl_Position=vec4(corner,1.,1.);
}`
const skyColor = `
${clouds}
#ifdef FULL_MOON
uniform float dusk;
${moonSky}
#endif
vec3 skyColor(vec3 dir){
  vec3 sky=mix(vec3(${horizon.join(',')}),vec3(.22,.54,.82),sqrt(max(0.,dir.z)));
  vec3 sun=normalize(vec3(${sunlight.x},${sunlight.y},1.));
  float night=0.;
  #ifdef FULL_MOON
  night=dusk;
  if(dusk>0.){
    float evening=4.*dusk*(1.-dusk);
    vec3 west=normalize(vec3(-.86,.22,.143));
    // By the time the day's work is done the sun is already low. It then
    // sinks behind the ridges as its last shadows fade.
    float height=mix(1.571,.39,smoothstep(0.,.14,dusk))-.41*clamp((dusk-.14)/.47,0.,1.);
    sun=normalize(vec3(-.969*cos(height),.248*cos(height),sin(height))+sun*vec3(max(0.,sin(height)),max(0.,sin(height)),0.));
    float glow=max(0.,dot(dir,west));
    vec3 horizon=mix(vec3(.98,.524,.292),vec3(.344,.361,.59),smoothstep(.064,.454,dir.z));
    sky=mix(sky,horizon,evening*(.44+.52*glow));
    sky+=evening*vec3(.237,.166,.059)*pow(glow,8.);
    sky=mix(sky,moonColor(dir),smoothstep(.3,1.,dusk));
  }
  #endif
  float light=max(0.,dot(dir,sun));
  float sunlit=1.-smoothstep(.46,.691,night);
  sky+=sunlit*(vec3(.38,.29,.15)*pow(light,18.)+vec3(.72,.63,.4)*smoothstep(.9993,.9995,light));
  return fairWeather(sky,dir,night);
}
`
const skyFragment = `#version 300 es
precision highp float;
#define SKY_PASS
${skyView}
in vec3 ray;
uniform float clock;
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
${treeSlider}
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
#ifdef FULL_MOON
uniform int switches[${lightCapacity}];
#endif
out vec3 vapor;
// Sample shadows on the covered part of the pixel. Its centre can lie
// outside a steep triangle and project onto the next wall under MSAA.
centroid out vec3 world;
out vec3 color;
flat out int material;
flat out float treeOpacity;
${orientation}
${light}
void main(){
  // A scale of one is a real eight-metre tree. Non-instanced draws use zero.
  bool tree=instance.w>0.;
  bool tuft=instance.w<0.;
  // Slide a distant crown into its next, simpler shape.
  float slide=tree?treeSlide(instance):0.;
  vec3 shape=slide>0.?mix(position,nextShape.xyz,slide):position;
  vec3 local=(tree||tuft)?shape*abs(instance.w):position;
  float variation=fract(dot(instance.xy,vec2(.2163,.5791)));
  if(tree||tuft){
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
    if(depth || !insideRock){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    material=finish;
    world.xy=roadEye.xy+azimuth.yx*tunnelSlice()+vec2(azimuth.x,-azimuth.y)*(position.x-${tunnel.x}.)*70.;
    world.z=(position.z-1.)*56.;
  }
  #endif
  vapor=vec3(float((int(kind)>>4)&1)*2.-1.,float((int(kind)>>5)&1)*2.-1.,fract(kind));
  #ifdef FULL_MOON
  if((finish==8 || finish==${paneGlass}) && vapor.z>0.){
    int tag=int(vapor.z*${lightScale}.);
    vapor.z=switches[tag%${lightCapacity}]==1?float(tag/${lightCapacity})/8.:0.;
  }
  #endif
  if(kind==40. || kind==41.)vapor.z=-1.;
  if(material==8 || material==4 || material==6)vapor.x=floor(kind/64.);
  if(tree)vapor.z=shape.z;
  // Bend only the flexible part of foliage. All passes share the
  // displacement so nearby crowns keep their shadows in the downwash.
  if(material==10 || (material==4 && tree)){
    vec2 offset=world.xy-craft.xy;
    float h=material==10?4.*fract(kind):max(0.,shape.z-2.)*.13;
    float gust=sin(clock*1.6+world.x*.39+world.y*.28);
    float wash=downwash*(1.-smoothstep(3.,12.,length(offset)))*(1.-smoothstep(4.,16.,abs(world.z-craft.z)));
    world.xy+=h*h*(vec2(.055+.038*wind,.045)*gust+wash*offset*.065);
  }
  int rgb=int(paint);
  color=vec3(rgb>>16,(rgb>>8)&255,rgb&255)/255.;
  if(slide>0.){
    int next=int(nextShape.w);
    color=mix(color,vec3(next>>16,(next>>8)&255,next&255)/255.,slide);
  }
  if(tuft){
    if(gl_VertexID>=18 && treeCover.y==0.){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    if(paint>16000000.){
      if(treeCover.y>.6)color=vec3(1.,.97,.83);
    }else color*=mix(vec3(.62,.87,.94),vec3(1.27,1.04,.89),treeCover.x);
    vapor.x=1.;
  }
  // A stand shares a cool or golden cast. Preserve variation between neighbours.
  if(tree){
    vec2 root=instance.xy;
    float stand=.52*sin(dot(root,vec2(.039,.062)))+.48*sin(dot(root,vec2(-.071,.013)));
    float tint=smoothstep(-.83,.84,stand+(variation-.5)*.87);
    if(vapor.y>0.){
      float crown=smoothstep(2.,8.,shape.z);
      vec3 pine=mix(vec3(.641,.858,1.036),vec3(1.285,1.058,.796),tint);
      color*=pine*(.902+.167*crown)*(.931+.122*variation);
    }else{
      color*=mix(vec3(.857,.79,.79),vec3(1.21,1.096,.963),variation);
    }
  }
  if(bankPass>0 && !groundBank(material,vapor.y)){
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
  // Keep each trunk and crown together, even across a cut through its roots.
  treeOpacity=-1.;
  if(!depth && tree){
    vec3 dRoot=instance.xyz-center;
    float rootW=1.-lens*(dot(dRoot.xy,azimuth.yx)*elevation.y+dRoot.z*elevation.x);
    if(treeCover.y>=1.){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    if(ridgePass!=0){
      vec3 root=instance.xyz-craft;
      float bank=ridgeOpacity(root,1./max(.001,rootW),flightView.x);
      treeOpacity=min(1.-max(treeCover.x,treeCover.y),bank);
      int layer=bank<1. || treeCover.y>0. ? 1 : treeOpacity<1. ? -2 : -1;
      if(treeOpacity<=0. || layer!=ridgePass){
        gl_Position=vec4(2.,2.,2.,1.);
        return;
      }
    }
  }
  // Preserve parallel sunlight. The camera instead divides by distance
  // from the eye, with the optical centre just above mid-screen.
  float w=1.+cam.z*lens;
  gl_Position=depth?vec4(sun(world),1.):vec4(cam.xy*projection+vec2(0.,.04*w),cam.z*depthScale,w);
  if(!depth && material==8 && vapor.x>=8. && vapor.x<=9.)gl_Position.z=max(gl_Position.z,-.9999*w);
}`
const fragment = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform sampler2DShadow shadowMap, closeMap;
uniform int visibilityProbe;
uniform vec4 pilotAxis;
uniform float pilotRadius;
uniform sampler2D behindObject, furnishings;
#ifndef LARGE_REGION
uniform sampler2D rockShaft;
uniform vec2 passage;
#endif
uniform sampler2D waterMirror;
uniform vec4 waterView;
uniform float transparency;
uniform float foregroundFade;
uniform vec4 subjectArea; // centre and inverse radii, in art pixels
float focusWeight(){
  vec2 d=(gl_FragCoord.xy-subjectArea.xy)*subjectArea.zw;
  return 1.-smoothstep(.28,1.,length(d));
}
uniform vec2 detailRange;
uniform float swimLevel;
uniform vec3 closeLight;
uniform sampler2D grain,surface,brushes;
#ifdef FULL_MOON
uniform sampler2D lamps;
uniform vec4 litRoom;
uniform vec4 roomLights;
uniform vec4 alarmLamp;
// Direction for shading surfaces, and how much of a shadow is left at sunset.
uniform vec3 evening;
#define lightSlope evening.xy
#else
#define lightSlope sunSlope
#endif
${lightUniforms}
uniform vec2 lightCenter,elevation;
uniform float radius,clock;
uniform vec3 craft;
uniform float downwash;
uniform vec3 viewer;
uniform vec4 flightView;
uniform vec4 roadEye;
centroid in vec3 world;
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
${surfaceTools}
${atlasShader}
// Facets on the exposed interior stay registered to the world.
float cutStone(vec3 point){
  vec3 plane=point*vec3(.12,.11,.074);
  vec3 p=vec3(plane.x+.44*plane.z,plane.y-.28*plane.x,plane.z-.22*plane.y);
  vec3 side=fract(p);
  vec3 stone=floor(p)+.4*step(side,side.yzx);
  return .36*noise(stone.xy*2.3+stone.z*3.1)+.24*noise(1.7*stone.yz-stone.x);
}
void shade(){
  // The screen Y flip makes the upper side of the terrain clockwise.
  if(material==11 && gl_FrontFacing && (bankPass==0 || roadEye.w!=2.))discard;
  if(bankPass!=0 && groundBank(material,vapor.y)){
    float rear=dot(world.xy-viewer.xy,azimuth.yx);
    bool bank=rear>0. && (material==0 || world.z>max(viewer.z,swimLevel)+.02);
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
  // Only the open chimney connects the two layers.
  if(passage.y>0. && world.z<=passage.y+.001)discard;
  if(material==8 && vapor.x>7.5 && vapor.x<8.5){
    vec3 view=passage.x>0.?texelFetch(rockShaft,ivec2(gl_FragCoord.xy),0).rgb:color;
    pixel=vec4(mix(color,view,passage.x),1.);
    return;
  }
  // The retaining face only backs the far hillside. It can project
  // through the bore if the eye is inside the near hillside.
  if(material==0 && vapor.x>0. && (bankPass!=0 || insideRock) && dot(world.xy-viewer.xy,azimuth.yx)>0.)discard;
  // Slice through solid rock behind the cab, leaving the road, lining
  // and lamps on the far side intact. Never alter the shadow pass.
  if(insideRock && world.y>=${tunnel.mouth-2}.){
    if(material==29){
      // As the viewer reaches the portal, let the whole arch leave
      // the frame even when the chase camera is pulled far back.
      float outBy=max(0.,${tunnel.mouth-8}.-roadEye.y);
      float radius=2.91+.175*outBy*outBy;
      vec2 section=vec2(world.x-${tunnel.x}.,max(0.,world.z-3.6));
      float lip=clamp((abs(section.x)-radius-.2)*.7,0.,4.)*smoothstep(0.,.24,abs(azimuth.y));
      if(world.y<${tunnel.mouth}.-1.13+lip)discard;
      if(world.z>=0. && world.y<=${tunnel.back}. && dot(section,section)<radius*radius)discard;
      float light=1.-smoothstep(${tunnel.mouth-1}.,${tunnel.mouth+10}.,roadEye.y);
      float rim=smoothstep(radius,radius+.4,length(section));
      vec3 stone=vec3(.14,.17,.203)*(.95+cutStone(world*1.35)+.23*light);
      vec3 lining=mix(vec3(.26,.273,.27),stone,rim);
      #ifdef FULL_MOON
      lining*=1.-.55*dusk;
      #endif
      pixel=vec4(lining,1.);
      return;
    }
    if(((material==1 && world.z>-.1) || material==11 || material==8 || material==28 || material==4 || material==10) &&
       dot(world.xy-roadEye.xy,azimuth.yx)>tunnelSlice()-.15)discard;
  }
  if(material==29)discard;
  #endif
  float opacity=1.;
  if(ridgePass!=0 && ridgePass!=-3){
    if(material!=2 && material!=14)
      opacity=treeOpacity>=0.?treeOpacity:ridgeOpacity(world-craft,gl_FragCoord.w,flightView.x);
    if(treeOpacity<0. && (opacity<=0. || (opacity<1.)!=(ridgePass>0)))discard;
  }
  if(detailRange.x>0.){
    // Soften whole clusters over several metres of travel. Vary the
    // onset within each band using the same world-locked field as the soil.
    float size=gl_FragCoord.w*detailRange.x;
    float start=detailRange.y+1.+2.*noise(world.xy*.72+world.z*.35);
    opacity*=smoothstep(start,start+5.,size);
    if(material==10 && vapor.x>0.){
      float reach=length(world-viewer);
      // These blades are drawn after the near bank has been cut away.
      if(flightView.x>0. || ridgeExit.y>0.)opacity*=ridgeOpacity(world-craft,gl_FragCoord.w,flightView.x);
      opacity*=smoothstep(5.,16.,detailRange.x)*(1.-smoothstep(15.,${meadowReach}.,reach));
    }
    if(opacity<=0.)discard;
  }
  if(material==28){
    // Only the conductors have partial coverage. Keep lights and orange
    // marker balls solid, even when the wires are well beyond the pilot.
    if(vapor.z>0.)opacity*=mix(vapor.z,.10,smoothstep(20.,138.,distance(world,viewer)));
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
  if(material==19 && world.z<.02){
    // Fade the shoulder onto the same patch of earth seen just beyond
    // the raised road. Otherwise even a single pebble splits at the join.
    vec3 sight=(world-center)*lens-vec3(azimuth.yx*elevation.y,elevation.x);
    float verge=smoothstep(.41,.49,abs(color.r-.5));
    uv+=sight.xy*(verge*world.z/max(.13,-sight.z));
  }
  vec3 c=color;
  bool land=material==1||material==11||material==19||material==20||material==21;
  bool ground=land||material==3||((material==0||material==9)&&world.z<.2);
  vec2 soil=vec2(0.);
  if(ground)soil=texture(surface,(uv+vec2(${surfaceOrigin}.,${surfaceHeight / 2}.))/vec2(${surfaceWidth}.,${surfaceHeight}.)).rg;
  ${groundShader}
  if(ridgePass==-3)c*=1.2+cutStone(world);
  if(ground)c*=1.-vec3(.5,.425,.34)*soil.r;
  ${waterShader}
  ${roadShader}
  ${finishes}
  vec3 eye=world-viewer;
  vec3 ray=vec3(sunSlope,1.);
  float direct=max(0.,dot(n,normalize(vec3(lightSlope,1.))));
  bool prop=material==0 || material==3;
  bool rockSide=material==14 || (material==11 && direct<.45);
  float lit=landscapeLight(n,ray,rockSide);
  // Only actors need the fine map. Keep the landscape on its original
  // grid, including shadows cast by the aircraft and its moving crew.
  if(closeLight.z>0. && (material==5 || material==6 || material==26 || material==27)){
    vec2 offset=world.xy-world.z*sunSlope-closeLight.xy;
    float range=max(abs(offset.x),abs(offset.y));
    if(range<${closeRadius}.){
      vec2 st=.5+offset/(2.*${closeRadius}.);
      float size=float(textureSize(closeMap,0).x);
      vec2 slope=n.xy/max(.16,abs(dot(n,ray)));
      vec2 gradient=slope*(${closeRadius}./(size*sunDepth))*sign(dot(n,ray));
      float z=.5-(world.z+.014)/(2.*sunDepth)-abs(gradient.x)-abs(gradient.y);
      float nearLit=tent(closeMap,vec3(st,z),size,gradient);
      lit=mix(lit,nearLit,closeLight.z*(1.-smoothstep(${closeRadius - 1}.,${closeRadius}.,range)));
    }
  }
  #ifdef FULL_MOON
  // A rock face turned from the low sun is already dim. Its own shadow on top
  // would cut a black wedge between two facets of the same cliff.
  if(material==11 || material==14){
    float away=1.-smoothstep(-.1,.35,dot(n,normalize(ray)));
    lit=mix(lit,max(lit,.9),away*smoothstep(.5,1.2,length(sunSlope)));
  }
  // Between the last of the sun and the first of the moon, the open sky
  // lights sheltered and exposed ground alike.
  lit=mix(.84,lit,evening.z);
  #endif
  // Grazing sunlight contributes almost nothing on upright panels.
  // A single shadow texel from a rail can otherwise cover a whole door.
  if(material==5 || material==6)lit=mix(.94,lit,smoothstep(.12,.55,direct));
  // Upright posts, ladders and crates receive mostly skylight. Fade out
  // the unstable grazing comparison while retaining shadows on their tops.
  if(prop)lit=mix(.68,lit,smoothstep(.04,.32,direct));
  if(material==4)lit=mix(.57,lit,smoothstep(.02,.39,direct));
  if(material==11)lit=mix(.69,lit,smoothstep(.12,.65,min(1.-color.r,direct)));
  else if(material==8 || material==14)lit=mix(.52,lit,smoothstep(.02,.45,direct));
  // A hat brim or a thin bed rail covers several shadow samples on
  // a vertical face. Keep skylight independent of that overhead mask.
  // Faces still turn away from the sun, and cast full shadows on land.
  if(material==26 || material==27){
    float sunlit=smoothstep(.18,.85,direct);
    float shade=material==26?.46:.57;
    lit=mix(.96,shade+(1.-shade)*lit,sunlit);
  }
  if(material==11)direct=mix(direct,1.-color.r,.48);
  bool rotor=material==7 || (material==6 && vapor.x>.5);
  vec3 paint=c;
  #ifdef FULL_MOON
  if(dusk<1.){
  #endif
  ${daylight}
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
  ${waterLight}
  ${reflections}
  ${headlights}
  // Lit paint with a slow emissive pulse. Keep some of the underlying
  // surface and shadow visible even at the brightest point.
  float alpha=material==7?vapor.z:material==6?.44+vapor.z:swinging?.31:1.;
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
  #ifndef LARGE_REGION
  // The open end of the bore borrows skylight. The lights along the two
  // kerbs wash the lining and pavement, even when the truck lights are off.
  float bore=world.y-${tunnel.mouth}.;
  float wall=abs(world.x-${tunnel.x}.);
  if(bore>0. && wall<3.1 && world.z<6.61){
    float shade=smoothstep(1.,${tunnel.end-tunnel.mouth}.,bore);
    float side=abs(wall-2.82);
    float lamp=max(0.,abs(mod(bore+.25,4.)-2.)-.75);
    float h=world.z-3.41;
    float pool=1./(1.+side*side+(.47*h*h)+lamp*lamp*2.5);
    float facing=clamp(.43+.57*dot(n,normalize(vec3(${tunnel.x}.-world.x,lamp+.01,-h))),.37,1.);
    // Preserve the truck and driver in the last pool of light.
    if(roadEye.z>0. && (material==5 || material==6 || material==26 || material==27))
      shade*=mix(.43,1.,smoothstep(1.8,5.,distance(viewer,world)));
    float day=1.;
    #ifdef FULL_MOON
    day-=dusk;
    #endif
    c=mix(c,vec3(.025,.048,.083)+day*vec3(.036,.055,.075),shade);
    c+=vec3(.353,.214,.077)*pool*facing;
    c+=vec3(.097,.115,.143)*day*shade*smoothstep(46.,235.,length(eye));
  }
  #ifdef FULL_MOON
  // Keep the name legible under the two lamps tucked into the coping.
  if(dusk>0. && material==8 && abs(bore+.14)<.23 && wall<6. && world.z>5.8){
    vec2 sign=vec2((wall-2.63)*.291,(world.z-8.47)*.554);
    float light=dusk*(1.-smoothstep(8.56,8.7,world.z))*(1.-smoothstep(.12,1.73,dot(sign,sign)));
    c+=color*vec3(.92,.67,.34)*light;
  }
  #endif
  #endif
  ${atmosphere}
  float eyeRange=flightView.w;
  if(flightView.z>0. && length(eye)>eyeRange*.5){
    vec3 ray=normalize((world-center)*lens-vec3(azimuth.yx*elevation.y,elevation.x));
    c=mix(c,skyColor(ray),flightView.z*smoothstep(eyeRange*.5,eyeRange,length(eye)));
  }
  pixel=vec4(c,alpha*opacity);
}
void main(){
  shade();
  if(ridgePass>0 || ridgePass==-2){
    if(ridgePass>0){
      float focus=focusWeight();
      pixel.a=1.-min(1.,(1.-pixel.a)*mix(1.,.38+.82*focus,smoothstep(0.,.23,pixel.a)));
    }
    pixel.rgb=mix(texelFetch(behindObject,ivec2(gl_FragCoord.xy),0).rgb,pixel.rgb,pixel.a);
    pixel.a=1.;
  }else if(foregroundFade>0.){
    float fade=foregroundFade;
    if(bankPass>0){
      float rear=dot(world.xy-viewer.xy,azimuth.yx);
      float h=world.z-max(viewer.z,swimLevel);
      // Keep the outline of distant banks. When the eye is inside
      // rock, clear the near face and its loose stones together.
      // A wide walking view pulls the eye much farther back. Limit
      // the full fade to the last few metres so trees keep their hill.
      float nearEye=gl_FragCoord.w*min(1.,20.*lens);
      float through=roadEye.w==2.?smoothstep(1.29,2.31,gl_FragCoord.w):smoothstep(1.9,3.6,nearEye);
      if(material==0 || (gl_FrontFacing && roadEye.w==2.))through=1.;
      fade*=max(through,focusWeight())*smoothstep(0.,.44,rear)*(1.+.09*through);
      if(material!=0)fade*=smoothstep(.02,.31,h);
    }else{
      // Clear the view through the middle of a blocker. Retain its
      // silhouette outside the subject and avoid stacking its panels.
      float focus=focusWeight();
      fade*=1.+.075*focus+.11*smoothstep(1.7,4.,gl_FragCoord.w);
      // During a fast turn a single bough can fill the lens while
      // the rest of its tree is only just beginning to fade.
      if(material==4 && roadEye.w==1.){
        float close=smoothstep(4.,9.,gl_FragCoord.w);
        fade=max(fade,.96*max(close,focus*focus)*smoothstep(0.,.8,fade));
      }
    }
    pixel.rgb=mix(pixel.rgb,texelFetch(behindObject,ivec2(gl_FragCoord.xy),0).rgb,fade);
  }
}`

// Intersect the line to the eye with the portal. Viewed from the
// road, preserve the uncut mountain above and beside the entrance.
// From inside, only open a section once the lining screens the pilot.
function portalCover(v: View, x: number, y: number, z: number, lens: number) {
  const front = tunnel.mouth - .5
  if (z > 5 || y < front - 90 || y > tunnel.back || Math.abs(x - tunnel.x) > 12) return 0
  const reach = 1 / Math.max(.001, lens)
  const dx = v.centerX - x + v.s * v.cos * reach
  const dy = v.centerY - y + v.c * v.cos * reach
  const eyeZ = v.centerZ + v.sin * reach
  const stop = y + dy
  if (y <= front && (dy <= 0 || stop <= front - 2)) return 0
  // The eye can be inside the open bore. Allow room at the walls,
  // vault and far end for the corners of the near plane.
  const margin = Math.min(2.8, Math.max(1.35, .15 * reach))
  const lateral = 1 + (Math.abs(x + dx - tunnel.x) - 2.8) / margin
  const outside = Math.max(Math.min(lateral, 1), ease((eyeZ - 5.42) / 1.14), ease((stop - tunnel.back + 2) / 1.35))
  if (y > front && stop >= front) return outside
  const t = (front - y) / dy
  const side = Math.abs(x - tunnel.x + dx * t)
  const h = z + 1.4 + t * (eyeZ - z - 1.4)
  if (y > front) return ease((Math.hypot(side, Math.max(0, h - 3.6)) - 1.15) / 1.58)
  return outside * ease((stop - front + 2) / 1.7) * ease((12 - side) / 5.1) * ease((11.2 - h) / 3)
}

// A buried eye needs a complete section through the rock. Above the
// mountain, restore the hillside outside a small opening over the pilot.
// Sample across the lens so a narrow crest cannot flip the entire view.
function portalExterior(v: View, lens: number, height: typeof terrainHeight) {
  if (!lens) return 1
  const eye = v.centerZ + v.sin / lens
  if (eye <= tunnel.roof) return 0
  const reach = v.cos / lens
  let clear = 0
  for (let i = -3; i <= 3; i++) {
    const dx = reach * (v.s + v.c * i * .055), dy = reach * (v.c - v.s * i * .055)
    const roof = Math.max(tunnel.roof, height(v.centerX + dx, v.centerY + dy))
    clear += ease((eye - roof) / Math.max(3, reach * .29))
  }
  return clear / 7
}

export function createRenderer(gl: WebGL2RenderingContext, region?: Region, lighting: boolean | 'cycle' = false,
  highShadows = true, scenery?: ReturnType<typeof sceneryBlocks>) {
  const night = !!lighting && !region
  // The shadow direction, also used for cell bounds. In the evening the
  // surfaces are shaded from their own, see eveningLight.
  let { x: sunX, y: sunY } = sunlight
  let lowSun = eveningLight(0)
  let groundZ = 0, groundTime = -Infinity
  const defines = (night ? '\n#define FULL_MOON' : '') +
    (region ? '\n#define LARGE_REGION' : '')
  const ridgeHeight = region?.terrainHeight ?? terrainHeight
  // Submit the startup programs together. Checking each shader's status
  // immediately forces the render thread to wait on the GPU process.
  function compile(fs: string, vs = vertex) {
    const program = gl.createProgram()
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const shader = gl.createShader(kind)!
      gl.shaderSource(shader, source.replace('#version 300 es', '#version 300 es' + defines))
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    return program
  }
  function link(fs: string, vs = vertex) {
    return uniforms(compile(fs, vs))
  }
  function uniforms(program: WebGLProgram) {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const logs = gl.getAttachedShaders(program)?.map(shader => gl.getShaderInfoLog(shader)) ?? []
      const reason = [gl.getProgramInfoLog(program), ...logs].filter(Boolean).join('\n')
      gl.deleteProgram(program)
      throw Error(reason || 'Link error')
    }
    gl.useProgram(program)
    const u = (name: string) => gl.getUniformLocation(program, name)
    return {
      program,
      radius: u('radius'),
      lightCenter: u('lightCenter'),
      sunSlope: u('sunSlope'),
      evening: u('evening'),
      dusk: u('dusk'),
      meteor: u('meteor'),
      roomLights: u('roomLights'),
      projection: u('projection'),
      lens: u('lens'),
      depthScale: u('depthScale'),
      roadEye: u('roadEye'),
      flightView: u('flightView'),
      ridgeExit: u('ridgeExit'),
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
      treeEye: u('treeEye'),
      treeSize: u('treeSize'),
      visibilityProbe: u('visibilityProbe'),
      pilotAxis: u('pilotAxis'),
      pilotRadius: u('pilotRadius'),
    }
  }
  const screenTriangle = `#version 300 es
void main(){
  gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
}`
  const shadowProgram = compile(`#version 300 es
precision highp float;
uniform vec2 lightCenter;
uniform float radius;
${light}
${canopyShade}`)
  const skyProgram = compile(skyFragment, skyVertex)
  const roomProgram = compile(roomFragment)
  const glassProgram = compile(windowFragment)
  const mirrorProgram = compile(mirrorFragment)
  const valleyProgram = compile(fragment)
  // Fading a roof or highlighting a job can happen on the very first
  // camera turn. Queue those links before the terrain work, not in draw().
  const blendProgram = compile(`#version 300 es
precision highp float;
uniform sampler2D landing;
uniform vec4 aperture;
uniform float opacity;
out vec4 pixel;
void main(){
  // Blend a narrow view through the roof when looking down from outside.
  float d=length(gl_FragCoord.xy-aperture.xy)*aperture.z;
  float fade=1.-aperture.w*smoothstep(1.45,6.8,d);
  pixel=vec4(texelFetch(landing,ivec2(gl_FragCoord.xy),0).rgb,opacity*fade);
}`, screenTriangle)
  const edgeProgram = compile(outlineFragment, screenTriangle)
  gl.flush()
  const marks = region ? new Uint8Array(2) : bakeSurface()
  const { data, blocks, water, parts: terrainParts } = scenery ?? sceneryBlocks(region ? [] : landscape(marks))
  const tiles = tileStream(gl, region ?? (night ? moonBuildings : lakeBuildings))
  const shadow = uniforms(shadowProgram)
  gl.uniform1i(shadow.depth, 1)
  const sky = uniforms(skyProgram)
  let mine: {
    pass: ReturnType<typeof link>
    buffer: WebGLBuffer
    count: number
    lamp: WebGLUniformLocation | null
    lampOrigin: WebGLUniformLocation | null
    patient: WebGLUniformLocation | null
    winchLight: WebGLUniformLocation | null
    cutaways: ReturnType<typeof mineCutaways>
    cuts: WebGLUniformLocation | null
    cutCount: WebGLUniformLocation | null
    fading: WebGLUniformLocation | null
    exitView: WebGLUniformLocation | null
  } | undefined
  function snapshot(unit: number = gl.TEXTURE5) {
    const texture = gl.createTexture()
    gl.activeTexture(unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    return { texture, unit, width: 0, height: 0 }
  }
  function copyScene(target: ReturnType<typeof snapshot>, rect?: WindowRect) {
    gl.activeTexture(target.unit)
    gl.bindTexture(gl.TEXTURE_2D, target.texture)
    if (target.width !== gl.drawingBufferWidth || target.height !== gl.drawingBufferHeight) {
      target.width = gl.drawingBufferWidth
      target.height = gl.drawingBufferHeight
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, target.width, target.height, 0, gl.RGB, gl.UNSIGNED_BYTE, null)
    }
    const { left, bottom, width, height } = rect ?? { left: 0, bottom: 0, width: target.width, height: target.height }
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, left, bottom, left, bottom, width, height)
  }
  function scissor(rect: WindowRect) {
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(rect.left, rect.bottom, rect.width, rect.height)
  }
  let shaftView: ReturnType<typeof snapshot> | undefined
  // Mix the two finished views once, without stacking opacity through
  // layers of walls and furniture. Only allocate a copy when needed.
  function sceneBlend() {
    const { program } = uniforms(blendProgram)
    const opacity = gl.getUniformLocation(program, 'opacity')
    const aperture = gl.getUniformLocation(program, 'aperture')
    gl.uniform1i(gl.getUniformLocation(program, 'landing'), 5)
    // Both views of a doorway can contain faded scenery. Keep the first
    // view intact while resolving foreground objects in the second.
    const scene = snapshot()
    let background: ReturnType<typeof snapshot> | undefined
    return {
      capture(foreground = false, rect?: WindowRect) {
        const target = foreground ? (background ??= snapshot()) : scene
        copyScene(target, rect)
      },
      mix(amount: number, opening?: number[]) {
        gl.useProgram(program)
        gl.activeTexture(gl.TEXTURE5)
        gl.bindTexture(gl.TEXTURE_2D, scene.texture)
        gl.uniform1f(opacity, amount)
        gl.uniform4fv(aperture, opening ?? [0, 0, 0, 0])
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
  const blend = sceneBlend()
  const rooms = uniforms(roomProgram)
  const sources = gl.getUniformLocation(rooms.program, 'sources[0]')
  const bedside = gl.getUniformLocation(rooms.program, 'alarmLamp')
  const glass = uniforms(glassProgram)
  const windows = windowView(gl, glass.program)
  const mirror = uniforms(mirrorProgram)
  const valley = uniforms(valleyProgram)
  const passage = gl.getUniformLocation(valley.program, 'passage')
  gl.uniform1i(gl.getUniformLocation(valley.program, 'rockShaft'), 12)
  const transparency = gl.getUniformLocation(valley.program, 'transparency')
  gl.uniform1i(gl.getUniformLocation(valley.program, 'furnishings'), 9)
  const foregroundFade = gl.getUniformLocation(valley.program, 'foregroundFade')
  const subjectArea = gl.getUniformLocation(valley.program, 'subjectArea')
  const detailRange = gl.getUniformLocation(valley.program, 'detailRange')
  const ridgePass = gl.getUniformLocation(valley.program, 'ridgePass')
  const portal = gl.getUniformLocation(valley.program, 'insideRock')
  const bankPass = gl.getUniformLocation(valley.program, 'bankPass')
  const behindObject = gl.getUniformLocation(valley.program, 'behindObject')
  gl.uniform1i(gl.getUniformLocation(valley.program, 'shadowMap'), 1)
  const closeSampler = gl.getUniformLocation(valley.program, 'closeMap')
  const grids = new Float32Array(3 * radii.length)
  const atlas = gl.getUniformLocation(valley.program, 'grids[0]')
  const closeLight = gl.getUniformLocation(valley.program, 'closeLight')
  gl.uniform1i(gl.getUniformLocation(valley.program, 'surface'), 2)
  gl.uniform1i(gl.getUniformLocation(valley.program, 'brushes'), 3)
  const lamps = night ? gl.createTexture() : null
  const switches = night ? gl.getUniformLocation(valley.program, 'switches[0]') : null
  const occupied = new Int32Array(lightCapacity)
  const roomLights = new Float32Array(4)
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
    }, highShadows)
  const grass = region ? undefined : meadow(gl, marks)
  const contact = contactShade(gl, fs => link(fs, screenTriangle).program)
  const stream = new LiveMesh()
  const paintGoal = goalPainter()
  const focusOn = missionFocus()
  let mask: ReturnType<typeof depthTarget> | undefined
  function outlineProgram() {
    const pass = uniforms(edgeProgram)
    const u = (name: string) => gl.getUniformLocation(pass.program, name)
    gl.uniform1i(u('silhouette'), 7)
    return { ...pass, bounds: u('bounds'), opacity: u('opacity'), stroke: u('stroke'), tint: u('tint') }
  }
  const edge = outlineProgram()
  function drawOutline(data: ArrayLike<number>, start: number, end: number, v: View, time: number, focus: { slot?: Goal['slot']; opacity: number }) {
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
  const section = gl.createBuffer()!
  let sectionData = new Float32Array(20)
  const terrain = gl.createBuffer(),
    actor = gl.createBuffer()
  const ranges = rangeList(gl)
  const reflection = waterMirror(gl, mirror.program, valley.program, blocks, ranges)
  const blockers = foreground()
  const fades = objectFades()
  const landscapeFade = terrainFades()
  let flightFrame: { source: Flight; time: number; angle: number } | undefined
  const treeCover = new Map<Tree, number>()
  const cliffs = terrainParts.filter(part => part.cliff)
  gl.bindBuffer(gl.ARRAY_BUFFER, terrain)
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  const instances = gl.createBuffer()
  // Keep the full triangles for foreground ray tests.
  const species = [0, 1, 2].map(kind => {
    const { vertices, indices, levels } = packSpecies(kind)
    const buffer = gl.createBuffer(), elements = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
    return { buffer, elements, levels, mesh: new Float32Array(treeMesh(kind).data) }
  })
  const groves = region ? streamedPatches(region.grove) : forestPatches(trees)
  type FadedRange = { buffer: WebGLBuffer; first: number; count: number; opacity: number }
  const deferred: (FadedRange & { tree?: Tree; level?: number })[] = []
  const overlays: (FadedRange & { weight: number })[] = []
  const candidates: Tree[] = []
  let behindRidge = false
  const forest = forestLists()
  function gather(v: View, eye: TreeEye, x: number, y: number, closeX: number, closeY: number, ridge: number, dt: number,
    reflected?: View, mirrorEye?: TreeEye, inMirror?: BoxTest) {
    const lens = inverseFocal(v)
    candidates.length = 0
    behindRidge = false
    if (!ridge || !Number.isFinite(dt)) treeCover.clear()
    forest.clear()
    const slope = Math.max(Math.abs(sunX), Math.abs(sunY))
    const long = slope > longShadowSlope
    const halfWidth = v.w * (.5 + panMargin), halfHeight = v.h * (.52 + panMargin)
    const active = fades.active.size
    for (const grove of groves(v, reflected, long ? { x: sunX, y: sunY } : undefined)) {
      for (const t of grove) {
        // A branch just beyond the frame can be across the lens by
        // the next sample. Start its fade before submitting the tree.
        const hit = blockers.tree(t, species[t.kind].mesh)
        const { kind } = t, middle = t.z + t.h * .5, scale = t.h / 8
        const wide = treeReach(t.h)
        if (inMirror && mirrorEye && inMirror(t.x, t.y, middle, wide, wide, wide)) {
          const level = Math.max(reflectionLevel[kind], treeLevel(treeSize(mirrorEye, t.x, t.y, t.z, t.h), kind))
          forest.push('reflection', kind, level, t.x, t.y, t.z, scale)
        }
        // The same test as inFrame, shared between the tree and its shadow.
        const dx = t.x - v.centerX, dy = t.y - v.centerY, dz = middle - v.centerZ
        const front = dx * v.s + dy * v.c, side = Math.abs(dx * v.c - dy * v.s)
        const down = Math.abs(front * v.sin - dz * v.cos), near = 1 - lens * (front * v.cos + dz * v.sin)
        const crown = crownMargin(t.h), far = (near + crown * lens) / v.zoom
        const seen = side <= halfWidth * far + crown && down <= halfHeight * far + crown
        // A tree out of frame can still throw a long shadow into it.
        if (!seen && !(long && inFrame(v, t.x - sunX * t.h * .5, t.y - sunY * t.h * .5, t.z,
          crown + t.h * .5 * slope, panMargin))) continue
        // Submit each caster only to the maps that can show its shadow.
        const u = t.x - sunX * t.z, b = t.y - sunY * t.z
        const margin = 1 + t.h * (.48 + slope)
        if (Math.abs(u - closeX) <= closeRadius + margin && Math.abs(b - closeY) <= closeRadius + margin)
          forest.push('close', kind, 0, t.x, t.y, t.z, scale)
        const reach = Math.max(Math.abs(u - x), Math.abs(b - y))
        if (reach - margin <= radii[3]) for (let i = 0; i < radii.length; i++)
          if (castsInto(i, reach, margin)) forest.push(i, kind, cascadeLevel[i], t.x, t.y, t.z, scale)
        if (!seen) continue
        // The upper face of a steep bank can turn away from the eye even
        // beside the aircraft, outside the foreground cut. Probe the ray
        // from the root toward the eye. Fade only nearby trees on that
        // hidden face, keeping distant silhouettes and both shadow maps.
        let cover = 0
        if (ridge && t.z > 0) {
          const ahead = lens * front
          if (ahead > -0.5) {
            const rise = ridgeHeight(t.x - dx * lens + v.s * v.cos, t.y - dy * lens + v.c * v.cos)
              - t.z - (v.centerZ - t.z) * lens - v.sin
            cover = ridge * ease(rise * 4) * ease(2 + 4 * ahead)
          }
          const prior = treeCover.get(t) ?? 0
          cover = fadeToward(prior, cover, dt)
          if (cover) {
            treeCover.set(t, cover)
            if (cover < 1) behindRidge = true
          } else if (prior) treeCover.delete(t)
        }
        // Only its shadow reaches into the frame.
        const span = (near + wide * lens) / v.zoom
        if (side > halfWidth * span + wide || down > halfHeight * span + wide) continue
        const level = treeLevel(treeSize(eye, t.x, t.y, t.z, t.h), kind)
        // Carry a one-based index until the whole forest has been tested.
        const selected = hit || (active && fades.active.has(t)) ? candidates.push(t) : 0
        forest.push('color', kind, level, t.x, t.y, t.z, scale, cover, selected)
      }
    }
  }
  function uploadGroves(f: Flight, v: View, ridge: number) {
    if (candidates.length || ridge) for (let kind = 0; kind < species.length; kind++) for (let level = 0; level < treeLevels; level++) {
      const { data, length } = forest.list('color', kind, level)
      for (let k = 0; k < length; k += stride) {
        if (data[k + 5]) {
          const tree = candidates[data[k + 5] - 1]
          const opacity = fades.opacity.get(tree)
          // An individual tree replay loses the root's ridge test. Keep
          // both fades on the same instance when looking through a hill.
          if (opacity === undefined) data[k + 5] = 0
          else if (ridge) data[k + 5] = 1 - opacity
          else {
            data[k + 5] = 1
            deferred.push({ buffer: species[kind].buffer, first: 0, count: 0, opacity, tree, level })
          }
        }
        // Only roots between the helicopter and the camera, or on a
        // hidden face, can fade. List those again for both replays.
        if (!ridge || data[k + 4] >= 1) continue
        const rear = (data[k] - f.x) * v.s + (data[k + 1] - f.y) * v.c
        if (rear < -1 && !data[k + 4] && !data[k + 5]) continue
        forest.copy('ridge', kind, level, data, k)
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, instances)
    gl.bufferData(gl.ARRAY_BUFFER, forest.pack(), gl.STREAM_DRAW)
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
      if (f !== flight) fades.reset()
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
        if (part.first > first) ranges.add(first, part.first - first)
        const from = Math.max(first, part.first)
        first = Math.min(end, part.end)
        const range = { buffer: bound, first: from, count: first - from, opacity }
        if (own !== undefined && own < opacity) overlays.push({ ...range, weight: own / opacity })
        else deferred.push(range)
      }
    }
    if (first < end) ranges.add(first, end - first)
  }
  // Draw only the runs this pass can see, in their original order.
  function drawRuns(runs: Runs, first: number, count: number, test: BoxTest, parts: Part[], separate: boolean) {
    if (count > 0) visitRuns(runs, first, first + count, test, (from, length) => drawBatch(from, length, parts, separate))
    ranges.flush()
  }
  // Use the shorter list for a distant building. While any part of it fades,
  // draw it in full so the ranges line up with the ones set aside.
  type Batch = { buffer: WebGLBuffer; first?: number; count: number; parts: Part[]; runs: Runs; lists?: DetailLists }
  function drawTile(t: Batch, box: ReturnType<typeof tileBox>, level: number, test: BoxTest, separate: boolean) {
    if (!test(box.x, box.y, box.z, box.dx + .5, box.dy + .5, box.dz + .5)) return
    const list = t.first === undefined && t.lists?.[level]
    if (list && !(separate && t.parts.some(p => fades.opacity.has(p.key) || p.facade && fades.opacity.has(p.facade)))) {
      visitRuns(list.runs, list.first, list.end, test, ranges.add)
      ranges.flush()
    } else drawRuns(t.runs, t.first ?? 0, t.count, test, t.parts, separate)
  }
  const tileBox = (t: { left: number; right: number; top: number; bottom: number; lo: number; hi: number }) => ({
    x: (t.left + t.right) / 2, y: (t.top + t.bottom) / 2, z: (t.lo + t.hi) / 2,
    dx: (t.right - t.left) / 2, dy: (t.bottom - t.top) / 2, dz: (t.hi - t.lo) / 2,
  })
  let posed: ReturnType<typeof liveRuns> | undefined
  function uploadActors(live: Float32Array) {
    gl.bindBuffer(gl.ARRAY_BUFFER, actor)
    gl.bufferData(gl.ARRAY_BUFFER, live, gl.STREAM_DRAW)
    return posed = liveRuns(live, posed)
  }
  function bind(buffer: WebGLBuffer) {
    bound = buffer
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0)
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 12)
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 20, 16)
  }
  function bindTree(kind: number) {
    const { buffer, elements } = species[kind], bytes = treeStride * 4
    bound = buffer
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, bytes, 0)
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, bytes, 12)
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, bytes, 16)
    gl.vertexAttribPointer(5, 4, gl.FLOAT, false, bytes, 20)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements)
  }
  function drawGroves(pass: ForestPass, uniforms: typeof valley, eye: TreeEye, firstPerson = false) {
    let started = false
    for (let kind = 0; kind < species.length; kind++) {
      let ready = false
      for (let level = 0; level < treeLevels; level++) {
        const { start, length } = forest.list(pass, kind, level)
        if (!length) continue
        if (!started) {
          started = true
          gl.uniform4f(uniforms.treeEye, eye.x, eye.y, eye.z, eye.lens)
          gl.enableVertexAttribArray(5)
          for (const i of [3, 4]) {
            gl.enableVertexAttribArray(i)
            gl.vertexAttribDivisor(i, 1)
          }
        }
        // The screen projection flips Y, so the outside winds clockwise.
        // Only broadleaf crowns are closed. Keep the view double-sided
        // inside the canopy, for the open pine skirts and in the mirror.
        const cull = kind === 2 && !firstPerson && (pass === 'color' || pass === 'ridge')
        if (!ready) {
          ready = true
          bindTree(kind)
          gl.bindBuffer(gl.ARRAY_BUFFER, instances)
          if (cull) {
            gl.enable(gl.CULL_FACE)
            gl.cullFace(gl.FRONT)
          }
        }
        gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride * 4, start * 4)
        gl.vertexAttribPointer(4, 2, gl.FLOAT, false, stride * 4, start * 4 + 16)
        gl.uniform2f(uniforms.treeSize, eye.scale, slideStep(kind, level, pass))
        const { first, count } = species[kind].levels[level]
        gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, first * Uint16Array.BYTES_PER_ELEMENT, length / stride)
      }
      if (ready && kind === 2) {
        gl.cullFace(gl.BACK)
        gl.disable(gl.CULL_FACE)
      }
    }
    if (!started) return
    gl.disableVertexAttribArray(5)
    for (const i of [3, 4]) {
      gl.disableVertexAttribArray(i)
      gl.vertexAttribDivisor(i, 0)
    }
  }
  // An eye buried in a hill can see through the underside of the world.
  // Seal that opening with a separate interior surface. The surveyed
  // terrain, props and shadow casters keep their original geometry.
  function drawSection(v: View, x: number, y: number, z: number, rock: boolean, bore: boolean) {
    const radius = v.w / v.zoom
    let n = 0
    function vertex(u: number, w: number, h: number) {
      sectionData[n++] = u
      sectionData[n++] = w
      sectionData[n++] = h
      sectionData[n++] = rock ? 0xb57883 : bore ? 0x283135 : 0x008080 // slope, hollow, exposure
      sectionData[n++] = rock ? 11 : bore ? 0 : 1
    }
    if (rock) {
      // At most four grid crossings per metre plus both endpoints.
      const capacity = 10 * (Math.ceil(radius * 4) + 6)
      if (sectionData.length < capacity) sectionData = new Float32Array(capacity)
      ridgeSection(v, x, y, radius, ridgeHeight, (u, w, top) => {
        vertex(u, w, -500)
        vertex(u, w, top)
      })
    } else {
      // Beneath a blind bend the road bed can end inside the near plane.
      // Back only empty samples there, below the support at the tyres.
      const r = radius + 1 / inverseFocal(v)
      vertex(x - r, y - r, z - .12)
      vertex(x + r, y - r, z - .12)
      vertex(x - r, y + r, z - .12)
      vertex(x + r, y + r, z - .12)
    }
    bind(section)
    gl.bufferData(gl.ARRAY_BUFFER, sectionData, gl.STREAM_DRAW, 0, n)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, n / 5)
  }
  function drawForeground(bank: number, drawBank: () => void, treeCount: number, eye: TreeEye, ridge?: () => void) {
    // Mix every layer against the same clear view. A passenger remains
    // visible through the glass, but multiple panels never stack opacity.
    // Normal depth writes preserve the obstruction for the next query.
    blend.capture(true)
    gl.useProgram(valley.program)
    gl.uniform1i(behindObject, 5)
    if (ridge) {
      gl.uniform1i(ridgePass, 1)
      ridge()
      gl.uniform1i(ridgePass, 0)
    }
    // A near hillside can cover the bottom of a whole fading tree.
    // Resolve the tree first so its tip never floats above a clear road.
    function obstacles(start: number, end: number) {
      for (let i = start; i < end; i++) {
        const { buffer, first, count, opacity, tree, level = 0 } = deferred[i]
        gl.uniform1f(foregroundFade, 1 - opacity)
        if (tree) {
          const shape = species[tree.kind].levels[level]
          bindTree(tree.kind)
          gl.enableVertexAttribArray(5)
          gl.vertexAttrib4f(3, tree.x, tree.y, tree.z, tree.h / 8)
          gl.uniform4f(valley.treeEye, eye.x, eye.y, eye.z, eye.lens)
          gl.uniform2f(valley.treeSize, eye.scale, slideStep(tree.kind, level))
          gl.drawElements(gl.TRIANGLES, shape.count, gl.UNSIGNED_SHORT, shape.first * Uint16Array.BYTES_PER_ELEMENT)
          gl.vertexAttrib4f(3, 0, 0, 0, 0)
          gl.disableVertexAttribArray(5)
        } else {
          if (bound !== buffer) bind(buffer)
          gl.drawArrays(gl.TRIANGLES, first, count)
        }
      }
    }
    if (treeCount) {
      obstacles(0, treeCount)
      blend.capture(true)
    }
    if (bank) {
      gl.uniform1i(bankPass, 1)
      gl.uniform1f(foregroundFade, .9 * bank)
      drawBank()
      gl.uniform1i(bankPass, 0)
      // The sand above the waterline may itself be behind a fading
      // wall. Composite the wall over the finished bank, never over
      // the submerged triangles in the earlier depth pass.
      if (deferred.length > treeCount || overlays.length) blend.capture(true)
    }
    obstacles(treeCount, deferred.length)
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
  function drawMine(f: Flight, v: View, wind: number, dusk: number, entering: boolean, light = 0, source = f, backdrop = false, goal?: Goal) {
    if (!mine) {
      const pass = link(mineFragment, mineVertex)
      gl.uniform1i(gl.getUniformLocation(pass.program, 'canyon'), 5)
      const vertices = mineModel(new Mesh())
      const buffer = gl.createBuffer()!
      bind(buffer)
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
      mine = {
        pass, buffer, count: vertices.length / 5,
        lamp: gl.getUniformLocation(pass.program, 'lamp'),
        lampOrigin: gl.getUniformLocation(pass.program, 'lampOrigin'),
        patient: gl.getUniformLocation(pass.program, 'patient'),
        winchLight: gl.getUniformLocation(pass.program, 'winchLight'),
        cutaways: mineCutaways(),
        cuts: gl.getUniformLocation(pass.program, 'cuts[0]'),
        cutCount: gl.getUniformLocation(pass.program, 'cutCount'),
        fading: gl.getUniformLocation(pass.program, 'fading'),
        exitView: gl.getUniformLocation(pass.program, 'exitView'),
      }
    }
    const { pass, buffer, count } = mine
    const p = f.pilot
    const lens = inverseFocal(v)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    // A cut through the near wall can see past the far lip. Preserve
    // that view, but give the underground geometry its own depth.
    if (backdrop) gl.clear(gl.DEPTH_BUFFER_BIT)
    else {
      gl.clearColor(.034, .054, .084, 1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.clearColor(...horizon, 1)
    }
    gl.useProgram(pass.program)
    // Views through the shaft share the actor buffer, but only the
    // underground camera owns the rescue route and patient outline.
    const focus = !entering && focusOn(f, goal)
    stream.subject = focus ? focus.subject : undefined
    const cue = goal && paintGoal(goal, v, f.time)
    const people = helicopter(f, wind, v, stream, gl.drawingBufferWidth / v.w, false, false, cue)
    gl.uniform3f(pass.viewer, p.x, p.y, p.z)
    const lamp = stream.headlamp
    const origin = lamp?.origin ?? stream.head
    gl.uniform4f(mine.lampOrigin, ...origin, lamp?.power ?? 0)
    const guest = f.staff.find(belowRidge)
    gl.uniform3f(mine.patient, guest?.x ?? 0, guest?.y ?? 0, guest?.z ?? 0)
    const winch = f.carry?.winch
    if (winch?.site.shaft) {
      const beam = ease(winch.rig / .64) * (1 - ease((p.z - chimney.floor) / 9))
      const rope = (f.mine.hoist ?? p.rappel)?.tail
      const reach = rope ? ease((chimney.z - rope.p[rope.n][2]) / (chimney.z - chimney.floor - 2.5)) : 0
      gl.uniform2f(mine.winchLight, beam, reach)
    } else gl.uniform2f(mine.winchLight, 0, 0)
    // The views through the openings must never advance or replace
    // the history of the camera following the pilot.
    const cuts = entering ? undefined : mine.cutaways(f, v, source)
    gl.uniform1i(mine.fading, 0)
    gl.uniform1i(mine.cutCount, cuts?.count ?? 0)
    if (cuts) gl.uniform4fv(mine.cuts, cuts.data, 0, cuts.count * 12)
    gl.uniform1f(mine.exitView, light)
    if (entering) gl.uniform4f(mine.lamp, Math.cos(p.yaw), Math.sin(p.yaw), -.32, 3)
    else if (v.firstPerson) gl.uniform4f(mine.lamp, -v.s * v.cos, -v.c * v.cos, -v.sin, 1)
    else if (lamp && (f.fall || p.travel.mode === 'climb' || p.travel.mode === 'abseil' ||
        p.travel.mode === 'rappel' || p.travel.mode === 'hoist'))
      gl.uniform4f(mine.lamp, lamp.target[0] - origin[0], lamp.target[1] - origin[1], lamp.target[2] - origin[2], 0)
    else gl.uniform4f(mine.lamp, Math.cos(p.yaw), Math.sin(p.yaw), -.32, 0)
    gl.uniform3f(pass.center, v.centerX, v.centerY, v.centerZ)
    gl.uniform2f(pass.elevation, v.sin, v.cos)
    gl.uniform2f(pass.azimuth, v.c, v.s)
    gl.uniform1f(pass.lens, lens)
    gl.uniform1f(pass.depthScale, v.firstPerson ? .075 : .02 + lens * .12)
    gl.uniform2f(pass.projection, 2 * v.zoom / v.w, -2 * v.zoom / v.h)
    gl.uniform1f(pass.clock, f.time)
    gl.uniform1f(pass.dusk, dusk)
    bind(buffer)
    gl.drawArrays(gl.TRIANGLES, 0, count)
    bind(actor)
    gl.bufferData(gl.ARRAY_BUFFER, people, gl.STREAM_DRAW)
    // Keep the depth of the floor, the ladder and the gate for the
    // whole party. Only omit the near pilot from a view through the door.
    const end = entering && !(inChimney(source.pilot) && p.z < chimney.z) ? stream.pilotStart : v.firstPerson ? stream.bodyStart : stream.length
    gl.drawArrays(gl.TRIANGLES, 0, end / 5)
    if (focus && stream.subjectEnd > stream.subjectStart && stream.subjectEnd <= end)
      drawOutline(people, stream.subjectStart, stream.subjectEnd, v, f.time, focus)
    if (cuts && cuts.count > 1) {
      // Resolve only changing surfaces against the finished solid view.
      // The nearest face wins, so the back of a post, its iron shoe and
      // the lamp behind it don't stack opacity over the pilot.
      blend.capture(true)
      gl.useProgram(pass.program)
      gl.uniform1i(mine.fading, 1)
      bind(buffer)
      gl.drawArrays(gl.TRIANGLES, 0, count)
      bind(actor)
      gl.drawArrays(gl.TRIANGLES, 0, end / 5)
    }
  }

  function lookIn(f: Flight, v: View, wind: number, dusk: number) {
    const view = doorwayView(v, chimney, chimney.inside)
    const rect = chimneyWindow(view, gl.drawingBufferWidth, gl.drawingBufferHeight)
    if (!rect) return 0
    scissor(rect)
    drawMine(gallerySide(f), view, wind, dusk, true, 0, f)
    gl.disable(gl.SCISSOR_TEST)
    copyScene(shaftView ??= snapshot(gl.TEXTURE12), rect)
    return rect.amount
  }

  return {
    highShadows(enabled: boolean) { highShadows = enabled },
    draw: function draw(f: Flight, v: View, wind = 0, reduced = false, goal?: Goal,
      exit?: typeof chimney, crop?: WindowRect, source = f, canyonOnly = false): void {
      const dusk = night ? lighting === 'cycle' && f.day ? ease(sunlightLost(f.day, f.time)) : 1 : 0
      // At eye level the projection is continuous through the opening.
      // Switch layers at the near plane, without moving the camera.
      const descending = !f.mine.inside && inChimney(f.pilot)
      const depth = mineExposure(f)
      const inside = descending ? chimneyExposure(v, f.pilot, depth) : depth
      if (!canyonOnly && (f.mine.inside || inside)) {
        const gallery = descending ? gallerySide(f) : f
        const view = descending ? doorwayView(v, chimney, chimney.inside) : v
        const rect = v.firstPerson ? chimneyWindow(view, gl.drawingBufferWidth, gl.drawingBufferHeight, false) : undefined
        const outside = 1 - inside
        const background = descending && chimneyBackground(v)
        if (outside || rect || background) {
          const canyon = descending ? f : canyonSide(f)
          const exterior = descending ? v : doorwayView(v, chimney.inside, chimney)
          const opening = rect || (!outside && background === 'sky')
          draw(canyon, exterior, wind, reduced, undefined, opening ? chimney : undefined, outside ? undefined : rect, f, true)
          if (outside === 1) return
          if (outside || rect) {
            blend.capture(false, outside ? undefined : rect)
          }
        }
        drawMine(gallery, view, wind, dusk, false, rect?.amount, f, !!background, f.mine.inside ? goal : undefined)
        if (outside) {
          gl.enable(gl.BLEND)
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
          blend.mix(outside)
          gl.disable(gl.BLEND)
        }
        return
      }
      const nearMine = !region && v.centerX > 1256 && v.centerX < 1386 && Math.abs(v.centerY) < 70
      const reveal = nearMine && !exit ? lookIn(f, v, wind, dusk) : 0
      if (night) {
        // One moving light for the shadow atlas and the live scenery, with
        // a short warm stretch while the sun is low.
        const evening = 4 * dusk * (1 - dusk)
        lowSun = eveningLight(dusk)
        sunX = lowSun.x
        sunY = lowSun.y
        gl.clearColor(horizon[0] * (1-dusk) + .072*dusk + .25*evening,
          horizon[1] * (1-dusk) + .125*dusk + .062*evening,
          horizon[2] * (1-dusk) + .225*dusk + .012*evening, 1)
      }
      const mode = v.firstPerson || v.mill || f.crash ? '' : f.pilot.mode
      const interior = v.firstPerson || v.mill || !f.rooms?.showing ? 1 : f.rooms.interior
      const crossing = interior < 1
      const room = v.meteor ? undefined : f.rooms?.showing
      if (night) {
        occupiedFloors(f, occupied)
        if (room) {
          const circuit = circuitFor(room.lot)
          roomLights[0] = occupied[circuit]
          roomLights[1] = occupied[circuit + 1]
          roomLights[2] = upstairsAt(room.lot)
          roomLights[3] = room.lot.z
        }
      }
      const inspecting = v.firstPerson ? room?.inspect?.() : undefined
      const cut = inspecting && room ? { ...room, mesh: inspecting.mesh, landing: undefined } : room
      const enclosed = room && !inspecting ? (f.rooms?.enclosed ?? 0) : 0
      const indoors = v.mill || enclosed === 1
      // The shaft already cuts the near wall. A second obstruction
      // test against the buried pilot would fade the whole rock shelf.
      const tracked = mode && !indoors && !crop && !descending ? subject(f) : ''
      visibility(source, tracked)
      const threshold = crossing || (enclosed > 0 && !indoors && !f.rooms?.showing?.landing)
      const visible = tiles.visible(v, cut, f.rooms?.openings)
      const lampsOn = dusk > lightLevel
      const cue = goal && paintGoal(goal, v, f.time)
      const focus = focusOn(f, goal)
      stream.subject = focus?.subject
      const ratio = gl.drawingBufferWidth / v.w
      const actors = (onlyRoom: boolean, view = v) => helicopter(f, wind, view, stream, ratio, lampsOn, onlyRoom, cue)
      let live = actors(indoors)
      // A parked aircraft is part of the roof reveal. Keep the walker,
      // their gear and their shadows on the occupied floor throughout.
      const onRoof = f.grounded && f.rooms?.showing?.onRoof(f.x, f.y, f.z)
      let actorRuns = uploadActors(live)
      const lens = inverseFocal(v)
      const flying = mode === 'seated' && lens > 0
      const elapsed = flightFrame?.source === source ? f.time - flightFrame.time : 0
      const delta = v.rotation - (flightFrame?.angle ?? v.rotation)
      const panAhead = elapsed > 0 && elapsed < .16
        ? Math.max(-.3, Math.min(.3, Math.atan2(Math.sin(delta), Math.cos(delta)) * .13 / elapsed)) : 0
      const terrainView = flying ? ridgeView(v, f, ridgeHeight, panAhead) : undefined
      flightFrame = flying ? { source, time: f.time, angle: v.rotation } : undefined
      const angled = 1 - v.overhead
      const density = v.zoom * gl.drawingBufferWidth / v.w
      const strength = reduced ? 0 : ease((density - 8) / 6)
      mapsForSun.prepare(strength > 0, reduced, highShadows)
      const { landscape: landscapeMap, near: actorMap } = mapsForSun
      const closeStep = (2 * closeRadius) / (landscapeMap.size / 2)
      // Keep the shadow footprint over high ledges in the angled sun.
      // From the air, centre it on the ground below, where a long shadow
      // lands. Ease over cliffs and roofs so the finest map never jumps.
      const aloft = f.pilot.mode === 'seated' && !v.survey
      const beneath = Math.max(0, v.centerZ - 1.5 - (aloft ? v.clearance : 0))
      let planeZ = beneath
      if (aloft && !v.firstPerson) {
        const since = f.time - groundTime
        if (since >= 0 && since < .5) planeZ = groundZ + (beneath - groundZ) * (1 - Math.exp(-since * 2.4))
        groundZ = planeZ
        groundTime = f.time
      }
      const x = v.centerX - planeZ * sunX, y = v.centerY - planeZ * sunY
      alignShadows(grids, x, y, landscapeMap.size)
      // Track the subject in light space, independent of the chase camera's
      // look-ahead. Snap both grids so a slow pan cannot move a parked shadow.
      const p = f.pilot
      const wet = !!p.bed || p.travel.mode === 'swim' || !!p.travel.hold?.fromWater
      const waterZ = wet ? p.travel.waterZ : -100
      const driving = tracked === 'driving'
      const ground = driving ? groundCover(v, f.truck, ridgeHeight, true)
        : tracked === 'walking' ? groundCover(v, p, p.bed ?? ridgeHeight, false, p.travel.waterZ) : 0
      const px = f.x + p.focus * (p.x - f.x)
      const py = f.y + p.focus * (p.y - f.y)
      const pz = f.z + p.focus * (p.z - f.z)
      const bore = !region && !threshold && !cut && (tracked === 'walking' || driving)
        ? portalCover(v, px, py, pz, lens) : 0
      const inPortal = !region && pz < 5 && py >= 640 && py <= tunnel.back && Math.abs(px - tunnel.x) < 8
      const layer = landscapeFade(source, f.time, ground, angled * (terrainView?.cover ?? 0),
        angled * (terrainView?.behind ?? 0), terrainView?.exit ?? 0, bore,
        bore && !driving ? portalExterior(v, lens, ridgeHeight) : 0, v)
      const { bank, ridge, backdrop, arch, exterior } = layer
      const blendPortal = arch > 0 && (arch < 1 || exterior > 0)
      const closeX = Math.round((px - sunX * pz) / closeStep) * closeStep
      const closeY = Math.round((py - sunY * pz) / closeStep) * closeStep
      const landing = cut?.landing
      deferred.length = 0
      overlays.length = 0
      const scan = blockers.begin(f, v, stream, tracked, hidden, source)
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
      const plane = region || indoors || reduced ? undefined : waterPlane(water, v, px, py, pz)
      const eye = treeEye(v, lens, gl.drawingBufferWidth / v.w)
      const mirrorEye = plane && treeEye(plane.reflected, lens, reflectionScale * mirrorScale * gl.drawingBufferWidth / v.w)
      if (!indoors) gather(v, eye, x, y, closeX, closeY, backdrop, layer.dt, plane?.reflected, mirrorEye, plane?.test)
      const sweep = blockers.finish()
      if (cliffs.length && blockers.covered.size) clearOverhangs(blockers.covered, blockers.near)
      fades.update(blockers.covered, blockers.near, sweep, blockers.crossings)
      if (!indoors) uploadGroves(f, v, backdrop)
      const deferredTrees = deferred.length
      const targets = [...radii.map(() => landscapeMap), ...(strength && actorMap ? [actorMap] : []), null]
      // Near ground level keep the near plane within a step of the eye.
      const low = mode === 'walking' || mode === 'driving' ? 1 : 0
      const near = low ? Math.min(flightNear, lens * 0.35) : flightNear
      const scale = v.firstPerson ? 0.075 : lens * near + v.overhead / 1550
      const transmission = indoors ? 0 : ease((v.zoom-7)/11)
      const glazing = transmission>0 && windows.prepare(visible, v, px, py, pz, fades.opacity, inspecting ? room?.lot : undefined)
      function project(pass: typeof valley, view = v) {
        gl.uniform3f(pass.center, view.centerX, view.centerY, view.centerZ)
        gl.uniform2f(pass.elevation, view.sin, view.cos)
        gl.uniform2f(pass.azimuth, view.c, view.s)
        gl.uniform1f(pass.lens, lens)
        gl.uniform1f(pass.depthScale, scale)
        gl.uniform2f(pass.projection, (2 * v.zoom) / v.w, ((view === v ? -2 : 2) * v.zoom) / v.h)
      }
      function drawSky(view: View, width = gl.drawingBufferWidth, height = gl.drawingBufferHeight) {
        gl.useProgram(sky.program)
        gl.uniform1f(sky.clock, f.time)
        if (night) {
          gl.uniform1f(sky.dusk, dusk)
          gl.uniform2f(sky.meteor, view.meteor?.time ?? -1, view.meteor?.second ? 1 : 0)
        }
        gl.uniform2f(sky.elevation, view.sin, view.cos)
        gl.uniform2f(sky.azimuth, view.c, view.s)
        const scale = 2 * v.zoom / lens
        gl.uniform4f(sky.projection, scale / v.w, (view === v ? -scale : scale) / v.h, width, height)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
      if (plane) {
        const { width, height } = reflection.begin()
        bind(terrain)
        drawSky(plane.reflected, width, height)
        gl.useProgram(mirror.program)
        project(mirror, plane.reflected)
        gl.uniform3f(mirror.viewer, px, py, pz)
        gl.uniform3f(mirror.craft, f.x, f.y, f.z)
        gl.uniform1f(mirror.clock, f.time)
        gl.uniform1f(mirror.swimLevel, -100)
        gl.uniform1f(mirror.wind, wind)
        gl.uniform1f(mirror.dusk, dusk)
        gl.uniform1f(mirror.downwash, f.rpm * f.rpm)
        const near = nearestScale(plane.reflected, mirrorScale * ratio)
        const levelOf: LevelOf = box => detailLevel(near(box), 1.6)
        reflection.landscape(plane, near)
        for (const t of visible) {
          if (t.landing !== undefined) continue
          bind(t.buffer)
          const box = tileBox(t)
          drawTile(t, box, levelOf(box), plane.test, false)
        }
        drawGroves('reflection', mirror, mirrorEye!)
        bind(actor)
        drawRuns(actorRuns, 0, stream.solidLength / 5, plane.test, stream.parts, false)
        reflection.capture()
      }
      if (glazing) {
        gl.useProgram(glass.program)
        project(glass)
        windows.draw(f, v, bind, () => {
          if (!strength || !contact) return
          gl.enable(gl.BLEND)
          contact.draw(v, scale, lens, density, strength)
          gl.disable(gl.BLEND)
        })
      }
      const omitted = fades.opacity.size ? terrainParts.filter(part => fades.opacity.has(part.key)) : []
      // The street needs the roof's shadow right up to the sill. Blend
      // two complete views there, just as on the stairs. Once the roof
      // is gone, draining the yard to the backdrop only needs colour.
      // Mix the uncut entrance back in at the lip and above the roof.
      // Both views use the same actors and shadows.
      const passes = landing || crossing ? targets.concat(targets)
        : threshold || blendPortal ? targets.concat(null) : targets
      const inView = frameTest(v), nearScale = nearestScale(v, ratio)
      const shadowReach = directionalShadows(v, sunX, sunY)
      const inColour: LevelOf = box => detailLevel(nearScale(box))
      for (const [index, target] of passes.entries()) {
        const firstView = index < targets.length
        const street = crossing && firstView
        const rooftop = onRoof && !street
        const roomOnly = indoors || (threshold && !crossing && !firstView)
        if ((threshold || blendPortal) && index === targets.length) {
          deferred.length = deferredTrees
          overlays.length = 0
          if (threshold) {
            live = actors(roomOnly, { ...v, cutaway: true })
            actorRuns = uploadActors(live)
          }
        }
        const opaque = stream.solidLength
        const upstairs = !!landing && firstView
        const depth = target !== null
        const cutBank = !depth && !roomOnly ? bank * (firstView ? 1 : 1 - exterior * arch) : 0
        const cutRidge = !depth && !roomOnly && backdrop > 0
        const bankBase = cutBank ? pz : f.z - v.clearance
        const separate = !depth && !roomOnly && fades.opacity.size > 0
        const close = depth && target === actorMap
        const pass = depth ? shadow : valley
        const level = index % targets.length
        const quadrant = depth && !close
        const lightX = close ? closeX : depth ? grids[level * 3] : x
        const lightY = close ? closeY : depth ? grids[level * 3 + 1] : y
        const radius = quadrant ? radii[level] : closeRadius
        const test = depth ? lightTest(lightX, lightY, radius + 1, sunX, sunY, quadrant ? cascadeInner[level] : 0) : inView
        const levelOf: LevelOf = depth ? () => quadrant ? cascadeJoints[level] : -1 : inColour
        gl.useProgram(pass.program)
        gl.bindFramebuffer(gl.FRAMEBUFFER, target?.frame ?? null)
        if (!depth && crop) scissor(crop)
        if (!quadrant || level === 0) {
          gl.viewport(0, 0, target?.size ?? gl.drawingBufferWidth, target?.size ?? gl.drawingBufferHeight)
          if (roomOnly && !depth) gl.clearColor(...roomBackdrop, 1)
          gl.clear(gl.DEPTH_BUFFER_BIT | (depth ? 0 : gl.COLOR_BUFFER_BIT))
        }
        if (quadrant) {
          const side = target.size / 2
          gl.viewport((level & 1) * side, (level >> 1) * side, side, side)
        }
        if (roomOnly && !depth) gl.clearColor(...horizon, 1)
        gl.uniform2f(pass.lightCenter, lightX, lightY)
        if (night) {
          gl.uniform2f(pass.sunSlope, sunX, sunY)
          gl.uniform1f(pass.dusk, dusk)
          gl.uniform3f(pass.evening, lowSun.shade.x, lowSun.shade.y, lowSun.strength)
        }
        gl.uniform1f(pass.radius, radius)
        gl.uniform3f(pass.craft, f.x, f.y, f.z)
        gl.uniform1f(pass.downwash, f.rpm * f.rpm)
        gl.uniform1f(pass.clock, f.time)
        gl.uniform1f(pass.wind, wind)
        if (!depth) {
          if (v.skyBlend && !roomOnly) {
            drawSky(v)
            gl.useProgram(pass.program)
          }
          reflection.apply(roomOnly ? undefined : plane)
          gl.uniform3fv(atlas, grids)
          gl.uniform1i(closeSampler, actorMap ? 4 : 1)
          if (litRoom) {
            gl.uniform4fv(litRoom, roomLight(street ? undefined : room?.lot))
            gl.uniform1iv(switches, occupied)
            gl.uniform4fv(pass.roomLights, roomLights)
          }
          if (alarmLamp) gl.uniform4fv(alarmLamp, bedsideLamp(f))
          const beams = roomOnly ? 0 : lightRig.update(f, v, dusk)
          gl.uniform1i(lightCount,beams)
          if (beams) {
            gl.uniform4fv(emitters,lightRig.source,0,beams*4)
            gl.uniform4fv(directions,lightRig.direction,0,beams*4)
          }
          gl.uniform3f(closeLight, closeX, closeY, actorMap ? strength : 0)
          gl.uniform2f(passage, reveal, exit?.z ?? 0)
          gl.uniform1i(portal, arch && firstView ? 1 : 0)
          gl.uniform4f(pass.roadEye, p.x, p.y, f.region || v.firstPerson ? 0 : p.focus,
            driving ? 2 : Number(p.mode === 'walking'))
          gl.uniform2f(pass.ridgeExit, layer.depth, layer.exit)
          gl.uniform4f(pass.flightView, ridge, flying ? 0.01 + v.clearance * 0.55 : 0, v.skyBlend, v.radius - 10)
          if (cutRidge) gl.uniform1i(ridgePass, -1)
          gl.uniform1f(pass.shallow, v.shallow)
          gl.uniform1f(pass.swimLevel, waterZ)
          if (cutBank || cutRidge || separate) {
            const aircraft = tracked === 'seated'
            const target = aircraft ? f : driving ? f.truck : p
            const z = aircraft ? f.z + 1.55 : driving ? f.truck.z + 1.12 : Math.max(p.z + .93, waterZ + .21)
            const at = v.project(target.x, target.y, z)
            const rx = flying ? Math.max(12, v.w / v.zoom * .39) : driving ? 4.7 : Math.max(1.52, v.w / v.zoom * .124)
            const body = Math.min(1.97, Math.max(.89, 1.84 + p.z - waterZ))
            const ry = flying ? Math.max(9, v.h / v.zoom * .54) : driving ? 4 : Math.max(v.h / v.zoom * .13, body)
            gl.uniform4f(subjectArea, at.x * ratio, (v.h - at.y) * gl.drawingBufferHeight / v.h, 1 / (rx * density), 1 / (ry * density))
          }
          gl.uniform3f(pass.viewer, px, py, pz)
          project(pass)
          gl.uniform1f(transparency, glazing && !roomOnly && windows.bind(false) ? transmission : 0)
        }
        const corners: { start: number; end: number; runs: Runs }[] = []
        // Send only the ground this replay keeps: behind the subject, over
        // their feet, and of a kind the shader treats as a bank.
        const bankTop = Math.max(pz, waterZ)
        const rise: BoxTest = (cx, cy, cz, dx, dy, dz) =>
          v.s * (cx - px) + v.c * (cy - py) + Math.abs(v.s) * dx + Math.abs(v.c) * dy > 0 &&
          (driving || cz + dz > bankTop) && inView(cx, cy, cz, dx, dy, dz)
        const banks = rockBank | (driving ? stoneBank : 0) | (waterZ > -100 ? shoreBank : 0)
        function drawBank(replay = false) {
          const test = replay ? inView : rise, kinds = replay ? 0 : banks
          bind(terrain)
          for (const { start, end, runs } of corners) visitRuns(runs, start, end, test, ranges.add, kinds)
          ranges.flush()
          if (region || replay) for (const t of visible) {
            const front = v.s * ((v.s > 0 ? t.right : t.left) - px) + v.c * ((v.c > 0 ? t.bottom : t.top) - py)
            if (front < (replay || cutBank ? 0 : 7) || t.hi < bankBase - (replay ? 12 : 0)) continue
            bind(t.buffer)
            visitRuns(t.runs, t.first ?? 0, (t.first ?? 0) + t.count, test, ranges.add, kinds)
            ranges.flush()
          }
        }
        function drawRidge() {
          drawBank(true)
          drawGroves('ridge', valley, eye)
        }
        if (cutBank) gl.uniform1i(bankPass, -1)
        let roomBuffer: WebGLBuffer | undefined
        for (const t of visible) {
          if (roomOnly && t.landing === undefined) continue
          if (street && t.landing !== undefined) continue
          if (t.landing !== undefined && t.landing !== upstairs) continue
          // The horizon can extend kilometres past the shadow footprint.
          if (depth && (t.left - sunX * (sunX > 0 ? t.hi : t.lo) > lightX + radius + 1 ||
              t.right - sunX * (sunX > 0 ? t.lo : t.hi) < lightX - radius - 1 ||
              t.top - sunY * (sunY > 0 ? t.hi : t.lo) > lightY + radius + 1 ||
              t.bottom - sunY * (sunY > 0 ? t.lo : t.hi) < lightY - radius - 1)) continue
          bind(t.buffer)
          if (!depth && inspecting && t.landing !== undefined) {
            gl.useProgram(rooms.program)
            project(rooms)
            gl.uniform4fv(sources, inspecting.lights)
            gl.uniform1f(rooms.dusk, dusk)
            gl.uniform4fv(rooms.roomLights, roomLights)
            gl.uniform4fv(bedside, bedsideLamp(f))
            gl.drawArrays(gl.TRIANGLES, t.first ?? 0, t.count)
            gl.useProgram(pass.program)
            continue
          }
          const box = tileBox(t)
          drawTile(t, box, levelOf(box), test, separate)
          if (t.landing !== undefined) roomBuffer = t.buffer
        }
        if (street && tiles.exterior) {
          const { buffer, first, count, parts, runs } = tiles.exterior
          bind(buffer)
          drawRuns(runs, first, count, test, parts, separate)
        }
        if (!roomOnly) {
          bind(terrain)
          const add = omitted.length ? (first: number, count: number) => drawBatch(first, count, omitted, separate) : ranges.add
          const light = depth ? { x: lightX, y: lightY, radius, sunX, sunY } : undefined
          // A landscape cascade fills one quadrant. The actor map uses its
          // whole texture. Keep the original light-space test on both.
          const sceneryTest = target && shadowReach
            ? shadowReach(test, (quadrant ? 4 : 2) * radius / target.size) : test
          let band = 0
          visitScenery(blocks, v, flying || cutBank ? bankBase - (cutRidge ? 12 : 0) : undefined, light, (cell, foreground, detail) => {
            if (band !== detail) {
              // All opaque terrain precedes the fine marks in this VBO.
              // Blend them over their actual backing, including without MSAA.
              ranges.flush()
              if (!band) {
                if (cutRidge) gl.uniform1i(ridgePass, 0)
                gl.enable(gl.BLEND)
              }
              band = detail
              gl.uniform2f(detailRange, v.zoom, detailStart(band))
            }
            if (!detail && (backdrop || cutBank) && foreground) {
              corners.push(cell)
            }
            let list = cell.lists[levelOf(cell)]
            if (!depth && !foreground) {
              // Share the mirror mesh below two art pixels of height tolerance.
              if (cell.distant && nearScale(cell) * terrainTolerance < 2) list = cell.distant
              // Below two art pixels per metre, a bale is about three pixels
              // tall. Keep the ordinary list if it is already cheaper.
              if (cell.crops && nearScale(cell) < 2 && (!list || cell.crops.end - cell.crops.first < list.end - list.first))
                list = cell.crops
            }
            if (list && !(separate && omitted.some(p => p.first < cell.end && p.end > cell.start)))
              visitCell(list.runs, list.first, list.end, cell, sceneryTest, list === cell.distant ? ranges.addDistant : add)
            else visitCell(cell.runs, cell.start, cell.end, cell, sceneryTest, add)
          })
          ranges.flush()
          if (band) {
            gl.uniform2f(detailRange, 0, 0)
            gl.disable(gl.BLEND)
            if (cutRidge) gl.uniform1i(ridgePass, -1)
          }
          if (cutBank) {
            // On foot a steep cliff is also the backdrop to the
            // pilot. Keep its true projection just behind the body.
            if (!driving && !inPortal) {
              gl.uniform1i(bankPass, 1)
              gl.depthRange(.5 + scale, .5 + 2 * scale)
              drawBank()
              gl.depthRange(0, 1)
            }
            gl.uniform1i(bankPass, 0)
          }
          if (!depth && lens && !v.firstPerson && (driving || flying || cutBank || arch)) {
            if (arch || cutBank || cutRidge || clipsTerrain(v, lens, ridgeHeight, near)) {
              if (flying) gl.uniform1i(ridgePass, -3)
              else gl.depthRange(.995, 1)
              drawSection(v, px, py, pz, flying, arch > 0 && py >= tunnel.mouth)
              if (flying) gl.uniform1i(ridgePass, cutRidge ? -1 : 0)
              else gl.depthRange(0, 1)
            }
          }
          drawGroves(close ? 'close' : depth ? level : 'color', pass, eye, v.firstPerson)
          // Blend trees on a receding face into the clear valley *before*
          // covering them with the near rock. Otherwise a trunk changes
          // depth order with the rock at the first fraction of opacity.
          if (cutRidge && behindRidge) {
            blend.capture(true)
            gl.useProgram(valley.program)
            gl.uniform1i(behindObject, 5)
            gl.uniform1i(ridgePass, -2)
            drawGroves('ridge', valley, eye)
          }
        }
        bind(actor)
        if (!depth) {
          if (cutRidge) gl.uniform1i(ridgePass, 0)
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
        if (startSolid) drawRuns(actorRuns, 0, skipStart / 5, test, stream.parts, separate)
        if (!depth && ((v.firstPerson && !v.includePilot) || crop)) {
          // Keep the pilot in the sun pass without drawing the inside of the helmet.
          gl.drawArrays(gl.TRIANGLES, startSolid / 5, (stream.bodyStart - startSolid) / 5)
          gl.drawArrays(gl.TRIANGLES, stream.pilotEnd / 5, (endSolid - stream.pilotEnd) / 5)
        } else drawRuns(actorRuns, startSolid / 5, (endSolid - startSolid) / 5, test, stream.parts, separate)
        if (!depth && strength && contact) {
          contact.draw(v, scale, lens, density, inspecting ? .665 * strength : strength)
          gl.useProgram(pass.program)
        }
        // The blades receive light and shade but mustn't cut dark
        // holes in the contact pass as they fade into the meadow.
        if (!depth && !roomOnly && grass && v.zoom > 5 && pz < 68) {
          gl.uniform2f(detailRange, v.zoom, 7)
          for (const i of [3, 4]) {
            gl.enableVertexAttribArray(i)
            gl.vertexAttribDivisor(i, 1)
          }
          grass.draw(px, py, bind)
          for (const i of [3, 4]) {
            gl.disableVertexAttribArray(i)
            gl.vertexAttribDivisor(i, 0)
          }
          gl.uniform2f(detailRange, 0, 0)
          bind(actor)
        }
        if (!depth && !rooftop && live.length > opaque) {
          gl.depthMask(false)
          gl.drawArrays(gl.TRIANGLES, opaque / 5, (live.length - opaque) / 5)
          gl.depthMask(true)
        }
        if (!depth && goal?.vehicles && !roomOnly && !rooftop && !focus) {
          // Reuse the player vehicle ranges. Keep the pilot and the
          // rotating blades outside the helicopter silhouette.
          const glow = { slot: goal.slot, opacity: 1 }
          if (goal.vehicles !== 'truck' && stream.rotorStart > stream.aircraftStart)
            drawOutline(live, stream.aircraftStart, stream.rotorStart, v, f.time, glow)
          if (goal.vehicles !== 'helicopter' && stream.truckEnd > stream.truckStart)
            drawOutline(live, stream.truckStart, stream.truckEnd, v, f.time, glow)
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
        if (cutBank || cutRidge || (separate && (deferred.length || overlays.length))) {
          if (glazing) gl.uniform1f(transparency, windows.bind(true) ? transmission : 0)
          drawForeground(cutBank, drawBank, driving && cutBank ? deferredTrees : 0, eye, cutRidge ? drawRidge : undefined)
        }
        if (!depth && tracked && !roomOnly && firstView) testSubject(tracked, f.time, v)
        if (!depth && (landing || threshold || blendPortal)) {
          if (firstView) blend.capture()
          else if (exterior) {
            const at = v.project(px, py, pz + 1)
            blend.mix(arch, [at.x * ratio, (v.h - at.y) * gl.drawingBufferHeight / v.h, 1 / density, exterior])
          } else blend.mix(blendPortal ? arch : landing ? landing.opacity : 1 - (crossing ? interior : enclosed))
        }
        if (!depth && crop) gl.disable(gl.SCISSOR_TEST)
        gl.disable(gl.BLEND)
      }
    },
    dispose() {
      for (const { query } of queries) gl.deleteQuery(query)
      mapsForSun.dispose()
      contact?.dispose()
      windows.dispose()
      reflection.dispose()
      gl.deleteProgram(rooms.program)
      gl.deleteProgram(glass.program)
      grass?.dispose()
      mask?.dispose()
      gl.deleteProgram(edge.program)
      gl.deleteTexture(brushes)
      gl.deleteTexture(noise)
      gl.deleteTexture(surface)
      if(lamps)gl.deleteTexture(lamps)
      gl.deleteBuffer(actor)
      gl.deleteBuffer(instances)
      for (const s of species) {
        gl.deleteBuffer(s.buffer)
        gl.deleteBuffer(s.elements)
      }
      tiles.dispose()
      blend.dispose()
      if (shaftView) gl.deleteTexture(shaftView.texture)
      gl.deleteBuffer(section)
      gl.deleteBuffer(terrain)
      if (mine) {
        gl.deleteProgram(mine.pass.program)
        gl.deleteBuffer(mine.buffer)
      }
      gl.deleteProgram(sky.program)
      gl.deleteProgram(valley.program)
      gl.deleteProgram(shadow.program)
    },
  }
}
