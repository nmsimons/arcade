import test from 'node:test'
import assert from 'node:assert/strict'
import { createPlayer, NEUTRAL_INPUT } from '../src/games/jumping/model.ts'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { busBody } from '../src/games/jumping/goal.ts'
import { createBusDeparture, createBusEnding, busEndingCamera, busEndingFrame, advanceBusEnding, boardingDoor, BUS_CABIN, BUS_ENDING_SECONDS, BUS_REAR_PIVOT_Y, BUS_REAR_WHEEL_BOTTOM_Y, BUS_DEPARTURE_START_SECONDS } from '../src/games/jumping/busEnding.ts'
import { GOAL_EXIT_SECONDS } from '../src/games/jumping/goal.ts'
import { presentedAthletePose } from '../src/games/jumping/athletePose.ts'
import { busPassengerPose, rearSeatedPose, rearStandingPose } from '../src/games/jumping/poses/passengerPose.ts'
import { FOREARM, SHIN, THIGH, UPPER_ARM } from '../src/games/jumping/athleteRig.ts'
import { parseLevel, levelProblems } from '../src/games/jumping/level.ts'
import { setFinish } from '../src/games/jumping/editor.ts'
import { readLevelAsset } from './helpers/jumping-fixtures.mjs'

const scene = () => createBusEnding(1200, 700, createPlayer({ x: 1224, y: 700 }), { x: 0, y: 0, zoom: 1 })
const busLevel = () => {
  const level = readLevelAsset('walk-off.json')
  level.goal = { kind: 'bus', x: 1080, y: 400 }
  return level
}

test('a bus is an untimed goal with a supported, clear walk-in entrance', () => {
  const level = busLevel()
  assert.deepEqual(parseLevel(JSON.parse(JSON.stringify(level))), level)
  assert.deepEqual(levelProblems(level), [])
  for (const patch of [{ timing: undefined }, { goal: { ...level.goal, flipX: true } }, { goal: { ...level.goal, id: 'bus', power: 'switched' } }])
    assert.throws(() => parseLevel({ ...level, ...patch }))
  assert.ok(levelProblems({ ...level, platforms: [...level.platforms, { x: 1000, y: 280, w: 180, h: 20 }] }).length)
  const selected = setFinish(readLevelAsset('walk-off.json'), 'bus')
  assert.equal(selected.goal.kind, 'bus'); assert.equal(selected.goal.ending, undefined)
  assert.deepEqual(levelProblems(selected), [])
})

for (const rate of [30, 120]) test(`walking into the bus's side boards and finishes inside the level at ${rate} Hz`, () => {
  // The bus is boarded at its side door by walking into it: no Up, and no door to wait for.
  const run = createRun(busLevel())
  for (let i = 0; i < rate * 7 && !run.finished; i++) stepRun(run, { ...NEUTRAL_INPUT, move: 1 }, 1 / rate)
  assert.equal(run.finished, true); assert.ok(run.exit)
  assert.equal(run.player.x, run.level.goal.x - 34)
  assert.ok(run.player.x < run.level.width, 'boarding finishes before the map boundary')
  assert.equal(run.grade, null)
})

test('the bus is solid: standing or walking on its roof does not board; its departure starts at the real goal with a fixed camera', () => {
  const run = createRun(busLevel()), body = busBody(run.level.goal)
  run.player.x = run.level.goal.x; run.player.y = body.y - 30; run.player.grounded = false
  for (let i = 0; i < 60; i++) stepRun(run, NEUTRAL_INPUT)
  assert.equal(run.player.grounded, true); assert.ok(Math.abs(run.player.y - body.y) < .01, 'the robot lands on the roof')
  for (let i = 0; i < 30; i++) stepRun(run, { ...NEUTRAL_INPUT, move: -1, climb: true })
  assert.equal(run.exit, null); assert.equal(run.finished, false)
  const camera = { x: 700, y: 100, zoom: .8 }, playerBefore = structuredClone(run.player)
  const ending = createBusDeparture(run.level.goal, run.player, camera)
  assert.equal(ending.elapsed, BUS_DEPARTURE_START_SECONDS)
  assert.equal(busEndingFrame(ending).busX, run.level.goal.x)
  assert.equal(busEndingFrame(ending).playerAlpha, 0)
  advanceBusEnding(ending, 3)
  assert.deepEqual(busEndingCamera(ending, 1280, 800), camera)
  assert.deepEqual(run.player, playerBefore)
})

