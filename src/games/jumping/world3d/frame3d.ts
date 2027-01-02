/**
 * The 3D renderer's world frame (docs/jumping-3d-renderer.md): a level drawn as a thin slice of a building, seen by
 * one perspective camera, lit by the side view's light. Play, the camera and every drawing stay as they are; what changes is
 * where each drawing lies in the room and what the structure is.
 *
 * - The back wall's art lies on the wall plane, and so do its signs, boards, placards, clocks and doors (frame,
 *   opening, leaves and chevrons in one drawing, as today's). A plate 3 units proud and a recess 10 deep, 106 units
 *   back, have no depth the eye can see; drawn on planes of their own they hopped against each other and against the
 *   wall's lettering by an art pixel as the camera moved. Plates keep their slim shadows on the wall.
 * - Structure is solid: its faces through the room are a mesh (structure.ts), its fronts the terrain's own art on
 *   the cut plane.
 * - Lamps are today's bells on the wall, their lenses at the light's origin.
 * - Solved android poses, Shovebots and guns are solid. Climbers move into
 *   the passage at the back of a deck, on the camera side of the ladder.
 * - Light is today's light field, read at each surface's own x and y (gl3d.ts); a thing's shadow runs through the
 *   room's whole depth, as the side view casts it.
 *
 * The studio's editor is today's renderer's. A playing level is drawn here whole; with no WebGL it is left to today's
 * renderer, which says why, once, in the console.
 */
import { ScreenLayer } from '../screenLayer.ts'
import { drawLevelBackdrop, drawTerrain, drawAthlete, drawRopes, drawMovementEffects } from '../render.ts'
import { drawWallWiring } from '../wallWiring.ts'
import { drawWallTexts } from '../wallText.ts'
import { wallWear } from '../wallWear.ts'
import { wallLettering } from '../wallDoor.ts'
import { clearOfStructure } from './wallClear.ts'
import { drawLandscape, hasRegionLighting } from '../environment.ts'
import { drawTerrainGroundCover, groundCoverRoots } from '../terrainGroundCover.ts'
import { BUS_STEP_SECONDS, BUS_STEP_UP, drawBusFar, drawBusStanding, drawBusStopSign } from '../busEndingRender.ts'
import { BUS_LENGTH, busFarRoute, busPaving, busPlacement, busShade, busSolid } from './bus3d.ts'
import { busEndingFrame } from '../busEnding.ts'
import { BUS_BODY, BUS_ROAD, HAZE_SKY, busRoadDrop, drawBusStopSection, busHeading, drawRoadDistance, hillTop, roadShift, stopGroundLeft } from '../busRoad.ts'
import { EnvironmentLighting } from '../environmentLighting.ts'
import { DAY_AMBIENT_EXPOSURE, DAYLIGHT_DIRECTION } from '../daylight.ts'
import { ambientExposure, nightModeEnabled } from '../ambientLight.ts'
import { beamHazeStrength, drawLightFixtures } from '../lightFixture.ts'
import { lightReachesView, sourceCovered } from '../lightingModel.ts'
import type { CasterGroup, LightSource, LightingDefinition } from '../lightingModel.ts'
import { lampShadowGeometry } from '../lightingGpuShadows.ts'
import { lampReads, regionDark } from './lampReach.ts'
import type { Silhouettes } from '../lightingGpuShadows.ts'
import { NIGHT_PLAYER_COLOR, athleteLightBounds, drawAthleteLights } from '../athleteDraw.ts'
import { heldRobot } from '../clinch.ts'
import { levelHeight } from '../level.ts'
import type { JumpLevel } from '../level.ts'
import type { Run } from '../challenge.ts'
import type { Exposure, WorldPaint } from '../worldPaint.ts'
import { ambientPaint } from '../worldPaint.ts'
import { withAthletePose, presentedAthletePose } from '../athletePose.ts'
import { framePassages, type Passage } from './passages3d.ts'
import { robotHeadlightPose } from '../robotHeadlight.ts'
import { framesReported, reportAs, reportHead, reportWall } from '../debugFrames.ts'
import { LIGHTING_PIXEL_BUDGET, lightFieldScale } from '../lightingBudget.ts'
import { gravityPlateActive } from '../gravity.ts'
import { drawForceField } from '../forceFieldRender.ts'
import { drawGravityDust, drawGravityRegion, drawWaterRegion, drawWaterSurfaceDetails } from '../gravityRender.ts'
import { drawWallLight } from '../wallLight.ts'
import { drawLevelGauge } from '../levelGauge.ts'
import { drawWallTimer } from '../wallTimer.ts'
import { gradeClock, gradeTimes } from '../grading.ts'
import { powerDownFlash, powerDownWarning, drawPowerDownBorder } from '../powerDownWarning.ts'
import { drawCoinSwitch } from '../coins.ts'
import { drawPickup } from '../pickups.ts'
import { powerOut } from '../power.ts'
import { doorChevrons, drawGoal, drawGoalDoor, drawMechanism, drawShovebot, drawRobotPortal, clipAbove, clipBelow } from '../challengeRender.ts'
import { mechanismCornerRadii } from '../mechanismAppearance.ts'
import { pressurePlatePosition } from '../pressurePlateMount.ts'
import { drawFloatSwitchArm } from '../floatSwitch.ts'
import { ceilingHatchOpening, drawCeilingHatch, drawFloorHatch, drawHatchSill, drawShaftShade, floorHatchLadder, FLOOR_SHAFT_DEPTH, HATCH_RISE, HATCH_WIDTH, SHAFT_COLOR, visibleLadder } from '../hatch.ts'
import { CLIMBER_Z, ladderPassages, ladderSolid, seatOnPixels } from './ladders3d.ts'
import { smooth } from '../athleteRig.ts'
import { ladderMantleProgress, LEDGE_CATCH_TIME, LEDGE_CLIMB_TIME } from '../ledge.ts'
import type { LadderFixings } from './ladders3d.ts'
import { GOAL_OPEN_SECONDS, ROBOT_BAY_WIDTH_SCALE, doorwayEntrance, drawChargingBayCover,
  drawDoorChevrons, drawDoorway, entranceDoor, entranceOpening, goalDoor, goalEase } from '../goal.ts'
import { drawImpactEffects, drawSparkEffects } from '../impactRender.ts'
import { splashSolids, type SplashSurface } from './splash3d.ts'
import { drawGadgets } from '../gadgetRender.ts'
import { glancePose, idleGlance, robotsStir } from '../idleGlance.ts'
import { coursePassed, drawDoorSigns, hubDoorBounds, placardBounds } from '../hub.ts'
import { drawExitGate } from '../exitGate.ts'
import { drawEvaluationBoard, drawPlacard, placardCabinet } from '../facilityScreens.ts'
import type { Player } from '../characterTypes.ts'
import type { AthletePose } from '../athleteRig.ts'
import type { WorldFrameStats } from '../worldFrame.ts'
import { GlRecorder } from '../webgl/recorder.ts'
import type { Light } from '../webgl/recorder.ts'
import { SceneBuilder, ShapeCache, buildScene } from '../webgl/scene.ts'
import type { Scene } from '../webgl/scene.ts'
import { SpriteCache } from '../webgl/sprites.ts'
import type { Matrix } from '../webgl/artPath.ts'
import { CUT_Z, DEPTH_RANGE, FIGURE_SELF, MATTER_SELF, WALL_Z, planeBounds, planeDevice, planeScale, rounding, snapBodyOrigin, vanishingPoint } from './space.ts'
import type { View3D } from './space.ts'
import { sampleWaterSurface, WATER_STEP } from '../waterSurface.ts'
import { drawWallPipeRust } from '../wallPipes.ts'
import { pipeFittings, pipeSolids } from './pipes3d.ts'
import { BAY_FRONT_Z, bayHousing } from './bays3d.ts'
import { drawChargingCradle } from '../goal.ts'
import { drawLoosePanels, hangingPanels } from '../wallLoosePanels.ts'
import { Gl3D, MAX_LAMPS } from './gl3d.ts'
import type { FieldPlan, Frame3DPlan, LampCone, LampPlan3D, MeshPlan, PlanePlan, StaticRegion } from './gl3d.ts'
import { levelLightCount } from '../lightingDefinition.ts'
import { daylightField, fittingShadows, rectFitting } from './fields3d.ts'
import { LONGEST_LAMP_SHADOW, looseBodies, stripShadows, thingShadows } from './strips3d.ts'
import type { Rect as SideRect } from './strips3d.ts'
import { castsOnThings } from './compare.ts'
import { bodyMeets, convexHull, type Body } from './strips3d.ts'
import type { Fitting } from './fields3d.ts'
import { androidSolid, heelContacts } from './android3d.ts'
import { shovebotSolid, looseSleeve } from './equipment3d.ts'
import { androidMaterials, type AndroidMaterials } from '../androidArtwork.ts'
import { repulsorBotPresentation } from '../repulsorBotRig.ts'
import { drawRepulsorSignals } from '../repulsorBotRender.ts'
import { ROBOT_PALETTE } from '../equipmentPalette.ts'
import { bodySize } from '../sizeFrame.ts'
import { wallFrameAngle } from '../wallFrame.ts'
import { MeshBuilder, type MeshRange } from './meshes.ts'
import { drawOrigin, pixelGrid, pushingSlidingCrate, snapLength, snapRect } from '../pixelGrid.ts'
import { buildStructure, gateSolid, structureShapes } from './structure.ts'
import { pointInside } from '../geometry.ts'
import { groundAt } from '../terrain.ts'
import { BALL_NEAR, ballSolid, crateSeats, crateSolid, drawCrateFront, panelFitting, panelSolid, propDepth } from './props3d.ts'
import { faceValues } from './palette3d.ts'

/** How much of a lamp the back wall and the art on it take: it is lit at a glancing angle and stays the quiet ground. */
export const WALL_SHARE = .17
/** The beam's strength against today's: on the cool night wall today's beam lifted the long shafts to an olive grey. */
export const BEAM_SHARE = .4
/** How proud of the wall a plate fixed to it stands, for its slim shadow only: signs, boards, placards and door frames are drawn on the wall's plane. */
export const PLATE_DEPTH = 3

/** Identities in the loose maps: a receiver never shadows itself. */
/**
 * A plate runs through the depth of the face it is let into, evenly between the front and the back (the owner: "Can
 * plates extend all the way to the back of the 3D plane (evenly between front and back)?"): its pad or emitter stops
 * this far short of the cut and of the wall, its housing 3 nearer each. It stops short of the cut so that nothing of
 * a plate shows on the terrain's front.
 */
const PAD_MARGIN = 30
const PAD_FRONT = CUT_Z + PAD_MARGIN, PAD_BACK = WALL_Z - PAD_MARGIN
/**
 * Water's top seen across the room: pale, as still water is at a glancing look, but glass, so what stands in the
 * pool (a pipe, a gauge, a ladder, a floating ball, lettering on the wall) shows through it rather than being cut by it.
 */
const WATER_TOP = 'rgba(201,226,236,.5)'
const slabFaces = (body: string) => { const v = faceValues(body); return { front: v.body, top: v.top, end: v.end, under: v.under } }
type Rect = readonly [number, number, number, number]
/** A plate's base and its pad or emitter, side-view rectangles, on the face it is mounted on. */
type PlateSide = 'floor' | 'ceiling' | 'right' | 'left'
/** How far a flush face stands proud of the face it is let into, so it wins the depth test as a hatch's lid does. */
const HAIR = .1
/**
 * A plate let into the face at (x, y) on `side` (section 8, "Standing on plates"): its housing an inlaid rectangle
 * 3 deep in the solid, flush with the face, the pad's length plus `inset` at each end; its pad the same depth, its
 * face `proud` out of the face. Nothing of a plate is drawn on the front of the terrain it is let into (the owner:
 * "the pressure plate change is good if there was no graphics on the side of the terrain").
 */
function inlaidPlate(side: PlateSide, x: number, y: number, length: number, inset: number, proud: number) {
  const out = Math.max(proud, HAIR * 1.5), long = length + inset * 2
  switch (side) {
    case 'floor': return { housing: [x - inset, y - HAIR, long, 3 + HAIR], pad: [x, y - out, length, 3 + out] } satisfies Record<string, Rect>
    case 'ceiling': return { housing: [x - inset, y - 3, long, 3 + HAIR], pad: [x, y - 3, length, 3 + out] } satisfies Record<string, Rect>
    case 'right': return { housing: [x - 3, y - inset, 3 + HAIR, long], pad: [x - 3, y, 3 + out, length] } satisfies Record<string, Rect>
    case 'left': return { housing: [x - HAIR, y - inset, 3 + HAIR, long], pad: [x - out, y, 3 + out, length] } satisfies Record<string, Rect>
  }
}
/**
 * A floor plate's height: the floor's own where the level has the plate a little under it. A plate is let into its
 * face and its pad is flush when pressed, so one authored under the floor (Buoyancy's, on its pool's sloping floor,
 * is nearly 2 under) was buried whole as soon as it was pressed: the owner, 2026-12-12, "In buoyancy you can't see
 * that the ball underwater is pushing down a pressure plate." Seated on the highest of the floor under it, it is
 * flush there and never under.
 */
