import test from 'node:test'
import assert from 'node:assert/strict'
import { JumpingAudioState, soundPosition, surfaceOf } from '../src/games/jumping/audioState.ts'
import { loopTone } from '../src/games/jumping/sound.ts'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { repulseProp } from '../src/games/jumping/propPhysics.ts'
import { blankTrial } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT, STEP } from '../src/games/jumping/model.ts'

function setup(change = () => {}) {
  const level = blankTrial(); change(level)
  const run = createRun(level), audio = new JumpingAudioState()
  audio.reset(run.player, run)
  const step = (input = NEUTRAL_INPUT) => { stepRun(run, input); audio.step(run.player, run, STEP); return audio.drain() }
  return { run, audio, step }
}

test('footsteps follow planted feet: walking makes steps, standing and airborne travel do not', () => {
  const { run, step } = setup(), cues = []
  for (let i = 0; i < 120; i++) assert.equal(step().cues.length, 0)
  for (let i = 0; i < 150; i++) cues.push(...step({ ...NEUTRAL_INPUT, move: 1 }).cues)
  assert.ok(cues.filter(c => c.kind === 'footstep').length >= 4, JSON.stringify(cues))
  for (let i = 0; i < 80; i++) step()
  for (let i = 0; i < 120; i++) assert.equal(step().cues.length, 0)
  assert.equal(step({ ...NEUTRAL_INPUT, jump: true }).cues.length, 0)
  step()
  assert.equal(run.player.grounded, false)
  for (let i = 0; i < 30; i++) assert.equal(step({ ...NEUTRAL_INPUT, move: 1 }).cues.length, 0)
  let landings = 0
  for (let i = 0; i < 160; i++) landings += step().cues.filter(c => c.kind === 'footstep').length
  assert.ok(landings >= 1)
})

test('carried feet, sliding feet and a respawn never become phantom footsteps', () => {
  const { run, audio } = setup(), p = run.player
  p.anim.footwork = { feet: [{ planted: false }, { planted: true }] }
  p.contacts = { motion: { speed: 0 } }; audio.reset(p, run)
  p.y -= 1; p.anim.footwork.feet[0].planted = true
  audio.step(p, run, STEP); assert.equal(audio.drain().cues.length, 0)
  p.anim.footwork.feet[0].planted = false; p.contacts.motion.speed = 120; p.sliding = { active: true }
  audio.step(p, run, STEP); p.anim.footwork.feet[0].planted = true
  audio.step(p, run, STEP); assert.equal(audio.drain().cues.length, 0)
  p.sliding = null; p.grounded = false; p.vy = 500; audio.reset(p, run)
  p.y -= 500; p.grounded = true
  audio.step(p, run, STEP); assert.equal(audio.drain().cues.length, 0)
})

test('props sound only in ground contact with actual rolling or sliding, not when carried or blocked', () => {
  const { run, audio } = setup(l => { l.props = [{ kind: 'ball', x: 350, y: 890, size: 60 }, { kind: 'box', x: 500, y: 890, size: 60 }] })
  const observe = () => { audio.step(run.player, run, STEP); return audio.drain().loops }
  assert.equal(observe().length, 0)
  for (const b of run.props) { b.vx = 80; b.x += 80 * STEP }
  assert.deepEqual(observe().map(l => l.kind), ['ball', 'box'])
  // Solver forces without displacement must not keep a scrape running.
  assert.equal(observe().length, 0)
  for (const b of run.props) { b.grounded = false; b.x += 80 * STEP }
  assert.equal(observe().length, 0)
  for (const b of run.props) { b.grounded = true; b.vx = 0; b.y -= 130 * STEP }
  assert.equal(observe().length, 0)
  run.props[0].angle += .05
  assert.equal(observe()[0].kind, 'ball')
})

test('falling balls and boxes sound once on landing, with harder drops making stronger impacts', () => {
  for (const kind of ['ball', 'box']) for (const size of [30, 68, 200]) {
    const strengths = []
    for (const drop of [20, 300]) {
      const { run, step } = setup(l => { l.props = [{ kind, x: 450, y: l.floor - drop, size }] })
      run.started = true
      const impacts = []
      for (let i = 0; i < 400; i++) {
        const wasGrounded = run.props[0].grounded, frame = step()
        for (const cue of frame.cues) {
          assert.equal(cue.kind, `${kind}-impact`)
          assert.equal(cue.size, size)
          assert.ok(!wasGrounded && run.props[0].grounded, 'impact coincides with the landing')
          impacts.push(cue)
        }
      }
      assert.equal(impacts.length, 1, `${kind}, size ${size}, drop ${drop}: one impact without settling chatter`)
      assert.ok(impacts[0].volume > 0)
      strengths.push(impacts[0].strength)
    }
    assert.ok(strengths[1] > strengths[0], `${kind}, size ${size}: a longer fall sounds harder`)
  }
})