test('the optional bus ending round-trips and only belongs to a walk-off finish', () => {
  const level = readLevelAsset('walk-off.json'); level.goal.ending = 'bus'
  assert.equal(parseLevel(JSON.parse(JSON.stringify(level))).goal.ending, 'bus')
  assert.equal(setFinish(level, 'walk-off').goal.ending, 'bus')
  for (const kind of ['doorway', 'overlook']) assert.equal(setFinish(level, kind).goal.ending, undefined)
  for (const goal of [{ ...level.goal, ending: 'other' }, { ...level.goal, kind: 'overlook' }])
    assert.throws(() => parseLevel({ ...level, goal }))
})

test('the bus starts lowering at wheel contact with the horizon and keeps shrinking', () => {
  const ending = scene(), frame = t => busEndingFrame({ ...ending, elapsed: t })
  assert.equal(frame(3.8).playerX, frame(4.2).playerX)
  assert.equal(frame(0).busX, frame(8.3).busX); assert.equal(frame(0).busVisible, true)
  assert.equal(frame(0).door, 1); assert.equal(frame(5.3).door, 1)
  assert.equal(frame(5.6).playerAlpha, 0)
  assert.equal(frame(6.2).door, 0)
  assert.equal(frame(8.3).busScale, 1, 'hold the full-size rear window before driving away')
  assert.equal(frame(10).busY, frame(8.3).busY)
  assert.ok(frame(10).busScale < frame(8.3).busScale)
  assert.equal(frame(14).cabin.sit, 1, 'the passenger stays seated through the departure')
  assert.equal(frame(14.3).busX, frame(0).busX, 'the bus travels straight away from us')
  let before = 8.3, after = 14.3
  for (let i = 0; i < 40; i++) {
    const mid = (before + after) / 2
    if (frame(mid).beyondHorizon) after = mid; else before = mid
  }
  const contact = frame(after)
  const wheels = contact.busY + (BUS_REAR_WHEEL_BOTTOM_Y - BUS_REAR_PIVOT_Y) * contact.busScale
  assert.ok(Math.abs(wheels - contact.horizonY) < 1e-8, 'the wheel bottoms meet the horizon at the transition')
  assert.ok(Math.abs(contact.busY - frame(8.3).busY) < 1e-8, 'keep the center fixed until contact')
  assert.ok(frame(12.2).busScale < contact.busScale, 'continue shrinking while lowering')
  assert.ok(frame(12.2).busY > contact.busY)
  assert.equal(frame(14).horizonY, ending.ground)
  assert.ok(frame(14).busY + (-166 - BUS_REAR_PIVOT_Y) * frame(14).busScale >= frame(14).horizonY, 'even the roof is hidden before the scene ends')
  assert.equal(frame(BUS_ENDING_SECONDS).busVisible, false); assert.equal(frame(BUS_ENDING_SECONDS).complete, true)
})

test('the cinematic owns its actor and seeking cannot change the finished gameplay player', () => {
  const player = createPlayer({ x: 1224, y: 680 }), before = structuredClone(player)
  const ending = createBusEnding(1200, 700, player, { x: 0, y: 0, zoom: 1 })
  assert.equal(advanceBusEnding(ending, 4), false)
  assert.equal(ending.player.x, 1760); assert.equal(ending.player.y, 700)
  assert.deepEqual(player, before)
  assert.equal(advanceBusEnding(ending, 30), true)
  assert.equal(ending.elapsed, BUS_ENDING_SECONDS)
  assert.equal(advanceBusEnding(ending, 1), true)
})

test('the camera starts at the live view and stays continuous and finite at narrow and wide sizes', () => {
  for (const [width, height] of [[1280, 800], [390, 844], [844, 390]]) {
    const ending = scene()
    assert.deepEqual(busEndingCamera(ending, width, height), ending.camera)
    let before = busEndingCamera(ending, width, height)
    for (let t = 1 / 60; t <= BUS_ENDING_SECONDS; t += 1 / 60) {
      ending.elapsed = t
      const camera = busEndingCamera(ending, width, height)
      assert.ok(Object.values(camera).every(Number.isFinite))
      assert.ok(Math.abs(camera.x - before.x) < 16)
      assert.ok(Math.abs(camera.zoom - before.zoom) < .01)
      if (t >= 4.4 && t <= 5.4) {
        const x = (busEndingFrame(ending).playerX - camera.x) * camera.zoom
        assert.ok(x > 0 && x < width)
      }
      before = camera
    }
  }
})

