import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { blankTrial } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT, STEP, createPlayer, respawn } from '../src/games/jumping/model.ts'
import { presentedAthletePose } from '../src/games/jumping/athletePose.ts'
import { MAX_NECK_ANGLE, neckTurnLimit } from '../src/games/jumping/athleteLimits.ts'
import { clearLimb } from '../src/games/jumping/athleteClearance.ts'
import { FOREARM, UPPER_ARM, add, armPose } from '../src/games/jumping/athleteRig.ts'
import { BACK_GRIP, BACK_WRIST } from '../src/games/jumping/ledge.ts'
import { grippingArm } from '../src/games/jumping/poses/ledgePose.ts'
import { landingPreparation } from '../src/games/jumping/poses/fallPose.ts'
import { advanceFootwork } from '../src/games/jumping/footwork.ts'
import { groundAt, groundUnder, solidTopAt } from '../src/games/jumping/terrain.ts'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { goldenScripts, loadGame, mathFingerprint } from './helpers/jumping-golden.mjs'
import { FlickerWatch, FLICKER_GATE, gateCounts, newFlickers, poseJoints, scanScript, readFlickerBudget, runFlickerScan } from './helpers/jumping-flicker.mjs'

// A drawn frame shows whichever physics step it lands on, so a pose wrong for a step or two flickers only
// sometimes. These scenarios watch the presented pose on every step (tests/helpers/jumping-flicker.mjs);
// `node scripts/jumping-flicker.mjs` scans every golden route the same way.

const FLOOR = blankTrial().entrance.y

/** Every flicker and snap of the player's drawn pose while holding `input`. */
function watch(change, input, seconds, settle = .3) {
  const level = blankTrial(); change(level)
  const run = createRun(level), p = run.player, flickers = new FlickerWatch()
  for (let n = 0; n * STEP < seconds; n++) {
    stepRun(run, input)
    if (n * STEP >= settle) flickers.push(n, poseJoints(p, presentedAthletePose(p)), JSON.stringify({ grounded: p.grounded, mantle: !!p.mantle }))
  }
  return { run, events: flickers.events }
}

test('the watch finds a joint away for a step or for three frames, and a snap, but not steady motion', () => {
  const pose = (x, y = 0) => Array.from({ length: 12 }, (_, j) => j === 5 ? [x, y] : [0, j])
  const scan = xs => { const w = new FlickerWatch(); xs.forEach((x, tick) => w.push(tick, pose(x), '')); return w.events }
  assert.deepEqual(scan(Array.from({ length: 40 }, (_, i) => i * 1.5)), [], 'a joint swinging steadily')
  assert.deepEqual(scan([0, 0, 0, 24, 0, 0, 0]).map(e => [e.kind, e.steps, e.units]), [['flicker', 1, 24]])
  assert.deepEqual(scan([0, 0, 0, 12, 12, 12, 12, 12, 12, 0, 0, 0]).map(e => [e.kind, e.steps]), [['flicker', 6]], 'three drawn frames')
  assert.deepEqual(scan([0, 0, 0, 0, 20, 20, 20, 20, 20, 20, 20, 20]).map(e => [e.kind, e.units]), [['snap', 20]])
})

test('a foot stands on what is under it, never on a tipping crate\'s corner leaning over it', () => {
  // A 50-unit crate tipped 0.54 rad onto one corner, its other low corner 25.6 units off the floor.
  const crate = { x: 889.8, y: 931.4, w: 68.6, h: 68.6, polygon: [[0, 43], [25.6, 0], [68.6, 25.7], [43, 68.6]] }
  const floor = { x: 0, y: 1000, w: 2000, h: 100 }, terrain = [crate, floor]
  assert.ok(Math.abs(groundAt(terrain, 890, 1000).y - 974.4) < .5, 'groundAt finds the corner, within reach of the body')
  assert.equal(groundUnder(terrain, 890, 998, 1000).y, 1000, 'a sole just above the floor stands on the floor')
  assert.equal(solidTopAt(terrain, 890, 998, 1000), null, 'and is not inside anything')
  assert.equal(solidTopAt(terrain, 890, 1002, 1000), 1000, 'a sole sunk into the floor rises to its top')
  const inside = groundUnder(terrain, 935, 990, 950)
  assert.ok(Math.abs(inside.y - 943.1) < .5, `a point inside the crate stands on the crate's top, ${inside.y}`)
})

