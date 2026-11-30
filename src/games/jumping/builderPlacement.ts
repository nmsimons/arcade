import { drawForceField } from './forceFieldRender.ts'
import { drawGravityPlate, drawGravityRegion, drawWaterRegion } from './gravityRender.ts'
import { addItem, itemOutline } from './editor.ts'
import type { Selection, Tool } from './editor.ts'
import { levelHeight, levelTerrain } from './level.ts'
import { nightModeEnabled } from './ambientLight.ts'
import { BUILDER_GRID_SIZE } from './builderSnap.ts'
import type { JumpLevel } from './level.ts'
import { placeOnSurface } from './editorPlacement.ts'
import { createPlayer } from './model.ts'
import { drawAthlete, drawClimbables, drawTerrain } from './render.ts'
import { drawGoal, drawGoalDoor, drawMechanism, drawPressurePlate, drawProp, drawRobot, drawRobotPortal } from './challengeRender.ts'
import { createRobotState } from './challenge.ts'
import { drawChargingBay, drawChargingBayCover, drawDoorway, entranceDoor, ROBOT_BAY_WIDTH_SCALE } from './goal.ts'
import { drawFloorHatch } from './hatch.ts'
import { mechanismCornerRadii } from './mechanismAppearance.ts'
import { drawCoinSwitch } from './coins.ts'
import { drawPickup } from './pickups.ts'
import { drawWallTimer } from './wallTimer.ts'
import { drawWallTexts } from './wallText.ts'
import { drawLightFixtures } from './lightFixture.ts'
import { drawWallLight } from './wallLight.ts'
import { createFloatSwitch, drawFloatSwitchArm } from './floatSwitch.ts'
import { drawLevelGauge } from './levelGauge.ts'
import { drawLogicRelay } from './logicRelay.ts'
import { editorRobotPose } from './editorGeometry.ts'
import { backWallPath } from './environment.ts'
import { drawGradeGate, drawHubDoors } from './hub.ts'
import { drawWallDoor } from './wallDoor.ts'
import { drawWallPipes } from './wallPipes.ts'
import { drawLoosePanels, loosePanelRect } from './wallLoosePanels.ts'
import { wallWear } from './wallWear.ts'
import { drawWallStripes } from './hazardStripes.ts'
import { paintNormally } from './worldPaint.ts'

export type PlacementPreview = { level: JumpLevel; selection: Selection }

/** A click-sized candidate uses the editor's placement rules without editing its draft. */
export function placementPreview(level: JumpLevel, tool: Tool, point: { x: number; y: number; free?: boolean }, snap: boolean, zoom: number, grid = BUILDER_GRID_SIZE): PlacementPreview | null {
  if (tool === 'select' || tool === 'node') return null
  const quantize = (value: number) => snap ? Math.round(value / grid) * grid : Math.round(value)
  const bottom = levelHeight(level)
  const position = point.free ? point : { x: quantize(point.x), y: bottom - quantize(bottom - point.y) }
  try {
    const added = addItem(level, tool, position, position)
    return added && { ...added, level: snap && !point.free ? placeOnSurface(added.level, added.selection, 12 / zoom) : added.level }
  } catch { return null } // Full object collections still report their error on placement.
}

