import assert from 'node:assert/strict'
import test from 'node:test'
import { createRun as openingRun } from '../src/games/jumping/challenge.ts'
import { framePassages } from '../src/games/jumping/world3d/passages3d.ts'
import { AWAKENING_SECONDS, entranceVisibility } from '../src/games/jumping/goal.ts'
import { WALL_Z, planeScale, project, rounding, snapBodyOrigin } from '../src/games/jumping/world3d/space.ts'
import { BAY_FRONT_Z, POD_FLOOR, SILL_FRONT_Z } from '../src/games/jumping/world3d/bays3d.ts'
import { looseBodies } from '../src/games/jumping/world3d/strips3d.ts'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { pushScenario } from './helpers/jumpingPushScenarios.mjs'
import { createPlayer, NEUTRAL_INPUT } from '../src/games/jumping/model.ts'
import { blankTrial } from '../src/games/jumping/level.ts'
import { presentedAthletePose } from '../src/games/jumping/athletePose.ts'
import { SOCKET_REACH } from '../src/games/jumping/athleteLimits.ts'
import { androidMaterials } from '../src/games/jumping/androidArtwork.ts'
import { repulsorBotPose, REPULSOR_BOT_SIZE } from '../src/games/jumping/repulsorBotRig.ts'
import { wallFrameAngle } from '../src/games/jumping/wallFrame.ts'
import { MeshBuilder, MESH_WORDS } from '../src/games/jumping/world3d/meshes.ts'
import { ballSolid } from '../src/games/jumping/world3d/props3d.ts'
import { androidSolid, heelContacts } from '../src/games/jumping/world3d/android3d.ts'
import { shovebotSolid, looseSleeve } from '../src/games/jumping/world3d/equipment3d.ts'
import { CLIMBER_Z, LADDER_Z, PASSAGE_FRONT } from '../src/games/jumping/world3d/ladders3d.ts'

test('the drawn body lands on the nearest art pixel at play, ladder and doorway depths', () => {
  for (const zoom of [.25, .63, 1, 2.5]) {
    const view = { x: 1260.32, y: 322.75, width: 641, height: 401, zoom }
    const offsets = rounding(view)
    for (const z of [0, CLIMBER_Z, WALL_Z - 14, WALL_Z]) {
      const x = 1474.63, y = 450.24
      const shown = snapBodyOrigin(view, offsets, x, y, z)
      const pixel = project(view, shown.x, shown.y, z)
      for (const [i, axis] of ['x', 'y'].entries()) {
        const projected = pixel[axis] + offsets.play[i] + (offsets.wall[i] - offsets.play[i]) * z / WALL_Z
        assert.ok(Math.abs(projected - Math.round(projected)) < 1e-8)
        assert.ok(Math.abs(shown[axis] - [x, y][i]) * zoom * planeScale(z) <= .501)
      }
    }
  }
})

function vertices(mesh, filter = () => true) {
  const result = [], v = mesh.view
  for (let i = 0; i < v.length; i += MESH_WORDS) {
    if (filter(v[i + 9])) result.push([v[i], v[i + 1], v[i + 2]])
  }
  return result
}
function bounds(points, axis) {
  const values = points.map(p => p[axis])
  return [Math.min(...values), Math.max(...values)]
}
const white = androidMaterials('#686b6e'), red = androidMaterials('#b66d65')

// A circular profile can touch in 2D while the mesh misses in depth. A
// point inside this convex ball must be inside every triangle's plane.
function ballPlanes(ball) {
  const mesh = new MeshBuilder()
  ballSolid(mesh, ball, 1)
  const points = vertices(mesh), planes = []
  for (let i = 0; i < points.length; i += 3) {
    const origin = points[i], [x, y, z] = origin
    const [a, b, c] = points[i + 1].map((v, k) => v - origin[k])
    const [d, e, f] = points[i + 2].map((v, k) => v - origin[k])
    const nx = b * f - c * e, ny = c * d - a * f, nz = a * e - b * d
    const side = Math.sign(nx * (x - ball.x) + ny * (y - ball.y + ball.size / 2) + nz * z)
    const scale = side / Math.hypot(nx, ny, nz)
    planes.push(([u, v, w]) => scale * (nx * (u - x) + ny * (v - y) + nz * (w - z)))
  }
  return planes
}

