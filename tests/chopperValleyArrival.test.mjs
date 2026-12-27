import assert from 'node:assert/strict'
import dialogue from '../src/games/chopperValley/dialogue.json' with { type: 'json' }
import test from 'node:test'
import { summerSession } from '../src/games/chopperValley/autosave.ts'
import { currentNotice, earnedToday, isNight, recordDamage, sunlightLost, wakeTime } from '../src/games/chopperValley/daybook.ts'
import { walkBetween } from '../src/games/chopperValley/dailyLife.ts'
import { localPoint, trail } from '../src/games/chopperValley/errands.ts'
import { dt, neutral } from '../src/games/chopperValley/flight.ts'
import { neighbours } from '../src/games/chopperValley/district.ts'
import { handleMark } from '../src/games/chopperValley/boarding.ts'
import { powerHint } from '../src/games/chopperValley/engine.ts'
import { jobHint, jobSites, lastLanding } from '../src/games/chopperValley/jobs.ts'
import { workingPose } from '../src/games/chopperValley/chores.ts'
import { watchHouse } from '../src/games/chopperValley/lookout.ts'
import { roadStops } from '../src/games/chopperValley/roadStops.ts'
import { track } from '../src/games/chopperValley/roadSurvey.ts'
import { shiftHint, shiftMark } from '../src/games/chopperValley/shiftGuide.ts'
import { summerPlan } from '../src/games/chopperValley/summerSchedule.ts'
import { stepArrival } from '../src/games/chopperValley/arrival.ts'
import { exchange } from '../src/games/chopperValley/exchanges.ts'
import { atDesk, atHome, bedtimeBlocker } from '../src/games/chopperValley/workingDay.ts'
import { referenceLeg } from '../scripts/blackwood-reference-flight.mjs'

const cabin = neighbours.pilot.lot
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

