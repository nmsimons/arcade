import assert from 'node:assert/strict'
import test from 'node:test'
import { OPPONENTS } from '../src/games/bumperBall/ai.ts'
import { RACER, PICKUP, PAINTS } from '../src/games/bumperBall/cars.ts'
import { bracket, drawRivals, enterTournament, finishRound, nextRival, tournamentStage } from '../src/games/bumperBall/tournament.ts'

const choice = { chassis: RACER, paint: PAINTS[2] }
const enter = () => enterTournament(choice, drawRivals(() => 0))
const play = (run, win) => finishRound(run, win ? 3 : 2, win ? 2 : 3, () => .9)
const won = run => play(run, true)
const lost = run => play(run, false)

test('draws use three different rivals, with all 24 seedings available', () => {
  const draws = new Set()
  for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 2; c++) {
    const stream = [a / 4, b / 3, c / 2]
    const draw = drawRivals(() => stream.shift())
    assert.equal(new Set(draw).size, 3)
    assert.ok(draw.every(opponent => OPPONENTS.includes(opponent)))
    draws.add(draw.join(','))
  }
  assert.equal(draws.size, 24)
})

test('one early defeat adds an elimination match, then the lower winner must win twice in the finals', () => {
  const selection = { ...choice }
  let run = enterTournament(selection, drawRivals(() => 0))
  selection.chassis = PICKUP
  selection.paint = PAINTS[0]
  assert.equal(finishRound(run, 2, 2), run)
  run = lost(run)
  assert.equal(tournamentStage(run), 'active')
  assert.equal(run.scores.length, 3)
  assert.equal(nextRival(run), 'Striker')
  run = won(run)
  assert.equal(nextRival(run), 'Classic')
  run = won(run)
  assert.equal(nextRival(run), 'Keeper')
  run = won(run)
  assert.equal(tournamentStage(run), 'active')
  assert.equal(nextRival(run), 'Keeper')
  run = won(run)
  assert.deepEqual(run.car, choice)
  assert.equal(tournamentStage(run), 'champion')
  assert.equal(run.scores.length, 7)
})

test('the unbeaten finalist gets a decider after a loss, or takes the cup in three straight wins', () => {
  const run = won(won(enter()))
  assert.equal(run.scores.length, 5)
  assert.equal(tournamentStage(won(run)), 'champion')
  assert.equal(won(run).scores.length, 6)
  const reset = lost(run)
  assert.equal(nextRival(reset), nextRival(run))
  assert.equal(tournamentStage(won(reset)), 'champion')
  assert.equal(tournamentStage(lost(reset)), 'eliminated')
})

test('every completed bracket gives all three runners-up exactly two losses, even after player elimination', () => {
  const visit = run => {
    const matches = bracket(run.draw, run.scores)
    assert.deepEqual(bracket(run.draw, run.scores), matches)
    if (tournamentStage(run) === 'active') {
      const next = matches[run.scores.length]
      assert.ok(next.players.includes('You'))
      assert.ok(next.players.includes(nextRival(run)))
      for (const outcome of [won(run), lost(run)]) {
        assert.deepEqual(outcome.scores.slice(0, run.scores.length), run.scores)
        visit(outcome)
      }
      return
    }
    assert.equal(nextRival(run), undefined)
    assert.equal(won(run), run)
    for (const match of matches) {
      assert.notEqual(match.players[0], match.players[1])
      assert.notEqual(match.score[0], match.score[1])
    }
    const champion = matches.at(-1).winner
    for (const driver of ['You', ...run.draw]) {
      const losses = matches.filter(match => match.loser === driver).length
      if (driver === champion) assert.ok(losses < 2)
      else assert.equal(losses, 2)
    }
  }
  visit(enter())
})