test('the neck limit opens smoothly as the torso foreshortens', () => {
  const torso = length => ({ waist: [0, 0], shoulder: [0, -length] })
  assert.equal(neckTurnLimit(torso(10)), MAX_NECK_ANGLE)
  assert.equal(neckTurnLimit(torso(5)), MAX_NECK_ANGLE)
  assert.equal(neckTurnLimit(torso(0)), Math.PI)
  for (let length = 0; length < 5; length += .05) assert.ok(Math.abs(neckTurnLimit(torso(length + .05)) - neckTurnLimit(torso(length))) < .06, `continuous at ${length}`)
})

test('pushing a crate until it tumbles over, again and again, keeps the feet steady', () => {
  // Crates up to 50 units tip over when pushed; larger ones slide.
  for (const size of [40, 50]) {
    const { run, events } = watch(level => { level.entrance = { x: 600, y: FLOOR }; level.props = [{ kind: 'box', x: 700, y: FLOOR, size }] },
      { ...NEUTRAL_INPUT, move: 1 }, 12)
    assert.ok(run.props[0].x > 1000 && Math.abs(run.props[0].angle) > Math.PI, `the ${size} crate tumbled along, at ${run.props[0].x}`)
    assert.deepEqual(events, [], `a ${size} crate`)
  }
})

test('climbing off the top of a ladder keeps the head on its neck', () => {
  const deck = FLOOR - 320
  const { run, events } = watch(level => {
    level.platforms = [{ x: 300, y: deck, w: 600, h: 25 }]
    level.climbables.ladders = [{ x: 500, top: deck, bottom: FLOOR, side: 1, platform: -1 }]
    level.entrance = { x: 500, y: FLOOR }
  }, { ...NEUTRAL_INPUT, climb: true }, 6)
  assert.equal(run.player.y, deck, 'it climbed out onto the deck')
  assert.deepEqual(events, [])
})

test('a hand reaching flat at a wall close in front keeps its elbow on its side as the reach rises', () => {
  // Curling's climber route jumped into its wall with Reach held: for one step, its wrist pulled back level with
  // the shoulder, every flat elbow met the wall but the one straight up, and the elbow flipped up and back (a
  // 15-unit flicker). The cleared wrist now tips toward the viewer instead, as little as clears the elbow.
  const p = createPlayer({ x: 12, y: 750 }); p.facing = -1; p.terrain = [{ x: -100, y: 0, w: 100, h: 2000 }]
  const root = [5.85, -44.3]
  let previous, worst = { step: 0 }
  for (let y = -36; y >= -54; y -= .25) {
    const arm = clearLimb(p, { root, joint: [15.5, (y + root[1]) / 2 + 1], end: [24, y], handOpen: .11 }, UPPER_ARM, FOREARM, 1, true)
    assert.ok(arm.joint[0] < 12 - 1.6, `the elbow clears the wall at ${y}: ${arm.joint[0].toFixed(2)}`)
    if (Math.abs(y + 44.5) < .01) assert.ok(arm.joint[1] > root[1], `a level reach keeps its elbow below the shoulder, at ${arm.joint[1].toFixed(1)}`)
    if (previous) {
      const step = Math.hypot(arm.joint[0] - previous[0], arm.joint[1] - previous[1])
      if (step > worst.step) worst = { step, y }
    }
    previous = arm.joint
  }
  assert.ok(worst.step < 4, `the elbow moves ${worst.step.toFixed(1)} units for a quarter-unit rise of the wrist, at ${worst.y}`)
})

