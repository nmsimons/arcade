import type { RobotState } from './challenge.ts'
import type { WorldPaint } from './worldPaint.ts'
import { REPULSOR_BOT_WINDUP, repulsorBotHand } from './repulsorBot.ts'
import { repulsorBotPresentation } from './repulsorBotRig.ts'
import { robotHeadlightPose } from './robotHeadlight.ts'
import { ROBOT_PALETTE } from './equipmentPalette.ts'
import { drawAthlete, type AthleteLayers } from './athleteDraw.ts'
import { turnAndroidFace } from './androidArtwork.ts'
import { bodySize } from './sizeFrame.ts'
import { wallFrameAngle } from './wallFrame.ts'

/** The visor slit across Rbot's face, in its head's own units, in profile and full face, and its repulsor's amber. */
const VISOR = { profile: [1.2, 5.8], front: [-3.1, 3.1], y: -2.2, h: 1.9, color: '#ffd27a' }

/** The player's solved walk, feet, grips and arm animation with Rbot's own build (REPULSOR_BOT_BUILD), at its size. */
export function drawRepulsorBot(ctx: CanvasRenderingContext2D, robot: RobotState, powered: boolean, paint: WorldPaint, headlightFade = 0, layers: AthleteLayers = 'all') {
  const { actor, pose, opacity } = repulsorBotPresentation(robot)
  if (opacity <= 0) return
  paint(ctx, 0, () => {
    ctx.save(); ctx.globalAlpha *= opacity
    drawAthlete(ctx, actor, ROBOT_PALETTE.body, pose, layers)
    ctx.restore()
  })
  // Its near arm alone, drawn over a body it holds: the rest of it is already drawn.
  if (layers === 'near-arm') return
  // A lit visor, so the robot reads at night, as long as it has power and its face is turned toward us.
  if (powered && !actor.climbing && (pose.backView ?? 0) < .5) paint(ctx, 1, () => {
    const size = bodySize(actor)
    ctx.save(); ctx.globalAlpha *= opacity; ctx.translate(actor.x, actor.y); ctx.rotate(wallFrameAngle(actor.wall))
    ctx.scale(actor.facing * size, (actor.inverted ? -1 : 1) * size); ctx.translate(...pose.head); ctx.rotate(pose.headTilt ?? 0)
    ctx.scale(pose.headScale ?? 1, pose.headScale ?? 1); ctx.scale(pose.headWidth ?? 1, 1)
    paintVisor(ctx, pose.faceView ?? 0, pose.backView ?? 0)
    ctx.restore()
  })
  drawRepulsorSignals(ctx, robot, powered, paint, headlightFade)
}

export function paintVisor(ctx: CanvasRenderingContext2D, face: number, back: number, color = VISOR.color) {
  // The slit comes round with the face as the head turns to the camera, and on past it to the other profile.
  let front = face
  if (front > 1) { ctx.scale(-1, 1); front = Math.max(0, 2 - front) }
  turnAndroidFace(ctx, back); ctx.fillStyle = color
  const [from, to] = [0, 1].map(i => VISOR.profile[i] + (VISOR.front[i] - VISOR.profile[i]) * Math.min(1, front))
  ctx.beginPath(); ctx.roundRect(from, VISOR.y, to - from, VISOR.h, VISOR.h / 2); ctx.fill()
}

/** The charge warning must remain visible above the gauntlet in either renderer. */
export function drawRepulsorSignals(ctx: CanvasRenderingContext2D, robot: RobotState, powered: boolean, paint: WorldPaint, headlightFade: number, mount?: { x: number; y: number }) {
  if (robot.entrance) return
  if (headlightFade > 0) {
    const light = mount ?? robotHeadlightPose(robot)
    paint(ctx, 1, () => {
      ctx.save(); ctx.globalAlpha *= headlightFade; ctx.fillStyle = '#f4f2e9'
      ctx.beginPath(); ctx.arc(light.x, light.y, 1.7, 0, Math.PI * 2); ctx.fill(); ctx.restore()
    })
  }
  if (!powered || robot.phase !== 'windup') return
  const { from, direction } = repulsorBotHand(robot), charge = Math.min(1, robot.time / REPULSOR_BOT_WINDUP)
  paint(ctx, 1, () => {
    ctx.save(); ctx.translate(...from); ctx.rotate(Math.atan2(direction[1], direction[0]))
    ctx.fillStyle = '#e5bf77'
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = .25 + .75 * Math.max(0, Math.min(1, charge * 3 - i))
      ctx.fillRect(-4 - i * 5, -5, 2.5, 10)
    }
    ctx.globalAlpha = .5 + .5 * charge; ctx.fillStyle = '#fff2c7'
    ctx.beginPath(); ctx.arc(0, 0, 1.5 + charge * 2, 0, Math.PI * 2); ctx.fill(); ctx.restore()
  })
}
