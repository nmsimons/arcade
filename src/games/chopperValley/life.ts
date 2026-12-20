import { roadFrame } from './roadFrame.ts'
import { inFrame, localScale } from './visibility.ts'
import { tailgateOpen } from './supplies.ts'
import { cabVisit } from './pickup.ts'
import { pickupCab, drawDriver } from './truckCab.ts'
import { equipmentVisit, trafficWait, visit } from './boarding.ts'
import { drawDoors, drawEquipmentUser, drawVisit, fitDoors, mobileDoors, type DoorModel } from './doors.ts'
import { dinghy, riverFerry } from './boats.ts'
import { form } from './forms.ts'
import type { LiveMesh, Mesh } from './geometry.ts'
import type { Flight, Point } from './flight.ts'
import type { View } from './view.ts'
import { utilityPaint, wagonPaint, distantPaint, drawGear, runningGear, timber, utility, vehicle } from './vehicles.ts'
import { cattleModels, drawCattle } from './cattle.ts'
import { creek, trucks, fleet } from './valley.ts'

export function fleetModels(MeshType: new () => Mesh) {
  // Only cut the doors on the shell used during a visit. The traveller
  // replaces the baked driver until reboarding. Bus passengers use the
  // folding door while the driver stays at the wheel.
  const road = (length: number, color: number, logs = false) => {
    const bake = (
      body: Mesh,
      gear: ReturnType<typeof runningGear>,
    ): ReturnType<typeof vehicle> | 'timber' => {
      if (!logs) return vehicle(body, length, color, gear)
      timber(body, gear)
      return 'timber' as const
    }
    const gear = runningGear(MeshType)
    const closed = new MeshType(),
      distant = new MeshType(),
      stopped = new MeshType()
    const kind = bake(closed, gear)
    bake(distant, runningGear(MeshType, 'far'))
    if (kind === 'bus') stopped.data = closed.data
    else bake(stopped, runningGear(MeshType, 'empty'))
    const access = mobileDoors(MeshType, stopped, kind, length)
    // Bus passengers board on the right. Other traffic uses the
    // forward left cab door, independent of rear doors and shutters.
    const door = kind === 'bus'
      ? 0
      : access.leaves.findIndex((leaf) => leaf.face === 'left' && leaf.end > 0 && leaf.motion === 'hinge')
    return { ...access, door, stopped: access.closed, closed, gear, distant, color }
  }
  // Bake the stationary shells into their terrain cells. Only the leaves
  // use the actor stream, with the same placement as the fixed body.
  const parked: { x: number; y: number; paint?: number; model: DoorModel; place: (p: Point) => Point }[] = []
  for (const [x, y] of trucks) {
    const m = new MeshType()
    utility(m, x)
    parked.push({
      x,
      y,
      paint: utilityPaint(x),
      model: fitDoors(MeshType, m, x === -94 ? 'clinic' : 'utility'),
      place: ([a, b, h]) => [x + a, y + b, h + 0.01],
    })
  }
  for (const { x, y, length, color } of fleet) {
    // Main Street cars straddle the pavement and the lower apron.
    const body = new MeshType()
    const kind = vehicle(body, length, color)
    const kerb = y === 113.25 || y === 113
    parked.push({
      x,
      y,
      paint: color,
      model: fitDoors(MeshType, body, kind, length),
      place: ([a, b, h]) => [x + a, y + b, h + (kerb ? 0.064 + 0.064 * b : 0.007)],
    })
  }
  const ferry = new MeshType()
  riverFerry(ferry)
  const dock = creek(628)
  parked.push({
    x: 628,
    y: dock,
    model: fitDoors(MeshType, ferry, 'ferry'),
    place: ([a, b, h]) => [628 + a, dock + b, h],
  })
  const pickupBody = new MeshType(),
    pickupGear = runningGear(MeshType)
  utility(pickupBody, 'player', pickupGear)
  const hollow = new MeshType()
  utility(hollow, 'player', runningGear(MeshType), true)
  const farPickup = new MeshType()
  utility(farPickup, 'player', runningGear(MeshType, 'far'))
  const models = {
    pickup: {
      ...fitDoors(MeshType, hollow, 'driver'),
      ...pickupCab(MeshType),
      closed: pickupBody,
      distant: farPickup,
      gear: pickupGear,
    },
    parked,
    cows: cattleModels(MeshType),
    bus: road(9, 0xe59a22),
    ambulance: road(5.8, 0x268476),
    car: road(4, wagonPaint),
    sedan: road(4, 0x458499),
    wagons: [road(4, 0x557f75), road(4, 0xf0d49d)],
    saloons: [road(4, 0xc48b38), road(4, 0x3c6865)],
    timber: road(7, 0xc74421, true),
    launch: new MeshType(),
    gull: new MeshType(),
    hawk: new MeshType(),
  }
  dinghy(models.launch, true)
  for (const bird of [models.gull, models.hawk]) {
    const hawk = bird === models.hawk
    const color = hawk ? 0x6b4227 : 0xfffce9
    form(
      bird,
      [
        [-0.292, 0, 0.018, 0.035, 0.039],
        [-0.056, 0, 0, 0.091, 0.097],
        [0.127, 0, 0.005, 0.087, 0.092],
        [0.236, 0, 0.068, 0.065, 0.067],
        [0.312, 0, 0.069, 0.041, 0.043],
        [0.41, 0, 0.044, 0.006, 0.007],
      ],
      [color, color, color, hawk ? 0xc7975b : color, 0xff9d14],
      5,
      true,
    )
    bird.quad(
      [-0.151, -0.046, 0.02],
      [-0.151, 0.046, 0.02],
      [-0.417, 0.138, 0.056],
      [-0.417, -0.138, 0.056],
      color,
    )
  }
  return models
}
function wake(m: Mesh, time: number) {
  m.material = 0
  for (const s of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const p = (i / 14 + time * 0.79) % 1
      const q = Math.min(1, p + 0.059)
      const edge = (t: number) => s * (0.79 + 1.35 * t + 1.12 * t * t)
      const x = 0.8 - p * 8,
        end = 0.8 - q * 8
      const width = s * (0.24 + 0.05 * Math.sin(i * 31)) * (1 - p)
      m.quad(
        [x, edge(p), 0.048],
        [end, edge(q), 0.04],
        [end, edge(q) + width * 0.52, 0.047],
        [x, edge(p) + width, 0.054],
        i % 3 ? 0xc9e3d4 : 0x91beba,
      )
    }
  }
  for (let i = 0; i < 11; i++) {
    const p = (i / 11 + time * 1.4) % 1
    const x = -2.2 - p * 4,
      y = Math.cos(16 * i) * (0.2 + p * 0.3)
    const w = 0.216 * (1 - p)
    m.quad(
      [x + 0.48, y, 0.048],
      [x - 0.24, y + w, 0.047],
      [x - 0.491, y, 0.046],
      [x - 0.11, y - w, 0.048],
      0xd9e8d5,
    )
  }
}

