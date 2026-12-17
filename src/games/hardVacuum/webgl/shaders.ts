import { WALL_DEPTH } from './projection.ts'
import { lighting } from './lighting.ts'
export const maskVertex = `#version 300 es
layout(location=0) in vec2 point;
uniform vec2 camera;
uniform vec2 pixels;
void main() {
  gl_Position=vec4((point-camera)*pixels,0.,1.);
}`

export const maskFragment = `#version 300 es
precision mediump float;
out vec4 result;
void main() { result=vec4(0.); }`

export const meshVertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 bary;
layout(location=3) in vec3 wires;
layout(location=4) in float crack;
layout(location=5) in vec4 paint;
flat out vec4 material;
uniform bool wall;
uniform mat3 pose;
uniform mat3 local;
uniform vec3 offset;
uniform vec2 anchor;
uniform vec2 pixels;
uniform vec4 projection;
uniform float zoom;
out vec3 coord;
out vec3 place;
out vec2 screen;
flat out vec3 edge;
flat out vec3 facing;
flat out float fissure;
void main() {
  material=paint;
  float size=projection.x,focal=projection.y,layer=projection.z,recess=projection.w;
  vec3 p=pose*(local*position+offset);
  // Only the side walls span both planes. All other meshes project
  // about a fixed anchor on the plane of their housing or physics body.
  float relief=p.z*(recess>0. ? size/zoom : 1.);
  float k=focal/max(60.,focal+relief);
  vec2 view=anchor*(wall ? k : 1.) + p.xy*size*k;
  gl_Position=vec4(view*pixels,layer+(relief+recess)*.001,1.);
  coord=bary;
  place=p;
  screen=view;
  edge=wires;
  facing=pose*local*normal;
  fissure=crack;
}`

export const meshFragment = (headlight:boolean)=>`#version 300 es
precision highp float;
in vec3 coord;
in vec3 place;
in vec2 screen;
${lighting(headlight)}
uniform bool wall;
uniform vec4 projection;
flat in vec3 edge;
flat in vec3 facing;
flat in float fissure;
flat in vec4 material;
uniform vec3 mineralInk;
uniform vec4 surface;
out vec4 result;
void main() {
  float layer=projection.z,recess=projection.w;
  float opacity=surface.x,light=surface.y,emission=material.a;
  bool mineral=surface.z>0.,fractured=surface.w>0.;
  vec3 fill=material.rgb,ink=mineral ? mineralInk : fill;
  float wireWidth=mineral ? surface.z : max(.78,zoom*mix(1.23,1.5,emission)+light*.3);
  if(!wall && facing.z>.02) discard;
  vec3 delta=coord/max(vec3(.00001),sqrt(dFdx(coord)*dFdx(coord)+dFdy(coord)*dFdy(coord)));
  vec3 spill=reflected(screen/zoom,facing);
#ifdef HEADLIGHT
  // The depth strip sees the silhouette of a contact circle. Let raised
  // facets catch the light above their own shadow on the flight plane.
  float bias=wall || recess>0. ? 0. : max(0.,-place.z)+3.;
  spill+=vec3(.53,.84,1.)*headlight(screen/zoom,bias)*(.9+.55*dot(facing.xy,-pilot.xy));
#endif
  if(wall){
    float depth=place.z/${WALL_DEPTH}.;
    float along=dot(place.xy,vec2(-facing.y,facing.x));
    float repeatX=abs(mod(along,86.)-43.);
    float pillar=1.-smoothstep(1.3,3.2,repeatX);
    float band=1.-smoothstep(.5,2.3,min(abs(place.z-23.),abs(place.z-130.)));
    float strip=(1.-smoothstep(6.,8.,repeatX))*(1.-smoothstep(2.,4.,abs(place.z-36.)));
    float on=.64+.27*sin(seconds*1.8+floor(along/86.)*.8);
    float key=.56+.36*abs(dot(facing.xy,vec2(.4,-.91)));
    vec3 panel=vec3(.055,.115,.12)*key*(1.1-.75*depth);
    panel+=vec3(.11,.21,.19)*(band*.6+pillar*.56);
    panel+=vec3(.29,.84,.72)*strip*on;
    panel+=vec3(.09,.28,.24)*exp(-.043*abs(place.z-36.)-.085*repeatX);
    panel+=spill*(.26+band*.19+pillar*.12);
    result=vec4(panel,1.);
    return;
  }
  vec3 strokes=edge*(1.-smoothstep(vec3(wireWidth-.55),vec3(wireWidth+.55),delta));
  float line=max(strokes.x,max(strokes.y,strokes.z));
  float shade=max(0.,dot(facing,normalize(vec3(.25,-.45,-.86))));
  float base=mineral ? .10+.15*shade : .046+.098*shade;
  if(recess>0.) base=.07+.21*shade;
  vec3 color=fill*(mix(base,.4+.34*shade,emission)+light*.25);
  vec3 bloom=edge*exp(-delta*.52);
  color+=ink*max(bloom.x,max(bloom.y,bloom.z))*(emission*.19+light*.31);
  float contrast=mineral ? 1. : .72+.28*shade;
  bool ship=layer<-.5;
  if(ship){
    float rim=1.-abs(facing.z);
    color+=ink*(.05+rim*.24);
    contrast=1.;
  }else{
    color+=spill*(.15+.13*shade);
    color+=ink*emission*.10;
  }
  color=mix(color,ink,line*contrast);
  if(fractured && fissure>.5) {
    float cut=abs(coord.x-.37+.17*sin(coord.y*7.))/max(.001,fwidth(coord.x));
    color+=vec3(.72,.14,.06)*(1.-smoothstep(.1,1.05,cut))*smoothstep(.02,.16,coord.z);
  }
  result=vec4(color*opacity,opacity);
}`
