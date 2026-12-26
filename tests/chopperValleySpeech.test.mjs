import assert from 'node:assert/strict'
import test from 'node:test'
import { directory } from '../src/games/chopperValley/residents.ts'
import { voiceOf } from '../src/games/chopperValley/voiceCast.ts'
import { cadence, syllables } from '../src/games/chopperValley/cadence.ts'
import { radioCall, speech, spokenWords } from '../src/games/chopperValley/speech.ts'
import { phraseSamples, radioClick, voiceRate } from '../src/games/chopperValley/voices.ts'
import { practiceSession } from '../src/games/chopperValley/autosave.ts'
import { arrive } from '../src/games/chopperValley/arrival.ts'

const rms = data => Math.hypot(...data) / Math.sqrt(data.length)

function valley() {
  const { flight: f } = practiceSession('arm')
  const kit = f.staff.find(a => a.profile.id === 'kit')
  Object.assign(f.pilot, { mode: 'walking', x: kit.x + 3, y: kit.y })
  return { f, kit, talk: speech() }
}

test('a line is said in time with its words', () => {
  assert.deepEqual(['town', 'Riverside', 'little', 'the', 'slowed', 'wanted', '12000'].map(syllables), [1, 3, 2, 1, 1, 2, 3])
  const { duration, phrases } = cadence('You made it! I’m Kit. Want to see her?')
  assert.deepEqual(phrases.map(p => p.beats.length), [3, 2, 4])
  assert.ok(phrases[2].rise > 0 && phrases[1].rise < 0)
  assert.ok(phrases.every((p, i) => !i || p.at > phrases[i - 1].at + phrases[i - 1].length))
  // Long lines hurry up so the text never goes before the voice.
  assert.ok(cadence('one two three four five six seven eight nine ten eleven twelve.', 2.2).duration <= 2.2)
  assert.ok(duration > 1.3 && duration < 3)
})

test('a line leans where a person would', () => {
  const lean = words => cadence(words).phrases.map(p => p.beats.findIndex(b => b.stress === Math.max(...p.beats.map(b => b.stress))))
  assert.deepEqual(lean('There you are!'), [2])
  assert.deepEqual(lean('Slow down, I want a proper look.'), [1, 5])
  assert.deepEqual(lean('Give me a moment.'), [3])
  const [{ beats }] = cadence('I want a proper look.').phrases
  // Small words go by quickly and the last one lingers.
  assert.ok(beats[1].length > 1.4 * beats[2].length)
  assert.ok(beats.at(-1).length > beats[1].length)
})

test('numbers, keys and labels are read, not said', () => {
  assert.equal(spokenWords('Kit · Slow down, I want a proper look · Under 21 m/s').words, 'Slow down, I want a proper look')
  assert.equal(spokenWords('Kit · There it is! · 45%').words, 'There it is!')
  assert.equal(spokenWords('Fly Kit to Riverside'), undefined)
  const { f, talk } = valley()
  // A place isn't a person.
  assert.equal(talk(f, [{ slot: 'task', text: 'Riverside · Soft landing', until: f.time + 5 }]).next, undefined)
})

test('somebody close by just talks, and somebody far away is on the radio', () => {
  const { f, talk } = valley()
  const near = talk(f, [{ slot: 'task', text: 'Kit · Nice landing.', until: f.time + 5 }]).next
  assert.equal(near.id, 'kit')
  assert.equal(near.radio, false)
  f.time += 6
  f.pilot.x += 300
  assert.equal(talk(f, [{ slot: 'task', text: 'Kit · Come on home.', until: f.time + 5 }]).next.radio, true)
  // A new call is always over the radio, and is only read out once.
  f.time += 6
  const call = [{ slot: 'call', text: 'Late request at Town green · Kit', call: true }]
  const { next } = talk(f, call)
  assert.ok(next.radio && next.phrases[0].at > .5)
  f.time += 60
  assert.equal(talk(f, call).next, undefined)
  assert.ok(radioCall('Kit', 'Rescue at the falls.').radio)
})

