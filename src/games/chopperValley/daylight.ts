// Preserve the near-vertical landing cue at noon. The sky, shadow
// casters and receivers use the same ray, independent of camera mode.
export const sunlight = { x: .022, y: -.009 }

// Six different banks, high towers over some ridges and thin streaks
// over others. Keep each profile inside its angular sector. Project the
// drift onto a level cloud deck, so a turn never drags the clouds along.
export const clouds = `
float puff(vec2 p,vec2 size){
  vec2 q=abs(p)/size;
  return max(max(.76*q.x+.55*q.y,.3*q.x+.94*q.y),.935*q.x+.24*q.y);
}
vec3 fairWeather(vec3 sky,vec3 dir,float night){
  if(dir.z<.06 || dir.z>.63)return sky;
  float drift=sin(clock*.0031);
  vec2 v=dir.xy+dir.z*vec2(.38,-.155)*drift;
  float sector=atan(v.y,v.x)*(6./6.2831853)+3.24;
  float id=mod(floor(sector),6.);
  float seed=fract(id*.723+.074);
  float top=fract(id*.416+.125);
  float base=.083+.135*seed;
  vec2 p=vec2(fract(sector)-.5+.054*(seed-.5), (dir.z-base)/(.56+.29*top));
  p.x*=(step(.42,seed)*2.-1.)*(1.06+.22*seed);
  float a=.108-.21*top;
  float tower=puff(p-vec2(a,.046+.043*top),vec2(.093+.027*seed,.048+.091*top));
  float cap=puff(p-vec2(a-.097,.032+.035*seed),vec2(.077,.057+.036*seed));
  float crest=puff(p-vec2(a+.104,.051-.029*seed),vec2(.061+.024*top,.043+.062*top));
  float shelf=puff(p-vec2(-.012,.029),vec2(.244+.058*seed,.046));
  float peak=min(cap,min(tower,crest));
  float front=puff(p-vec2(a-.048,.025),vec2(.108,.049+.033*seed));
  float tail=puff(p-vec2(-.173,.037),vec2(.076,.029+.045*top));
  float lower=min(min(front,tail),puff(p-vec2(.165,.022),vec2(.152,.033)));
  float comb=min(peak,shelf);
  float baseLine=p.y-.04*abs(p.x+.1)+.027*p.x;
  float shape=max(min(comb,lower),1.-baseLine*14.);
  float light=baseLine-.024*abs(p.x+.16)+.039*p.x;
  float edge=1.-smoothstep(.966,1.006,shape);
  float sunlit=smoothstep(.011,.017,light+.015*abs(p.x));
  float glint=smoothstep(.955,1.04,lower)*smoothstep(.966,1.,shelf);
  float haze=.64+.28*top;
  // Detached shreds sit higher and further behind the nearest cloud.
  if(top<.79){
    float wisp=puff(p-vec2(.275,.132+.12*seed),vec2(.048+.1*top,.02+.011*seed));
    float edgeWisp=puff(p-vec2(.195,.118+.12*seed),vec2(.074,.011));
    float streak=1.-smoothstep(.93,1.01,min(wisp,edgeWisp));
    haze+=streak*(.32-haze)*(1.-edge);
    edge=max(edge,streak);
  }
  if(seed>.5){
    float streak=puff(p-vec2(-.337,.052),vec2(.098,.015));
    float fleck=1.-smoothstep(.941,1.032,streak);
    haze+=fleck*(.55-haze)*(1.-edge);
    edge=max(edge,fleck);
  }
  if(edge<=0.)return sky;
  vec3 cloud=mix(vec3(.683,.787,.868),vec3(.876,.919,.927),sunlit);
  cloud=mix(cloud,vec3(1.,.986,.898),glint);
  #ifdef FULL_MOON
  float sunset=4.*night*(1.-night);
  vec3 gold=mix(vec3(.655,.449,.519),vec3(1.,.613,.289),sunlit);
  gold=mix(gold,vec3(1.,.893,.604),glint);
  cloud=mix(cloud,gold,sunset);
  cloud=mix(cloud,vec3(.037,.066,.151)+.032*glint,smoothstep(.47,.99,night));
  #endif
  return mix(sky,cloud,edge*mix(haze,1.,smoothstep(.08,.45,night)));
}
`