test('a body falling onto a rising slope keeps its landing reach until its feet touch', () => {
  // Seventeen golden routes flung the front hand 20 units forward for the last airborne step before a touchdown:
  // the landing probe looked only where the body was headed, and by then the soles were level with the slope there.
  const ramp = { x: 0, y: 1000, w: 600, h: 300, polygon: [[0, 160], [200, 160], [480, 0], [600, 0], [600, 300], [0, 300]] }
  for (let y = 1000; y <= 1029.5; y += .5) {
    const p = createPlayer({ x: 427.3, y }); p.vx = 125; p.vy = 572; p.grounded = false; p.terrain = [ramp]
    assert.ok(landingPreparation(p) > .8, `prepared to land at ${y}, ${landingPreparation(p).toFixed(2)}`)
  }
})

test('sliding off the foot of a canted face, the body falls with its feet rather than hanging on the corner', () => {
  // The Exit column's slip stays active while the hull's side is on the face's bottom corner, and that corner was its
  // contact: the drawn body hung there as the body dropped past it, then fell 16 units at once when the slip let go.
  const column = { x: 465, y: 215, w: 60, h: 750, polygon: [[20, 0], [60, 0], [55, 750], [0, 750]] }
  const hipAt = y => {
    const p = createPlayer({ x: 453, y }); p.facing = 1; p.grounded = false; p.vx = -13; p.vy = 480; p.terrain = [column]
    p.sliding = { angle: -1.54, amount: 1, time: .67, active: true, x: 465, y: Math.min(y, 965), balanceSpeed: -368 }
    p.wallBrace = { wallX: 465, wallY: y - 18, normal: [-1, -.03], direction: 1, hands: [1, 1], feet: [1, 1], active: true, amount: 1 }
    p.anim.gait = { speed: .03, moving: .07, run: 0, air: 1 }
    return presentedAthletePose(p).hip[1]
  }
  const onFace = hipAt(950)
  for (let y = 954; y <= 990; y += 4) assert.ok(Math.abs(hipAt(y) - onFace) < 7, `the hip stays with the body ${y - 965} past the foot: ${hipAt(y).toFixed(1)} against ${onFace.toFixed(1)}`)
})

for (const [key, tick, part] of [
  ['d5e4ea37-a26f-46b9-8c84-d2b36840368b|runner', 810, 'frontArm'],
  ['d5e4ea37-a26f-46b9-8c84-d2b36840368b|climber', 886, 'frontArm'],
  ['fixture:aloft-rbot-routes.json|runner', 491, 'backLeg'],
]) test(`contact does not flip the robot's ${part} for one tick on ${key}`, async () => {
  const game = await loadGame()
  const { url, script } = goldenScripts(game).find(entry => entry.key === key)
  const { events, ticks } = scanScript(game, url, script)
  assert.ok(ticks > tick)
  assert.deepEqual(events.filter(e => e.kind === 'flicker' && e.steps === 1 && e.units >= FLICKER_GATE
    && e.joint.startsWith(part) && e.context.startsWith('robot 1:')), [])
})

