import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRun, stepRun } from './helpers/jumping-active-run.mjs'
import { parseLevel } from '../src/games/jumping/level.ts'
import { resolveSwitchStates } from '../src/games/jumping/switchPower.ts'
import { NEUTRAL_INPUT } from '../src/games/jumping/model.ts'

// The Assessment wing is a tower, and its doors open in a chain (Nick, November 30; strict since December 5): World I
// (1) is open from the start and opens Spelunk (B, the basement); Spelunk opens Escapade (2), Escapade opens Full
// Tilt (3), and Full Tilt the door to Ascent (4) at the top. The way up is earned too: passing the basement and ground-floor courses
// together lets a tied rope drop to the ground floor, the climb to floor 2, and passing floor 2's lets the next drop.
const assessment = parseLevel(JSON.parse(readFileSync(new URL('../public/levels/jumping/Assessment.jump-level.json', import.meta.url), 'utf8')))
const course = name => assessment.courseDoors.find(door => door.id === name).course
const [spelunk, world, escapade] = ['6d8b4937-8eb9-489f-9990-569cd1f9e59f', 'door-world-i', '6972ec19-815b-4a4c-af22-d7ff641ab4fb'].map(course)
/** Which tied ropes have let go of their end. */
const dropped = run => run.player.ropes.map(rope => !rope.definition.end)
const settle = run => { for (let i = 0; i < 2; i++) stepRun(run, NEUTRAL_INPUT) }

test('Assessment’s doors open in a chain: World I, then Spelunk, then Escapade, then Full Tilt, then Ascent at the top', () => {
  const ids = { world: 'door-world-i', spelunk: '6d8b4937-8eb9-489f-9990-569cd1f9e59f', escapade: '6972ec19-815b-4a4c-af22-d7ff641ab4fb',
    fullTilt: '37e960c2-10fb-4dc5-83d1-4f725e2922d4', ascent: 'dispatch-door' }
  const doors = Object.values(ids).map(id => assessment.courseDoors.find(door => door.id === id))
  assert.equal(assessment.courseDoors.length, 5)
  assert.deepEqual(doors.map(door => door.power), [undefined, 'switched', 'switched', 'switched', 'switched'], 'only World I is open from the start')
  assert.ok(doors.every(door => !door.dispatch), 'ordinary level doors: the facility has no Exit')
  // Which passed courses wire each door open (a passed course's own door stays open too, in hubPresentation).
  const opens = { spelunk: ['world'], escapade: ['spelunk'], fullTilt: ['escapade'], ascent: ['fullTilt'] }
  const names = Object.keys(ids)
  for (let mask = 0; mask < 32; mask++) {
    const passed = new Set(names.filter((_, bit) => mask & (1 << bit)))
    const records = { grade: course => doors.some((door, bit) => door.course === course && passed.has(names[bit])) ? 'C' : null, complete: () => false }
    const states = resolveSwitchStates(assessment, [], [], records)
    for (const [door, by] of Object.entries(opens))
      assert.equal(states.get(ids[door]), by.some(name => passed.has(name)), `${door} with ${[...passed].join(', ') || 'nothing'} passed`)
  }
})

test('the tower’s ropes drop as its courses are passed', () => {
  const run = createRun(assessment)
  settle(run)
  assert.deepEqual(dropped(run), [false, false])
  run.hub.grades.set(spelunk, 'D'); settle(run)
  assert.deepEqual(dropped(run), [false, false], 'the basement alone is not enough')
  run.hub.grades.set(world, 'D'); settle(run)
  assert.deepEqual(dropped(run), [true, false], 'the basement and ground floor together drop the rope to floor 2')
  run.hub.grades.set(escapade, 'D'); settle(run)
  assert.deepEqual(dropped(run), [true, true])
})