test('the robot boards out of sight, then walks along the back row, turns its back and sits on one timeline', () => {
  const ending = scene(), frame = t => busEndingFrame({ ...ending, elapsed: t })
  // Boarding under normal controls hands over to the departure with the door where the scene has it.
  assert.equal(boardingDoor(0), 1)
  for (const e of [0, .3, .6, GOAL_EXIT_SECONDS]) assert.equal(boardingDoor(e), frame(BUS_DEPARTURE_START_SECONDS - GOAL_EXIT_SECONDS + e).door)
  assert.equal(boardingDoor(GOAL_EXIT_SECONDS), 0, 'the door has shut when the departure takes over')
  // Nobody is in the window until the door has closed behind the robot; then it appears at the window's left edge.
  assert.equal(frame(BUS_DEPARTURE_START_SECONDS).cabin, null)
  assert.equal(frame(BUS_CABIN.enter).cabin.x, BUS_CABIN.fromX)
  assert.ok(BUS_CABIN.fromX * 1 + 12 * BUS_CABIN.aisle.scale < -57, 'it enters from out of sight beyond the window')
  let x = -Infinity
  for (let t = BUS_CABIN.enter; t <= BUS_CABIN.stop; t += 1 / 60) {
    const cabin = frame(t).cabin
    assert.ok(cabin.x >= x - 1e-9, 'it never steps back'); x = cabin.x
    assert.equal(cabin.sit, 0)
  }
  assert.equal(frame(BUS_CABIN.stop).cabin.x, BUS_CABIN.seatX)
  // It turns before it sits, and is seated, nearer the glass, before the bus pulls away.
  assert.ok(BUS_CABIN.turn[1] > BUS_CABIN.sit[0] && BUS_CABIN.turn[0] < BUS_CABIN.sit[0])
  const seated = frame(8.3).cabin
  assert.equal(seated.turn, 1); assert.equal(seated.sit, 1)
  assert.equal(seated.scale, BUS_CABIN.seat.scale); assert.equal(seated.floor, BUS_CABIN.seat.floor)
  // The passenger's own walk is stepped only while it is moving; seeking matches playing.
  const played = createBusDeparture({ kind: 'bus', x: 1840, y: 700 }, createPlayer({ x: 1806, y: 700 }), { x: 0, y: 0, zoom: 1 })
  const sought = structuredClone(played)
  for (let i = 0; i < 180; i++) advanceBusEnding(played, 1 / 60)
  advanceBusEnding(sought, 3)
  assert.ok(Math.abs(played.elapsed - sought.elapsed) < 1e-9)
  assert.ok(Math.abs(played.passenger.x - sought.passenger.x) < 1e-6)
  assert.equal(played.passenger.x, BUS_CABIN.seatX / BUS_CABIN.aisle.scale)
})

