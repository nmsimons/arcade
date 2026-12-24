import { highwayHalfWidth, highwayShoulder, sealEnd } from './townPaving.ts'
import { tunnel } from './blackwood.ts'
import { dam, west } from './lake.ts'
import { boundary } from './relief.ts'
import { east, mouth } from './canyon.ts'
// Metres across a dirt formation. Let the original survey paint take
// over at altitude. All grain stays fixed to the ground as the view turns.
export const dirtDetail = `
float aggregate(float scatter, float grit, vec4 flecks){
  return .053*scatter+.037*grit+.192*flecks.g+.08*flecks.a
    +.108*smoothstep(.35,.44,grit)-.085*smoothstep(.33,.43,-grit);
}
// Loose aggregate collects at the broken edge. The middle of each
// wheel track is burnished. Broad patches are laid on the same surface.
vec3 sealedRoad(vec3 base,float edge,float track,vec4 flecks,float closeUp){
  if(closeUp<=0.)return base;
  vec2 p=world.xy;
  float grain=noise(p*9.3),grit=noise(p*3.15);
  float mottle=noise(p*.57)+.43*noise(p*.14);
  float repair=noise(p*.125)+.22*mottle+.057*grit;
  float resurfaced=smoothstep(.272,.297,repair);
  float join=1.-smoothstep(.008,.026,abs(repair-.276));
  float dust=smoothstep(-.54,.038,edge+.22*mottle+.14*grit);
  float stones=.10*flecks.g+.155*flecks.b+.028*grain+.017*grit;
  vec3 tar=vec3(.257,.296,.319)+.023*mottle+.019*flecks.a;
  tar+=stones*(.63-.28*track+.55*dust);
  tar-=.025*resurfaced+.025*join;
  tar+=vec3(.019,.029,.033)*track;
  tar+=vec3(.135,.109,.068)*dust*(.98+.62*grit);
  return mix(base,tar,closeUp);
}
vec3 dirtRoad(vec3 base, float side, float edge, float wear, bool wide, vec4 flecks){
  vec2 p=world.xy;
  float closeUp=1.-smoothstep(14.,46.,length(world-viewer));
  float mottle=noise(p*.72)+.47*noise(p*.27);
  float grit=noise(p*6.4);
  float scatter=noise(p*2.6)+.62*grit;
  float lip=edge+.19*scatter+.23*mottle+.08*flecks.a;
  float verge=smoothstep(-.51,.04,lip);
  float tread=wide?abs(side-1.35)-.79:side-.88;
  float rut=abs(tread+.17*mottle+.054*scatter);
  float worn=wear*(1.-smoothstep(.06,.36,rut+.13*scatter))*(.86+.52*mottle);
  float rim=wear*(1.-smoothstep(.02,.12,abs(rut-.265+.07*scatter)));
  // Compacted wheel paths, a shallow ridge of loose soil and small
  // broken clusters of light and dark stone between the tracks.
  float loose=1.-.74*worn;
  vec3 clay=vec3(.684,.547,.383)+vec3(.10,.084,.061)*mottle;
  clay+=vec3(.097,.111,.103)*worn-.062*rim*(.68+mottle);
  clay+=loose*aggregate(scatter,grit,flecks);
  float grass=smoothstep(.05,.37,mottle+.59*scatter);
  float crown=wear*(1.-smoothstep(.1,.54,side+.19*scatter));
  clay=mix(clay,vec3(.462,.479,.251)+.12*scatter,grass*(wide?.18:.72)*crown);
  clay=mix(clay,vec3(.49,.47,.275)+.13*scatter,verge*grass*.64*wear);
  return mix(base,clay,closeUp*(1.-smoothstep(-.25,.22,lip)));
}
`

