/** Door and pod movement is presentation only. Keep the pose, shadow and light
 * mount on the same step without moving the actor used for collisions. */
import type { RobotState, Run } from '../challenge.ts'
import type { EntranceAnimation } from '../goal.ts'
import type { AthletePose } from '../athleteRig.ts'
import { awakeningPose, presentedAthletePose } from '../athletePose.ts'
import { AWAKENING_SECONDS, ENTRANCE_WALK_SECONDS, awakeningProgress, chargingBayOpening, entranceVisibility, goalEase, isOutdoorGoal } from '../goal.ts'
import { doorwayExitOpacity, doorwayExitPose, doorwayStepOutPose, doorwayWalkIn } from '../poses/doorwayPose.ts'
import { repulsorBotPose, repulsorBotPresentation } from '../repulsorBotRig.ts'
import { createPlayer, type Player } from '../model.ts'
import { bodySize } from '../sizeFrame.ts'
import { CLIMBER_Z } from './ladders3d.ts'
import { POD_SLEEP_Z, podLift } from './bays3d.ts'
import { WALL_Z } from './space.ts'

// Room for the far gauntlet of the larger Rbot in front of the painted opening.
const DOORWAY_Z = WALL_Z - 14
let standing: AthletePose | undefined

export interface Passage {
  z: number
  pod: boolean
  lift: number
  opacity: number
  pose: AthletePose
}

// Some portals open directly onto a wall ladder. A full step from the wall
// would put a rail through the helmet in the first frames of the reveal.
function doorwayDepth(run: Run, actor: Player, doorX: number) {
  const size = bodySize(actor)
  const rails = run.level.climbables.ladders.some(l => Math.abs(l.x - doorX) < 30 * size &&
    l.top < actor.y && l.bottom > actor.y - 70 * size)
  return rails ? CLIMBER_Z - 10 * size : DOORWAY_Z
}

function stepOut(run: Run, actor: Player, pose: AthletePose, elapsed: number, opacity: number, door?: EntranceAnimation): Passage {
  const pod = !door, size = bodySize(actor)
  const progress = pod ? (elapsed - 2.45) / (AWAKENING_SECONDS - 2.45) : elapsed / ENTRANCE_WALK_SECONDS
  const depth = door ? doorwayDepth(run, actor, door.toX) : POD_SLEEP_Z
  const z = depth * (1 - goalEase(progress))
  // The front boot reaches the room first. Keep the other foot up until
  // it has cleared the sill too, then take the weight on the lower foot.
  const lift = pod ? podLift(z - 5.9 * size, size) : 0
  const ledge = pod ? (podLift(z, size) - lift) / size : 0
  const travel = door ? (door.toX - door.fromX) * actor.facing / size : 0
  return { z, pod, lift, opacity, pose: doorwayStepOutPose(pose, progress, travel, ledge) }
}

function playerPassage(run: Run): Passage | undefined {
  const entrance = !run.started && run.entrance
  if (entrance && !entrance.hatch) {
    const { player, elapsed } = entrance, pod = entrance.kind === 'charging-bay'
    const pose = pod ? awakeningPose(player, awakeningProgress(elapsed)) : presentedAthletePose(run.player)
    const opacity = pod ? .45 + .55 * chargingBayOpening(elapsed) : entranceVisibility(elapsed)
    return stepOut(run, player, pose, elapsed, opacity, pod ? undefined : entrance)
  }
  if (run.exit && !run.exit.hatch && (run.hub || !isOutdoorGoal(run.level.goal))) {
    const t = run.exit.elapsed
    standing ??= presentedAthletePose(createPlayer())
    return { z: doorwayDepth(run, run.player, run.exit.toX) * doorwayWalkIn(t), pod: false, lift: 0, opacity: doorwayExitOpacity(t),
      pose: doorwayExitPose(presentedAthletePose(run.player), standing, t) }
  }
}

function robotPassage(run: Run, robot: RobotState): Passage | undefined {
  const waking = robot.awakening && robot.awakening.elapsed < AWAKENING_SECONDS ? robot.awakening : undefined
  const animation = robot.entrance ?? waking
  if (!animation || !robot.actor) return
  if (robot.entrance) return stepOut(run, robot.entrance.player, repulsorBotPose(robot.actor), animation.elapsed, entranceVisibility(animation.elapsed), robot.entrance)
  return stepOut(run, robot.actor, repulsorBotPresentation(robot).pose, animation.elapsed, 1)
}

/** Solve a visible transition once for the lamp, body, and shadow passes. */
export function framePassages(run: Run) {
  let steps: Map<RobotState, Passage> | undefined
  return {
    player: playerPassage(run),
    robot(robot: RobotState) {
      const known = steps?.get(robot)
      if (known) return known
      const step = robotPassage(run, robot)
      if (step) (steps ??= new Map()).set(robot, step)
      return step
    },
  }
}
