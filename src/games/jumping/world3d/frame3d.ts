/**
 * The 3D renderer's world frame (docs/jumping-3d-renderer.md): a level drawn as a thin slice of a building, seen by
 * one perspective camera, lit by the side view's light. Play, the camera and every drawing stay as they are; what changes is
 * where each drawing lies in the room and what the structure is.
 *
 * - The back wall's art lies on the wall plane; signs, boards and placards on plates 3 units proud of it; doors are
 *   recesses cut into it, their leaves and dark inside set back.
 * - Structure is solid: its faces through the room are a mesh (structure.ts), its fronts the terrain's own art on
 *   the cut plane.
 * - Lamp shades hang on arms from the wall, as meshes.
 * - The robot's drawing stands on its own plane, the play plane until it climbs a ladder (just in front of it) or
 *   goes through a door (back into the opening).
 * - Light is today's light field, read at each surface's own x and y (gl3d.ts); a thing's shadow runs through the
 *   room's whole depth, as the side view casts it.
 *
 * A frame it cannot draw yet (the studio, a landscape, regional lighting) it leaves whole to today's renderer and
 * says why, once, in the console.
 */
import { drawLevelBackdrop, drawTerrain, drawAthlete, drawLadders, drawRopes, drawMovementEffects } from '../render.ts'
import { drawWallWiring } from '../wallWiring.ts'
import { drawWallTexts } from '../wallText.ts'
import { wallWear } from '../wallWear.ts'
import { wallLettering } from '../wallDoor.ts'
import { hasRegionLighting } from '../environment.ts'
import { EnvironmentLighting } from '../environmentLighting.ts'
import { DAY_AMBIENT_EXPOSURE, DAYLIGHT_DIRECTION } from '../daylight.ts'
import { ambientExposure, nightModeEnabled } from '../ambientLight.ts'
import { beamHazeStrength } from '../lightFixture.ts'
import { lightReachesView, sourceCovered, dynamicCasters } from '../lightingModel.ts'
import type { CasterGroup, LightSource, LightingDefinition } from '../lightingModel.ts'
import { lampShadowGeometry } from '../lightingGpuShadows.ts'
import { triangulateCaster } from '../lightingGpuGeometry.ts'
import { polygonPoints } from '../geometry.ts'
import type { Silhouettes } from '../lightingGpuShadows.ts'
import { NIGHT_PLAYER_COLOR, athleteLightBounds, drawAthleteLights } from '../athleteDraw.ts'
import { levelHeight } from '../level.ts'
import type { JumpLevel } from '../level.ts'
import type { Run } from '../challenge.ts'
import type { Exposure, WorldPaint } from '../worldPaint.ts'
import { ambientPaint } from '../worldPaint.ts'
import { withAthletePose, awakeningPose, presentedAthletePose } from '../athletePose.ts'
import { reportWall } from '../debugFrames.ts'
import { lightFieldScale } from '../lightingBudget.ts'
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
import { doorChevrons, drawGoal, drawGoalDoor, drawMechanism, drawProp, drawRobot, drawRobotPortal, clipAbove, clipBelow } from '../challengeRender.ts'
import { mechanismCornerRadii } from '../mechanismAppearance.ts'
import { pressurePlatePosition } from '../pressurePlateMount.ts'
import { drawFloatSwitchArm } from '../floatSwitch.ts'
import { ceilingHatchOpening, floorHatchOpening, HATCH_WIDTH } from '../hatch.ts'
import { GOAL_OPEN_SECONDS, ENTRANCE_WALK_SECONDS, ROBOT_BAY_WIDTH_SCALE, awakeningProgress, chargingBayOpening, doorwayEntrance, drawChargingBayCover,
  drawDoorChevrons, drawDoorway, entranceDoor, entranceOpening, entranceVisibility, goalDoor, goalEase } from '../goal.ts'
import { drawImpactEffects, drawSparkEffects, drawSplashes } from '../impactRender.ts'
import { drawGadgets } from '../gadgetRender.ts'
import { glancePose, idleGlance, robotsStir } from '../idleGlance.ts'
import { bulkheadSign, courseDoorSign, coursePassed, hubDoorBounds, placardBounds } from '../hub.ts'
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
import { CUT_Z, LAMP_Z, WALL_Z, planeBounds, planeDevice, planeScale, rounding, vanishingPoint } from './space.ts'
import type { View3D } from './space.ts'
import { sampleWaterSurface, WATER_STEP } from '../waterSurface.ts'
import { drawWallPipeRust } from '../wallPipes.ts'
import { pipeFittings, pipeSolids } from './pipes3d.ts'
import { BAY_FRONT_Z, bayHousing } from './bays3d.ts'
import { drawChargingCradle } from '../goal.ts'
import { drawLoosePanels, hangingPanels } from '../wallLoosePanels.ts'
import { Gl3D, MAX_LAMPS } from './gl3d.ts'
import type { FieldPlan, Frame3DPlan, LampPlan3D, MeshPlan, PlanePlan } from './gl3d.ts'
import { daylightField, fittingShadows, rectFitting } from './fields3d.ts'
import type { Fitting } from './fields3d.ts'
import { MeshBuilder } from './meshes.ts'
import type { MeshRange } from './meshes.ts'
import { buildStructure, deckJoints } from './structure.ts'
import { ballSolid, crateSolid, drawCrateFront, panelFitting, panelSolid, propDepth } from './props3d.ts'
import { faceValues } from './palette3d.ts'

/** How much of a lamp the back wall and the art on it take: it is lit at a glancing angle and stays the quiet ground. */
export const WALL_SHARE = .17
/** The beam's strength against today's: on the cool night wall today's beam lifted the long shafts to an olive grey. */
export const BEAM_SHARE = .4
/** How deep a doorway's recess is, and where its leaves stand in it. */
export const RECESS_DEPTH = 10
const LEAF_Z = WALL_Z + 4
/** Where a robot climbing a ladder stands: just in front of the ladder, which stands just in front of the cut. */
export const LADDER_Z = CUT_Z - 1
export const CLIMBER_Z = CUT_Z - 3
/** Where a robot going through a door ends: in the opening, between its leaves and its back. */
const DOORWAY_Z = WALL_Z + 6
/** How thin a plate fixed to the wall is: signs, boards and placards. */
export const PLATE_DEPTH = 3

