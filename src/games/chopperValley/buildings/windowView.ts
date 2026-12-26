import { displayStock } from '../shopWindows.ts'
import { windowReach } from '../finishes.ts'
import { beginActors, LiveMesh, Mesh } from '../geometry.ts'
import { activity } from '../crew.ts'
import type { Flight } from '../flight.ts'
import { inFrame } from '../visibility.ts'
import type { View } from '../view.ts'
import type { Tile } from '../region.ts'
import { at, worldPoint } from './axes.ts'
import { buildings, type Lot } from './inventory.ts'
import { exterior } from './facades.ts'
import { drawPanel, partitions } from './privacy.ts'
import { interiorMesh, sill } from './rooms.ts'
import { sideLights } from './shutter.ts'
import { windowBars } from './windows.ts'
import { walkAt, type Site } from './walking.ts'

// Furnish the same floors used by the walk-in cutaway. The street supplies
// the near wall, frames and openings. The lining is one-sided, facing into
// the room, so a ray through one pane can reach the opposite wall.
export function windowRooms(lot: Lot, site = walkAt(lot)) {
  const house = new Mesh()
  const base = site(0).floor
  const windows = base.windows ?? (base.veranda ? [] : exterior(lot.id).windows)
  for (let i = 0; i < base.floors; i++) {
    const floor = site(i).floor
    const room = interiorMesh({
      ...floor, windows: [], sideShutter: false,
      doors: floor.doors.filter(d => !d.outside),
      walls: floor.walls.filter(w => !w.outer),
    }, false)
    for (const panel of partitions(floor)) drawPanel(room, panel, false)
    const h = floor.height
    function lining(width: number, bottom: number, top: number, paint: number, offset = 0) {
      const a = width / 2
      room.quad([-a,-offset,bottom],[a,-offset,bottom],[a,-offset,top],[-a,-offset,top],paint)
    }
    room.material = 8 + 64
    for (const { x, y, w, d, side, outer } of floor.walls) {
      if (!outer) continue
      const turn = side ? -Math.sign(x)*Math.PI/2 : y > 0 ? 0 : Math.PI
      at(room, x, y, 0, turn, () => {
        lining((side ? d : w) + .02, 0, h, 0xe9dfc7)
        lining(side ? d : w, 0, .13, 0x967251, .018)
        lining(side ? d : w, h-.11, h, 0xb39370, .018)
      })
    }
    for (const door of floor.doors) {
      if (door.outside) at(room, door.x, door.y, 0, door.y > 0 ? 0 : Math.PI, () => {
        lining(door.width, 0, h, 0xe9dfc7)
        lining(door.width, 0, 2.22, 0x69584a, .024)
        lining(door.width*.74, .94, 2.04, 0x8ea7a4, .03)
      })
    }
    // Like the other walls, the fixed loading door only faces into the
    // room. Drawing both sides would block the view through its own glass.
    if (floor.sideShutter) at(room, floor.slabs[0].w / 2, 0, 0, -Math.PI / 2, () => {
      lining(3, 0, 2.8 - sill, 0x526c69, .024)
      for (const p of sideLights)
        at(room, p.x + p.w / 2, 0, 0, 0, () => lining(p.w, p.y - sill, p.y + p.d - sill, 0x8ea7a4, .03))
    })
    for (const pane of windows) {
      const lo = Math.max(.14, pane.z - floor.z - sill)
      const hi = Math.min(h-.12, pane.z + pane.h - floor.z - sill)
      if (hi <= lo) continue
      at(room, pane.x, pane.y, 0, pane.turn, () => {
        lining(pane.w+.15, lo-.08, hi+.08, 0x896247, .038)
        room.material = 8 + 128
        lining(pane.w, lo, hi, 0xe3f5ec, .046)
        room.material = 8 + 64
        const bars = windowBars(pane), cross = pane.z - floor.z - sill + bars.split
        if (bars.mullion) lining(.044, lo, hi, 0xffefce, .063)
        if (bars.transom && cross > lo && cross < hi)
          lining(pane.w, cross - .022, cross + .022, 0xffefce, .063)
      })
    }
    if (!i && lot.envelope?.shop) {
      room.material = 8
      for (const pane of windows) displayStock(room, lot.id, pane, sill)
    }
    for (const r of floor.slabs)
      room.sheet(r.x-r.w/2, r.y+r.d/2, h-.018, r.w, -r.d, 0xbfb49c)
    at(house, lot.x, lot.y, lot.z + floor.z + sill, lot.turn, () => house.stamp(room))
  }
  return new Float32Array(house.data)
}

