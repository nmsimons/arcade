import { gravityPlateActive } from './gravity.ts'
import { wallLettering } from './wallDoor.ts'
import { drawForceField } from './forceFieldRender.ts'
import { drawGravityDust, drawGravityPlate, drawGravityRegion, drawWaterRegion, drawWaterSurfaceDetails } from './gravityRender.ts'
import { drawLevelBackdrop, drawMovementEffects } from './render.ts'
import { drawWallWiring } from './wallWiring.ts'
import { drawWallTexts } from './wallText.ts'
import { wallWear } from './wallWear.ts'
import { drawHubDoors, hubDoorBounds } from './hub.ts'
import { exitChevrons } from './exitGate.ts'
import { drawAthlete, drawCheckpointMarkers, drawLadders, drawRopes, drawTerrain } from './render.ts'
import { ceilingHatchOpening, HATCH_RISE, HATCH_WIDTH, SHAFT_COLOR, drawFloorHatch, drawHatchSill, drawShaftShade, floorHatchLadder, FLOOR_SHAFT_DEPTH } from './hatch.ts'
import type { Prop, RobotState, Run, MechanismState } from './challenge.ts'
import type { Goal } from './goal.ts'
import type { BusEnding } from './busEnding.ts'
import { drawBusGoal } from './busEndingRender.ts'
import { GOAL_LIGHT_HEIGHT, GOAL_OPEN_SECONDS, awakeningProgress, drawDoorChevrons, chargingBayOpening, drawChargingBayCover, drawDoorway, entranceDoor, entranceOpening, entranceVisibility, goalBounds, goalDoor, goalEase, goalPoleX, ROBOT_BAY_WIDTH_SCALE, doorwayEntrance } from './goal.ts'
import type { AndroidAppearance } from './androidArtwork.ts'
import { drawWallTimer } from './wallTimer.ts'
import { gradeClock, gradeTimes } from './grading.ts'
import { powerDownFlash, powerDownWarning } from './powerDownWarning.ts'
import { drawPickup, TIME_PENALTY_COLOR } from './pickups.ts'
import { drawCoinSwitch } from './coins.ts'
import { gameCamera } from './camera.ts'
import { isHorizontalGate } from './mechanisms.ts'
import { mechanismCornerRadii } from './mechanismAppearance.ts'
import type { CornerRadii } from './mechanismAppearance.ts'
import { robotSize, robotTop } from './robotPhysics.ts'
import { robotHeadlightY, ROBOT_HEADLIGHT_X } from './robotHeadlight.ts'
import { ambientPaint, paintNormally } from './worldPaint.ts'
import type { Exposure, WorldLayer, WorldPaint } from './worldPaint.ts'
import { drawLightFixtures } from './lightFixture.ts'
import type { LightSource } from './lightingModel.ts'
import { pressurePlatePosition } from './pressurePlateMount.ts'
import { drawFloatSwitchArm } from './floatSwitch.ts'
import { drawLevelGauge } from './levelGauge.ts'
import { drawWallLight } from './wallLight.ts'
import { nightModeEnabled } from './ambientLight.ts'
import { drawLabLogo, LAB_LOGO_HEIGHT, LAB_LOGO_WIDTH } from '../../branding/lab.ts'
import { drawGadgets, drawLooseGadget } from './gadgetRender.ts'
import { drawRepulsorBot } from './repulsorBotRender.ts'
import { EMP_PALETTE, ROBOT_PALETTE } from './equipmentPalette.ts'
import { awakeningPose, presentedAthletePose } from './athletePose.ts'
import { athleteLightBounds, drawAthleteLights, type AthleteLayers } from './athleteDraw.ts'
import { heldRobot } from './clinch.ts'
import type { AthletePose } from './athleteRig.ts'
import type { Player } from './characterTypes.ts'
import { glancePose, idleGlance, robotsStir } from './idleGlance.ts'
import { powerOut } from './power.ts'
import { layerSkipped } from './measureLayers.ts'
import { drawImpactEffects, drawSplashes, drawSparkEffects } from './impactRender.ts'
import { drawSlabBrackets, slabBracketsPreviewed } from './slabBrackets.ts'
import { crateSliding, fillSnappedRect, pixelGrid, snapLength, snapRect } from './pixelGrid.ts'