test('the passenger poses keep the rig bone lengths and show the robot back once turned', () => {
  const length = (from, to, depth = 0) => Math.hypot(to[0] - from[0], to[1] - from[1], depth)
  const bones = pose => {
    for (const arm of [pose.frontArm, pose.backArm]) {
      assert.ok(Math.abs(length(arm.root, arm.joint, arm.jointDepth ?? 0) - UPPER_ARM) < 1e-6)
      assert.ok(Math.abs(length(arm.joint, arm.end, (arm.endDepth ?? 0) - (arm.jointDepth ?? 0)) - FOREARM) < 1e-6)
    }
    for (const leg of [pose.frontLeg, pose.backLeg]) {
      assert.ok(Math.abs(length(leg.root, leg.joint, leg.jointDepth ?? 0) - THIGH) < 1e-6)
      assert.ok(Math.abs(length(leg.joint, leg.end, (leg.endDepth ?? 0) - (leg.jointDepth ?? 0)) - SHIN) < 1e-6)
    }
  }
  const walking = presentedAthletePose(createPlayer())
  const standing = rearStandingPose(), sitting = rearSeatedPose()
  for (const pose of [standing, sitting, busPassengerPose(walking, .5, 0), busPassengerPose(walking, 1, .5), busPassengerPose(walking, 1, 1, 1.2, .8)]) bones(pose)
  // The standing rig's own torso, turned: the same hip, shoulder and head heights as the side-on standing robot.
  for (const key of ['hip', 'shoulder', 'head']) assert.ok(Math.abs(standing[key][1] - walking[key][1]) < 1.2, key)
  assert.equal(standing.backView, 1); assert.equal(sitting.backView, 1)
  assert.equal(busPassengerPose(walking, 0, 0).backView, 0)
  // Seated, the hips drop to the seat while the torso keeps its length; the arms hang either side of the back.
  assert.ok(sitting.hip[1] > standing.hip[1] + 12)
  assert.ok(Math.abs((sitting.hip[1] - sitting.head[1]) - (standing.hip[1] - standing.head[1])) < 1e-9)
  assert.ok(sitting.frontArm.root[0] < sitting.shoulder[0] && sitting.backArm.root[0] > sitting.shoulder[0])
})

test('Exit II paves its stop: a road bed below the kerb, and no ground cover on the paving', async () => {
  const { readBuiltinLevel } = await import('./helpers/jumping-builtin-levels.mjs')
  const { busRoadDrop, pavedSpan, BUS_ROAD } = await import('../src/games/jumping/busRoad.ts')
  const { groundCoverRoots } = await import('../src/games/jumping/terrainGroundCover.ts')
  const level = parseLevel(readBuiltinLevel('b42dcd81-427a-4c2b-9c9b-a231874bef5b'))
  assert.equal(busRoadDrop(level.goal, level.platforms), BUS_ROAD.drop)
  assert.ok(level.width >= level.goal.x + BUS_ROAD.right, 'the road runs out to its far side inside the level')
  const paved = pavedSpan(level.goal)
  for (const row of [0, 1, 4]) {
    const roots = groundCoverRoots(level, row)
    assert.ok(!roots.some(r => r.x > paved.x0 && r.x < paved.x1), `row ${row} grows nothing on the paving`)
    assert.ok(roots.some(r => r.x > paved.x1 && r.x < level.width), `row ${row} still grows on the verge`)
  }
  // A stop on flat ground lays its road flush.
  assert.equal(busRoadDrop(busLevel().goal, busLevel().platforms), 0)
})

test("the distance painted behind the stop starts where the stop's ground ends, so no hill shows past a cliff", async () => {
  const { readBuiltinLevel } = await import('./helpers/jumping-builtin-levels.mjs')
  const { stopGroundLeft, BUS_ROAD } = await import('../src/games/jumping/busRoad.ts')
  const { groundAt } = await import('../src/games/jumping/terrain.ts')
  const level = parseLevel(readBuiltinLevel('b42dcd81-427a-4c2b-9c9b-a231874bef5b'))
  const left = stopGroundLeft(level.goal, level.platforms)
  // Exit II's stop ground ends at its cliff's top corner, short of the reach the painting would otherwise take.
  assert.ok(Math.abs(left - 19695) <= .25, `Exit II's ground ends at its cliff, not at ${left}`)
  assert.ok(groundAt(level.platforms, left + 1, level.goal.y, .5), 'ground just right of the start')
  assert.ok(!groundAt(level.platforms, left - 1, level.goal.y, .5), 'no ground at the stop height just left of it')
  // Ground running on past the reach keeps the full reach; a road bed under the bus does not end it.
  const flat = busLevel()
  const wide = { ...flat, platforms: [{ x: -2000, y: flat.goal.y, w: 6000, h: 200 }] }
  assert.equal(stopGroundLeft(wide.goal, wide.platforms), wide.goal.x - 1200)
  assert.ok(stopGroundLeft(level.goal, level.platforms) < level.goal.x + BUS_ROAD.kerb)
})