export const windowFragment = `#version 300 es
precision highp float;
centroid in vec3 world;
in vec3 color, vapor;
flat in highp int material;
uniform vec4 bounds;
out vec4 pixel;
void main(){
  vec3 n=-normalize(cross(dFdx(world),dFdy(world)));
  if(material==8 && vapor.x>.5 && gl_FrontFacing)discard;
  vec2 edge=bounds.zw-abs(world.xy-bounds.xy);
  float depth=max(0.,min(edge.x,edge.y));
  float windowLight=1.-smoothstep(0.,4.6,depth);
  float key=max(0.,dot(n,vec3(.45,.54,.71)));
  vec3 tint=vec3(.315,.294,.3)+vec3(.465,.351,.216)*key;
  tint+=vec3(.25,.242,.208)*windowLight*(.46+.54*key);
  tint+=vec3(.135,.11,.083)*max(n.z,0.);
  if(material==8 && vapor.x>1.5)tint=vec3(.85,.96,1.);
  pixel=vec4(color*tint+.014,1.);
}
`

// Only nearby occupied lots need a second view. Render their rooms together
// with the exact street lens, then sample that image only on tagged panes.
// This leaves exterior depth, visibility probes and all shadow passes intact.
type Opening = { x: number; y: number; z: number; r: number }
const apertures = new WeakMap<Lot, Opening[]>()

// Test the actual openings before drawing a whole furnished building.
// A swung door can extend another leaf width in front of the wall.
function openings(lot: Lot) {
  let list = apertures.get(lot)
  if (list) return list
  const site = walkAt(lot)(0).floor
  const panes = site.windows ?? (site.veranda ? [] : exterior(lot.id).windows)
  list = panes.map(p => ({
    ...worldPoint(lot,p.x,p.y), z: lot.z+p.z+p.h/2, r: Math.hypot(p.w,p.h)/2+.24,
  }))
  for (const d of site.doors) {
    if (!d.outside) continue
    const roller = d.y > 0 && d.x === site.shutter?.x
    if (roller || d.width < 3)
      list.push({ ...worldPoint(lot, d.x, d.y), z: lot.z + (roller ? 1.9 : 1.45), r: (roller ? d.width / 2 : d.width) + .73 })
  }
  if (site.sideShutter)
    list.push({ ...worldPoint(lot, site.slabs[0].w / 2, 0), z: lot.z + 1.8, r: 1.6 })
  apertures.set(lot, list)
  return list
}