const rounded = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, radius) }
export const BALL_COLOR = '#8f9e98'
export function drawPressurePlate(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, active: boolean, depression: number, ceiling = false, facing?: 'left' | 'right') {
  if (facing) {
    // A wall plate: the same base and pad turned onto the face, the pad sinking toward the wall when pressed.
    const side = facing === 'right' ? 1 : -1
    ctx.fillStyle = '#738575'; ctx.fillRect(side > 0 ? x : x - 3, y - 3, 3, width + 6)
    ctx.fillStyle = active ? '#9bb878' : '#c4a66b'; ctx.fillRect(side > 0 ? x + 4 - depression * 4 : x - 7 + depression * 4, y, 3, width)
    return
  }
  ctx.fillStyle = '#738575'; ctx.fillRect(x - 3, ceiling ? y : y - 3, width + 6, 3)
  ctx.fillStyle = active ? '#9bb878' : '#c4a66b'; ctx.fillRect(x, ceiling ? y + 4 - depression * 4 : y - 7 + depression * 4, width, 3)
}
export function drawMechanism(ctx: CanvasRenderingContext2D, m: Pick<MechanismState, 'x' | 'y' | 'definition'>, corners: CornerRadii) {
  const d = m.definition
  const body = () => { ctx.beginPath(); ctx.roundRect(m.x, m.y, d.w, d.h, corners); ctx.fill() }
  if (d.kind === 'gate') {
    ctx.fillStyle = '#8f9e98'; body()
    ctx.fillStyle = '#667b72'
    if (isHorizontalGate(d)) {
      for (let x = m.x + 16; x < m.x + d.w - 8; x += 24) ctx.fillRect(x, m.y + 5, 2, d.h - 10)
    } else for (let y = m.y + 16; y < m.y + d.h - 8; y += 24) ctx.fillRect(m.x + 5, y, d.w - 10, 2)
  } else {
    ctx.fillStyle = '#b3a28d'; body()
    ctx.fillStyle = '#938777'
    const pitch = 16, slotWidth = 3
    // Keep the existing slot count, then centre the full row including the last slot's width.
    const count = Math.ceil((d.w - 20) / pitch)
    const inset = (d.w - ((count - 1) * pitch + slotWidth)) / 2
    for (let i = 0; i < count; i++) ctx.fillRect(m.x + inset + i * pitch, m.y + d.h * .35, slotWidth, d.h * .3)
  }
}
export function drawProp(ctx: CanvasRenderingContext2D, b: Prop) {
  if (b.gadget) { drawLooseGadget(ctx, b); return }
  const r = b.size / 2, x = b.x - r, y = b.y - b.size
  if (b.kind === 'box') {
    // A slight rock under load shouldn't switch the whole face between its
    // pixel layout and tumbling artwork on successive frames.
    const quarter = Math.round(b.angle / (Math.PI / 2)) * Math.PI / 2
    const angle = Math.abs(b.angle - quarter) * b.size * pixelGrid(ctx).scale < 1 ? quarter : b.angle
    ctx.save(); ctx.translate(b.x, b.y - r); ctx.rotate(angle); ctx.translate(-b.x, -b.y + r)
    // A crate square to the screen (at rest, physics squares it to a whole quarter turn) is drawn on whole pixels
    // (pixelGrid.ts): its face snapped once, with a one-pixel notch at each corner for the rounding, and its bevels
    // and seams whole pixels inside it, so its edges are hard rather than half-lit. A tumbling crate keeps the
    // smooth shape.
    const grid = pixelGrid(ctx), crisp = grid.square
    const [left, top, width, height] = snapRect(grid, x, y, b.size, b.size)
    if (crisp && crateSliding(b)) {
      // Keep the snapped face and seams together through subpixel horizontal travel.
      const dx = grid.a * (b.x - left - width / 2) + grid.c * (b.y - r - top - height / 2)
      ctx.translate(dx * grid.a / grid.scale ** 2, dx * grid.c / grid.scale ** 2)
    }
    const face = () => {
      ctx.beginPath()
      if (crisp) {
        const pixel = 1 / grid.scale
        ctx.rect(left + pixel, top, width - pixel * 2, height); ctx.rect(left, top + pixel, width, height - pixel * 2)
      } else ctx.roundRect(x, y, b.size, b.size, 2)
    }
    ctx.fillStyle = b.weight === 'heavy' ? '#6b777d' : '#b3a28d'
    face(); ctx.fill()
    ctx.save(); ctx.clip()
    const lit = snapLength(grid, 2), litSide = snapLength(grid, 1.5), shadeBottom = snapLength(grid, 3), shadeSide = snapLength(grid, 2)
    // The bevels meet rather than overlap, so no corner doubles up into a muddier pixel: the shade runs the full
    // bottom and right edges, and the light fills the rest of the top and left.
    ctx.fillStyle = '#ffffff30'
    ctx.fillRect(left, top, width - shadeSide, lit); ctx.fillRect(left, top + lit, litSide, height - lit - shadeBottom)
    ctx.fillStyle = '#26382d24'
    ctx.fillRect(left, top + height - shadeBottom, width, shadeBottom); ctx.fillRect(left + width - shadeSide, top, shadeSide, height - shadeBottom)
    ctx.restore()
    const seam = Math.max(1, b.size * .025), inset = b.size * .12
    if (b.weight === 'heavy') {
      ctx.fillStyle = '#4d5b62'
      for (const fraction of [1 / 3, 2 / 3]) fillSnappedRect(ctx, left + width * fraction - seam, top + inset, seam * 2, height - inset * 2, grid)
      ctx.fillStyle = '#b6c1c5'; ctx.beginPath()
      for (const dx of [inset, width - inset]) for (const dy of [inset, height - inset]) {
        ctx.moveTo(left + dx + seam, top + dy); ctx.arc(left + dx, top + dy, seam, 0, Math.PI * 2)
      }
      ctx.fill()
    } else {
      ctx.fillStyle = '#938777'
      for (const fraction of b.branded ? [.16, .84] : [1 / 3, 2 / 3]) fillSnappedRect(ctx, left + inset, top + height * fraction - seam / 2, width - inset * 2, seam, grid)
    }
    if (b.branded) {
      const logoWidth = width * .76, logoHeight = logoWidth * LAB_LOGO_HEIGHT / LAB_LOGO_WIDTH
      drawLabLogo(ctx, left + (width - logoWidth) / 2, top + (height - logoHeight) / 2, logoWidth, b.weight === 'heavy' ? '#b6c1c5' : '#625746')
    }
    ctx.restore()
  } else {
    const cy = b.y - r
    ctx.fillStyle = b.weight === 'heavy' ? '#6b777d' : BALL_COLOR
    ctx.beginPath(); ctx.arc(b.x, cy, r, 0, Math.PI * 2); ctx.fill()
    // One subtle offset dot gives the sphere its familiar cue and reveals rolling.
    ctx.fillStyle = b.weight === 'heavy' ? '#4d5b62' : '#667b72'; ctx.beginPath()
    ctx.arc(b.x + Math.cos(b.angle) * r * .52, cy + Math.sin(b.angle) * r * .52, r * .12, 0, Math.PI * 2); ctx.fill()
    if (b.weight === 'heavy') {
      // Two smaller highlights follow the dark dot's arc around the sphere.
      ctx.fillStyle = '#b6c1c5'; ctx.beginPath()
      for (const offset of [-.65, .65]) {
        const angle = b.angle + offset, dotX = b.x + Math.cos(angle) * r * .52, dotY = cy + Math.sin(angle) * r * .52
        ctx.moveTo(dotX + r * .065, dotY); ctx.arc(dotX, dotY, r * .065, 0, Math.PI * 2)
      }
      ctx.fill()
    }
  }
}
export function drawRobot(ctx: CanvasRenderingContext2D, r: RobotState, elapsed: number, angry = false, powered = true, paint: WorldPaint = paintNormally, headlightFade = 0, layers: AthleteLayers = 'all') {
  if (r.actor) { drawRepulsorBot(ctx, r, powered, paint, headlightFade, layers); return }
  drawShovebot(ctx, r, elapsed, angry, powered, paint, headlightFade, false)
}