test('standing and crouched pushes brace both arms and seat both mitts on boxes and balls', () => {
  for (const facing of [-1, 1]) for (const [kind, size] of [['box', 80], ['ball', 30], ['ball', 68]]) {
    const run = pushScenario({ kind, size }, facing), p = run.player
    for (let tick = 1; tick <= 300; tick++) {
      stepRun(run, { ...NEUTRAL_INPUT, move: facing, crouch: tick > 120 && tick <= 240 })
      if (![100, 136, 180, 250, 300].includes(tick)) continue
      const pose = presentedAthletePose(p), prop = run.props[0], context = `${kind} facing ${facing} at ${tick}`
      assert.equal(p.pushing?.amount, 1, context)
      if (kind === 'box') {
        const span = Math.hypot(...pose.shoulder.map((v, i) => v - pose.hip[i]))
        assert.ok(span <= 17.36, `${context} trunk ${span}`)
      }
      if (size === 30) assert.ok(Math.abs(pose.frontArm.hand[1] - pose.backArm.hand[1]) < .01, context)
      const planes = kind === 'ball' ? ballPlanes(prop) : [([x]) => (prop.x - x) * facing - size / 2]
      for (const zoom of [1, 4]) {
        const mesh = new MeshBuilder()
        const { occ } = androidSolid(mesh, p, pose, white, 0, 0, false, undefined, zoom)
        for (const group of [-110, -108]) {
          // The two plate axes in the lighting data follow the rendered bones.
          // A nearly straight arm has both axes pointing in the same direction.
          const offset = (-group - 101) * 8
          const axis = i => [0, 1, 2].map(k => occ[i + 4 + k] - occ[i + k])
          const upper = axis(offset), lower = axis(offset + 8)
          const alignment = upper.reduce((sum, v, k) => sum + v * lower[k], 0) / (Math.hypot(...upper) * Math.hypot(...lower))
          const socket = Math.hypot(occ[offset] - p.x - facing * pose.shoulder[0], occ[offset + 1] - p.y - pose.shoulder[1])
          assert.ok(socket <= SOCKET_REACH + .001, `${context} shoulder ${socket}`)
          assert.ok(alignment > .85, `${context} bent arm ${group} alignment ${alignment}`)
          const points = vertices(mesh, mark => mark === group)
          const gap = Math.min(...points.map(point => Math.max(...planes.map(distance => distance(point)))))
          assert.ok(gap >= -.4 && gap <= (kind === 'ball' ? 0 : .15), `${context} arm ${group} gap ${gap}`)
        }
      }
    }
  }
})

test('both android builds have closed shells around the unchanged solved pose at both camera scales', () => {
  for (const bot of [false, true]) {
    const p = createPlayer({ x: 600, y: 700 })
    if (bot) p.size = REPULSOR_BOT_SIZE
    const pose = bot ? repulsorBotPose(p) : presentedAthletePose(p)
    const snapshot = JSON.stringify({ p, pose })
    for (const zoom of [1, 4]) {
      const mesh = new MeshBuilder()
      const light = androidSolid(mesh, p, pose, bot ? red : white, 0, .65, false, bot || undefined, zoom)
      assert.equal(light.visor, bot)
      assert.ok(light.occ.every(Number.isFinite))
      assert.equal(mesh.widest, 0, 'exposure floor is not a ball radius')
      assert.ok(zoom > 1 || mesh.count < 6500, 'bound the gameplay upload')
      const edges = new Map(), points = vertices(mesh)
      assert.ok(points.length > 0 && points.every(v => v.every(Number.isFinite)))
      for (let i = 0; i < points.length; i += 3) for (let j = 0; j < 3; j++) {
        const key = [points[i + j].join(), points[i + (j + 1) % 3].join()].sort().join('|')
        edges.set(key, (edges.get(key) ?? 0) + 1)
      }
      assert.ok([...edges.values()].every(n => n % 2 === 0), 'no open edges')
      const [near, far] = bounds(vertices(mesh, mark => mark === -100), 2)
      assert.ok(near < -4 && far > 4)
    }
    assert.equal(JSON.stringify({ p, pose }), snapshot)
  }
})