/** Identities in the loose maps: a receiver never shadows itself. */
/** A floor pressure plate's pad reaches this far either side of the play plane (its base 3 further). */
const PAD_HALF_DEPTH = 21
/** Water's top seen across the room: pale, as still water is at a glancing look. */
const WATER_TOP = '#c9e2ec'
const slabFaces = (body: string) => { const v = faceValues(body); return { front: v.body, top: v.top, end: v.end, under: v.under } }
type Rect = readonly [number, number, number, number]
/** A plate's base and its pad or emitter, side-view rectangles, on the face it is mounted on. */
function mountedPlate(side: 'floor' | 'ceiling' | 'right' | 'left', x: number, y: number, length: number, inset: number, gap: number): { base: Rect; pad: Rect } {
  switch (side) {
    case 'floor': return { base: [x - inset, y - 3, length + inset * 2, 3], pad: [x, y - 4 - 3 - gap, length, 3] }
    case 'ceiling': return { base: [x - inset, y, length + inset * 2, 3], pad: [x, y + 4 + gap, length, 3] }
    case 'right': return { base: [x, y - inset, 3, length + inset * 2], pad: [x + 4 + gap, y, 3, length] }
    case 'left': return { base: [x - 3, y - inset, 3, length + inset * 2], pad: [x - 7 - gap, y, 3, length] }
  }
}
/** A live field's sheet: its core ink, translucent (forceFieldRender.ts). */
const FIELD_SHEET = { player: 'rgba(38,125,167,.42)', objects: 'rgba(182,63,72,.42)' }
/**
 * A loose caster group with every outline the shadow mask can fill: a figure's limb in some poses (climbing out of
 * Ascent II's hatch) winds the other way, which today's triangulation refuses (today's game, casting structure only,
 * never meets it). Such an outline is turned round; one that still cannot be filled is left out.
 */
/** A floor hatch's half depth through the room, a little more than the robot's. */
const HATCH_HALF_DEPTH = 20
/** How far past the view a lamp's kept field reaches, as a share of the view's larger side. */
const FIELD_MARGIN = .25
/** The outlines of the loose things a lamp can reach, as a key: it changes when one of them moves, turns or changes pose. */
function casterKey(light: LightSource, loose: readonly CasterGroup[]) {
  let key = ''
  for (const group of loose) for (const shape of group) {
    if (!lightReachesView(light, shape)) continue
    key += `${shape.x.toFixed(2)},${shape.y.toFixed(2)},${shape.w.toFixed(2)},${shape.h.toFixed(2)},${group.opacity ?? 1}`
    if (shape.polygon) for (const [x, y] of shape.polygon) key += `,${x.toFixed(2)},${y.toFixed(2)}`
    key += ';'
  }
  return key
}
function drawableCasters(group: CasterGroup): CasterGroup {
  let changed = false
  const shapes = group.flatMap(shape => {
    if (!shape.polygon) return [shape]
    const points = polygonPoints(shape)
    try { triangulateCaster(points); return [shape] } catch { changed = true }
    const turned = { ...shape, polygon: [...shape.polygon].reverse() }
    try { triangulateCaster(polygonPoints(turned)); return [turned] } catch { return [] }
  })
  return changed ? Object.assign(shapes, { opacity: group.opacity, player: group.player }) as CasterGroup : group
}
const PLAYER_ID = 1, LAMP_ID = 20, PLATE_ID = 40, MECHANISM_ID = 50, PIPE_ID = 70, PANEL_ID = 80, BAY_ID = 90, PROP_ID = 100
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
interface PlaneSpec { z: number; depthZ?: number; share: number; anySide: boolean; self: number }
const WALL: PlaneSpec = { z: WALL_Z, share: WALL_SHARE, anySide: false, self: 0 }
const PLATE: PlaneSpec = { z: WALL_Z - PLATE_DEPTH, share: WALL_SHARE, anySide: false, self: PLATE_ID }
/** Art on the wall (lettering, graffiti, indicator lights, gauges) takes all of a lamp, as today's lighting brings it to its own colours. */
const WALL_ART: PlaneSpec = { z: WALL_Z, share: 1, anySide: false, self: 0 }
const LEAF: PlaneSpec = { z: LEAF_Z, share: WALL_SHARE, anySide: false, self: 0 }
const RECESS: PlaneSpec = { z: WALL_Z + RECESS_DEPTH - .05, share: WALL_SHARE, anySide: false, self: 0 }
/**
 * Structure's fronts at the cut take no lamp: today's terrain stays dark in a lamp's light, and a deck reads as a dark
 * front under a lit top. By day the roof lights' shafts leave them in shade too: they are the section's cut, and a
 * shaft across one read as a warm patch on the grey.
 */
const CUT: PlaneSpec = { z: CUT_Z, share: 0, anySide: false, self: 0 }
/** Water's front at the cut takes the lamps, as today's water tint does: on the cut's share it read a dull grey at night. */
const WATER_FRONT: PlaneSpec = { z: CUT_Z, share: 1, anySide: false, self: 0 }
const PLAY: PlaneSpec = { z: 0, share: 1, anySide: true, self: 0 }
const LADDER: PlaneSpec = { z: LADDER_Z, share: 1, anySide: true, self: 0 }

export class World3DFrame {
  private gl: Gl3D | null
  private builder = new SceneBuilder(new ShapeCache(), new SpriteCache())
  private retained?: { level: JumpLevel; zoom: number; scenes: Map<string, Scene>; failed: string | null }
  private structure?: { level: JumpLevel; night: boolean; vertices: Float32Array; count: number; authored: number; revision: number }
  private revision = 0
  private loose = new MeshBuilder()
  private silhouettes: Silhouettes = new WeakMap()
  /** Each lamp's kept field (lamps()). */
  private lampFields = new Map<string, { key: string; rect: { x: number; y: number; w: number; h: number }; field: FieldPlan }>()
  /** Where the robot stands in the room's depth, eased between the play plane and a ladder. */
  private playerZ = 0
  private environment = new EnvironmentLighting()
  private panels: ReturnType<typeof hangingPanels> = []
  private told = new Set<string>()
  declined: string | null = null
  frames = 0
  /** For probes: the last view drawn, and where the robot stood in it. */
  lastView?: { view: View3D; player: { x: number; y: number } }
  readonly totals = { recordMs: 0, buildMs: 0, drawMs: 0, lampBuilds: 0 }