/** Draw only the candidate, using the same artwork as an authored object. */
export function drawPlacementPreview(ctx: CanvasRenderingContext2D, { level, selection }: PlacementPreview, zoom: number) {
  const i = selection.index
  ctx.save(); ctx.globalAlpha = .65
  switch (selection.kind) {
    case 'back-wall': {
      ctx.beginPath(); backWallPath(ctx, level.environment!.walls[i]); ctx.fillStyle = '#287c9b30'; ctx.fill()
      ctx.strokeStyle = '#287c9b'; ctx.lineWidth = 2 / zoom; ctx.stroke(); break
    }
    case 'platform': drawTerrain(ctx, [level.platforms[i]]); break
    case 'prop': drawProp(ctx, { ...level.props![i], vx: 0, vy: 0, angle: 0, angularVelocity: 0, grounded: true }); break
    case 'robot': {
      const definition = level.robots![i], robot = Object.assign(createRobotState(definition), editorRobotPose(level, definition))
      if (definition.chargingBay) drawChargingBay(ctx, definition, ROBOT_BAY_WIDTH_SCALE)
      drawRobotPortal(ctx, robot, true)
      drawRobot(ctx, robot, 0)
      if (definition.chargingBay) drawChargingBayCover(ctx, definition, 0, undefined, false, ROBOT_BAY_WIDTH_SCALE)
      break
    }
    case 'mechanism': {
      const mechanisms = level.mechanisms!.map(definition => ({ definition, x: definition.x, y: definition.y }))
      drawMechanism(ctx, mechanisms[i], mechanismCornerRadii({ terrain: levelTerrain(level), mechanisms })[i]); break
    }
    case 'trigger': {
      const trigger = level.triggers![i]
      if (trigger.mode === 'coins') drawCoinSwitch(ctx, trigger, 0, false)
      else drawPressurePlate(ctx, trigger.x, trigger.y, trigger.w, false, 0, trigger.ceiling, trigger.facing)
      break
    }
    case 'rope': drawClimbables(ctx, createPlayer(level.entrance), { ropes: [level.climbables.ropes[i]], ladders: [] }); break
    case 'ladder': drawClimbables(ctx, createPlayer(level.entrance), { ropes: [], ladders: [level.climbables.ladders[i]] }); break
    case 'light': drawLightFixtures(ctx, [{ ...level.lighting!.lights[i], fade: 1 }]); break
    case 'force-field': drawForceField(ctx, level.forceFields![i], true); break
    case 'gravity-plate': drawGravityRegion(ctx, level.gravityPlates![i], false, true); drawGravityPlate(ctx, level.gravityPlates![i], false); drawWaterRegion(ctx, level.gravityPlates![i]); break
    case 'wall-light': drawWallLight(ctx, level.wallLights![i], false); break
    case 'float-switch': { const f = createFloatSwitch(level.floatSwitches![i]); drawFloatSwitchArm(ctx, f); drawProp(ctx, f.prop); break }
    case 'level-gauge': drawLevelGauge(ctx, level.levelGauges![i], false); break
    case 'logic-relay': drawLogicRelay(ctx, level.logicRelays![i], false); break
    case 'grade-gate': drawGradeGate(ctx, level.gradeGates![i], false); break
    case 'timer': drawWallTimer(ctx, level.timers![i], 0); break
    case 'text': drawWallTexts(ctx, [level.texts![i]], false, paintNormally, wallWear(level)); break
    case 'pickup': drawPickup(ctx, { definition: level.pickups![i], collectedAge: null }); break
    case 'goal': drawGoalDoor(ctx, level.goal!, 1, true); drawGoal(ctx, level.goal!, true); break
    case 'entrance': if (level.entrance.kind === 'charging-bay') { drawChargingBay(ctx, level.entrance); drawChargingBayCover(ctx, level.entrance) } else if (level.entrance.kind === 'hatch') drawFloorHatch(ctx, level.entrance); else drawDoorway(ctx, entranceDoor(level.entrance), 1); break
    case 'checkpoint': drawAthlete(ctx, createPlayer(level.checkpoints[i])); break
    case 'course-door': drawHubDoors(ctx, { courseDoors: [level.courseDoors![i]] }, undefined, true, paintNormally); break
    case 'bulkhead': drawHubDoors(ctx, { bulkheads: [level.bulkheads![i]] }, undefined, true, paintNormally); break
    case 'wall-door': drawWallDoor(ctx, level.wallDoors![i]); break
    case 'pipe': drawWallPipes(ctx, [level.pipes![i]], wallWear(level)); break
    case 'loose-panel': {
      // The panel a click would loosen, and its frame outlined.
      drawLoosePanels(ctx, { ...level, loosePanels: [level.loosePanels![i]] }, levelHeight(level), nightModeEnabled(level.lighting), zoom)
      const p = loosePanelRect(level.wallFinish, level.loosePanels![i])
      ctx.globalAlpha = 1; ctx.strokeStyle = '#287c9b'; ctx.lineWidth = 2 / zoom; ctx.strokeRect(p.x, p.y, p.w, p.h); break
    }
    case 'wall-stripes': drawWallStripes(ctx, [level.stripes![i]]); break
    case 'evaluation-board': drawHubDoors(ctx, { id: level.id, stains: level.stains, evaluationBoards: [level.evaluationBoards![i]] }, undefined, true, paintNormally); break
  }
  const outline = itemOutline(level, selection)
  if (outline) {
    ctx.globalAlpha = 1; ctx.strokeStyle = '#c65231'; ctx.lineWidth = 1.5 / zoom; ctx.setLineDash([5 / zoom, 4 / zoom])
    const pad = 3 / zoom
    ctx.strokeRect(outline.x - pad, outline.y - pad - (outline.h ? 0 : 62), Math.max(8, outline.w + pad * 2), Math.max(8, outline.h + pad * 2 + (outline.h ? 0 : 62)))
  }
  ctx.restore()
}