test('props also make landing sounds on platforms, elevators and supported boxes', () => {
  for (const kind of ['ball', 'box']) for (const support of ['terrain', 'elevator', 'box']) {
    const surface = support === 'box' ? 800 : 600
    const { run, step } = setup(l => {
      l.props = [{ kind, x: 450, y: surface - 200, size: 68 }]
      if (support === 'terrain') l.platforms = [{ x: 300, y: surface, w: 300, h: 20 }]
      if (support === 'elevator') l.mechanisms = [{ id: 'lift', kind: 'lift', x: 300, y: surface, w: 300, h: 20, travel: 200 }]
      if (support === 'box') l.props.push({ kind: 'box', x: 450, y: 920, size: 120 })
    })
    run.started = true
    const impacts = []
    for (let i = 0; i < 400; i++) impacts.push(...step().cues)
    assert.equal(impacts.length, 1, `${kind} on ${support}`)
    assert.equal(impacts[0].kind, `${kind}-impact`)
    assert.ok(Math.abs(run.props[0].y - surface) < 1)
  }
})

test('a tumbling box landing emits one combined impact; quiet contacts, transport and reset stay silent', () => {
  for (const kind of ['box', 'ball']) {
    const { run, audio } = setup(l => { l.props = [{ kind, x: 450, y: 920, size: 40 }] })
    const prop = run.props[0], observe = () => { audio.step(run.player, run, STEP); return audio.drain().cues }
    prop.grounded = false; prop.vy = 500; prop.angularVelocity = 8; audio.reset(run.player, run)
    prop.grounded = true; prop.vy = 0; prop.angle += .2; prop.angularVelocity = 0
    assert.deepEqual(observe().map(c => c.kind), [`${kind}-impact`])
    for (let i = 0; i < 30; i++) assert.deepEqual(observe(), [])
    audio.reset(run.player, run); assert.deepEqual(observe(), [])
    // A tiny support-contact flicker is too slow to make a landing thud.
    prop.grounded = false; prop.vy = 15; observe()
    prop.grounded = true; prop.vy = 0; assert.deepEqual(observe(), [])
    for (let i = 0; i < 30; i++) { prop.y += 1; assert.deepEqual(observe(), [], 'transport is not a landing') }
    prop.grounded = false; prop.vy = 500; observe()
    prop.y -= 300; prop.grounded = true; prop.vy = 0
    assert.deepEqual(observe(), [], 'teleports do not sound like collisions')
  }
})

test('pushed small boxes knock once per new edge in either direction, while large sliding boxes keep scraping', () => {
  for (const size of [30, 40, 50, 100]) for (const direction of [-1, 1]) {
    const { run, step } = setup(l => {
      l.width = 4000; l.goal.x = 3000
      l.props = [{ kind: 'box', x: 800, y: 920, size }]
      l.entrance.x = 800 - direction * (size / 2 + 40)
    })
    const impacts = [], scrape = []
    for (let i = 0; i < 600; i++) {
      const frame = step({ ...NEUTRAL_INPUT, move: direction }), b = run.props[0]
      for (const cue of frame.cues.filter(c => c.kind === 'box-impact')) {
        const edge = Math.round(b.angle / (Math.PI / 2))
        assert.ok(b.grounded)
        assert.ok(Math.abs(b.angle - edge * Math.PI / 2) < .06, 'knock aligns with the next edge landing')
        assert.equal(cue.size, size)
        impacts.push(edge)
      }
      if (i > 120) scrape.push(frame.loops.find(l => l.kind === 'box')?.volume ?? 0)
    }
    if (size < 60) {
      assert.ok(impacts.length >= 4, `${size}, ${direction}: ${impacts}`)
      assert.equal(new Set(impacts).size, impacts.length, 'no repeated knock from settling on one face')
      assert.ok(scrape.reduce((sum, v) => sum + v, 0) / scrape.length < .25, 'tumbling leaves only a quiet intermittent scrape')
    } else {
      assert.deepEqual(impacts, [])
      assert.ok(scrape.some(v => v > .5), 'flat sliding retains its existing scrape')
    }
  }
})

test('airborne rotation, resting jitter, transport, reset and teleports do not create box knocks', () => {
  const { run, audio } = setup(l => { l.props = [{ kind: 'box', x: 350, y: 920, size: 40 }] })
  const box = run.props[0]
  const observe = () => { audio.step(run.player, run, STEP); return audio.drain() }
  for (let i = 0; i < 100; i++) {
    box.angle = i % 2 ? .002 : -.002; box.angularVelocity = i % 2 ? 2 : 0
    assert.deepEqual(observe().cues, [])
  }
  box.grounded = false; box.angle = .8; box.angularVelocity = 6; observe()
  box.angle = .9; box.angularVelocity = 0
  assert.deepEqual(observe().cues, [], 'decelerating while airborne is not an impact')
  audio.reset(run.player, run)
  box.grounded = true; box.angle += .001
  assert.deepEqual(observe().cues, [], 'resume discards previous angular travel')
  box.angularVelocity = 6; observe(); box.x += 400; box.angle += .6; box.angularVelocity = 0
  assert.deepEqual(observe().cues, [], 'relocation is not a collision')
  box.angle = 0; audio.reset(run.player, run)
  for (let i = 0; i < 50; i++) {
    box.x += 1; box.y -= 1
    const { loops, cues } = observe()
    assert.deepEqual({ loops, cues }, { loops: [], cues: [] }, 'being carried is silent')
  }
})