// White river birds bank over feeding stretches, flapping in short bursts
// separated by glides. The group climbs and spreads ahead of a low pass.
function flock(
  m: Mesh,
  models: ReturnType<typeof fleetModels>,
  view: View,
  group: Flight['wildlife']['flocks'][number],
) {
  m.material = 0
  const { hawk, birds } = group
  for (const bird of birds) {
    const { x: u, y: v, z: height, yaw, bank, pitch, beat, phase } = bird
    const density = m.pixelsPerMetre * localScale(view, u, v, height)
    const scale = Math.max(hawk ? 1.43 : 0.92, 1.94 / density)
    if (!inFrame(view, u, v, height, 2 + scale)) continue
    const a = Math.cos(yaw),
      b = Math.sin(yaw)
    const roll = Math.sin(bank),
      level = Math.cos(bank),
      climb = Math.sin(pitch),
      flat = Math.cos(pitch)
    m.transform = ([l, r, h]) => {
      const side = r * level - h * roll,
        up = h * level + r * roll
      const forward = l * flat - up * climb
      return [
        u + (forward * a - side * b) * scale,
        v + (forward * b + side * a) * scale,
        height + (l * climb + up * flat) * scale,
      ]
    }
    // A thick breast joins the two wings even on an edge-on bank.
    if (density < 4) m.box(-0.305, -0.146, -0.113, 0.61, 0.292, 0.244, hawk ? 0x6b4227 : 0xfffce9)
    else m.stamp(hawk ? models.hawk : models.gull)
    const effort = Math.max(bird.effort, Math.cos(phase * 3) * (hawk ? 0.46 : 1))
    // The wrist leads the primaries on the upstroke. Shorten the projected
    // span as each bone rises so the wings fold rather than stretch.
    const arm = 0.218 + Math.sin(beat) * 0.64 * effort
    const hand = (hawk ? 0.04 : -0.15) + Math.sin(beat - 0.75) * 0.894 * effort
    const elbow = 0.421 * Math.cos(arm),
      rise = 0.421 * Math.sin(arm)
    const reach = 0.463 * Math.cos(hand),
      drop = 0.463 * Math.sin(hand)
    const color = hawk ? 0x774728 : 0xfff9ea
    const tips = hawk ? 0x372923 : 0x48535b
    for (const side of [-1, 1]) {
      const p = (x: number, t: number): Point => [x, side * (elbow + reach * t), rise + drop * t + x * 0.14]
      const wrist = p(0.165, 0),
        aft = p(hawk ? -0.22 : -0.119, 0)
      const outer = p(hawk ? 0.121 : 0.039, 0.59),
        inner = p(-0.174, 0.59)
      m.quad([0.121, side * 0.036, 0.028], wrist, aft, [-0.201, side * 0.036, 0], color)
      m.quad(wrist, outer, inner, aft, hawk ? 0x563222 : 0xe6e9df)
      m.quad(outer, p(hawk ? 0.072 : -0.146, 1), p(hawk ? -0.199 : -0.217, 0.92), inner, tips)
    }
  }
}
export function movement(m: LiveMesh, f: Flight, v: View, models: ReturnType<typeof fleetModels>) {
  const density = m.pixelsPerMetre
  const d = f.truck
  if (inFrame(v, d.x, d.y, d.z, 6)) {
    m.truckStart = m.length
    const truck = models.pickup
    const user = cabVisit(f)
    m.transform = roadFrame(d).place
    m.pixelsPerMetre = density * localScale(v, d.x, d.y, d.z)
    distantPaint(m, utilityPaint('player'))
    drawGear(m, truck.gear, d, v.zoom)
    const gate = tailgateOpen(f.kit)
    const driving = f.pilot.mode === 'driving'
    if (gate || user || driving || (Math.hypot(d.x - f.pilot.x, d.y - f.pilot.y) < 28 && f.pilot.focus)) {
      m.stamp(truck.interior)
      if (user || driving) drawDriver(m, truck, d, user)
      m.stamp(truck.body)
      drawDoors(m, truck, gate || user?.open || 0, gate ? 2 : d.side > 0 ? 0 : 1)
    } else m.stamp(v.zoom < 16 ? truck.distant : truck.closed)
    m.truckEnd = m.length
  }
  for (let i = 0; i < models.parked.length; i++) {
    const { x, y, model, place, paint } = models.parked[i]
    const car = f.parking.mask & (1 << i) ? f.parking.cars[i] : undefined
    if (!inFrame(v, car?.x ?? x, car?.y ?? y, car?.z ?? 0, 8)) continue
    if (car) {
      m.transform = roadFrame(car).place
      m.stamp(model.body)
    } else m.transform = place
    m.pixelsPerMetre = density * localScale(v, car?.x ?? x, car?.y ?? y, car?.z ?? 0)
    if (paint !== undefined) distantPaint(m, paint)
    const clock = f.time + (i === 0 ? 0 : Math.abs(x * 2.23 + y * 7.9) % 39)
    // Only the occupant's entrance moves. Work an equipment locker on
    // alternate trips, after getting out and walking over to it.
    const kerb = y === 113 || y === 113.25
    const trip = Math.floor(clock / 39)
    const side = !kerb && trip % 4 >= 2 && model.leaves.some((l) => l.face === 'left') ? 'left' : 'right'
    const rear = model.leaves.findIndex((l) => l.motion === 'reverse' && l.face === 'rear')
    const locker =
      trip % 2
        ? model.leaves.findIndex(
            (l) => l.motion === 'drop' || l.motion === 'lift' || (l.motion === 'shutter' && l.face === side),
          )
        : -1
    const first = model.leaves.findIndex((l) => l.face === side)
    const index =
      rear >= 0 && trip % 2 === 0
        ? rear
        : first < 0
          ? 0
          : trip % 2 && model.leaves[first + 1]?.face === side && model.leaves[first].motion === 'hinge'
            ? first + 1
            : first
    const { user, open } = locker >= 0 ? equipmentVisit(clock % 39) : { user: visit(clock % 39), open: 0 }
    drawDoors(m, model, user?.open ?? 0, index, locker, open)
    if (user) {
      if (car)
        m.transform = ([a, b, h]) => [car.x + a * car.c - b * car.s, car.y + a * car.s + b * car.c, car.z + h]
      else if (kerb) m.transform = ([a, b, h]) => [x + a, y + b, h + 0.128]
      if (locker >= 0) drawEquipmentUser(m, f, model, index, locker, user, i + 1, open)
      else drawVisit(m, f, model, index, user, i + 1, x === 628 ? 0.118 : 0)
    }
  }
  for (let i = 0; i < f.traffic.length; i++) {
    const car = f.traffic[i]
    const { x, y, z, c, s, kind } = car
    if (!inFrame(v, x, y, z, 10)) continue
    const scale = localScale(v, x, y, z)
    m.pixelsPerMetre = density * scale
    const boat = kind === 'launch'
    const bob = boat ? 0.04 * Math.sin(f.time * 5) : 0
    if (boat) {
      const pitch = 0.018 * Math.sin(f.time * 3.72) + 0.024 * car.pace
      m.transform = ([l, r, t]) => [x + c * l - s * r, y + s * l + c * r, z + t + l * pitch + r * bob + bob]
    } else m.transform = roadFrame(car).place
    if (kind === 'launch') {
      distantPaint(m, 0xffbb31)
      m.stamp(models.launch)
    } else {
      // Stable paint variants for the same vehicle over every circuit.
      const variant = (i + Math.floor(i / 4)) % 3
      const model =
        variant === 0
          ? models[kind]
          : kind === 'car'
            ? models.wagons[variant - 1]
            : kind === 'sedan'
              ? models.saloons[variant - 1]
              : models[kind]
      distantPaint(m, model.color)
      drawGear(m, model.gear, car, v.zoom * scale, f.time)
      const person = visit(car.waiting - trafficWait)
      const index = model.door
      if (!person?.open)
        m.stamp(v.zoom * scale < 16 ? model.distant : person?.progress ? model.stopped : model.closed)
      else {
        m.stamp(model.body)
        drawDoors(m, model, person.open, index)
      }
      if (person) drawVisit(m, f, model, index, person, 32 + i)
    }
    if (boat && car.pace > 0.15) {
      m.transform = ([l, r, t]) => [x + c * l - s * r, y + s * l + c * r, z + t]
      wake(m, f.time)
    }
    if (kind === 'ambulance') {
      const flash = Math.sin(f.time * 13) > 0
      m.box(1.4, -0.63, 2.6, 0.28, 0.42, 0.05, flash ? 0xc4faff : 0x286fc3)
      m.box(1.4, 0.21, 2.6, 0.28, 0.42, 0.05, flash ? 0xba3317 : 0xffebd2)
    }
  }
  m.pixelsPerMetre = density
  drawCattle(m, f, v, models.cows)
  for (const group of f.wildlife.flocks) flock(m, models, v, group)
}
