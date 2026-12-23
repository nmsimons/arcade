// R is lateral position across the entire formation including the verge.
// G releases the edge and paint at intersections. B changes from no paint
// through broken white to double white. The fractional material carries
// distance along the road, wrapped every twelve metres.
export const roadShader = `
#ifdef LARGE_REGION
if(material>=22 && material<=25){
  bool asphalt=material<=23;
  bool path=material==25;
  float halfWidth=material==22?3.7:material==23?3.25:material==24?2.3:.725;
  float span=halfWidth+(asphalt?1.55:path?.48:1.05);
  float across=(color.r*2.-1.)*span;
  float side=abs(across);
  float along=vapor.z*16.;
  float mottle=noise(uv*.43)+.65*noise(uv*.13);
  float dust=.173*flecks.g+.044*flecks.a;
  vec3 gravel=vec3(.63,.534,.406)+dust+mottle*.056;
  float edge=side-halfWidth;
  float ragged=edge+mottle*.38+flecks.a*.14;
  // Let the underlying grass and rock break through in the last few
  // decimetres. The irregular edge stays fixed in world coordinates.
  if(ragged>(asphalt?1.08:path?.14:.56))discard;
  if(asphalt){
    float tracks=abs(abs(side-1.69)-.84);
    float polish=1.-smoothstep(.12,.50,tracks);
    float repair=smoothstep(.26,.30,noise(uv*.071)+.19*noise(uv*.53));
    vec3 tar=vec3(.284,.305,.312)+.093*flecks.b+mottle*.018-.034*repair;
    tar+=.019*polish-.026*(1.-smoothstep(.0,.24,side));
    float lip=edge+.022*flecks.a+.054*mottle;
    tar+=smoothstep(-.59,-.04,lip)*(.067+dust*.5);
    c=mix(tar,gravel,smoothstep(-.06,.08,lip));
    float pixel=max(.012,.52*fwidth(across));
    float paint=1.-smoothstep(.066-pixel,.066+pixel,abs(edge+.35));
    float dash=1.-smoothstep(1.68-.5*fwidth(along),1.68+.5*fwidth(along)+.001,abs(along-6.));
    float broken=dash*(1.-smoothstep(.075-pixel,.075+pixel,side));
    float barrier=1.-smoothstep(.065-pixel,.065+pixel,abs(side-.142));
    float centre=mix(broken,barrier,smoothstep(.55,.82,color.b));
    float stripe=max(centre,paint)*smoothstep(.02,.42,color.b)*color.g;
    c=mix(c,vec3(.94,.92,.80),stripe*.88);
  }else{
    float wobble=mottle*.12+flecks.a*.064;
    float rut=abs(side-.90+wobble);
    float wheel=(1.-smoothstep(.09,.39,rut))*color.g;
    vec3 soil=vec3(.615,.468,.32)+dust+mottle*.066;
    if(path) c=soil+.105-.12*smoothstep(.12,.8,side+wobble);
    else{
      float crown=(1.-smoothstep(.18,.69,side+wobble))*smoothstep(-.37,.31,mottle+flecks.a*.24);
      c=mix(soil,vec3(.45,.446,.246)+dust,crown*color.g*.71);
      c+=wheel*vec3(.086,.095,.092);
      c-=.061*color.g*(1.-smoothstep(.015,.125,abs(rut-.26)));
      c=mix(c,gravel,smoothstep(-.65,.12,ragged));
      c=dirtRoad(c,side,edge,color.g,false,flecks);
    }
  }
  c-=.086*smoothstep(-.06,1.,ragged);
}
#endif
`