test('gate direction follows motion for both orientations; a waiting or blocked elevator is silent', () => {
  const { run, audio } = setup(l => { l.mechanisms = [
    { id: 'vertical', kind: 'gate', x: 500, y: 720, w: 20, h: 200, travel: 200 },
    { id: 'horizontal', kind: 'gate', orientation: 'horizontal', flipX: true, x: 700, y: 700, w: 200, h: 20, travel: 200 },
    { id: 'lift', kind: 'lift', x: 900, y: 900, w: 100, h: 20, travel: 300 },
  ] })
  const observe = () => { audio.step(run.player, run, STEP); return audio.drain().loops }
  for (const m of run.mechanisms) m.active = true
  assert.equal(observe().length, 0)
  run.mechanisms[0].y -= 1; run.mechanisms[1].x += 1; run.mechanisms[2].y -= 1
  assert.deepEqual(observe().map(l => l.kind), ['gate-open', 'gate-open', 'elevator'])
  run.mechanisms[0].y += .5; run.mechanisms[1].x -= .5
  assert.deepEqual(observe().map(l => l.kind), ['gate-close', 'gate-close'])
  assert.equal(observe().length, 0)
})

test('switch and goal activation are single cues; light alone does not play timer pause', () => {
  const { run, audio } = setup(l => { l.goal = { x: 300, y: 920, power: 'switched', id: 'exit' }; l.triggers = [{ x: 200, y: 920, w: 60, mode: 'touch', targets: [] }] })
  run.triggers[0].active = true; run.goalLit = true
  audio.step(run.player, run, STEP)
  assert.deepEqual(audio.drain().cues.map(c => c.kind), ['switch', 'switch'])
  for (let i = 0; i < 120; i++) { audio.step(run.player, run, STEP); assert.equal(audio.drain().cues.length, 0) }
  run.triggers[0].active = false; audio.step(run.player, run, STEP)
  run.triggers[0].active = true; audio.step(run.player, run, STEP)
  assert.equal(audio.drain().cues.length, 1)
})

test('landed player and Rbot shoves make one physical impact cue each, without a repulsor blast', () => {
  const { run, audio } = setup(l => { l.robots = [{ kind: 'repulsor', x: 450, y: 920, left: 26, right: 1774 }] })
  run.player.shoves++
  audio.step(run.player, run, STEP)
  assert.deepEqual(audio.drain().cues.map(cue => cue.kind), ['shove'])
  run.robots[0].actor.shoves++
  audio.step(run.player, run, STEP)
  assert.deepEqual(audio.drain().cues.map(cue => cue.kind), ['shove'])
  audio.step(run.player, run, STEP); assert.deepEqual(audio.drain().cues, [])
  audio.reset(run.player, run); audio.step(run.player, run, STEP); assert.deepEqual(audio.drain().cues, [])
})

test('exit opening stays equally audible across the level while retaining its direction', () => {
  for (const [x, y] of [[6200, 7800], [200, 7800], [11800, 7800], [6000, 200]]) {
    const { run, audio } = setup(l => {
      l.width = 12000; l.height = 8000; l.floor = 7800; l.entrance = { x: 6000, y: 7800 }
      l.goal = { x, y, power: 'switched', id: 'exit' }
    })
    run.goalLit = true; audio.step(run.player, run, STEP)
    const cues = audio.drain().cues
    assert.equal(cues.length, 1)
    assert.equal(cues[0].kind, 'switch')
    assert.equal(cues[0].volume, 1, `exit at ${x}, ${y} is not attenuated by distance`)
    assert.equal(cues[0].strength, 1)
    assert.equal(cues[0].pan, soundPosition(x, y, run.player).pan)
    audio.step(run.player, run, STEP); assert.deepEqual(audio.drain().cues, [])
    run.goalLit = false; audio.step(run.player, run, STEP); assert.deepEqual(audio.drain().cues, [])
    run.goalLit = true; audio.step(run.player, run, STEP); assert.equal(audio.drain().cues.length, 1)
    audio.reset(run.player, run); audio.step(run.player, run, STEP); assert.deepEqual(audio.drain().cues, [])
  }
})

test('exit opening is heard even when nearby impacts fill the bounded cue queue', () => {
  const { run, audio } = setup(l => {
    l.width = 12000; l.goal = { x: 11800, y: 920, power: 'switched', id: 'exit' }
    l.props = Array.from({ length: 12 }, (_, i) => ({ kind: 'box', x: 400 + i * 50, y: 920, size: 30 }))
  })
  for (const prop of run.props) { prop.grounded = false; prop.vy = 600 }
  audio.reset(run.player, run)
  for (const prop of run.props) { prop.grounded = true; prop.vy = 0 }
  run.goalLit = true; audio.step(run.player, run, STEP)
  const cues = audio.drain().cues
  assert.equal(cues.length, 8)
  assert.equal(cues[0].kind, 'switch', 'exit activation is ahead of ordinary positional sounds')
  assert.equal(cues[0].volume, 1)
  assert.equal(cues.filter(cue => cue.kind === 'switch').length, 1)
})

