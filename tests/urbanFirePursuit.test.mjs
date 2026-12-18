import assert from 'node:assert/strict'
import test from 'node:test'
import { vehicleDamage } from '../src/games/urbanFire/appearance.ts'
import { distance } from '../src/games/urbanFire/navigation.ts'
import { startOperation, stepOperation, decodeProgress, streakSeconds } from '../src/games/urbanFire/crossing/operation.ts'
import { pursue } from '../src/games/urbanFire/crossing/pursuit.ts'
import { createRegion, site } from '../src/games/urbanFire/crossing/region.ts'

const region = createRegion()
const idle = { forward: 0, reverse: 0, turn: 0, shoot: false, tap: false }
const dt = 1 / 60

test('camp is safe, but driving south without firing draws a shot before the hospital', () => {
  const s = startOperation(region)
  for (let i = 0; i < 600; i++) stepOperation(s, idle, dt)
  assert.equal(s.jeep.health, 4)
  assert.equal(s.bullets.length, 0)
  for (let i = 0; i < 240; i++) stepOperation(s, { ...idle, forward: 1 }, dt)
  assert.ok(s.cues.some(c => c.sound === 'tankShoot'))
  assert.ok(s.jeep.health < 4)
  assert.equal(s.progress.stage, 'brief')
})

test('held fire wins the opening duel but side streets bring pursuit from both sides', () => {
  const s = startOperation(region)
  const scouts = s.tanks.filter(t => t.scout)
  const first = scouts.find(t => t.a.x === s.jeep.pos.x)
  assert.equal(vehicleDamage(first, 'tank'), 0)
  const flanks = new Set()
  for (let i = 0; i < 420; i++) {
    stepOperation(s, { ...idle, forward: 1, shoot: true }, dt)
    for (const t of scouts) {
      if (distance(t.pos, s.jeep.pos) < 390 && distance(t.pos, t.a) > 90) flanks.add(Math.sign(t.a.x - s.jeep.pos.x))
    }
  }
  assert.ok(flanks.has(1) && flanks.has(-1))
  assert.equal(s.progress.checkpoint, 'hospital')
  assert.equal(s.jeep.health, 4)
  assert.ok(s.progress.defeated.includes(first.id))
  assert.equal(s.streak.count, 1)
  assert.equal(s.streak.award, 500)
  assert.equal(s.progress.points, 500)
  const restart = startOperation(region, decodeProgress(JSON.stringify(s.progress)))
  assert.ok(![...restart.tanks, ...restart.reserves].some(t => t.id === first.id))
  assert.equal(restart.progress.points, 500)
  assert.equal(restart.streak.count, 0)
})

test('old checkpoints keep slot 14 for the gunship even after adding scouts', () => {
  const saved = { ...startOperation(region).progress, checkpoint: 'hospital', found: ['base', 'hospital'],
    stage: 'depot', route: 'central', defeated: [0, 14] }
  const s = startOperation(region, decodeProgress(JSON.stringify(saved)))
  assert.deepEqual(s.jeep.pos, site('hospital'))
  assert.equal(s.helicopters.length, 0)
  assert.equal(s.tanks.some(t => t.id === 0 || t.id === 14), false)
  assert.ok(s.tanks.some(t => t.id === 15))
  assert.equal(startOperation(region, { ...saved, defeated: [15] }).helicopters.length, 1)
})

test('successive kills increase points up to fourfold, damage or a quiet interval breaks the streak', () => {
  const s = startOperation(region)
  s.tanks.push(...s.reserves.splice(0, 6))
  function hit(actor) {
    s.bullets.push({ pos: { ...actor.pos }, vel: { x: 250, y: 0 }, isEnemy: actor === s.jeep, life: 500 })
    stepOperation(s, idle, dt)
  }
  const scouts = s.tanks.filter(t => t.scout)
  for (let i = 0; i < 5; i++) {
    hit(scouts[i])
    assert.equal(s.streak.award, Math.min(4, i + 1) * 500)
  }
  assert.equal(s.progress.points, 7000)
  hit(s.jeep)
  assert.equal(s.streak.count, 0)
  hit(scouts[5])
  assert.equal(s.streak.award, 500)
  for (let i = 0; i < streakSeconds * 60 + 1; i++) stepOperation(s, idle, dt)
  assert.equal(s.streak.count, 0)
})

test('scouts cut ahead on an open street and choose opposite flanks at a junction', () => {
  const s = startOperation(region)
  s.progress.stage = 'cross'
  const scout = s.tanks.find(t => t.scout)
  s.tanks = [scout]
  scout.b = site('hospital')
  s.jeep.pos = site('hospital')
  s.jeep.vel.x = 100
  scout.pos = { x: 3880, y: 2060 }
  assert.ok(pursue(s, scout, dt))
  assert.ok(scout.brain.goal.x > s.jeep.pos.x)
  s.jeep.vel.x = 0
  s.jeep.pos.x += 100
  const sides = new Set()
  for (const role of [10, 11]) {
    scout.role = role
    scout.pos = site('hospital')
    scout.brain.replan = 0
    assert.ok(pursue(s, scout, dt))
    sides.add(Math.sign(scout.brain.goal.y - s.jeep.pos.y))
  }
  assert.ok(sides.has(1) && sides.has(-1))
})