  constructor(canvas: HTMLCanvasElement | OffscreenCanvas, allowSoftware = false) {
    this.gl = Gl3D.create(canvas, allowSoftware)
  }
  get available() { return !!this.gl && !this.gl.lost }

  private decline(reason: string) {
    this.declined = reason
    if (!this.told.has(reason)) { this.told.add(reason); console.info(`3D renderer: today's renderer draws this frame (${reason}).`) }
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
    const level = run.level, environment = level.environment
    const night = nightModeEnabled(lighting)
    if (environment?.kind === 'landscape') return this.decline('landscapes come later')
    if (level.goal?.kind === 'bus') return this.decline('the bus comes later')

    const restZoom = view.restZoom ?? this.retained?.zoom ?? view.zoom
    if (!this.retained || this.retained.level !== level || this.retained.zoom !== restZoom) this.build(level, run, restZoom)
    const retained = this.retained!
    if (retained.failed) return this.decline(retained.failed)
    if (this.structure?.level !== level || this.structure.night !== night) {
      const { vertices, authoredCount } = buildStructure(level, !night)
      this.structure = { level, night, vertices, count: vertices.length / 10, authored: authoredCount, revision: ++this.revision }
    }

    const started = performance.now()
    if (gl.canvas.width !== view.width || gl.canvas.height !== view.height) { gl.canvas.width = view.width; gl.canvas.height = view.height }

    // Planes, each with its own transform to the screen.
    const planes: PlanePlan[] = [], devices: Matrix[] = []
    const planeIndex = new Map<string, number>()
    const recorder = new GlRecorder(view.zoom, { ...view })
    const ctx = recorder.asContext()
    const planeOf = (spec: PlaneSpec) => {
      const key = `${spec.z}:${spec.depthZ ?? spec.z}:${spec.share}:${spec.anySide}:${spec.self}`
      let index = planeIndex.get(key)
      if (index === undefined) {
        const device = planeDevice(view, spec.z)
        index = planes.length; planeIndex.set(key, index)
        planes.push({ scale: device.a, e: device.e, f: device.f, z: spec.z, depthZ: spec.depthZ ?? spec.z, share: spec.share, anySide: spec.anySide, self: spec.self })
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
    // In a level with lighting regions the robot takes the daylight's materials where it stands in a Day region, as today.
    const regionLit = night && hasRegionLighting(level.environment)
    if (!regionLit) this.environment.release()
    const ink = night ? regionLit ? this.environment.playerMaterials(run) : NIGHT_PLAYER_COLOR : level.lighting ? '#303c36' : '#686b6e', playerExposure: Exposure = night ? .65 : 0

    // The robot's depth: just in front of a ladder it climbs, back in a doorway it goes through, else the play plane.
    const p = run.player
    const onLadder = !!(p.climbing && !p.climbing.rope) || !!p.mantle?.ladder
    this.playerZ += ((onLadder ? CLIMBER_Z : 0) - this.playerZ) * (1 - Math.exp(-Math.max(0, dt) / .08))
    let playerZ = this.playerZ
    if (run.exit && !run.exit.hatch) playerZ = DOORWAY_Z * goalEase(run.exit.elapsed / .5)
    else if (!run.started && run.entrance && doorwayEntrance(level.entrance) && !run.entrance.kind) playerZ = DOORWAY_Z * (1 - goalEase(run.entrance.elapsed / ENTRANCE_WALK_SECONDS))
    const ROBOT: PlaneSpec = { z: playerZ, share: 1, anySide: true, self: PLAYER_ID }

    // Loose solids: lamp shades and door recesses, drawn; then what only casts shadows.
    const loose = this.loose
    loose.reset()
    const meshes = new Map<string, MeshPlan>()
    meshes.set('structure', { buffer: 'structure', range: { first: 0, count: this.structure.count } })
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
    meshes.set('water', { buffer: 'loose', range: loose.range(waterStart) })
    // A live force field: a sheet through the room's depth along its band's middle, in its ink, lit by itself. It casts nothing.
    const sheetsStart = loose.start()
    for (const field of run.forceFields) if (field.active) {
      const f = field.definition, ink = f.mode === 'objects' ? FIELD_SHEET.objects : FIELD_SHEET.player
      if (f.orientation === 'horizontal') {
        const y = f.y + 6
        loose.quad([f.x + 7, y, CUT_Z], [f.x + f.w - 7, y, CUT_Z], [f.x + f.w - 7, y, WALL_Z], [f.x + 7, y, WALL_Z], [0, -1, 0], ink, 0, 1)
      } else {
        const x = f.x + f.w - 6
        loose.quad([x, f.y + 7, CUT_Z], [x, f.y + f.h - 7, CUT_Z], [x, f.y + f.h - 7, WALL_Z], [x, f.y + 7, WALL_Z], [-1, 0, 0], ink, 0, 1)
      }
    }
    meshes.set('sheets', { buffer: 'loose', range: loose.range(sheetsStart), glass: true })
    // Pipes and loose panels: tubes and plates just off the wall, with slim shadows on it (fields3d.ts).
    const pipesStart = loose.start()
    pipeSolids(loose, level.pipes ?? [], PIPE_ID)
    meshes.set('pipes', { buffer: 'loose', range: loose.range(pipesStart) })
    // A loose panel's face is the wall's paint: it takes the wall's share of a lamp, by the wedge.
    const panelsStart = loose.start()
    for (const [i, panel] of this.panels.entries()) panelSolid(loose, panel, PANEL_ID + i % 10)
    meshes.set('panels', { buffer: 'loose', range: loose.range(panelsStart), share: WALL_SHARE, wedge: true })
    const lampsStart = loose.start()
    for (const [i, light] of sources.entries()) if (light.robot === undefined) lampFixture(loose, light, LAMP_ID + (i % 20))
    meshes.set('lamps', { buffer: 'loose', range: loose.range(lampsStart) })
    // Crates and balls.
    const propsStart = loose.start()
    for (const [i, prop] of run.props.entries()) {
      if (prop.gadget) continue
      if (prop.kind === 'box') crateSolid(loose, prop, propId(i))
      else ballSolid(loose, prop, propId(i))
    }
    // Crates and balls take all of a lamp, as today's props do: at half they read a shade darker than today's at night.
    meshes.set('props', { buffer: 'loose', range: loose.range(propsStart), share: 1 })
    const baysStart = loose.start()
    for (const bay of chargingBays(level)) bayHousing(loose, bay.at, bay.widthScale, BAY_ID)
    meshes.set('bays', { buffer: 'loose', range: loose.range(baysStart) })
    // Gates and lifts: prisms through the room's whole depth, moving with the mechanism; a gate closes the corridor.
    const mechanismsStart = loose.start()
    for (const [i, m] of run.mechanisms.entries())
      loose.box(m.x, m.y, CUT_Z, m.x + m.definition.w, m.y + m.definition.h, WALL_Z, slabFaces(m.definition.kind === 'gate' ? '#8f9e98' : '#b3a28d'), MECHANISM_ID + (i % 50))
    meshes.set('mechanisms', { buffer: 'loose', range: loose.range(mechanismsStart) })
    // Pressure and gravity plates: today's base and pad (or emitter) as slabs on the floor, ceiling or wall face they
    // are mounted on, across the middle of its depth; a pressure plate's pad sinks toward the face when pressed. At
    // night the pad and a live emitter keep the 0.65 floor the wall lights have, so they read amber, green or violet.
    const padsStart = loose.start()
    const slab = ([x, y, w, h]: Rect, half: number, color: string, floor = 0) =>
      loose.box(x, y, -half, x + w, y + h, half, slabFaces(color), PLATE_ID, floor)
    for (const [i, plate] of level.triggers.entries()) {
      if (plate.mode === 'coins') continue
      const { x, y } = pressurePlatePosition(plate, run.mechanisms), state = run.triggers[i]
      const side = plate.facing ?? (plate.ceiling ? 'ceiling' : 'floor')
      const { base, pad } = mountedPlate(side, x, y, plate.w, 3, -state.depression * 4)
      slab(base, PAD_HALF_DEPTH + 3, '#738575')
      slab(pad, PAD_HALF_DEPTH, state.active ? '#9bb878' : '#c4a66b', night ? .65 : 0)
    }
    for (const plate of level.gravityPlates ?? []) {
      if (plate.effect === 'water') continue
      const active = !run.gadgets.disabled.has(plate) && gravityPlateActive(plate, run.switchStates, !powerOut(run))
      const mount = plate.facing === 'left' ? mountedPlate('left', plate.x + plate.w, plate.y + 3, plate.h - 6, -3, 0)
        : plate.facing ? mountedPlate('right', plate.x, plate.y + 3, plate.h - 6, -3, 0)
        : mountedPlate(plate.ceiling ? 'ceiling' : 'floor', plate.x + 3, plate.ceiling ? plate.y : plate.y + plate.h, plate.w - 6, -3, 0)
      slab(mount.base, PAD_HALF_DEPTH + 3, '#738575')
      slab(mount.pad, PAD_HALF_DEPTH, active ? '#bda0e5' : '#958b9f', active && night ? .65 : 0)
    }
    // A floor hatch lies in the floor's top: its lid, slid aside as it opens over the dark shaft. Drawn as today's on the
    // play plane, the floor's front at the cut hid it.
    if (level.entrance.kind === 'hatch') {
      const { x, y } = level.entrance, left = x - HATCH_WIDTH / 2
      const opening = run.entrance?.hatch ? floorHatchOpening(run.entrance.elapsed, run.entrance.hatch.climbSeconds) : 0
      const covered = HATCH_WIDTH * (1 - opening)
      if (covered > 0) loose.box(left, y - .1, -HATCH_HALF_DEPTH, left + covered, y + 5, HATCH_HALF_DEPTH, slabFaces('#5f6b68'), PLATE_ID)
      if (covered < HATCH_WIDTH) loose.box(left + covered, y - .1, -HATCH_HALF_DEPTH, left + HATCH_WIDTH, y + 12, HATCH_HALF_DEPTH, slabFaces('#101614'), PLATE_ID)
    }
    meshes.set('pads', { buffer: 'loose', range: loose.range(padsStart) })
    // Force fields' emitters: rails through the room's depth at each end of the field.
    const railsStart = loose.start()
    for (const { definition: f } of run.forceFields) {
      const horizontal = f.orientation === 'horizontal'
      const ends: Rect[] = horizontal ? [[f.x, f.y, 8, 12], [f.x + f.w - 8, f.y, 8, 12]] : [[f.x + f.w - 12, f.y, 12, 8], [f.x + f.w - 12, f.y + f.h - 8, 12, 8]]
      for (const [x, y, w, h] of ends) loose.box(x, y, CUT_Z, x + w, y + h, WALL_Z, slabFaces('#526571'), MECHANISM_ID, night ? .65 : 0)
    }
    meshes.set('rails', { buffer: 'loose', range: loose.range(railsStart) })
    // Recesses are drawn, not cast: they are behind the wall.
    const doors = [...level.courseDoors ?? [], ...level.bulkheads ?? []].filter(door => !('dispatch' in door && door.dispatch))
    const recesses: MeshRange[] = []
    const recessStart = loose.start()
    for (const door of doors) { const first = loose.start(); doorRecess(loose, hubDoorBounds(door), 'to' in door); recesses.push(loose.range(first)) }
    const afterRecesses = loose.start()
    recesses.forEach((range, i) => meshes.set(`recess:${i}`, { buffer: 'loose', range, depthAlways: true }))

    // The frame's art, in today's order, each drawing on its plane.
    const plates: { x: number; y: number; w: number; h: number }[] = []
    withAthletePose(run.player, () => {
      on(WALL, () => {
        reportWall(recorder.canvas as HTMLCanvasElement, () => recorder.getTransform())
        paint(ctx, 0, () => recorder.scene('backdrop'))
        recorder.mesh('pipes'); recorder.mesh('panels'); recorder.mesh('bays')
        if (night) recorder.effect('beam')
        drawWallWiring(ctx, level, run, paint, night)
        on(WALL_ART, () => {
          if (!regionLit) drawWallTexts(ctx, wallLettering(level), night, paint, wallWear(level))
          // Each lettering takes its night or day ink from the region it is in, as today.
          else for (const text of wallLettering(level))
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
      this.hubDoors(run, ctx, recorder, on, paint, doors, plates)
      on(PLATE, () => {
        const clockFinished = run.exit !== null, clockStopped = !clockFinished && run.timeStopRemaining > 0
        const clockFast = !clockFinished && !clockStopped && run.timeFastRemaining > 0
        const clockStatus = clockFinished ? 'finished' : clockStopped ? 'pause' : clockFast ? 'fast' : undefined
        const clock = level.timing === 'untimed' || !level.times ? undefined : gradeClock({ times: level.times }, run.elapsed, run.failed)
        const warning = powerDownFlash(powerDownWarning(run))
        const shown = !clock ? 0 : run.failed ? gradeTimes({ times: level.times! }).d : run.elapsed
        for (const timer of level.timers ?? []) drawWallTimer(ctx, timer, shown, clockStatus, paint, clock?.grade, warning)
        for (const [i, trigger] of level.triggers.entries()) if (trigger.mode === 'coins') drawCoinSwitch(ctx, trigger, run.coinsCollected, run.triggers[i].active, paint, run.failed)
      })
      on(PLAY, () => paint(ctx, 0, () => { for (const pickup of run.pickups) drawPickup(ctx, pickup, run.pickupTime) }))
      // The glow sits over the wall's artwork; the shades it comes from hang in front of it.
      if (night) on(WALL, () => recorder.effect('glow'))
      recorder.mesh('lamps')

      // Structure: its faces through the room, then its fronts at the cut.
      paint(ctx, 0, () => {
        recorder.mesh('structure')
        on(CUT, () => recorder.scene('terrain'))
      }, false)
      // Gates and lifts: their faces through the room, then today's art on their fronts at the cut.
      recorder.mesh('mechanisms')
      on(CUT, () => paint(ctx, 0, () => {
        const corners = mechanismCornerRadii(run)
        for (const [i, m] of run.mechanisms.entries()) drawMechanism(ctx, m, corners[i])
      }, false))
      recorder.mesh('pads')
      // Force fields: the emitter rails through the room, then today's art at the cut, the sheet's near edge.
      recorder.mesh('rails')
      on(CUT, () => { for (const field of run.forceFields) drawForceField(ctx, field.definition, field.active, run.activeTime, false, field.pending, paint) })
      on(PLAY, () => {
        if (level.goal && level.goal.kind !== 'bus') drawGoal(ctx, level.goal, run.goalLit, paint)
        for (const state of run.floatSwitches) drawFloatSwitchArm(ctx, state, paint)
      })
      const hatch = run.exit?.hatch
      on(LADDER, () => paint(ctx, 0, () => drawLadders(ctx, level.climbables, index => hatch?.ladder === index ? ceilingHatchOpening(run.exit!.elapsed) : 0)))
      on(PLAY, () => {
        paint(ctx, 0, () => {
          for (const b of run.props) if (b.gadget) drawProp(ctx, b)
          drawRopes(ctx, p, level.climbables)
        })
        // Crates and balls as solids; a crate's front art on its own plane, at its front.
        recorder.mesh('props')
        for (const [i, b] of run.props.entries()) if (!b.gadget && b.kind === 'box')
          on({ z: propDepth(b).front, share: 1, anySide: false, self: propId(i) }, () => paint(ctx, 0, () => drawCrateFront(ctx, b)))
        recorder.mesh('water')
        for (const [i, r] of run.robots.entries()) drawRobot(ctx, r, run.activeTime, r.seesPlayer, !powerOut(run) && !r.deactivated && !run.gadgets.disabled.has(r), paint, sources.find(light => light.robot === i)?.fade ?? 0)
        on(BAY_COVER, () => { for (const r of run.robots) if (r.definition.kind === 'repulsor' && r.definition.chargingBay)
          drawChargingBayCover(ctx, r.definition, r.awakening?.elapsed ?? 0, paint, night, ROBOT_BAY_WIDTH_SCALE) })
        drawImpactEffects(ctx, run, paint)
      })
      const drawPlayer = (actor: Player, pose?: AthletePose) => {
        paint(ctx, playerExposure, () => drawAthlete(ctx, actor, ink, pose))
        if (playerExposure) paint(ctx, 1, () => drawAthleteLights(ctx, actor, ink, pose), true, athleteLightBounds(actor))
      }
      on(ROBOT, () => {
        if (!run.started && run.entrance) {
          const entrance = run.entrance, waking = entrance.kind === 'charging-bay'
          ctx.save()
          if (entrance.hatch) clipAbove(ctx, entrance.hatch.ladder.top)
          else ctx.globalAlpha *= waking ? .45 + .55 * chargingBayOpening(entrance.elapsed) : entranceVisibility(entrance.elapsed)
          drawPlayer(entrance.player, waking ? awakeningPose(entrance.player, awakeningProgress(entrance.elapsed)) : undefined); ctx.restore()
        } else if (run.exit) {
          ctx.save()
          if (run.exit.hatch) clipBelow(ctx, level.climbables.ladders[run.exit.hatch.ladder]?.top ?? -Infinity)
          else ctx.globalAlpha = 1 - goalEase((run.exit.elapsed - .25) / .5)
          drawPlayer(p); ctx.restore()
        } else {
          drawMovementEffects(ctx, p, paint)
          const glance = idleGlance(p, run.activeTime, robotsStir(run))
          drawPlayer(p, glance?.face ? glancePose(presentedAthletePose(p), glance) : undefined)
        }
      })
      on(PLAY, () => {
        drawSparkEffects(ctx, run, paint)
        on(BAY_COVER, () => {
          if (level.entrance.kind === 'charging-bay') drawChargingBayCover(ctx, level.entrance, run.entrance?.elapsed, paint, night)
          for (const pod of level.vacantPods ?? []) drawChargingBayCover(ctx, pod, undefined, paint, night, pod.robot ? ROBOT_BAY_WIDTH_SCALE : 1)
        })
        drawGadgets(ctx, run, paint, playerExposure)
      })
      // Live fields' sheets, translucent, over whatever stands in them.
      recorder.mesh('sheets')
      // Water's front: today's tint, at the cut, over everything in the pool.
      on(WATER_FRONT, () => {
        for (const plate of run.water.plates) drawWaterRegion(ctx, plate, paint, waterSurface, run.waterSpaces.get(plate))
        if (waterSurface) drawWaterSurfaceDetails(ctx, waterSurface, paint)
      })
      on(PLAY, () => {
        drawSplashes(ctx, run, paint)
        const border = powerDownWarning(run)
        if (border) drawPowerDownBorder(ctx, { width: level.width, height: levelHeight(level) }, border, paint)
      })
    })
    if (recorder.unsupported) return this.decline(recorder.unsupported)

    void recessStart; void afterRecesses
    const recorded = performance.now()

    const builder = this.builder
    builder.reset(zoomStep(view.zoom), view, devices)
    builder.add(recorder.ops)
    builder.finish()
    if (builder.unsupported) return this.decline(builder.unsupported)

    // Lamps reaching the view, with their structure shadows over the side view the planes show.
    const cut = planeBounds(view, CUT_Z), wall = planeBounds(view, WALL_Z), pad = 8
    const x0 = Math.min(cut.x, wall.x) - pad, y0 = Math.min(cut.y, wall.y) - pad
    const x1 = Math.max(cut.x + cut.w, wall.x + wall.w) + pad, y1 = Math.max(cut.y + cut.h, wall.y + wall.h) + pad
    const scale = view.lightScale ?? lightFieldScale(view.width, view.height), maskZoom = view.zoom * scale
    const mask = { x: x0, y: y0, w: x1 - x0, h: y1 - y0, width: Math.max(1, Math.ceil((x1 - x0) * maskZoom)), height: Math.max(1, Math.ceil((y1 - y0) * maskZoom)), zoom: maskZoom }
    // What stands proud of the wall: pipes, loose panels, and a facility area's boards and placards.
    const fittings = [...this.wallFittings(level), ...plates.map(plate => rectFitting(plate, PLATE_DEPTH))]
    // Loose things cast as today's full object shadows do (crates, balls, robots, the player): today's game draws
    // its lamps with structure only, which section 6.2 asks the 3D renderer to go beyond.
    const looseCasters = dynamicCasters(run, true).filter(group => !group.mechanism).map(drawableCasters)
    const lamps = night ? this.lamps(mask, structures, looseCasters, sources, fittings) : []
    // By day: the roof lights' shafts, less the side view's shadows along the sun.
    let daylight: Frame3DPlan['daylight']
    if (!night) {
      // In world units from the mask's corner (gl3d.ts places them).
      const world = { ...mask, zoom: 1 }
      const field = daylightField(structures, looseCasters, world, level.width, levelHeight(level))
      const slim = fittingShadows(fittings, () => [DAYLIGHT_DIRECTION.x, DAYLIGHT_DIRECTION.y], world, field.vertices)
      daylight = { vertices: new Float32Array(field.vertices), origin: [mask.x, mask.y], batches: field.batches, fittings: slim }
    }
    // Lighting regions: today's air field (Night and Day regions, and daylight through openings with the rock's shadows),
    // drawn over the mask's rectangle so every plane reads it by its side-view position.
    const region = regionLit
      ? { source: this.environment.render(run, { x: mask.x, y: mask.y, zoom: mask.zoom, width: mask.width, height: mask.height }).ambient.canvas, revision: this.environment.revision }
      : undefined
    const lampAmbient = night ? ambientExposure(lighting.ambient) : DAY_AMBIENT_EXPOSURE
    // The beam is the field on the wall, the same wedge as the wall's light; the glow sits at the lamps.
    const air = planeDevice(view, WALL_Z), glow = planeDevice(view, LAMP_Z)
    const v = vanishingPoint(view), r = rounding(view)
    const plan: Frame3DPlan = {
      passes: builder.passes, textures: builder.textures, vertices: builder.vertexView, planes, meshes,
      loose: loose.view, structure: this.structure.vertices, structureRevision: this.structure.revision,
      lamps, mask, ambient: Math.round(lampAmbient * 255) / 255, lampAmbient, day: !night, beam: night ? beamHazeStrength(lighting.ambient) * BEAM_SHARE : 0,
      room: [0, 0, level.width, levelHeight(level)], region, vanishing: v, rounding: r, air: { scale: air.a, e: air.e, f: air.f }, glow: { scale: glow.a, e: glow.e, f: glow.f }, daylight,
    }
    const built = performance.now()
    gl.render(plan, retained.scenes, view)
    const drawn = performance.now()
    this.declined = null; this.frames++
    this.totals.recordMs += recorded - started; this.totals.buildMs += built - recorded; this.totals.drawMs += drawn - built
    const stats: WorldFrameStats & { planes: number; renderer: '3d' } = {
      lights: lamps.length, edges: 0, bufferBytes: 0, backend: 'webgl', sources, ops: recorder.ops.length, hits: 0, misses: 0, ellipses: 0, sprites: 0,
      vertices: builder.vertexView.length, passes: builder.passes.length, recordMs: recorded - started, buildMs: built - recorded, drawMs: drawn - built,
      planes: planes.length, renderer: '3d',
    }
    return stats
  }

  /** A facility area's doors as recesses, its boards and placards as plates, and its door lettering on the wall. */
  private hubDoors(run: Run, ctx: CanvasRenderingContext2D, recorder: GlRecorder, on: (spec: PlaneSpec, draw: () => void) => void, paint: WorldPaint,
    doors: readonly (NonNullable<JumpLevel['courseDoors']>[number] | NonNullable<JumpLevel['bulkheads']>[number])[], plates: { x: number; y: number; w: number; h: number }[]) {
    const level = run.level, hub = run.hub
    on(PLATE, () => {
      for (const board of level.evaluationBoards ?? []) {
        drawEvaluationBoard(ctx, board, hub?.placards.get(board.id) ?? [], paint)
        plates.push({ x: board.x, y: board.y, w: board.w, h: board.h })
      }
    })
    const chevrons = doorChevrons(run).walls
    doors.forEach((door, i) => {
      const b = hubDoorBounds(door), open = !!hub?.open.has(door.id), bulkhead = 'to' in door
      // The frame stands proud of the wall, on three sides of the opening; a bulkhead's lintel is striped.
      const frame = bulkhead ? 7 : 3
      on(PLATE, () => paint(ctx, 0, () => {
        ctx.fillStyle = bulkhead ? '#5c6460' : '#9aa19c'
        ctx.fillRect(b.x - frame, b.y - frame, b.w + frame * 2, frame); ctx.fillRect(b.x - frame, b.y, frame, b.h); ctx.fillRect(b.x + b.w, b.y, frame, b.h)
        if (bulkhead) for (let x = b.x - frame, k = 0; x < b.x + b.w + frame; x += 8, k++) {
          ctx.fillStyle = k % 2 ? '#2f3431' : '#d9b545'; ctx.fillRect(x, b.y - frame, Math.min(8, b.x + b.w + frame - x), 4)
        }
      }))
      plates.push({ x: b.x - frame, y: b.y - frame, w: b.w + frame * 2, h: frame }, { x: b.x - frame, y: b.y, w: frame, h: b.h }, { x: b.x + b.w, y: b.y, w: frame, h: b.h })
      on(WALL, () => {
        ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip()
        recorder.mesh(`recess:${i}`)
        if (!open) on(LEAF, () => paint(ctx, 0, () => {
          ctx.fillStyle = bulkhead ? '#424a46' : '#4a5450'; ctx.fillRect(b.x, b.y, b.w, b.h)
          ctx.fillStyle = '#00000030'; ctx.fillRect(b.x + b.w / 2 - .5, b.y, 1, b.h)
        }))
        else on(RECESS, () => {
          const shown = chevrons.find(c => c.x === b.x && c.y === b.y && c.w === b.w && c.h === b.h)
          if (shown) paint(ctx, .65, () => drawDoorChevrons(ctx, shown, run.activeTime), true, shown)
        })
        ctx.restore()
      })
    })
    for (const door of level.courseDoors ?? []) if (door.dispatch) on(WALL, () => drawExitGate(ctx, door, !!hub?.open.has(door.id), paint))
    const screen = (door: NonNullable<JumpLevel['courseDoors']>[number]) => hub?.switched.has(door.id) && !hub.open.has(door.id) ? [] : hub?.placards.get(door.id) ?? []
    on(PLATE, () => {
      for (const door of level.courseDoors ?? []) if (!door.dispatch) {
        const placard = { id: door.id, ...placardBounds(door) }, lines = screen(door)
        drawPlacard(ctx, placard, lines, coursePassed(hub?.grades.get(door.course) ?? null), paint)
        const cabinet = placardCabinet(ctx, placard, lines.slice(0, 3))
        plates.push({ x: placard.x, y: placard.y, w: cabinet.w, h: cabinet.h })
      }
    })
    const sign = (door: { id: string }) => hub?.signs.get(door.id) ?? ''
    on(WALL, () => drawWallTexts(ctx, [...(level.courseDoors ?? []).map(door => courseDoorSign(door, sign(door))), ...(level.bulkheads ?? []).map(door => bulkheadSign(door, sign(door)))]
      .filter(text => text.text), false, paint))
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
   * margin round it, and kept until the view leaves the margin, the lamp moves, or a caster changes that it can reach:
   * terrain and mechanisms by their groups' identity (MechanismLighting keeps it while they rest), loose things by
   * their outlines. Walking past lamps the robot does not reach rebuilds nothing.
   */
  private lamps(mask: Frame3DPlan['mask'], structures: readonly CasterGroup[], loose: readonly CasterGroup[], sources: readonly LightSource[], fittings: readonly Fitting[]): LampPlan3D[] {
    const plans: LampPlan3D[] = [], casters = [...structures, ...loose]
    const bounds = { x: mask.x, y: mask.y, w: mask.w, h: mask.h }
    const seen = new Set<string>()
    for (const light of sources) {
      if (light.fade <= 0 || !lightReachesView(light, bounds) || sourceCovered(light, casters)) continue
      if (plans.length === MAX_LAMPS) { this.decline(`more than ${MAX_LAMPS} lamps in view; the rest are left out`); this.declined = null; break }
      const angle = light.direction * Math.PI / 180
      const key = `${light.x},${light.y},${light.direction},${light.spread};${structures.map(group => this.groupId(group)).join(',')};${casterKey(light, loose)}`
      let kept = this.lampFields.get(light.id)
      const r = kept?.rect
      if (!kept || kept.key !== key || !r || mask.x < r.x || mask.y < r.y || mask.x + mask.w > r.x + r.w || mask.y + mask.h > r.y + r.h) {
        const margin = Math.max(mask.w, mask.h) * FIELD_MARGIN
        const rect = { x: mask.x - margin, y: mask.y - margin, w: mask.w + margin * 2, h: mask.h + margin * 2 }
        const world = { x: rect.x, y: rect.y, zoom: 1, width: rect.w, height: rect.h }
        const reach = Math.max(...[rect.x, rect.x + rect.w].flatMap(x => [rect.y, rect.y + rect.h].map(y => Math.hypot(x - light.x, y - light.y)))) + 1
        const vertices = [0, 0, rect.w, 0, rect.w, rect.h, 0, 0, rect.w, rect.h, 0, rect.h]
        const shadows = lampShadowGeometry(casters, light, world, reach, this.silhouettes, vertices)
        const away = (x: number, y: number) => { const dx = x - light.x, dy = y - light.y, l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l] as const }
        const slim = fittingShadows(fittings, away, { ...rect, zoom: 1 }, vertices)
        kept = { key, rect, field: { vertices: new Float32Array(vertices), origin: [rect.x, rect.y], batches: shadows.batches, fittings: slim } }
        this.lampFields.set(light.id, kept)
        this.totals.lampBuilds++
      }
      seen.add(light.id)
      plans.push({ x: light.x, y: light.y, aimX: Math.cos(angle), aimY: Math.sin(angle), halfAngle: light.spread * Math.PI / 360, fade: light.fade, ...kept.field })
    }
    for (const id of this.lampFields.keys()) if (!seen.has(id)) this.lampFields.delete(id)
    return plans
  }
  private groupIds = new WeakMap<CasterGroup, number>()
  private nextGroupId = 0
  private groupId(group: CasterGroup) {
    let id = this.groupIds.get(group)
    if (id === undefined) { id = ++this.nextGroupId; this.groupIds.set(group, id) }
    return id
  }

  private build(level: JumpLevel, run: Run, zoom: number) {
    if (this.retained) for (const scene of this.retained.scenes.values()) this.gl?.forget(scene)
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
    drawLevelBackdrop(wall, { ...bayless, pipes: [], loosePanels: [] } as JumpLevel, { x: -MARGIN, y: -MARGIN, w: level.width + MARGIN * 2, h: levelHeight(level) + MARGIN * 2 }, wallZoom, false, true, false)
    drawWallPipeRust(wall, level.pipes ?? [], wallWear(level))
    drawLoosePanels(wall, level, levelHeight(level), nightModeEnabled(level.lighting), wallZoom, false, 'wall')
    for (const bay of bays) drawChargingCradle(wall, bay.at, bay.widthScale)
    this.panels = hangingPanels(level, levelHeight(level), nightModeEnabled(level.lighting))
    const ground = new GlRecorder(cutZoom)
    drawTerrain(ground.asContext(), run.terrain, level.platforms, level, false)
    const groundContext = ground.asContext()
    for (const joint of deckJoints(level.platforms)) { groundContext.fillStyle = joint.color; groundContext.fillRect(joint.x, joint.y, joint.w, joint.h) }
    const failed = backdrop.unsupported ?? ground.unsupported
    const scenes = new Map<string, Scene>()
    if (!failed) { scenes.set('backdrop', buildScene(backdrop.ops, wallZoom)); scenes.set('terrain', buildScene(ground.ops, cutZoom)) }
    this.retained = { level, zoom, scenes, failed }
  }

  dispose() {
    this.gl?.dispose(); this.gl = null; this.retained = undefined; this.builder.cache?.clear(); this.builder.sprites?.clear()
  }
}

/**
 * A lamp: a small shade at the bulb aimed along the lamp's direction, its lens lit while the lamp is on, on a
 * straight arm back to a plate on the wall. Seen from the front the arm shows as a short stem above the shade.
 */
function lampFixture(mesh: MeshBuilder, light: LightSource, id: number) {
  const angle = light.direction * Math.PI / 180, ux = Math.cos(angle), uy = Math.sin(angle), vx = -uy, vy = ux
  // Along the aim (u), and round it at angle t: v in the side view, w toward the wall.
  const at = (u: number, r: number, t: number): [number, number, number] =>
    [light.x + ux * u + vx * r * Math.cos(t), light.y + uy * u + vy * r * Math.cos(t), LAMP_Z + r * Math.sin(t)]
  const normal = (nu: number, nr: number, t: number): [number, number, number] =>
    [ux * nu + vx * nr * Math.cos(t), uy * nu + vy * nr * Math.cos(t), nr * Math.sin(t)]
  const shade = faceValues('#687b71')
  const shaded = (n: readonly number[]) => n[2] < -.5 ? shade.body : n[1] < -.3 ? shade.top : n[1] > .3 ? shade.under : shade.end
  const SIDES = 12
  /** A solid turned round the aim from a profile of (u, radius) points, back to front, each band one flat facet. */
  const revolve = (profile: readonly (readonly [number, number])[], colorOf: (n: readonly number[]) => string, floor = 0) => {
    for (let k = 0; k + 1 < profile.length; k++) {
      const [u0, r0] = profile[k], [u1, r1] = profile[k + 1]
      const du = u1 - u0, dr = r1 - r0, length = Math.hypot(du, dr) || 1
      for (let i = 0; i < SIDES; i++) {
        const t0 = i / SIDES * Math.PI * 2, t1 = (i + 1) / SIDES * Math.PI * 2, n = normal(-dr / length, du / length, (t0 + t1) / 2)
        if (r0 < .01) mesh.triangle(at(u0, 0, 0), at(u1, r1, t1), at(u1, r1, t0), n, colorOf(n), id, floor)
        else if (r1 < .01) mesh.triangle(at(u0, r0, t0), at(u0, r0, t1), at(u1, 0, 0), n, colorOf(n), id, floor)
        else mesh.quad(at(u0, r0, t0), at(u0, r0, t1), at(u1, r1, t1), at(u1, r1, t0), n, colorOf(n), id, floor)
      }
    }
  }
  // Today's bell (lightFixture.ts): a rounded back 3 across widening to a rim 6 from the aim, then the lens.
  const rim = 6
  revolve([[-10.5, 0], [-10, 2.6], [-8.5, 3.6], [-6, 4], [rim, 6], [rim, 4.5]], shaded)
  // The lens stands a little proud inside the rim, so the eye, a little above the room, sees it lit while the lamp is on.
  const lit = light.fade > 0, lens = lit ? '#f4f2e9' : '#9aa38e'
  revolve([[rim, 4.5], [rim + 1.5, 4.5], [rim + 1.5, 0]], () => lens, lit ? light.fade : 0)
  // One slim straight arm from the bell's back to the wall.
  const arm = .9, [ax, ay] = at(-7, 0, 0)
  mesh.box(ax - arm, ay - arm, LAMP_Z, ax + arm, ay + arm, WALL_Z, { front: shade.end, top: shade.top, end: shade.end, under: shade.under }, id)
}

/** A doorway's recess behind its opening `b`: jambs, threshold, lintel and a dark back. */
function doorRecess(mesh: MeshBuilder, b: { x: number; y: number; w: number; h: number }, bulkhead: boolean) {
  const frame = faceValues(bulkhead ? '#5c6460' : '#9aa19c'), back = WALL_Z + RECESS_DEPTH, dark = '#0b0d0c'
  const x0 = b.x, x1 = b.x + b.w, y0 = b.y, y1 = b.y + b.h
  mesh.quad([x0, y0, back], [x1, y0, back], [x1, y1, back], [x0, y1, back], [0, 0, -1], dark)
  mesh.quad([x0, y1, WALL_Z], [x1, y1, WALL_Z], [x1, y1, back], [x0, y1, back], [0, -1, 0], frame.top)
  mesh.quad([x0, y0, back], [x1, y0, back], [x1, y0, WALL_Z], [x0, y0, WALL_Z], [0, 1, 0], frame.under)
  mesh.quad([x0, y0, WALL_Z], [x0, y0, back], [x0, y1, back], [x0, y1, WALL_Z], [1, 0, 0], frame.end)
  mesh.quad([x1, y0, back], [x1, y0, WALL_Z], [x1, y1, WALL_Z], [x1, y1, back], [-1, 0, 0], frame.end)
}