function arrival(value = null) {
  const store = { value, getItem() { return this.value }, setItem(_, next) { this.value = next } }
  let s = summerSession(store)
  const heard = []
  const game = {
    store, heard,
    get s() { return s },
    get f() { return s.flight },
    get stage() { return s.flight.day.arrival?.stage },
    kit: () => s.flight.staff.find(a => a.profile.id === 'kit') ?? s.flight.riders.find(r => r.person.profile.id === 'kit')?.person,
    tick(input) {
      s.tick({ ...neutral(), ...input }, 0)
      const note = currentNotice(s.flight.day, s.flight.time)
      if (note && heard.at(-1) !== note) heard.push(note)
    },
    run(seconds, input) { for (let i = 0; i < seconds / dt; i++) game.tick(typeof input === 'function' ? input(s.flight, i) : input) },
    until(limit, done, input) {
      for (let i = 0; i < limit / dt; i++) {
        if (done(s.flight)) return
        game.tick(typeof input === 'function' ? input(s.flight, i) : input)
      }
      assert.fail(done + ' · ' + JSON.stringify({ stage: game.stage, mode: s.flight.pilot.mode, x: s.flight.pilot.x, y: s.flight.pilot.y, heard }))
    },
    reload() {
      s.save()
      s = summerSession(store)
      assert.equal(s.warning, '')
      assert.ok(s.resumed)
    },
    drive(throttle = .8) {
      const stop = roadStops.Riverside
      game.until(90, f => f.truck.y < 40, ({ truck: d }) => {
        const ahead = Math.max(20, d.y - 12)
        const e = Math.atan2(ahead - d.y, track(ahead) + 1.6 - d.x) - Math.atan2(d.s, d.c)
        return { walk: { x: 0, y: 0, throttle: d.y > 90 ? throttle : d.speed > 7 ? -.6 : .3, across: Math.max(-1, Math.min(1, 3 * Math.atan2(Math.sin(e), Math.cos(e)))) } }
      })
      game.until(30, f => gap(f.truck, stop) < 7.5, ({ truck: d }) => {
        const e = Math.atan2(stop.y - d.y, stop.x - d.x) - Math.atan2(d.s, d.c)
        return { walk: { x: 0, y: 0, throttle: d.speed > 5 ? -.5 : .3, across: Math.max(-1, Math.min(1, 3 * Math.atan2(Math.sin(e), Math.cos(e)))) } }
      })
      game.until(6, f => !f.truck.speed, { walk: { x: 0, y: 0, jump: true } })
      game.run(.2, { walk: { x: 0, y: 0 } })
      game.tick({ walk: { x: 0, y: 0 }, vehicle: true })
      game.until(8, f => f.pilot.mode === 'walking', { walk: { x: 0, y: 0 } })
    },
    // Walk the paths the residents use, on the pilot's own two feet.
    walk(to, near = .5, limit = 60) {
      const p = s.flight.pilot, lot = s.flight.rooms?.cut?.lot
      const path = walkBetween([{ x: p.x, y: p.y, z: p.z, lot, level: lot && 0, terrain: !lot }, to])
      let next = 1
      game.until(limit, () => next >= path.length, f => {
        while (next < path.length && gap(f.pilot, path[next]) < (next === path.length - 1 ? near : .35)) next++
        const target = path[Math.min(next, path.length - 1)], d = gap(f.pilot, target) || 1
        const pace = Math.min(.5, d)
        return { walk: { x: (target.x - f.pilot.x) / d * pace, y: (target.y - f.pilot.y) / d * pace } }
      })
    },
    meet() {
      game.drive()
      game.until(20, f => game.stage === 'walk', f => {
        const kit = game.kit(), d = gap(f.pilot, kit)
        return { walk: d > 2.2 ? { x: (kit.x - f.pilot.x) / d * .4, y: (kit.y - f.pilot.y) / d * .4 } : { x: 0, y: 0 } }
      })
    },
    settleIn() {
      game.meet()
      game.run(6)
      game.walk(localPoint(cabin, 0, { x: -.9, y: 1.2 }))
      game.until(40, () => game.stage === 'flight')
    },
    board() {
      const kit = game.kit()
      game.until(40, () => gap(kit, { x: -7.5, y: 0 }) < .6)
      game.walk(trail(-7.5, 1.4))
      game.until(12, f => f.riders.length || f.day.invitation, (_, i) => ({ action: i % 90 === 45, interact: i % 90 === 45 }))
      const door = handleMark(s.flight, -1)
      game.walk(trail(door.x, door.y), .3)
      game.until(20, f => f.riders.some(r => r.mode === 'riding'), (f, i) => ({ action: i % 90 === 0 && !f.sliders.handle && f.riders[0]?.mode === 'waiting' }))
    },
    // The cyclic and collective do the flying. Only the tick is ours, so
    // the evening is saved and recorded as it is for a player.
    fly(askKit = false) {
      const f = s.flight, site = name => jobSites().find(p => p.name === name)
      game.walk(trail(f.x - 2.4, f.y - .5), .3)
      game.until(12, () => f.pilot.mode === 'seated', (_, i) => ({ vehicle: f.pilot.mode === 'walking' && i % 60 === 30 }))
      game.run(88 * dt, { power: true })
      game.run(2)
      game.run(.1, { power: true })
      game.until(12, () => f.engine.stage === 'running')
      if (askKit) {
        game.until(12, () => exchange(f)?.text === 'Kit · ' + dialogue.firstLook.six, { collectiveTarget: .75 })
        game.tick({ reply: true, collectiveTarget: .65 })
        assert.equal(exchange(f).text, 'Jason · ' + dialogue.firstLook.howMany)
      }
      for (const name of ['Town green', 'Fire lookout', 'Riverside']) referenceLeg(f, site(name), name !== 'Riverside', false)
      game.run(1.4, { collectiveTarget: 0 })
      // The evening ends here, so nobody is asked to leave the turbine at idle.
      assert.ok(lastLanding(f))
      assert.equal(jobHint(f, f.day.jobs[0]), 'Shut down before letting Kit off')
      assert.equal(powerHint(f, false, true), 'Hold I to shut down')
      game.until(12, () => f.engine.stage === 'off', { power: true })
      assert.match(jobHint(f, f.day.jobs[0]), /^Step out/)
      game.run(1)
      game.until(12, () => f.pilot.mode === 'walking', (_, i) => ({ interact: f.pilot.mode === 'seated' && i % 60 === 30 }))
      const door = handleMark(f, f.riders[0].side)
      game.walk(trail(door.x, door.y), .3)
      game.until(40, () => f.day.jobs[0].paid, (_, i) => ({ action: i % 90 === 30 && !f.sliders.handle && f.riders[0]?.mode === 'riding' }))
    },
  }
  return game
}

test('the summer opens in the tunnel with Pepper aboard, and drives out onto the valley road', () => {
  const { f, run, s } = arrival()
  assert.equal(f.day.arrival.stage, 'road')
  assert.equal(f.pilot.mode, 'driving')
  assert.equal(f.pepper.ride.kind, 'truck')
  assert.ok(f.truck.y > 640)
  assert.equal(s.board('open'), false)
  run(wakeTime + .1)
  assert.ok(f.truck.y < 657)
  assert.ok(f.truck.speed > 3)
  assert.equal(shiftHint(f), 'Drive to Riverside')
  assert.equal(shiftMark(f).label, 'Riverside')
  assert.ok(sunlightLost(f.day, f.time) > .2)
  assert.ok(!isNight(f))
})

