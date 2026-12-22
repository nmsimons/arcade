import type { Journey } from './errands.ts'
import type { Flight } from './flight.ts'
import { ladderEnd, ladderPose, overEdge, stepOver } from './ladder.ts'
import { towerLadder as ladder } from './lookout.ts'

type Person = Flight['staff'][number]
const facing = -Math.PI / 2
const rise = ladderEnd(ladder) - ladder.base
const mount = 0.26,
  span = mount + rise / 1.13,
  duration = span + stepOver

// Reverse the same planted rung contacts and step over the gate on
// the way down. The surveyed walk stops on each side of the ladder.
export function climbWatch(a: Person, j: Journey, dt: number) {
  const start = j.path[j.next - 1],
    dest = j.path[j.next]
  const up = start.z < dest.z
  const bottom = up ? start : dest,
    top = up ? dest : start
  j.climbing = Math.min(duration, j.climbing! + dt)
  const t = up ? j.climbing : duration - j.climbing
  if (t >= span) overEdge(a, ladder, top, (t - span) / stepOver)
  else {
    a.x = bottom.x
    a.y = bottom.y
    a.z = bottom.z + Math.max(0, t - mount) * 1.13
  }
  if (j.climbing < duration) return false
  Object.assign(a, { x: dest.x, y: dest.y, z: dest.z })
  return true
}

export function watchPose(a: Person, j: Journey) {
  const from = j.path[j.next - 1],
    to = j.path[j.next]
  const start = from.z < to.z ? from : to,
    end = from.z < to.z ? to : from
  const t = from === start ? j.climbing! : duration - j.climbing!
  const over = t > span
  return ladderPose(
    {
      x: a.x,
      y: a.y,
      z: a.z,
      yaw: a.yaw,
      feet: a.feet,
      travel: {
        mode: over ? 'mantle' : 'ladder',
        start,
        end,
        facing,
        span: 0,
        time: over ? t - span : t,
        restZ: a.z,
        climbRest: 0,
        fromAir: false,
      },
    },
    ladder,
  )
}