/** The solid renderer supplies the wheels and cab and reuses the painted markings on their front. */
export function drawShovebot(ctx: CanvasRenderingContext2D, r: RobotState, elapsed: number, angry: boolean, powered: boolean, paint: WorldPaint, headlightFade: number, markingsOnly: boolean) {
  ctx.save(); ctx.translate(r.x, r.y - 9); ctx.rotate(r.angle); ctx.translate(0, 9); ctx.scale(r.facing, 1)
  const top = robotTop(r)
  const colors = r.definition.mode === 'emp' ? EMP_PALETTE : ROBOT_PALETTE
  angry ||= r.phase === 'chase' || r.phase === 'windup' || r.phase === 'charge'
  paint(ctx, 0, () => {
    if (!markingsOnly) {
      for (const x of [-17, 17]) {
        ctx.fillStyle = '#68736e'; ctx.beginPath(); ctx.arc(x, -9, 9, 0, Math.PI * 2); ctx.fill()
        const angle = r.x / 9
        ctx.strokeStyle = '#a5afa8'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, -9); ctx.lineTo(x + Math.cos(angle) * 5, -9 + Math.sin(angle) * 5); ctx.stroke()
      }
      ctx.fillStyle = colors.body; rounded(ctx, -26, top, 51, -12 - top, 4); ctx.fill()
    }
    ctx.fillStyle = colors.edge; rounded(ctx, -2, top + 8, 21, 9, 2); ctx.fill()
    if (r.definition.mode === 'emp') {
      ctx.fillStyle = colors.light; ctx.beginPath(); ctx.moveTo(-11, top + 6); ctx.lineTo(-17, top + 17)
      ctx.lineTo(-12, top + 17); ctx.lineTo(-16, top + 27); ctx.lineTo(-6, top + 13)
      ctx.lineTo(-12, top + 13); ctx.closePath(); ctx.fill()
    }
  })
  if (powered) paint(ctx, 1, () => { ctx.fillStyle = angry ? TIME_PENALTY_COLOR : '#a5b3a7'; ctx.fillRect(11, top + 10, 5, 5) }, true,
    { x: 11, y: top + 10, w: 5, h: 5 })
  if (r.definition.headlight) {
    const y = robotHeadlightY(r)
    paint(ctx, 0, () => {
      ctx.fillStyle = '#687b71'; ctx.fillRect(ROBOT_HEADLIGHT_X - 4, y - 6, 4, 12)
      ctx.fillStyle = '#9aa38e'; ctx.fillRect(ROBOT_HEADLIGHT_X - 2, y - 4, 2, 8)
    })
    if (headlightFade > 0) {
      ctx.save(); ctx.globalAlpha *= headlightFade
      paint(ctx, 1, () => { ctx.fillStyle = '#f4f2e9'; ctx.fillRect(ROBOT_HEADLIGHT_X - 2, y - 4, 2, 8) }, true,
        { x: ROBOT_HEADLIGHT_X - 2, y: y - 4, w: 2, h: 8 })
      ctx.restore()
    }
  }
  paint(ctx, 0, () => {
    if (r.definition.mode !== 'emp') for (let y = top + 13; y <= top + 23; y += 5) { ctx.fillStyle = colors.edge; ctx.fillRect(-19, y, 9, 1.5) }
    if (powered && r.phase === 'recover') { ctx.strokeStyle = '#859384'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, -55, 10, elapsed * 9, elapsed * 9 + 2); ctx.stroke() }
  })
  ctx.restore()
}
export function drawGoal(ctx: CanvasRenderingContext2D, goal: Goal, complete = false, paint: WorldPaint = paintNormally, departure?: BusEnding, boarding = 0) {
  if (goal.kind === 'bus') {
    paint(ctx, .65, () => drawBusGoal(ctx, goal, departure, boarding), true, goalBounds(goal))
    return
  }
  if (goal.kind === 'walk-off') return
  if (goal.kind === 'overlook') {
    paint(ctx, 0, () => {
      ctx.save()
      ctx.fillStyle = '#8b9687'; ctx.fillRect(goal.x - 3, goal.y - 34, 6, 34)
      ctx.fillStyle = '#bbc1ac'; ctx.beginPath(); ctx.moveTo(goal.x - 15, goal.y - 34)
      ctx.lineTo(goal.x + 15, goal.y - 34); ctx.lineTo(goal.x + 11, goal.y - 26); ctx.lineTo(goal.x - 11, goal.y - 26); ctx.closePath(); ctx.fill()
      ctx.fillStyle = '#4c5e50'; ctx.font = '22px sans-serif'; ctx.textAlign = 'center'
      ctx.fillText('HOLD UP TO FINISH', goal.x, goal.y - 54)
      ctx.restore()
    })
    return
  }
  const pole = goalPoleX(goal), lamp = goal.y - GOAL_LIGHT_HEIGHT
  paint(ctx, 0, () => {
    ctx.fillStyle = '#738575'
    ctx.fillRect(pole - 2, lamp, 4, GOAL_LIGHT_HEIGHT)
  })
  paint(ctx, complete ? 1 : 0, () => {
    ctx.fillStyle = complete ? '#a9d56b' : '#9aa38e'
    ctx.beginPath(); ctx.arc(pole, lamp, 11, 0, Math.PI * 2); ctx.fill()
  }, true, { x: pole - 11, y: lamp - 11, w: 22, h: 22 })
  // A foot plate where the pole meets the floor, after the post and lamp that wall lights match.
  paint(ctx, 0, () => { ctx.fillStyle = '#56645c'; ctx.fillRect(pole - 7, goal.y - 3, 14, 3) })
}
export function drawGoalDoor(ctx: CanvasRenderingContext2D, goal: Goal, opening: number, editor = false) {
  if (goal.kind === 'walk-off') {
    if (editor) {
      ctx.save(); ctx.strokeStyle = '#8a938b'; ctx.lineWidth = 1; ctx.setLineDash([4, 4])
      ctx.strokeRect(goal.x - 40, goal.y - 100, 40, 100)
      ctx.fillStyle = '#4c5e50'; ctx.font = '14px sans-serif'; ctx.textAlign = 'right'
      ctx.fillText('RUN OFF →', goal.x - 8, goal.y - 108); ctx.restore()
    }
    return
  }
  if (goal.kind === 'overlook' || goal.kind === 'bus') return
  drawDoorway(ctx, goalDoor(goal), opening, editor)
}
/** Editor and placement show the full doorway, including starts awaiting manual repair. */
export function drawRobotPortal(ctx: CanvasRenderingContext2D, robot: RobotState, editor = false, paint: WorldPaint = paintNormally) {
  if (robot.definition.kind !== 'repulsor' || robot.definition.chargingBay || !editor && !robot.entrance) return
  // Rbot's portal is a doorway at its size.
  const door = entranceDoor(robot.definition), size = robotSize(robot)
  const sized = { x: robot.definition.x - door.w * size / 2, y: robot.definition.y - door.h * size, w: door.w * size, h: door.h * size }
  ambientPaint(paint)(ctx, 0, () => drawDoorway(ctx, sized, editor ? 1 : entranceOpening(robot.entrance!.elapsed)))
}
/** Air and water need different depth layers: a transparent water tint alone
 * exposes the hard sky/cave wall boundary beneath a continuous pool. */