test('a wall brace that lapses as the feet touch down keeps its palms while it fades, and the landed feet stay down', () => {
  // Inset wall brace: the feet met the floor as the brace let go, the body pushed for two steps and jumped. The
  // grounded pose dropped the whole brace at once and the airborne one took it back, so the arms jumped twenty units
  // and back, and the feet went from the wall to the floor and up to the wall again.
  const pose = (grounded, landing) => {
    const p = createPlayer({ x: 787, y: 870 }); p.facing = 1; p.grounded = grounded; p.landing = landing
    p.terrain = [{ x: 800, y: 600, w: 100, h: 400 }, { x: 0, y: 870, w: 2000, h: 100 }]
    p.wallBrace = { wallX: 800, direction: 1, active: false, amount: .9, hands: [.9, .9], feet: [.9, .9] }
    return presentedAthletePose(p)
  }
  const standing = pose(true, .95), jumped = pose(false, .9)
  const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
  for (const part of ['frontArm', 'backArm']) assert.ok(gap(standing[part].end, jumped[part].end) < 2, `${part} keeps its fading brace on the ground`)
  for (const part of ['frontLeg', 'backLeg']) {
    assert.ok(standing[part].end[1] > -5, `${part} stands on the floor`)
    assert.ok(gap(standing[part].end, jumped[part].end) < 6, `${part} does not reach back up the wall on the jump`)
  }
})

test('running off the foot of a sloped plank onto the floor keeps the stride the feet are in', () => {
  // Spelunk's Rbot, in its own 1.35x frame: the hull corrected by under a unit where the plank's foot meets the
  // floor, and that correction threw the footwork away. The foot kicked up behind dropped under the body in one step.
  const k = 1 / 1.35, scaled = b => ({ ...b, x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k, polygon: b.polygon.map(([x, y]) => [x * k, y * k]) })
  const level = { ...blankTrial(), width: 2400, height: 1600, floor: 1600 }
  level.platforms = [
    scaled({ x: 1580, y: 1540, w: 1080, h: 480, polygon: [[160, 360], [160, 260], [200, 100], [220, 0], [280, 40 / 7], [360, 40], [500, 40], [500, 380], [620, 450.3225806451612], [1080, 480], [0, 480], [120, 420]] }),
    scaled({ x: 2340, y: 1900, w: 720, h: 120, polygon: [[0, 100], [200, 0], [720, 0], [720, 20], [200, 20], [0, 120]] }),
  ]
  level.entrance = { ...level.entrance, x: Math.round(2440 * k), y: Math.round(1890 * k) }
  const run = createRun(level), p = run.player
  let kicked = false, worst = 0, passed = false
  for (let n = 0; n < 120; n++) {
    const before = p.anim.footwork, grounded = p.grounded
    if (p.grounded && n > 20 && !kicked) { p.vx = -560; kicked = true }
    stepRun(run, { ...NEUTRAL_INPUT, move: -1 })
    if (p.x < 2340 * k) passed = true
    const feet = p.anim.footwork?.feet
    // Around the plank's foot only: the swing foot speeds up with the body after it is given its run speed.
    if (!kicked || !grounded || !p.grounded || !before || !feet || Math.abs(p.x - 2340 * k) > 30) continue
    worst = Math.max(worst, ...feet.map((foot, i) => Math.hypot(foot.x - before.feet[i].x, foot.y - before.feet[i].y) - Math.abs(p.vx) * STEP))
  }
  assert.ok(passed, 'the run reaches the floor past the plank')
  assert.ok(worst < 9, `no foot jumps beyond the body's own travel at the plank's foot: ${worst.toFixed(1)}`)
})

test('an arm raised overhead reaches down to a ledge in front of the body, whichever side of straight up it starts', () => {
  // Leaning lip: rising beside the lip with both arms up, the back arm was a hair behind vertical and its grip almost
  // opposite it. The short way round went down through the back for a step: the hand jumped thirty units behind the body.
  const shoulder = [3.8, -45.6]
  for (const lean of [-.06, .06]) for (let rise = 30; rise <= 42; rise++) {
    const origin = [15.2, -rise], free = armPose(shoulder, Math.PI + lean, .03)
    const arm = grippingArm(shoulder, add(origin, BACK_WRIST), add(origin, BACK_GRIP), free, .35)
    assert.ok(arm.end[0] > shoulder[0] + 8, `leaning ${lean}, the grip ${rise} up: the hand is in front at ${arm.end[0].toFixed(1)}`)
  }
})