test('a passenger finishes the sentence before the text moves on, and does not repeat it', () => {
  const { f, talk } = valley()
  const row = text => talk(f, [{ slot: 'task', text, row: true }])
  const first = row('Kit · Town green is out to the right.')
  assert.ok(first.next)
  f.time += .3
  const early = row('Kit · Town green is straight ahead.')
  assert.equal(early.shown[0], 'Kit · Town green is out to the right.')
  assert.equal(early.next, undefined)
  f.time += first.next.duration + .2
  const after = row('Kit · Town green is straight ahead.')
  assert.equal(after.shown[0], 'Kit · Town green is straight ahead.')
  assert.ok(after.next)
  // Counting up doesn't start the line again.
  f.time += 5
  assert.ok(row('Kit · There it is! · 3%').next)
  f.time += .1
  const counting = row('Kit · There it is! · 9%')
  assert.equal(counting.shown[0], 'Kit · There it is! · 9%')
  assert.equal(counting.next, undefined)
  f.time += 5
  assert.equal(row('Kit · Town green is straight ahead.').next, undefined)
  // Real news cuts in, and a line that goes away takes its voice with it.
  f.time += 25
  assert.ok(row('Kit · Town green is behind us.').next)
  f.time += .2
  const news = talk(f, [{ slot: 'task', text: 'Kit · That’s town.', until: f.time + 5 }])
  assert.ok(news.next && news.cut)
  f.time += .2
  assert.equal(talk(f, [{ slot: 'task', text: '' }]).cut, true)
})

test('what the pilot has to do next never waits for somebody to finish talking', () => {
  const { f, talk } = valley()
  const row = text => talk(f, [{ slot: 'task', text, row: true }])
  assert.ok(row('Kit · Look for the row of cottages on the north shore. · Hold C for chart').next)
  f.time += .2
  const task = row('Fly to Lake shore')
  assert.deepEqual([task.shown[0], task.cut], ['Fly to Lake shore', true])
  // On the radio, news goes straight up.
  f.time += 30
  f.pilot.x += 300
  assert.ok(row('Kit · Sweep the searchlight along the ridge.').next.radio)
  f.time += .2
  const found = row('Kit · Two flashes. Jo at the trail.')
  assert.equal(found.shown[0], 'Kit · Two flashes. Jo at the trail.')
  assert.ok(found.next && found.cut)
})

test('each person has their own voice, and radio calls start and end with a click', () => {
  const [phrase] = cadence('Back to Town green.').phrases
  const kit = phraseSamples('kit', phrase, 3), ken = phraseSamples('ken', phrase, 3)
  assert.equal(kit.length, Math.ceil((phrase.length + .03) * voiceRate))
  assert.ok(rms(kit) > .01 && kit.every(Number.isFinite))
  assert.notDeepEqual(kit.slice(0, 4000), ken.slice(0, 4000))
  for (const opening of [true, false]) {
    const click = radioClick(opening)
    assert.ok(click.every(v => Math.abs(v) < .2) && Math.max(...click) > .02)
    assert.ok(Math.abs(click.at(-1)) < .005)
  }
})

test('nobody in the valley sounds like anybody else', () => {
  const voices = directory.map(p => [p.id, voiceOf(p.id)])
  const semitones = (a, b) => 12 * Math.log2(a / b)
  for (const [i, [a, v]] of voices.entries()) {
    assert.ok(v.pitch >= 90 && v.pitch <= 255 && v.mouth > .8 && v.mouth < 1.2, a)
    for (const [b, w] of voices.slice(i + 1)) {
      const apart = Math.hypot(semitones(v.pitch, w.pitch) / 1.5, (v.mouth - w.mouth) / .05, (v.breath - w.breath) / .4,
        (v.lilt - w.lilt) / .35, (v.pace - w.pace) / .08, (v.gravel - w.gravel) / .3)
      assert.ok(apart > 1.2, a + ' and ' + b + ' ' + apart)
    }
  }
  // Quick talkers take less time over the same words.
  assert.ok(radioCall('Mel', 'Back to Town green.').duration < radioCall('Ray', 'Back to Town green.').duration * .85)
})

test('the SUV starts the summer with its headlights off', () => {
  const { f } = valley()
  arrive(f, 'road')
  assert.equal(!!f.truck.headlights, false)
})