test('the departing bus hands over at the far edge without a jump, climbs steadily, and goes over the crest', async () => {
  const { busRoute, hillTop, BUS_RIDE_START } = await import('../src/games/jumping/busRoad.ts')
  const goal = { x: 20680, y: 2320 }, drop = 10
  assert.deepEqual(busRoute(goal, 0, drop), { at: 'room', depth: 0, scale: 1 })
  let last, handed = false, crest = false, gone = false, lastRise = 0
  for (let t = BUS_RIDE_START; t < BUS_RIDE_START + 7; t += 1 / 60) {
    const r = busRoute(goal, t, drop)
    if (r.at === 'gone') { gone = true; continue }
    assert.ok(!gone, 'once gone it stays gone')
    if (last) assert.ok(r.scale <= last.scale + 1e-9 && last.scale - r.scale < .03, 'it gets smaller smoothly')
    if (r.at === 'far') {
      if (last?.at === 'room') {
        handed = true
        assert.ok(Math.abs(r.y - (goal.y + drop)) < 1.5 && Math.abs(r.x - goal.x) < 1.5, 'it leaves the room where the solid was')
      }
      if (last?.at === 'far') {
        const rise = last.y - r.y
        assert.ok(rise >= -1e-9 && rise < 2, `it climbs steadily (${rise.toFixed(2)} a frame)`)
        if (r.sink === 0 && lastRise > 0) assert.ok(rise < lastRise * 4 + .2, 'no lurch up the road')
        lastRise = rise
      }
      if (r.sink > 0) { crest = true; assert.ok(Math.abs(r.y - hillTop(goal, r.x)) < 2, 'it goes over at the crest') }
    }
    last = r
  }
  assert.ok(handed && crest && gone)
})

test('under the bus: tyres near black in its shadow, daylight through under the body, and nothing behind shows', async () => {
  const { BUS_STANDING, BUS_UNDER, BUS_WHEELS, busUnderDepth, treadBands, tyreRadius } = await import('../src/games/jumping/busEndingRender.ts')
  const { BUS_LENGTH } = await import('../src/games/jumping/world3d/bus3d.ts')
  const { CUT_Z } = await import('../src/games/jumping/world3d/space.ts')
  // The screen under the body runs from the road to the body without a gap.
  let reach = 0
  for (const band of BUS_UNDER) { assert.ok(Math.abs(band.up0 - reach) < 1e-9, `no gap at ${reach}`); reach = band.up1 }
  assert.equal(reach, 1)
  for (const drop of [0, 10]) {
    const gap = BUS_STANDING.clearance + drop, r = tyreRadius(gap), depth = busUnderDepth(gap, BUS_LENGTH)
    // It stands behind the back tyres' tread, and in front of the play plane, so the robot's legs boarding stay hidden.
    assert.ok(depth > BUS_LENGTH * BUS_WHEELS[0].along + r, 'behind the back tyres')
    assert.ok(CUT_Z + depth < 0, 'in front of the play plane')
    // The tread climbs from the road to the body in unbroken bands, its shoulders rounded only where it meets the road.
    // A faint sheen between its footprint and its top, both darker, so it reads round.
    const bands = treadBands(gap)
    assert.equal(bands[0].up0, 0)
    assert.ok(Math.abs(bands.at(-1).up1 - gap) < 1e-9, 'up to the body')
    const light = c => parseInt(c.slice(1, 3), 16) + parseInt(c.slice(3, 5), 16) + parseInt(c.slice(5, 7), 16)
    for (let i = 1; i < bands.length; i++) {
      assert.ok(Math.abs(bands[i].up0 - bands[i - 1].up1) < 1e-9)
      assert.ok(bands[i].inset <= bands[i - 1].inset)
    }
    assert.ok(bands[0].inset > 1 && bands.at(-1).inset === 0)
    const levels = bands.map(b => light(b.color)), peak = Math.max(...levels)
    assert.ok(levels[0] < peak && levels.at(-1) < peak && levels.indexOf(peak) > 0 && levels.indexOf(peak) < levels.length - 1)
    // Under the body: the road's shadow at the foot and the body's dark along the top, daylight seen through between,
    // and the tyres darker than that daylight even at their sheen, so they stand out against it.
    const under = BUS_UNDER.map(b => light(b.color)), day = Math.max(...under)
    assert.ok(under[0] < day && under.at(-1) < day && under.indexOf(day) > 0 && under.indexOf(day) < under.length - 1)
    assert.ok(peak < day / 2, 'tyres near black against the daylight')
  }
  // The back tyres are dual, two to a side with a gap between, each pair about a quarter of the body's width (thinner
  // read as stilts); the shadow's darker core under each pair runs 3 past it either side.
  const { BUS_CONTACT } = await import('../src/games/jumping/busEndingRender.ts')
  assert.equal(BUS_WHEELS[0].x.length, 4)
  for (const side of [0, 1]) {
    const [a, b] = [BUS_WHEELS[0].x[side * 2][0], BUS_WHEELS[0].x[side * 2 + 1][1]]
    assert.ok((b - a) / (2 * BUS_STANDING.half) > .2, 'a pair is about a quarter of the width')
    assert.deepEqual([...BUS_CONTACT[side]], [a - 3, b + 3])
  }
})