test('a ledge reach lets go gradually once the body rises past the ledge', () => {
  // Leaning lip again: the reach ended when the lip left its window, with the hand a quarter of the way to it.
  const level = blankTrial()
  level.platforms.push({ x: 600, y: 600, w: 200, h: 320 })
  const run = createRun(level), p = run.player
  Object.assign(p, { x: 585, y: 650, vx: 0, vy: -470, grounded: false, facing: 1 })
  let last = 0, peak = 0, worst = 0
  for (let n = 0; n < 40 && !p.hang; n++) {
    stepRun(run, { ...NEUTRAL_INPUT, jump: true })
    const amount = p.ledgeReach?.amount ?? 0
    peak = Math.max(peak, amount); worst = Math.max(worst, last - amount); last = amount
  }
  assert.ok(peak > .2, `the body reached for the ledge: ${peak.toFixed(2)}`)
  assert.ok(worst < .08, `the reach eased off rather than dropping ${worst.toFixed(2)} in a step`)
})

test('jumping just after standing out of a crouch walk keeps the arms on the swing they were in', () => {
  // Aloft: rising out of a crouch walk rephases the stride and offsets the arms to keep their swing (footwork.ts).
  // That offset lived with the footwork, which takeoff drops, so a jump inside its fade swapped both arms in a step.
  const run = createRun(blankTrial()), p = run.player
  let last, takeoff = -1, worst = 0
  for (let n = 0; n < 80; n++) {
    const grounded = p.grounded
    stepRun(run, { ...NEUTRAL_INPUT, move: 1, ...(n < 60 ? { crouch: true } : n >= 72 ? { jump: true } : {}) })
    const pose = presentedAthletePose(p)
    if (last && grounded && !p.grounded) takeoff = n
    if (last && takeoff >= 0 && n <= takeoff + 1)
      worst = Math.max(worst, ...['frontArm', 'backArm'].map(arm => Math.hypot(pose[arm].end[0] - last[arm].end[0], pose[arm].end[1] - last[arm].end[1])))
    last = pose
  }
  assert.ok(takeoff > 70, `the body jumped once out of the crouch walk: ${takeoff}`)
  assert.ok(worst < 8, `the hands move on with the swing across the takeoff: ${worst.toFixed(1)}`)
})

test('jumping with a foot raised onto a step lifts both legs from where they stood', () => {
  const level = blankTrial()
  for (const facing of [-1, 1]) {
    const p = { ...createPlayer(), x: 500, y: level.floor, grounded: true, facing }
    p.anim = { ...p.anim }
    for (let i = 0; i < 20; i++) advanceFootwork(p, STEP, p.x, level.platforms)
    // The back shoe stands up on a step a shin's height above the floor (as at the foot of a steep bank).
    const feet = p.anim.footwork.feet
    feet[1] = { ...feet[1], x: p.x + 9.6 * facing, y: p.y - 25, groundY: p.y - 25 }
    let last = presentedAthletePose(p), worst = 0
    Object.assign(p, { grounded: false, vy: -390 })
    for (let i = 0; i < 12; i++) {
      p.y += p.vy * STEP
      advanceFootwork(p, STEP, p.x, level.platforms)
      const pose = presentedAthletePose(p)
      for (const leg of ['frontLeg', 'backLeg']) for (const joint of ['joint', 'end'])
        worst = Math.max(worst, Math.hypot(pose[leg][joint][0] - last[leg][joint][0], pose[leg][joint][1] - last[leg][joint][1]))
      last = pose
    }
    assert.ok(worst < 7, `the shoes ease off the ground instead of snapping to the jump's tuck: ${worst.toFixed(1)}`)
  }
})

