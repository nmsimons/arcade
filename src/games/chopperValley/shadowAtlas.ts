// One fixed world scale per quadrant. Resizing a single sun camera with
// every change in pitch or altitude made the entire forest jump at once.
export const radii = [16, 48, 144, 432] as const
export const minCliffIncidence = .055

export function alignShadows(grids: Float32Array, x: number, y: number, size: number) {
  for (let i = 0; i < radii.length; i++) {
    const step = 4 * radii[i] / size
    grids[i * 3] = Math.round(x / step) * step
    grids[i * 3 + 1] = Math.round(y / step) * step
    grids[i * 3 + 2] = radii[i]
  }
}

export const canopyShade = `
flat in highp int material;
centroid in vec3 world;
in vec3 vapor;
uniform float clock;
uniform sampler2D grain;
void main(){
  if(material==7||material==13)discard;
  // Only the near map and the actor map see gaps in the foliage.
  // Align them along each light ray through overlapping tiers of leaves.
  // The next cascade blends the flecks away beyond walking distance.
  if(material==4 && vapor.y>0. && radius<=${radii[0]}.){
    vec2 p=world.xy-world.z*sunSlope;
    vec2 sway=vec2(.039,.031)*sin(clock*1.6+dot(p,vec2(.39,.28)));
    vec2 uv=p-sway;
    float gap=textureLod(grain,uv*(3.19/128.),0.).r;
    gap+=.61*textureLod(grain,uv*(9.99/128.),0.).r;
    if(gap>1.04)discard;
  }
}
`

export const atlasShader = `
uniform vec3 grids[4];
// A separable tent over three texels takes four bilinear comparisons.
// The weights follow the fractional position inside the shadow grid.
// Shift each tap along the receiver plane to avoid self-shadowing on
// roofs and cliff faces without detaching feet from the ground.
float tent(sampler2DShadow map,vec3 p,float size,vec2 gradient){
  vec2 f=fract(p.xy*size-.5);
  vec2 a=3.-2.*f,b=1.+2.*f;
  vec2 lo=(f-1.)/a-f;
  vec2 hi=1.+f/b-f;
  vec3 u=vec3(1./size,0.,gradient.x),v=vec3(0.,1./size,gradient.y);
  float row0=a.x*texture(map,p+lo.x*u+lo.y*v)+b.x*texture(map,p+hi.x*u+lo.y*v);
  float row1=a.x*texture(map,p+lo.x*u+hi.y*v)+b.x*texture(map,p+hi.x*u+hi.y*v);
  return (a.y*row0+b.y*row1)/16.;
}

// Close cliff faces magnify one shadow texel into several rows of
// art pixels. Combine a wider 1:3:4:3:1 footprint in nine comparisons.
float cliffLight(vec3 p,float size,vec2 gradient){
  vec2 f=fract(p.xy*size-.5);
  vec2 a=4.-3.*f,b=1.+3.*f;
  vec2 lo=-1.-(1.-f)/a-f,mid=(3.+f)/7.-f,hi=2.+f/b-f;
  vec3 u=vec3(1./size,0.,gradient.x),v=vec3(0.,1./size,gradient.y);
  vec3 left=p+lo.x*u,centerPoint=p+mid.x*u,right=p+hi.x*u;
  vec3 low=lo.y*v,middle=mid.y*v,high=hi.y*v;
  float top=a.x*texture(shadowMap,left+low)+7.*texture(shadowMap,centerPoint+low)+b.x*texture(shadowMap,right+low);
  float row=a.x*texture(shadowMap,left+middle)+7.*texture(shadowMap,centerPoint+middle)+b.x*texture(shadowMap,right+middle);
  float bottom=a.x*texture(shadowMap,left+high)+7.*texture(shadowMap,centerPoint+high)+b.x*texture(shadowMap,right+high);
  return (a.y*top+7.*row+b.y*bottom)/144.;
}

float shadowAt(int level,vec2 point,vec3 n,vec3 ray,bool rockSide){
  vec3 grid=grids[level];
  float extent=grid.z;
  vec2 base=vec2(level&1,level>>1)*.5+.25;
  vec3 samplePos=vec3(base+.25*(point-grid.xy)/extent,.5-.5*world.z/sunDepth);
  float size=float(textureSize(shadowMap,0).x);
  float stepZ=2.*extent/(size*sunDepth);
  // At grazing angles a single texel can reach across both the ledge
  // and the backing cliff. Limit the reach on those near-vertical faces.
  float incidence=dot(n,ray);
  float limit=material==11?${minCliffIncidence}:material==4?.09:.16;
  vec2 slope=n.xy/max(limit,abs(incidence));
  vec2 gradient=stepZ*slope*sign(incidence);
  float rise=abs(slope.x)+abs(slope.y);
  float bias=stepZ*(.18+rise)+.003/sunDepth;
  if(material==11 || rockSide)bias+=.46*stepZ;
  // The raised road ribbons and their paint sit up to 2 cm over the
  // turf. They should receive shadows without outlining their own edge.
  if(material==1 || material==19 || material==20)bias=max(bias,.014/sunDepth);
  samplePos.z-=bias;
  if(rockSide || (level==0 && (material==1 || material==11)))return cliffLight(samplePos,size,gradient);
  return tent(shadowMap,samplePos,size,gradient);
}

float landscapeLight(vec3 n,vec3 ray,bool rockSide){
  vec2 point=world.xy-world.z*sunSlope;
  // Blend using the unsnapped centre. Even during a slow pan only the
  // mix changes, never the position of a texel relative to the scenery.
  vec2 d=abs(point-lightCenter);
  float reach=max(d.x,d.y);
  if(reach>=grids[3].z*.97)return 1.;
  int level=reach<grids[0].z*.97?0:reach<grids[1].z*.97?1:reach<grids[2].z*.97?2:3;
  float lit=shadowAt(level,point,n,ray,rockSide);
  float fade=smoothstep(.67,.97,reach/grids[level].z);
  if(fade>0.){
    float next=level==3?1.:shadowAt(level+1,point,n,ray,rockSide);
    lit=mix(lit,next,fade);
  }
  return lit;
}
`
