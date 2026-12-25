// The low nibble remains a facade. The finish bits above the
// animation flags are independent of the fractional shop lighting group.
export const siding = 8 + 64
export const roofing = 8 + 128
export const plinth = 8 + 192
export const signboard = 8 + 256
export const paneGlass = 8 + 320
export const swingingGlass = 8 + 384
export const reflectivePaint = 8 + 448
export const minePassage = 8 + 512
export const windowReach = 26
// Same fractional opacity as the vehicle glass. Neither the main nor
// the tail rotor should pick up a reflection as the pilot banks.
export const bladeFinish = 6 + 64

// The saw cuts and the raised edge share a footprint. Once several
// courses fit inside a pixel, let the solid colour take over completely.
export const surfaceTools = `
float reveal(float t){
  float d=fract(t)-.5;
  float pixel=max(.013,.52*fwidth(t));
  float seam=1.-smoothstep(.033-pixel,.033+pixel,abs(d));
  float lip=1.-smoothstep(.048-pixel,.048+pixel,abs(d-.078));
  return (.095*lip-.17*seam)*(1.-smoothstep(.19,.63,pixel));
}
`

export const finishes = `
  if(material==8 && vapor.x>0. && vapor.x<4. && length(world-viewer)<82.){
    vec2 side=abs(n.x)>abs(n.y)?uv.yx:uv;
    float near=1.-smoothstep(22.,82.,length(world-viewer));
    if(vapor.x==1. && abs(n.z)<.14){
      // Weatherboards. The edge projects above the joint, with grain
      // following each board and a dirt kick at the foot of the wall.
      float course=world.z*4.25;
      vec2 board=vec2(side.x*.34,floor(course)+3.*floor(side.y));
      float sunbleach=.068*noise(board)+.038*noise(vec2(side.x*1.7,world.z*23.));
      c*=1.+near*(reveal(course)+sunbleach-.21*(1.-smoothstep(.33,.86,world.z)));
    }else if(vapor.x==2. && n.z>.68){
      // Run standing seams down the fall of the sheet.
      float panel=side.x*1.43;
      float join=reveal(panel);
      c*=1.+near*(join+.082*noise(vec2(floor(panel),side.y*.23)));
    }else if(vapor.x==3. && n.z>.8){
      // The short runner and flags share the foundation stone finish.
      vec2 grain=vapor.y>0.?vec2(39.,13.):vec2(10.,7.);
      float wear=.083*noise(uv*4.)+.21*noise(uv*grain);
      c*=1.+wear*(1.-smoothstep(5.,19.,length(world-viewer)));
    }else if(vapor.x==3. && abs(n.z)<.2){
      float ashlar=world.z*4.15+.47;
      float joint=side.x*1.13+floor(ashlar)*.5;
      float speck=noise(vec2(side.x,world.z)*8.);
      c*=1.+near*(.8*reveal(ashlar)+.6*reveal(joint)+.11*speck-.3*(1.-smoothstep(.0,.23,world.z)));
    }
  }
  if(material==4 && vapor.x>0.){
    // Light gets through the tips. Keep the roots and forks in the cool
    // shelter of the trunk. Height is in the eight-metre master tree.
    if(vapor.y>0.){
      c*=mix(vec3(.79,.9,1.),vec3(1.12,1.09,.99),smoothstep(1.4,7.9,vapor.z));
    }else{
      c*=.68+.32*smoothstep(0.,1.9,vapor.z);
      if(length(world-viewer)<36.){
        float cut=noise((world.xy+world.z*.051)*12.);
        c*=1.+.3*cut*(1.-smoothstep(13.,36.,length(world-viewer)));
      }
    }
  }
`

export const reflections = `
  bool pane=material==8 && abs(vapor.x-5.)<.5 && abs(n.z)<.2;
  bool swinging=material==8 && abs(vapor.x-6.)<.5;
  if(pane || swinging || (material==6 && !rotor)){
    float range=length(eye);
    vec3 view=normalize((world-center)*lens-vec3(azimuth.yx*elevation.y,elevation.x));
    float angle=abs(dot(n,view));
    float night=0.;
    #ifdef FULL_MOON
    night=dusk;
    #endif
    if(pane && transparency>0. && range<${windowReach}.){
      vec3 room=texelFetch(furnishings,ivec2(gl_FragCoord.xy),0).rgb;
      float face=smoothstep(.1,.59,angle);
      float clear=transparency*(1.-smoothstep(9.,${windowReach}.,range))*face;
      if(dot(room,room)>.0001){
        // The warm glow belongs to rooms that actually have a lamp on.
        // Leave the closed bakery dark below the occupied flat.
        vec3 inside=room*vec3(.81,.94,.989)+vec3(.01,.032,.058);
        vec3 lamplight=vapor.z>0.?room*vec3(1.52,1.019,.467)+vec3(.15,.067,.024):room*vec3(.105,.173,.328);
        c=mix(c,mix(inside,lamplight,night),.79*clear);
      }
    }
    // A faint copy of the real sky at the reflected elevation. At
    // grazing angles it naturally replaces the view through the pane.
    if(range<95.){
      vec3 reflected=reflect(view,n);
      float grazing=pow(1.-angle,4.);
      float skyline=smoothstep(-.26,.17,reflected.z);
      vec3 ground=mix(vec3(.195,.287,.262),vec3(.025,.039,.069),night);
      vec3 outside=mix(ground,skyColor(reflected),skyline);
      float amount=(.055+.43*grazing)*(1.-smoothstep(24.,95.,range));
      c=mix(c,outside,amount);
    }
  }
`
