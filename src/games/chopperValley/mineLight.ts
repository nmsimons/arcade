import { brokenWheel, chimney, wheel } from './mine.ts'
import { mineCutCount } from './mineView.ts'

// The underground pass uses the same world vertices and projection as
// the valley, but none of its sky, distant tiles or directional sun.
export const mineVertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in float paint;
layout(location=2) in float kind;
uniform vec2 projection,elevation,azimuth;
uniform vec3 center;
uniform float lens,depthScale,clock;
out vec3 world;
out vec3 color;
flat out int material;
void main(){
  world=position;
  int rgb=int(paint);
  color=vec3(rgb>>16,(rgb>>8)&255,rgb&255)/255.;
  material=int(kind);
  if(material==4){
    float t=color.g;
    float pulse=sin(6.28*(t-clock*.91+color.b)+color.r*3.);
    world.x+=.046*pulse*t;
    world.y+=.049*t*sin(13.*(t-clock*.95)+color.r*5.+color.b);
  }
  if(material==7 || material==9){
    float duration=material==7?.28+.14*color.b:.46+.39*color.b;
    float t=fract(color.r+clock/duration)*duration;
    float a=6.283*color.g;
    world.xy+=vec2(cos(a),sin(a)*.76+.33)*(.63+.9*color.b)*t;
    world.z+=4.905*t*(duration-t)-.062;
  }
  // Keep the exposed section behind the real walls as the camera turns.
  if(material==23){
    vec2 origin=vec2(${chimney.inside.x},${chimney.inside.y + 2.5});
    vec2 offset=world.xy-origin;
    world.xy=origin+vec2(azimuth.x,-azimuth.y)*offset.x-azimuth.yx*offset.y;
  }
  vec3 d=world-center;
  vec2 plane=mat2(azimuth.x,azimuth.y,-azimuth.y,azimuth.x)*d.xy;
  vec3 cam=vec3(plane.x,plane.y*elevation.x-d.z*elevation.y,-plane.y*elevation.y-d.z*elevation.x);
  float w=1.+cam.z*lens;
  gl_Position=vec4(cam.xy*projection+vec2(0.,.04*w),cam.z*depthScale,w);
  if(material==5)gl_Position.z=max(gl_Position.z,-.9999*w);
}`

export const mineFragment = `#version 300 es
precision highp float;
in vec3 world;
in vec3 color;
flat in int material;
uniform vec2 azimuth,elevation;
uniform vec3 viewer,center,patient;
uniform vec4 lampOrigin;
uniform vec2 winchLight;
uniform vec4 lamp;
uniform sampler2D canyon;
uniform float exitView;
uniform float clock,lens,dusk;
out vec4 pixel;
float pool(vec3 d,float scale){
  return 1./(1.+scale*dot(d,d));
}
float hash(vec2 p){
  vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise2(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
             mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
// Evaluate the cut on the current surface at each recent camera pose.
// A moving beam fades in place, without trailing old screen pixels.
uniform vec4 cuts[${mineCutCount * 3}];
uniform int cutCount;
uniform bool fading;
bool opens(vec4 pilot,vec4 aim,vec4 eye,bool wall){
  if(eye.w>0.)return false;
  if(material==8)return true;
  // Below the shoulder the shaft opens into a gallery. Fade the
  // section away with the near wall to uncover the tracks and timbers.
  if(material==23)return pilot.z<16.;
  if(material==22){
    vec2 delta=world.xy-pilot.xy;
    if(pilot.z<16.)return dot(delta,aim.xy)>.10;
    vec2 outward=world.xy-vec2(${chimney.inside.x},${chimney.inside.y + 2.5});
    return dot(eye.xy-eye.z*delta,outward)>0. && dot(delta,aim.xy)>.16;
  }
  vec2 back=aim.xy;
  vec2 right=vec2(back.y,-back.x);
  float rise=aim.z;
  if(material>=19 && material<=21){
    // The shoe and cap belong to the post, and the drum, lamp and
    // cable guides are one assembly. All parts get the same weight.
    vec2 post=vec2(round(world.x),world.y<20.?11.:27.);
    post.y+=sign(world.y-post.y)*2.72;
    if(material>=20)post=vec2(material==20?${wheel.x.toFixed(2)}:${brokenWheel.x.toFixed(2)},${wheel.y}-.26);
    vec2 delta=post-pilot.xy;
    float depth=dot(delta,back);
    float gap=abs(dot(delta,right));
    return depth>.08 && depth*rise<(world.y<20.?17.:13.)-pilot.z && gap<(material>=20?1.04:.74)+.1*depth;
  }
  if(material==17){
    // Lift a whole crossbeam with its diagonal braces.
    float dx=round(world.x)-pilot.x;
    float beamTop=(world.y<20.?13.:9.)+4.2;
    float reach=clamp((beamTop-pilot.z)/rise,1.,15.);
    float t=abs(back.x)<.015?0.:clamp(dx/back.x,0.,reach);
    float offset=pilot.y+t*back.y-(world.y<20.?11.:27.);
    return abs(dx-back.x*t)<.79 && abs(offset)<3.57;
  }
  vec3 delta=world-pilot.xyz;
  float depth=dot(delta.xy,back);
  if(depth<=.12 || delta.z<=.21 || delta.z-depth*rise<=-.54-depth*.2 ||
     abs(dot(delta.xy,right))>=1.29+depth*.38)return false;
  // Never cut a far wall just because the camera faces diagonally.
  // The widest facet projects .58 m beyond the survey plane.
  if(!wall || depth>aim.w-.64)return true;
  vec2 normal=material==13?vec2(1.,0.):material==14?vec2(0.,1.):
    material==16?vec2(0.,-1.):vec2(-1.,0.);
  return dot(eye.xy-eye.z*delta.xy,normal)>0.;
}
void main(){
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  vec3 rel=world-viewer;
  bool actor=material>=26 || material==0;
  bool wall=material>=13 && material<=16;
  // The view down the shaft ends at the rim.
  bool entering=lamp.w>=2.;
  // In a cutaway the same line continues above the lip. At eye level
  // the canyon pass supplies everything beyond the opening.
  if(material==23 && (entering || lamp.w==1.))discard;
  if(material==27 && lamp.w==1. && world.z>${chimney.z}.)discard;
  if(lamp.w==3. && world.z>=${chimney.z}.-.001)discard;
  // The sloping stream is part of the floor. Cutting its uphill side
  // as a foreground obstacle opens a dry gap under the camera.
  float fade=0.;
  if(!entering && !actor && material>2 && material!=24){
    for(int i=0;i<cutCount;i++){
      if(opens(cuts[3*i],cuts[3*i+1],cuts[3*i+2],wall))fade+=cuts[3*i].w;
    }
  }
  if(fade>.99999 || fading!=(fade>.00001))discard;
  float dist=length(rel);
  vec3 beam=world-lampOrigin.xyz;
  float focus=smoothstep(.83,.992,dot(normalize(beam),normalize(lamp.xyz)));
  // A small pool of bounced light follows the boots. The hot centre
  // of the lamp reaches ahead, leaving the sides of the passage dark.
  float poolAtFeet=pool(rel-vec3(0.,0.,.6),.25);
  float head=lampOrigin.w*(.17*poolAtFeet+(.18+1.41*focus)*pool(beam,.053));
  if(lamp.w==3.)head*=1.-smoothstep(31.,33.,viewer.z);
  float warm=pool(world-vec3(${wheel.x.toFixed(2)},${wheel.y},11.6),.35)
            +.64*pool(world-vec3(${brokenWheel.x.toFixed(2)},${brokenWheel.y},11.6),.35)
            +pool(world-vec3(1387.7,16.5,14.04),.32);
  // Preserve the individual pools, including the light at the first
  // trestle. The two galleries are separated by solid rock.
  if(world.y>20.){
    warm+=pool(world-vec3(1371.,29.14,11.98),.43);
  }else{
    warm+=pool(world-vec3(1361.,13.14,15.98),.43)+pool(world-vec3(1376.,17.62,15.77),.43);
  }
  warm*=.43+.57*sqrt(warm);
  vec3 outside=mix(vec3(1.,.98,.9),vec3(.2,.36,.63),dusk);
  // Cold light grazes a single break in the roof of the hollow.
  vec3 crack=world-vec3(1358.48,18.5,17.4);
  crack.xy+=crack.z*vec2(.128,-.102);
  float sunbreak=1.-smoothstep(.07,1.46+.14*max(0.,-crack.z),length(crack.xy*vec2(1.42,.68)));
  // Sunlight reaches the upper working through the break in the
  // ceiling. It falls off down the walls and grazes the talus below.
  vec3 flue=world-vec3(${chimney.inside.x},${chimney.inside.y+2.5},${chimney.z}.);
  float down=max(0.,-flue.z);
  vec2 opening=flue.xy+vec2(.026,.033)*flue.z;
  float daylight=(1.-smoothstep(1.05,2.72+.036*down,length(opening)))*(.82-.021*down);
  daylight+=smoothstep(23.,33.,world.z)*.97;
  float day=daylight*(1.-smoothstep(3.,6.,length(flue.xy)));
  vec3 shaft=world-vec3(1399.48,4.5,20.8);
  shaft.xy+=shaft.z*vec2(-.076,.23);
  float skylight=1.-smoothstep(.26,1.12+.095*max(0.,-shaft.z),length(shaft.xy*vec2(1.4,.69)));
  float water=pool(world-vec3(1398.8,25.21,10.),.146)
    +.46*pool(world-vec3(1399.,24.7,14.9),.32);
  float vein=pool(world-vec3(1399.,4.,14.),.16)+pool(world-vec3(1412.,13.,12.),.083)
            +pool(world-vec3(1399.,17.3,12.4),.34);
  float ripples=sin(world.x*3.+world.y*2.+clock*2.5)+cos(world.z*5.-world.y+clock*3.);
  vec3 lit=vec3(.074,.112,.196)+vec3(1.,.55,.215)*warm*1.86+vec3(.085,.64,.88)*water*(1.+.098*ripples)
          +vec3(.29,.76,.82)*vein+outside*(.85*day+skylight*1.13);
  // Only the moving rescue light illuminates the floor while rigging.
  // It tightens and warms as the hook comes through the skylight.
  if(winchLight.x>0.){
    float nearHook=winchLight.y*winchLight.y;
    float beamRadius=mix(3.1,1.58,nearHook);
    float beamLight=1.-smoothstep(.28*beamRadius,beamRadius,length(rel.xy));
    lit+=vec3(1.,.88,.65)*winchLight.x*(.32+.66*nearHook)*beamLight;
  }
  lit+=outside*vec3(.68,.86,1.)*(sunbreak*.72+.34*pool(crack*vec3(.9,.79,.12),.17));
  float shade=.45+.55*abs(dot(n,normalize(vec3(.42,.34,.84))));
  vec3 c=color*(lit*shade+vec3(1.,.915,.72)*head*(.53+.47*abs(dot(n,normalize(beam)))));
  if(actor)c=color*max(vec3(.69,.76,.88)*(.67+.47*abs(n.z)),lit*.83*shade);
  if(material==1){
    vec2 uv=world.xy-vec2(1382.,20.);
    float grit=hash(floor(uv*18.));
    float sand=noise2(uv*vec2(1.43,.91)+.27*grit);
    float stain=noise2(uv*.39+.36*sand);
    c*=.79+.16*sand+.14*stain+.075*grit+.165*step(.984,grit);
    // Loose dark ballast between the sleepers, lighter scuffs along
    // the track and damp, blue-grey patches in the lower galleries.
    float bed=abs(world.y-27.)+.18*(sand-.5);
    float damp=(1.-smoothstep(1365.,1371.,world.x))*smoothstep(11.,15.,world.y);
    c*=1.-.26*damp*smoothstep(.38,.74,stain+.12*grit);
    if(bed<1.28 && world.z<9.18){
      float ballast=smoothstep(1367.,1370.,world.x)*(1.-smoothstep(1384.,1388.7,world.x));
      c*=mix(1.,.715+.154*step(.49,grit)+.17*smoothstep(.74,1.26,bed),ballast);
    }
    if(world.x>1380. && world.z<9.12){
      float wet=smoothstep(1380.,1385.,world.x)*smoothstep(.53,.85,stain+.18*(sand-.4));
      c*=1.-wet*.31;
      c+=vec3(.026,.069,.08)*wet*(.31+.69*step(.59,sand));
    }
  }
  if(wall || material==22 || material==2 || (material>=17 && material<=21) || material==3){
    // Fine chips on the timber grain and mineral streaks along the
    // bedding planes.
    if(color.r>color.b*1.3 && color.g<.64 && color.r>.26 && !wall){
      float beam=step(.64,abs(n.z));
      vec2 uv=mix(vec2(world.z,world.x+world.y),world.yx,beam);
      float grain=noise2(uv*vec2(1.81,19.));
      float knot=noise2(uv*vec2(2.71,4.1)+grain*.31);
      c*=.82+grain*.22+knot*.11-.22*step(.88,grain)+.11*step(.93,knot);
    }
    if((wall || material==2 || material==22) && color.b>color.r*.98 && color.r<.61){
      vec2 p=vec2(world.x+world.y,world.z);
      float flint=noise2(p*vec2(1.23,2.81));
      float stratum=noise2(p*vec2(.43,4.87)+flint*.57);
      float trace=noise2(p*vec2(.83,23.)+stratum*1.8);
      c*=.76+.23*stratum+.17*flint+.13*step(.77,trace);
      c+=vec3(.052,.078,.084)*smoothstep(.8,.91,trace)*smoothstep(.53,.76,flint);
      if(water>.18){
        float caustic=noise2(p*vec2(4.18,5.96)+.49*ripples+clock*.83);
        c+=vec3(.018,.17,.18)*water*smoothstep(.69,.89,caustic);
      }
    }
  }
  if(wall && world.x<1382. && (world.x>=1370. || (world.x>=1358. && world.y<14.)) && color.r<.64 && color.b>.23){
    float bed=world.z-(world.y<20.?13.:9.);
    float stripe=bed+.082*world.x+.18*noise2(world.xy*.59);
    float seam=noise2(vec2((world.x+world.y)*.32,stripe*4.3));
    c*=.83+.22*seam+.12*step(.78,seam);
    c*=.59+.41*smoothstep(.0,1.13,bed);
  }
  if(material==4){
    // V is flight time along a parabola. Clouds of aerated water
    // stretch as they fall and break up again at the foot of the drop.
    float t=color.g, seed=color.b;
    float v=t-clock*(.93+seed*.18);
    float u=color.r+.046*t*sin(12.*v+color.r*2.+seed*11.);
    float rim=abs(2.*u-1.);
    vec2 flow=vec2(u*6.+seed*13.,v*4.);
    float fold=noise2(flow*vec2(.71,1.12));
    float curl=noise2(flow*vec2(1.7,1.4)+fold*.86);
    float lace=noise2(flow*vec2(4.7,2.3)-curl);
    if(rim>.92+.24*lace-.13*t*curl)discard;
    float white=.36*fold+.38*curl+.21*lace+.2*rim*rim
      +.31*smoothstep(.83,1.,t)+.17*(1.-smoothstep(.0,.21,t));
    c=mix(vec3(.085,.35,.51),vec3(.2,.63,.73),.21+.79*fold);
    c=mix(c,vec3(.47,.85,.88),.45*smoothstep(.37,.6,white)+.32*step(.52,white));
    c=mix(c,vec3(1.13,1.43,1.39),.31*step(.64,white)+.69*smoothstep(.68,.88,white));
    c*=.53+.47*smoothstep(0.,.16,t);
    c+=.145*step(.76,lace)*smoothstep(.24,.67,curl);
    c*=vec3(.64,.76,.83)+.17*head;
  }
  if(material==24){
    // Clear, ankle-deep runoff. Let slate show through the moving
    // highlights, with broader reflections under the fissure.
    vec2 gravel=world.xy*3.;
    float pebble=noise2(gravel+noise2(gravel*4.));
    vec2 flow=vec2(color.r*2.34,color.g*18.-clock*1.78);
    float roll=noise2(flow*vec2(2.1,1.9)+.86*noise2(flow));
    float glint=noise2(flow*vec2(5.4,3.76)+roll);
    float edge=smoothstep(.48,.96,1.-color.b+.28*(pebble-.5));
    vec3 body=mix(vec3(.052,.196,.252),vec3(.194,.38,.37),edge);
    c=body*(.46+.13*step(.52,pebble)+.14*roll+.4*head+.4*sunbreak);
    c+=vec3(.12,.23,.22)*(.67+sunbreak)*(step(.77,glint)*roll+.23*step(.64,roll));
  }
  if(material==6){
    // Cross-stream coordinates turn with the banks. The pool carries
    // short outward ripples, then flecks roll south with the current.
    vec2 q=world.xy-vec2(1399.35,25.6);
    float stream=smoothstep(26.25,28.5,world.y);
    float edge=1.-color.b;
    float bed=noise2(q*3.7);
    vec2 flow=vec2(mix(q.x*.74,color.r*2.6,stream),17.*color.g);
    float bend=noise2(vec2(flow.x*1.8,flow.y*1.6-clock*.63));
    vec2 drift=vec2(flow.x+.15*bend,flow.y-clock*1.34);
    float swell=noise2(drift*vec2(3.2,1.3));
    float fleck=noise2(drift*vec2(10.4,3.8)+.83*swell);
    float depth=edge+.27*(bed-.53)+.17*(swell-.44);
    vec3 deep=vec3(.041,.215,.293),shoal=vec3(.195,.556,.542);
    c=mix(deep,shoal,.23*step(.12,depth)+.45*smoothstep(.0,.94,depth)+.25*step(.57,depth));
    c=mix(c,vec3(.36,.53,.46),smoothstep(.69,1.16,depth)*.75);
    c*=.78+.18*bend+.22*swell+.12*step(.62,bed);
    c+=vec3(.043,.102,.106)*head*(.52+fleck);
    // A soft reflection below the two falls, broken by surface chop.
    float l=length((q+vec2(2.08,-.11))*vec2(1.35,1.));
    float r=min(length(q*vec2(.83,1.)),l);
    float spread=r+.21*(fleck-.5)+.16*(swell-.5);
    float fall=1.-smoothstep(.11,2.08,spread);
    float eddy=noise2(vec2(q.x*4.+bend,spread*6.-clock*4.2));
    c+=vec3(.047,.37,.38)*fall;
    c+=vec3(.136,.22,.22)*smoothstep(.61,.89,eddy)*fall;
    float curl=.5*eddy+.3*fleck+.2*bend+fall*.78;
    c=mix(c,vec3(.86,1.34,1.24),fall*smoothstep(.81,1.35,curl));
    float trail=.63*swell+.37*fleck;
    float flash=smoothstep(.79,.88,trail)*.43+step(.74,trail)*.13+.19*smoothstep(.63,.83,trail);
    c+=vec3(.61,.82,.75)*flash*(.43+.57*stream);
    c+=vec3(.34,.41,.36)*smoothstep(.82,1.1,depth)*smoothstep(.53,.84,fleck);
    c*=vec3(.41,.55,.65)+.33*fall+.18*head+.11*water;
    c*=1.-.64*smoothstep(36.7,38.,world.y);
  }
  if(material==7 || material==9){
    c=mix(vec3(.18,.62,.72),vec3(1.28,1.53,1.38),.24+.39*abs(n.z)+.37*color.b);
    if(material==9)c+=.21;
  }
  // Crystal faces return light from the fault, even on the far side
  // of the chamber. Keep the distant tips cooler than the lanterns.
  if(material==3 && color.g>.51 && color.b>color.r && color.g>color.r){
    c=max(c,color*vec3(.44,.72,.81)*(.45+.36*vein+.2*abs(n.z)));
  }
  if(material==10)c=color;
  if(material==28)c=mix(vec3(.14,.19,.23),color*1.55,lampOrigin.w);
  if(material==12)c=vec3(.68,1.13,1.12);
  if((material<=3 || wall || (material>=17 && material<=21)) && !actor && color.r>.93 && color.g>.65)c=max(c,color*.98);
  if(!actor){
    if(!entering && rel.z<.2)c*=1.-.58*exp(-dot(rel.xy,rel.xy)*3.8-abs(rel.z)*.65);
    vec3 guest=world-patient;
    if(guest.z<.2)c*=1.-.64*exp(-dot(guest.xy,guest.xy)*2.82);
    if(world.z<13.22){
      vec2 under=(world.xy-vec2(1376.,16.))*vec2(.72,1.14);
      c*=1.-.76*exp(-dot(under,under)*1.55);
    }
  }
  // A thin veil of spray catches scattered light in the air just
  // above the pool. Attenuate it at distance with the rest of the cave.
  if(!actor && water>.19 && world.z<11.77){
    vec3 q=world-vec3(1398.83,25.49,9.62);
    float spray=pool(q*vec3(.6,1.1,1.84),.88)*(.53+.23*ripples);
    c+=vec3(.075,.17,.16)*spray;
  }
  // Integrate a short stretch of scattered skylight between the
  // visible surface and the eye. Stop at solid rock or the pilot.
  if(length(flue.xy)<9. || length(shaft.xy)<8. || length(crack.xy)<6.){
    bool hollow=length(crack.xy)<6. && length(crack.xy)<length(flue.xy);
    bool high=world.x<1370. && !hollow;
    vec2 sun=hollow ? vec2(.128,-.102) : high ? vec2(.026,.033) : vec2(-.076,.23);
    vec3 ray=vec3(azimuth.yx*elevation.y,elevation.x)-lens*(world-center);
    vec2 axis=ray.xy+sun*ray.z;
    vec2 origin=hollow ? crack.xy : high ? opening : shaft.xy;
    float t=clamp(-dot(origin,axis)/max(.001,dot(axis,axis)),0.,min(7./max(.01,length(ray)),1./max(.01,lens)));
    vec2 q=origin+axis*t;
    float height=(hollow ? crack.z : high ? flue.z : shaft.z)+t*ray.z;
    float edge=high ? 2.05 : .84;
    float glow=(1.-smoothstep(.13,edge,length(q)))*smoothstep(-.05,1.6,t*length(ray))
      *(1.-smoothstep(-2.,.08,height))*smoothstep(high ? -21. : -9.,high ? -18. : -6.,height);
    glow*=hollow ? 1.-smoothstep(3.,6.,length(crack.xy)) :
      1.-smoothstep(6.,high ? 9. : 8.,length(high ? flue.xy : shaft.xy));
    float raylets=noise2(q*5.5+.64*noise2(q*2.3));
    c+=mix(vec3(.19,.3,.41),outside*.32,.44)*glow*(.13+.46*raylets)*(1.-.64*dusk);
  }
  // Compress the brightest pools so the paint on the ladder and
  // quartz still read in the overlap of two lights.
  vec3 peak=max(c-.71,0.);
  c=min(c,vec3(.71))+.29*peak/(.29+peak);
  float mist=smoothstep(6.,24.,dist);
  if(world.x<1382. && viewer.x<1382.)mist=max(mist,smoothstep(6.,11.,abs(rel.y)));
  if(!actor && world.z>16. && material!=22)
    mist=max(mist,smoothstep(16.,20.8,world.z)*(1.-smoothstep(14.,19.,viewer.z))*(lamp.w==0.? .84:.43));
  if(material==23){
    c=color*vec3(.72,.77,.81)*(.69+.31*shade)*(.46+.54*smoothstep(19.,33.,world.z));
    mist=1.-smoothstep(16.,22.,world.z);
  }
  if(material==8 && color.r>.98){
    c=outside;
    if(world.z>32. && exitView>0.)
      c=mix(c,texelFetch(canyon,ivec2(gl_FragCoord.xy),0).rgb,exitView);
    mist=0.;
  }
  c=mix(c,vec3(.034,.054,.084),mist);
  if(fading)c=mix(c,texelFetch(canyon,ivec2(gl_FragCoord.xy),0).rgb,smoothstep(0.,1.,fade));
  pixel=vec4(c,1.);
}`