test('stopwatches, extensions and entering the exit each cue once; reset/resume never replay them', () => {
  const { run, audio, step } = setup(l => { l.pickups = [{ kind: 'stopwatch', x: 160, y: 888 }] })
  assert.deepEqual(step().cues.map(c => c.kind), ['timer-paused'])
  for (let i = 0; i < 80; i++) assert.equal(step().cues.length, 0)
  run.timeStopRemaining += 10; audio.step(run.player, run, STEP)
  assert.deepEqual(audio.drain().cues.map(c => c.kind), ['timer-paused'])
  run.exit = { elapsed: 0, fromX: 160, toX: 200 }; audio.step(run.player, run, STEP)
  assert.deepEqual(audio.drain().cues.map(c => c.kind), ['timer-paused'])
  audio.reset(run.player, run); audio.step(run.player, run, STEP)
  assert.equal(audio.drain().cues.length, 0)
  assert.equal(audio.drain().cues.length, 0)
})

test('large balls sound lower, gate closing is lower, and distant sounds fade out in either direction', () => {
  const loop = { kind: 'ball', pace: .5, size: 30 }
  assert.ok(loopTone({ ...loop, size: 200 }).frequency < loopTone(loop).frequency)
  assert.ok(loopTone({ ...loop, kind: 'gate-close' }).frequency < loopTone({ ...loop, kind: 'gate-open' }).frequency)
  const listener = { x: 0, y: 30 }
  assert.equal(soundPosition(0, 0, listener).volume, 1)
  assert.equal(soundPosition(1500, 0, listener).volume, 0)
  assert.ok(soundPosition(-200, 0, listener).pan < 0)
  assert.ok(soundPosition(200, 0, listener).pan > 0)
  assert.ok(soundPosition(200, 0, listener).volume > soundPosition(800, 0, listener).volume)
})

test('ball size lowers both the rolling texture and resonance while preserving the default sound', () => {
  for (const pace of [0, .5, 1]) {
    const tone = size => loopTone({ kind: 'ball', pace, size })
    assert.deepEqual(tone(68), { frequency: 105 - 68 * .28 + pace * 28, cutoff: 240 + pace * 260,
      playbackRate: .65 + pace * .8, body: .12, texture: 1, volume: .12 })
    for (const [small, large] of [[30, 68], [68, 100], [100, 160], [160, 200]]) {
      for (const property of ['frequency', 'cutoff', 'playbackRate']) assert.ok(tone(large)[property] < tone(small)[property],
        `${property} decreases from size ${small} to ${large} at pace ${pace}`)
    }
    assert.ok(tone(200).cutoff < tone(68).cutoff * .65, 'the dominant texture has a substantial change at the largest size')
  }
})

test('Rbot footsteps follow its actual planted feet while it approaches the player', () => {
  const { run, step } = setup(level => {
    level.robots = [{ kind: 'repulsor', x: 1300, y: 920, left: 26, right: 1774 }]
  })
  const steps = []
  for (let i = 0; i < 180; i++) steps.push(...step().cues.filter(cue => cue.kind === 'robot-footstep'))
  assert.ok(steps.length >= 3, JSON.stringify(steps))
  assert.ok(steps.length < 16, 'plants, rather than physics ticks, set the cadence')
  assert.ok(run.robots[0].x < 1150, 'the real hunter motor advanced')
  assert.ok(steps.every(cue => cue.pan > 0 && cue.volume > 0 && cue.volume < 1), 'footfalls come from the bot and fade with distance')
})

test('Rbot lands hard with one heavier thump, and softly as a step, with silent idle, airborne, carried and reset poses', () => {
  const { run, audio } = setup(level => { level.robots = [{ kind: 'repulsor', x: 700, y: 920, left: 26, right: 1774 }] })
  const robot = run.robots[0], actor = robot.actor
  const observe = () => { robot.x = actor.x; robot.y = actor.y; audio.step(run.player, run, STEP); return audio.drain() }
  const sounds = cues => cues.filter(c => c.kind === 'robot-footstep' || c.kind === 'robot-landing')
  actor.anim.footwork = { feet: [{ planted: false }, { planted: true }] }
  actor.contacts = { motion: { speed: 0 } }; audio.reset(run.player, run)
  actor.anim.footwork.feet[0].planted = true; actor.y -= 1
  assert.equal(sounds(observe().cues).length, 0, 'transport and idle feet stay silent')
  for (const [fall, kind] of [[600, 'robot-landing'], [300, 'robot-footstep']]) {
    actor.grounded = false; actor.vy = fall; actor.anim.footwork.feet[0].planted = false
    assert.equal(sounds(observe().cues).length, 0, 'airborne')
    actor.grounded = true; actor.vy = 0; actor.anim.footwork.feet[0].planted = true
    const landed = sounds(observe().cues)
    assert.deepEqual(landed.map(c => c.kind), [kind], `a ${fall} unit/s landing`); assert.ok(landed[0].strength >= .7)
    // Standing still until the step cooldown has passed.
    for (let i = 0; i < 20; i++) assert.equal(sounds(observe().cues).length, 0)
  }
  actor.grounded = false; actor.vy = 600; audio.reset(run.player, run)
  actor.y -= 400; actor.grounded = true
  assert.equal(sounds(observe().cues).length, 0, 'teleporting does not make a landing sound')
})

