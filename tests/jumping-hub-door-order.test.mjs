import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isHubLevel } from '../src/games/jumping/level.ts'
import { facilityProgress, parseCampaign } from '../src/games/jumping/campaign.ts'
import { campaignWiring, evaluationLines, linkOpen, resolveCampaign, wiredDoorsOpen } from '../src/games/jumping/facility.ts'
import { areaComplete } from '../src/games/jumping/hub.ts'
import { decodeLevelFile, decodeLevelManifest } from '../src/games/jumping/levelAssets.ts'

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
const progressFor = passed => facilityProgress(campaign, id => passed.has(id), campaignWiring(campaign, byId, recordsFor(passed)))

const ascent = '5d45678a-5104-43be-9647-2a2bbd6ff932'

test('all built-in courses except Ascent open on arrival in their wing', () => {
  const passed = new Set()
  for (const wing of campaign.wings) {
    const hub = byId.get(wing.level)
    const progress = progressFor(passed)
    const shown = progress.wings.find(entry => entry.id === wing.level)
    assert.equal(shown.open, true, hub.name)
    const open = wiredDoorsOpen(hub, recordsFor(passed))
    for (const { course, state } of shown.doors) {
      const available = course !== ascent
      assert.equal(state, available ? 'open' : 'locked', name(course))
      assert.equal(linkOpen(campaign, progress, byId, course), available, name(course))
      const door = hub.courseDoors.find(d => d.course === course)
      assert.equal(open.has(door.id), available, name(course))
      for (const light of hub.lighting?.lights ?? []) {
        if (Math.abs(door.x - light.x) <= 10 && light.y < door.y && door.y - light.y <= 300)
          assert.equal(light.power, available && !door.targets?.includes(light.id) ? 'always' : 'switched', name(course))
      }
    }
    // Leave the first course untouched. Optional wings need no passes at all.
    if (!wing.optional) for (const course of wing.courses.slice(1)) passed.add(course)
  }
  const minimum = progressFor(passed)
  assert.equal(minimum.complete, true)
  assert.equal(minimum.required - minimum.passed, campaign.wings.filter(wing => !wing.optional).length)
})

test('Ascent and every link along its escape route wait for any three Assessment passes', () => {
  const wing = campaign.wings.find(wing => wing.courses.includes(ascent))
  const courses = wing.courses.filter(course => course !== ascent)
  const earlier = campaign.wings.filter(w => w !== wing && !w.optional).flatMap(w => w.courses)
  for (let mask = 0; mask < 16; mask++) {
    const passes = courses.filter((_, i) => mask & (1 << i))
    const progress = progressFor(new Set([...earlier, ...passes]))
    for (const id of [ascent, ...Object.keys(campaign.chained).filter(id => campaign.chained[id] === ascent)])
      assert.equal(linkOpen(campaign, progress, byId, id), passes.length >= 3, `${name(id)} with mask ${mask}`)
    assert.equal(progress.complete, passes.length === 4)
  }
})

test('Puzzles and Security number each floor left to right, starting at ground level', () => {
  for (const hub of hubs.filter(hub => ['Puzzles', 'Security'].includes(hub.name))) {
    const doors = [...hub.courseDoors].sort((a, b) => b.y - a.y || a.x - b.x)
    const labels = hub.texts.filter(t => /^\d$/.test(t.text)).sort((a, b) => b.y - a.y)
    const numbers = doors.map(door => labels.find(t => Math.abs(t.x + t.w / 2 - door.x) <= 10
      && t.y + t.h < door.y)?.text)
    assert.deepEqual(numbers, ['1', '2', '3', '4', '5', '6'], hub.name)
  }
})

test('the concourse numbers its bulkheads 0 to 7 in the order its wiring opens the required wings', () => {
  const concourse = hubs.find(hub => hub.name === 'Concourse')
  const numbered = (concourse.texts ?? []).filter(text => /^[0-9]$/.test(text.text)).map(text => {
    const bulkhead = concourse.bulkheads.find(b => Math.abs(text.x + text.w / 2 - b.x) <= 10 && text.y < b.y && b.y - text.y <= 300)
    assert.ok(bulkhead, `the painted ${text.text} hangs over a bulkhead`)
    return [Number(text.text), name(bulkhead.to)]
  }).sort((a, b) => a[0] - b[0])
  const required = campaign.wings.filter(wing => !wing.optional).map(wing => name(wing.level))
  assert.deepEqual(numbered, [name(campaign.start), ...required].map((area, i) => [i, area]))
})

test('Assessment requires five Security and any five Puzzles passes, including on older saves', () => {
  const [security, puzzles, assessment] = campaign.wings.slice(-3)
  const prior = campaign.wings.slice(0, -3).flatMap(wing => wing.courses)
  const fiveSecurity = security.courses.slice(1)
  // Puzzles used to be available before Security. Keep the passes without bypassing Security.
  const legacy = progressFor(new Set([...prior, ...fiveSecurity.slice(1), ...puzzles.courses]))
  assert.deepEqual(evaluationLines(campaign, legacy, byId).slice(-2), ['PUZZLES SEALED', 'ASSESSMENT SEALED'])
  for (const skipped of puzzles.courses) {
    const five = puzzles.courses.filter(id => id !== skipped)
    const passed = new Set([...prior, ...fiveSecurity, ...five])
    const ready = progressFor(passed)
    assert.deepEqual(evaluationLines(campaign, ready, byId).slice(-2), ['PUZZLES 5/6', 'ASSESSMENT 0/5'])
    assert.equal(linkOpen(campaign, ready, byId, assessment.courses[0]), true)
    assert.equal(linkOpen(campaign, ready, byId, ascent), false)
    passed.delete(five[0])
    const short = progressFor(passed)
    assert.deepEqual(evaluationLines(campaign, short, byId).slice(-2), ['PUZZLES 4/6', 'ASSESSMENT SEALED'])
    assert.equal(linkOpen(campaign, short, byId, assessment.courses[0]), false)
  }
})

test('previous Assessment passes cannot complete the evaluation with two puzzles unfinished', () => {
  const puzzles = campaign.wings.find(wing => name(wing.level) === 'Puzzles')
  const passed = new Set(campaign.wings.flatMap(wing => wing.courses))
  passed.delete(puzzles.courses[0])
  const progress = progressFor(passed)
  assert.deepEqual([progress.complete, progress.passed, progress.required], [true, 46, 47])
  passed.delete(puzzles.courses[1])
  const short = progressFor(passed)
  assert.equal(short.complete, false)
  assert.equal(short.released, false)
  assert.equal(linkOpen(campaign, short, byId, ascent), false)
})

test('any six Construction passes open Gravity, while five keep it sealed', () => {
  const construction = campaign.wings.find(wing => wing.level === 'facility-construction')
  const others = campaign.wings.filter(wing => wing !== construction && !wing.optional).flatMap(wing => wing.courses)
  const gravity = campaign.wings.find(wing => name(wing.level) === 'Gravity')
  assert.equal(construction.courses.length, 7)
  for (const skipped of construction.courses) {
    const six = construction.courses.filter(id => id !== skipped)
    const passed = new Set([...others, ...six])
    const progress = progressFor(passed)
    assert.equal(progress.complete, true)
    assert.equal(linkOpen(campaign, progress, byId, skipped), true)
    assert.equal(linkOpen(campaign, progress, byId, gravity.courses[0]), true)
    passed.delete(six[0])
    const short = progressFor(passed)
    assert.equal(short.complete, false)
    assert.equal(linkOpen(campaign, short, byId, gravity.courses[0]), false)
  }
})
