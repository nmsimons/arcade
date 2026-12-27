import { ease } from './gait.ts'
import { springLevel } from './lostTimber.ts'
import { dam, poolEdge } from './lake.ts'
import { inFrame, inverseFocal } from './visibility.ts'
import { terrainTolerance } from './distantTerrain.ts'
import { detailLevel } from './simplify.ts'
import { frameTest, visitCell, type rangeList, type LevelOf, type Window } from './runs.ts'
import { visitScenery, type sceneryBlocks, type WetCell } from './sceneryBlocks.ts'
import type { View } from './view.ts'

const reach = 72
// A third of the resolution is enough for ripples.
export const mirrorScale = .375

// The river, lake and springs have different levels. Only the one beneath
// the camera can reflect. Cull against the actual wet cells, including
// the upper lake arms, instead of guessing distance to the centreline.
export function waterPlane(cells: WetCell[], v: View, x: number, y: number, z: number) {
  if (v.overhead > .55 || v.sin >= .5 || v.zoom <= 9) return
  const height = x < poolEdge ? dam.pool : z > springLevel - 13 ? springLevel : -1
  // Fall away at the lip of the dam. Don't snap to a reflection 24 m
  // higher as the aircraft crosses from one stretch of water to the next.
  const strength = ease((.5 - v.sin) / .23) * ease((.55 - v.overhead) / .55) *
    ease((v.zoom - 9) / 14) * ease((13 - Math.abs(z - height)) / 8) * ease(Math.abs(x - poolEdge) / 9)
  if (strength <= 0) return
  const eye = 1 / inverseFocal(v)
  const window: Window = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }
  for (const b of cells) {
    if (b.z !== height || x < b.left - reach || x > b.right + reach ||
        y < b.top - reach || y > b.bottom + reach) continue
    const u = (b.left + b.right) / 2, w = (b.top + b.bottom) / 2
    const dx = b.right - u, dy = b.bottom - w
    const front = (u - v.centerX) * v.s + (w - v.centerY) * v.c
    if ((front - Math.abs(v.s) * dx - Math.abs(v.c) * dy) * v.cos + (height - v.centerZ) * v.sin >= eye) continue
    if (inFrame(v, u, w, height, Math.hypot(dx, dy), .02)) {
      include(window, v, {
        left: Math.max(b.left, x - reach), right: Math.min(b.right, x + reach),
        top: Math.max(b.top, y - reach), bottom: Math.min(b.bottom, y + reach), z: height,
      })
    }
  }
  if (window.left >= window.right || window.top >= window.bottom) return
  // The mirrored camera sees the surface upside down about the optical centre.
  // Allow for the furthest a ripple can shift a sample, and for the filter.
  const area: Window = {
    left: window.left - .018, right: window.right + .018,
    top: .96 - window.bottom - .095, bottom: .96 - window.top + .095,
  }
  const reflected = { ...v, centerZ: height * 2 - v.centerZ, sin: -v.sin }
  // Nothing below the surface or beside the water can show in it.
  return { height, strength, reflected, test: frameTest(reflected, area, height) }
}

// Grow a window of the frame around the wet part of one cell. Cut the cell at
// the eye first. A corner behind the lens would land on the wrong side.
function include(window: Window, v: View, b: WetCell) {
  const lens = inverseFocal(v), near = .02
  const at = [[b.left, b.top], [b.right, b.top], [b.right, b.bottom], [b.left, b.bottom]].map(([x, y]) => {
    const dx = x - v.centerX, dy = y - v.centerY, dz = b.z - v.centerZ
    const front = dx * v.s + dy * v.c
    return [dx * v.c - dy * v.s, front * v.sin - dz * v.cos, 1 - lens * (front * v.cos + dz * v.sin)]
  })
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
  function corner([side, down, w]: number[]) {
    const u = .5 + side / w * v.zoom / v.w, t = .48 + down / w * v.zoom / v.h
    left = Math.min(left, u)
    right = Math.max(right, u)
    top = Math.min(top, t)
    bottom = Math.max(bottom, t)
  }
  at.forEach((p, i) => {
    const q = at[(i + 1) % 4]
    if (p[2] >= near) corner(p)
    if ((p[2] < near) !== (q[2] < near)) {
      const t = (near - p[2]) / (q[2] - p[2])
      corner(p.map((n, k) => n + (q[k] - n) * t))
    }
  })
  left = Math.max(0, left)
  right = Math.min(1, right)
  top = Math.max(0, top)
  bottom = Math.min(1, bottom)
  if (left >= right || top >= bottom) return
  window.left = Math.min(window.left, left)
  window.right = Math.max(window.right, right)
  window.top = Math.min(window.top, top)
  window.bottom = Math.max(window.bottom, bottom)
}

type Plane = NonNullable<ReturnType<typeof waterPlane>>

