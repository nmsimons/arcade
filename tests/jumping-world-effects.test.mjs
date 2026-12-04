import test from 'node:test'
import assert from 'node:assert/strict'
import { JumpingAudioState } from '../src/games/jumping/audioState.ts'
import { loopTone } from '../src/games/jumping/sound.ts'
import { columnSlideLevel } from './helpers/jumpingWallSlide.mjs'
import { createRun, stepRun, setWaterEffectsEnabled } from './helpers/jumping-active-run.mjs'
import { blankTrial } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT, STEP } from '../src/games/jumping/model.ts'
import { MAX_WORLD_EFFECTS, RUN_SPARK_SPEED, SPLASH_MIN_SPEED, WALL_SLIDE_FULL_SPEED, WALL_SLIDE_MIN_SPEED, WALL_SLIDE_SPARK_STRENGTH, WORLD_EFFECT_LIFE, landingDustStrength, recordWorldEffect, runSparkStrength, splashEnergy, wallSlideStrength, worldEffectLife, worldEffects } from '../src/games/jumping/worldEffects.ts'
import { IMPACT_DUST_COLOR, SPARK_COLOR, SPLASH_COLOR, drawImpactEffects, drawSplashes, drawSparkEffects } from '../src/games/jumping/impactRender.ts'
import { GameCamera, LANDING_SETTLE_PIXELS, LANDING_SETTLE_SECONDS, gameCamera } from '../src/games/jumping/camera.ts'

const FLOOR = blankTrial().entrance.y

/** Runs a level for a few seconds with the sound observer watching, as the game does. */
function play(change, seconds = 3) {
  const level = blankTrial()
  change(level)
  const run = createRun(level), audio = new JumpingAudioState()
  audio.reset(run.player, run)
  for (let time = 0; time < seconds; time += STEP) { stepRun(run, NEUTRAL_INPUT); audio.step(run.player, run, STEP); audio.drain() }
  return run
}
const kinds = run => worldEffects(run).map(e => e.kind)

test('a hard landing kicks up dust at the feet; a step down or a small hop does not', () => {
  for (const drop of [10, 60]) assert.deepEqual(kinds(play(l => { l.entrance = { x: 600, y: FLOOR - drop } })), [], `${drop} unit drop`)
  const run = play(l => { l.entrance = { x: 600, y: FLOOR - 320 } })
  assert.deepEqual(kinds(run), ['landing'])
  const [dust] = worldEffects(run)
  assert.equal(dust.x, run.player.x); assert.equal(dust.y, FLOOR); assert.equal(dust.up, 1)
  assert.ok(dust.strength > .4 && dust.strength <= 1, `strength ${dust.strength}`)
  assert.ok(dust.time > 0 && dust.time < 1)
  // A small hop (the shortest jump) lands at its takeoff speed, under the dust threshold.
  assert.equal(landingDustStrength(400), 0)
  assert.ok(landingDustStrength(800) > landingDustStrength(600))
})

test('crates and balls that land hard leave ticks at their contact; gentle settling does not', () => {
  for (const kind of ['box', 'ball']) {
    assert.deepEqual(kinds(play(l => { l.props = [{ kind, size: 60, x: 600, y: FLOOR - 4 }] })), [], `${kind} settling`)
    const run = play(l => { l.props = [{ kind, size: 60, x: 600, y: FLOOR - 300 }] })
    const ticks = worldEffects(run).filter(e => e.kind === `${kind}-impact`)
    assert.ok(ticks.length >= 1, `${kind}: ${kinds(run)}`)
    assert.ok(Math.abs(ticks[0].y - FLOOR) < 2, `${kind} contact at the floor, ${ticks[0].y}`)
    assert.equal(ticks[0].size, 60)
  }
})

test('entering water splashes on the waterline, and a run with reduced water effects records none', () => {
  const pool = l => { l.gravityPlates = [{ id: 'pool', effect: 'water', power: 'always', x: 400, y: 500, w: 1000, h: 420, gravity: -1 }]; l.entrance = { x: 600, y: 300 } }
  const run = play(pool)
  const splash = worldEffects(run).filter(e => e.kind === 'splash')
  assert.equal(splash.length, 1)
  assert.equal(splash[0].y, 500, 'on the waterline, not at the body')
  assert.equal(splash[0].size, 60)
  const level = blankTrial(); pool(level)
  const reduced = createRun(level), audio = new JumpingAudioState()
  setWaterEffectsEnabled(reduced, false); audio.reset(reduced.player, reduced)
  for (let time = 0; time < 3; time += STEP) { stepRun(reduced, NEUTRAL_INPUT); audio.step(reduced.player, reduced, STEP); audio.drain() }
  assert.deepEqual(kinds(reduced).filter(kind => kind === 'splash'), [])
})