export function drawWaterBackdrop(ctx: CanvasRenderingContext2D, run: Run, paint: WorldPaint = paintNormally) {
  if (run.level.environment?.kind !== 'landscape') return
  const surface = run.waterSurface?.enabled === false ? undefined : run.waterSurface
  for (const plate of run.water.plates) drawWaterRegion(ctx, plate, paint, surface, run.waterSpaces.get(plate), 'background')
}

/** The open doors Up would go through now: the lit exit, and a facility area's open doors. The bus is boarded by walking into it. */
export function doorChevrons(run: Run, editor = false) {
  const walls: ReturnType<typeof goalDoor>[] = []
  if (editor || !run.started || run.exit) return { walls }
  const goal = run.level.goal
  if (goal && !goal.kind && run.goalLit && run.goalElapsed >= GOAL_OPEN_SECONDS) walls.push(goalDoor(goal))
  // The Exit's chevrons rise the height of its larger opening.
  if (run.hub) for (const door of [...run.level.courseDoors ?? [], ...run.level.bulkheads ?? []]) if (run.hub.open.has(door.id)) walls.push('dispatch' in door && door.dispatch ? exitChevrons(door) : hubDoorBounds(door))
  return { walls }
}

const FAR = 1e6
/** Keep what follows above (clipAbove) or below (clipBelow) the line at `y`, as a hatch hides the body beyond it. */
export const clipAbove = (ctx: CanvasRenderingContext2D, y: number) => { ctx.beginPath(); ctx.rect(-FAR, y - FAR, 2 * FAR, FAR); ctx.clip() }
export const clipBelow = (ctx: CanvasRenderingContext2D, y: number) => { ctx.beginPath(); ctx.rect(-FAR, y, 2 * FAR, FAR); ctx.clip() }

