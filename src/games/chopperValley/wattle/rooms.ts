import { obscured } from './facades.ts'
import { inFrame } from '../visibility.ts'
import { ease } from '../gait.ts'
import { Mesh } from '../geometry.ts'
import { at } from '../buildings/structure.ts'
import { buildings } from '../buildings/inventory.ts'
import { interiorMesh, jambInset } from '../buildings/rooms.ts'
import { advanceWalker, buildingWalk, goTo, inside, roomAt, walker } from '../buildings/walking.ts'
import { stairCount, type Floor, type XY } from '../buildings/interiors.ts'
import { traveller } from '../crew.ts'
import { balance, footwork, pilotPose, stand, steer, stride } from '../footwork.ts'
import type { Rooms } from '../region.ts'
import { lots as wattleLots, type Lot } from './plan.ts'
import { ground as wattleGround } from './survey.ts'

const sign = (l: Lot) => (l.turn ? -1 : 1)
const local = (l: Lot, x: number, y: number) => ({ x: (x - l.x) * sign(l), y: (y - l.y) * sign(l) })
const sill = 0.075
const nearDoor = (floor: Floor, p: XY, range: number) =>
  floor.doors.some(
    (d) => d.outside && Math.abs(p.x - d.x) < d.width / 2 + 0.29 && Math.abs(p.y - d.y) < range,
  )

// Keep the building survey intact for aircraft and anyone on the roof.
// Only a walker coming through a pedestrian entrance changes floors.
function prepare(lot: Lot) {
  const site = buildingWalk(lot.id),
    base = site(0)
  const floors = new Map<number, Mesh>()
  function model(level: number, descending = false) {
    // A middle storey can have another staircase directly over the one in use.
    const hideUpper = descending && level > 0 && level + 1 < buildings[lot.id].floors
    const key = hideUpper ? -level : level
    let mesh = floors.get(key)
    if (!mesh) {
      mesh = new Mesh()
      const floor = site(level).floor
      const room = interiorMesh(floor, true, !hideUpper)
      at(mesh, lot.x, lot.y, lot.z + sill + floor.z, lot.turn, () => mesh!.stamp(room))
      floors.set(key, mesh)
    }
    return mesh
  }
  function cutaway(mesh: Mesh): NonNullable<Rooms['cut']> {
    const b = buildings[lot.id]
    return {
      lot,
      mesh,
      onRoof(x, y, z) {
        return (
          z >= lot.z + b.eaves - 0.15 &&
          Math.abs(x - lot.x) <= b.width / 2 &&
          Math.abs(y - lot.y) <= b.depth / 2
        )
      },
    }
  }
  const visitor = lot.id === 'hangar' || lot.id === 'cabin' ? attendant(site) : undefined
  return { lot, site, model, cutaway, base, visitor, leaves: new Map<number, number>() }
}

