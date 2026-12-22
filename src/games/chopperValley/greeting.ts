import type { Mood } from './sentiment.ts'
import type { BoardingPose } from './crew.ts'
import { ease } from './gait.ts'

// The pilot greets, the other person responds, then the pilot nods.
// Timing is shared by both characters and the two parts of the sound.
const delivery = {
  happy:   { pause: .1,  length: .87, lift: .94, nod: 1.2, pitch: 1.06, rise: -.15 },
  awkward: { pause: .32, length: .73, lift: .49, nod: .56, pitch: .99, rise: .28 },
  anxious: { pause: .05, length: .95, lift: .55, nod: .64, pitch: 1.14, rise: .12 },
  grumpy:  { pause: .38, length: .55, lift: .12, nod: .16, pitch: .8,  rise: -.34 },
  cool:    { pause: .24, length: .7,  lift: .4,  nod: .7,  pitch: .94, rise: -.21 },
}

export function greeting(mood: Mood, repeated: boolean, started: number) {
  const { pause, length, ...shape } = delivery[mood]
  const hello = repeated ? .28 : .46
  const reply = .12 + hello + pause
  const end = reply + length * (repeated ? .65 : 1)
  return { mood, repeated, started, hello, reply, end, duration: end + .43, ...shape }
}
export type Greeting = ReturnType<typeof greeting>

export function greetPose(pose: BoardingPose, g: Greeting, time: number) {
  const t = time - g.started
  const lift = ease(t / .29) * ease((g.reply + .14 - t) / .31) * (g.repeated ? .46 : 1)
  const nod = ease((t - g.end + .09) / .21) * ease((g.duration - t) / .31)
  pose.look = .08 * lift - .24 * nod
  pose.duck = .055 * nod
  pose.twist = -.12 * lift
  pose.gripWeight = side => side > 0 ? lift : 0
  pose.hand = () => [.32, .37, 1.38 + .06 * lift]
  pose.elbowDown = .87
}