test('steps and landings carry the surface underfoot', () => {
  const FLOOR = blankTrial().entrance.y
  for (const [material, groundCover, surface] of [[undefined, undefined, 'stone'], ['chalk', undefined, 'stone'], ['steel', undefined, 'metal'],
    ['earth', undefined, 'earth'], ['earth', 'grass', 'grass'], ['stone', 'none', 'stone']]) {
    const { step } = setup(level => {
      level.platforms = [{ x: 200, y: FLOOR - 100, w: 1200, h: 100, ...material ? { material } : {}, ...groundCover ? { groundCover } : {} }]
      level.entrance = { x: 600, y: FLOOR - 340 }
    })
    const sounds = kinds => cues => cues.filter(c => kinds.includes(c.kind))
    const landed = [], walked = []
    for (let i = 0; i < 240; i++) landed.push(...sounds(['landing', 'footstep'])(step().cues))
    for (let i = 0; i < 150; i++) walked.push(...sounds(['footstep'])(step({ ...NEUTRAL_INPUT, move: 1 }).cues))
    assert.deepEqual(landed.map(c => [c.kind, c.surface]), [['landing', surface]], `${material}/${groundCover}`)
    assert.ok(walked.length >= 3 && walked.every(c => c.surface === surface), `${material}/${groundCover}: ${JSON.stringify(walked)}`)
  }
  const platform = { x: 0, y: 0, w: 10, h: 10 }
  assert.equal(surfaceOf({ id: 'prop:0', platform, prop: { kind: 'box' } }), 'wood')
  assert.equal(surfaceOf({ id: 'prop:1', platform, prop: { kind: 'ball' } }), 'rubber')
  for (const id of ['mechanism:2', 'bus', 'player']) assert.equal(surfaceOf({ id, platform }), 'metal', id)
  assert.equal(surfaceOf({ id: 'robot:0:1', platform, robot: {} }), 'metal')
  assert.equal(surfaceOf({ id: 'force-field:0', platform }), undefined)
  assert.equal(surfaceOf(undefined), undefined)
})

test('a crate or ball striking a surface carries that surface', () => {
  const FLOOR = blankTrial().entrance.y
  const impacts = (kind, change) => {
    const { step } = setup(level => { level.entrance = { x: 200, y: FLOOR }; change(level) }), cues = []
    for (let i = 0; i < 300; i++) cues.push(...step().cues.filter(c => c.kind === `${kind}-impact`))
    return cues
  }
  const ledge = material => ({ x: 400, y: FLOOR - 100, w: 400, h: 100, ...material ? { material } : {} })
  for (const kind of ['box', 'ball']) {
    for (const [material, surface] of [[undefined, 'stone'], ['steel', 'metal'], ['earth', 'earth']]) {
      const [first] = impacts(kind, level => { level.platforms = [ledge(material)]; level.props = [{ kind, size: 60, x: 600, y: FLOOR - 400 }] })
      assert.equal(first?.surface, surface, `${kind} on ${material}`)
    }
    const [onGrass] = impacts(kind, level => { level.platforms = [{ ...ledge('earth'), groundCover: 'grass' }]; level.props = [{ kind, size: 60, x: 600, y: FLOOR - 400 }] })
    assert.equal(onGrass?.surface, 'grass', `${kind} on grass`)
  }
  // A crate dropped onto a resting crate strikes wood; the one below landed on the floor.
  const stacked = impacts('box', level => { level.props = [{ kind: 'box', size: 60, x: 600, y: FLOOR }, { kind: 'box', size: 40, x: 600, y: FLOOR - 400 }] })
  assert.ok(stacked.some(c => c.surface === 'wood' && c.size === 40), JSON.stringify(stacked))
})

test('a hard landing makes one landing thump instead of a step, harder falls stronger; a small hop lands as a step', () => {
  const FLOOR = blankTrial().entrance.y
  const land = drop => {
    const { step } = setup(level => { level.entrance = { x: 600, y: FLOOR - drop } }), cues = []
    for (let i = 0; i < 240; i++) cues.push(...step().cues.filter(c => c.kind === 'footstep' || c.kind === 'landing'))
    return cues
  }
  const [moderate] = land(240), [hard] = land(600)
  assert.equal(land(240).length, 1); assert.equal(moderate.kind, 'landing')
  assert.equal(hard.kind, 'landing'); assert.ok(hard.strength > moderate.strength, `${hard.strength} > ${moderate.strength}`)
  assert.deepEqual(land(60).map(c => c.kind), ['footstep'], 'a step down')
})