test('effects belong to their run, and the list stays bounded', () => {
  const run = { activeTime: 0 }, other = { activeTime: 0 }
  for (let i = 0; i < MAX_WORLD_EFFECTS + 10; i++) recordWorldEffect(run, { kind: 'landing', x: i, y: 0, strength: 1, size: 60, angle: 0, up: 1, time: 0 })
  assert.equal(worldEffects(run).length, MAX_WORLD_EFFECTS)
  assert.equal(worldEffects(run)[0].x, 10, 'the oldest make room')
  assert.equal(worldEffects(other).length, 0)
  recordWorldEffect(run, { kind: 'landing', x: 0, y: 0, strength: 1, size: 60, angle: 0, up: 1, time: 5 })
  assert.equal(worldEffects(run).length, 1, 'finished effects are forgotten')
})

test('a hard landing settles the view a few pixels for a moment; a small hop leaves it still', () => {
  // A room taller than the view, so the camera follows the robot vertically.
  const run = createRun(blankTrial()), p = run.player, level = { ...run.level, height: 2400, floor: 2400 }, frame = 1 / 60
  /** Screen pixels the view sits below where it would otherwise be, frame by frame after a landing at this fall speed. */
  const settle = fall => {
    const camera = new GameCamera(), offsets = []
    p.grounded = false; p.vy = fall
    camera.view(1600, 900, p, level, true, frame)
    p.grounded = true; p.vy = 0
    for (let time = 0; time < .3; time += frame) {
      const view = camera.view(1600, 900, p, level, true, frame)
      offsets.push((view.y - gameCamera(1600, 900, p, level, true).y) * view.zoom)
    }
    return offsets
  }
  const hard = settle(1000)
  assert.ok(Math.abs(hard[0] - LANDING_SETTLE_PIXELS[1]) < 1e-9, `${hard[0]} pixels at the hardest landing`)
  assert.ok(hard.every((offset, i) => i === 0 || offset <= hard[i - 1]), 'it only eases back')
  assert.equal(hard[Math.ceil(LANDING_SETTLE_SECONDS / frame)], 0)
  const moderate = settle(700)[0]
  assert.ok(moderate >= LANDING_SETTLE_PIXELS[0] && moderate < LANDING_SETTLE_PIXELS[1], `${moderate}`)
  assert.ok(settle(400).every(offset => offset === 0), 'a small hop')
  // A room short enough to frame whole keeps its still framing (jumpingCamera.spec.mjs).
  const camera = new GameCamera(), short = { ...level, height: 400, floor: 400 }
  p.grounded = false; p.vy = 1000; camera.view(1600, 900, p, short, true, frame)
  p.grounded = true; p.vy = 0
  assert.equal(camera.view(1600, 900, p, short, true, frame).y, gameCamera(1600, 900, p, short, true).y)
})