test('ladder strokes keep both boots and the entire carried sleeve in front of the rails and behind the deck', () => {
  const level = blankTrial()
  level.props = [{ kind: 'box', gadget: 'tractor', x: 190, y: 920, size: 40 }]
  level.climbables.ladders = [{ x: 160, top: 300, bottom: 920, platform: -1, side: 1 }]
  const run = createRun(level), p = run.player
  stepRun(run, { ...NEUTRAL_INPUT, interact: true })
  stepRun(run, NEUTRAL_INPUT)
  const mesh = new MeshBuilder()
  for (let frame = 1; frame <= 480; frame++) {
    stepRun(run, { ...NEUTRAL_INPUT, climb: frame <= 280, descend: frame > 280 })
    if (frame < 100 || frame % 20) continue
    assert.equal(p.climbing?.kind, 'ladder')
    assert.equal(p.heldTool.kind, 'tractor')
    const pose = presentedAthletePose(p)
    for (const bot of [false, true]) {
      const actor = bot ? { ...p, heldTool: undefined, size: REPULSOR_BOT_SIZE } : p
      mesh.reset()
      const light = androidSolid(mesh, actor, bot ? repulsorBotPose(actor, pose) : pose, bot ? red : white, CLIMBER_Z, 0, false, bot || undefined)
      assert.equal(light.visor, false)
      const [near, far] = bounds(vertices(mesh), 2)
      assert.ok(near > PASSAGE_FRONT && far < LADDER_Z - 3)
      const soles = vertices(mesh, mark => mark === -113)
      assert.ok(soles.some(v => v[0] < actor.x) && soles.some(v => v[0] > actor.x), 'rear-facing soles survive the turn')
      assert.equal(vertices(mesh, mark => mark === -50).length > 0, !bot)
    }
  }
})

test('held sleeves follow the correct forearm across facing, gravity and wall frames', () => {
  for (const facing of [1, -1]) for (const wall of [undefined, 'left', 'right']) for (const inverted of [false, true]) {
    const p = Object.assign(createPlayer({ x: 600, y: 700 }), { facing, wall, inverted })
    const pose = presentedAthletePose(p), arm = facing < 0 ? pose.backArm : pose.frontArm
    const x = facing * (arm.joint[0] + arm.end[0]) / 2, y = (inverted ? -1 : 1) * (arm.joint[1] + arm.end[1]) / 2
    const c = Math.cos(wallFrameAngle(wall)), s = Math.sin(wallFrameAngle(wall))
    for (const kind of ['emp', 'repulsor', 'tractor']) {
      p.heldTool = { kind, size: 40, blocked: facing < 0 }
      const mesh = new MeshBuilder()
      androidSolid(mesh, p, pose, white, 0, 0, false)
      const shell = vertices(mesh, mark => mark === -50)
      const middle = axis => bounds(shell, axis).reduce((a, b) => (a + b) / 2)
      assert.ok(Math.abs(middle(0) - (p.x + x * c - y * s)) < .001)
      assert.ok(Math.abs(middle(1) - (p.y + x * s + y * c)) < .001)
    }
  }
})

test('Shovebot and loose cuffs retain the original extents and the face markings stay in front', () => {
  for (const mode of ['emp', 'push']) for (const phase of ['windup', 'patrol']) {
    const mesh = new MeshBuilder()
    shovebotSolid(mesh, { x: 300, y: 500, angle: 0, facing: -1, definition: { mode }, phase })
    const points = vertices(mesh)
    assert.deepEqual(bounds(points, 0), [274, 326])
    assert.deepEqual(bounds(points, 1), [phase === 'windup' ? 461 : 454, 500])
    assert.ok(bounds(points, 2)[0] > 0)
  }
  for (const gadget of ['tractor', 'repulsor', 'emp']) {
    const mesh = new MeshBuilder()
    looseSleeve(mesh, { gadget, x: 10, y: 80, size: 40, angle: 0 })
    const points = vertices(mesh)
    assert.deepEqual(bounds(points, 0), [2, 18])
    assert.deepEqual(bounds(points, 1), [72, 80])
    assert.ok(bounds(points, 2)[0] < -3.5 && bounds(points, 2)[1] === 3.5)
  }
})

test('sole shadows leave the surface on takeoff', () => {
  const p = createPlayer(), mesh = new MeshBuilder(), pose = presentedAthletePose(p)
  heelContacts(mesh, p, pose)
  assert.ok(mesh.count > 0)
  mesh.reset()
  p.grounded = false
  heelContacts(mesh, p, pose)
  assert.equal(mesh.count, 0)
})

function stepMesh(actor, step, bot) {
  const mesh = new MeshBuilder()
  const light = androidSolid(mesh, actor, step.pose, bot ? red : white, step.z, 0, false, bot || undefined, 3, step)
  assert.equal(light.opacity, step.opacity)
  assert.ok(Math.abs(light.head[1] - (actor.y + step.pose.head[1] * (bot ? REPULSOR_BOT_SIZE : 1) - step.lift)) < .001)
  return vertices(mesh)
}