test("the bus level's camera stops short of its right edge, so the room's back shows nothing past it", async () => {
  const { readBuiltinLevel } = await import('./helpers/jumping-builtin-levels.mjs')
  const { gameCamera } = await import('../src/games/jumping/camera.ts')
  const level = parseLevel(readBuiltinLevel('b42dcd81-427a-4c2b-9c9b-a231874bef5b'))
  for (const [width, height] of [[1600, 900], [2560, 1080], [1280, 800]]) {
    const player = createPlayer({ x: level.goal.x - 34, y: level.goal.y })
    const view = gameCamera(width, height, player, level, true, 400)
    const half = width / view.zoom / 2
    // The 3D room's back is about 1.3% wider than the play plane about the view's middle.
    assert.ok(view.x + half + half * 1.015 <= level.width + 1e-6, `${width}x${height} shows past the edge`)
  }
})

test("the centre line's dashes read as lines and meet the painted road's in step at the ground's far edge", async () => {
  const { CENTRE_DASH } = await import('../src/games/jumping/busRoad.ts')
  const { CUT_Z, WALL_Z } = await import('../src/games/jumping/world3d/space.ts')
  const { length, period, start, width } = CENTRE_DASH
  // The room's depth shows as about 15 units of ground on screen (docs/jumping-bus-ending.md): there a dash is at least
  // twice as long as it is wide, and longer than its gap, so it reads as a line, not a tile or a dot.
  const onScreen = length * 15 / (WALL_Z - CUT_Z)
  assert.ok(onScreen >= 2 * width, `a dash ${onScreen.toFixed(1)} long on screen, ${width} wide`)
  assert.ok(length > period - length)
  let last
  for (let z = CUT_Z + start; z < WALL_Z; z += period) last = Math.min(WALL_Z, z + length)
  // The room's last gap and the painted road's first, half a gap each, make one gap.
  assert.ok(Math.abs((WALL_Z - last) - (period - length) / 2) < 1e-9)
})

test('the painted road carries on the room road at the seam on its slope, easing to a steady offset with no kink', async () => {
  const { roadShift } = await import('../src/games/jumping/busRoad.ts')
  const base = 500
  for (const lean of [-.6, .45, 0]) {
    assert.equal(roadShift(lean, base, base) + 0, 0)
    assert.equal(roadShift(lean, base, base + 20) + 0, 0, 'nothing moves below its foot')
    const slope = up => (roadShift(lean, base, base - up - .01) - roadShift(lean, base, base - up)) / .01
    assert.ok(Math.abs(slope(0) + lean) < .01, "it leaves the seam on the room road's slope")
    if (!lean) continue
    // The slope eases steadily over the first few dashes and never turns back, so the line, in the road's middle, has
    // no knee; up the hill the road runs straight, a few units aside.
    let last = 1
    for (let up = 0; up <= 200; up += 2) { const now = slope(up) / -lean; assert.ok(now <= last + 1e-9 && now >= 0, `eases at ${up}`); last = now }
    assert.ok(slope(15) / -lean > .4 && slope(45) / -lean < .15, 'eased over about three dashes')
    assert.ok(Math.abs(roadShift(lean, base, base - 200)) < Math.abs(lean) * 20, 'a few units aside at most')
  }
})