function seatedPlateY(x: number, y: number, length: number, platforms: Parameters<typeof groundAt>[0]) {
  let top = y
  for (const along of [0, .5, 1]) {
    const ground = groundAt(platforms, x + length * along, y, 6)
    if (ground) top = Math.min(top, ground.y)
  }
  return top
}
/**
 * How far out of the face the nearest loose thing over a plate stands (Infinity with none near): a pad never stands
 * prouder than that, so it goes down with a load as it arrives. Taken from the things' outlines (strips3d.ts).
 */
function plateClearance(side: PlateSide, x: number, y: number, length: number, bodies: readonly Body[]) {
  let clear = Infinity
  for (const body of bodies) {
    const from = side === 'floor' || side === 'ceiling' ? x : y
    let t0 = Infinity, t1 = -Infinity, near = Infinity, over = Infinity
    for (const [px, py] of body.points) {
      const along = side === 'floor' || side === 'ceiling' ? px : py
      const outward = side === 'floor' ? y - py : side === 'ceiling' ? py - y : side === 'right' ? px - x : x - px
      t0 = Math.min(t0, along); t1 = Math.max(t1, along); near = Math.min(near, outward)
      if (along >= from && along <= from + length) over = Math.min(over, outward)
    }
    // The lowest part over the pad: its corners there, or the whole thing's lowest when it spans the pad.
    const lowest = over < Infinity ? over : near
    if (t1 < from || t0 > from + length || lowest < -2 || lowest > 8) continue
    clear = Math.min(clear, Math.max(0, lowest))
  }
  return clear
}
/** A live field's sheet: its core ink, translucent (forceFieldRender.ts). */
const FIELD_SHEET = { player: 'rgba(38,125,167,.42)', objects: 'rgba(182,63,72,.42)' }
/**
 * Loose things' shadows from one light over the view: their strips on structure and, while the trial is on (the
 * comparison bar's K), the shadows they cast on each other.
 */
function strips(bodies: readonly Body[], away: (x: number, y: number) => readonly [number, number], reach: number, rect: SideRect, longest?: number) {
  const vertices = stripScratch
  vertices.length = 0
  const runs = stripShadows(bodies, away, reach, rect, vertices, longest)
  const things = castsOnThings() ? thingShadows(bodies, away, reach, rect, vertices, longest) : []
  return { vertices: new Float32Array(vertices), origin: [rect.x, rect.y] as const, runs, things }
}
/** The strips' vertices as they are worked out, kept between calls: only their copy goes to the plan. */
const stripScratch: number[] = []
/** The direction away from a lamp at a point, as `lampAway` last gave it: read before asking again. */
const awayScratch: [number, number] = [0, 0]
/** The unit direction from (lx, ly) to (x, y), in awayScratch. */
function lampAway(lx: number, ly: number, x: number, y: number): readonly [number, number] {
  const dx = x - lx, dy = y - ly, l = Math.hypot(dx, dy) || 1
  awayScratch[0] = dx / l; awayScratch[1] = dy / l
  return awayScratch
}
const SUN_AWAY: readonly [number, number] = [DAYLIGHT_DIRECTION.x, DAYLIGHT_DIRECTION.y]
const sunAway = () => SUN_AWAY
/**
 * The loose things a lamp lights: a thing wholly outside its cone casts its strip outside it too, where no light falls
 * to be shadowed, so it is left out of that lamp's strips. A cone of half a turn or more takes every thing.
 */
function litBodies(light: LightSource, bodies: readonly Body[]) {
  if (light.spread >= 180) return bodies
  const angle = light.direction * Math.PI / 180, half = light.spread * Math.PI / 360
  const c = Math.cos(angle), s = Math.sin(angle), sh = Math.sin(half), ch = Math.cos(half)
  return bodies.filter(body => [-1, 1].every(side => body.points.some(([x, y]) => {
    const dx = x - light.x, dy = y - light.y, u = dx * c + dy * s, v = dy * c - dx * s
    return u * sh + side * v * ch >= 0
  })))
}
/** Where a lamp's rays reach the mask's rectangle: the hull of the lamp and the rectangle. */
function lampRegion(light: { x: number; y: number }, mask: SideRect) {
  return convexHull([[light.x, light.y], [mask.x, mask.y], [mask.x + mask.w, mask.y], [mask.x + mask.w, mask.y + mask.h], [mask.x, mask.y + mask.h]])
}
/** Where the sun's rays reach the mask's rectangle within the strips' reach (its diagonal): the rectangle swept back up-sun. */
function sunRegion(mask: SideRect) {
  const reach = Math.hypot(mask.w, mask.h), bx = -DAYLIGHT_DIRECTION.x * reach, by = -DAYLIGHT_DIRECTION.y * reach
  const corners = [mask.x, mask.x + mask.w].flatMap(x => [mask.y, mask.y + mask.h].map(y => [x, y] as const))
  return convexHull([...corners, ...corners.map(([x, y]) => [x + bx, y + by] as const)])
}
/** How far past its box wall lettering may reach (its wear and shade), for leaving out lettering the view cannot see. */
const LETTERING_MARGIN = 24
/** How far past the view a lamp's kept field reaches, as a share of the view's larger side. */
const FIELD_MARGIN = .25
const PLAYER_ID = FIGURE_SELF, BUS_ID = 30, PLATE_ID = 40, MECHANISM_ID = 50, LADDER_ID = 60, PIPE_ID = 70, PANEL_ID = 80, BAY_ID = 90, PROP_ID = 100
/** Every charging bay and pod in the level: where it stands and its width scale (render.ts draws the same). */
function chargingBays(level: JumpLevel) {
  const bays: { at: { x: number; y: number }; widthScale: number }[] = []
  if (level.entrance.kind === 'charging-bay') bays.push({ at: level.entrance, widthScale: 1 })
  for (const robot of level.robots ?? []) if (robot.kind === 'repulsor' && robot.chargingBay) bays.push({ at: robot, widthScale: ROBOT_BAY_WIDTH_SCALE })
  for (const pod of level.vacantPods ?? []) bays.push({ at: pod, widthScale: pod.robot ? ROBOT_BAY_WIDTH_SCALE : 1 })
  return bays
}
/**
 * A bay's glass cover and front bezel: on the housing's front, a hair before it. They take the wall's share of a lamp:
 * at a full share the pod's glass under Orientation's lamp read pale green where today's stays dark.
 */
const BAY_COVER: PlaneSpec = { z: BAY_FRONT_Z - .5, share: WALL_SHARE, anySide: false, self: BAY_ID }
const propId = (i: number) => PROP_ID + (i % 150)

const zoomStep = (zoom: number) => 2 ** (Math.round(Math.log2(zoom) * 8) / 8)
const LIGHTS: readonly Light[] = ([0, .65, 1] as const).flatMap(floor => [{ floor, receives: false }, { floor, receives: true }])
const lightOf = (floor: Exposure, receives: boolean) => LIGHTS[(floor === 1 ? 4 : floor === .65 ? 2 : 0) + (receives ? 1 : 0)]

export interface Frame3DView extends View3D { restZoom?: number; lightScale?: number }
interface PlaneSpec { z: number; depthZ?: number; share: number; anySide: boolean; self: number; glass?: boolean }
const WALL: PlaneSpec = { z: WALL_Z, share: WALL_SHARE, anySide: false, self: 0 }
/** A landscape's sky, where the back wall would be: it takes no light and no shadow. The view it is drawn for reaches
 * a little past the camera's own, as the wall's plane shows more of the level than the cut does. It is tested in depth
 * far behind that plane, so the bus leaving past the ground's far edge is seen against it (bus3d.ts). */
const SKY_DEPTH = 296
const SKY: PlaneSpec = { z: WALL_Z, depthZ: SKY_DEPTH, share: 0, anySide: false, self: 0 }
const SKY_MARGIN = .12
/** Plates on the wall: drawn on its plane, so snapped with it, and drawn after its art, which they cover in the depth test (LEQUAL). */
const PLATE: PlaneSpec = { z: WALL_Z, share: WALL_SHARE, anySide: false, self: PLATE_ID }
/** Art on the wall (lettering, graffiti, indicator lights, gauges) takes all of a lamp, as today's lighting brings it to its own colours. */
const WALL_ART: PlaneSpec = { z: WALL_Z, share: 1, anySide: false, self: 0 }
/**
 * Structure's fronts at the cut take no lamp: today's terrain stays dark in a lamp's light, and a deck reads as a dark
 * front under a lit top. By day the roof lights' shafts leave them in shade too: they are the section's cut, and a
 * shaft across one read as a warm patch on the grey.
 */
const CUT: PlaneSpec = { z: CUT_Z, share: 0, anySide: false, self: 0 }
// Keep the painted bars between the terrain face and the gate solid. Only
// offset the depth test so a retracting gate stays aligned with its opening.
const MECHANISM_FRONT = CUT_Z + .1
const GATE_FACE: PlaneSpec = { ...CUT, depthZ: (CUT_Z + MECHANISM_FRONT) / 2 }
/**
 * Ground cover stands in rows through the room's depth, each on its own plane, behind the side view's own row on the
 * fronts at the cut: a planted top is ground with grass across it, the last row against whatever is behind (the owner:
 * "ground cover needs to be more 3D now"). On the fronts alone it was a fringe along a flat green top. The rows are
 * lit as the room's art is.
 */
const COVER_ROWS: readonly PlaneSpec[] = [-6, 30, 66, 102].map(z => ({ z, share: 1, anySide: true, self: 0 }))
/**
 * Water's front at the cut takes the lamps, as today's water tint does: on the cut's share it read a dull grey at night.
 * It wins the depth test against everything in the pool, as today's tint is drawn over all of it: one waterline,
 * everything below it tinted. A big crate's front comes right up to the cut and a big ball's comes forward through it
 * (props3d.ts BALL_NEAR), so the tint is tested in front of them all: tested behind them, a floating ball's middle and
 * a big crate's front showed through untinted. The tint is cut to the pool's open space (waterSpace), so it covers
 * none of the structure's cut face.
 */
const WATER_FRONT: PlaneSpec = { z: CUT_Z, depthZ: -BALL_NEAR - 10, share: 1, anySide: false, self: 0, glass: true }
const PLAY: PlaneSpec = { z: 0, share: 1, anySide: true, self: 0 }
/** Art on the play plane that tests depth without writing it. Order it behind
 * movable bodies for pickups and signs, in front for sparks and beams. */
const PLAY_ART: PlaneSpec = { ...PLAY, glass: true }
const EFFECTS = PLAY_ART
/** The power-down warning at the view's edge: in front of everything in the room, however near the camera. */
const VIEW_EDGE: PlaneSpec = { ...PLAY_ART, depthZ: 1 - DEPTH_RANGE }
/**
 * Matter in the air (landing and slide dust, debris, splash spray): glass like the effects, but not light. It takes
 * the room's light and shade as today's draws it, and no shadow, so dust over a floor's top keeps its value there.
 */
const MATTER: PlaneSpec = { ...EFFECTS, self: MATTER_SELF }
// The hinge aligns with the climber, and the lid swings in front of the cut face of the ceiling.
const HATCH: PlaneSpec = { z: CLIMBER_Z, depthZ: CUT_Z - 1, share: 1, anySide: true, self: 0 }
/**
 * A force field's art, the sheet's near edge: at the cut, where it is, just behind the structure's fronts there. The
 * sheet runs through the whole depth, so a thing standing in a field is in the middle of it: the near edge and the
 * sheet's near part are in front of the thing, the rest and the far edge behind it (the owner: "Consider how an
 * object should look when in a forcefield"). Tested behind the play plane, as it was, a ball in a field covered the
 * whole field and read as standing in front of it.
 */
const FIELD: PlaneSpec = { z: CUT_Z, depthZ: CUT_Z + .5, share: 0, anySide: false, self: 0, glass: true }
/**
 * Where a live field's sheet meets the wall: today's beam again, quieter, on the wall. The sheet runs through the room,
 * so it has a far edge as well as the near one at the cut; with only the near one drawn the field read as a flat beam
 * in front of rails that went back with nothing over them.
 */
const FIELD_FAR: PlaneSpec = { z: WALL_Z, depthZ: WALL_Z - .5, share: 0, anySide: false, self: 0, glass: true }
const FIELD_FAR_STRENGTH = .55
/** Today's lens inks (forceFieldRender.ts): the bar on a cap's inner end is the edge of the lens the sheet leaves by. */
const FIELD_LENS = { player: { live: '#c1efff', pending: '#67badc', off: '#859aa3' }, objects: { live: '#ffd4cb', pending: '#d37878', off: '#a8898c' } }
/**
 * A force field's emitter at one end: a head on the back wall, standing on the surface the field ends on, and its
 * lens, a thin strip from the head across that surface to the cut, the slot the sheet leaves by. `first` is the
 * field's start. The head is today's cap (12 across the field, 8 out of the surface), EMITTER_HEAD proud of the wall.
 * Rails through the whole depth at that height were bumps across the robot's way that looked solid and were not (the
 * owner, 2026-12-12: "Forcefield emitters look like they should be solid but aren't"); strips flush in the surface
 * alone had no presence ("Emitters as flush strips doesn't look cool"). On the wall the hardware is real and behind
 * everything that passes: the robot walks in front of it. A dark channel on the wall joining the two heads was tried
 * and taken out (the owner liked the heads, "Except the really dark band on the back wall").
 */