function attendant(site: ReturnType<typeof buildingWalk>) {
  const nav = site(0),
    floor = nav.floor
  // Wait on the latch side, clear of both the mat and the open leaf.
  const rear = { x: floor.rear.x + 1.4, y: floor.rear.y }
  const entry = { x: floor.entry.x + 1.4, y: floor.entry.y }
  const w = walker(nav, rear)
  const a = { ...footwork(), x: w.x, y: w.y, z: 0, yaw: Math.PI / 2, floor: () => 0 }
  stand(a)
  let front = true,
    wait = 0.4,
    yielding = false,
    retry = 0
  let face = 0
  const walkingSpeed = 1.64

  // Look to either side of the pilot's line. In a doorway the worker
  // may need to take a step back before there is space to pass.
  function stepAside(p: XY, x: number, y: number) {
    const offset = (w.y - p.y) * x - (w.x - p.x) * y
    const side = offset < 0 ? -1 : 1
    for (const depth of [0, 0.48, 1.01, 1.62]) {
      for (const width of [1.21, 0.966]) {
        for (const d of [side, -side]) {
          const lateral = d * width - offset
          const target = { x: w.x + depth * x - lateral * y, y: w.y + depth * y + lateral * x }
          if (!nav.clear(target)) continue
          const path = nav.route(w, target, 0.05)
          if (!path.length || path.some((q) => (q.x - p.x) * x + (q.y - p.y) * y < -0.32)) continue
          face = Math.atan2(-d * x - 0.32 * y, d * y - 0.32 * x)
          w.path = path
          return true
        }
      }
    }
    return false
  }
  function tick(dt: number, p: XY, vx: number, vy: number, nearby: boolean) {
    const dx = w.x - p.x,
      dy = w.y - p.y,
      distance = nearby ? Math.hypot(dx, dy) : Infinity
    const before = a.speed,
      yaw = a.yaw
    retry = Math.max(0, retry - dt)
    const passing = dx * vx + dy * vy > 0
    if (
      !w.path.length &&
      distance > (yielding ? 2.58 : 2) &&
      !(yielding && passing && distance < 3.5) &&
      (wait -= dt) <= 0
    ) {
      yielding = false
      goTo(site, w, front ? entry : rear)
      wait = 2.6
    }
    // Estimate the closest approach over the coming second. Once the
    // route is clear the worker can finish the original trip.
    const speed = Math.hypot(vx, vy)
    const rx = vx - a.vx,
      ry = vy - a.vy
    const closest = Math.max(0, Math.min(0.98, (dx * rx + dy * ry) / Math.max(0.001, rx * rx + ry * ry)))
    if (
      (!yielding || (!w.path.length && passing && speed > 0.35)) &&
      !retry &&
      distance < 4.1 &&
      closest > 0 &&
      Math.hypot(dx - rx * closest, dy - ry * closest) < 0.97
    ) {
      const x = speed > 0.34 ? vx / speed : dx / distance
      const y = speed > 0.34 ? vy / speed : dy / distance
      yielding = stepAside(p, x, y)
      retry = 0.19
    }
    const next = w.path[0]
    if (next) {
      const ex = next.x - w.x,
        ey = next.y - w.y
      const gap = Math.hypot(ex, ey)
      const brake = dx * ex + dy * ey < 0 && distance < 1.15 ? Math.max(0, (distance - 0.83) / 0.32) : 1
      const pace = Math.min(
        1,
        (before + dt * 8.2) / walkingSpeed,
        brake,
        w.path.length === 1 ? Math.sqrt(10 * gap) / walkingSpeed : 1,
      )
      advanceWalker(site, w, dt * pace)
      if (!w.path.length) {
        if (yielding) wait = 0.52
        else front = !front
      }
    }
    a.vx = (w.x - a.x) / dt
    a.vy = (w.y - a.y) / dt
    a.speed = Math.hypot(a.vx, a.vy)
    a.x = w.x
    a.y = w.y
    let aim = steer(a, a.speed > 0.02 ? Math.atan2(a.vy, a.vx) : undefined, dt, walkingSpeed)
    let mark
    if (yielding && !w.path.length && a.speed < 0.02 && !a.turn) {
      // Face the gap once. Follow the pilot with the head, keeping the
      // boots still until there is room to resume the original walk.
      const delta = face - a.yaw
      const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
      a.yaw += Math.sign(turn) * Math.min(Math.abs(turn), dt * 5.85)
      const look = Math.atan2(-dy, -dx) - a.yaw
      aim = Math.atan2(Math.sin(look), Math.cos(look)) * 0.66
      mark = { x: a.x, y: a.y, yaw: face }
    }
    balance(a, before, yaw, aim, dt)
    stride(a, dt, Infinity, 0, undefined, undefined, mark)
  }
  return { a, tick }
}