export function windowView(gl: WebGL2RenderingContext, program: WebGLProgram) {
  const models = new Map<Lot, { site: Site; buffer: WebGLBuffer; count: number; seen: number }>()
  // A faded hotel between the eye and the walker must not furnish the
  // storefront across the road. Match the two exterior passes. The second
  // colour copy is allocated only for a view through a faded building.
  function layer() {
    return { lots: new Set<Lot>(), texture: null as WebGLTexture | null, width: 0, height: 0 }
  }
  const street = layer(), foreground = layer()
  const empty = new Float32Array(4), far = new Float32Array([1])
  const bounds = gl.getUniformLocation(program, 'bounds')
  const staff = new LiveMesh()
  const occupants = gl.createBuffer()
  let frame = 0
  return {
    prepare(tiles: { facades?: Tile['facades'] }[], v: View, x: number, y: number, z: number,
      fades: ReadonlyMap<object, number>, occupied?: object) {
      frame++
      street.lots.clear()
      foreground.lots.clear()
      for (const tile of tiles) {
        if (!tile.facades) continue
        for (const key of tile.facades.keys()) {
          const lot = key as Lot
          const visible = fades.has(lot) ? foreground.lots : street.lots
          if (lot === occupied || visible.has(lot) || Math.abs(x-lot.x)>60 || Math.abs(y-lot.y)>60) continue
          const b = lot.envelope ?? buildings[lot.id]
          const radius = .5 * Math.hypot(b.width,b.depth,b.eaves) + 6
          const mid = lot.z + .5 * b.eaves
          if (Math.hypot(x-lot.x, y-lot.y, z-mid) > windowReach + radius ||
              !inFrame(v, lot.x, lot.y, mid, radius)) continue
          for (const p of openings(lot)) {
            if (Math.hypot(x-p.x, y-p.y, z-p.z) > windowReach + p.r || !inFrame(v,p.x,p.y,p.z,p.r)) continue
            visible.add(lot)
            break
          }
        }
      }
      for (const [lot, model] of models) if (models.size > 12 && frame - model.seen > 120) {
        gl.deleteBuffer(model.buffer)
        models.delete(lot)
      }
      return street.lots.size + foreground.lots.size > 0
    },
    draw(f: Flight, v: View, bind: (buffer: WebGLBuffer) => void, shade: () => void) {
      for (const layer of [foreground, street]) {
        const visible = layer.lots
        if (!visible.size) continue
        gl.useProgram(program)
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
        gl.clearBufferfv(gl.COLOR, 0, empty)
        gl.clearBufferfv(gl.DEPTH, 0, far)
        for (const lot of visible) {
          const site = walkAt(lot, f.day)
          let model = models.get(lot)
          if (model?.site !== site) {
            const data = windowRooms(lot, site)
            const buffer = model?.buffer ?? gl.createBuffer()
            gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
            gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)
            model = { site, buffer, count: data.length/5, seen: frame }
            models.set(lot, model)
          }
          model.seen = frame
          const b = lot.envelope ?? buildings[lot.id]
          const c = Math.abs(Math.cos(lot.turn)), s = Math.abs(Math.sin(lot.turn))
          gl.uniform4f(bounds,lot.x,lot.y,(b.width*c+b.depth*s)/2,(b.depth*c+b.width*s)/2)
          bind(model.buffer)
          gl.drawArrays(gl.TRIANGLES, 0, model.count)
        }
        beginActors(staff,v,gl.drawingBufferWidth/v.w)
        activity(staff,f,0,v,false,undefined,visible)
        if (staff.length) {
          // Occupants share one live batch, in the same world frame.
          gl.uniform4f(bounds,0,0,0,0)
          bind(occupants)
          gl.bufferData(gl.ARRAY_BUFFER,staff.buffer,gl.STREAM_DRAW,0,staff.length)
          gl.drawArrays(gl.TRIANGLES,0,staff.length/5)
        }
        shade()
        layer.texture ??= gl.createTexture()
        gl.activeTexture(gl.TEXTURE9)
        gl.bindTexture(gl.TEXTURE_2D, layer.texture)
        const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight
        if (width !== layer.width || height !== layer.height) {
          layer.width = width
          layer.height = height
          for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
            gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, width, height, 0, gl.RGB, gl.UNSIGNED_BYTE, null)
        }
        gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,width,height)
      }
    },
    bind(faded: boolean) {
      const layer = faded ? foreground : street
      if (!layer.lots.size || !layer.texture) return false
      gl.activeTexture(gl.TEXTURE9)
      gl.bindTexture(gl.TEXTURE_2D, layer.texture)
      return true
    },
    dispose() {
      for (const { buffer } of models.values()) gl.deleteBuffer(buffer)
      gl.deleteBuffer(occupants)
      gl.deleteTexture(street.texture)
      gl.deleteTexture(foreground.texture)
    },
  }
}
