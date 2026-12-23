import { beamShader } from './headlight.ts'
// One instance per segment, triangle, light pool or character. Distances
// are pixels, so a fine wire still has a soft edge at the minimum zoom.
export const inkVertex = `#version 300 es
layout(location=0) in vec4 ends;
layout(location=1) in vec4 paint;
layout(location=2) in vec4 nextPaint;
layout(location=3) in vec4 thirdPaint;
layout(location=4) in vec4 shape;
layout(location=5) in vec4 effect;
uniform vec2 resolution;
out vec2 uv;
flat out vec4 a;
flat out vec4 b;
flat out vec4 c;
flat out vec4 style;
flat out vec4 fx;
flat out float span;
void main(){
  vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
  vec2 p;
  a=paint;b=nextPaint;c=thirdPaint;style=shape;fx=effect;
  uv=corner;
  span=1.;
  if(shape.x>=0.){
    vec2 axis=ends.zw-ends.xy;
    span=max(length(axis),.0001);
    axis/=span;
    float r=shape.x+1.+effect.x*2.5;
    uv=mix(vec2(-r),vec2(span+r,r),corner);
    p=ends.xy+mat2(axis,vec2(-axis.y,axis.x))*uv;
  }else if(shape.x==-1.){
    p=gl_VertexID<2 ? mix(ends.xy,ends.zw,corner.x) : shape.zw;
  }else{
    p=mix(ends.xy,ends.zw,corner);
    if(shape.x==-3.) uv=shape.yz+corner*effect.xy;
  }
  gl_Position=vec4(p/resolution*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`

export const inkFragment = (headlight:boolean)=>`#version 300 es
precision highp float;
uniform sampler2D glyphs;
uniform vec2 resolution;
uniform float zoom;
${headlight ? beamShader : ''}
in vec2 uv;
flat in vec4 a;
flat in vec4 b;
flat in vec4 c;
flat in vec4 style;
flat in vec4 fx;
flat in float span;
out vec4 result;
void main(){
  vec4 color=a;
  if(style.x>=0.){
    float t=clamp(uv.x/span,0.,1.);
    float cap=abs(uv.x-span*t);
    float d=length(vec2(cap,uv.y));
    float cov=clamp(.5+style.x-d,0.,1.)*min(1.,style.x*2.);
    if(fx.y<.5)cov*=clamp(.5+min(uv.x,span-uv.x),0.,1.);
    if(style.z>0.) {
      float dash=mod(uv.x+style.y,style.z);
      cov*=smoothstep(-.5,.5,min(dash,style.w-dash));
    }
    color=mix(a,b,t);
#ifdef HEADLIGHT
    if(fx.z>0.){
      vec2 p=(gl_FragCoord.xy-.5*resolution)*vec2(1.,-1.)/zoom;
      float lit=headlight(p,0.);
      color=mix(color,vec4(.59,.88,1.,.93),lit);
    }
#endif
    color.a*=cov;
    if(fx.x>0.){
      float g=exp(-.5*d*d/(fx.x*fx.x))*c.a;
      result=vec4(color.rgb*color.a+c.rgb*g*(1.-color.a),color.a+g*(1.-color.a));
      return;
    }
  }else if(style.x==-2.){
    float d=(length(uv*2.-1.)-style.y)/(1.-style.y);
    float mid=style.z;
    color=d<mid ? mix(a,b,clamp(d/mid,0.,1.)) : mix(b,c,smoothstep(mid,1.,d));
  }else if(style.x==-3.){
    // Filter over the full pixel footprint. A sharper mip bias plus a
    // contrast threshold made thin stems flicker during fractional pans.
    float coverage=texture(glyphs,uv).a;
    // Survey labels have a narrow dark keyline over busy room contours.
    if(style.w>0.){
      vec2 dx=dFdx(uv)*style.w,dy=dFdy(uv)*style.w;
      coverage=max(coverage,max(texture(glyphs,uv+dx).a,texture(glyphs,uv-dx).a));
      coverage=max(coverage,max(texture(glyphs,uv+dy).a,texture(glyphs,uv-dy).a));
    }
    color.a*=min(1.,coverage*1.17);
  }
  result=vec4(color.rgb*color.a,color.a);
}`