test('the painted bus turns with the painted road: the room\'s heading at the hand-over, the road\'s two lengths on', async () => {
  const { busHeading, busRoute } = await import('../src/games/jumping/busRoad.ts')
  const { facesUs } = await import('../src/games/jumping/busEndingRender.ts')
  const goal = { x: 1000, y: 500 }, length = 142
  // Its first frame on the painted road, at 120 frames a second.
  let first
  for (let t = 0; t < 60 && !first; t += 1 / 120) { const r = busRoute(goal, t, 10); if (r.at === 'far') first = r }
  assert.ok(first, 'the bus reaches the painted road')
  assert.ok(busHeading(goal, first.travel, 10, .4, length).follow < .01, 'no turn where it hands over from its solid')
  const on = busHeading(goal, first.travel + .6, 10, .4, length)
  assert.equal(on.follow, 1)
  const [bx, by] = on.path(0), [fx, fy] = on.path(1)
  assert.ok(fy < by, 'its front is up the road from its back')
  assert.ok(fx > bx, 'in the near lane, it heads in toward the narrowing road\'s middle')
  const crest = busHeading(goal, 5.2, 10, .4, length)
  assert.ok(Math.abs(crest.path(1)[1] - crest.path(.5)[1]) < 1e-9, 'its front goes no further than the crest')
  // Faces swept back from its outline (clockwise on screen) show only where they turn toward us.
  assert.equal(facesUs([[0, 0], [10, 0], [10, -5], [0, -5]]), true, 'the roof, its front higher')
  assert.equal(facesUs([[0, 0], [10, 0], [10, 5], [0, 5]]), false, 'the roof, its front lower')
})

test('ground cover is bare on the stop\'s actual paving only: elevated tops and legacy spans, flush and recessed roads, every row', async () => {
  const { BUS_ROAD, busRoadDrop } = await import('../src/games/jumping/busRoad.ts')
  const { groundCoverRoots } = await import('../src/games/jumping/terrainGroundCover.ts')
  const goal = { kind: 'bus', x: 1000, y: 400 }, kerb = goal.x + BUS_ROAD.kerb
  const x0 = goal.x + BUS_ROAD.sidewalk, x1 = goal.x + BUS_ROAD.right
  // Elevated tops over the sidewalk and over the road, clear of the boarding space.
  const ledges = [{ x: 760, y: 200, w: 144, h: 20 }, { x: 1100, y: 250, w: 144, h: 20 }]
  for (const drop of [0, BUS_ROAD.drop]) for (const legacy of [false, true]) {
    const cover = legacy ? {} : { groundCover: 'grass' }
    const ground = drop
      ? [{ x: 0, y: 400, w: kerb, h: 400, material: 'earth', ...cover }, { x: kerb, y: 400 + drop, w: 1600 - kerb, h: 400 - drop, material: 'earth', ...cover }]
      : [{ x: 0, y: 400, w: 1600, h: 400, material: 'earth', ...cover }]
    const platforms = [...ground, ...ledges.map(l => ({ ...l, ...cover }))]
    // Legacy spans are at most 600 wide: the ground's in pieces.
    const spans = [...ground.flatMap(p => Array.from({ length: Math.ceil(p.w / 400) }, (_, i) => ({ x: p.x + i * 400, y: p.y, w: Math.min(400, p.w - i * 400) }))),
      ...ledges.map(l => ({ x: l.x, y: l.y, w: l.w }))]
    const level = {
      ...readLevelAsset('walk-off.json'), width: 1600, goal, platforms,
      environment: { kind: 'landscape', horizon: 500, walls: [], ...(legacy ? { groundCover: spans } : {}) },
    }
    const label = `${drop ? 'recessed' : 'flush'} road, ${legacy ? 'legacy spans' : 'per-platform cover'}`
    assert.deepEqual(levelProblems(level), [], label)
    assert.equal(busRoadDrop(goal, platforms), drop, label)
    // The same ground without a stop, to compare with.
    const bare = { ...level, goal: { kind: 'walk-off', x: 1600, y: 400 + drop } }
    for (let row = 0; row <= 4; row++) {
      const roots = groundCoverRoots(level, row), without = groundCoverRoots(bare, row), at = `${label}, row ${row}`
      assert.ok(roots.length && roots.every(r => r.legacy === (legacy || undefined)), `${at}: roots of the kind under test`)
      const paved = r => (r.x > x0 - 6 && r.x <= kerb && Math.abs(r.y - goal.y) < .5) || (r.x >= kerb && r.x < x1 + 6 && Math.abs(r.y - goal.y - drop) < .5)
      assert.deepEqual(roots.filter(paved), [], `${at}: nothing grows on the sidewalk or the road`)
      assert.ok(without.some(paved), `${at}: the same ground grows there without the stop`)
      // Everything off the paving grows as it would without the stop: the elevated tops and the ground beyond it.
      const key = r => `${r.x.toFixed(3)},${r.y}`
      assert.deepEqual(roots.map(key), without.filter(r => !paved(r)).map(key), `${at}: off the paving, cover is unchanged`)
      for (const ledge of ledges) assert.ok(roots.some(r => r.y === ledge.y && r.x >= ledge.x && r.x <= ledge.x + ledge.w), `${at}: the ledge at ${ledge.x} keeps its cover`)
    }
  }
})