/** Shared world renderer for play and editor previews; wall text is drawn with the backdrop. */
export function drawPuzzleWorld(ctx: CanvasRenderingContext2D, run: Run, editor = false, paint: WorldPaint = paintNormally, playerInk?: AndroidAppearance, lights: readonly LightSource[] = [], layer: WorldLayer = 'all', playerExposure: Exposure = 0, terrainArtwork?: (ctx: CanvasRenderingContext2D) => void) {
  const { level, player: p } = run, goal = level.goal
  if (layer !== 'objects') {
    const wallPaint = ambientPaint(paint)
    if (slabBracketsPreviewed && !editor) wallPaint(ctx, 0, () => drawSlabBrackets(ctx, level))
    if (!layerSkipped('gravity')) for (const plate of level.gravityPlates ?? []) drawGravityRegion(ctx, plate, !run.gadgets.disabled.has(plate) && gravityPlateActive(plate, run.switchStates, !powerOut(run)), editor, wallPaint)
    if (!layerSkipped('gravity')) drawGravityDust(ctx, level.gravityPlates ?? [], run.gravityField, run.activeTime, paint, nightModeEnabled(level.lighting))
    drawLightFixtures(ctx, lights, wallPaint)
    for (const light of level.wallLights ?? []) drawWallLight(ctx, light, !!run.switchStates.get(light.id), paint)
    // Depth boards are wall art: the pool's water draws in front of them, meeting the mark.
    for (const gauge of run.levelGauges ?? []) drawLevelGauge(ctx, gauge.definition, gauge.active, paint, gauge.highActive)
    if (goal) wallPaint(ctx, 0, () => drawGoalDoor(ctx, goal, run.goalElapsed / GOAL_OPEN_SECONDS, editor))
    if (doorwayEntrance(level.entrance) && (editor || !run.started && run.entrance)) wallPaint(ctx, 0, () =>
      drawDoorway(ctx, entranceDoor(level.entrance), editor ? 1 : entranceOpening(run.entrance!.elapsed)))
    for (const robot of run.robots) drawRobotPortal(ctx, robot, editor, paint)
    drawHubDoors(ctx, level, run.hub, editor, wallPaint)
    // Wall displays sit behind solid terrain and actors, and have no physics shape.
    const clockFinished = run.exit !== null, clockStopped = !clockFinished && run.timeStopRemaining > 0
    const clockFast = !clockFinished && !clockStopped && run.timeFastRemaining > 0
    const clockStatus = clockFinished ? 'finished' : clockStopped ? 'pause' : clockFast ? 'fast' : undefined
    const clock = level.timing === 'untimed' || !level.times ? undefined : gradeClock({ times: level.times }, run.elapsed, run.failed)
    const warning = !editor && powerDownFlash(powerDownWarning(run))
    // At F the clocks stop at the D deadline, showing the limit that was passed.
    const shown = !clock ? 0 : run.failed ? gradeTimes({ times: level.times! }).d : run.elapsed
    if (!layerSkipped('displays')) for (const timer of level.timers ?? []) drawWallTimer(ctx, timer, shown, clockStatus, paint, clock?.grade, warning)
    if (!layerSkipped('displays')) for (const [i, trigger] of level.triggers.entries()) if (trigger.mode === 'coins') drawCoinSwitch(ctx, trigger, trigger.count === 'levels' ? run.levelsCompleted ?? 0 : run.coinsCollected, run.triggers[i].active, paint, run.failed)
    // Collectibles receive the light field without casting shadows. Keep their
    // artwork and collection effects behind terrain and movable objects.
    if (!layerSkipped('pickups')) paint(ctx, 0, () => { for (const pickup of run.pickups) drawPickup(ctx, pickup, run.pickupTime) })
  }
  if (layer === 'wall') return
  // Open doors show their rising chevrons over the doorway, behind every actor.
  // The readable exposure keeps it visible, faintly, in the dark.
  const chevrons = doorChevrons(run, editor)
  for (const door of chevrons.walls) paint(ctx, .65, () => drawDoorChevrons(ctx, door, run.activeTime), true, door)
  paint(ctx, 0, () => {
    if (layerSkipped('terrain')) { /* Measurement only. */ }
    else if (terrainArtwork) terrainArtwork(ctx)
    else drawTerrain(ctx, run.terrain, level.platforms, level)
    const corners = mechanismCornerRadii(run)
    for (const [i, m] of run.mechanisms.entries()) drawMechanism(ctx, m, corners[i])
  }, false)
  paint(ctx, 0, () => {
    for (const [i, plate] of level.triggers.entries()) {
      if (plate.mode === 'coins') continue
      const position = pressurePlatePosition(plate, run.mechanisms)
      drawPressurePlate(ctx, position.x, position.y, plate.w, run.triggers[i].active, run.triggers[i].depression, plate.ceiling, plate.facing)
    }
  })
  if (!layerSkipped('gravity')) for (const plate of level.gravityPlates ?? []) drawGravityPlate(ctx, plate, !run.gadgets.disabled.has(plate) && gravityPlateActive(plate, run.switchStates, !powerOut(run)), paint)
  if (!layerSkipped('fields')) for (const field of run.forceFields) drawForceField(ctx, field.definition, field.active, run.activeTime, editor, field.pending, paint)
  if (goal && goal.kind !== 'bus') drawGoal(ctx, goal, run.goalLit, paint)
  for (const state of run.floatSwitches) drawFloatSwitchArm(ctx, state, paint)
  paint(ctx, 0, () => {
    if (editor) drawCheckpointMarkers(ctx, p, level)
    // Ladders are fixed to the wall, so props pass in front of them; ropes drape over props, so they follow.
    const climbables = !layerSkipped('climbables')
    // The exit swings up. The matching entrance is already open.
    const hatch = run.exit?.hatch
    if (climbables) drawLadders(ctx, level.climbables, index => hatch?.ladder === index ? ceilingHatchOpening(run.exit!.elapsed) : 0, paint)
    if (level.entrance.kind === 'hatch') paint(ctx, .65, () => {
      const ladder = floorHatchLadder(level.entrance)
      ctx.fillStyle = SHAFT_COLOR
      ctx.fillRect(ladder.x - HATCH_WIDTH / 2, ladder.top, HATCH_WIDTH, FLOOR_SHAFT_DEPTH)
      drawLadders(ctx, { ladders: [ladder] })
      drawHatchSill(ctx, ladder)
      drawFloorHatch(ctx, level.entrance)
    })
    for (const b of run.props) drawProp(ctx, b)
    if (climbables) drawRopes(ctx, p, level.climbables)
  })
  // In a hold the two bodies are drawn a layer at a time: the player's far arm behind Rbot, Rbot's near arm over the
  // player, and the player's near arm outside that, on Rbot.
  const held = editor || run.exit || !run.started && run.entrance || layerSkipped('athlete') ? undefined : heldRobot(run)
  const robot = (r: RobotState, i: number, layers: AthleteLayers = 'all') => drawRobot(ctx, r, run.activeTime, r.seesPlayer, !powerOut(run) && !r.deactivated && !run.gadgets.disabled.has(r), paint, lights.find(light => light.robot === i)?.fade ?? 0, layers)
  if (held) paint(ctx, playerExposure, () => drawAthlete(ctx, p, playerInk, undefined, 'far-arm'))
  for (const [i, r] of run.robots.entries()) robot(r, i, r === held ? 'without-near-arm' : 'all')
  for (const r of run.robots) if (r.definition.kind === 'repulsor' && r.definition.chargingBay)
    drawChargingBayCover(ctx, r.definition, r.awakening?.elapsed ?? 0, paint, nightModeEnabled(level.lighting), ROBOT_BAY_WIDTH_SCALE)
  if (!editor && !layerSkipped('effects')) drawImpactEffects(ctx, run, paint)
  // The body takes the level's light; its eyes are lights of their own, drawn over it where none reaches.
  // Daylight already shows them at full colour, and an extra self-lit paint there would cost the renderer
  // its small-patch ambient correction, so the second pass is for the dark only.
  const drawPlayer = (actor: Player, pose?: AthletePose, layers: AthleteLayers = 'all') => {
    paint(ctx, playerExposure, () => drawAthlete(ctx, actor, playerInk, pose, layers))
    if (playerExposure) paint(ctx, 1, () => drawAthleteLights(ctx, actor, playerInk, pose), true, athleteLightBounds(actor))
  }
  if (!run.started && run.entrance && !editor) {
    const entrance = run.entrance, waking = entrance.kind === 'charging-bay'
    ctx.save()
    // The climber is visible on the last few rungs beneath the deck.
    if (entrance.hatch) clipAbove(ctx, entrance.hatch.ladder.top + FLOOR_SHAFT_DEPTH)
    else ctx.globalAlpha *= waking ? .45 + .55 * chargingBayOpening(entrance.elapsed) : entranceVisibility(entrance.elapsed)
    drawPlayer(entrance.player, waking ? awakeningPose(entrance.player, awakeningProgress(entrance.elapsed)) : undefined); ctx.restore()
  }
  else if (run.exit) {
    ctx.save()
    // The climber is visible through the opening and up the shaft beyond it.
    const { hatch, elapsed } = run.exit
    const ladder = hatch && level.climbables.ladders[hatch.ladder]
    if (ladder) clipBelow(ctx, ladder.top - HATCH_RISE)
    else ctx.globalAlpha = 1 - goalEase((elapsed - .25) / .5)
    drawPlayer(p); ctx.restore()
  }
  else {
    drawMovementEffects(ctx, p, paint)
    if (!layerSkipped('athlete')) {
      // Left standing, the robot turns to look at the camera until something calls it away (idleGlance.ts).
      const glance = editor ? null : idleGlance(p, run.activeTime, robotsStir(run))
      drawPlayer(p, glance?.face ? glancePose(presentedAthletePose(p), glance) : undefined, held ? 'body' : 'all')
      if (held) { robot(held, run.robots.indexOf(held), 'near-arm'); paint(ctx, playerExposure, () => drawAthlete(ctx, p, playerInk, undefined, 'near-arm')) }
    }
  }
  if (level.entrance.kind === 'hatch') paint(ctx, .65, () => drawShaftShade(ctx, level.entrance))
  // Sparks off a wall slide fly out in front of the body that throws them.
  if (!editor && !layerSkipped('effects')) drawSparkEffects(ctx, run, paint)
  if (level.entrance.kind === 'charging-bay')
    drawChargingBayCover(ctx, level.entrance, editor ? undefined : run.entrance?.elapsed, paint, nightModeEnabled(level.lighting))
  // Empty pods stand open, as a pod does once its robot has woken and stepped out.
  for (const pod of level.vacantPods ?? [])
    drawChargingBayCover(ctx, pod, undefined, paint, nightModeEnabled(level.lighting), pod.robot ? ROBOT_BAY_WIDTH_SCALE : 1)
  if (!editor) drawGadgets(ctx, run, paint, playerExposure)
  if (goal?.kind === 'bus') drawGoal(ctx, goal, run.goalLit, paint, run.busDeparture, run.exit?.elapsed ?? 0)
  const waterSurface = run.waterSurface?.enabled === false ? undefined : run.waterSurface
  if (!layerSkipped('water')) for (const plate of run.water.plates) drawWaterRegion(ctx, plate, paint, waterSurface, run.waterSpaces.get(plate))
  if (waterSurface) drawWaterSurfaceDetails(ctx, waterSurface, paint)
  if (!editor && !layerSkipped('effects')) drawSplashes(ctx, run, paint)
}
export function drawChallenge(ctx: CanvasRenderingContext2D, width: number, height: number, run: Run, view = gameCamera(width, height, run.player, run.level, true)) {
  const { level } = run
  ctx.fillStyle = '#f0efe8'; ctx.fillRect(0, 0, width, height)
  const { zoom, x: left, y: top } = view
  ctx.save(); ctx.scale(zoom, zoom); ctx.translate(-left, -top)
  drawLevelBackdrop(ctx, level, { x: left, y: top, w: width / zoom, h: height / zoom }, zoom, false)
  drawWaterBackdrop(ctx, run)
  drawWallWiring(ctx, level, run)
  drawWallTexts(ctx, wallLettering(level), false, paintNormally, wallWear(level))
  drawPuzzleWorld(ctx, run)
  ctx.restore()
}