export const daylight = `
  vec3 sight=normalize((world-center)*lens-vec3(azimuth.yx*elevation.y,elevation.x));
  vec3 sunDir=normalize(vec3(lightSlope,1.));
  float up=max(0.,n.z);
  float face=max(0.,dot(n.xy,vec2(-.81,.58)));
  float facing=clamp(-dot(n,sight),0.,1.);

  // Cool skylight on upward planes. Under an overhang the ochre of the
  // ground bounces onto the underside. Keep the key warm and off-axis.
  vec3 sky=mix(vec3(.53,.54,.58),vec3(.542,.655,.78),up);
  sky+=vec3(.065,.044,.018)*max(0.,-n.z);
  // A broad, warm side light models the faces of the little wooden
  // houses and trees without moving the helicopter's shadow.
  float relief=max(0.,dot(n,normalize(vec3(.53,.385,1.))));
  if(material==11){
    // On a steep face a single triangle can run from foot to crest.
    // Borrow light from the adjoining planes without rounding its edge.
    float shape=max(0.,.834*(1.-color.r)-(color.b-.5));
    relief=mix(relief,shape,.72*smoothstep(.038,.44,color.r));
  }
  float beam=min(1.,mix(direct,relief,.91)*1.23)*lit;
  vec3 key=vec3(.57,.403,.205);
  vec3 bounce=vec3(.012,.025,.045)*(1.-up);
  bool cabin=material==5||material==6||material==7;
  bool actor=cabin||material==26||material==27;
  if(actor){
    sky+=vec3(.135,.132,.095)*(1.-up);
    key*=.87;
  }
  if(material==4){
    // The thinner sprays pass a little amber light through the crown.
    sky*=vec3(.933,.985,1.02);
    key+=vec3(.073,.037,0.);
  }
  if(material==8){
    sky+=vec3(.11,.095,.065)*(1.-up);
    if(vapor.x==4.)sky+=vec3(.19,.151,.09);
  }
  if(material==10){
    sky+=vec3(.12,.15,.077);
    key*=.7;
  }
  if(material==11){
    float wall=smoothstep(.14,.66,color.r);
    sky=mix(sky,(sky+.058*face)*mix(vec3(.64,.72,.81),vec3(1.),lit),wall);
  }else if(rockSide){
    // The open sky is a much smaller source under a lip, even on the
    // shaded side of the ridge where the direct beam is already weak.
    sky=(sky+.115*face)*mix(vec3(.49,.57,.69),vec3(1.),lit);
  }
  c=c*(sky+key*beam)+bounce;
  if(material==11){
    float snowBounce=smoothstep(.58,.8,paint.b)*smoothstep(50.,115.,world.z);
    c+=snowBounce*vec3(.172,.143,.095)*(1.-up)*lit*(1.-.85*beam);
  }
  if(actor && !rotor){
    // A narrow edge catches the sky on enamel, helmets and curved panels.
    float gloss=max(0.,dot(n,normalize(sunDir-sight)));
    float rim=pow(1.-facing,3.)*(.25+.75*up);
    c+=vec3(.111,.15,.18)*rim;
    c+=vec3(.24,.21,.16)*lit*pow(gloss,32.)*(material==26?.27:1.)*(1.-.7*color.r);
    if(material==5)c*=1.04;
  }
  if(material==2){
    float shine=pow(max(0.,dot(reflect(sight,n),sunDir)),12.);
    // The glancing view gets its sun from the landscape reflection.
    // Break the steeper, overhead glint across the current as well.
    vec2 flow=uv-vec2(.73*clock,0.);
    float crest=noise(flow*vec2(.53,3.68));
    float near=1.-smoothstep(9.,19.,length(eye));
    crest=mix(crest,noise(flow*vec2(9.36,6.44)+crest),near);
    shine*=mix(1.,smoothstep(.34,.86,-sight.z),near);
    c+=vec3(.032,.068,.095)*pow(1.-facing,2.);
    c+=vec3(.95,.93,.78)*lit*shine*smoothstep(.27,.42,crest);
  }
  if(!cabin)c*=1.-.32*exp(-dist*dist*.25)*exp(-abs(p.z)*.65);
`

// The air is in front of the entire landscape, including dark openings.
// Apply this after local lighting and before the final sky transition.
export const atmosphere = `
  float rangeToScene=length(eye);
  if(rangeToScene>74.){
    float haze=smoothstep(74.,330.,rangeToScene)*.164+smoothstep(240.,980.,rangeToScene)*.228;
    float hill=smoothstep(13.,64.,world.z)*smoothstep(94.,395.,rangeToScene);
    vec3 air=mix(vec3(.625,.759,.806),vec3(.496,.653,.831),hill);
    haze+=.118*hill;
    #ifdef FULL_MOON
    haze*=1.-dusk;
    #endif
    c=mix(c,air,haze);
  }
`