// docs/jumping-3d-stabilization.md, item 6: a bus stop before a landscape leaves completely in 3D. Without a landscape
// nothing carries the bus on past the room's far edge. The owner, asked on 14 December 2026: "The bus works in its
// current context. It is fine." Every bus stop there is stands before a landscape (Exit II), so no indoor departure
// is designed and none is planned; the indoor cases stay todo, as a record of what such a level would show.
for (const background of ['landscape', 'interior', 'none']) test(`in 3D the bus leaves completely, ${background === 'none' ? 'with no environment' : `before a${background === 'interior' ? 'n' : ''} ${background}`}`,
  { todo: background === 'landscape' ? undefined : 'no indoor departure is designed, by the owner\'s decision: the bus vanishes at the far edge' }, async () => {
    const { busFarRoute, busPlacement } = await import('../src/games/jumping/world3d/bus3d.ts')
    const { busRoadDrop, BUS_RIDE_START } = await import('../src/games/jumping/busRoad.ts')
    const level = busLevel()
    if (background === 'none') delete level.environment
    else if (background === 'interior') level.environment = { kind: 'interior', walls: [] }
    assert.deepEqual(levelProblems(level), [], 'a valid bus stop')
    // Boarded under normal controls, as the game hands it over (UntitledJumpingGame.tsx).
    const run = createRun(level)
    for (let i = 0; i < 60 * 7 && !run.finished; i++) stepRun(run, { ...NEUTRAL_INPUT, move: 1 })
    assert.ok(run.finished && run.exit)
    const goal = level.goal, drop = busRoadDrop(goal, level.platforms), landscape = level.environment?.kind === 'landscape'
    const ending = createBusDeparture(goal, run.player, { x: 0, y: 0, zoom: 1 })
    let complete = false, last, lastScale = 1, handedAt, goneAt
    const seen = []
    while (!complete) {
      complete = advanceBusEnding(ending, 1 / 60)
      const solid = busPlacement(goal, ending, run.exit.elapsed, drop), far = busFarRoute(goal, ending, drop, landscape)
      const drawn = solid ? 'solid' : far?.at === 'far' ? 'painted' : 'none', t = ending.elapsed.toFixed(3)
      if (drawn !== seen.at(-1)) seen.push(drawn)
      if (drawn !== 'none') {
        const scale = solid ? solid.scale : far.scale
        assert.ok(scale <= lastScale + 1e-9 && lastScale - scale < .03, `no jump in size at ${t}`)
        lastScale = scale
        // The passenger rides in the rear window all the way.
        if (ending.elapsed > BUS_RIDE_START) assert.equal(busEndingFrame(ending).cabin?.sit, 1, `seated at ${t}`)
      }
      if (last === 'solid' && drawn !== 'solid') { handedAt = ending.elapsed; assert.equal(drawn, 'painted', `drawn by neither at ${t}, just after the solid`) }
      if (last !== 'none' && drawn === 'none') goneAt = ending.elapsed
      last = drawn
    }
    assert.deepEqual(seen, ['solid', 'painted', 'none'], 'solid in the room, painted up the road, then gone for good')
    assert.ok(handedAt > BUS_RIDE_START && goneAt > handedAt)
    // Gone while still big enough to read (over the crest), and a moment of empty road before the results screen.
    assert.ok(BUS_ENDING_SECONDS - goneAt >= 1.5, `${(BUS_ENDING_SECONDS - goneAt).toFixed(2)} s of empty road`)
    assert.equal(busEndingFrame(ending).phase, 'On your way')
  })
