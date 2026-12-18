import { OPPONENTS } from './ai.ts'
import type { Opponent } from './ai'
import type { PlayerCar } from './cars'

export type Driver = Opponent | 'You'
export type Draw = readonly [Opponent, Opponent, Opponent]
type Score = readonly [number, number]
export type Tournament = { car: PlayerCar; draw: Draw; scores: readonly Score[] }

// Draw once on opening the bracket, before the garage locks at kickoff.
export function drawRivals(random = Math.random): Draw {
  const pool = [...OPPONENTS]
  const pick = () => pool.splice(Math.floor(random() * pool.length), 1)[0]
  return [pick(), pick(), pick()]
}

export function enterTournament(car: PlayerCar, draw: Draw): Tournament {
  return { car: { ...car }, draw, scores: [] }
}

export const MATCH_NAMES = [
  'Semifinal A', 'Semifinal B', 'Upper final', 'Elimination', 'Lower final', 'Grand final', 'Decider',
]

export function bracket(draw: Draw, scores: readonly Score[] = []) {
  const fixture = (index: number, first?: Driver, second?: Driver) => {
    const score = scores[index]
    const players = [first, second] as const
    const won = score && score[0] > score[1]
    return {
      index, players, score, winner: score && (won ? first : second), loser: score && (won ? second : first),
    }
  }
  const a = fixture(0, 'You', draw[0])
  const b = fixture(1, draw[1], draw[2])
  const upper = fixture(2, a.winner, b.winner)
  const elimination = fixture(3, a.loser, b.loser)
  const lower = fixture(4, elimination.winner, upper.loser)
  const final = fixture(5, upper.winner, lower.winner)
  const matches = [a, b, upper, elimination, lower, final]
  // Only the lower finalist has a loss going into the grand final.
  if (final.winner && final.winner === lower.winner) matches.push(fixture(6, upper.winner, lower.winner))
  return matches
}

export function nextRival(run: Tournament) {
  const match = bracket(run.draw, run.scores)[run.scores.length]
  if (!match) return
  const [first, second] = match.players
  if (first === 'You' && second !== 'You') return second
  if (second === 'You' && first !== 'You') return first
}

export function tournamentStage(run: Tournament) {
  const matches = bracket(run.draw, run.scores)
  const champion = matches.at(-1)?.winner
  if (champion) return champion === 'You' ? 'champion' : 'eliminated'
  return 'active'
}

// Simulate CPU-only fixtures once, when the preceding match finishes.
// An attacking pairing creates more chances than a defensive one.
function simulate(first: Opponent, second: Opponent, random: () => number): Score {
  const chances = first === 'Keeper' || second === 'Keeper' ? 6 : first === 'Striker' || second === 'Striker' ? 10 : 8
  const goals = () => {
    let tally = 0
    for (let i = 0; i < chances; i++) if (random() < .36) tally++
    return tally
  }
  const score: [number, number] = [goals(), goals()]
  if (score[0] === score[1]) score[random() < .5 ? 0 : 1]++
  return score
}

export function finishRound(run: Tournament, you: number, cpu: number, random = Math.random): Tournament {
  const match = bracket(run.draw, run.scores)[run.scores.length]
  if (!match || !match.players.includes('You') || you === cpu) return run
  const result: Score = match.players[0] === 'You' ? [you, cpu] : [cpu, you]
  const scores = [...run.scores, result]
  // After elimination, finish the field so the player sees who took the cup.
  for (;;) {
    const next = bracket(run.draw, scores)[scores.length]
    if (!next) break
    const [first, second] = next.players
    if (!first || !second || first === 'You' || second === 'You') break
    scores.push(simulate(first, second, random))
  }
  return { ...run, scores }
}
