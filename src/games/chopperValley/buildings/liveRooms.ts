import { movedIn, tinSite } from '../home.ts'
import { couchBedding, pepperBed, photographs, stoveFire } from '../turnoffModel.ts'
import { drawPanel, movePanel, partitions, type Approach, type Panel } from './privacy.ts'
import { drawLeaves, enterable, type Facade } from './entrances.ts'
import { inFrame } from '../visibility.ts'
import { ease } from '../gait.ts'
import { Mesh } from '../geometry.ts'
import { at } from './structure.ts'
import { buildings, doorOpeningRate, outerWallThickness, walkerRadius, type Lot } from './inventory.ts'
import { storeyLight } from './roomDetails.ts'
import { interiorMesh, jambInset, maskStairwell, sill } from './rooms.ts'
import { walkAt, inside, landing, roomAt, type Site } from './walking.ts'
import { stairCount, type Floor, type XY } from './interiors.ts'
import { activity } from '../crew.ts'
import { loungeTable } from '../hotelPrint.ts'
import { chili } from '../weddingModel.ts'
import { supperTonight } from '../summerCalendar.ts'
import { kitchenTable } from '../bakery.ts'
import { townGoods } from '../townGoods.ts'
import { drawCrane } from '../millScene.ts'
import { millFor } from '../millStation.ts'
import { stand } from '../footwork.ts'
import { bunkRail } from '../ladder.ts'
import { exposedLot, type Rooms } from '../region.ts'

import { local, localVector, worldVector, worldPoint } from './axes.ts'

const guardedEnd = (floor: Floor, y: number) => floor.level === floor.floors - 1 && y > 0
const grazing = (v: XY) => Math.abs(v.y) < Math.abs(v.x)*.62
const nearDoor = (floor: Floor, p: XY, range: number) =>
  floor.doors.some(
    (d) => d.outside && Math.abs(p.x - d.x) < d.width / 2 + 0.29 && Math.abs(p.y - d.y) < range,
  )

// Keep the building survey intact for aircraft and anyone on the roof.
// Only a walker coming through a pedestrian entrance changes floors.
function prepare(lot: Lot, facade: Facade, site: Site) {
  const base = site(0)
  const floors = new Map<number, Mesh>()
  const leavesByFloor = new Map<number, Panel[]>()
  function panels(level: number) {
    let list = leavesByFloor.get(level)
    if (!list) {
      list = partitions(site(level).floor)
      leavesByFloor.set(level, list)
    }
    return list
  }
  function model(level: number, descending = false) {
    // A middle storey can have another staircase directly over the one in use.
    const hideUpper = descending && level > 0 && level + 1 < (lot.envelope?.floors ?? buildings[lot.id].floors)
    const key = hideUpper ? -level : level
    let mesh = floors.get(key)
    if (!mesh) {
      mesh = new Mesh()
      const floor = site(level).floor
      const room = interiorMesh(floor, true, { showAbove: !hideUpper })
      maskStairwell(room, floor)
      at(mesh, lot.x, lot.y, lot.z + sill + floor.z, lot.turn, () => mesh!.stamp(room))
      // The room is the entire batch. Preserve its furniture ranges
      // when placing it so a job can light the exact prop in the room.
      mesh.parts = room.parts
      floors.set(key, mesh)
    }
    return mesh
  }
  // Hold Look inside and the camera is below the wall caps. Keep all
  // the floors together so the staircase leads to a real upper landing.
  let full: { mesh: Mesh; lights: Float32Array } | undefined
  function inspect() {
    if (full) return full
    const house = new Mesh(), lights: number[] = []
    const shell = (entrance ??= enterable(lot, base.floor, facade))
    for (let i = 0; i < base.floor.floors; i++) {
      const floor = site(i).floor
      const baseZ = lot.z + sill + floor.z
      const inspection = storeyLight(lights, lot, baseZ)
      const room = interiorMesh(floor, false, { inspection, showAbove: false, heads: shell.heads })
      at(house, lot.x, lot.y, baseZ, lot.turn, () => house.stamp(room))
    }
    for (const cover of Object.values(shell.canopies)) {
      if (!cover) continue
      for (let k = cover.first * 5; k < cover.end * 5; k++) house.data.push(shell.mesh.data[k])
    }
    full = { mesh: house, lights: new Float32Array(lights) }
    return full
  }
  function cutaway(mesh: Mesh, level: number): NonNullable<Rooms['cut']> {
    const b = lot.envelope ?? buildings[lot.id]
    const floor = site(level).floor
    const base = lot.z + sill + floor.z
    const ladders = floor.props.filter(p => p.item === 'bunk').map(p => {
      const turn = p.turn * Math.PI / 2
      const side = (p.turn % 2 ? p.d : p.w) / 2 - bunkRail.inset
      const c = Math.cos(turn), s = Math.sin(turn)
      const face = worldVector(lot, -c, -s)
      const edge = worldPoint(lot, p.x + c * side - s * bunkRail.offset, p.y + s * side + c * bunkRail.offset)
      return {
        ...edge, dx: face.x, dy: face.y,
        base, top: base + bunkRail.top, ladder: true, bunk: true, lot,
      }
    })
    return {
      lot,
      ladders,
      mesh,
      inspect,
      onRoof(x, y, z) {
        const point = local(lot,x,y)
        return (
          z >= lot.z + b.eaves - 0.15 &&
          Math.abs(point.x) <= b.width / 2 &&
          Math.abs(point.y) <= b.depth / 2
        )
      },
    }
  }
  let entrance: ReturnType<typeof enterable> | undefined
  return {
    lot, site, model, cutaway, base, panels, leaves: new Map<number, number>(),
    get entrance() {
      return entrance ??= enterable(lot, base.floor, facade)
    },
  }
}

