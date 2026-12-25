import test from 'node:test'
import assert from 'node:assert/strict'
import { approach } from '../src/games/chopperValley/approaches.ts'
import { saveKey, summerSession, workingSession } from '../src/games/chopperValley/autosave.ts'
import { balance } from '../src/games/chopperValley/daybook.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { accident, readyToWake } from '../src/games/chopperValley/fall.ts'
import { neutral } from '../src/games/chopperValley/flight.ts'
import { jobSites } from '../src/games/chopperValley/jobs.ts'
import { summerMorning } from '../src/games/chopperValley/workingDay.ts'
import { randomFrom } from './helpers/chopperValleySaves.mjs'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const starts = ['day-1', 'day-6', 'day-20', 'day-37', 'day-61', 'hoist', 'mine-trail', 'mine-chimney', 'dark-pier', 'line-patrol', 'warm-rolls', 'last-watch']

function storage(value = null) {
  return { value, getItem() { return this.value }, setItem(key, data) { if (key === saveKey) this.value = data } }
}

function open(name, seed) {
  const store = storage()
  if (name.startsWith('day-')) {
    const morning = summerMorning(seed)
    morning.number = Number(name.slice(4))
    if (morning.number > 60) Object.assign(morning.season, { owing: 0, owned: 60 })
    delete morning.season.plan
    store.value = JSON.stringify({ morning })
    return { store, session: summerSession(store) }
  }
  const session = workingSession(store, () => approach(name).day.morning)
  const f = approach(name)
  Object.assign(session.flight, f)
  session.flight.riders = f.riders
  session.save()
  return { store, session: summerSession(store) }
}

// What a pilot would notice if it changed while the game was closed.
function noticeable(f) {
  const { pilot: p, day } = f
  return {
    places: [p.x, p.y, p.z, f.x, f.y, f.z, f.truck.x, f.truck.y, f.kit.x, f.kit.y, f.cargo?.x ?? 0, f.cargo?.y ?? 0,
      f.pepper?.x ?? 0, f.pepper?.y ?? 0, f.time, f.engine.fuel],
    state: JSON.stringify({
      mode: p.mode, travel: p.travel.mode, hover: f.autoHover, engine: f.engine.stage, kit: f.kit.place, hose: f.hose.place,
      riders: f.riders.map(r => [r.person.profile.id, r.mode, !!r.truck]), carry: f.carry?.person.profile.id, rappel: !!p.rappel,
      line: !!f.cargo?.line, mine: f.mine.inside, day: day.morning.number, cash: balance(day), earnings: day.earnings,
      selected: day.selected, dusk: day.dusk, finished: day.finished, orders: day.shift?.orders.active,
      jobs: day.jobs.map(j => [j.id, j.offer ?? '', !!j.paid, j.closed ?? '', !!j.aboard, j.rescue?.stage ?? '']),
    }),
  }
}