test('a planted shoe on Freight retains its solved ankle while the knee changes bend', async () => {
  const game = await loadGame()
  const { url, script } = goldenScripts(game).find(entry => entry.key === 'facility-freight|runner')
  const run = createRun(game.parseLevel(JSON.parse(readFileSync(new URL(url), 'utf8'))))
  let bends = 0
  for (const { frames, input } of script) {
    const controls = { ...NEUTRAL_INPUT, ...input }
    for (let i = 0; i < frames && !run.finished; i++) {
      stepRun(run, controls)
      const p = run.player, shown = presentedAthletePose(p)
      // A separate actor has the same contacts without the outgoing sample.
      const target = presentedAthletePose({ ...p })
      for (const key of ['frontLeg', 'backLeg']) {
        const leg = target[key]
        if (!leg.planted) continue
        const gap = part => Math.hypot(...leg[part].map((v, axis) => v - shown[key][part][axis]))
        assert.ok(gap('end') < 1e-6, key + ' stays on its anchor')
        if (gap('joint') > .1) bends++
      }
    }
  }
  assert.ok(bends > 0, 'the route exercises eased bends under load')
})

test('pose transitions follow simulation time regardless of drawing, and a respawn starts fresh', () => {
  const drawn = createRun(blankTrial()), unseen = createRun(blankTrial())
  const move = { ...NEUTRAL_INPUT, move: 1 }
  let eased = false
  for (let tick = 0; tick < 90; tick++) {
    const input = tick < 45 ? move : { ...move, crouch: true }
    stepRun(drawn, input)
    stepRun(unseen, input)
    const p = drawn.player, shown = presentedAthletePose(p)
    assert.deepEqual(presentedAthletePose(p), shown, 'a second read cannot advance a limb')
    if (!eased && JSON.stringify(shown) !== JSON.stringify(presentedAthletePose({ ...p }))) {
      eased = true
      assert.deepEqual(presentedAthletePose(unseen.player), shown, 'the skipped frames have the same result')
      // Respawn in place, so distance alone cannot invalidate the old pose.
      p.spawnX = p.x
      p.spawnY = p.y
      respawn(p)
      assert.deepEqual(presentedAthletePose(p), presentedAthletePose({ ...p }))
      break
    }
  }
  assert.ok(eased, 'the run must exercise a pose transition')
})

// Routes replay identically only on the math library that recorded the budget (Apple Silicon); CI's unit
// jobs set SKIP_UJG_GOLDEN.
const budget = readFlickerBudget(mathFingerprint())
const skipped = process.env.SKIP_UJG_GOLDEN ? 'CI replays golden routes in its own job'
  : !budget && 'No flicker budget is recorded for this math library; it is checked on Apple Silicon.'
test('the comparison catches a new or worse flicker even when the count stays the same', () => {
  const event = { kind: 'flicker', tick: 53, units: 13, steps: 2, context: 'player', joint: 'hip' }
  assert.deepEqual(newFlickers([event], [{ ...event, units: 12 }]), [])
  for (const change of [{ tick: 54 }, { joint: 'head' }, { units: 14 }, { context: 'robot' }, { steps: 1 }]) {
    const changed = { ...event, ...change }
    assert.deepEqual(newFlickers([event], [changed]), [changed])
  }
})

