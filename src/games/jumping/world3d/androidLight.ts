/** Inserted into the solid fragment shader after the room light functions.
 * A mask from the original artwork carries the faceplate (R) and lights (G).
 * IDs 0..10 index the helmet, torso, hips and eight limb plates. The joint
 * frame and grips receive shadows without contributing extra occluders. */
export const ANDROID_LIGHT = `
uniform vec4 bones[22],helmetPos,helmetBasis,bodySpine,bodyFace,cellInk;
uniform sampler2D markings;
vec2 shellDirection() {
  return day > .5 ? mix(-SUN_DIR * (.54 + .46 * actorSun), actorLamp, min(1., length(actorLamp))) : actorLamp;
}
// Cuffs, wheels and chassis take the same exposure and light direction as
// android shells. Their markings are painted separately, with no highlight.
vec3 equipmentShading() {
  solidFace = 0.;
  vec3 e = exposureAt(world, vec3(0.), meshShare, thing.x, 0.);
  vec2 toward = shellDirection();
  vec3 n = normalize(facing), h = normalize(normalize(vec3(toward, -.38)) + vec3(0., 0., -1.));
  float diffuse = dot(n.xy, toward);
  float reflection = pow(max(0., dot(n, h)), 19.) * min(1., length(toward));
  vec3 ink = tint.rgb * (1. + .2 * diffuse) + .072 * reflection;
  return max(ink * e, tint.rgb * thing.y);
}
vec3 bodyShading(int id) {
  solidFace=0.;
  vec3 e=exposureAt(world,vec3(0.),meshShare,thing.x,0.);
  vec2 toward=shellDirection();
  float energy=min(1.,length(toward));
  vec3 n=normalize(facing),l=normalize(vec3(toward,-.38)),albedo=tint.rgb;
  float size=cellInk.w;
  bool robot=bodyFace.w>.5;
  float emitter=0.,faceArea=0.;
  if(id==0){
    vec2 local=(world.xy-helmetPos.xy)*helmetPos.w;
    vec2 uv=.5+vec2(dot(local,helmetBasis.xy),dot(local,helmetBasis.zw));
    vec2 field=texture(markings,uv).rg;
    float visible=1.-smoothstep(.04,.28,n.z);
    faceArea=min(field.x+field.y,1.)*visible;
    albedo=mix(albedo,bodyFace.rgb,faceArea);
    emitter=field.y*visible;
  }
  if(id==1&&n.z<0.){
    vec2 axis=bodySpine.zw-bodySpine.xy,off=world.xy-bodySpine.xy;
    float along=dot(off,axis)/max(.001,dot(axis,axis));
    float across=abs(dot(off,vec2(axis.y,-axis.x)))/max(.001,length(axis)*size);
    float cell=cellInk.z;
    float lengthUnits=length(axis)/size;
    float mark=length(vec2(across,max(0.,abs(along-.47)-.11)*lengthUnits));
    float housing=length(vec2(across,max(0.,abs(along-.46)-.20)*lengthUnits));
    float signal=length(vec2(across,max(0.,abs(along-.46)-.12)*lengthUnits));
    if(cell>.02&&housing<1.9*cell)
      albedo=signal<1.05*cell?vec3(.66,.94,.51):vec3(cellInk.y);
    else if(mark<.70)albedo=robot?vec3(.8,.678,.447):vec3(cellInk.x);
  }
  // Approximate the other parts by the current pose's tapered capsules.
  // Distance to a ray towards the strongest visible source gives a soft shadow.
  float shadow=0.,ao=0.;
  vec3 origin=world+.21*size*n;
  for(int i=0;i<11;i++){
    if(i==id)continue;
    vec4 A=bones[2*i],B=bones[2*i+1];
    vec3 ba=B.xyz-A.xyz,w=origin-A.xyz;
    float ab=dot(ba,ba),ll=dot(l,ba);
    float h=clamp((dot(w,ba)-dot(l,w)*ll)/max(.0001,ab-ll*ll),0.,1.);
    vec3 toPart=ba*h-w;
    float r=mix(A.w,B.w,h);
    float t=dot(toPart,l);
    float d=length(toPart-t*l);
    float cone=.23*size+.12*max(t,0.);
    float block=(1.-smoothstep(r-cone,r+cone,d))*smoothstep(.1,1.0,t/size);
    shadow=max(shadow,block);
    float u=clamp(dot(w,ba)/max(.0001,ab),0.,1.);
    vec3 v=ba*u-w;
    float gap=length(v)-mix(A.w,B.w,u);
    ao=max(ao,(1.-smoothstep(-.2*size,2.6*size,gap))*smoothstep(-.6,.65,dot(v,n)/max(.01,length(v))));
  }
  float hard=id==12||id==13?.4:1.;
  float diffuse=dot(n.xy,toward);
  float satin=pow(max(0.,dot(n,normalize(l+vec3(0.,0.,-1.)))),19.)*energy;
  float gain=hard*(1.-.67*faceArea);
  vec3 highlight=mix(vec3(.98,.985,1.),vec3(1.,.95,.85),float(day<.5));
  vec3 ink=albedo+gain*(max(diffuse,0.)*.148*(highlight-.6*albedo)+min(diffuse,0.)*.18*albedo+
        highlight*(robot?.057:.086)*satin*(1.-shadow));
  vec3 shaded=max(ink*e,albedo*thing.y);
  shaded*=1.-(.096*ao+.225*energy*shadow)*(1.-.56*faceArea);
  shaded=max(shaded,albedo*thing.y);
  return mix(shaded,robot?vec3(1.,.82353,.47843):vec3(.66275,.93725,.5098),emitter);
}
`