for (const outage of ['global', 'direct']) test(`${outage} EMP suppresses Rbot steps and movement servos`, () => {
  const { run, audio } = setup(level => { level.robots = [{ kind: 'repulsor', x: 700, y: 920, left: 26, right: 1774 }] })
  const robot = run.robots[0], actor = robot.actor
  actor.anim.footwork = { feet: [{ planted: false }, { planted: true }] }
  actor.contacts = { motion: { speed: 200 } }; audio.reset(run.player, run)
  if (outage === 'global') run.empRemaining = 5
  else run.gadgets.disabled.set(robot, 5)
  actor.anim.footwork.feet[0].planted = true; actor.x += 1; robot.x = actor.x
  audio.step(run.player, run, STEP)
  assert.equal(audio.drain().cues.filter(c => c.kind === 'robot-footstep').length, 0)
  const ladder = {}, climb = { ladder, rope: null, distance: 100 }
  actor.climbing = climb; actor.grounded = false; audio.reset(run.player, run)
  actor.y -= 1; robot.y = actor.y; climb.distance += 1
  audio.step(run.player, run, STEP)
  assert.equal(audio.drain().loops.filter(loop => loop.kind === 'robot-servo').length, 0)
})

test('Rbot climbing servos follow grip travel and pull-ups, with silent idle rope swing', () => {
  const { run, audio } = setup(level => { level.robots = [{ kind: 'repulsor', x: 700, y: 920, left: 26, right: 1774 }] })
  const robot = run.robots[0], actor = robot.actor, rope = {}, climb = { rope, ladder: null, distance: 100 }
  actor.climbing = climb; actor.grounded = false
  const observe = () => { robot.x = actor.x; robot.y = actor.y; audio.step(run.player, run, STEP); return audio.drain() }
  audio.reset(run.player, run)
  actor.y -= 1; climb.distance += 1
  assert.equal(observe().loops[0]?.kind, 'robot-servo')
  actor.x += 1
  assert.equal(observe().loops.length, 0, 'swinging without advancing the grip does not run a motor')
  climb.distance += 1
  assert.equal(observe().loops.length, 0, 'a blocked climb has no resolved movement')
  actor.climbing = null; actor.mantle = { time: .1 }; audio.reset(run.player, run)
  actor.y -= 1; actor.mantle.time += STEP
  assert.equal(observe().loops[0]?.kind, 'robot-servo')
  assert.equal(observe().loops.length, 0)
})

test('shovebot wheels sound during real patrol and charge, with speed and distance controlling the motor', () => {
  const { run, step } = setup(level => { level.robots = [{ x: 900, y: 920, left: 600, right: 1200 }] })
  const robot = run.robots[0]
  const patrol = step().loops.find(loop => loop.kind === 'shovebot')
  assert.ok(patrol && patrol.pace > 0 && patrol.volume > 0 && patrol.pan > 0)
  Object.assign(robot, { phase: 'charge', time: 0, facing: -1 })
  // Move the observer into sight without touching the chassis.
  run.player.x = robot.x - 180
  const charge = step().loops.find(loop => loop.kind === 'shovebot')
  assert.ok(charge.pace > patrol.pace)
  assert.ok(charge.volume > patrol.volume)
  assert.ok(loopTone(charge).frequency > loopTone(patrol).frequency)
})

for (const condition of ['blocked', 'carried', 'airborne', 'deactivated', 'direct EMP', 'global EMP'])
  test(`a ${condition} shovebot has no motor loop`, () => {
    const { run, audio } = setup(level => { level.robots = [{ x: 700, y: 920, left: 300, right: 1000 }] })
    const robot = run.robots[0]
    robot.vx = 100
    if (condition !== 'blocked') robot.x += 100 * STEP
    if (condition === 'carried') robot.vx = 0
    if (condition === 'airborne') robot.fallVelocity = 20
    if (condition === 'deactivated') robot.deactivated = true
    if (condition === 'direct EMP') run.gadgets.disabled.set(robot, 5)
    if (condition === 'global EMP') run.empRemaining = 5
    audio.step(run.player, run, STEP)
    assert.equal(audio.drain().loops.filter(loop => loop.kind === 'shovebot').length, 0)
  })

test('running out of time plays one power-down sound, and the switched exit announces it opened', () => {
  const { run, step } = setup(l => { l.times = { a: 1, b: 2, c: 3, d: 4 }; l.goal = { ...l.goal, id: 'exit', power: 'switched' } })
  for (let i = 0; i < 30; i++) step()
  run.elapsed = 4
  const kinds = []
  for (let i = 0; i < 60; i++) kinds.push(...step().cues.map(c => c.kind))
  assert.equal(kinds.filter(kind => kind === 'power-down').length, 1, JSON.stringify(kinds))
  assert.equal(kinds.filter(kind => kind === 'emp').length, 0, JSON.stringify(kinds))
  assert.equal(kinds.filter(kind => kind === 'switch').length, 1, JSON.stringify(kinds))
})