if (process.env.REQUIRE_UJG_GOLDEN && !budget) throw new Error('The required flicker budget does not match the math library')
// These failures can recur without exceeding a route's total allowance.
// Share one full scan across the individual cases and the two aggregate checks.
let scan
const routes = () => scan ??= runFlickerScan()
const regressions = [
  ['lab-orientation|climber', [[821, 'frontArm.end']]],
  ['facility-movement|climber', [[778, 'frontLeg.end']]],
  ['d810f5f5-1a01-431f-804b-575b1b731a3d|runner', [[322, 'backArm.end']]],
  ['e784fe84-2ab2-427c-b5a2-1d1fec663e5c|climber', [[276, 'frontArm.end']]],
  ['be6bf80d-c9fe-42a7-9eeb-fb304e1b1878|climber', [[761, 'backArm.end']]],
  ['d5e4ea37-a26f-46b9-8c84-d2b36840368b|runner', [[299, 'backArm.end'], [453, 'backLeg.joint']]],
  ['facility-freight|runner', [[533, 'frontArm.end'], [533, 'backArm.end']]],
  ['ujg-turnaround-v2|climber', [[432, 'backArm.end']]],
  ['0c899985-9bba-44ef-bb9b-ef2cfba7d6bd|runner', [[78, 'frontLeg.joint']]],
  ['0c899985-9bba-44ef-bb9b-ef2cfba7d6bd|medal-route', [[100, 'backLeg.joint']]],
  ['98dcb3c9-1d7d-4b11-af4b-9c420e0ab15c|runner', [[593, 'backArm.joint'], [603, 'backLeg.joint']]],
  ['11234f12-817c-4966-a141-54e70573fae0|runner', [[858, 'backArm.end']]],
  ['16782da7-ca7e-40e6-a383-106746fd8df8|runner', [[48, 'frontLeg.joint'], [286, 'frontLeg.end']]],
  ['16782da7-ca7e-40e6-a383-106746fd8df8|climber', [[263, 'frontArm.end']]],
  ['d4b07ef9-80a6-46c1-917c-19ad1902dc69|climber', [[946, 'frontArm.end'], [949, 'backArm.end'], [955, 'frontArm.end']]],
  ['f647e38f-d47e-4628-b322-b89e98882202|runner', [[148, 'backLeg.joint']]],
  ['243237ee-296d-40f6-abd4-950eee0bbffc|runner', [[606, 'frontLeg.joint']]],
  ['ujg-uninvited-company-v2|runner', [[809, 'frontArm.end']]],
  ['e7940f79-5502-451a-a373-9b63e4df1e11|climber', [[859, 'frontArm.joint']]],
  ['a9e72a69-c1f9-4b12-8670-4ecdafb342ee|climber', [[180, 'frontArm.end']]],
  ['facility-water|climber', [[216, 'frontArm.end']]],
  ['bd9210e3-aec1-4df0-a936-faaf5324bd65|climber', [[168, 'hip'], [168, 'waist']]],
  ['92ed8a0f-d309-4b8f-b9ea-4174b8599b60|medal-route', [[834, 'backArm.end']]],
  ['9c86c84f-5cd0-4cfa-9c78-b257fe402ab1|runner', [[181, 'backLeg.joint'], [665, 'frontLeg.end']]],
  ['c1b4d9a2-5e7f-4a63-9b1d-7f2e8c0a4d16|runner', [[574, 'backLeg.end']]],
  ['c1b4d9a2-5e7f-4a63-9b1d-7f2e8c0a4d16|climber', [[557, 'frontLeg.joint'], [557, 'frontLeg.end']]],
  ['c1b4d9a2-5e7f-4a63-9b1d-7f2e8c0a4d16|medal-route', [[1389, 'backLeg.end']]],
  ['5d45678a-5104-43be-9647-2a2bbd6ff932|runner', [[135, 'backLeg.end']]],
  ['5d45678a-5104-43be-9647-2a2bbd6ff932|climber', [[291, 'frontArm.joint'], [291, 'backArm.joint'], [440, 'frontArm.end']]],
  ['b42dcd81-427a-4c2b-9c9b-a231874bef5b|climber', [[49, 'frontLeg.joint'], [728, 'frontLeg.end']]],
  ['ade313c6-a64a-48ea-a77e-85e0565acaf8|climber', [[397, 'frontLeg.joint']]],
  ['e00abd51-1ada-4a83-b78f-3daf9d2dfb33|medal-route', [[1519, 'head']]],
  ['ca30d289-231d-4bcf-b35c-321e537e6acf|runner', [[289, 'frontLeg.end']]],
  ['ca30d289-231d-4bcf-b35c-321e537e6acf|climber', [[928, 'backArm.end']]],
  ['f1327c22-bd55-4b62-9a70-abc42f6e953a|runner', [[919, 'frontLeg.joint']]],
  ['fixture:aloft-rbot-routes.json|climber', [[939, 'backArm.joint'], [939, 'backArm.end']]],
  ['fixture:ball-beside-box.json|runner', [[501, 'frontLeg.end']]],
  ['fixture:downhill-lip.json|climber', [[698, 'backArm.end']]],
  ['fixture:escapade-tower-catches.json|climber', [[278, 'frontLeg.joint'], [278, 'frontLeg.end'], [278, 'backLeg.end']]],
  ['fixture:lab1-first-box.json|runner', [[121, 'backLeg.joint'], [582, 'frontLeg.joint']]],
  ['fixture:leaning-lip.json|climber', [[146, 'frontArm.end'], [146, 'backArm.end']]],
  ['fixture:little-swing-rope.json|climber', [[360, 'frontLeg.end']]],
  ['fixture:logic-relay-exclusive.json|climber', [[71, 'backArm.joint']]],
  ['fixture:rope-ball-ledge.json|climber', [[560, 'frontLeg.end']]],
  ['fixture:rope-window-gate.json|climber', [[391, 'frontArm.end']]],
  ['fixture:scaffold-ii-rbot-water.json|climber', [[287, 'frontArm.joint'], [568, 'backArm.joint'], [728, 'frontArm.end']]],
  ['fixture:spire2-ledge-approach.json|runner', [[864, 'frontLeg.end']]],
  // The recovery of the swinging shoe must not itself flip the knee or snap to the next plant.
  ['98dcb3c9-1d7d-4b11-af4b-9c420e0ab15c|medal-route', [[942, 'frontLeg.joint']]],
  ['e00abd51-1ada-4a83-b78f-3daf9d2dfb33|medal-route', [[8021, 'backLeg.joint']]],
  ['fixture:scaffold-rbot-routes.json|climber', [[298, 'backLeg.end']]],
]
for (const [key, cases] of regressions) for (const [tick, joint] of cases) {
  test(`${key} keeps ${joint} continuous around tick ${tick}`, { skip: skipped }, async () => {
    const route = (await routes()).find(entry => entry.key === key)
    assert.ok(route && route.ticks > tick, `replay must reach ${tick}`)
    assert.deepEqual(route.events.filter(e => e.kind === 'flicker' && e.joint === joint
      && Math.abs(e.tick - tick) <= 6 && e.units >= FLICKER_GATE), [])
  })
}