test('an evening plays from the tunnel to bed with ordinary controls, then day 1 begins', () => {
  const game = arrival()
  game.settleIn()
  assert.ok(atHome(game.f))
  const lines = dialogue.arrival
  let last = -1
  for (const text of [lines.welcome.replace('{pilot}', 'Jason'), lines.greet,
    'Come on, I’ll show you where you’re sleeping.', lines.summer, lines.couch, lines.light]) {
    const index = game.heard.indexOf(`Kit · ${text}`, last + 1)
    assert.ok(index > last, text)
    last = index
  }
  assert.equal(shiftHint(game.f), 'Meet Kit at the helicopter')
  assert.equal(atDesk(game.f), undefined)
  game.board()
  assert.match(jobHint(game.f, game.f.day.jobs[0]), /Town green/)
  game.reload()
  assert.equal(game.stage, 'flight')
  assert.equal(game.f.riders[0].mode, 'riding')
  game.fly()
  const job = game.f.day.jobs[0]
  assert.equal(job.transport, 'helicopter')
  assert.equal(job.received, 0)
  game.until(1, () => game.stage === 'bed')
  // Down in the last of the light, with the sun already on its way.
  const light = sunlightLost(game.f.day, game.f.time)
  assert.ok(light > .4 && light < .6, light)
  game.reload()
  assert.match(bedtimeBlocker(game.f), /cabin/)
  assert.equal(game.s.sleep(), game.f)
  game.walk(trail(game.f.pilot.x < 0 ? -5 : 5, 1), .6)
  game.walk(localPoint(cabin, 0, { x: -1, y: -1.9 }))
  assert.equal(atDesk(game.f), 'bed')
  assert.equal(bedtimeBlocker(game.f), '')
  game.run(14)
  const price = game.heard.indexOf('Kit · ' + lines.price.replace('{price}', '$12,000'))
  assert.ok(price > last)
  assert.match(game.heard.slice(price + 1).join('|'), /60 days/)
  assert.ok(!game.heard.some(line => line.startsWith('Jason · ') || line === 'Kit · Four.'))
  const { x, y } = game.f.truck
  const next = game.s.sleep()
  assert.equal(next, game.f)
  const { day } = next
  assert.equal(day.arrival, undefined)
  assert.equal(day.morning.arriving, undefined)
  assert.equal(day.morning.number, 1)
  assert.equal(day.morning.balance, 42000)
  assert.equal(day.morning.season.owing, 1200000)
  assert.deepEqual(day.jobs.map(j => j.id), summerPlan(day.morning.season, 1).jobs.map(j => j.id))
  assert.ok(day.firstSteps.walked > 2)
  assert.equal(next.engine.fuel, 180)
  assert.ok(Math.hypot(next.truck.x - x, next.truck.y - y) < .1)
  assert.ok(atHome(next))
  assert.equal(day.dusk, null)
  game.reload()
  assert.equal(game.f.day.arrival, undefined)
})

test('each reply to the price takes a fresh tap, and Kit remembers the earlier flight after a save', () => {
  const game = arrival()
  game.settleIn()
  game.board()
  game.fly(true)
  game.until(1, () => game.stage === 'bed')
  game.until(15, f => f.day.shift.firstWeek?.turn?.scene === 'price')
  game.tick({ reply: true })
  assert.equal(exchange(game.f).text, 'Jason · ' + dialogue.firstLook.wrong)
  game.reload()
  game.until(8, f => exchange(f)?.text === 'Kit · ' + dialogue.firstLook.door)
  game.run(1, { interact: true })
  assert.ok(exchange(game.f).reply)
  game.tick({ reply: true })
  assert.equal(exchange(game.f).text, 'Jason · ' + dialogue.firstLook.fifteen)
  game.until(30, f => exchange(f)?.text === 'Kit · Four.')
  game.tick({ reply: true })
  assert.equal(exchange(game.f).text, 'Jason · ' + dialogue.firstLook.four)
  game.until(7, f => exchange(f)?.text === 'Kit · ' + dialogue.firstLook.fly)
})