export function rooms(lots = wattleLots, ground = wattleGround): Rooms {
  let current: ReturnType<typeof prepare> | undefined
  let flight = -1
  let hideUpper = false
  let visibleLevel = 0
  let reveal = 0
  let preview: Rooms['cut']
  let previewAmount = 0
  let observed = -1
  // Staff routes outlive the nearby building selected for collision.
  // Leaving the doorway or gaining altitude must not reset the walker.
  const staffed = new Map(
    lots.filter((l) => l.id === 'hangar' || l.id === 'cabin').map((l) => [l, prepare(l)]),
  )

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
    if (base < 0 || base + 1 >= buildings[lot.id].floors) return
    const n = stairCount(height),
      run = stair.d / n
    const index = Math.floor((stair.d / 2 - q.y) / run)
    const top = Math.min(n, index + 1)
    const center = stair.d / 2 - run * (index + 0.5)
    return {
      run,
      y: lot.y + sign(lot) * center,
      up: -sign(lot),
      center: lot.x + sign(lot) * stair.x,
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
    if (nearDoor(floor, q, 0.84)) return lot.z
    return ground(x, y)
  }
  const state: Rooms = {
    name: '',
    level: 0,
    focus: 0,
    open: false,
    // Keep direct control at a jamb. Guide a nearly straight approach
    // through a single door using ordinary steps, without moving a
    // stationary pilot or pulling someone walking past the opening.
    guide(x, y, input) {
      if (!current || !input.y || Math.abs(input.x) > 0.42 * Math.abs(input.y)) return input
      const { lot, site } = current
      const q = local(lot, x, y)
      const { stair, doors } = site(state.level).floor
      if (stair) {
        const dx = stair.x - q.x
        const depth = stair.d / 2 - Math.abs(q.y)
        // Turn toward the clear strip between the rails only when walking
        // into a usable flight. Keep deliberate cross-steps and stops free.
        const destination = state.level + Math.sign(q.y)
        const approaching =
          q.y * input.y * sign(lot) < 0 && destination >= 0 && destination < buildings[lot.id].floors
        if (Math.abs(dx) < stair.w / 2 && (flight >= 0 || (approaching && depth > -0.98))) {
          const limit = Math.abs(input.y) * 0.8
          return {
            x: Math.max(-limit, Math.min(limit, dx * sign(lot) * Math.abs(input.y) * 5.2)),
            y: input.y,
          }
        }
      }
      for (const door of doors) {
        const dx = door.x - q.x,
          dy = door.y - q.y
        if (door.side || Math.abs(dy) > 1.35 || Math.abs(dx) > 0.56 || dy * input.y * sign(lot) < -0.14)
          continue
        if (Math.abs(dx) < door.width / 2 - 0.34 && Math.abs(dy) > 0.5) continue
        const limit = Math.abs(input.y) * 0.66
        return { x: Math.max(-limit, Math.min(limit, dx * sign(lot) * 2.1)), y: input.y }
      }
      return input
    },
    surface(x, y) {
      if (!current) return
      const { lot, site, visitor } = current
      const q = local(lot, x, y)
      const nav = site(state.level),
        floor = nav.floor,
        stair = floor.stair
      if (visitor && !state.level && (visitor.a.x - q.x) ** 2 + (visitor.a.y - q.y) ** 2 < 0.55 ** 2)
        return null
      if (!state.cut) return
      if (
        !state.level &&
        !inside(floor, q) &&
        !nearDoor(floor, q, 0.82) &&
        !floor.slabs.some((s) => Math.abs(q.x - s.x) < s.w / 2 + 0.42 && Math.abs(q.y - s.y) < s.d / 2 + 0.42)
      )
        return
      if (stair && Math.abs(q.y) <= stair.d / 2 + 0.31 && Math.abs(q.x - stair.x) < stair.w / 2) {
        if (Math.abs(q.y) > stair.d / 2 && Math.abs(q.x - stair.x) <= stair.w / 2 - 0.26)
          return floorHeight(x, y)
        if (Math.abs(q.x - stair.x) > stair.w / 2 - 0.26) return null
        if (
          flight < 0 &&
          (Math.abs(q.y) < stair.d / 2 - 0.22 ||
            state.level + Math.sign(q.y) < 0 ||
            state.level + Math.sign(q.y) >= buildings[lot.id].floors)
        )
          return null
        return floorHeight(x, y)
      }
      if (!nav.clear(q)) return null
      if (!state.level && !inside(floor, q) && !nearDoor(floor, q, 0.82)) return
      return floorHeight(x, y)
    },
    update(f, dt) {
      const p = f.pilot
      // Follow the same fade backwards if the pilot turns at the door.
      // Collision switches at the sill independently of what we reveal.
      reveal = p.mode !== 'walking' ? 0 : Math.min(1, Math.max(0, reveal + dt * (state.cut ? 3.25 : -2.6)))
      state.focus = ease(reveal)
      if (!reveal) state.showing = undefined
      const eye = p.focus ? p : f
      if (!state.cut) {
        let best = Infinity,
          closest: Lot | undefined
        for (const lot of lots) {
          const dx = eye.x - lot.x,
            dy = eye.y - lot.y
          if (Math.abs(dx) > 26 || Math.abs(dy) > 24 || Math.abs(eye.z - lot.z) > 2.5) continue
          const b = buildings[lot.id]
          const distance =
            Math.max(0, Math.abs(dx) - b.width / 2) ** 2 + Math.max(0, Math.abs(dy) - b.depth / 2) ** 2
          if (distance < best) {
            best = distance
            closest = lot
          }
        }
        if (closest && (!p.focus || best > 5 ** 2) && closest.id !== 'cabin' && closest.id !== 'hangar')
          closest = undefined
        if (closest !== current?.lot) {
          current = closest ? (staffed.get(closest) ?? prepare(closest)) : undefined
        }
      }
      const q = current ? local(current.lot, p.x, p.y) : undefined
      state.open = false
      if (current && q && !state.cut && p.mode === 'walking' && nearDoor(current.base.floor, q, 3.4))
        current.model(0)
      function updateDoors(site: ReturnType<typeof prepare>) {
        const { base, visitor, lot, leaves } = site
        const q = local(lot, p.x, p.y)
        const nearby = p.mode === 'walking' && Math.abs(p.z - lot.z) < 0.32
        const vx = p.vx * sign(lot),
          vy = p.vy * sign(lot)
        if (visitor && dt > 0) visitor.tick(dt, q, vx, vy, nearby)
        for (const [i, d] of base.floor.doors.entries()) {
          if (!d.outside) continue
          const open = leaves.get(i) ?? 0
          const using = (a: XY, vx: number, vy: number, reach = 0.32) => {
            if (Math.abs(a.x - d.x) > d.width / 2 + 0.165) return false
            const distance = (a.y - d.y) * Math.sign(d.y)
            // A door swings out. Keep it clear of an approaching bag
            // and hold it for a second person coming through behind.
            const arc = distance > 0 ? 1.22 : 0
            if (open && distance > -0.52 && distance < arc + 0.26) return true
            if (Math.abs(vy) < 0.62 * Math.abs(vx)) return false
            if (Math.abs(distance) < 0.22) return true
            if ((a.y - d.y) * vy >= 0) return false
            return (
              Math.abs(distance) <
              Math.max(arc + reach + 0.22 * Math.abs(vy), 0.88, open * 1.32 * Math.abs(vy))
            )
          }
          const active =
            (nearby && using(q, vx, vy, f.kit.place === 'hands' ? 0.58 : 0.32)) ||
            (visitor && using(visitor.a, visitor.a.vx, visitor.a.vy))
          const amount = Math.max(0, Math.min(1, open + dt * (active ? 4.5 : -2.7)))
          leaves.set(i, amount)
          if (site === current && amount && p.mode === 'walking' && Math.hypot(q.x - d.x, q.y - d.y) < 3.8)
            state.open = true
        }
      }
      for (const site of staffed.values()) updateDoors(site)
      if (current && !current.visitor) updateDoors(current)
      if (
        !current ||
        !q ||
        p.mode !== 'walking' ||
        p.travel.mode !== 'ground' ||
        (!state.level &&
          flight < 0 &&
          !inside(current.base.floor, q) &&
          (!nearDoor(current.base.floor, q, state.cut ? 1.86 : 1.35) ||
            (!state.cut && Math.abs(p.vy) < Math.abs(p.vx) * 0.62))) ||
        (!state.cut && Math.abs(p.z - current.lot.z) > 0.32)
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
      if (state.cut?.mesh !== mesh) state.cut = current.cutaway(mesh)
      if (opacity > 0 && opacity < 1) {
        state.cut.landing ??= { mesh: model(flight + 1, true), opacity }
        state.cut.landing.opacity = opacity
      } else state.cut.landing = undefined
      state.showing = state.cut
      p.floor = floorHeight
      p.tread = stair ? tread : undefined
      state.name = flight >= 0 ? 'Stairs' : inside(floor, q) ? roomAt(floor, q) : ''
    },
    reveal(f, v, transparency = 1) {
      // Project the sightline from the walker to the eye through the
      // nearest eaves. This is a view of the room, never an entry into it.
      const p = f.pilot
      if (!state.focus) state.showing = state.cut
      const dt = Math.max(0, f.time - observed)
      observed = f.time
      if (!transparency || !current || p.mode !== 'walking' || p.focus < 0.5 || state.focus === 1 || state.level > 0) {
        previewAmount = 0
        preview = undefined
        return state.focus
      }
      const { lot } = current,
        b = buildings[lot.id]
      const top = lot.z + b.eaves - p.z
      if (top < 0.3 || p.z < lot.z - 0.5) {
        previewAmount = 0
        return state.focus
      }
      // Clear the preview before the nearby-building search changes its result.
      // Limit the change in time as well, especially on a fast orbit.
      const gap = Math.hypot(
        Math.max(0, Math.abs(p.x - lot.x) - b.width / 2),
        Math.max(0, Math.abs(p.y - lot.y) - b.depth / 2),
      )
      const cover = gap >= 5 ? 0 : obscured(lot, p, v) * ease((top - 0.3) / 1.31) * ease((5 - gap) / 1.6)
      if (preview?.lot !== lot) {
        previewAmount = 0
        preview = cover ? current.cutaway(current.model(0)) : undefined
      }
      previewAmount += Math.max(-dt * 4.5, Math.min(dt * 4.5, cover - previewAmount))
      if (previewAmount && !state.showing) state.showing = preview
      return Math.max(state.focus, previewAmount * transparency)
    },
    draw(m, f, view) {
      function drawSite(site: ReturnType<typeof prepare>) {
        const { lot, visitor, base, leaves } = site
        if (view && !inFrame(view, lot.x, lot.y, lot.z, 25)) return
        if (site === current && visibleLevel) return
        const prev = m.transform
        m.transform = (p) => p
        const exposed = state.showing?.lot === lot
        const start = m.length
        at(m, lot.x, lot.y, lot.z + sill, lot.turn, () => {
          m.material = 8
          for (const [i, amount] of leaves) {
            const d = base.floor.doors[i]
            if (!exposed && !amount) continue
            const count = d.width > 1.5 ? 2 : 1
            // Leave clearance for the projecting jambs on the cutaway.
            const span = d.width - (exposed ? 2 * (jambInset + 0.006) : 0)
            const w = span / count
            const outward = Math.sign(d.y)
            const face = exposed ? 0 : outward * 0.31
            if (!exposed) {
              // Recess in the intact facade while someone crosses the sill.
              m.box(d.x - d.width / 2, d.y + face - 0.01, 0, d.width, 0.02, 2.046, 0x293942)
            }
            const angle = (amount * amount * (3 - 2 * amount) * Math.PI) / 2
            for (let j = 0; j < count; j++) {
              const side = j ? -1 : 1
              at(m, d.x - (side * span) / 2, d.y + face, 0, side * outward * angle, () => {
                const x = j ? -w : 0
                m.box(x, -0.035, 0.01, w, 0.07, exposed ? 0.71 : 2.036, buildings[lot.id].trim)
                if (!exposed) m.box(x + 0.12, -0.04, 1, w - 0.24, 0.08, 0.87, 0x597383)
                m.box(j ? 0.05 : w - 0.15, -0.06, exposed ? 0.56 : 0.86, 0.1, 0.12, 0.04, 0xdeb258)
              })
            }
          }
        })
        if (site === current && state.cut?.landing) {
          m.doorStart = start
          m.doorEnd = m.length
        }
        if (visitor) {
          const { a } = visitor
          if (exposed || !inside(base.floor, a)) {
            const x = lot.x + sign(lot) * a.x,
              y = lot.y + sign(lot) * a.y
            traveller(m, f, [x, y, lot.z + sill], lot.turn + a.yaw, 1, pilotPose(a))
          }
        }
        m.transform = prev
      }
      for (const site of staffed.values()) drawSite(site)
      if (current && !current.visitor) drawSite(current)
    },
  }
  return state
}
