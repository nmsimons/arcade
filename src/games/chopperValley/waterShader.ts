import { dam } from './valley.ts'
import { brink, mouth } from './canyon.ts'

// The shallows follow the surveyed bank. Small strokes drift downstream,
// leaving the strongest white for the boat wake, downwash and falls.
export const waterShader = `
if(material==2){
  #ifdef LARGE_REGION
  vec2 flow=uv.yx;
  float edge=min(1.,color.r*(2.2/1.2));
  #else
  bool spring=world.z>${dam.pool}.1;
  bool lake=world.z>0. && !spring;
  bool canyon=world.z<0. && uv.x>=${mouth}.;
  // When a bank fades, the hidden part of its water triangle must
  // still stop at the surveyed shore. Allow for the 8-bit depth sample.
  if((spring && color.r>.669) || (flightView.y>0. && ((lake && color.r>12.1/32.) || (canyon && color.r>.674))))discard;
  vec2 flow=canyon?vec2(uv.x-world.z,72.*color.g):uv;
  float edge=spring?1.5*color.r:lake?min(1.,color.r*(32./12.)):canyon?color.r*1.5:abs(color.r*2.-1.);
  #endif
  float bend=noise(flow*vec2(.067,.17));
  vec2 drift=flow-vec2(clock*.73,0.);
  float swell=noise(drift*vec2(.29,1.26)+bend*.69);
  float shore=edge+.134*bend+.057*swell;
  float shelf=.47*step(.66,shore)+.53*step(.81,shore);
  c=mix(vec3(.135,.325,.368),vec3(.276,.527,.487),shelf);
  c+=.024*step(.19,bend+.29*swell);
  c=mix(c,vec3(.431,.614,.512),step(.93,shore));
  #ifndef LARGE_REGION
  if(spring){
    // Pale sinter at the edge gives way to jade, then to the dark vents.
    float depth=clamp(2.-3.*color.r,0.,2.);
    float d=depth+.046*swell+.039*bend;
    c=mix(vec3(.63,.81,.61),vec3(.204,.747,.668),smoothstep(-.05,.34,d));
    c=mix(c,vec3(.015,.448,.476),smoothstep(.22,1.47,d));
    vec2 mineral=uv*vec2(2.17,2.43);
    float caustic=abs(noise(mineral+clock*.28)+noise(mineral.yx*.74-clock*.23));
    c+=vec3(.144,.16,.125)*(1.-smoothstep(.0,.061,caustic))*(1.-smoothstep(.25,1.5,d));
  }
  if(lake){
    float shoal=.52*step(.55,shore)+.48*step(.79,shore);
    c=mix(vec3(.092,.291,.362),vec3(.208,.551,.512),shoal);
    c+=vec3(.021,.036,.032)*step(.22,noise(uv*.039)+.36*bend);
    c=mix(c,vec3(.448,.653,.551),step(.925,shore));
  }
  #endif
  // The same filtered brush as grass. Stretch along the current and
  // bring up only a few glints at the crest of each passing wave.
  vec4 mark=texture(brushes,(drift+vec2(0.,bend*.45))/vec2(34.,13.))-vec4(128./255.);
  float strokes=.285+.715*smoothstep(7.,24.,distance(world,viewer));
  c+=strokes*(.09*mark.a+.25*mark.r+.37*max(mark.r,0.)*smoothstep(-.18,.25,swell));
  c+=.155*smoothstep(.95,1.01,shore+.09*swell)*smoothstep(-.25,.1,swell);
  #ifndef LARGE_REGION
  vec2 below=uv-vec2(${(dam.x + 9).toFixed(2)},${dam.y.toFixed(2)});
  float spray=length(vec2(.14*below.x,.32*max(0.,abs(below.y)-7.6)))-.43*swell-.32*mark.a;
  float plume=1.-.54*step(.31,spray)-.46*step(.66,spray);
  c=mix(c,vec3(.776,.914,.862)+.16*mark.a,plume);
  if(canyon && color.b>.0){
    vec2 current=flow-vec2(clock*(2.6+step(${brink}.,world.x)*5.),0.);
    float crest=noise(current*vec2(.64,1.1)+bend*.76);
    float curl=noise(current*vec2(1.54,.34)+vec2(swell*1.4,0.));
    float ripple=color.b+.52*crest+.43*curl+.21*bend;
    c=mix(c,vec3(.26,.58,.595),step(.47,ripple));
    c=mix(c,vec3(.585,.821,.801),step(.65,ripple));
    c=mix(c,vec3(.89,.98,.928),step(.789,ripple));
    if(uv.x>${brink}.){
      c*=1.-.24*step(10.,-world.z)-.36*step(20.,-world.z)-.28*step(28.,-world.z);
    }
  }
  #endif
  float ring=dist+.22*bend+.09*swell;
  float crest=smoothstep(.61,.97,cos(ring*4.3-clock*7.));
  c+=wash*(.1+.41*crest)*smoothstep(.4,3.,ring)*(1.-smoothstep(3.,8.,ring))*(.76+swell);
}
if(material==12){
  if(world.z<0. || world.z>=${dam.pool}.0)c=vec3(.778,.915,.874)+.095*noise(uv*vec2(.85,1.3)-vec2(clock*1.8,0.));
  else{
    vec2 fall=vec2(uv.y,world.z+clock*9.);
    float run=noise(fall*vec2(1.7,.26));
    float curtain=noise(vec2(uv.y*.76,0.));
    c=vec3(.33,.617,.683)+.055*step(.15,curtain);
    c+=.115*smoothstep(-.1,.04,curtain+.28*run)+.255*smoothstep(.235,.325,run+.33*curtain);
    c=mix(c,vec3(.807,.944,.909),1.-step(1.4,world.z+run*1.8));
  }
}
`