test(`no golden route flickers more than its budget, at ${FLICKER_GATE} units or more`, { skip: skipped }, async () => {
  const results = await routes(), counts = gateCounts(results), over = []
  assert.equal(budget.gate, FLICKER_GATE)
  for (const { key, events } of results) {
    const allowed = budget.routes[key] ?? 0
    if (counts[key] > allowed) over.push(`${key}: ${counts[key]} (budget ${allowed}): ${events.filter(e => e.kind === 'flicker' && e.units >= FLICKER_GATE)
      .map(e => `tick ${e.tick} ${e.joint} ${e.units}`).join(', ')}`)
  }
  assert.deepEqual(over, [], 'run node scripts/jumping-flicker.mjs --gate --only <route> to see them')
})

const base = process.env.UJG_FLICKER_BASE
if (base) test('no new or worsened flickers relative to the base engine', { skip: skipped }, async () => {
  // Compare only affected routes, using candidate inputs for both engines.
  const results = await routes(), counts = gateCounts(results)
  const keys = results.filter(({ key }) => counts[key]).map(({ key }) => key)
  if (!keys.length) return
  const reference = await runFlickerScan({ keys, source: base })
  const changes = reference.flatMap(({ key, events }) =>
    newFlickers(events, results.find(result => result.key === key).events).map(event => ({ key, ...event })))
  assert.deepEqual(changes, [])
})