/** A Canvas 2D stand-in that records calls with the fill or stroke style in force. */
function recorder(view = { e: 0, f: 0 }) {
  const calls = []
  const ctx = { canvas: { width: 1000, height: 800 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt',
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, ...view }) }
  for (const name of ['save', 'restore', 'translate', 'rotate', 'scale', 'beginPath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'ellipse', 'closePath', 'stroke'])
    ctx[name] = (...args) => calls.push([name, ...args])
  ctx.fillRect = (...args) => calls.push(['fillRect', ...args, ctx.fillStyle, ctx.globalAlpha])
  ctx.fill = (...args) => calls.push(['fill', ...args, ctx.fillStyle, ctx.globalAlpha])
  return { ctx, calls }
}
const effect = (kind, time = 0, extra = {}) => ({ kind, x: 500, y: 400, strength: 1, size: 60, angle: 0, up: 1, time, ...extra })

test('landing and crate dust draw only while they last, only on screen, and the same way each time', () => {
  const run = { activeTime: .1 }
  recordWorldEffect(run, effect('landing')); recordWorldEffect(run, effect('box-impact', 0, { x: 700 }))
  const first = recorder(); drawImpactEffects(first.ctx, run)
  const fills = first.calls.filter(c => c[0] === 'fill'), puffs = first.calls.filter(c => c[0] === 'ellipse')
  assert.equal(fills.length, 6, 'three faint layers for the landing and three for the crate')
  assert.ok(fills.every(c => c[1] === IMPACT_DUST_COLOR && c[2] > 0 && c[2] <= .15), `dust colour, each layer faint: ${fills.map(c => c[2])}`)
  assert.equal(puffs.length, 3 * (6 + 4), 'six landing puffs and four crate puffs, in each layer')
  assert.ok(puffs.every(c => c[4] < c[3]), 'wider than tall')
  assert.ok(!first.calls.some(c => c[0] === 'stroke' || c[0] === 'fillRect'), 'no specks or ticks')
  const again = recorder(); drawImpactEffects(again.ctx, run)
  assert.deepEqual(again.calls, first.calls, 'evaluated from gameplay time, never random')
  run.activeTime = WORLD_EFFECT_LIFE.landing + .01
  const after = recorder(); drawImpactEffects(after.ctx, run)
  assert.equal(after.calls.length, 0, 'gone once their time is up')
  run.activeTime = .1
  const away = recorder({ e: -5000, f: 0 }); drawImpactEffects(away.ctx, run)
  assert.equal(away.calls.length, 0, 'off screen submits nothing')
  const quiet = recorder(); drawImpactEffects(quiet.ctx, { activeTime: 1 })
  assert.equal(quiet.calls.length, 0, 'a run with no impacts, such as a studio preview, draws nothing')
})

test('walking down a beach into the water makes no splash and no sound; running in barely ruffles it; dropping in splashes', () => {
  // A 25-degree slope running down into a pool.
  const beach = l => {
    l.width = 1600; l.entrance = { x: 300, y: 700 }
    l.platforms = [{ x: 0, y: 700, w: 400, h: 400 }, { x: 400, y: 700, w: 400, h: 400, polygon: [[0, 0], [400, 186], [400, 400], [0, 400]] }]
    l.gravityPlates = [{ id: 'pool', effect: 'water', power: 'always', x: 400, y: 800, w: 1200, h: 300, gravity: -1 }]
  }
  const wade = move => {
    const level = blankTrial(); beach(level)
    const run = createRun(level), audio = new JumpingAudioState(), sounds = []
    audio.reset(run.player, run)
    for (let time = 0; time < 6; time += STEP) {
      stepRun(run, { ...NEUTRAL_INPUT, move }); audio.step(run.player, run, STEP)
      sounds.push(...audio.drain().cues.filter(c => c.kind === 'water-entry'))
    }
    assert.ok(run.player.waterMotion || run.player.x > 800, `it went into the water, at ${run.player.x}, ${run.player.y}`)
    return { splashes: worldEffects(run).filter(e => e.kind === 'splash'), sounds }
  }
  for (const move of [.3, .6]) assert.deepEqual(wade(move), { splashes: [], sounds: [] }, `walking in at ${move}`)
  const run = wade(1)
  assert.ok(run.splashes.length === 1 && run.splashes[0].strength < .1, `running in: ${run.splashes.map(e => e.strength)}`)
  assert.equal(splashEnergy(SPLASH_MIN_SPEED, 60), 0)
  assert.ok(splashEnergy(250, 60) > 0, 'a hop in splashes')
})

test('a harder entry throws a bigger splash: taller, wider sheets and more drops, thrown higher and falling back later', () => {
  const measure = speed => {
    const run = { activeTime: 0, waterEffectsEnabled: true, waterSurface: { enabled: true } }, e = effect('splash', 0, { strength: splashEnergy(speed, 60) })
    recordWorldEffect(run, e)
    let sheet = 0, spread = 0, spray = 0, drops = 0, last = 0
    for (let time = 0; time < 2; time += 1 / 120) {
      run.activeTime = time
      const { ctx, calls } = recorder(); drawSplashes(ctx, run)
      if (calls.length) last = time
      // Each lobe's tip is the end of its first curve.
      for (const c of calls.filter(c => c[0] === 'quadraticCurveTo')) { sheet = Math.max(sheet, 400 - c[4]); spread = Math.max(spread, Math.abs(c[3] - 500)) }
      const specks = calls.filter(c => c[0] === 'fillRect')
      drops = Math.max(drops, specks.length)
      for (const c of specks) spray = Math.max(spray, 400 - c[2])
    }
    return { sheet, spread, spray, drops, last, life: worldEffectLife(e) }
  }
  // A gentle drop in, a short drop, a jump down from a deck, a long fall. The slower two last the shortest splash's time.
  const splashes = [250, 650, 900, 1200].map(measure)
  for (let i = 1; i < splashes.length; i++) for (const key of ['sheet', 'spread', 'spray', 'drops', 'last'])
    assert.ok(splashes[i][key] > splashes[i - 1][key] || key === 'last' && i === 1 && splashes[i][key] === splashes[i - 1][key],
      `${key}: ${splashes.map(s => s[key].toFixed?.(2) ?? s[key])}`)
  assert.equal(splashes[1].life, WORLD_EFFECT_LIFE.splash, 'a short drop\'s splash is as every splash used to be')
  assert.ok(splashes[3].sheet > 2 * splashes[1].sheet, 'a long fall throws a crown more than twice as tall')
  assert.ok(splashes.every(s => s.last < s.life), 'each is gone when its time is up')
  // In play, the splash follows the fall.
  const fall = drop => worldEffects(play(l => {
    l.gravityPlates = [{ id: 'pool', effect: 'water', power: 'always', x: 400, y: 1500, w: 1000, h: 420, gravity: -1 }]
    l.height = 2000; l.floor = 1950; l.entrance = { x: 600, y: 1500 - drop }
  }, 4)).find(e => e.kind === 'splash').strength
  const [hop, deck, tower] = [40, 200, 1200].map(fall)
  assert.ok(hop < 1 && hop < deck && deck < tower && tower > 2.4, `splash strengths ${hop}, ${deck}, ${tower}`)
})

test('splash drops stay above the waterline and are gone within 0.6 s; reduced water effects draw none', () => {
  const run = { activeTime: 0, waterEffectsEnabled: true, waterSurface: { enabled: true } }
  recordWorldEffect(run, effect('splash'))
  let drops = 0
  for (let time = 0; time <= WORLD_EFFECT_LIFE.splash + .05; time += 1 / 60) {
    run.activeTime = time
    const { ctx, calls } = recorder(); drawSplashes(ctx, run)
    for (const call of calls.filter(c => c[0] === 'fillRect')) {
      drops++
      assert.equal(call[5], SPLASH_COLOR)
      assert.ok(call[2] + call[4] / 2 <= 400 + 1e-9, 'not below the waterline')
    }
    if (time > WORLD_EFFECT_LIFE.splash) assert.equal(calls.length, 0)
  }
  assert.ok(drops > 30, `${drops} drops drawn over the splash`)
  run.activeTime = .1
  const lobes = recorder(); drawSplashes(lobes.ctx, run)
  assert.equal(lobes.calls.filter(c => c[0] === 'quadraticCurveTo').length, 4, 'two lobes')
  run.waterSurface.enabled = false
  const reduced = recorder(); drawSplashes(reduced.ctx, run)
  assert.equal(reduced.calls.length, 0)
})

/** Drops the player beside a tall wall, holding toward it, with the sound observer watching as the game does. */
function wallSlide(change = () => {}, move = 1, seconds = 1.2) {
  const level = blankTrial()
  level.platforms = [{ x: 700, y: 0, w: 80, h: 920 }]
  level.entrance = { x: 700 - 13, y: 150 }
  change(level)
  const run = createRun(level), audio = new JumpingAudioState(), frames = []
  audio.reset(run.player, run)
  for (let time = 0; time < seconds; time += STEP) {
    stepRun(run, { ...NEUTRAL_INPUT, move }); audio.step(run.player, run, STEP)
    const loops = audio.drain().loops.filter(l => l.kind === 'wall-slide')
    frames.push({ braced: !!run.player.wallBrace?.active, vy: run.player.vy, grounded: run.player.grounded, loops })
  }
  return { run, frames, scrapes: worldEffects(run).filter(e => e.kind === 'wall-slide') }
}

test('sliding down a wall in the brace scrapes: a rising rasp, a dust trail up the face, and sparks off stone or steel', () => {
  const { run, frames, scrapes } = wallSlide()
  assert.ok(frames.some(f => f.braced && f.vy > 400), 'the robot braces and slides down the wall')
  // The rasp starts once the slide is moving and brightens as it quickens.
  const scraping = frames.filter(f => f.loops.length)
  assert.ok(scraping.length > 10, `${scraping.length} frames of scrape`)
  assert.ok(frames.every(f => !f.loops.length || f.braced && f.vy > WALL_SLIDE_MIN_SPEED), 'only while braced and sliding down')
  assert.ok(scraping.at(-1).loops[0].pace > scraping[0].loops[0].pace)
  assert.equal(frames.at(-1).loops.length, 0, 'silent once landed')
  // Puffs sit on the face, at the hands' and feet's heights in turn, shed one after another up the slide's path.
  assert.ok(scrapes.length >= 4, `${scrapes.length} puffs`)
  for (const e of scrapes) {
    assert.ok(Math.abs(e.x - 700) < .2, `on the face, at ${e.x}`)
    assert.equal(e.up, 1); assert.ok(Math.abs(Math.cos(e.angle) + 1) < 1e-9, 'facing out of the wall')
    assert.equal(e.size, 60)
  }
  assert.ok(scrapes.every((e, i) => i === 0 || e.time > scrapes[i - 1].time))
  assert.ok(scrapes.some(e => (e.sparks ?? 0) > 0), 'concrete throws sparks once the slide is quick')
  assert.ok(scrapes.every(e => !e.sparks || e.strength > WALL_SLIDE_SPARK_STRENGTH), 'but not at a crawl')
  const rasp = pace => loopTone({ kind: 'wall-slide', pace, size: 0, volume: 1, pan: 0 })
  assert.ok(rasp(1).cutoff > rasp(0).cutoff && rasp(1).frequency > rasp(0).frequency, 'brighter and higher as it quickens')
  assert.ok(rasp(.5).cutoff < loopTone({ kind: 'slide', pace: .5, size: 0, volume: 1, pan: 0 }).cutoff, 'a soft slide, no brighter than feet on a slope')
  assert.ok(rasp(1).body < .05, 'with only a faint scrape under it')
  assert.ok(wallSlideStrength(WALL_SLIDE_MIN_SPEED) === 0 && wallSlideStrength(WALL_SLIDE_FULL_SPEED) === 1)
  // An earth wall scrapes and sheds dust, but has nothing hard enough to spark.
  const earth = wallSlide(l => { l.platforms[0].material = 'earth' }).scrapes
  assert.ok(earth.length >= 4 && earth.every(e => !e.sparks), 'no sparks off earth')
  // The other side mirrors it.
  const left = wallSlide(l => { l.platforms = [{ x: 300, y: 0, w: 80, h: 920 }]; l.entrance = { x: 380 + 13, y: 150 } }, -1).scrapes
  assert.ok(left.length >= 4 && left.every(e => Math.abs(e.x - 380) < .2 && Math.abs(Math.cos(e.angle) - 1) < 1e-9))
})

test('sliding down Exit\'s steep column with the hands braced on it rasps as a wall slide, not as feet on a slope', () => {
  for (const side of [-1, 1]) {
    const run = createRun(columnSlideLevel(side)), audio = new JumpingAudioState(), kinds = new Set()
    run.started = true; audio.reset(run.player, run)
    for (let i = 0; i < 160; i++) {
      stepRun(run, { ...NEUTRAL_INPUT, move: i < 12 ? -side : side, jump: i < 18 }); audio.step(run.player, run, STEP)
      for (const loop of audio.drain().loops) if (loop.kind.includes('slide')) kinds.add(loop.kind)
    }
    assert.deepEqual([...kinds], ['wall-slide'], `side ${side}`)
    const scrapes = worldEffects(run).filter(e => e.kind === 'wall-slide')
    assert.ok(scrapes.length >= 3 && scrapes.every(e => Math.sign(Math.cos(e.angle)) === -side), `side ${side}: ${scrapes.length} puffs`)
  }
})

test('falling past a wall without bracing on it leaves no scrape', () => {
  const away = wallSlide(() => {}, 0)
  assert.ok(away.frames.every(f => !f.loops.length) && away.scrapes.length === 0, 'not braced')
})

test('a wall scrape draws faint dust against the face, and emissive sparks over the body that throw them', () => {
  const run = { activeTime: .05 }
  recordWorldEffect(run, effect('wall-slide', 0, { angle: Math.PI, strength: .8, sparks: 1, speed: 900 }))
  const dust = recorder(); drawImpactEffects(dust.ctx, run)
  const fills = dust.calls.filter(c => c[0] === 'fill'), puffs = dust.calls.filter(c => c[0] === 'ellipse')
  assert.ok(fills.length === 3 && fills.every(c => c[1] === IMPACT_DUST_COLOR && c[2] <= .05), `faint dust: ${fills.map(c => c[2])}`)
  assert.ok(puffs.every(c => Math.abs(Math.abs(c[5]) - Math.PI / 2) < 1e-9), 'flattened against the face')
  assert.ok(puffs.every(c => c[1] <= 500), 'off the wall, on the open side')
  const exposures = [], sparks = recorder()
  drawSparkEffects(sparks.ctx, run, (_ctx, exposure, draw) => { exposures.push(exposure); draw() })
  assert.deepEqual(exposures, [1], 'their own light')
  const streaks = sparks.calls.filter(c => c[0] === 'fill')
  assert.equal(streaks.length, 4, 'a full-strength scrape throws a few')
  assert.ok(streaks.every(c => c[1] === SPARK_COLOR))
  assert.ok(sparks.calls.filter(c => c[0] === 'lineTo').every(c => c[1] < 500), 'thrown out from the wall')
  assert.ok(sparks.calls.filter(c => c[0] === 'lineTo').every(c => c[2] > 400), "carried on down with the slide")
  const again = recorder(); drawSparkEffects(again.ctx, run)
  assert.deepEqual(again.calls, sparks.calls, 'evaluated from gameplay time, never random')
  const plain = { activeTime: .05 }; recordWorldEffect(plain, effect('wall-slide', 0, { angle: Math.PI }))
  const none = recorder(); drawSparkEffects(none.ctx, plain)
  assert.equal(none.calls.length, 0, 'no sparks off a soft face')
  run.activeTime = WORLD_EFFECT_LIFE['wall-slide'] + .01
  const after = recorder(); drawImpactEffects(after.ctx, run); drawSparkEffects(after.ctx, run)
  assert.equal(after.calls.length, 0, 'gone once their time is up')
})

test('a robot running flat out strikes a few sparks back off a stone or steel floor with each step; a walk or earth does not', () => {
  const runAcross = (move, change = () => {}) => {
    const level = blankTrial(); change(level)
    const run = createRun(level), audio = new JumpingAudioState(), steps = []
    audio.reset(run.player, run)
    for (let i = 0; i < 180; i++) {
      stepRun(run, { ...NEUTRAL_INPUT, move }); audio.step(run.player, run, STEP); audio.drain()
      const last = worldEffects(run).filter(e => e.kind === 'step-sparks').at(-1)
      if (last && last.time === run.activeTime) steps.push({ e: last, x: run.player.x, y: run.player.y, vx: run.player.vx })
    }
    return steps
  }
  const steps = runAcross(1)
  assert.ok(steps.length >= 3, `${steps.length} sparking steps`)
  for (const { e, x, y } of steps) {
    assert.ok(Math.abs(e.x - x) < 30 && Math.abs(e.y - y) < 4, `at a foot: ${e.x - x}, ${e.y - y}`)
    assert.ok(e.sparks > 0 && e.sparks <= .5, 'a few, smaller than a hard wall slide')
    assert.ok(e.speed < 0 && e.follow > RUN_SPARK_SPEED, 'thrown back against the run')
    assert.ok(Math.abs(Math.sin(e.angle) + 1) < 1e-6, 'up off the floor')
  }
  assert.ok(runAcross(-1).every(({ e }) => e.speed > 0), 'and the other way')
  assert.equal(runAcross(.5).length, 0, 'not at a walk')
  assert.equal(runAcross(1, l => { l.platforms = [{ x: 0, y: 880, w: 1800, h: 40, material: 'earth' }]; l.entrance = { x: 160, y: 880 } }).length, 0, 'not on earth')
  assert.equal(runSparkStrength(RUN_SPARK_SPEED), 0)
  // Drawn as sparks only, behind the running foot and above the floor.
  const run = { activeTime: .04 }; recordWorldEffect(run, steps[0].e); run.activeTime = steps[0].e.time + .04
  const dust = recorder(); drawImpactEffects(dust.ctx, run)
  assert.equal(dust.calls.length, 0, 'no dust')
  const sparks = recorder({ e: 500 - steps[0].e.x, f: 400 - steps[0].e.y }); drawSparkEffects(sparks.ctx, run)
  const points = sparks.calls.filter(c => c[0] === 'lineTo')
  // Each streak is a quad: tail, head, head, tail. Its tail reaches back toward the foot, as the view follows the run.
  const heads = points.filter((_, i) => i % 3 < 2)
  assert.ok(heads.length >= 4 && heads.every(c => c[1] < steps[0].e.x && c[2] < steps[0].e.y), JSON.stringify(heads.map(c => [c[1] - steps[0].e.x, c[2] - steps[0].e.y])))
})