/** Every impact cue a level makes over these frames, with the frame it came on. */
function impactsOver(change, frames, before = () => {}) {
  const { run, step } = setup(change)
  run.started = true; before(run)
  const cues = []
  for (let i = 0; i < frames; i++) for (const cue of step().cues) if (cue.kind.endsWith('-impact')) cues.push({ ...cue, frame: i })
  return { run, cues }
}

test('a crate or ball strikes whatever it meets, whichever way its weight pulls or with none: ceilings, walls and in zero g', () => {
  for (const kind of ['box', 'ball']) {
    // Falling up onto a ceiling, under an inverted plate.
    const up = impactsOver(l => {
      l.platforms = [{ x: 300, y: 300, w: 400, h: 20 }]
      l.gravityPlates = [{ id: 'up', x: 300, y: 320, w: 400, h: 500, gravity: -1, power: 'always' }]
      l.props = [{ kind, x: 450, y: 700, size: 68 }]
    }, 300)
    assert.equal(up.cues.length, 1, `${kind}: one knock on the ceiling`); assert.equal(up.cues[0].kind, `${kind}-impact`)
    // Pulled sideways into a steel wall by a wall emitter.
    const side = impactsOver(l => {
      l.platforms = [{ x: 620, y: 300, w: 40, h: 600, material: 'steel' }]
      l.gravityPlates = [{ id: 'side', x: 120, y: 300, w: 500, h: 400, gravity: 1, power: 'always', facing: 'left' }]
      l.props = [{ kind, x: 250, y: 500, size: 68 }]
    }, 120)
    assert.equal(side.cues.length, 1, `${kind}: one knock on the wall`)
    assert.equal(side.cues[0].surface, 'metal', `${kind}: the wall's own material`)
    assert.ok(side.cues[0].strength > .8, 'a long sideways fall strikes hard')
    // Without weight, sent into a wall.
    const zero = impactsOver(l => {
      l.platforms = [{ x: 700, y: 200, w: 40, h: 600 }]
      l.gravityPlates = [{ id: 'zero', x: 100, y: 100, w: 600, h: 800, gravity: 0, power: 'always' }]
      l.props = [{ kind, x: 400, y: 500, size: 68 }]
    }, 200, run => repulseProp(run, run.props[0], [1, 0]))
    assert.ok(zero.cues.length >= 1, `${kind}: a weightless prop knocks on the wall it reaches`)
    assert.ok(zero.cues.every(cue => cue.surface === 'stone'))
  }
})

test('two props meeting knock once, in the struck one\'s material', () => {
  const { cues } = impactsOver(l => {
    l.gravityPlates = [{ id: 'zero', x: 100, y: 100, w: 1000, h: 700, gravity: 0, power: 'always' }]
    l.props = [{ kind: 'ball', x: 300, y: 500, size: 68 }, { kind: 'box', x: 700, y: 520, size: 68 }]
  }, 120, run => repulseProp(run, run.props[0], [1, 0]))
  const meeting = cues.filter(cue => cue.frame === cues[0]?.frame)
  assert.equal(meeting.length, 1, JSON.stringify(cues))
  assert.deepEqual([meeting[0].kind, meeting[0].surface], ['ball-impact', 'wood'])
})

test('a dropped tool clatters as metal and is metal underfoot', () => {
  const FLOOR = blankTrial().entrance.y
  const { cues } = impactsOver(l => { l.props = [{ kind: 'box', gadget: 'repulsor', size: 40, x: 600, y: FLOOR - 300 }] }, 300)
  assert.deepEqual(cues.map(cue => cue.kind), ['gadget-impact'])
  assert.equal(surfaceOf({ id: 'prop:0', platform: { x: 0, y: 0, w: 10, h: 10 }, prop: { kind: 'box', gadget: 'emp' } }), 'metal')
})

test('the player lands with a thump on a ceiling or a wall, as on a floor', () => {
  const thumps = (change, input = NEUTRAL_INPUT) => {
    const { step } = setup(change), cues = []
    for (let i = 0; i < 300; i++) cues.push(...step(input).cues.filter(c => c.kind === 'landing' || c.kind === 'footstep'))
    return cues
  }
  const ceiling = thumps(l => {
    l.platforms = [{ x: 300, y: 200, w: 600, h: 40 }]
    l.gravityPlates = [{ id: 'up', x: 300, y: 240, w: 600, h: 680, gravity: -1, power: 'always' }]
    l.entrance = { x: 600, y: 920 }
  })
  assert.equal(ceiling[0]?.kind, 'landing', JSON.stringify(ceiling))
  const wall = thumps(l => {
    l.platforms = [{ x: 1000, y: 200, w: 40, h: 720 }]
    l.gravityPlates = [{ id: 'side', x: 300, y: 200, w: 700, h: 600, gravity: 1, power: 'always', facing: 'left' }]
    l.entrance = { x: 400, y: 920 }
  }, { ...NEUTRAL_INPUT, jump: true })
  assert.equal(wall[0]?.kind, 'landing', JSON.stringify(wall))
})