// Reuse the default depth buffer before the main draw. A third of the
// resolution is enough for ripples, even when inspecting from the jetty.
export function waterMirror(
  gl: WebGL2RenderingContext, program: WebGLProgram, main: WebGLProgram, blocks: ReturnType<typeof sceneryBlocks>['blocks'],
  ranges: ReturnType<typeof rangeList>,
) {
  const terrain = blocks.filter(b => !b.detail)
  const surfaceZ = gl.getUniformLocation(program, 'surfaceZ')
  const view = gl.getUniformLocation(main, 'waterView')
  const texture = gl.createTexture()
  const target = gl.TEXTURE_2D
  let width = 0, height = 0
  gl.useProgram(main)
  gl.uniform1i(gl.getUniformLocation(main, 'waterMirror'), 11)
  return {
    begin() {
      const w = Math.max(1, Math.round(gl.drawingBufferWidth * mirrorScale))
      const h = Math.max(1, Math.round(gl.drawingBufferHeight * mirrorScale))
      gl.activeTexture(gl.TEXTURE11)
      gl.bindTexture(target, texture)
      if (w !== width || h !== height) {
        width = w
        height = h
        gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
        gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.texImage2D(target, 0, gl.RGB8, w, h, 0, gl.RGB, gl.UNSIGNED_BYTE, null)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, w, h)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      return { width, height }
    },
    landscape(plane: Plane, near: LevelOf) {
      gl.uniform1f(surfaceZ, plane.height)
      visitScenery(terrain, plane.reflected, undefined, undefined, cell => {
        const scale = near(cell)
        // Use the closest corner, and leave the waterline untouched even
        // when the reflecting pool is higher than the river downstream.
        const list = cell.distant && scale * terrainTolerance < 1 && cell.z - cell.dz > plane.height + .004
          ? cell.distant : cell.lists[detailLevel(scale, 1.6)]
        if (list) visitCell(list.runs, list.first, list.end, cell, plane.test, list === cell.distant ? ranges.addDistant : ranges.add)
        else visitCell(cell.runs, cell.start, cell.end, cell, plane.test, ranges.add)
      })
      ranges.flush()
    },
    capture() {
      gl.copyTexSubImage2D(target, 0, 0, 0, 0, 0, width, height)
    },
    apply(plane?: Plane) {
      gl.uniform4f(view, 1 / gl.drawingBufferWidth, 1 / gl.drawingBufferHeight, plane?.height ?? 0, plane?.strength ?? 0)
    },
    dispose() {
      gl.deleteProgram(program)
      gl.deleteTexture(texture)
    },
  }
}

// A small reflected view. The solid geometry masks the setting sun and
// the sky. Keep the painted colours but leave out lettering, highlights,
// lit interiors and the expensive per-pixel shadow pass.
export const mirrorFragment = `#version 300 es
precision highp float;
centroid in vec3 world;
in vec3 vapor, color;
flat in highp int material;
uniform vec3 viewer;
uniform float dusk;
uniform float surfaceZ;
out vec4 pixel;
void main(){
  if(material==2 || material==7 || material==13 || world.z<surfaceZ+.004)discard;
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  float light=max(0.,dot(n,vec3(.47,.29,.818)));
  vec3 c=color*(vec3(.47,.52,.61)+light*vec3(.58,.462,.31));
  if(material==5 || material==6 || material==26 || material==27)c+=vec3(.39,.29,.24)*color;
  if(material==11 || material==14)c=mix(c,vec3(.32,.434,.51),.52);
  float range=length(world-viewer);
  c=mix(c,vec3(.281,.397,.498),smoothstep(75.,190.,range)*.72);
  c*=1.+dusk*vec3(-.918,-.88,-.7);
  if(material==8 && vapor.z>0.)c=mix(c,vec3(1.,.616,.24),dusk);
  pixel=vec4(c,1.);
}
`

export const waterLight = `
  #ifndef LARGE_REGION
  if(material==2 && waterView.w>0. && abs(world.z-waterView.z)<.01){
    vec3 ray=normalize((world-center)*lens-vec3(azimuth.yx*elevation.y,elevation.x));
    float across=clamp(1.+ray.z,0.,1.);
    float weight=waterView.w*across*across*(1.-smoothstep(37.,${reach}.,length(eye)));
    if(weight>.001){
      // Two world-space trains of ripples. Weight the more foreshortened
      // one without spinning the wave field along with the camera.
      vec2 p=world.xy-vec2(clock*(world.z>0.?.11:.53),0.);
      float bend=noise(world.xy*.24);
      vec2 wave=vec2(noise(p*vec2(.76,3.73)+bend),noise(p*vec2(4.07,.91)+bend));
      float ripple=mix(wave.y,wave.x,ray.y*ray.y);
      float sharp=mix(noise(p*vec2(13.2,2.74)+ripple),noise(p*vec2(2.92,14.6)+ripple),ray.y*ray.y);
      float strength=.68+.57*smoothstep(.14,.42,-ray.z);
      vec2 st=gl_FragCoord.xy*waterView.xy+strength*vec2(.009*(wave.x+wave.y),.068*ripple+.021*bend+.046*sharp);
      vec3 bank=texture(waterMirror,st).rgb;
      float crest=smoothstep(.219,.31,sharp+.48*ripple);
      c=mix(c,bank,weight*(.413+.15*ripple+.211*max(bank.r,bank.b)+.224*crest));
      c+=weight*(vec3(.015,.041,.042)+.08*bank)*crest*across;
      #ifdef FULL_MOON
      float glow=4.*dusk*(1.-dusk);
      float fire=smoothstep(.72,.96,bank.r)*smoothstep(.47,.75,bank.g);
      float sun=fire*smoothstep(.865,.99,bank.g);
      float flash=(.27+.61*smoothstep(-.115,.2,sharp)+.18*crest);
      c+=glow*weight*flash*(vec3(.437,.182,.052)*fire+vec3(1.57,.85,.281)*sun);
      #endif
    }
  }
  #endif
`