function emitter(f: { x: number; y: number; w: number; h: number; orientation?: string }, first: boolean) {
  return f.orientation === 'horizontal'
    ? { axis: 'x' as const, at: first ? f.x : f.x + f.w, out: first ? 1 : -1, from: f.y, to: f.y + 12 }
    : { axis: 'y' as const, at: first ? f.y : f.y + f.h, out: first ? 1 : -1, from: f.x + f.w - 12, to: f.x + f.w }
}
const EMITTER_HEAD = 20, HEAD_Z = WALL_Z - EMITTER_HEAD, CAP = 8
/** A strip facing the field, `lift` off the emitter's surface and `inset` in from its sides, from `z0` back to `z1`. */
function emitterStrip(to: MeshBuilder, e: ReturnType<typeof emitter>, lift: number, inset: number, z0: number, z1: number, ink: string, floor: number) {
  const at = e.at + e.out * lift, a = e.from + inset, b = e.to - inset
  if (e.axis === 'y') {
    if (e.out > 0) to.quad([a, at, z0], [b, at, z0], [b, at, z1], [a, at, z1], [0, 1, 0], ink, MECHANISM_ID, floor)
    else to.quad([a, at, z1], [b, at, z1], [b, at, z0], [a, at, z0], [0, -1, 0], ink, MECHANISM_ID, floor)
  } else if (e.out > 0) to.quad([at, a, z0], [at, a, z1], [at, b, z1], [at, b, z0], [1, 0, 0], ink, MECHANISM_ID, floor)
  else to.quad([at, a, z1], [at, a, z0], [at, b, z0], [at, b, z1], [-1, 0, 0], ink, MECHANISM_ID, floor)
}
/** A bar on the front of an emitter's head, as today's cap art has them: from `near` to `far` out of the surface, 2 in from the sides. */
function emitterBar(to: MeshBuilder, e: ReturnType<typeof emitter>, near: number, far: number, ink: string, floor: number) {
  const u0 = e.at + e.out * near, u1 = e.at + e.out * far, lo = Math.min(u0, u1), hi = Math.max(u0, u1), a = e.from + 2, b = e.to - 2, z = HEAD_Z - HAIR
  if (e.axis === 'y') to.quad([a, lo, z], [b, lo, z], [b, hi, z], [a, hi, z], [0, 0, -1], ink, MECHANISM_ID, floor)
  else to.quad([lo, a, z], [hi, a, z], [hi, b, z], [lo, b, z], [0, 0, -1], ink, MECHANISM_ID, floor)
}
/** An emitter's head: a box on the wall, with the pale bar of today's cap on its front. */
function emitterHead(to: MeshBuilder, e: ReturnType<typeof emitter>, floor: number) {
  const u0 = e.at, u1 = e.at + e.out * CAP, lo = Math.min(u0, u1), hi = Math.max(u0, u1)
  if (e.axis === 'y') to.box(e.from, lo, HEAD_Z, e.to, hi, WALL_Z, slabFaces('#526571'), MECHANISM_ID, floor)
  else to.box(lo, e.from, HEAD_Z, hi, e.to, WALL_Z, slabFaces('#526571'), MECHANISM_ID, floor)
  emitterBar(to, e, 2, 4, '#a5b2b7', floor)
}
/** Today's art draws a cap at each end of a field: it is given the field with its caps moved out into the surfaces. */
const beamField = <F extends { x: number; y: number; w: number; h: number; orientation?: string }>(f: F): F => f.orientation === 'horizontal'
  ? { ...f, x: f.x - CAP, w: f.w + CAP * 2 } : { ...f, y: f.y - CAP, h: f.h + CAP * 2 }
/** A live field's beam from surface to surface: the clip for today's art. `across` is how far it shows either side of the band. */
function beamClip(ctx: CanvasRenderingContext2D, f: { x: number; y: number; w: number; h: number; orientation?: string }, across: number) {
  ctx.beginPath()
  if (f.orientation === 'horizontal') ctx.rect(f.x, f.y + 6 - across, f.w, across * 2)
  else ctx.rect(f.x + f.w - 6 - across, f.y, across * 2, f.h)
  ctx.clip()
}
/** The robots on the play plane: figures, so they take the shadows loose things cast on each other (on trial). */
const FIGURE: PlaneSpec = { z: 0, share: 1, anySide: true, self: FIGURE_SELF }
/** Whether a figure is climbing a ladder, so stands at the wall (the robot's own move there and back is eased, in render). */
const onLadder = (actor: Player) => !!(actor.climbing && !actor.climbing.rope)

/** Frames left to today's renderer after the GPU fails to draw one (two seconds at 60 frames a second), and the most. */
const FAILURE_WAIT = 120, FAILURE_WAIT_MOST = 1920

export class World3DFrame {
  private gl: Gl3D | null
  private builder = new SceneBuilder(new ShapeCache(), new SpriteCache())
  private retained?: { level: JumpLevel; zoom: number; scenes: Map<string, Scene>; failed: string | null }
  private structure?: { level: JumpLevel; shapes: ReturnType<typeof structureShapes>; night: boolean; vertices: Float32Array; count: number; authored: number; revision: number
    /** What never moves in the room, kept after the structure in its buffer: pipes, loose panels, pods' housings, emitter caps. */
    fixtures: { pipes: MeshRange; panels: MeshRange; bays: MeshRange; rails: MeshRange }
    /** What each ladder is fixed to (ladders3d.ts). */
    ladderFixings: LadderFixings[] }
  private revision = 0
  private actorZ = new WeakMap<Player, number>()
  private loose = new MeshBuilder()
  private silhouettes: Silhouettes = new WeakMap()
  /** Each lamp's kept field (lamps()). */
  private lampFields = new Map<string, { key: string; rect: { x: number; y: number; w: number; h: number }; field: FieldPlan; blockers: Float64Array }>()
  /** Where the lighting regions' air field is kept: the view and a margin, at the mask's zoom, moved when the view leaves it. */
  private regionRect?: { x: number; y: number; w: number; h: number; zoom: number }
  private staticRegion?: StaticRegion & { zoom: number }
  /** The sun's structure shadows, kept like a lamp's: over the view and a margin, built again when the view leaves it. */
  private sunField?: { key: string; rect: { x: number; y: number; w: number; h: number }; field: Omit<FieldPlan, 'strips'> }
  /** Both androids ease between the play plane and the ladder independently. */
  private environment = new EnvironmentLighting()
  private panels: ReturnType<typeof hangingPanels> = []
  private told = new Set<string>()
  declined: string | null = null
  frames = 0
  /** For probes: the last view drawn, and where the robot stood in it. */
  lastView?: { view: View3D; player: { x: number; y: number } }
  /** Running totals for measurement: the stages' times, lamp fields built, and lamps planned (summed over frames). */
  readonly totals = { recordMs: 0, buildMs: 0, drawMs: 0, lampBuilds: 0, lamps: 0, darkLamps: 0 }

  private readonly canvas: HTMLCanvasElement | OffscreenCanvas
  private readonly allowSoftware: boolean
  private readonly reportCanvas?: HTMLCanvasElement
  private readonly listening = new AbortController()
  /**
   * A frame the GPU could not draw (a target it could not make, a context lost before its event came): why, and how
   * many frames to leave to today's renderer before trying again. Each failure in a row waits twice as long, to a limit.
   */
  private failure?: { reason: string; wait: number; next: number }

  /** `reportCanvas` is the game's own canvas, which the browser tests' frame reports name (debugFrames.ts). */
  constructor(canvas: HTMLCanvasElement | OffscreenCanvas, allowSoftware = false, reportCanvas?: HTMLCanvasElement) {
    this.canvas = canvas; this.allowSoftware = allowSoftware; this.reportCanvas = reportCanvas
    this.gl = Gl3D.create(canvas, allowSoftware)
    // A lost context takes every GPU object with it. Restored, the renderer starts again on it: the kept scenes,
    // structure and textures upload on first use, as on the first frame.
    const signal = this.listening.signal
    canvas.addEventListener('webglcontextlost', () => console.warn("3D renderer: graphics context lost; today's renderer draws until it is restored."), { signal })
    canvas.addEventListener('webglcontextrestored', () => {
      this.gl?.dispose(); this.gl = Gl3D.create(this.canvas, this.allowSoftware); this.failure = undefined
      console.info(`3D renderer: graphics context restored; ${this.gl ? 'drawing in 3D again' : 'it could not start again'}.`)
    }, { signal })
  }
  get available() { return !!this.gl && !this.gl.lost }

  private decline(reason: string) {
    this.declined = reason
    if (!this.told.has(reason)) { this.told.add(reason); console.info(`3D renderer: today's renderer draws this frame (${reason}).`) }
    return null
  }

  /**
   * A piece of this frame's art that cannot be recorded (a gradient, say) is left out, and said once: the frame stays
   * 3D. A room never switches renderers mid-play over one piece of art (the owner: "Ultimately falling back to 2D
   * should not be possible"; a booster's gradient puff flickered EVA between the two). Only what holds for a whole
   * machine still declines: no WebGL.
   */
  private leftOut(reason: string) {
    const key = `left out: ${reason}`
    if (!this.told.has(key)) { this.told.add(key); console.warn(`3D renderer: left out art it cannot draw (${reason}).`) }
  }

  /**
   * The GPU could not draw the frame: today's renderer draws it, and the next ones for a while (FAILURE_WAIT frames,
   * doubling with each failure in a row to FAILURE_WAIT_MOST); then 3D tries again. Said once for each reason.
   */
  private failed(error: unknown) {
    const reason = `graphics failed: ${error instanceof Error ? error.message : String(error)}`
    const next = Math.min(FAILURE_WAIT_MOST, this.failure?.next ?? FAILURE_WAIT)
    this.failure = { reason, wait: next, next: next * 2 }
    this.declined = reason
    if (!this.told.has(reason)) { this.told.add(reason); console.warn(`3D renderer: ${reason}; today's renderer draws until 3D can try again.`) }
    return null
  }