test('door fades use full depth except where a ladder crosses the doorway', () => {
  for (const rails of [false, true]) {
    const level = blankTrial()
    level.robots = [{ kind: 'repulsor', x: 800, y: level.floor, left: 26, right: 1774 }]
    if (rails) level.climbables.ladders = [160, 800].map(x => ({ x, top: 500, bottom: level.floor, platform: -1, side: 1 }))
    const run = openingRun(level), r = run.robots[0]
    for (const elapsed of [.01, .17, .35, .7]) {
      run.entrance.elapsed = r.entrance.elapsed = elapsed
      const steps = framePassages(run)
      for (const [actor, step, bot] of [[run.entrance.player, steps.player, false], [r.entrance.player, steps.robot(r), true]]) {
        const [near, far] = bounds(stepMesh(actor, step, bot), 2)
        assert.equal(step.opacity, entranceVisibility(elapsed))
        assert.ok(far < (rails ? LADDER_Z - 3 : WALL_Z))
        if (!rails && elapsed === .01) assert.ok(near > CLIMBER_Z)
        if (elapsed === .7) assert.equal(step.z, 0)
      }
    }
    run.started = true
    run.entrance = null
    run.exit = { elapsed: .7, fromX: run.player.x, toX: run.player.x }
    const leaving = framePassages(run).player
    assert.ok(leaving.opacity > 0 && leaving.opacity < 1)
    assert.ok(bounds(stepMesh(run.player, leaving, false), 2)[1] < (rails ? LADDER_Z - 3 : WALL_Z))
    run.exit.elapsed = .85
    assert.equal(framePassages(run).player.opacity, 0)
  }
})

test('both waking bodies start behind the glass and clear the sill before stepping down', () => {
  const level = blankTrial()
  level.entrance.kind = 'charging-bay'
  level.robots = [{ kind: 'repulsor', chargingBay: true, x: 800, y: level.floor, left: 26, right: 1774 }]
  const run = openingRun(level), r = run.robots[0]
  for (const elapsed of [0, 1.25, 2.45, 2.9, 3, 3.12, 3.22, 3.3, 3.45, 3.59]) {
    run.entrance.elapsed = r.awakening.elapsed = elapsed
    const steps = framePassages(run)
    for (const [actor, step, bot] of [[run.entrance.player, steps.player, false], [r.actor, steps.robot(r), true]]) {
      const points = stepMesh(actor, step, bot)
      if (elapsed <= 2.45) {
        assert.ok(bounds(points, 2)[0] > BAY_FRONT_Z)
        assert.equal(step.lift, POD_FLOOR)
        assert.equal(looseBodies(run, steps).length, 0, 'no detached shadow on the play plane')
      }
      if (step.lift < POD_FLOOR) {
        const boot = points.filter(p => p[1] > actor.y - POD_FLOOR + .01)
        assert.ok(boot.every(p => p[2] < SILL_FRONT_Z), 'no part of either boot enters the sill')
      }
    }
  }
  r.awakening.elapsed = AWAKENING_SECONDS
  assert.equal(framePassages(run).robot(r), undefined, 'a completed wake state no longer overrides traversal depth')
})

test('the leading foot plants before the trailing foot comes through, with unchanged bone lengths', () => {
  const level = blankTrial()
  level.robots = [{ kind: 'repulsor', x: 800, y: level.floor, left: 26, right: 1774 }]
  const run = openingRun(level), r = run.robots[0]
  const planted = [[], []]
  for (let tick = 0; tick <= 84; tick++) {
    const steps = framePassages(run)
    for (const [i, step] of [steps.player, steps.robot(r)].entries()) {
      const { frontLeg, backLeg, frontArm, backArm } = step.pose
      for (const [limb, upper, lower] of [[frontLeg, 15, 14.5], [backLeg, 15, 14.5], [frontArm, 10, 9], [backArm, 10, 9]]) {
        const { root, joint, end, jointDepth = 0, endDepth = 0 } = limb
        assert.ok(Math.abs(Math.hypot(root[0] - joint[0], root[1] - joint[1], jointDepth) - upper) < .001)
        assert.ok(Math.abs(Math.hypot(end[0] - joint[0], end[1] - joint[1], endDepth - jointDepth) - lower) < .001)
      }
      if (tick === 24) assert.ok(!frontLeg.planted && backLeg.planted)
      if (tick >= 52) {
        const actor = i ? r.entrance.player : run.entrance.player
        planted[i].push(actor.x + frontLeg.end[0] * actor.facing * (actor.size ?? 1))
      }
      if (tick === 64) assert.ok(frontLeg.planted && !backLeg.planted)
    }
    stepRun(run, NEUTRAL_INPUT)
  }
  for (const foot of planted) assert.ok(Math.max(...foot) - Math.min(...foot) < .01)
})