// Broad, world-anchored colour breaks. Keep the same meadow through the
// seam between flat ground, the riverbank and the first foothills.
export const groundShader = `
vec4 flecks=vec4(0.);
if(land||material==3||material==9||material>=22)
  flecks=texture(brushes,uv/18.)-vec4(128./255.);
if(land){
  vec2 field=mat2(.92,.39,-.39,.92)*uv;
  float zone=noise(field*vec2(.033,.047))+.46*noise(uv*.081);
  float tufts=noise(uv*.24+zone*.36);
  float swath=zone+tufts*.17-soil.r*.38;
  float dry=smoothstep(-.31,.44,swath);
  float terrace=smoothstep(-.04,.018,swath)+smoothstep(.25,.32,swath)-.82;
  c=mix(vec3(.315,.473,.278),vec3(.701,.684,.369),dry*.45+.28);
  c+=terrace*vec3(.068,.048,.014)+flecks.r*vec3(.192,.18,.09)+flecks.a*vec3(.092,.081,.044);
  if(material==11){
    // The mesh supplies the planes, slope and hollows. Group the ridge
    // into sunlit granite, cool cuts, and unbroken snow caps.
    float z=world.z;
    float grade=color.r;
    float cleft=color.g-.5;
    float aspect=color.b-.5;
    float fold=noise(uv*.053+z*.01);
    float level=z+dot(uv,vec2(.09,-.037))+fold*2.6;
    // Broken courses of rock follow the folds. Long regular stripes
    // running through an entire mountain read like steps from the air.
    float strata=level*.067+.46*noise(uv*.011+vec2(z*.024,-z*.013));
    float bed=smoothstep(.26,.4,fract(strata))*(1.-smoothstep(.67,.86,fract(strata)));
    float relief=1.-smoothstep(73.,375.,length(world-viewer));
    float channel=cleft+.18*fold;
    #ifdef LARGE_REGION
    float stone=smoothstep(.11,.26,grade+.26*smoothstep(195.,320.,z)+zone*.065);
    #else
    float stone=smoothstep(.095,.225,grade+smoothstep(12.,74.,z)*.17+z*.0011+zone*.065);
    #endif
    // Break the strata along short, angled fractures instead of
    // stretching the grass texture down nearly vertical cliffs.
    vec2 strike=vec2(uv.x*.94-uv.y*.69,z-.115*uv.y-.194*uv.x);
    float fracture=noise(strike*vec2(.21,.34)+fold*.7);
    float joint=fract(.25*strike.y+.39*zone+.14*fracture+.014*strike.x);
    float shelf=smoothstep(.046,.077,.24*fracture+.18*fold+.13*zone-abs(joint-.5)*.34);
    float wall=smoothstep(.16,.376,grade-.25*channel+.065*fracture);
    vec3 rock=mix(vec3(.594,.585,.598),vec3(.344,.367,.417),wall);
    rock+=.014+(.005+.017*relief)*(bed-.38)+.051*fold+.047*zone;
    rock+=vec3(.06,.053,.044)*wall*(shelf-.075);
    rock=mix(rock,rock*vec3(1.07,.98,.931),smoothstep(.04,.33,aspect-channel));
    rock*=1.+.57*aspect-.43*channel;
    rock*=mix(vec3(1.),vec3(.75,.85,1.),smoothstep(-.1,.38,channel-aspect));
    c=mix(c,rock,stone*smoothstep(.0,2.,z));
    float bench=1.-smoothstep(1.,5.,abs(mod(level+11.,37.)-18.5));
    float drift=channel-.36*aspect+.27*zone+.13*fold+smoothstep(35.,130.,z)*.68-grade*.73+bench*.35;
    #ifdef LARGE_REGION
    float snow=smoothstep(.53,.6,drift)*smoothstep(295.,420.,z);
    #else
    vec2 rimPoint=vec2(max(uv.x-${east-boundary}.,${west + boundary}.-uv.x),uv.y);
    float rim=max(max(rimPoint.x,abs(uv.y)),length(vec2(max(0.,rimPoint.x),uv.y))*.82);
    float cap=smoothstep(63.,163.,z);
    float tongue=cap*.86+.105+.286*channel-.525*grade-.12*aspect+.27*zone+.26*fold+.19*fracture;
    float snow=smoothstep(.438,.471,max(tongue,drift-.27*(1.-cap)))*smoothstep(35.,65.,z)*(1.-smoothstep(775.,866.,rim));
    // Wind scours the steep sides of the southeast passes. Snow holds
    // in the two saddles and in gullies below the granitic shoulders.
    if(uv.x>465. && uv.y>176. && z>76.){
      float divide=smoothstep(900.,1000.,uv.x)*smoothstep(176.,267.,uv.y);
      float spur=smoothstep(465.,570.,uv.x)*smoothstep(548.,652.,uv.y);
      float exposure=max(divide,spur)*smoothstep(76.,108.,z);
      float face=grade-.159*fold-.134*fracture+.067*tufts-.143*channel;
      float crown=smoothstep(174.,231.,z+17.*fold+14.*zone+7.*fracture);
      snow*=1.-exposure*smoothstep(.205,.267,face-.49*crown);
    }
    if(uv.x>=${mouth}. && abs(uv.y+12.)<216.){
      float ledge=smoothstep(87.,122.,z)*(1.-smoothstep(.12,.25,grade-.14*fracture-.12*tufts));
      float cornice=smoothstep(143.,144.,z+10.*zone+8.*fold+7.*fracture+4.*channel-9.*grade);
      snow=mix(snow,max(cornice,ledge),1.-smoothstep(150.,216.,abs(uv.y+12.)));
    }
    #endif
    // Keep room for sunlit ridges and a cool, wind-carved lee.
    if(snow>0.){
      vec2 scud=field*vec2(.49,1.93)+tufts*.67;
      float rime=noise(scud);
      float crest=smoothstep(.07,.14,rime*.58+tufts*.48+.15*zone);
      float frost=-smoothstep(.20,.27,-rime*.6-.41*tufts);
      float sparkle=relief*(.046*crest+.039*frost+.055*flecks.r+.111*flecks.g);
      vec3 powder=vec3(.835,.89,.969)+.05*aspect-.08*max(0.,cleft);
      powder-=vec3(.145,.082,.024)*grade;
      powder+=vec3(.13,.095,.064)*(.61*zone+.38*tufts)+sparkle;
      c=mix(c,powder,snow);
    }
    #ifndef LARGE_REGION
    if(uv.x>=${mouth}. && abs(uv.y+12.)<216.){
      float low=z+fold*1.8+zone;
      float rockCut=smoothstep(.13,.22,grade+.11*zone);
      float seam=fract((low+.24*uv.x+.33*uv.y+channel*6.)/23.);
      float face=grade-.24*channel+.23*fold;
      vec3 granite=mix(vec3(.572,.534,.491),vec3(.423,.434,.487),smoothstep(.22,.47,face));
      granite+=vec3(.071,.048,.031)*step(.62,seam)*step(.06,fold+.17*zone);
      granite*=1.+.46*aspect-.17*channel+.061*smoothstep(.36,.71,face)-.04*smoothstep(.4,.57,channel+fold);
      granite+=vec3(.057,.049,.04)*(shelf-.075)+.035*fracture;
      float beach=step(low,-2.2)*step(uv.x,1345.)*step(712.,uv.x);
      vec3 shore=mix(vec3(.733,.659,.51),vec3(.566,.539,.433),step(.08,grade));
      c=mix(c,shore+.092*flecks.g,beach);
      c=mix(c,granite+.062*zone,rockCut*(1.-snow)*(1.-smoothstep(150.,216.,abs(uv.y+12.))));
      if(uv.x>1322.)c*=1.-.27*step(7.,-z)-.34*step(16.,-z)-.27*step(24.,-z);
    }
    if(uv.x<${dam.x}. && z<${dam.pool+3}.){
      float line=z-${dam.pool}.+.28*zone+.17*tufts+.12*flecks.a;
      float granite=smoothstep(.078,.19,grade+.073*zone+.044*tufts);
      float gravel=(1.-granite)*(1.-smoothstep(1.37,1.46,line+grade*1.7));
      c=mix(c,rock*.91,granite);
      vec3 sand=mix(vec3(.642,.593,.451),vec3(.782,.696,.521),step(.112,line));
      c=mix(c,sand+.072*zone+.13*flecks.g+.066*flecks.a,gravel);
    }
    #endif
  }

  // The wear atlas joins paths, gates and loading areas. Only the
  // shoulder breaks up. The tread itself is quiet under moving tyres.
  float cut=soil.g+tufts*.21+zone*.035+flecks.a*.073;
  float nearDirt=1.-smoothstep(14.,46.,length(world-viewer));
  cut+=nearDirt*(.27*flecks.r+.18*flecks.g+.12*flecks.a);
  float wear=.23*smoothstep(.15,.55,cut)+.77*smoothstep(.365,.437,cut);
  vec3 dirt=vec3(.704,.583,.418)+zone*.048+flecks.g*.173+flecks.a*.044;
  if(nearDirt>0. && cut>.1){
    float grit=noise(uv*6.4);
    float scatter=noise(uv*2.6)+.62*grit;
    vec3 apron=vec3(.684,.547,.383)+.084*(noise(uv*.72)+.47*noise(uv*.27));
    dirt=mix(dirt,apron+aggregate(scatter,grit,flecks),nearDirt*.87);
  }
  // The snow trail exposes colder gravel, with a broken icy shoulder.
  if(material==11 && world.z>80.){
    float ice=smoothstep(80.,124.,world.z);
    dirt=mix(dirt,dirt*vec3(.79,.81,.92),ice);
    wear*=1.-ice*(.09+.64*(1.-smoothstep(.413,.506,cut+.29*flecks.r+.079*tufts)));
  }
  c=mix(c,dirt,wear);
  if(material==21)c=mix(c,vec3(.284,.313,.329)+flecks.b*.1,smoothstep(.36,.53,color.r+tufts*.12));
  if(material==20){
    float wet=1.-smoothstep(-.91,-.62,world.z+tufts*.12);
    float mud=smoothstep(.056,.154,-world.z+.1*tufts);
    c=mix(c,mix(vec3(.745,.663,.49),vec3(.516,.525,.369),wet)+flecks.g*.17,mud);
  }
  if(material==19){
    // Both arms share the same worn earth at their join. Only the
    // directional tracks and shoulders belong to an individual ribbon.
    vec3 roadbed=c;
    float approach=color.g;
    if(color.b>.25){
      float side=abs((color.r-.5)*${2*highwayShoulder});
      float wheel=abs(abs(side-1.35)-.79);
      float shoulder=side+zone*.14+tufts*.22;
      float track=color.g*(1.-smoothstep(.145,.344,wheel+.144*tufts+.054*flecks.a));
      vec3 gravel=dirt+.018+.039*track-.027*color.g*(1.-smoothstep(.12,.49,side));
      gravel-=.043*smoothstep(2.47,2.59,shoulder);
      c=mix(c,gravel,1.-smoothstep(2.86,3.22,shoulder));
      c=mix(roadbed,dirtRoad(c,side,side-2.93,color.g,true,flecks),approach);
      if(color.b<.75){
        float lip=side-${highwayHalfWidth}+tufts*.09+flecks.g*.055;
        if(nearDirt>0.)lip+=nearDirt*(.13*noise(uv*2.9)+.064*noise(uv*7.));
        float seal=1.-smoothstep(-.08+.048*nearDirt,.13-.081*nearDirt,lip);
        float edgeDistance=${sealEnd.toFixed(1)}-world.x;
        float broken=edgeDistance+tufts*1.6+flecks.a*.82+noise(uv*2.)*.86;
        seal*=smoothstep(-3.1,2.1,broken);
        vec3 bitumen=vec3(.29,.329,.342)+.016*zone+.093*flecks.b-.019*track;
        bitumen=sealedRoad(bitumen,lip,track,flecks,nearDirt);
        if(world.y>=${tunnel.mouth}.){
          if(side>2.94)discard;
          seal=1.;
        }
        bitumen=mix(bitumen,dirt,(1.-smoothstep(0.,6.,broken))*(.32+.45*flecks.g));
        c=mix(c,bitumen,seal);
      }
    }else{
      float side=abs((color.r-.5)*3.7);
      float rut=abs(side+tufts*.06-.88);
      c+=color.g*(1.-smoothstep(.12,.36,rut))*.063;
      c=mix(roadbed,dirtRoad(c,side,side-1.61,color.g,false,flecks),approach);
    }
  }
  c+=wash*.046*exp(-abs(dist-4.)*.7)*sin(dist*3.-clock*6.);
}
if(material==3){
  if(vapor.z>.25){
    // Cut grass. A few broad patches dry together, with finer strokes
    // on the baler's bearing. The same filtered paint survives the climb.
    float straw=noise(uv*vec2(.082,.154))+.6*noise(uv*vec2(.24,.51));
    float cut=noise(uv*vec2(.25,1.65));
    float dry=step(.15,straw)-step(straw,-.16);
    c+=vec3(.034,.026,.012)*dry+.068*cut+.126*flecks.a+.162*flecks.r;
  }else if(color.r<.8)c+=flecks.b*.102;
  else if(world.z<.14 && color.b<.52){
    float near=1.-smoothstep(11.,36.,length(world-viewer));
    float worn=noise(uv*6.7)+.51*noise(uv*1.43);
    c*=1.-near*(.106+.34*smoothstep(.23,.47,worn)+.12*flecks.b);
  }
}
if(material==9 && color.r<.8){
  // Expansion joints in the landing pad stay below the painted circle.
  vec2 seam=abs(fract(uv*.32+.5)-.5);
  c*=1.-.115*(1.-smoothstep(.004,.012,min(seam.x,seam.y)));
  float near=1.-smoothstep(14.,38.,length(world-viewer));
  c+=.083*flecks.b+near*(.032*noise(uv*.69)+.052*noise(uv*8.4)+.06*flecks.g);
}
`