// Wander, drive and fly without any idea of the rules, in runs of a few
// seconds so that climbs, rides and flights have time to begin.
function pilot(random) {
  let until = 0, plan
  return (f, i) => {
    const p = f.pilot, input = neutral()
    if (i >= until || plan.mode !== p.mode) {
      until = i + 30 + Math.floor(random() ** 2 * 600)
      const near = [f, f.truck, f.kit, f.pepper, f.ball, ...f.staff].filter(o => o && Math.hypot(o.x - p.x, o.y - p.y) < 60)
      const goal = random() < .6 && near.length ? near[Math.floor(random() * near.length)] : undefined
      const sites = jobSites()
      plan = { mode: p.mode, goal, heading: random() * 7, pace: random() < .5 ? 1 : .45, climb: random() * 2 - .7,
        steer: random() * 1.4 - .7, site: sites[Math.floor(random() * sites.length)], fly: random() < .75 }
      if (p.mode === 'seated') until += 900
    }
    if (p.mode === 'seated') {
      if (plan.fly) {
        input.power = f.engine.stage === 'off'
        const x = plan.site.x - f.x, y = plan.site.y - f.y, d = Math.hypot(x, y) || 1
        const cos = Math.cos(f.yaw), sin = Math.sin(f.yaw), far = d > 30
        const height = far ? Math.max(110, plan.site.z + 45) : plan.site.z
        const speed = far && f.z < height - 15 ? 0 : Math.min(26, d * .35)
        const ax = x / d * speed - f.vx, ay = y / d * speed - f.vy
        const turn = Math.atan2(y, x) - f.yaw
        input.forward = clamp((ax * cos + ay * sin) * .17, -.8, .8)
        input.right = clamp((ay * cos - ax * sin) * .17, -.8, .8)
        input.pedal = far ? clamp(1.7 * Math.atan2(Math.sin(turn), Math.cos(turn)) - .4 * f.yawRate, -1, 1) : 0
        input.collectiveTarget = clamp(.56 + .13 * (clamp((height - f.z) * .6, far ? -4 : -1.1, 5) - f.vz), 0, 1)
      } else input.collectiveTarget = 0
      input.toggleHover = random() < .002
      input.vehicle = random() < (f.grounded ? .004 : 0)
      return input
    }
    const to = plan.goal && Math.hypot(plan.goal.x - p.x, plan.goal.y - p.y)
    const go = to === undefined ? plan.pace : to < 1 ? 0 : plan.pace
    const heading = to === undefined ? plan.heading : Math.atan2(plan.goal.y - p.y, plan.goal.x - p.x)
    input.walk = { x: Math.cos(heading) * go, y: Math.sin(heading) * go, across: plan.steer, climb: plan.climb,
      jump: random() < .01, drop: random() < .003, throttle: .8 }
    for (const [key, chance] of [['interact', .012], ['action', .012], ['vehicle', p.mode === 'driving' ? .0006 : .01], ['carry', .006], ['callPepper', .003]])
      input[key] = random() < chance
    return input
  }
}

test('random play saves and reloads as the same summer, wherever it is interrupted', () => {
  let reloads = 0, replayed = 0
  const modes = new Set()
  for (const [seed, name] of [...starts, ...starts, ...starts].entries()) {
    const random = randomFrom(seed + 1), next = pilot(random)
    let { store, session } = open(name, seed + 1)
    // Leave a third of the ordinary days beside the SUV, about to set off.
    const driving = seed % 3 === 1 && name.startsWith('day-')
    if (driving) {
      const { pilot: p, truck: t, rooms } = session.flight
      Object.assign(p, { x: t.x - 1.6 * t.s, y: t.y + 1.6 * t.c, z: t.z })
      stand(p)
      rooms.resume(session.flight, 0)
      session.save()
    }
    for (let i = 0; i < 5400; i++) {
      const f = session.flight
      const where = `${name}, seed ${seed + 1}, step ${i}, ${f.pilot.mode}/${f.pilot.travel.mode}`
      try {
        const input = next(f, i)
        if (driving && i < 300 && f.pilot.mode === 'walking') Object.assign(input, { walk: neutral().walk, vehicle: i % 60 === 5 })
        session.tick(input, seed % 3 * 2)
      } catch (cause) {
        throw Error('Crashed at ' + where, { cause })
      }
      modes.add(f.pilot.mode === 'walking' ? f.pilot.travel.mode : f.pilot.mode)
      if (readyToWake(f)) session.restart()
      if (random() > 1 / 700 || accident(session.flight)) continue
      session.save()
      replayed += JSON.parse(store.value).tail?.length ? 1 : 0
      const back = summerSession(store)
      reloads++
      assert.equal(back.warning, '', where)
      const live = noticeable(session.flight), saved = noticeable(back.flight)
      assert.equal(saved.state, live.state, where)
      live.places.forEach((v, k) => assert.ok(Math.abs(v - saved.places[k]) < .02, `${where}: place ${k} ${v} became ${saved.places[k]}`))
      session = back
    }
  }
  assert.ok(reloads > 100, String(reloads))
  assert.ok(replayed > 10, String(replayed))
  for (const mode of ['ground', 'air', 'seated', 'driving']) assert.ok(modes.has(mode), mode)
})
