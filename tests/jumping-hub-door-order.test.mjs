import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isHubLevel } from '../src/games/jumping/level.ts'
import { facilityProgress, parseCampaign } from '../src/games/jumping/campaign.ts'
import { campaignWiring, resolveCampaign, wiredDoorsOpen } from '../src/games/jumping/facility.ts'
import { areaComplete } from '../src/games/jumping/hub.ts'
import { resolveSwitchStates } from '../src/games/jumping/switchPower.ts'
import { decodeLevelFile, decodeLevelManifest } from '../src/games/jumping/levelAssets.ts'

// The built-in facility, played from a fresh save. Every wing's doors open one at a time, in course order, and each
// door's spotlight comes on with it (December 5, 2026: Gravity's Drain opened Ramping Up and Drift together, and the
// Assessment tower's Escapade door opened with World I, before its spotlight and the rope up to it).
const root = new URL('../public/levels/jumping/', import.meta.url)
const manifest = decodeLevelManifest(readFileSync(new URL('index.json', root), 'utf8'))
const levels = manifest.levels.map(name => decodeLevelFile(readFileSync(new URL(encodeURIComponent(name), root), 'utf8')))
const byId = new Map(levels.map(level => [level.id, level]))
const campaign = resolveCampaign(parseCampaign(JSON.parse(readFileSync(new URL('../public/levels/jumping-campaign.json', import.meta.url), 'utf8'))), byId)
const hubs = levels.filter(isHubLevel)
const name = id => byId.get(id)?.name ?? id
const recordsFor = passed => {
  const grade = course => passed.has(course) ? 'D' : null
  return { grade, complete: area => { const level = byId.get(area); return !!level && isHubLevel(level) && areaComplete(level, grade) } }
}
/** A switched light hung over a level door, within 300 above its sill, is that door's spotlight. */
const spotlights = hub => (hub.lighting?.lights ?? []).filter(light => light.power === 'switched').flatMap(light => {
  const door = hub.courseDoors.find(door => Math.abs(door.x - light.x) <= 10 && light.y < door.y && door.y - light.y <= 300)
  return door ? [{ light, door }] : []
})

test('from a fresh save, every wing opens one door at a time in course order, its spotlight with it', () => {
  const passed = new Set()
  for (let step = 0; ; step++) {
    const records = recordsFor(passed)
    const progress = facilityProgress(campaign, course => passed.has(course), campaignWiring(campaign, byId, records))
    for (const [i, wing] of progress.wings.entries()) {
      const courses = campaign.wings[i].courses
      const open = wing.doors.filter(door => door.state === 'open').map(door => door.course)
      const next = courses.find(course => !passed.has(course))
      assert.deepEqual(open.map(name), wing.open && next ? [name(next)] : [], `${name(campaign.wings[i].level)} after ${passed.size} passes`)
    }
    for (const hub of hubs) {
      const doors = wiredDoorsOpen(hub, records), states = resolveSwitchStates(hub, hub.triggers.map(() => ({ active: false })), [], records)
      for (const { light, door } of spotlights(hub))
        assert.equal(!!states.get(light.id), doors.has(door.id), `${hub.name}: the spotlight over ${name(door.course)} after ${passed.size} passes`)
    }
    const wing = progress.wings.find(wing => wing.doors.some(door => door.state === 'open'))
    if (!wing) break
    passed.add(wing.doors.find(door => door.state === 'open').course)
    assert.ok(step < 100)
  }
  assert.equal(facilityProgress(campaign, course => passed.has(course), campaignWiring(campaign, byId, recordsFor(passed))).complete, true)
})

test('the concourse numbers its bulkheads 0 to 6 in the order its wiring opens the required wings', () => {
  const concourse = hubs.find(hub => hub.name === 'Concourse')
  const numbered = (concourse.texts ?? []).filter(text => /^[0-9]$/.test(text.text)).map(text => {
    const bulkhead = concourse.bulkheads.find(b => Math.abs(text.x + text.w / 2 - b.x) <= 10 && text.y < b.y && b.y - text.y <= 300)
    assert.ok(bulkhead, `the painted ${text.text} hangs over a bulkhead`)
    return [Number(text.text), name(bulkhead.to)]
  }).sort((a, b) => a[0] - b[0])
  const required = campaign.wings.filter(wing => !wing.optional).map(wing => name(wing.level))
  assert.deepEqual(numbered, [name(campaign.start), ...required].map((area, i) => [i, area]))
})