  /** Draw `run`, or return null to leave the frame whole to today's renderer. */
  /** `structures`: terrain and mechanisms, which today's day and lamps cast from (LightingRenderer.casters). */
  render(run: Run, cameraView: Frame3DView, lighting: LightingDefinition, structures: readonly CasterGroup[], sources: LightSource[], dt: number) {
    // The eye belongs to the camera alone (space.ts).
    const view = cameraView
    this.lastView = { view: { x: view.x, y: view.y, zoom: view.zoom, width: view.width, height: view.height }, player: { x: run.player.x, y: run.player.y } }
    const gl = this.gl
    if (!gl || gl.lost) return this.decline('WebGL unavailable')
    if (view.width < 1 || view.height < 1) return this.decline('empty view')
    if (this.failure && this.failure.wait-- > 0) { this.declined = this.failure.reason; return null }
    const level = run.level, environment = level.environment
    const night = nightModeEnabled(lighting)

    const restZoom = view.restZoom ?? this.retained?.zoom ?? view.zoom
    if (!this.retained || this.retained.level !== level || this.retained.zoom !== restZoom) this.build(level, run, restZoom)
    const retained = this.retained!
    if (retained.failed) return this.decline(retained.failed)
    if (this.structure?.level !== level || this.structure.night !== night) {
      const { vertices: solid, authoredCount } = buildStructure(level, !night, undefined, ladderPassages(level.climbables.ladders)), count = solid.length / 10
      // What each ladder is fixed to besides the wall: a floor under it.
      const shapes = structureShapes(level)
      const ladderFixings = level.climbables.ladders.map((ladder): LadderFixings => ({ foot: shapes.some(shape => pointInside(shape, ladder.x, ladder.bottom + 1)) }))
      // The room's fixtures, built once with the structure and kept in its buffer, not rebuilt and sent every frame.
      const fixed = this.loose
      fixed.reset()
      const pipesStart = fixed.start()
      pipeSolids(fixed, level.pipes ?? [], PIPE_ID)
      const pipes = fixed.range(pipesStart), panelsStart = fixed.start()
      for (const [i, panel] of this.panels.entries()) panelSolid(fixed, panel, PANEL_ID + i % 10)
      const panels = fixed.range(panelsStart), baysStart = fixed.start()
      for (const bay of chargingBays(level)) bayHousing(fixed, bay.at, bay.widthScale, BAY_ID)
      // Force fields' emitters: a head on the back wall at each end of the field (the owner, earlier: "Forcefield
      // emitters should extend backwards. They currently are just flat.").
      const bays = fixed.range(baysStart), railsStart = fixed.start()
      for (const { definition: f } of run.forceFields) for (const first of [true, false]) emitterHead(fixed, emitter(f, first), night ? .65 : 0)
      const rails = fixed.range(railsStart), after = (r: MeshRange) => ({ first: r.first + count, count: r.count })
      const vertices = new Float32Array(solid.length + fixed.view.length)
      vertices.set(solid); vertices.set(fixed.view, solid.length)
      this.structure = { level, shapes, night, vertices, count, authored: authoredCount, ladderFixings, revision: ++this.revision,
        fixtures: { pipes: after(pipes), panels: after(panels), bays: after(bays), rails: after(rails) } }
    }

    const started = performance.now()
    if (gl.canvas.width !== view.width || gl.canvas.height !== view.height) { gl.canvas.width = view.width; gl.canvas.height = view.height }

    // Planes, each with its own transform to the screen.
    const planes: PlanePlan[] = [], devices: Matrix[] = []
    const planeIndex = new Map<string, number>()
    const recorder = new GlRecorder(view.zoom, { ...view })
    // The browser tests' frame reports (debugFrames.ts) name the game's canvas, as today's renderer's do.
    reportAs(recorder.canvas, this.reportCanvas)
    const ctx = recorder.asContext()
    ScreenLayer.current?.begin(ctx, night)
    const planeOf = (spec: PlaneSpec) => {
      const key = `${spec.z}:${spec.depthZ ?? spec.z}:${spec.share}:${spec.anySide}:${spec.self}:${!!spec.glass}`
      let index = planeIndex.get(key)
      if (index === undefined) {
        const device = planeDevice(view, spec.z)
        index = planes.length; planeIndex.set(key, index)
        planes.push({ scale: device.a, e: device.e, f: device.f, z: spec.z, depthZ: spec.depthZ ?? spec.z, share: spec.share, anySide: spec.anySide, self: spec.self, glass: spec.glass })
        devices.push(device)
      }
      return index
    }
    const on = (spec: PlaneSpec, draw: () => void) => {
      const before = recorder.plane
      const index = planeOf(spec)
      recorder.setPlane(index, devices[index])
      try { draw() } finally { if (before !== undefined) recorder.setPlane(before, devices[before]) }
    }
    const paint: WorldPaint = (_target, exposure, draw, receivesLight = true) => {
      const saved = recorder.light
      recorder.light = lightOf(exposure, receivesLight)
      try { draw() } finally { recorder.light = saved }
    }
    // An effect that emits (a pickup's ring, sparks, gadget beams and pulses, EMP) is its own light (section 12): its
    // colour at today's strength over whatever is behind it, taking no lamp, sun, shade or shadow. Lit as the play
    // plane's art, the coin ring's arc over a floor's top took the shadow inside the solid and drew dark there. Dust and
    // spray are matter, not light: they are drawn on MATTER, lit as today's, with no shadow.
    const effect: WorldPaint = (target, _exposure, draw) => paint(target, 1, draw, false)
    // In a level with lighting regions the robot takes the daylight's materials where it stands in a Day region, as today.
    const regionLit = night && hasRegionLighting(level.environment)
    if (!regionLit) this.environment.release()
    const ink = night ? regionLit ? this.environment.playerMaterials(run) : NIGHT_PLAYER_COLOR : level.lighting ? '#303c36' : '#686b6e', playerExposure: Exposure = night ? .65 : 0

    // The robot's depth: at the wall's ladder it climbs, back in a doorway it goes through, else the play plane.
    const p = run.player
    // Stepping off at a deck it comes forward to the play plane over the pull-up's second half, once it is out of the
    // passage; lowering onto a ladder it goes back to the wall first, before it goes down the passage.
    const ladderDepth = (actor: Player) => {
      const m = actor.mantle, lowering = m?.descending?.climbable && !m.descending.climbable.rope
      const toward = onLadder(actor) ? 1 : m?.ladder ? 1 - smooth((ladderMantleProgress(m.time, m.ladder.entry) - .4) / .6)
        : lowering ? smooth(m.time / ((LEDGE_CATCH_TIME + LEDGE_CLIMB_TIME) * .5)) : 0
      const target = toward * CLIMBER_Z, previous = this.actorZ.get(actor) ?? target
      const z = previous + (target - previous) * (1 - Math.exp(-Math.max(0, dt) / .08))
      this.actorZ.set(actor, z)
      return z
    }
    const passages = framePassages(run), passage = passages.player
    const boardingBus = !!run.exit && !run.hub && level.goal?.kind === 'bus'
    const playerZ = passage?.z ?? (run.exit && !run.exit.hatch && !boardingBus
      ? (WALL_Z - 1) * goalEase(run.exit.elapsed / .5) : ladderDepth(run.entrance?.hatch ? run.entrance.player : p))
    // Move a waking headlamp with its actual helmet, including the pod floor.
    // Keep these offsets local to the room renderer and its light masks.
    let adjusted: LightSource[] | undefined
    for (const [i, source] of sources.entries()) {
      if (source.robot === undefined || !source.fade) continue
      const robot = run.robots[source.robot]
      if (!robot?.awakening) continue
      const step = passages.robot(robot)
      if (!step) continue
      const mount = robotHeadlightPose(robot, step.pose.head)
      adjusted ??= sources.slice()
      adjusted[i] = { ...source, x: mount.x, y: mount.y - step.lift }
    }
    sources = adjusted ?? sources
    const ROBOT: PlaneSpec = { z: playerZ, share: 1, anySide: true, self: PLAYER_ID }
    const held = run.exit || !run.started && run.entrance ? undefined : heldRobot(run)
    // Loose solids, drawn; then what only casts shadows.
    const loose = this.loose
    loose.reset()
    const meshes = new Map<string, MeshPlan>()
    meshes.set('structure', { buffer: 'structure', ground: true, range: { first: 0, count: this.structure.count } })
    // Water's top: a pale surface through the room's depth along each open span, following the waves. It casts nothing.
    const waterStart = loose.start(), waterSurface = run.waterSurface?.enabled === false ? undefined : run.waterSurface
    if (waterSurface) {
      const blend = Math.min(1, waterSurface.accumulator / WATER_STEP)
      for (const [plate, spans] of waterSurface.regions) for (const { surface, left, right } of spans) {
        const xs = [left]
        for (let x = surface.left + (Math.floor((left - surface.left) / surface.spacing) + 1) * surface.spacing; x < right; x += surface.spacing) xs.push(x)
        xs.push(right)
        const y = (x: number) => plate.y + sampleWaterSurface(surface, x, true, blend)
        for (let i = 0; i + 1 < xs.length; i++) {
          const a = xs[i], b = xs[i + 1], ya = y(a), yb = y(b)
          loose.quad([a, ya, WALL_Z], [b, yb, WALL_Z], [b, yb, CUT_Z], [a, ya, CUT_Z], [0, -1, 0], WATER_TOP)
        }
      }
    }
    meshes.set('water', { buffer: 'loose', range: loose.range(waterStart), glass: true })
    // Splashes: matter thrown up through the room's depth from the water's top (splash3d.ts), lit as dust is. Each
    // stands on the open span it went in at: of the spans over its x, the one whose still waterline is nearest.
    const splashStart = loose.start()
    splashSolids(loose, run, (x, y) => {
      if (!waterSurface) return undefined
      const blend = Math.min(1, waterSurface.accumulator / WATER_STEP)
      let best: SplashSurface | undefined, gap = Infinity
      for (const [plate, spans] of waterSurface.regions) for (const { surface, left, right } of spans) {
        const d = Math.abs(plate.y - y)
        if (x < left || x > right || d >= gap) continue
        gap = d; best = { left, right, y: at => plate.y + sampleWaterSurface(surface, Math.max(left, Math.min(right, at)), true, blend) }
      }
      return best
    })
    meshes.set('splash', { buffer: 'loose', range: loose.range(splashStart), glass: true, share: 1 })
    // A live force field: a sheet through the room's depth along its band's middle, in its ink, lit by itself. It casts nothing.
    const sheetsStart = loose.start()
    for (const field of run.forceFields) if (field.active) {
      const f = field.definition, ink = f.mode === 'objects' ? FIELD_SHEET.objects : FIELD_SHEET.player
      if (f.orientation === 'horizontal') {
        const y = f.y + 6
        loose.quad([f.x, y, CUT_Z], [f.x + f.w, y, CUT_Z], [f.x + f.w, y, WALL_Z], [f.x, y, WALL_Z], [0, -1, 0], ink, 0, 1)
      } else {
        const x = f.x + f.w - 6
        loose.quad([x, f.y, CUT_Z], [x, f.y + f.h, CUT_Z], [x, f.y + f.h, WALL_Z], [x, f.y, WALL_Z], [-1, 0, 0], ink, 0, 1)
      }
    }
    meshes.set('sheets', { buffer: 'loose', range: loose.range(sheetsStart), glass: true })
    // Each emitter's lens: the bar on its head's front and inner face, and a thin strip from the head across the
    // surface to the cut, the slot the sheet leaves by. Live, it is its own light in today's bright ink; pending or
    // off, today's duller inks, lit as the head is.
    const lensesStart = loose.start()
    for (const field of run.forceFields) {
      const f = field.definition, inks = f.mode === 'objects' ? FIELD_LENS.objects : FIELD_LENS.player
      const ink = field.active ? inks.live : field.pending ? inks.pending : inks.off, floor = field.active ? 1 : night ? .65 : 0
      for (const first of [true, false]) {
        const e = emitter(f, first)
        emitterBar(loose, e, 6, CAP, ink, floor)
        emitterStrip(loose, e, CAP + HAIR, 2, HEAD_Z, WALL_Z, ink, floor)
        emitterStrip(loose, e, HAIR, 4, CUT_Z + .1, HEAD_Z, ink, floor)
      }
    }
    meshes.set('lenses', { buffer: 'loose', range: loose.range(lensesStart) })
    // Pipes and loose panels: tubes and plates just off the wall, with slim shadows on it (fields3d.ts). A loose panel's
    // face is the wall's paint: it takes the wall's share of a lamp, by the wedge.
    const fixtures = this.structure.fixtures
    meshes.set('pipes', { buffer: 'structure', range: fixtures.pipes })
    meshes.set('panels', { buffer: 'structure', range: fixtures.panels, share: WALL_SHARE, wedge: true })
    // Crates and balls: those the view can see, between the cut and the wall.
    const propsStart = loose.start(), cutSeen = planeBounds(view, CUT_Z), wallSeen = planeBounds(view, WALL_Z)
    const seenX0 = Math.min(cutSeen.x, wallSeen.x), seenY0 = Math.min(cutSeen.y, wallSeen.y)
    const seenX1 = Math.max(cutSeen.x + cutSeen.w, wallSeen.x + wallSeen.w), seenY1 = Math.max(cutSeen.y + cutSeen.h, wallSeen.y + wallSeen.h)
    // Where each crate stands on the screen, for its cube here and its front art below (props3d.ts).
    const seats = crateSeats(run.props, view)
    for (const [i, prop] of run.props.entries()) {
      // A prop's x is its middle and y its bottom; its size bounds it however it is turned.
      if (prop.x + prop.size < seenX0 || prop.x - prop.size > seenX1 || prop.y + prop.size < seenY0 || prop.y - prop.size * 2 > seenY1) continue
      if (prop.gadget) looseSleeve(loose, prop)
      else if (prop.kind === 'box') crateSolid(loose, prop, propId(i), seats.get(prop))
      else ballSolid(loose, prop, propId(i))
    }
    const inView = (x: number, y: number, margin: number) => x + margin >= seenX0 && x - margin <= seenX1 && y + margin >= seenY0 && y - margin <= seenY1
    for (const r of run.robots) if (!r.actor && inView(r.x, r.y, 80)) shovebotSolid(loose, r)
    // Crates and balls take all of a lamp, as today's props do: at half they read a shade darker than today's at night.
    meshes.set('props', { buffer: 'loose', range: loose.range(propsStart), share: 1, thing: true })
    // A body is a single depth-tested draw. During a grapple the solved arms
    // straddle the other body, replacing the interleaved 2D drawing passes.
    const offsets = rounding(view)
    let bodyIndex = 0
    const drawBody = (actor: Player, pose: AthletePose, colors: AndroidMaterials, z: number, floor: number, clinch: boolean, powered?: boolean, step?: Passage) => {
      if (step?.opacity === 0) return
      const lift = step?.lift ?? 0
      const at = drawOrigin(actor)
      const origin = snapBodyOrigin(view, offsets, at.x, at.y - lift, z)
      if (pushingSlidingCrate(actor)) origin.x = at.x
      // Both the solid and its heel contacts apply the pod lift themselves.
      const shown = { ...actor, x: origin.x, y: origin.y + lift }
      if (framesReported) {
        const size = bodySize(actor)
        reportHead(ctx.canvas, () => ctx.getTransform().translate(origin.x, origin.y).rotate(wallFrameAngle(actor.wall) * 180 / Math.PI)
          .scale(actor.facing * size, (actor.inverted ? -1 : 1) * size), pose.head, step?.opacity ?? 1, colors.face, actor)
      }
      const name = 'android' + bodyIndex++
      if (step || Math.abs(z) < .5) {
        const contact = loose.start()
        heelContacts(loose, shown, pose, step)
        if (loose.start() > contact) {
          meshes.set(name + 'Contact', { buffer: 'loose', range: loose.range(contact), glass: true, share: 1 })
          recorder.mesh(name + 'Contact')
        }
      }
      const start = loose.start()
      const android = androidSolid(loose, shown, pose, colors, z, floor, clinch, powered, view.restZoom ?? view.zoom, step)
      meshes.set(name, { buffer: 'loose', range: loose.range(start), share: 1, thing: true, android })
      recorder.mesh(name)
    }
    // The bus at the end (bus3d.ts): its body and wheels, and the ground in its shade.
    // The road's drop below the stop: its bed where the level cuts one (busRoad.ts).
    const roadDrop = level.goal?.kind === 'bus' ? busRoadDrop(level.goal, level.platforms) : 0
    const bus = level.goal?.kind === 'bus' ? busPlacement(level.goal, run.busDeparture, run.exit?.elapsed ?? 0, roadDrop) : null
    const busStart = loose.start()
    if (bus) busSolid(loose, bus, BUS_ID, night ? .65 : 0)
    meshes.set('bus', { buffer: 'loose', range: loose.range(busStart), share: 1 })
    const busShadeStart = loose.start()
    if (bus) busShade(loose, bus)
    meshes.set('bus-shade', { buffer: 'loose', range: loose.range(busShadeStart), glass: true })
    // The stop's paving: sidewalk, kerb and road through the room's depth (bus3d.ts busPaving).
    const pavingStart = loose.start()
    if (level.goal?.kind === 'bus') busPaving(loose, level.goal, roadDrop, level.width)
    meshes.set('paving', { buffer: 'loose', range: loose.range(pavingStart), ground: true })
    meshes.set('bays', { buffer: 'structure', range: fixtures.bays })
    // Gates and lifts: prisms through the room's whole depth, moving with the mechanism; a gate closes the corridor.
    const mechanismsStart = loose.start()
    for (const [i, { x, y, definition: { kind, w, h } }] of run.mechanisms.entries()) {
      const id = MECHANISM_ID + (i % 50)
      if (kind === 'gate') gateSolid(loose, this.structure.shapes, { x, y, w, h }, MECHANISM_FRONT, id)
      else loose.box(x, y, MECHANISM_FRONT, x + w, y + h, WALL_Z, slabFaces('#b3a28d'), id)
    }
    meshes.set('mechanisms', { buffer: 'loose', ground: true, range: loose.range(mechanismsStart) })
    // Pressure and gravity plates: today's base and pad (or emitter) as slabs on the floor, ceiling or wall face they
    // are mounted on, through its depth (PAD_MARGIN); a pressure plate's pad sinks toward the face when pressed. At
    // night the pad and a live emitter keep the 0.65 floor the wall lights have, so they read amber, green or violet.
    const padsStart = loose.start()
    const slab = ([x, y, w, h]: Rect, rim: number, color: string, floor = 0) =>
      loose.box(x, y, PAD_FRONT - rim, x + w, y + h, PAD_BACK + rim, slabFaces(color), PLATE_ID, floor)
    // Plates are let into their faces (section 8): things stand at the face's own height, on the pad. The things near
    // a plate, outlined, push its pad down as they arrive.
    const plateSpots: { side: PlateSide; x: number; y: number; length: number }[] = []
    for (const plate of level.triggers) if (plate.mode !== 'coins') {
      const { x, y } = pressurePlatePosition(plate, run.mechanisms), side = plate.facing ?? (plate.ceiling ? 'ceiling' : 'floor')
      plateSpots.push({ side, x, y: side === 'floor' && !plate.mount ? seatedPlateY(x, y, plate.w, level.platforms) : y, length: plate.w })
    }
    const onPlates = plateSpots.length ? looseBodies(run, passages, (bx0, by0, bx1, by1) => plateSpots.some(({ side, x, y, length }) => {
      const [x0, y0, x1, y1] = side === 'floor' || side === 'ceiling' ? [x, y - 12, x + length, y + 12] : [x - 12, y, x + 12, y + length]
      return bx1 >= x0 && bx0 <= x1 && by1 >= y0 && by0 <= y1
    })) : []
    let spot = 0
    for (const [i, plate] of level.triggers.entries()) {
      if (plate.mode === 'coins') continue
      const { side, x, y, length } = plateSpots[spot++], state = run.triggers[i]
      // Up, the pad stands today's travel proud; loaded, flush; never prouder than the lowest part of a thing over it.
      const proud = Math.min(4 * (1 - state.depression), plateClearance(side, x, y, length, onPlates))
      const { housing, pad } = inlaidPlate(side, x, y, length, 3, proud)
      const color = state.active ? '#9bb878' : '#c4a66b'
      slab(housing, 3, '#738575')
      slab(pad, 0, color, night ? .65 : 0)
    }
    for (const plate of level.gravityPlates ?? []) {
      if (plate.effect === 'water') continue
      const active = !run.gadgets.disabled.has(plate) && gravityPlateActive(plate, run.switchStates, !powerOut(run))
      // No moving part: the emitter is an inlaid panel flush with the face.
      // Today's foot is the plate's full length, its emitter 3 in from each end.
      const mount = plate.facing === 'left' ? inlaidPlate('left', plate.x + plate.w, plate.y + 3, plate.h - 6, 3, 0)
        : plate.facing ? inlaidPlate('right', plate.x, plate.y + 3, plate.h - 6, 3, 0)
        : inlaidPlate(plate.ceiling ? 'ceiling' : 'floor', plate.x + 3, plate.ceiling ? plate.y : plate.y + plate.h, plate.w - 6, 3, 0)
      const color = active ? '#bda0e5' : '#958b9f'
      slab(mount.housing, 3, '#738575')
      slab(mount.pad, 0, color, active && night ? .65 : 0)
    }
    meshes.set('pads', { buffer: 'loose', ground: true, range: loose.range(padsStart) })
    meshes.set('rails', { buffer: 'structure', range: fixtures.rails })
    // Cut away the structure inside each shaft, leaving its back wall behind the ladder and climber.
    const floorLadder = level.entrance.kind === 'hatch' ? floorHatchLadder(level.entrance) : undefined
    const shafts = loose.start()
    const shaft = (x: number, top: number, bottom: number) => {
      const left = x - HATCH_WIDTH / 2, right = x + HATCH_WIDTH / 2
      loose.quad([left, top, WALL_Z], [right, top, WALL_Z], [right, bottom, WALL_Z], [left, bottom, WALL_Z],
        [0, 0, -1], SHAFT_COLOR, LADDER_ID, .65)
    }
    if (floorLadder) shaft(floorLadder.x, floorLadder.top, floorLadder.bottom)
    for (const ladder of level.climbables.ladders) if (ladder.hatch) {
      // Include the sliver between the projected lip at the cut and the top rung at the wall.
      const cut = planeDevice(view, CUT_Z), wall = planeDevice(view, WALL_Z)
      shaft(ladder.x, ladder.top - HATCH_RISE, Math.max(ladder.top, (ladder.top * cut.d + cut.f - wall.f) / wall.d))
    }
    if (loose.start() > shafts) meshes.set('hatch-shafts', { buffer: 'loose', range: loose.range(shafts), depthAlways: true })
    // Ladders: rails and rungs on the back wall (ladders3d.ts), lit as fittings are, laid on whole pixels where the
    // camera stands each frame, as today's are.
    const laddersStart = loose.start(), seat = seatOnPixels(view)
    for (const [i, ladder] of level.climbables.ladders.entries()) ladderSolid(loose, visibleLadder(ladder), this.structure!.ladderFixings[i], LADDER_ID, night ? .65 : 0, seat)
    if (floorLadder) ladderSolid(loose, floorLadder, { foot: false }, LADDER_ID, night ? .65 : 0, seat)
    // At night a ladder takes a lamp in full, as a figure does (2.5 undoes a solid's night share): at a solid's share it
    // never rose above its night floor, one fixed tone that all but matched the lit wall.
    meshes.set('ladders', { buffer: 'loose', range: loose.range(laddersStart), share: night ? 2.5 : undefined })
    const doors = [...level.courseDoors ?? [], ...level.bulkheads ?? []].filter(door => !('dispatch' in door && door.dispatch))

    // The frame's art, in today's order, each drawing on its plane.
    const plates: { x: number; y: number; w: number; h: number }[] = []
    withAthletePose(run.player, () => {
      // Outdoors there is no back wall but the sky, at the wall's distance: today's sky and clouds, which have no depth
      // of their own, drawn each frame for the view (the clouds drift against the camera), fully exposed, under the
      // cave's and the buildings' walls. Nothing casts on it.
      const openRightEnding = level.goal?.kind === 'bus' || level.goal?.kind === 'walk-off'
      if (environment?.kind === 'landscape') on(SKY, () => paint(ctx, 1, () => {
        const w = view.width / view.zoom, h = view.height / view.zoom, margin = Math.max(w, h) * SKY_MARGIN
        // Past an outdoor ending's right edge the landscape goes on: the sky's plane, farther than the play plane, draws
        // nearer the vanishing point, and cut at the level's width it showed the dark beyond it in the corner.
        const skyRight = openRightEnding ? level.width + margin : level.width
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, skyRight, levelHeight(level)); ctx.clip()
        drawLandscape(ctx, environment, { x: view.x - margin, y: view.y - margin, w: w + margin * 2, h: h + margin * 2 })
        // Behind a bus stop, the road away over the hill, and the bus on it once it has left the room (busRoad.ts).
        const goal = level.goal
        if (goal?.kind === 'bus') drawRoadDistance(ctx, goal, stopGroundLeft(goal, level.platforms), skyRight, roadDrop, roadLean(goal))
        ctx.restore()
      }, false))
      // The room's centre line's slope at the far edge, on the sky's plane, from its near end at the cut to the edge: the
      // painted road carries it on (busRoad.ts roadShift).
      function roadLean(goal: Pick<Exclude<typeof level.goal, undefined>, 'x' | 'y'>) {
        const vp = vanishingPoint(view), k = planeScale(CUT_Z) / planeScale(WALL_Z), lineX = goal.x + BUS_ROAD.centre, road = goal.y + roadDrop
        return (vp.x + (lineX - vp.x) * k - lineX) / (vp.y + (road - vp.y) * k - road || 1)
      }
      // The bus once it has left the room, on the painted road: lit as its solid was, so it does not change as it hands
      // over at the ground's far edge, then thinned with distance as the road is (busRoad.ts).
      const farRoute = level.goal?.kind === 'bus' ? busFarRoute(level.goal, run.busDeparture, roadDrop, environment?.kind === 'landscape') : undefined
      if (farRoute?.at === 'far') on(SKY, () => paint(ctx, .65, () => {
        const goal = level.goal!, frame = busEndingFrame(run.busDeparture!)
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, level.width, levelHeight(level)); ctx.clip()
        const lean = roadLean(goal)
        drawBusFar(ctx, farRoute.x + roadShift(lean, goal.y + roadDrop, farRoute.y), farRoute.y, farRoute.scale, roadDrop,
          { vp: vanishingPoint(view), depthAt: along => planeScale(WALL_Z + BUS_LENGTH * farRoute.scale * along) / planeScale(WALL_Z), length: BUS_LENGTH,
            heading: busHeading(goal, farRoute.travel, roadDrop, lean, BUS_LENGTH) },
          frame.door, BUS_BODY, farRoute.sink, x => hillTop(goal, x), { amount: farRoute.haze, sky: HAZE_SKY },
          frame.cabin ? { actor: run.busDeparture!.passenger, cabin: frame.cabin } : undefined)
        ctx.restore()
      }))
      on(WALL, () => {
        // The camera the browser tests ask for (debugFrames.ts) is the play plane's, where the robot stands and where
        // the flat renderers' wall is. The wall's own transform here is scaled about the vanishing point, and a robot
        // placed by it read as much as 110 units from where it stood.
        reportWall(recorder.canvas as HTMLCanvasElement, () => { const m = planeDevice(view, 0); return new DOMMatrix([m.a, m.b, m.c, m.d, m.e, m.f]) })
        paint(ctx, 0, () => recorder.scene('backdrop'))
        recorder.mesh('pipes'); recorder.mesh('panels'); recorder.mesh('bays')
        drawWallWiring(ctx, level, run, paint, night)
        // Lettering in the view only (on the wall's plane), each moved clear of the structure in front of it.
        const near = (a: number, length: number, from: number, size: number) => a + length + LETTERING_MARGIN >= from && a - LETTERING_MARGIN <= from + size
        const lettering = wallLettering(level).filter(text => near(text.x, text.w, wallSeen.x, wallSeen.w))
          .map(text => clearOfStructure(text, level.platforms, view, level.floor ?? Infinity))
          .filter(text => near(text.y, text.h, wallSeen.y, wallSeen.h))
        on(WALL_ART, () => {
          if (!regionLit) drawWallTexts(ctx, lettering, night, paint, wallWear(level))
          // Each lettering takes its night or day ink from the region it is in, as today.
          else for (const text of lettering)
            drawWallTexts(ctx, [text], this.environment.exposureAt(run, text.x + text.w / 2, text.y + text.h / 2) < .7, paint, wallWear(level))
        })
        const wallPaint = ambientPaint(paint)
        for (const plate of level.gravityPlates ?? []) drawGravityRegion(ctx, plate, !run.gadgets.disabled.has(plate) && gravityPlateActive(plate, run.switchStates, !powerOut(run)), false, wallPaint)
        drawGravityDust(ctx, level.gravityPlates ?? [], run.gravityField, run.activeTime, paint, night)
        // Indicator lights show their own colours, lit or not, as today's do: in a deck's true shadow an unlit lens fell to a
        // dark disc and the puzzle's state was lost.
        const lensPaint: WorldPaint = (target, _exposure, draw, receives, bounds) => paint(target, 1, draw, receives, bounds)
        on(WALL_ART, () => {
          for (const light of level.wallLights ?? []) drawWallLight(ctx, light, !!run.switchStates.get(light.id), lensPaint)
          for (const gauge of run.levelGauges ?? []) drawLevelGauge(ctx, gauge.definition, gauge.active, paint, gauge.highActive)
        })
        const goal = level.goal
        if (goal) wallPaint(ctx, 0, () => drawGoalDoor(ctx, goal, run.goalElapsed / GOAL_OPEN_SECONDS))
        // The open exit's rising chevrons over its doorway, faintly readable in the dark, as today's.
        if (goal && !goal.kind) {
          const door = goalDoor(goal), shown = doorChevrons(run).walls.find(c => c.x === door.x && c.y === door.y && c.w === door.w && c.h === door.h)
          if (shown) paint(ctx, .65, () => drawDoorChevrons(ctx, shown, run.activeTime), true, shown)
        }
        if (doorwayEntrance(level.entrance) && !run.started && run.entrance) wallPaint(ctx, 0, () => drawDoorway(ctx, entranceDoor(level.entrance), entranceOpening(run.entrance!.elapsed)))
        for (const robot of run.robots) drawRobotPortal(ctx, robot, false, paint)
      })
      this.hubDoors(run, ctx, on, paint, doors, plates)
      on(PLATE, () => {
        const clockFinished = run.exit !== null, clockStopped = !clockFinished && run.timeStopRemaining > 0
        const clockFast = !clockFinished && !clockStopped && run.timeFastRemaining > 0
        const clockStatus = clockFinished ? 'finished' : clockStopped ? 'pause' : clockFast ? 'fast' : undefined
        const clock = level.timing === 'untimed' || !level.times ? undefined : gradeClock({ times: level.times }, run.elapsed, run.failed)
        const warning = powerDownFlash(powerDownWarning(run))
        const shown = !clock ? 0 : run.failed ? gradeTimes({ times: level.times! }).d : run.elapsed
        for (const timer of level.timers ?? []) drawWallTimer(ctx, timer, shown, clockStatus, paint, clock?.grade, warning)
        for (const [i, trigger] of level.triggers.entries()) if (trigger.mode === 'coins') drawCoinSwitch(ctx, trigger, trigger.count === 'levels' ? run.levelsCompleted ?? 0 : run.coinsCollected, run.triggers[i].active, paint, run.failed)
      })
      // The lamps' haze in the air, over everything on the wall (its cables, lettering, plates and displays), as
      // today's light reaches them: drawn before them, a cable and a coin meter stayed dark in a lit cone.
      if (night) recorder.effect('beam')
      // The lamps are on the wall, as today's: the glow over the wall's artwork, then today's bell, its lens at the light's
      // origin, so the wedge starts at the lens.
      on(WALL, () => {
        recorder.effect('glow')
        drawLightFixtures(ctx, sources, ambientPaint(paint))
      })

      // Structure: its faces through the room, then its fronts at the cut.
      paint(ctx, 0, () => {
        recorder.mesh('structure')
        recorder.mesh('paving')
        on(CUT, () => recorder.scene('terrain'))
        const stop = level.goal?.kind === 'bus' ? level.goal : undefined
        if (stop) on(CUT, () => drawBusStopSection(ctx, stop, roadDrop, level.width))
      }, false)
      if (meshes.has('hatch-shafts')) recorder.mesh('hatch-shafts')
      // Ground cover's rows through the depth, in front of the structure's tops and behind whatever stands nearer.
      COVER_ROWS.forEach((row, i) => { if (retained.scenes.has(`cover${i}`)) on(row, () => paint(ctx, 0, () => recorder.scene(`cover${i}`))) })
      // Gates and lifts: their faces through the room, then today's art on their fronts at the cut.
      recorder.mesh('mechanisms')
      paint(ctx, 0, () => {
        const corners = mechanismCornerRadii(run)
        for (const [i, m] of run.mechanisms.entries())
          on(m.definition.kind === 'gate' ? GATE_FACE : CUT, () => drawMechanism(ctx, m, corners[i]))
      }, false)
      recorder.mesh('pads')
      // Force fields: the emitters' heads on the wall and their lenses.
      recorder.mesh('rails')
      recorder.mesh('lenses')
      // Where each live sheet meets the wall: today's beam between the rails, quieter, behind the sheet.
      on(FIELD_FAR, () => { for (const field of run.forceFields) if (field.active) {
        const f = field.definition
        ctx.save(); beamClip(ctx, f, 30); ctx.globalAlpha *= FIELD_FAR_STRENGTH
        drawForceField(ctx, beamField(f), true, run.activeTime, false, false, paint); ctx.restore()
      } })
      // The sheets and their near edge are drawn later, after the things that can stand in them. Today's cap art is
      // not drawn: the emitters are heads on the back wall, with their lenses.
      const hatch = run.exit?.hatch
      recorder.mesh('ladders')
      if (floorLadder) {
        // The open lid stands at the back of the deck. A player walking past it stays in front.
        on({ ...HATCH, depthZ: CLIMBER_Z - 16 }, () => paint(ctx, .65, () => drawFloorHatch(ctx, level.entrance)))
        on(PLAY_ART, () => paint(ctx, .65, () => drawHatchSill(ctx, floorLadder)))
      }
      on(HATCH, () => paint(ctx, .65, () => { for (const [i, ladder] of level.climbables.ladders.entries())
        if (ladder.hatch) drawCeilingHatch(ctx, ladder, hatch?.ladder === i ? ceilingHatchOpening(run.exit!.elapsed) : 0) }))
      // Test against the room at the play plane, but leave depth untouched for
      // the props and figures drawn next. Even the far arm, a climber at the
      // wall or Shovebot's recessed wheels must cover a pickup completely.
      on(PLAY_ART, () => {
        if (run.pickups.length) {
          paint(ctx, 0, () => { for (const pickup of run.pickups) drawPickup(ctx, pickup, run.pickupTime, 'thing') })
          effect(ctx, 1, () => { for (const pickup of run.pickups) drawPickup(ctx, pickup, run.pickupTime, 'ring') })
        }
        const goal = level.goal
        if (goal?.kind === 'bus') paint(ctx, .65, () => drawBusStopSign(ctx, goal))
        else if (goal) drawGoal(ctx, goal, run.goalLit, paint)
        for (const state of run.floatSwitches) drawFloatSwitchArm(ctx, state, paint)
        paint(ctx, 0, () => {
          // A rope's pins stand where its rope does, in the middle of the depth (the owner: "Rope anchors on terrain
          // should be mid plane consistently"): on a deck's top a pin shows on the top, part way back, and the part of
          // it inside the solid is hidden. Drawn in front of the structure's fronts they read as stuck on its face.
          drawRopes(ctx, p, level.climbables)
        })
      })
      on(PLAY, () => {
        // Crates and balls as solids; a crate's front art on its own plane, at its front.
        recorder.mesh('props')
        for (const [i, b] of run.props.entries()) if (!b.gadget && b.kind === 'box')
          on({ z: propDepth(b).front, share: 1, anySide: false, self: propId(i) }, () => paint(ctx, 0, () => drawCrateFront(ctx, b, seats.get(b))))
        recorder.mesh('water')
        for (const [i, r] of run.robots.entries()) {
          const powered = !powerOut(run) && !r.deactivated && !run.gadgets.disabled.has(r)
          const lamp = sources.find(light => light.robot === i), fade = lamp?.fade ?? 0
          if (!r.actor) {
            if (inView(r.x, r.y, 80)) on(FIGURE, () => drawShovebot(ctx, r, run.activeTime, r.seesPlayer, powered, paint, fade, true))
            continue
          }
          const actor = r.entrance?.player ?? r.actor
          if (!inView(actor.x, actor.y, 96 * bodySize(actor))) continue
          const step = passages.robot(r), z = step?.z ?? ladderDepth(actor)
          const pose = step?.pose ?? repulsorBotPresentation(r).pose
          on({ ...FIGURE, z }, () => drawBody(actor, pose, androidMaterials(ROBOT_PALETTE.body), z, 0, held === r, powered, step))
          // Project the lamp and warning with the body, just ahead of the near gauntlet.
          on({ ...EFFECTS, z, depthZ: z - 16 }, () => drawRepulsorSignals(ctx, r, powered, paint, fade, lamp))
        }
        on(MATTER, () => drawImpactEffects(ctx, run, paint))
      })
      // Outdoor endings and bus steps retain their composited artwork.
      const drawPlayer = (actor: Player) => {
        paint(ctx, playerExposure, () => drawAthlete(ctx, actor, ink))
        if (playerExposure) paint(ctx, 1, () => drawAthleteLights(ctx, actor, ink), true, athleteLightBounds(actor))
      }
      on(ROBOT, () => {
        if (passage) {
          drawBody(run.entrance?.player ?? p, passage.pose, androidMaterials(ink), playerZ, playerExposure, false, undefined, passage)
        } else if (!run.started && run.entrance?.hatch) {
          const actor = run.entrance.player
          ctx.save(); clipAbove(ctx, run.entrance.hatch.ladder.top + FLOOR_SHAFT_DEPTH)
          drawBody(actor, presentedAthletePose(actor), androidMaterials(ink), playerZ, playerExposure, false)
          ctx.restore()
        } else if (run.exit?.hatch) {
          const ladder = level.climbables.ladders[run.exit.hatch.ladder]
          ctx.save(); clipBelow(ctx, ladder.top - HATCH_RISE)
          drawBody(p, presentedAthletePose(p), androidMaterials(ink), playerZ, playerExposure, false)
          ctx.restore()
        } else if (run.exit) {
          ctx.save()
          if (!boardingBus) ctx.globalAlpha = 1 - goalEase((run.exit.elapsed - .25) / .5)
          // Boarding, it steps up onto the bus's door step as it reaches the doorway (already in it, so it never stands raised in
          // play), before the body hides it.
          if (boardingBus) ctx.translate(0, -BUS_STEP_UP * (.5 + .5 * smooth(run.exit.elapsed / BUS_STEP_SECONDS)))
          // Aboard the bus it is the passenger seen through the rear window; the robot outside is drawn no more.
          if (!(boardingBus && run.busDeparture)) drawPlayer(p)
          ctx.restore()
        } else {
          on(MATTER, () => drawMovementEffects(ctx, p, paint, true))
          const glance = idleGlance(p, run.activeTime, robotsStir(run))
          const pose = presentedAthletePose(p)
          drawBody(p, glance?.face ? glancePose(pose, glance) : pose, androidMaterials(ink), playerZ, playerExposure, !!held)
        }
      })
      on(PLAY, () => {
        if (floorLadder) on(HATCH, () => paint(ctx, .65, () => drawShaftShade(ctx, level.entrance)))
        on(EFFECTS, () => drawSparkEffects(ctx, run, effect))
        on({ ...EFFECTS, depthZ: -16 }, () => drawGadgets(ctx, run, effect, playerExposure))
        // The robot boards through the side of the bus and is hidden inside it.
        if (level.goal?.kind === 'bus') {
          recorder.mesh('bus-shade'); recorder.mesh('bus')
          if (bus) on({ z: bus.z, share: 1, anySide: false, self: BUS_ID }, () => paint(ctx, .65, () => drawBusStanding(ctx, bus.x, bus.ground, bus.scale, bus.door,
            bus.cabin && run.busDeparture ? { actor: run.busDeparture.passenger, cabin: bus.cabin } : undefined)))
        }
        // Every pod's cover, glass and bezel, on the housing's front just behind the play plane: drawn after all that can
        // stand behind it (the robots asleep in it), since its glass writes depth over what it covers.
        on(BAY_COVER, () => {
          for (const r of run.robots) if (r.definition.kind === 'repulsor' && r.definition.chargingBay)
            drawChargingBayCover(ctx, r.definition, r.awakening?.elapsed ?? 0, paint, night, ROBOT_BAY_WIDTH_SCALE)
          if (level.entrance.kind === 'charging-bay') drawChargingBayCover(ctx, level.entrance, run.entrance?.elapsed, paint, night)
          for (const pod of level.vacantPods ?? []) drawChargingBayCover(ctx, pod, undefined, paint, night, pod.robot ? ROBOT_BAY_WIDTH_SCALE : 1)
        })
      })
      // Live fields' sheets and today's art at the cut, their near edge: translucent, so drawn after everything that can
      // stand in a field, and tested in depth, so the part of a sheet in front of a thing shows over it.
      recorder.mesh('sheets')
      on(FIELD, () => { for (const field of run.forceFields) {
        ctx.save(); beamClip(ctx, field.definition, 30)
        drawForceField(ctx, beamField(field.definition), field.active, run.activeTime, false, field.pending, paint); ctx.restore()
      } })
      // Water's front: today's tint, at the cut, over everything in the pool.
      on(WATER_FRONT, () => {
        for (const plate of run.water.plates) drawWaterRegion(ctx, plate, paint, waterSurface, run.waterSpaces.get(plate))
        if (waterSurface) drawWaterSurfaceDetails(ctx, waterSurface, paint)
      })
      // Splashes over the water's front: their near part stands in front of the cut's waterline.
      recorder.mesh('splash')
      const border = powerDownWarning(run)
      if (border) on(VIEW_EDGE, () => {
        const m = planeDevice(view, VIEW_EDGE.z)
        drawPowerDownBorder(ctx, { x: -m.e / m.a, y: -m.f / m.d, w: view.width / m.a, h: view.height / m.d }, border, paint)
      })
    })
    for (const reason of recorder.reasons) this.leftOut(reason)

    const recorded = performance.now()

    const builder = this.builder
    builder.reset(zoomStep(view.zoom), view, devices)
    builder.add(recorder.ops)
    builder.finish()
    if (builder.unsupported) this.leftOut(builder.unsupported)

    // Lamps reaching the view, with their structure shadows over the side view the planes show.
    const cut = planeBounds(view, CUT_Z), wall = planeBounds(view, WALL_Z), pad = 8
    const x0 = Math.min(cut.x, wall.x) - pad, y0 = Math.min(cut.y, wall.y) - pad
    // During a trigger pull the projected margin and the separation of the two
    // planes shrink by a few pixels. Keep the resting pixel extent and let the
    // spare pixels cover more world instead of reallocating the shadow targets.
    const sizing = { x: 0, y: 0, width: view.width, height: view.height, zoom: Math.max(view.zoom, restZoom) }
    const front = planeBounds(sizing, CUT_Z), back = planeBounds(sizing, WALL_Z)
    const scale = view.lightScale ?? lightFieldScale(view.width, view.height), maskZoom = view.zoom * scale
    const w = (Math.max(front.x + front.w, back.x + back.w) - Math.min(front.x, back.x) + 2 * pad) * sizing.zoom * scale
    const h = (Math.max(front.y + front.h, back.y + back.h) - Math.min(front.y, back.y) + 2 * pad) * sizing.zoom * scale
    const mask = { x: x0, y: y0, w: w / maskZoom, h: h / maskZoom, width: Math.ceil(w), height: Math.ceil(h), zoom: maskZoom }
    // What stands proud of the wall: pipes, loose panels, and a facility area's boards and placards.
    const fittings = [...this.wallFittings(level), ...plates.map(plate => rectFitting(plate, PLATE_DEPTH))]
    // Loose things shadow only the structure under them (section 6.2): their bodies, as strips, for the things that
    // stand where some light's rays reach the mask (strips3d.ts bodyMeets); the rest are not outlined at all.
    const viewBounds = { x: mask.x, y: mask.y, w: mask.w, h: mask.h }
    const reaching = [
      ...sources.filter(light => light.fade > 0 && lightReachesView(light, viewBounds)).map(light => lampRegion(light, mask)),
      ...night ? [] : [sunRegion(mask)],
    ]
    const bodies = looseBodies(run, passages, (bx0, by0, bx1, by1) => {
      const box: Body = { points: [[bx0, by0], [bx1, by0], [bx1, by1], [bx0, by1]], opacity: 1 }
      return reaching.some(region => bodyMeets(box, region))
    })
    // Which structure the kept shadow fields were built over, once a frame.
    const structureKey = structures.map(group => this.groupId(group)).join(',')
    // The beam is the field on the wall, the same wedge as the wall's light, and the glow sits at the lamps on it.
    const air = planeDevice(view, WALL_Z), glow = air
    const room = [0, 0, level.width, levelHeight(level)] as const
    // Where a lit surface can be seen: the room, as far as the view shows it at any depth drawn (the depth clip).
    const near = planeBounds(view, -DEPTH_RANGE), far = planeBounds(view, DEPTH_RANGE)
    const visible = [Math.max(room[0], Math.min(near.x, far.x)), Math.max(room[1], Math.min(near.y, far.y)),
      Math.min(room[2], Math.max(near.x + near.w, far.x + far.w)), Math.min(room[3], Math.max(near.y + near.h, far.y + far.h))] as const
    const { lamps, unmasked } = this.lamps(gl, mask, structures, structureKey, bodies, sources, fittings, visible, { ball: loose.widest, edgePixel: .5 / air.a })
    // By day: today's sun over the whole room, structure's shadows along it, the roof lights' shafts, and the strips.
    let daylight: Frame3DPlan['daylight']
    if (!night) {
      const key = `${level.width},${levelHeight(level)};${structureKey}`
      let kept = this.sunField
      const r = kept?.rect
      if (!kept || kept.key !== key || !r || mask.x < r.x || mask.y < r.y || mask.x + mask.w > r.x + r.w || mask.y + mask.h > r.y + r.h) {
        // In world units from the kept rectangle's corner (gl3d.ts places them).
        const margin = Math.max(mask.w, mask.h) * FIELD_MARGIN
        const rect = { x: mask.x - margin, y: mask.y - margin, w: mask.w + margin * 2, h: mask.h + margin * 2 }, world = { ...rect, zoom: 1 }
        const field = daylightField(structures, world, level.width, levelHeight(level))
        const slim = fittingShadows(fittings, () => [DAYLIGHT_DIRECTION.x, DAYLIGHT_DIRECTION.y], world, field.vertices)
        kept = this.sunField = { key, rect, field: { vertices: new Float32Array(field.vertices), origin: [rect.x, rect.y], batches: field.batches, fittings: slim } }
        this.totals.lampBuilds++
      }
      // Only what stands up-sun of the mask, within the strips' reach, can shade it.
      const region = sunRegion(mask)
      daylight = { ...kept.field, strips: strips(bodies.filter(body => bodyMeets(body, region)), sunAway, Math.hypot(mask.w, mask.h), mask) }
    } else this.sunField = undefined
    // Lighting regions: today's air field (Night and Day regions, and daylight through openings with the rock's shadows),
    // drawn over the mask's rectangle so every plane reads it by its side-view position.
    // Prefer a static field at resting scale. Changing or oversized rooms keep a margin around the current view.
    let region: Frame3DPlan['region']
    if (regionLit && !run.mechanisms.length) region = this.roomLight(run, restZoom * scale, gl.maxTextureSize)
    if (regionLit && !region) {
      let r = this.regionRect
      if (!r || r.zoom !== mask.zoom || mask.x < r.x || mask.y < r.y || mask.x + mask.w > r.x + r.w || mask.y + mask.h > r.y + r.h) {
        const margin = Math.max(mask.w, mask.h) * FIELD_MARGIN
        r = this.regionRect = { x: mask.x - margin, y: mask.y - margin, w: mask.w + margin * 2, h: mask.h + margin * 2, zoom: mask.zoom }
      }
      const width = Math.max(1, Math.ceil(r.w * r.zoom)), height = Math.max(1, Math.ceil(r.h * r.zoom))
      const fieldPixels = LIGHTING_PIXEL_BUDGET.ordinary * width * height / Math.max(1, mask.width * mask.height)
      const source = this.environment.render(run, { x: r.x, y: r.y, zoom: r.zoom, width, height }, false, fieldPixels, true).ambient.canvas
      region = { source, changed: this.environment.changed, revision: this.environment.revision, rect: [r.x, r.y, width / r.zoom, height / r.zoom] }
    } else this.regionRect = undefined
    const lampAmbient = night ? ambientExposure(lighting.ambient) : DAY_AMBIENT_EXPOSURE
    const v = vanishingPoint(view)
    const plan: Frame3DPlan = {
      passes: builder.passes, textures: builder.textures, vertices: builder.vertexView, planes, meshes,
      loose: loose.view, structure: this.structure.vertices, structureRevision: this.structure.revision,
      lamps, unmasked, mask, ambient: Math.round(lampAmbient * 255) / 255, lampAmbient, day: !night, beam: night ? beamHazeStrength(lighting.ambient) * BEAM_SHARE : 0,
      room, region, vanishing: v, rounding: offsets, air: { scale: air.a, e: air.e, f: air.f }, glow: { scale: glow.a, e: glow.e, f: glow.f }, daylight,
    }
    const built = performance.now()
    try { gl.render(plan, retained.scenes, view) } catch (error) { return this.failed(error) }
    this.failure = undefined
    const drawn = performance.now()
    this.declined = null; this.frames++
    this.totals.recordMs += recorded - started; this.totals.buildMs += built - recorded; this.totals.drawMs += drawn - built
    this.totals.lamps += lamps.length
    const stats: WorldFrameStats & { planes: number; renderer: '3d' } = {
      lights: lamps.length, edges: 0, bufferBytes: 0, backend: 'webgl', sources, ops: recorder.ops.length, hits: 0, misses: 0, ellipses: 0, sprites: 0,
      vertices: builder.vertexView.length, passes: builder.passes.length, recordMs: recorded - started, buildMs: built - recorded, drawMs: drawn - built,
      planes: planes.length, renderer: '3d',
    }
    return stats
  }

  /** A facility area's doors flat on the wall, its boards and placards as plates, and its door lettering on the wall. */
  private hubDoors(run: Run, ctx: CanvasRenderingContext2D, on: (spec: PlaneSpec, draw: () => void) => void, paint: WorldPaint,
    doors: readonly (NonNullable<JumpLevel['courseDoors']>[number] | NonNullable<JumpLevel['bulkheads']>[number])[], plates: { x: number; y: number; w: number; h: number }[]) {
    const level = run.level, hub = run.hub
    on(PLATE, () => {
      for (const board of level.evaluationBoards ?? []) {
        drawEvaluationBoard(ctx, board, hub?.placards.get(board.id) ?? [], paint)
        plates.push({ x: board.x, y: board.y, w: board.w, h: board.h })
      }
    })
    const chevrons = doorChevrons(run).walls
    doors.forEach(door => {
      const b = hubDoorBounds(door), open = !!hub?.open.has(door.id), bulkhead = 'to' in door
      // One drawing on the wall, so its parts are snapped together: the frame as one rectangle round the opening (both
      // centred on the opening, so the jambs come out equal at every camera position), a bulkhead's lintel striped,
      // then the dark opening, and over it the closed leaves and their seam or the open door's chevrons.
      const frame = bulkhead ? 7 : 3
      plates.push({ x: b.x - frame, y: b.y - frame, w: b.w + frame * 2, h: frame }, { x: b.x - frame, y: b.y, w: frame, h: b.h }, { x: b.x + b.w, y: b.y, w: frame, h: b.h })
      on(PLATE, () => {
        paint(ctx, 0, () => {
          // Laid out on whole art pixels from the snapped opening: the frame a whole number of them on every side.
          const grid = pixelGrid(ctx), [x, y, w, h] = snapRect(grid, b.x, b.y, b.w, b.h), f = snapLength(grid, frame)
          ctx.fillStyle = bulkhead ? '#5c6460' : '#9aa19c'; ctx.fillRect(x - f, y - f, w + f * 2, h + f)
          if (bulkhead) {
            const band = snapLength(grid, 4), step = snapLength(grid, 8)
            for (let sx = x - f, k = 0; sx < x + w + f - 1e-6; sx += step, k++) {
              ctx.fillStyle = k % 2 ? '#2f3431' : '#d9b545'; ctx.fillRect(sx, y - f, Math.min(step, x + w + f - sx), band)
            }
          }
          ctx.fillStyle = '#0b0d0c'; ctx.fillRect(x, y, w, h)
          if (!open) {
            const seam = snapLength(grid, 1)
            ctx.fillStyle = bulkhead ? '#424a46' : '#4a5450'; ctx.fillRect(x, y, w, h)
            ctx.fillStyle = '#00000030'; ctx.fillRect(snapRect(grid, b.x + b.w / 2 - .5, b.y, 1, b.h)[0], y, seam, h)
          }
        })
        const shown = open && chevrons.find(c => c.x === b.x && c.y === b.y && c.w === b.w && c.h === b.h)
        if (shown) { ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip(); paint(ctx, .65, () => drawDoorChevrons(ctx, shown, run.activeTime), true, shown); ctx.restore() }
      })
    })
    for (const door of level.courseDoors ?? []) if (door.dispatch) on(WALL, () => drawExitGate(ctx, door, !!hub?.open.has(door.id), paint))
    const screen = (door: NonNullable<JumpLevel['courseDoors']>[number]) => hub?.switched.has(door.id) && !hub.open.has(door.id) ? [] : hub?.placards.get(door.id) ?? []
    on(PLATE, () => {
      for (const door of level.courseDoors ?? []) if (!door.dispatch) {
        const placard = { id: door.id, ...placardBounds(door) }, lines = screen(door)
        drawPlacard(ctx, placard, lines, coursePassed(hub?.grades.get(door.course) ?? null), paint)
        const cabinet = placardCabinet(placard, lines.slice(0, 3))
        plates.push({ x: placard.x, y: placard.y, w: cabinet.w, h: cabinet.h })
      }
    })
    const sign = (door: { id: string }) => hub?.signs.get(door.id) ?? ''
    on(WALL_ART, () => drawDoorSigns(ctx, level, sign, true, paint))
  }

  /** Every lamp that lights the view, with its structure shadows in the mask's pixels. */
  /** The outlines of what stands proud of the course wall: its pipes and loose panels. */
  private wallFittings(level: JumpLevel) {
    if (this.fittings?.level !== level) this.fittings = { level, outlines: [...pipeFittings(level.pipes ?? []), ...this.panels.map(panelFitting)] }
    return this.fittings.outlines
  }
  private fittings?: { level: JumpLevel; outlines: readonly Fitting[] }

  /** Every lamp that lights the view, with today's field's shadows (over today's casters) and the wall fittings' slim ones. */
  /**
   * The lamps lighting the view and each one's field. A lamp's field is built in world units over the view and a
   * margin round it, and kept until the view leaves the margin, the lamp moves, or terrain or a mechanism changes (by
   * their groups' identity, which MechanismLighting keeps while they rest). Loose things' strips are drawn apart each
   * frame, so a robot walking under a lamp rebuilds nothing.
   */
  private lamps(gl: Gl3D, mask: Frame3DPlan['mask'], structures: readonly CasterGroup[], structureKey: string, bodies: readonly Body[], sources: readonly LightSource[], fittings: readonly Fitting[],
    visible: readonly [number, number, number, number], reads: { ball: number; edgePixel: number }) {
    const plans: LampPlan3D[] = [], unmasked: LampCone[] = [], casters = structures
    const bounds = { x: mask.x, y: mask.y, w: mask.w, h: mask.h }
    const seen = new Set<string>()
    for (const light of sources) {
      if (light.fade <= 0 || !lightReachesView(light, bounds) || sourceCovered(light, casters)) continue
      const angle = light.direction * Math.PI / 180
      const key = `${light.x},${light.y},${light.direction},${light.spread};${structureKey}`
      let kept = this.lampFields.get(light.id)
      const r = kept?.rect
      if (!kept || kept.key !== key || !r || mask.x < r.x || mask.y < r.y || mask.x + mask.w > r.x + r.w || mask.y + mask.h > r.y + r.h) {
        const margin = Math.max(mask.w, mask.h) * FIELD_MARGIN
        const rect = { x: mask.x - margin, y: mask.y - margin, w: mask.w + margin * 2, h: mask.h + margin * 2 }
        const world = { x: rect.x, y: rect.y, zoom: 1, width: rect.w, height: rect.h }
        const reach = Math.max(...[rect.x, rect.x + rect.w].flatMap(x => [rect.y, rect.y + rect.h].map(y => Math.hypot(x - light.x, y - light.y)))) + 1
        const vertices = [0, 0, rect.w, 0, rect.w, rect.h, 0, 0, rect.w, rect.h, 0, rect.h]
        const blockers: number[] = []
        const shadows = lampShadowGeometry(casters, light, world, reach, this.silhouettes, vertices, blockers)
        const away = (x: number, y: number) => { const dx = x - light.x, dy = y - light.y, l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l] as const }
        const slim = fittingShadows(fittings, away, { ...rect, zoom: 1 }, vertices)
        kept = { key, rect, field: { vertices: new Float32Array(vertices), origin: [rect.x, rect.y], batches: shadows.batches, fittings: slim }, blockers: new Float64Array(blockers) }
        this.lampFields.set(light.id, kept)
        this.totals.lampBuilds++
      }
      seen.add(light.id)
      // A lamp whose every ray into the view is stopped by rock first lights nothing that reads a mask: it is not
      // masked, and only matter in the air, lit in no shadow, takes its cone (gl3d.ts lampLight).
      const read = lampReads(light, mask, visible, reads.ball, reads.edgePixel)
      if (kept.blockers.length && regionDark(light.x, light.y, read, kept.blockers)) {
        this.totals.darkLamps++
        unmasked.push({ x: light.x, y: light.y, aimX: Math.cos(angle), aimY: Math.sin(angle), halfAngle: light.spread * Math.PI / 360, fade: light.fade })
        continue
      }
      // The strips change with the things that cast them, so are drawn each frame over the view alone, for the things
      // between the lamp and the mask (the hull of the two): only they can shade it.
      const region = lampRegion(light, mask)
      const corners = [mask.x, mask.x + mask.w].flatMap(x => [mask.y, mask.y + mask.h].map(y => Math.hypot(x - light.x, y - light.y)))
      const lx = light.x, ly = light.y, away = (x: number, y: number) => lampAway(lx, ly, x, y)
      plans.push({ x: light.x, y: light.y, aimX: Math.cos(angle), aimY: Math.sin(angle), halfAngle: light.spread * Math.PI / 360, fade: light.fade, ...kept.field,
        strips: strips(litBodies(light, bodies).filter(body => bodyMeets(body, region)), away, Math.max(...corners) + 1, mask, LONGEST_LAMP_SHADOW) })
    }
    for (const id of this.lampFields.keys()) if (!seen.has(id)) this.lampFields.delete(id)
    // Every source of a valid level lights the view (gl3d.ts MAX_SOURCES), unless this GPU cannot make the programs for
    // more than MAX_LAMPS. Then the nearest to the view's middle light it, whatever order the sources come in, and the
    // frame, still 3D, says once that the others are left out.
    const slots = gl.lampSlots(plans.length + unmasked.length)
    if (plans.length + unmasked.length > slots) {
      const cx = mask.x + mask.w / 2, cy = mask.y + mask.h / 2, far = (l: LampCone) => Math.hypot(l.x - cx, l.y - cy)
      const kept = new Set([...plans, ...unmasked].sort((a, b) => far(a) - far(b) || a.x - b.x || a.y - b.y || a.aimX - b.aimX || a.aimY - b.aimY).slice(0, slots))
      const said = `more than ${slots} light sources reach the view; the ${slots} nearest its middle light it, and the others are left out`
      if (!this.told.has(said)) { this.told.add(said); console.warn(`3D renderer: ${said}.`) }
      return { lamps: plans.filter(l => kept.has(l)), unmasked: unmasked.filter(l => kept.has(l)) }
    }
    return { lamps: plans, unmasked }
  }
  private groupIds = new WeakMap<CasterGroup, number>()
  private nextGroupId = 0
  private groupId(group: CasterGroup) {
    let id = this.groupIds.get(group)
    if (id === undefined) { id = ++this.nextGroupId; this.groupIds.set(group, id) }
    return id
  }

  /** Scrolling a static room used to repaint and upload a viewport plus margins
   * every quarter screen. Keep its light at resting resolution through camera
   * movement and survey zoom. Larger rooms still use the moving window. */
  private roomLight(run: Run, zoom: number, limit: number) {
    if (this.staticRegion?.zoom === zoom) return this.staticRegion
    const border = 2
    const width = Math.ceil(run.level.width * zoom) + 2 * border
    const height = Math.ceil(levelHeight(run.level) * zoom) + 2 * border
    if (width > limit || height > limit || width * height > 6 * 1024 * 1024) return
    const field: StaticRegion & { zoom: number } = {
      revision: Symbol(), zoom, width, height, rect: [-border / zoom, -border / zoom, width / zoom, height / zoom],
      tiles(upload) {
        // Tile origins lie on the same texel grid. The existing field painter
        // includes its own gutter for daylight, shadows and filtering.
        const light = new EnvironmentLighting()
        const tile = 1024
        try {
          for (let y = 0; y < height; y += tile) for (let x = 0; x < width; x += tile) {
            const view = { x: (x - border) / zoom, y: (y - border) / zoom, zoom,
              width: Math.min(width - x, tile), height: Math.min(height - y, tile) }
            upload(x, y, light.render(run, view, false, undefined, true).ambient.canvas)
          }
        } finally { light.release() }
      },
    }
    return this.staticRegion = field
  }

  private build(level: JumpLevel, run: Run, zoom: number) {
    this.staticRegion = undefined
    this.regionRect = undefined
    this.environment.release()
    if (this.retained) for (const scene of this.retained.scenes.values()) this.gl?.forget(scene)
    const { scenes, unsupported } = retainedScenes(level, run, zoom)
    for (const reason of unsupported) this.leftOut(reason)
    this.panels = hangingPanels(level, levelHeight(level), nightModeEnabled(level.lighting))
    this.retained = { level, zoom, scenes, failed: null }
    // A level that can light a view with more sources than the ordinary programs hold has the others made as it starts.
    if (levelLightCount(level) > MAX_LAMPS) this.gl?.prepareSources()
  }

  dispose() {
    this.listening.abort()
    this.staticRegion = undefined
    this.environment.release()
    this.gl?.dispose(); this.gl = null; this.retained = undefined; this.builder.cache?.clear(); this.builder.sprites?.clear()
  }
}