test('the tunnel drive leaves time to hear the parking cue even with a late reply at full speed', () => {
  for (const [speed, reply] of [[.4, true], [.8, false], [1, true]]) {
    const game = arrival()
    const { tick, f } = game
    const welcome = 'Kit · ' + dialogue.arrival.welcome.replace('{pilot}', 'Jason')
    const parking = 'Kit · Park beside Dispatch. Leave the pad clear.'
    let end, cue
    game.tick = input => {
      const line = exchange(f)
      if (line) end = line.until
      tick({ ...input, reply: reply && line?.reply && line.until - f.time < .1 })
      if (game.heard.at(-1) === parking && !cue) {
        cue = f.time
        assert.ok(cue - end >= 2, 'let the conversation finish before giving directions')
        assert.ok((f.truck.y - roadStops.Riverside.y) / f.truck.speed >= 5, 'enough road left to park')
      }
    }
    game.drive(speed)
    assert.deepEqual(game.heard, [welcome, ...reply ? ['Jason · ' + dialogue.firstLook.how,
      'Kit · ' + dialogue.firstLook.wool] : [], parking])
  }
})

test('resuming a retired call keeps earlier replies and still gives parking directions', () => {
  const game = arrival()
  game.run(9, { walk: { x: 0, y: 0, throttle: .8 } })
  game.s.save()
  const save = JSON.parse(game.store.value)
  const { day } = save.state
  day.arrival.line = 2
  day.notice = 'Kit · Old line'
  day.until = 15
  day.shift.firstWeek = { seen: ['road', 'coffee'], answered: ['road'], turn: { scene: 'coffee', index: 0, until: 15 } }
  const back = arrival(JSON.stringify(save))
  assert.equal(back.s.warning, '')
  assert.deepEqual(back.f.day.shift.firstWeek, { seen: ['road'], answered: ['road'] })
  assert.equal(currentNotice(back.f.day, back.f.time), '')
  back.drive()
  assert.deepEqual(back.heard, ['Kit · Park beside Dispatch. Leave the pad clear.'])
})

test('the evening can be skipped at any point, and a crash goes back to the helicopter', () => {
  const skipped = arrival()
  skipped.run(5, { walk: { x: 0, y: 0, throttle: 1 } })
  const next = skipped.s.firstNight(true)
  assert.equal(next.day.arrival, undefined)
  assert.equal(next.day.morning.number, 1)
  assert.ok(atHome(next))
  // Left in the tunnel, the SUV is waiting at Riverside in the morning.
  assert.ok(gap(next.truck, { x: 0, y: 0 }) < 42)

  const game = arrival()
  game.settleIn()
  Object.assign(game.f, { crash: undefined })
  const again = game.s.restart()
  assert.equal(again.day.arrival.stage, 'flight')
  assert.equal(again.pilot.mode, 'walking')
  assert.ok(gap(again.pilot, again) < 12)
  assert.ok(gap(game.kit(), again) < 12)
  game.reload()
  assert.equal(game.stage, 'flight')
})

test('nothing on the first evening is billed, and a hard landing gets a word from Kit', () => {
  const game = arrival()
  game.settleIn()
  const { f } = game
  recordDamage(f.day, f.time, 'Hard landing')
  f.pilot.mode = 'seated'
  stepArrival(f)
  assert.equal(f.day.repairs, undefined)
  assert.match(f.day.notice, /^Kit · /)
  assert.equal(earnedToday(f.day), 0)
  assert.equal(f.day.record.total, 0)
})

test('a damaged evening is repaired instead of losing the summer', () => {
  const game = arrival()
  game.run(4)
  game.s.save()
  const save = JSON.parse(game.store.value)
  save.state.day.arrival.stage = 'nowhere'
  const back = arrival(JSON.stringify(save))
  assert.equal(back.stage, 'road')
  assert.equal(back.f.pilot.mode, 'driving')
})

test('Kit never raises binoculars on the first evening, and nobody does indoors except on fire watch', () => {
  const game = arrival()
  const props = new Set()
  const { tick } = game
  game.tick = input => {
    tick(input)
    const kit = game.kit()
    if (game.f.staff.includes(kit)) props.add(workingPose(kit, game.f.time).prop)
  }
  game.settleIn()
  assert.ok(!props.has('glasses'))
  const kit = game.kit()
  const trip = { path: [{ x: 0, y: 0, z: 0 }], next: 1, motion: 'watch', wait: 9, elapsed: 4 }
  const prop = inside => workingPose({ ...kit, trip: { ...trip, inside } }, 6).prop
  assert.equal(prop(cabin), undefined)
  assert.equal(prop(watchHouse.lot), 'glasses')
  assert.equal(prop(undefined), 'glasses')
})