test('a shovebot knocked off a ledge lands with one thump', () => {
  const { run, step } = setup(level => {
    level.platforms = [{ x: 600, y: 600, w: 300, h: 40 }]
    level.robots = [{ x: 750, y: 600, left: 620, right: 880 }]
  })
  run.started = true
  const robot = run.robots[0]
  robot.y = 400; robot.fallVelocity = 0; robot.x = 1100
  const thumps = []
  for (let i = 0; i < 240; i++) thumps.push(...step().cues.filter(c => c.kind === 'robot-landing'))
  assert.equal(robot.fallVelocity, undefined, 'it came to rest')
  assert.equal(thumps.length, 1)
  assert.ok(thumps[0].strength > .6, 'a 500-unit fall lands hard')
})

test('Rbot going into water splashes, as the player does', () => {
  const { run, step } = setup(level => {
    level.gravityPlates = [{ id: 'pool', x: 900, y: 720, w: 600, h: 200, gravity: 1, effect: 'water', power: 'always' }]
    level.robots = [{ kind: 'repulsor', x: 1200, y: 920, left: 26, right: 1774 }]
  })
  run.started = true
  const actor = run.robots[0].actor
  for (const body of [actor, run.robots[0]]) { body.y = 400 }
  actor.grounded = false; actor.vy = 0
  const splashes = []
  for (let i = 0; i < 240; i++) splashes.push(...step().cues.filter(c => c.kind === 'water-entry'))
  assert.equal(splashes.length, 1, JSON.stringify(splashes))
  assert.ok(splashes[0].size > 60, 'Rbot is larger than the player')
})

test('slipping down a steep face scrapes and gliding on ice hisses; walking does neither', () => {
  const slides = (change, input = NEUTRAL_INPUT, frames = 240) => {
    const { step } = setup(change), kinds = new Set()
    for (let i = 0; i < frames; i++) for (const loop of step(input).loops) if (loop.kind.startsWith('slide')) kinds.add(loop.kind)
    return [...kinds]
  }
  assert.deepEqual(slides(l => {
    l.platforms = [{ x: 600, y: 420, w: 350, h: 500, polygon: [[0, 0], [350, 500], [0, 500]] }]
    l.entrance = { x: 620, y: 400 }
  }), ['slide'])
  assert.deepEqual(slides(l => { l.platforms = [{ x: 200, y: 880, w: 1200, h: 40, frictionless: true }]; l.entrance = { x: 300, y: 880 } },
    { ...NEUTRAL_INPUT, move: 1 }), ['slide-ice'])
  assert.deepEqual(slides(l => { l.entrance = { x: 300, y: 920 } }, { ...NEUTRAL_INPUT, move: 1 }), [])
})

test('a gate or lift stopping dead at the end of its travel clunks once', () => {
  for (const mechanism of [{ id: 'gate', kind: 'gate', x: 500, y: 720, w: 20, h: 200, travel: 200 },
    { id: 'lift', kind: 'lift', x: 900, y: 900, w: 100, h: 20, travel: 100, power: 'always' }]) {
    const { run, step } = setup(l => {
      l.mechanisms = [mechanism]
      // The player starts on a plate that opens the gate.
      if (mechanism.kind === 'gate') l.triggers = [{ id: 'plate', x: 120, y: 920, w: 80, mode: 'touch', targets: ['gate'] }]
    })
    run.started = true
    const clunks = []
    for (let i = 0; i < 400; i++) clunks.push(...step().cues.filter(c => c.kind === 'clunk'))
    assert.ok(Math.abs(run.mechanisms[0].y - (mechanism.y - mechanism.travel)) < 1, `the ${mechanism.kind} reached the end of its travel`)
    assert.equal(clunks.length, 1, mechanism.kind)
  }
})

test('a tool pickup or drop cannot silence a simultaneous switch or discard earlier cues', () => {
  const { run, audio } = setup(l => {
    l.props = [{ kind: 'box', gadget: 'emp', size: 40, x: 260, y: 920 }]
    l.triggers = [{ x: 200, y: 920, w: 60, mode: 'touch', targets: [] }]
  })
  const tool = run.props.pop()
  run.triggers[0].active = true
  audio.step(run.player, run, STEP)
  run.props.push(tool)
  audio.step(run.player, run, STEP)
  assert.deepEqual(audio.drain().cues.map(c => c.kind), ['switch'])
  run.props.pop()
  run.triggers[0].active = false
  audio.step(run.player, run, STEP)
  run.props.push(tool)
  run.triggers[0].active = true
  audio.step(run.player, run, STEP)
  assert.deepEqual(audio.drain().cues.map(c => c.kind), ['switch'])
})