export function liveRooms(lots: Lot[], ground: (x: number, y: number, fromZ?: number) => number, facade: Facade): Rooms {
  let current: ReturnType<typeof prepare> | undefined
  let flight = -1
  let hideUpper = false
  let visibleLevel = 0
  let reveal = 0
  let enclosure = 0
  // Staff routes outlive the nearby building selected for collision.
  // Leaving the doorway or gaining altitude must not reset the walker.
  const staffed = new Map<Lot,ReturnType<typeof prepare>>()

  // The body follows the incline. Only the boot targets follow the discrete
  // tread tops, so the camera and the weight of the torso travel smoothly.
  function tread(x: number, y: number) {
    if (!current || !state.cut) return
    const { lot, site } = current
    const { stair, height } = site(state.level).floor
    if (!stair) return
    const q = local(lot, x, y)
    if (Math.abs(q.x - stair.x) > stair.w / 2 || Math.abs(q.y) > stair.d / 2 + 0.19) return
    const base = flight >= 0 ? flight : state.level - Number(q.y < 0)
    if (base < 0 || base + 1 >= (lot.envelope?.floors ?? buildings[lot.id].floors)) return
    const n = stairCount(height),
      run = stair.d / n
    const index = Math.floor((stair.d / 2 - q.y) / run)
    const top = Math.min(n, index + 1)
    const center = stair.d / 2 - run * (index + 0.5)
    return {
      run,
      y: lot.y + (lot.turn ? -center : center),
      up: lot.turn ? 1 : -1,
      center: lot.x + (lot.turn ? -stair.x : stair.x),
      width: stair.w,
      z: lot.z + sill + height * (base + top / n),
    }
  }
  function floorHeight(x: number, y: number) {
    if (!current || !state.cut) return ground(x, y)
    const { lot, site } = current,
      { floor } = site(state.level)
    const q = local(lot, x, y)
    const stair = floor.stair
    if (stair && Math.abs(q.x - stair.x) < stair.w / 2 && Math.abs(q.y) <= stair.d / 2) {
      const base = flight >= 0 ? flight : state.level - Number(q.y < 0)
      return lot.z + sill + floor.height * (base + 0.5 - q.y / stair.d)
    }
    if (stair && flight >= 0 && Math.abs(q.x - stair.x) < stair.w / 2)
      return lot.z + sill + floor.height * (flight + Number(q.y < 0))
    if (inside(floor, q)) return lot.z + sill + floor.z
    // A heel can still be under the awning while the hips are at the
    // threshold. Sample from the landing, never from above the roof.
    if (nearDoor(floor, q, 1.95)) return lot.z
    const z = ground(x, y, lot.z)
    return z > lot.z + .32 ? lot.z : z
  }
  const openings = new Map<Lot, ReturnType<typeof prepare>>()
  let entranceDoor = -1
  const state: Rooms = {
    openings,
    get canopy() {
      if (!current || entranceDoor < 0) return
      const { lot, base, entrance, leaves } = current
      const door = base.floor.doors[entranceDoor]
      const part = entrance.canopies[door.y > 0 ? 'front' : 'rear']
      if (!part) return
      const { x, y } = worldPoint(lot, door.x, door.y)
      const target: [number, number, number] = [x, y, lot.z + 1.46]
      return { target, part, data: entrance.mesh.data, amount: Math.abs(leaves.get(entranceDoor) ?? 0) }
    },
    name: '',
    level: 0,
    // The complete cutaway follows the crossing. Before and after it,
    // the view through an open door belongs to the intact building.
    get showing() {
      return state.name || state.interior > 0 ? state.cut : undefined
    },
    focus: 0,
    interior: 0,
    enclosed: 0,
    framing: 0,
    open: false,
    contains(x, y, z, storey) {
      if (!current || !state.cut) return false
      // A loose parcel also belongs to the visible slab, even if the
      // pilot is still walking the last few steps down from above.
      const { floor } = current.site(storey ?? visibleLevel)
      const q = local(current.lot, x, y)
      if (!inside(floor, q)) return false
      if (Math.abs(z - current.lot.z - floor.z) < 0.45) return true
      // Both sides of the storey dissolve draw the connecting flight.
      // A follower can still be several steps below the pilot.
      const { stair, height, floors } = floor
      if (storey === undefined || !stair || Math.abs(q.x - stair.x) > stair.w / 2 || Math.abs(q.y) > stair.d / 2)
        return false
      const rise = (z - current.lot.z - sill) / height - (0.5 - q.y / stair.d)
      const lower = Math.round(rise)
      return lower >= 0 && lower + 1 < floors && Math.abs(rise - lower) < 0.1 &&
        (storey === lower || storey === lower + 1)
    },
    resume(f, level) {
      // The normal door search deliberately ignores roofs. On reload we
      // already know the storey. Match the saved height to the floor or
      // the slope of the actual flight, even halfway down the stairs.
      const p = f.pilot
      if (p.mode === 'walking' && p.travel.mode === 'ground' && Number.isInteger(level) && level >= 0) {
        for (const lot of lots) {
          const b = lot.envelope ?? buildings[lot.id]
          const floors = lot.envelope?.floors ?? buildings[lot.id].floors
          if (level >= floors || p.z < lot.z - .2 || p.z > lot.z + b.eaves) continue
          const q = local(lot, p.x, p.y)
          if (Math.abs(q.x) > b.width / 2 + 6 || Math.abs(q.y) > b.depth / 2 + 3) continue
          const nav = walkAt(lot, f.day)(level)
          const { floor } = nav
          if (!inside(floor, q)) continue
          const { stair, height } = floor
          const z = p.z - lot.z - sill
          const onLine = stair && Math.abs(q.x - stair.x) <= stair.w / 2 - .26
          if (stair && onLine && Math.abs(q.y) <= stair.d / 2) {
            const progress = .5 - q.y / stair.d
            const base = Math.round(z / height - progress)
            if (base < 0 || base + 1 >= floors || Math.abs(z - (base + progress) * height) > .2) continue
            flight = base
          } else if (Math.abs(z - floor.z) > .2) continue
          else if (!nav.clear(q) && !(stair && onLine && !guardedEnd(floor, q.y) && Math.abs(q.y) <= stair.d / 2 + .31)) {
            // An older save can predate a partition or a piece of furniture.
            // Find the nearest free spot connected to this floor's entrance.
            const entry = level ? landing(floor, -1) : {x: floor.entry.x, y: floor.entry.y - 2.04}
            const safe = nav.route(entry, q, b.width + b.depth).at(-1)
            if (safe) {
              Object.assign(p, worldPoint(lot, safe.x, safe.y))
              stand(p)
            }
          }
          current = staffed.get(lot) ?? prepare(lot, facade, walkAt(lot, f.day))
          state.level = level
          state.cut = current.cutaway(current.model(level), level)
          break
        }
      }
      state.update(f, 0)
      if (state.showing) reveal = state.focus = state.interior = 1
      if (state.name) enclosure = state.enclosed = 1
    },
    // Keep direct control at a jamb. Guide a nearly straight approach
    // through a single door using ordinary steps, without moving a
    // stationary pilot or pulling someone walking past the opening.
    guide(x, y, intent, patient) {
      if (!current) return intent
      const { lot, site } = current
      const input = localVector(lot,intent.x,intent.y)
      const sideways = Math.abs(input.x) > Math.abs(input.y)
      const forward = sideways ? input.x : input.y
      const across = sideways ? input.y : input.x
      if (!forward) return intent
      const straight = Math.abs(across) <= .42 * Math.abs(forward)
      const q = local(lot, x, y)
      const { stair, doors } = site(state.level).floor
      if (state.cut && stair && !sideways && (straight || patient)) {
        const dx = stair.x - q.x
        const depth = stair.d / 2 - Math.abs(q.y)
        // Turn toward the clear strip between the rails only when walking
        // into a usable flight. Keep deliberate cross-steps and stops free.
        const destination = state.level + Math.sign(q.y)
        const approaching =
          q.y * input.y < 0 && destination >= 0 && destination < (lot.envelope?.floors ?? buildings[lot.id].floors)
        if (Math.abs(dx) < stair.w / 2 && (flight >= 0 || (approaching && depth > -0.98))) {
          const limit = Math.abs(input.y) * 0.8
          return worldVector(lot, Math.max(-limit, Math.min(limit, dx * Math.abs(input.y) * 5.2)), input.y)
        }
      }
      for (const door of doors) {
        if (door.side !== sideways || door.width > 3) continue
        if (!state.cut && !door.outside) continue
        const offset = sideways ? door.y - q.y : door.x - q.x
        const depth = sideways ? door.x - q.x : door.y - q.y
        if (patient) {
          // Square up before the patient's shoulders reach the jamb.
          // Walk sideways to centre the load without turning it into
          // the wall. Hold the line until both elbows are through.
          const distance = depth * Math.sign(forward)
          // Line up on the porch before switching to the indoor floor.
          const porch = door.outside && depth * door.y < 0
          if (distance < (porch ? -2.3 : -.65) || distance > (porch ? 3.3 : 2) ||
            Math.abs(offset) > door.width / 2 + .25) continue
          const correction = Math.max(-1, Math.min(1, offset * 5))
          const align = Math.abs(forward) * correction
          const advance = forward * (1 - .65 * Math.abs(correction))
          const step = sideways ? worldVector(lot, advance, align) : worldVector(lot, align, advance)
          const normal = sideways ? worldVector(lot, forward, 0) : worldVector(lot, 0, forward)
          return { ...step, facing: Math.atan2(normal.y, normal.x) }
        }
        if (door.outside && door.width < 1.5) {
          // Start lining up on the porch, before switching to room
          // collision. An angled approach must aim through the opening.
          const distance = depth * Math.sign(forward)
          if (distance < -.24 || distance > 1.85 || Math.abs(offset) > door.width / 2 + .38) continue
          const miss = Math.abs(offset - depth * across / forward)
          if (!straight && (miss > door.width / 2 + .08 || Math.abs(across) > .8 * Math.abs(forward))) continue
          if (offset * across < 0 && miss > door.width / 2 + .38) continue
          const turn = Math.max(-.9, Math.min(.9, offset * 2.6 / Math.max(.85, distance)))
          const advance = Math.hypot(forward, across) / Math.hypot(1, turn)
          return worldVector(lot, advance * turn, advance * Math.sign(forward))
        }
        if (!straight || !state.cut) continue
        if (Math.abs(depth) > 1.35 || Math.abs(offset) > (sideways ? .67 : .56) || depth * forward < -.14)
          continue
        if (Math.abs(offset) < door.width / 2 - .34 && Math.abs(depth) > .5) continue
        const limit = Math.abs(forward) * .66
        const align = Math.max(-limit, Math.min(limit, offset * 2.1))
        return sideways ? worldVector(lot, forward, align) : worldVector(lot, align, forward)
      }
      return intent
    },
    carryRoom(f, x, y, yaw) {
      if (!current || (!state.cut && !state.open)) return 0
      const { lot, site } = current
      const q = local(lot, x, y)
      const floor = site(state.level).floor
      // Two overlapping discs cover the elbows at the pilot's sides
      // and the patient across the forearms. Check the turned load too.
      const dx = .33 * Math.cos(yaw - lot.turn), dy = .33 * Math.sin(yaw - lot.turn)
      const radius = .696 + jambInset
      let room = 0
      const person = (a: XY) => {
        const u = q.x - a.x, v = q.y - a.y
        room = Math.min(room, Math.min(Math.hypot(u,v), Math.hypot(u+dx,v+dy)) - 1.01)
      }
      for (const a of f.staff) {
        if (Math.abs(x-a.x) > 1.4 || Math.abs(y-a.y) > 1.4 || Math.abs(f.pilot.z-a.z) > 1.65) continue
        person(local(lot, a.x, a.y))
      }
      const obstacle = (x: number, y: number, w: number, d: number) => {
        const u = q.x - x, v = q.y - y
        if (Math.abs(u) > w + 1.1 || Math.abs(v) > d + 1.1) return
        const gap = (x: number, y: number) => Math.hypot(Math.max(0, Math.abs(x) - w), Math.max(0, Math.abs(y) - d))
        room = Math.min(room, gap(u,v) - radius, gap(u+dx,v+dy) - radius)
      }
      for (const blocks of [floor.walls, floor.props])
        for (const b of blocks) obstacle(b.x, b.y, b.w / 2, b.d / 2)
      // Keep the patient's shoulders between the open leaves on
      // whichever side of the threshold the doors swung toward.
      if (!state.level) for (const [i, door] of floor.doors.entries()) {
        const opening = current.leaves.get(i)
        if (!door.outside || !opening || door.width <= 1.5 || door.width > 3) continue
        if (door.y > 0 && door.x === floor.shutter?.x) continue
        const half = door.width / 2
        const length = (half + .31) / 2
        for (const side of [-1,1])
          obstacle(door.x + side * half, door.y + Math.sign(door.y * opening) * length, .06, length)
      }
      return room
    },
    surface(x, y) {
      if (!current) return
      const { lot, site } = current
      const q = local(lot, x, y)
      const nav = site(state.level),
        floor = nav.floor,
        stair = floor.stair
      if (!state.cut) return
      // The roof survey overhangs the farmhouse kitchen by 60 cm. Use
      // the walking floor before the pilot's radius reaches that box.
      const onSill = !state.level && nearDoor(floor, q, 1)
      if (
        !state.level &&
        !inside(floor, q) &&
        !onSill &&
        !floor.slabs.some((s) => Math.abs(q.x - s.x) < s.w / 2 + 0.42 && Math.abs(q.y - s.y) < s.d / 2 + 0.42)
      )
        return
      if (stair && Math.abs(q.y) <= stair.d / 2 + 0.31 && Math.abs(q.x - stair.x) < stair.w / 2) {
        if (flight < 0 && guardedEnd(floor, q.y)) return null
        if (Math.abs(q.y) > stair.d / 2 && Math.abs(q.x - stair.x) <= stair.w / 2 - 0.26)
          return floorHeight(x, y)
        if (Math.abs(q.x - stair.x) > stair.w / 2 - 0.26) return null
        if (
          flight < 0 &&
          (Math.abs(q.y) < stair.d / 2 - 0.22 ||
            state.level + Math.sign(q.y) < 0 ||
            state.level + Math.sign(q.y) >= (lot.envelope?.floors ?? buildings[lot.id].floors))
        )
          return null
        return floorHeight(x, y)
      }
      if (!nav.clear(q)) return null
      if (!state.level && !inside(floor, q) && !onSill) return
      return floorHeight(x, y)
    },
    update(f, dt) {
      const p = f.pilot
      // Follow the same fade backwards if the pilot turns at the door.
      // Collision switches at the sill independently of what we reveal.
      reveal = p.mode !== 'walking' ? 0 : Math.min(1, Math.max(0, reveal + dt * (state.showing ? 3.25 : -2.6)))
      state.focus = ease(reveal)
      const eye = p.focus ? p : f
      // Keep the hinges moving even if the pilot leaves mid-visit.
      for (const a of f.staff) {
        const lot = a.trip?.door
        if (!lot || staffed.has(lot) || Math.abs(a.z-lot.z)>0.28) continue
        if (nearDoor(walkAt(lot, f.day)(0).floor, local(lot,a.x,a.y), 2.9))
          staffed.set(lot,current?.lot === lot ? current : prepare(lot, facade, walkAt(lot, f.day)))
      }
      if (!state.cut) {
        let best = Infinity,
          closest: Lot | undefined
        for (const lot of lots) {
          const dx = eye.x - lot.x,
            dy = eye.y - lot.y
          if (Math.abs(dx) > 26 || Math.abs(dy) > 24 || Math.abs(eye.z - lot.z) > 2.5) continue
          const b = lot.envelope ?? buildings[lot.id]
          const delta = localVector(lot,dx,dy)
          const distance =
            Math.max(0, Math.abs(delta.x) - b.width / 2) ** 2 + Math.max(0, Math.abs(delta.y) - b.depth / 2) ** 2
          if (distance < best) {
            best = distance
            closest = lot
          }
        }
        if (!p.focus || best > 5 ** 2) closest = undefined
        if (closest !== current?.lot) {
          current = closest ? (staffed.get(closest) ?? prepare(closest, facade, walkAt(closest, f.day))) : undefined
        }
      }
      // Moving in happens at the bedside, while the cutaway is still open.
      if (current?.lot.household === 'turnoff') {
        const site = walkAt(current.lot, f.day)
        if (site !== current.site) {
          current = prepare(current.lot, facade, site)
          if (staffed.has(current.lot)) staffed.set(current.lot, current)
        }
      }
      const q = current ? local(current.lot, p.x, p.y) : undefined
      state.open = false
      entranceDoor = -1
      let nearestDoor = 3.8
      openings.clear()
      state.entranceClearance = undefined
      if (current && q && !state.cut && p.mode === 'walking' && nearDoor(current.base.floor, q, 3.4)) {
        // Outside boxes end at the wall centreline. Leave the room's full
        // clearance to the outer face, including rounding in lot coordinates.
        state.entranceClearance = walkerRadius + outerWallThickness / 2 + 1e-8
        current.model(0)
      }
      function updateDoors(site: ReturnType<typeof prepare>) {
        const { base, lot, leaves } = site
        const q = local(lot, p.x, p.y)
        const nearby = p.mode === 'walking' && Math.abs(p.z - lot.z) < 0.32
        const { x: vx, y: vy } = localVector(lot, p.vx, p.vy)
        const reach = f.carry ? 1 : f.kit.place === 'hands' ? .58 : .32
        const dog = f.pepper
        const movement = dog && !dog.ride && Math.abs(dog.z-lot.z)<.32 && localVector(lot,dog.vx,dog.vy)
        const dogPosition = movement && local(lot, dog.x, dog.y)
        for (const [i, d] of base.floor.doors.entries()) {
          if (!d.outside) continue
          const opening = leaves.get(i) ?? 0
          const open = Math.abs(opening)
          const roller = base.floor.shutter && d.x === base.floor.shutter.x && d.y>0
          const depth = (a: XY) => (a.y - d.y) * Math.sign(d.y)
          const leafWidth = roller ? 0 : d.width / (d.width > 1.5 ? 2 : 1)
          const sweep = (a: XY) => !roller && depth(a) * opening > 0 ? leafWidth + .18 * Math.sign(opening) : 0
          const using = (a: XY, vx: number, vy: number, reach = 0.32) => {
            if (Math.abs(a.x - d.x) > d.width / 2 + 0.165) return false
            const distance = Math.abs(depth(a))
            // Keep the view through the doorway clear for a full step
            // after crossing, even when the pilot backs out again.
            const clearance = a === q ? (f.carry ? 1.55 : 1.03) : .52
            if (open && distance < Math.max(clearance, Math.max(.52, reach) + sweep(a))) return true
            if (Math.abs(vy) < 0.62 * Math.abs(vx)) return false
            if (distance < 0.22) return true
            if ((a.y - d.y) * vy >= 0) return false
            // Allow time to open before the walker or their load reaches
            // the sill. A slow approach can still stop at the porch mark.
            return distance < (roller ? Math.max(2.85, .45 * Math.abs(vy)) :
              Math.max(reach + Math.abs(vy) / doorOpeningRate, 1.35))
          }
          let user = nearby && using(q, vx, vy, reach) ? q : undefined
          // Pepper can follow across the sill, but approaching the
          // same porch as the pilot mustn't open a delivery door.
          if (!user && movement && dogPosition && (open || depth(dogPosition) * depth(q) <= 0) &&
              using(dogPosition, movement.x, movement.y, .71)) user = dogPosition
          if (!user) for (const a of f.staff) {
            if (a.trip?.door !== lot || Math.abs(a.z-lot.z) >= .28) continue
            const motion = localVector(lot, a.vx, a.vy)
            const pos = local(lot, a.x, a.y)
            if (using(pos, motion.x, motion.y)) {
              user = pos
              break
            }
          }
          // If a resident opens the door while the pilot is waiting on
          // the opposite side, keep the swing clear of the pilot.
          const protectPilot = nearby && Math.abs(q.x - d.x) < d.width / 2 + .25 && Math.abs(depth(q)) < leafWidth + .6
          const inOpening = nearby && Math.abs(q.x - d.x) < d.width / 2 && Math.abs(depth(q)) < (f.carry ? 1.05 : .4)
          const rate = roller ? (user ? 1.74 : -1.1) : (user ? doorOpeningRate : -2.7)
          const amount = Math.max(inOpening ? 1 : 0, Math.min(1, open + dt * rate))
          // Positive swings out, negative swings in. Keep the same
          // direction through the crossing and until fully shut.
          const from = protectPilot ? q : user
          const direction = Math.sign(opening) || (!roller && from && depth(from) > 0 ? -1 : 1)
          leaves.set(i, amount ? amount * direction : 0)
          if (amount) openings.set(lot, site)
          if (site === current && amount && p.mode === 'walking') {
            const distance = Math.hypot(q.x - d.x, q.y - d.y)
            if (distance < 3.8) state.open = true
            if (amount >= open && distance < nearestDoor) {
              nearestDoor = distance
              entranceDoor = i
            }
          }
        }
      }
      for (const [lot, site] of staffed) {
        updateDoors(site)
        if (!f.staff.some((a) => a.trip?.door === lot) && !openings.has(lot)) staffed.delete(lot)
      }
      if (current && !staffed.has(current.lot)) updateDoors(current)
      if (
        !current ||
        !q ||
        p.mode !== 'walking' ||
        (p.travel.mode !== 'ground' && !p.travel.line?.bunk) ||
        (!state.level &&
          flight < 0 &&
          !inside(current.base.floor, q) &&
          (!nearDoor(current.base.floor, q, state.cut ? 1.86 : f.carry ? 1.78 : 1.35) ||
            (!state.cut && grazing(localVector(current.lot,p.vx,p.vy))))) ||
        (!state.cut && !state.level && Math.abs(p.z - current.lot.z) > 0.32)
      ) {
        if (state.cut) {
          state.cut = undefined
          state.level = 0
          flight = -1
          hideUpper = false
          visibleLevel = 0
          state.name = ''
          p.floor = f.region?.ground
          p.tread = undefined
        }
        enclosure = state.enclosed = state.interior = state.framing = 0
        return
      }
      const { site, model } = current
      const stair = site(state.level).floor.stair
      if (stair && Math.abs(q.x - stair.x) < stair.w / 2) {
        if (Math.abs(q.y) <= stair.d / 2) {
          if (flight < 0) flight = state.level - Number(q.y < 0)
        } else if (flight >= 0) {
          state.level = flight + Number(q.y < 0)
          flight = -1
        }
      }
      const floor = site(state.level).floor
      // A roof can disappear quickly. Moving the eye that quickly
      // makes even a short step over a sill look like a teleport.
      // Ease the lens over the actual walk to the centre of the room,
      // so stepping back and forth in the doorway cannot pump the view.
      let distance = 4
      if (!state.level && flight < 0) {
        for (const d of floor.doors) if (d.outside)
          distance = Math.min(distance, Math.hypot(Math.max(0,Math.abs(q.x-d.x)-d.width/2),q.y-d.y))
      }
      // The pilot can be beside the bed and still only a stride from a
      // door. On a small floor the full four-metre blend would leave the
      // camera aimed at empty space behind the cutaway.
      const { w, d } = floor.slabs[0]
      const approach = Math.min(4, Math.max(2, Math.min(w, d) / 3))
      state.framing = inside(floor, q) ? ease(distance / approach) : 0
      // Use distance along this flight in both directions. Finish before
      // the leading boot lands, even when the pilot reverses mid-step.
      let opacity = 0
      visibleLevel = state.level
      if (stair && flight >= 0) {
        const progress = 0.5 - q.y / stair.d
        opacity = ease((progress - 0.36) / 0.53)
        hideUpper = opacity === 1
        visibleLevel = flight + Number(hideUpper)
      } else if (Math.abs(q.y) > 0.21) {
        // On a middle storey, keep the next flight off the stairwell
        // until the pilot crosses the hall towards its foot.
        hideUpper = q.y < 0
      }
      const mesh = model(visibleLevel, hideUpper)
      if (state.cut?.mesh !== mesh) state.cut = current.cutaway(mesh, visibleLevel)
      if (opacity > 0 && opacity < 1) {
        state.cut.landing ??= { mesh: model(flight + 1, true), opacity }
        state.cut.landing.opacity = opacity
      } else state.cut.landing = undefined
      // Interior panels belong only to the exposed storey. Check both
      // sets during the stair dissolve, with no work across the valley.
      const occupied = current
      function updatePanels(level: number) {
        const { lot } = occupied
        const panels = occupied.panels(level)
        if (!panels.length) return
        const height = lot.z + sill + site(level).floor.z
        const here: Approach[] = []
        function include(a: XY & {z: number; vx: number; vy: number}, carrying = false, patient = false) {
          if (Math.abs(a.z - height) > .31) return
          const pos = local(lot, a.x, a.y)
          const velocity = localVector(lot, a.vx, a.vy)
          here.push({ x: pos.x, y: pos.y, vx: velocity.x, vy: velocity.y, carrying, patient })
        }
        include(p, f.kit.place === 'hands', !!f.carry)
        if (f.pepper && !f.pepper.ride) include(f.pepper)
        for (const a of f.staff) if (a.trip?.inside === lot) include(a)
        for (const leaf of panels) movePanel(leaf, here, dt)
      }
      updatePanels(visibleLevel)
      if (state.cut.landing) updatePanels(visibleLevel + 1)
      p.floor = floorHeight
      p.tread = stair ? tread : undefined
      state.name = flight >= 0 ? 'Stairs' : inside(floor, q) ? roomAt(floor, q) : ''
      // The patient's boots reach the facade about a metre before
      // the pilot. Reveal the interior for both bodies, while room
      // names, sound and interactions still follow the pilot's feet.
      state.interior = f.carry
        ? state.name ? 1 : ease((1.73 - distance) / .62)
        : state.name ? ease(distance / .55) : 0
      // Start bringing the yard back a stride before crossing the sill.
      const indoors = state.name && (state.level || flight >= 0 || !nearDoor(floor, q, .68))
      const change = indoors ? dt * 3.3 : -dt * 5.2
      enclosure = Math.min(1, Math.max(0, enclosure + change))
      state.enclosed = state.showing ? ease(enclosure) * state.focus * ease((distance - .55) / .45) : 0
    },
    draw(m, f, view, roomsOnly) {
      function drawSite(site: ReturnType<typeof prepare>) {
        const { lot, leaves } = site
        if (view && !inFrame(view, lot.x, lot.y, lot.z, 25)) return
        const above = site === current && visibleLevel > 0
        const prev = m.transform
        m.transform = (p) => p
        const exposed = exposedLot(state, view, roomsOnly) === lot
        const start = m.length
        const open = openings.has(lot)
        const inside = exposed && view?.firstPerson
        if (inside || (!above && (open || exposed))) drawLeaves(m, site.entrance, leaves, !!exposed && !inside, lot.z + sill, inside)
        if (lot.id === 'sawmill' && lot.envelope?.veranda && (open || exposed))
          at(m, lot.x, lot.y, lot.z + sill, lot.turn, () =>
            drawCrane(m, millFor(f), f.day?.shift?.orders.active === 'rack'))
        if (!exposed) m.part(start, lot, m.length)
        if (site === current && exposed) {
          function drawStorey(level: number) {
            // The visible floor changes before the pilot steps off the
            // last stair. Draw its occupants with the matching geometry.
            if (roomsOnly && !f.region) activity(m, f, 0, view, true, level)
            if (lot.id === 'hotel' && !level && !f.region) loungeTable(m, f)
            if (!level && !f.region) townGoods(m, f, lot, Mesh)
            if (lot.household === 'hart' && !level && f.day && supperTonight(f.day.morning)) {
              m.material = 8
              at(m, lot.x, lot.y, lot.z + sill, lot.turn, () => chili(m, site.base.floor))
            }
            if ((lot.envelope?.use === 'pilot' || lot.household === 'turnoff') && !level && !f.region) kitchenTable(m, f, Mesh)
            if (lot.household === 'bell' && !level && !movedIn(f.day)) {
              const sofa = site.base.floor.props.find(p => p.item === 'sofa')!
              m.material = 8
              at(m, lot.x, lot.y, lot.z + sill, lot.turn, () => couchBedding(m, sofa))
            }
            if (lot.household === 'turnoff' && f.day?.shift?.cabin?.stage === 'search') {
              m.material = 8
              const first = m.length
              at(m, lot.x, lot.y, lot.z + sill, lot.turn, () => photographs(m))
              m.markSubject(tinSite, first)
            }
            if (lot.household === 'turnoff' && f.day?.shift?.cabin?.stove === 'fixed') {
              m.material = 8
              at(m, lot.x, lot.y, lot.z + sill, lot.turn, () => {
                stoveFire(m, f.time)
                if (f.day?.shift?.cabin?.stage === 'home') pepperBed(m)
              })
            }
            const panels = site.panels(level)
            if (!panels.length) return
            m.material = 8
            at(m, lot.x, lot.y, lot.z + sill + site.site(level).floor.z, lot.turn, () => {
              for (const panel of panels) drawPanel(m, panel, !inside)
            })
          }
          if (inside) {
            for (let i = 0; i < site.base.floor.floors; i++) drawStorey(i)
          } else drawStorey(visibleLevel)
          if (!inside && state.cut?.landing) {
            m.storeyStart = start
            m.storeyEnd = m.length
            drawStorey(visibleLevel + 1)
            m.upperStoreyEnd = m.length
          }
        }
        m.transform = prev
      }
      if (roomsOnly) {
        if (current) drawSite(current)
        return
      }
      for (const site of staffed.values()) drawSite(site)
      if (current && !staffed.has(current.lot)) drawSite(current)
    },
  }
  return state
}