/**
 * The level's kept scenes, recorded once for the level and the camera's resting zoom and replayed every frame: the
 * back wall's art, the terrain's fronts at the cut, and the ground cover's further rows. `unsupported`: art that could
 * not be recorded, left out of them.
 */
export function retainedScenes(level: JumpLevel, run: Run, zoom: number) {
  const unsupported: string[] = []
  const MARGIN = 10000
  // Each retained plane is recorded at its own scale, so its pixel snapping holds where it is drawn.
  const wallZoom = zoom * planeScale(WALL_Z), cutZoom = zoom * planeScale(CUT_Z)
  const backdrop = new GlRecorder(wallZoom)
  // The wall carries its panel joints, finishes and stains, but not today's 20 unit hairline grid. Its pipes are tubes
  // standing off it (pipes3d.ts); their rust stays on it.
  const wall = backdrop.asContext()
  // Loose panels leave on it only what is behind them; the panels hang off it as plates (props3d.ts).
  // Charging bays leave only their cradles on it; their housings stand out from it (bays3d.ts).
  const bays = chargingBays(level)
  const bayless = { ...level, entrance: level.entrance.kind === 'charging-bay' ? { ...level.entrance, kind: undefined } : level.entrance,
    robots: level.robots?.map(robot => robot.kind === 'repulsor' ? { ...robot, chargingBay: undefined } : robot), vacantPods: [] }
  // A landscape's sky is drawn each frame, for the view (render()); the kept wall holds only its cave and buildings.
  // Outdoors, a level that ends at its right (the bus's road away, walking off) has no dark mass past that edge: the
  // backdrop takes the level as going on there, so the sky shows through.
  const openRight = level.environment?.kind === 'landscape' && (level.goal?.kind === 'bus' || level.goal?.kind === 'walk-off')
  drawLevelBackdrop(wall, { ...bayless, pipes: [], loosePanels: [], ...(openRight ? { width: level.width + MARGIN } : {}) } as JumpLevel, { x: -MARGIN, y: -MARGIN, w: level.width + MARGIN * 2, h: levelHeight(level) + MARGIN * 2 }, wallZoom, false, level.environment?.kind !== 'landscape', false)
  drawWallPipeRust(wall, level.pipes ?? [], wallWear(level))
  drawLoosePanels(wall, level, levelHeight(level), nightModeEnabled(level.lighting), wallZoom, false, 'wall')
  for (const bay of bays) drawChargingCradle(wall, bay.at, bay.widthScale)
  const ground = new GlRecorder(cutZoom)
  // Today's wear on the fronts (cracks, rust, knots, soil patches, chips); the faces through the room stand in for its bevels.
  drawTerrain(ground.asContext(), run.terrain, level.platforms, level, 'wear')
  // Art that cannot be recorded is left out of the kept scenes too, not a reason to hand the level to today's renderer:
  // the recorders keep everything else (webgl/recorder.ts).
  unsupported.push(...backdrop.reasons, ...ground.reasons)
  const scenes = new Map<string, Scene>()
  scenes.set('backdrop', buildScene(backdrop.ops, wallZoom)); scenes.set('terrain', buildScene(ground.ops, cutZoom))
  // Ground cover's further rows (COVER_ROWS), each kept at its own plane's scale; row 0 is in the fronts' art.
  COVER_ROWS.forEach(({ z }, i) => {
    if (!groundCoverRoots(level, i + 1).length) return
    const rowZoom = zoom * planeScale(z), cover = new GlRecorder(rowZoom)
    drawTerrainGroundCover(cover.asContext(), level, i + 1)
    unsupported.push(...cover.reasons)
    scenes.set(`cover${i}`, buildScene(cover.ops, rowZoom))
  })
  return { scenes, unsupported }
}
