import { parseObjectName } from './objectNames.ts'
import { MAX_LEVEL_WIDTH, MAX_ROBOTS, ROBOT_HALF_WIDTH, MAX_GRAVITY_PLATES, MAX_FORCE_FIELDS, FORCE_FIELD_THICKNESS, FORCE_FIELD_MIN_LENGTH } from './levelLimits.ts'
import type { NamedObject } from './objectNames.ts'
import type { Checkpoint, Platform } from './model.ts'
import { fitTiedRope, tiedRopeSpan } from './ropeLength.ts'
import type { ClimbableWorld, Ladder, RopeAnchor, RopeEnd } from './climbables.ts'
import { nearestBoundary, validPolygon } from './geometry.ts'
import { MAX_CURVE_POINTS, terrainCurveOutline } from './terrainCurves.ts'
import { MAX_SWITCH_TARGETS, parseSwitchSettings, parseWallWiring, removeSwitchTarget, switchWiringProblems, validSwitchTargetId } from './switchPower.ts'
import type { PlateBehavior, PowerMode } from './switchPower.ts'
import type { Destination, Entrance, Goal } from './goal.ts'
import { GRADE_GATE_HEIGHT, GRADE_GATE_WIDTH, GRADE_LETTERS, MAX_BULKHEADS, MAX_COURSE_DOORS, MAX_EVALUATION_BOARDS, MAX_GRADE_GATES } from './hubRules.ts'
import type { GradeLetter } from './hubRules.ts'
import { WALL_TIMER_WIDTH, WALL_TIMER_HEIGHT } from './wallTimer.ts'
import type { WallText } from './wallText.ts'
import { MAX_WALL_DOORS, WALL_DOOR_CONDITIONS } from './wallDoorDefinition.ts'
import type { WallDoorCondition } from './wallDoorDefinition.ts'
import { MAX_PIPE_POINTS, MAX_WALL_PIPES, isPipeSize } from './wallPipes.ts'
import type { WallPipe } from './wallPipes.ts'
import { MAX_WALL_STRIPES, WALL_STRIPES_MIN, isTerrainTrim } from './hazardStripes.ts'
import type { WallStripes } from './hazardStripes.ts'
import { wallTextBounds } from './wallText.ts'
import { pickupBounds } from './pickups.ts'
import type { Pickup } from './pickups.ts'
import { DIGITAL_DISPLAY_WIDTH, DIGITAL_DISPLAY_HEIGHT } from './digitalDisplay.ts'
import { COIN_SWITCH_THICKNESS, COIN_SWITCH_MIN_LENGTH } from './coins.ts'
import { MECHANISM_THICKNESS, prepareMechanism } from './mechanisms.ts'
import { isTerrainMaterial } from './terrainMaterials.ts'
import { isGroundCover } from './terrainGroundCover.ts'
import { wallFinish } from './wallFinish.ts'
import { isLevelMusic } from './songChoice.ts'
import { stainSetting } from './wallWear.ts'
import { MAX_LOOSE_PANELS, isPanelContents, isPanelHang } from './wallLoosePanels.ts'
import type { LoosePanel } from './wallLoosePanels.ts'
import { lightingProblems, MAX_LIGHTS, parseLighting } from './lightingDefinition.ts'
import type { PressurePlateMount } from './pressurePlateMount.ts'
import { MAX_WALL_LIGHTS, WALL_LIGHT_RADIUS } from './wallLight.ts'
import { MAX_LOGIC_RELAYS, LOGIC_RELAY_WIDTH, LOGIC_RELAY_HEIGHT } from './logicRelay.ts'
import { MAX_FLOAT_SWITCHES, floatSwitchBounds } from './floatSwitch.ts'
import type { FloatSwitch } from './floatSwitch.ts'
import { MAX_LEVEL_GAUGES, MIN_MARK_GAP, levelGaugeFits } from './levelGauge.ts'
import type { LevelGauge } from './levelGauge.ts'
import { waterControlId } from './waterLevel.ts'
import type { PropWeight } from './propWeight.ts'
import { parseEditorGroups } from './editorGroupSchema.ts'
import { parseToggleGroups } from './toggleGroups.ts'
import { parseEnvironment } from './environment.ts'
import type { JumpLevel, TriggerConnection } from './level.ts'
import { levelHeight } from './levelBasics.ts'

/** Imported files and browser storage both pass through the same bounded decoder. */
export function parseLevel(value: unknown): JumpLevel {
  const fail = (): never => { throw new Error('This file is not a valid jumping level.') }
  const object = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : fail()
  const num = (v: unknown, min: number, max: number): number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : fail()
  const list = (v: unknown, max: number): unknown[] => Array.isArray(v) && v.length <= max ? v : fail()
  const objectName = (v: Record<string, unknown>): NamedObject => parseObjectName(v.name, fail)
  const point = (v: unknown): Checkpoint => { const p = object(v); return { ...objectName(p), x: num(p.x, 0, MAX_LEVEL_WIDTH), y: num(p.y, -2000, 6000),
    ...(p.radius === undefined ? {} : { radius: num(p.radius, 10, 1000) }) } }
  // A level or door ID that another file resolves; the campaign check confirms it exists.
  const reference = (v: unknown): string => typeof v === 'string' && v.length > 0 && v.length <= 100 ? v : fail()
  const destination = (v: unknown): Destination => {
    const d = object(v)
    return { level: reference(d.level), ...(d.arrival === undefined ? {} : { arrival: reference(d.arrival) }) }
  }
  const v = object(value)
  if (v.version !== 1 && v.version !== 2) throw new Error('Unsupported jumping level version. This game reads versions 1 and 2.')
  if (v.version === 1 && v.lighting !== undefined) throw new Error('Lighting requires a version 2 level file.')
  if (typeof v.name !== 'string' || !v.name.trim() || v.name.length > 80 || typeof v.id !== 'string' || v.id.length > 100) fail()
  const width = num(v.width, 800, MAX_LEVEL_WIDTH)
  const platforms = list(v.platforms, 160).map(item => {
    const b = object(item), platform: Platform = { ...objectName(b), x: num(b.x, 0, width), y: num(b.y, -2000, 6000), w: num(b.w, 10, width), h: num(b.h, 8, 6000) }
    if (platform.x + platform.w > width) fail()
    if (b.zIndex !== undefined) {
      platform.zIndex = num(b.zIndex, -10000, 10000)
      if (!Number.isInteger(platform.zIndex)) fail()
    }
    if (b.material !== undefined) {
      if (!isTerrainMaterial(b.material)) return fail()
      platform.material = b.material
    }
    if (b.groundCover !== undefined) {
      if (!isGroundCover(b.groundCover)) return fail()
      platform.groundCover = b.groundCover
    }
    if (b.trim !== undefined) {
      if (!isTerrainTrim(b.trim)) return fail()
      platform.trim = b.trim
    }
    if (b.frictionless !== undefined) {
      if (b.frictionless !== true) return fail()
      platform.frictionless = true
    }
    if (b.profile !== undefined) {
      const profile = list(b.profile, 100).map(item => {
        if (!Array.isArray(item) || item.length !== 2) return fail()
        return [num(item[0], 0, platform.w), num(item[1], 0, platform.h)] as [number, number]
      })
      if (profile.length < 2 || profile[0][0] !== 0 || profile.at(-1)![0] !== platform.w
        || profile.some((p, i) => i > 0 && p[0] <= profile[i - 1][0])) fail()
      platform.profile = profile
    }
    if (b.polygon !== undefined) {
      if (b.profile !== undefined) fail()
      const points = list(b.polygon, 64).map(p => {
        if (!Array.isArray(p) || p.length !== 2) return fail()
        return [num(p[0], 0, platform.w), num(p[1], 0, platform.h)] as [number, number]
      })
      if (points.length < 3 || b.bezier === undefined && !validPolygon(points)) fail()
      platform.polygon = points
    }
    if (b.bezier !== undefined) {
      if (!platform.polygon || !Array.isArray(b.bezier) || b.bezier.length !== platform.polygon.length) fail()
      platform.bezier = list(b.bezier, 64).map((value, i) => {
        if (value === null) return null
        const handle = object(value), result: import('./terrainCurves.ts').TerrainBezier = {}
        for (const side of ['in', 'out'] as const) if (handle[side] !== undefined) {
          const p = handle[side]
          if (!Array.isArray(p) || p.length !== 2) return fail()
          const x = num(p[0], -platform.w, platform.w), y = num(p[1], -platform.h, platform.h), anchor = platform.polygon![i]
          if (anchor[0] + x < -1e-7 || anchor[0] + x > platform.w + 1e-7 || anchor[1] + y < -1e-7 || anchor[1] + y > platform.h + 1e-7) fail()
          result[side] = [x, y]
        }
        if (handle.mode !== undefined) {
          if (!['corner', 'smooth', 'symmetric'].includes(String(handle.mode))) fail()
          result.mode = handle.mode as 'corner' | 'smooth' | 'symmetric'
        }
        return result
      })
      try { if (!validPolygon(terrainCurveOutline(platform), MAX_CURVE_POINTS)) fail() } catch { fail() }
    }
    return platform
  })
  const climbables = object(v.climbables)
  const ladders = list(climbables.ladders, 40).map(item => {
    const b = object(item), platform = num(b.platform ?? -1, -1, Math.max(-1, platforms.length - 1)), side = num(b.side ?? 1, -1, 1)
    if (!Number.isInteger(platform) || Math.abs(side) !== 1 || platform >= 0 && (platforms[platform].profile || platforms[platform].polygon)) fail()
    const ladder: Ladder = { ...objectName(b), x: num(b.x, 0, width), top: num(b.top, -2000, 6000), bottom: num(b.bottom, -2000, 6000), platform, side }
    const support = platforms[platform]
    if (ladder.bottom - ladder.top < 80 || support && (ladder.top !== support.y || Math.abs(ladder.x - (side === 1 ? support.x - 16 : support.x + support.w + 16)) > .1)) fail()
    if (b.hatch !== undefined) {
      const hatch = object(b.hatch)
      ladder.hatch = hatch.leadsTo === undefined ? {} : { leadsTo: destination(hatch.leadsTo) }
    }
    return ladder
  })
  const ropes = list(climbables.ropes, 40).map(item => {
    // Keep saved eight-unit layouts readable when the live solver uses fewer
    // particles. Rope preparation rebuilds their cached geometry as needed.
    const r = object(item), segments = num(r.segments, 4, 250)
    if (!Number.isInteger(segments)) fail()
    const rope: ClimbableWorld['ropes'][number] = { ...objectName(r), x: num(r.x, 0, width), y: num(r.y, -2000, 6000), length: num(r.length, 80, 2000), segments }
    // An anchor on terrain is stored locally and must sit on the terrain's edge.
    const anchorOn = (value: unknown, point: { x: number; y: number; anchor?: RopeAnchor }) => {
      const a = object(value), platform = num(a.platform, 0, platforms.length - 1)
      if (!Number.isInteger(platform)) fail()
      const b = platforms[platform]
      point.anchor = { platform, x: num(a.x, 0, b.w), y: num(a.y, 0, b.h) }
      point.x = b.x + point.anchor.x; point.y = b.y + point.anchor.y
      if (nearestBoundary(b, point.x, point.y).distance > .01) fail()
    }
    if (r.anchor !== undefined) anchorOn(r.anchor, rope)
    if (r.end !== undefined) {
      // A tied rope's second anchor; the rope always reaches it, taut at the least.
      const e = object(r.end), end: RopeEnd = { x: num(e.x, 0, width), y: num(e.y, -2000, 6000) }
      if (e.anchor !== undefined) anchorOn(e.anchor, end)
      rope.end = end
      if (tiedRopeSpan(rope) > 2000) fail()
      fitTiedRope(rope)
    }
    if (r.release !== undefined) {
      const release = object(r.release)
      if (!rope.end || !validSwitchTargetId(release.id) || release.anchor !== 'start' && release.anchor !== 'end'
        || release.weight !== undefined && release.weight !== true) fail()
      const settings = parseSwitchSettings({ switchLogic: release.switchLogic, switchReversed: release.switchReversed }, fail)
      rope.release = { id: release.id as string, anchor: release.anchor as 'start' | 'end', ...(release.weight ? { weight: true as const } : {}),
        ...(settings.switchLogic ? { switchLogic: settings.switchLogic } : {}), ...(settings.switchReversed !== undefined ? { switchReversed: settings.switchReversed } : {}) }
    }
    if (r.rest !== undefined) {
      const rest = object(r.rest)
      if (typeof rest.key !== 'string' || !/^[1-7]:[0-9a-f]{16}$/.test(rest.key)) fail()
      const position = (p: unknown) => {
        const pair = list(p, 2)
        if (pair.length !== 2) fail()
        return [num(pair[0], rope.x - rope.length - 32, rope.x + rope.length + 32), num(pair[1], rope.y - rope.length - 32, rope.y + rope.length + 32)] as [number, number]
      }
      const points = list(rest.points, segments + 1).map(position)
      const bends = rest.bends === undefined ? undefined : list(rest.bends, segments).map(p => p === null ? null : position(p))
      if (bends && bends.length !== segments) fail()
      if (points.length !== segments + 1 || points[0][0] !== rope.x || points[0][1] !== rope.y) fail()
      const spacing = rope.length / segments
      const distances = rest.distances === undefined ? undefined : list(rest.distances, segments + 1).map(d => num(d, 0, rope.length))
      if (distances && (distances.length !== segments + 1 || distances[0] !== 0 || Math.abs(distances[segments] - rope.length) > .000001
        || distances.slice(1).some((d, i) => d - distances[i] < .000001 || d - distances[i] > spacing * 2))) fail()
      if (points.slice(1).some((p, i) => {
        const a = points[i], c = bends?.[i]
        const length = c ? Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(p[0] - c[0], p[1] - c[1]) : Math.hypot(p[0] - a[0], p[1] - a[1])
        return length > (distances ? distances[i + 1] - distances[i] : spacing) * 1.15
      })) fail()
      // A tied rope's saved shape must end at its second anchor; otherwise it is solved again.
      const reaches = !rope.end || Math.hypot(points[segments][0] - rope.end.x, points[segments][1] - rope.end.y) < .01
      if (reaches) rope.rest = { key: rest.key as string, points, ...(distances ? { distances } : {}), ...(bends ? { bends } : {}) }
    }
    return rope
  })
  // Legacy player positions become entrance doors at the same feet position.
  const entrance = point(v.entrance ?? v.spawn), checkpoints = list(v.checkpoints, 30).map(point)
  const entranceKind = object(v.entrance ?? v.spawn).kind
  if (entranceKind !== undefined && entranceKind !== 'charging-bay' && entranceKind !== 'hatch') fail()
  if (v.timing !== undefined && v.timing !== 'untimed') fail()
  if (entrance.x > width || checkpoints.some(p => p.x > width)) fail()
  const level: JumpLevel = { version: v.version as 1 | 2, id: v.id as string, name: (v.name as string).trim(), width,
    ...(v.height === undefined ? {} : { height: num(v.height, 400, 6000) }),
    platforms, entrance: { ...entrance, ...(entranceKind ? { kind: entranceKind as Entrance['kind'] } : {}) }, checkpoints, climbables: { ladders, ropes },
    ...(v.timing ? { timing: v.timing as 'untimed' } : {}) }
  if (v.toggleGroups !== undefined) level.toggleGroups = parseToggleGroups(v.toggleGroups, fail)
  if (v.floorMaterial !== undefined) {
    if (!isTerrainMaterial(v.floorMaterial)) return fail()
    level.floorMaterial = v.floorMaterial
  }
  if (v.wallFinish !== undefined) {
    const finish = wallFinish(v.wallFinish)
    if (!finish) return fail()
    // The ordinary course wall is the default, saved by leaving the field out.
    if (finish !== 'course') level.wallFinish = finish
  }
  if (v.stains !== undefined) {
    const stains = stainSetting(v.stains)
    if (!stains) return fail()
    // Heavy is the default, saved by leaving the field out.
    if (stains !== 'heavy') level.stains = stains
  }
  if (v.music !== undefined) {
    if (!isLevelMusic(v.music)) return fail()
    level.music = v.music
  }
  // Existing local files use "flag". Preserve their assembly origin and export "goal".
  const goal = v.goal === undefined ? v.flag : v.goal
  if (v.kind !== undefined && v.kind !== 'hub') fail()
  const hub = v.kind === 'hub'
  if (hub && (goal !== undefined || v.timing !== 'untimed' || v.times !== undefined)) fail()
  // A facility area is left only through its doors; a hatch is a course's.
  if (hub && ladders.some(ladder => ladder.hatch)) fail()
  if (!hub && ['courseDoors', 'bulkheads', 'evaluationBoards', 'gradeGates', 'optional'].some(key => v[key] !== undefined)) fail()
  if (v.optional !== undefined && v.optional !== true) fail()
  if (goal !== undefined || hub) {
    level.height = num(v.height, 400, 6000); level.floor = num(v.floor, 200, level.height)
    if (hub) level.kind = 'hub'
    if (hub && v.optional === true) level.optional = true
  }
  if (goal !== undefined) {
    const location = point(goal), g = object(goal), flipX = g.flipX
    if (flipX !== undefined && typeof flipX !== 'boolean') fail()
    if (g.power !== undefined && g.power !== 'always' && g.power !== 'switched') fail()
    if (g.id !== undefined && (typeof g.id !== 'string' || !g.id.trim() || g.id.length > 100)) fail()
    if (g.power === 'switched' && g.id === undefined) fail()
    if (g.kind !== undefined && g.kind !== 'overlook' && g.kind !== 'walk-off' && g.kind !== 'bus') fail()
    if (g.kind && (v.timing !== 'untimed' || g.power === 'switched')) fail()
    if (g.kind === 'walk-off' && (location.x !== width || flipX)) fail()
    if (g.kind === 'bus' && flipX) fail()
    if (g.ending !== undefined && (g.ending !== 'bus' || g.kind !== 'walk-off')) fail()
    // Only a plain exit door leads on; overlook, walk-off and bus exits end the game.
    const leadsTo = g.leadsTo === undefined ? undefined : destination(g.leadsTo)
    if (leadsTo && g.kind) fail()
    level.goal = { ...objectName(g), ...parseSwitchSettings(g, fail), x: location.x, y: location.y, ...(flipX === undefined ? {} : { flipX: flipX as boolean }),
      ...(g.kind ? { kind: g.kind as Goal['kind'] } : {}),
      ...(g.ending ? { ending: g.ending as Goal['ending'] } : {}),
      ...(g.id === undefined ? {} : { id: g.id as string }), ...(g.power === undefined ? {} : { power: g.power as PowerMode }),
      ...(leadsTo ? { leadsTo } : {}) }; if (level.goal.x > width) fail()
    const times = object(v.times), legacy = times.a === undefined && times.gold !== undefined
    const a = num(legacy ? times.gold : times.a, .1, 3600), b = num(legacy ? times.silver : times.b, .1, 3600)
    const c = num(legacy ? times.bronze : times.c, .1, 3600)
    const d = num(times.d ?? (legacy ? Math.ceil(c * 1.5) : undefined), .1, 7200)
    level.times = { a, b, c, d }
    if (!(a < b && b < c && c < d)) fail()
  }
  if (goal !== undefined || hub) {
    level.props = list(v.props, 80).map(item => {
      const b = object(item); if (b.kind !== 'box' && b.kind !== 'ball') fail()
      if (b.weight !== undefined && b.weight !== 'light' && b.weight !== 'normal' && b.weight !== 'heavy') fail()
      if (b.branded !== undefined && (b.kind !== 'box' || typeof b.branded !== 'boolean')) fail()
      if (b.gadget !== undefined && (b.kind !== 'box' || !['emp', 'repulsor', 'tractor'].includes(b.gadget as string))) fail()
      const size = num(b.size, 30, 200)
      return { ...objectName(b), kind: b.kind as 'box' | 'ball', x: num(b.x, size / 2, width - size / 2), y: num(b.y, -1800, level.floor!), size,
        // Retired light variants load as ordinary props, keeping saved levels usable.
        ...(b.weight === undefined || b.weight === 'light' ? {} : { weight: b.weight as PropWeight }),
        ...(b.branded === undefined ? {} : { branded: b.branded as boolean }),
        ...(b.gadget === undefined ? {} : { gadget: b.gadget as 'emp' | 'repulsor' | 'tractor' }) }
    })
    level.mechanisms = list(v.mechanisms, 40).map(item => {
      const m = object(item); if (m.kind !== 'lift' && m.kind !== 'gate' || typeof m.id !== 'string' || !m.id || m.id.length > 100) fail()
      if (m.orientation !== undefined && m.orientation !== 'horizontal') fail()
      if (m.flipX !== undefined && (m.orientation !== 'horizontal' || typeof m.flipX !== 'boolean')) fail()
      if (m.power !== undefined && (m.kind === 'gate' || m.power !== 'always' && m.power !== 'switched')) fail()
      if (m.shutTargets !== undefined && m.kind !== 'gate') fail()
      const shutTargets = m.shutTargets === undefined ? undefined : parseSwitchSettings({ targets: m.shutTargets }, fail).targets
      const w = num(m.w, m.kind === 'gate' ? MECHANISM_THICKNESS : 30, 600), h = num(m.h, 12, 800)
      return prepareMechanism({ ...objectName(m), ...parseSwitchSettings(m, fail), id: m.id as string, kind: m.kind as 'lift' | 'gate', x: num(m.x, 0, width - w), y: num(m.y, -1000, level.floor! - h), w, h,
        travel: num(m.travel, m.kind === 'gate' ? 12 : 60, 1200),
        ...(m.power === undefined ? {} : { power: m.power as PowerMode }),
        ...(m.orientation === 'horizontal' ? { orientation: 'horizontal' as const } : {}),
        ...(m.flipX === undefined ? {} : { flipX: m.flipX as boolean }), ...(shutTargets ? { shutTargets } : {}) }, level.floor!)
    })
    if (new Set(level.mechanisms.map(m => m.id)).size !== level.mechanisms.length) fail()
    level.triggers = list(v.triggers, 40).map(item => {
      const t = object(item); if (t.mode !== 'touch' && t.mode !== 'weight' && t.mode !== 'coins') fail()
      const wiring = parseWallWiring(t, fail)
      if (t.count !== undefined && (t.mode !== 'coins' || t.count !== 'levels')) fail()
      if (t.mode === 'coins' && t.mount !== undefined) fail()
      if (t.ceiling !== undefined && (t.mode === 'coins' || typeof t.ceiling !== 'boolean')) fail()
      if (t.facing !== undefined && (t.mode === 'coins' || t.facing !== 'left' && t.facing !== 'right' || t.ceiling !== undefined || t.mount !== undefined)) fail()
      if (t.behavior !== undefined && (t.mode === 'coins' || !['pressure', 'switch', 'toggle'].includes(t.behavior as string))) fail()
      if (t.startsOn !== undefined && (t.behavior !== 'switch' && t.behavior !== 'toggle' || typeof t.startsOn !== 'boolean')) fail()
      if (t.toggleGroup !== undefined && (t.mode === 'coins' || t.behavior !== 'toggle' || t.startsOn !== undefined
        || !level.toggleGroups?.some(g => g.id === t.toggleGroup))) fail()
      let connection: TriggerConnection
      if (t.targets !== undefined) {
        if (t.target !== undefined || !Array.isArray(t.targets) || t.targets.length > MAX_SWITCH_TARGETS - (v.version === 1 ? MAX_LIGHTS : 0)
          || t.targets.some(id => !validSwitchTargetId(id)) || new Set(t.targets).size !== t.targets.length) fail()
        connection = { targets: [...t.targets as string[]] }
      } else {
        if (t.target !== '' && !validSwitchTargetId(t.target)) fail()
        connection = { target: t.target as string }
      }
      if (t.mode === 'coins') {
        const counter = t.count === 'levels' ? { count: 'levels' as const } : {}
        const threshold = num(t.threshold, t.count === 'levels' ? 0 : 1, 80)
        if (!Number.isInteger(threshold)) fail()
        if (t.display !== undefined && t.display !== 'digital') fail()
        if (t.display === 'digital') {
          if (t.orientation !== undefined || t.h !== undefined || t.w !== DIGITAL_DISPLAY_WIDTH) fail()
          return { ...objectName(t), ...wiring, x: num(t.x, 0, width - DIGITAL_DISPLAY_WIDTH),
            y: num(t.y, 0, level.floor! - DIGITAL_DISPLAY_HEIGHT), w: DIGITAL_DISPLAY_WIDTH,
            ...connection, ...counter, mode: 'coins', threshold, display: 'digital' }
        }
        if (t.orientation !== undefined && t.orientation !== 'vertical') fail()
        if (t.orientation === undefined && t.h !== undefined) fail()
        // Preserve vertical switches saved with the original, thicker housing.
        if (t.orientation === 'vertical' && ![COIN_SWITCH_THICKNESS, 24, 40, 60].includes(t.w as number)) fail()
        const dimensions = t.orientation === 'vertical'
          ? { orientation: 'vertical' as const, w: COIN_SWITCH_THICKNESS, h: num(t.h, COIN_SWITCH_MIN_LENGTH, 240) }
          : { w: num(t.w, COIN_SWITCH_MIN_LENGTH, 240) }
        const h = dimensions.h ?? COIN_SWITCH_THICKNESS
        const x = num(t.x, 0, width - (t.w as number)) + (t.orientation === 'vertical' ? ((t.w as number) - dimensions.w) / 2 : 0)
        return { ...objectName(t), ...wiring, x, y: num(t.y, 0, level.floor! - h), ...dimensions, ...connection, ...counter, mode: 'coins', threshold }
      }
      const w = num(t.w, 40, 240)
      if (t.facing !== undefined) {
        return { ...objectName(t), ...wiring, x: num(t.x, 0, width), y: num(t.y, -1800, level.floor! - w), w, ...connection, mode: t.mode as 'touch' | 'weight',
          facing: t.facing as 'left' | 'right',
          ...(t.behavior === undefined ? {} : { behavior: t.behavior as PlateBehavior }), ...(t.startsOn === undefined ? {} : { startsOn: t.startsOn as boolean }),
          ...(t.toggleGroup === undefined ? {} : { toggleGroup: t.toggleGroup as string }) }
      }
      let mount: PressurePlateMount | undefined
      if (t.mount !== undefined) {
        const m = object(t.mount), host = level.mechanisms!.find(host => host.id === m.mechanism && host.kind === 'lift')
        if (!host || host.w < w) return fail()
        mount = { mechanism: host.id, x: num(m.x, 0, host.w - w) }
      }
      const position = { x: num(t.x, 0, width - w), y: num(t.y, -1800, level.floor!) }
      if (mount) { const host = level.mechanisms!.find(m => m.id === mount.mechanism)!; position.x = host.x + mount.x; position.y = host.y + (t.ceiling ? host.h : 0) }
      return { ...objectName(t), ...wiring, ...position, w, ...connection, mode: t.mode as 'touch' | 'weight', ...(mount ? { mount } : {}),
        ...(t.ceiling === undefined ? {} : { ceiling: t.ceiling as boolean }),
        ...(t.behavior === undefined ? {} : { behavior: t.behavior as PlateBehavior }), ...(t.startsOn === undefined ? {} : { startsOn: t.startsOn as boolean }),
        ...(t.toggleGroup === undefined ? {} : { toggleGroup: t.toggleGroup as string }) }
    })
    level.robots = list(v.robots, MAX_ROBOTS).map(item => {
      const r = object(item), left = num(r.left, ROBOT_HALF_WIDTH, width - ROBOT_HALF_WIDTH - 50), right = num(r.right, left + 50, width - ROBOT_HALF_WIDTH)
      if (r.headlight !== undefined && typeof r.headlight !== 'boolean') fail()
      if (r.kind !== undefined && r.kind !== 'repulsor') fail()
      if (r.mode !== undefined && (r.mode !== 'emp' || r.kind === 'repulsor')) fail()
      if (r.chargingBay !== undefined && (typeof r.chargingBay !== 'boolean' || r.kind !== 'repulsor')) fail()
      return { ...objectName(r), x: num(r.x, left, right), y: num(r.y, -1800, level.floor!), left, right,
        ...(r.kind === 'repulsor' ? { kind: 'repulsor' as const } : {}),
        ...(r.mode === 'emp' ? { mode: 'emp' as const } : {}),
        ...(r.chargingBay === undefined ? {} : { chargingBay: r.chargingBay as boolean }),
        ...(r.headlight === undefined ? {} : { headlight: r.headlight as boolean }) }
    })
    if (v.timers !== undefined) level.timers = list(v.timers, 40).map(item => {
      const timer = object(item)
      // All earlier clock footprints were larger. Preserve their top-left positions.
      return { ...objectName(timer), x: num(timer.x, 0, width - WALL_TIMER_WIDTH),
        y: num(timer.y, 0, level.floor! - WALL_TIMER_HEIGHT) }
    })
    if (v.pickups !== undefined) level.pickups = list(v.pickups, 80).map(item => {
      const pickup = object(item)
      if (pickup.kind !== 'stopwatch' && pickup.kind !== 'fast-stopwatch' && pickup.kind !== 'coin' && pickup.kind !== 'time-bonus' && pickup.kind !== 'time-penalty' && pickup.kind !== 'emp') fail()
      const kind = pickup.kind as Pickup['kind'], bounds = pickupBounds({ kind, x: 0, y: 0 })
      const position = { ...objectName(pickup), x: num(pickup.x, -bounds.x, width - bounds.x - bounds.w), y: num(pickup.y, -bounds.y, level.floor! - bounds.y - bounds.h) }
      if (kind === 'time-bonus' || kind === 'time-penalty') {
        const seconds = num(pickup.seconds, 1, 9)
        if (!Number.isInteger(seconds)) fail()
        return { ...position, kind, seconds }
      }
      return { ...position, kind }
    })
    if (hub) {
      // Doors and bulkheads go by where they lead, so a name saved on one is dropped.
      const hubObject = (item: unknown, named = true) => {
        const d = object(item)
        if (typeof d.id !== 'string' || !d.id.trim() || d.id.length > 100) fail()
        return { d, base: { ...named ? objectName(d) : {}, id: d.id as string, x: num(d.x, 0, width), y: num(d.y, 0, level.floor!) } }
      }
      // A door opens always, or like a switched exit while its wiring is on.
      const doorPower = (d: Record<string, unknown>) => {
        if (d.power !== undefined && d.power !== 'switched') fail()
        if (d.relay !== undefined) fail()
        const settings = parseSwitchSettings({ switchLogic: d.switchLogic, switchReversed: d.switchReversed }, fail)
        return d.power === 'switched' ? { power: 'switched' as const, ...settings } : {}
      }
      level.courseDoors = list(v.courseDoors ?? [], MAX_COURSE_DOORS).map(item => {
        const { d, base } = hubObject(item, false)
        if (typeof d.course !== 'string' || d.course.length > 100) fail()
        if (d.dispatch !== undefined && d.dispatch !== true) fail()
        // A level door is also a switch: its targets turn on once its course is passed.
        const { targets } = parseSwitchSettings({ targets: d.targets }, fail)
        return { ...base, course: d.course as string, ...doorPower(d), ...(targets?.length ? { targets } : {}),
          ...(d.returnsTo === undefined ? {} : { returnsTo: reference(d.returnsTo) }), ...(d.dispatch ? { dispatch: true as const } : {}) }
      })
      level.bulkheads = list(v.bulkheads ?? [], MAX_BULKHEADS).map(item => {
        const { d, base } = hubObject(item, false)
        if (typeof d.to !== 'string' || d.to.length > 100) fail()
        // A bulkhead is also a switch: its targets turn on once the area beyond is complete.
        const { targets } = parseSwitchSettings({ targets: d.targets }, fail)
        return { ...base, to: d.to as string, ...doorPower(d), ...(targets?.length ? { targets } : {}),
          ...(d.arrivesAt === undefined ? {} : { arrivesAt: reference(d.arrivesAt) }) }
      })
      level.evaluationBoards = list(v.evaluationBoards ?? [], MAX_EVALUATION_BOARDS).map(item => {
        const { d, base } = hubObject(item), w = num(d.w, 120, 1200), h = num(d.h, 60, 600)
        if (base.x + w > width || base.y + h > level.floor!) fail()
        return { ...base, w, h }
      })
      if (v.gradeGates !== undefined) level.gradeGates = list(v.gradeGates, MAX_GRADE_GATES).map(item => {
        const gate = object(item)
        if (typeof gate.id !== 'string' || !gate.id.trim() || gate.id.length > 100 || !(GRADE_LETTERS as readonly unknown[]).includes(gate.grade)) fail()
        if (!Array.isArray(gate.doors) || gate.doors.length > MAX_COURSE_DOORS || gate.doors.some(id => typeof id !== 'string' || !id) || new Set(gate.doors).size !== gate.doors.length) fail()
        const { targets, switchReversed } = parseSwitchSettings({ targets: gate.targets, switchReversed: gate.switchReversed }, fail)
        return { ...objectName(gate), id: gate.id as string, x: num(gate.x, GRADE_GATE_WIDTH / 2, width - GRADE_GATE_WIDTH / 2),
          y: num(gate.y, GRADE_GATE_HEIGHT / 2, level.floor! - GRADE_GATE_HEIGHT / 2), doors: [...gate.doors as string[]], grade: gate.grade as GradeLetter,
          ...(switchReversed ? { switchReversed } : {}), ...(targets ? { targets } : {}) }
      })
      const hubIds = [...level.courseDoors, ...level.bulkheads, ...level.evaluationBoards, ...level.gradeGates ?? []].map(item => item.id)
      if (new Set(hubIds).size !== hubIds.length) fail()
    }
  } else if (['floor', 'times', 'props', 'mechanisms', 'triggers', 'robots', 'timers', 'pickups', 'wallLights', 'logicRelays', 'floatSwitches', 'levelGauges', 'gravityPlates', 'forceFields'].some(key => v[key] !== undefined)) fail()
  if (v.texts !== undefined) level.texts = list(v.texts, 80).map(item => {
    const t = object(item), w = num(t.w, 40, 2000), h = num(t.h, 24, 1200)
    if (typeof t.text !== 'string' || t.text.length > 1000 || !['left', 'center', 'right'].includes(t.align as string)) fail()
    if (t.style !== undefined && t.style !== 'official' && t.style !== 'graffiti' && t.style !== 'lab-stamp' && t.style !== 'terminal') fail()
    const text: WallText = { ...objectName(t), x: num(t.x, -1000, width), y: num(t.y, -600, levelHeight(level)), w, h,
      text: t.text as string, fontSize: num(t.fontSize, 12, 96), align: t.align as WallText['align'],
      ...(t.style === undefined ? {} : { style: t.style as WallText['style'] }),
      ...(t.rotation === undefined ? {} : { rotation: num(t.rotation, -180, 180) }) }
    const b = wallTextBounds(text)
    if (b.x < -.001 || b.y < -.001 || b.x + b.w > width + .001 || b.y + b.h > levelHeight(level) + .001) fail()
    return text
  })
  if (v.wallDoors !== undefined) level.wallDoors = list(v.wallDoors, MAX_WALL_DOORS).map(item => {
    const d = object(item)
    if (!WALL_DOOR_CONDITIONS.includes(d.condition as WallDoorCondition)) fail()
    if (d.frame !== undefined && d.frame !== 'bulkhead') fail()
    if (d.flipX !== undefined && typeof d.flipX !== 'boolean') fail()
    return { ...objectName(d), x: num(d.x, 0, width), y: num(d.y, 0, 6000), condition: d.condition as WallDoorCondition,
      ...(d.frame === undefined ? {} : { frame: 'bulkhead' as const }), ...(d.flipX === undefined ? {} : { flipX: d.flipX as boolean }) }
  })
  if (v.pipes !== undefined) level.pipes = list(v.pipes, MAX_WALL_PIPES).map(item => {
    const p = object(item)
    if (p.size !== undefined && !isPipeSize(p.size)) fail()
    const points = list(p.points, MAX_PIPE_POINTS).map(value => {
      const point = list(value, 2)
      return [num(point[0], 0, width), num(point[1], 0, 6000)] as [number, number]
    })
    // A pipe has two ends, and no length of it is empty.
    if (points.length < 2 || points.some((q, i) => i && q[0] === points[i - 1][0] && q[1] === points[i - 1][1])) fail()
    return { ...objectName(p), points, ...(p.size === undefined ? {} : { size: p.size as WallPipe['size'] }) }
  })
  if (v.loosePanels !== undefined) level.loosePanels = list(v.loosePanels, MAX_LOOSE_PANELS).map(item => {
    const m = object(item)
    if (m.hang !== undefined && !isPanelHang(m.hang)) fail()
    if (m.contents !== undefined && !isPanelContents(m.contents)) fail()
    if (m.leak !== undefined && typeof m.leak !== 'boolean') fail()
    // Either corner, services and no leak are the defaults, saved by leaving the field out.
    return { ...objectName(m), x: num(m.x, 0, width), y: num(m.y, 0, 6000), ...(m.hang === undefined ? {} : { hang: m.hang as LoosePanel['hang'] }),
      ...(m.contents !== undefined && m.contents !== 'services' ? { contents: m.contents as NonNullable<LoosePanel['contents']> } : {}),
      ...(m.leak ? { leak: true as const } : {}) }
  })
  if (v.stripes !== undefined) level.stripes = list(v.stripes, MAX_WALL_STRIPES).map(item => {
    const b = object(item)
    if (b.lean !== undefined && b.lean !== 'left') fail()
    const band: WallStripes = { ...objectName(b), x: num(b.x, 0, width), y: num(b.y, 0, 6000), w: num(b.w, WALL_STRIPES_MIN.w, width), h: num(b.h, WALL_STRIPES_MIN.h, 6000),
      ...(b.lean === undefined ? {} : { lean: 'left' as const }) }
    if (band.x + band.w > width + .001) fail()
    return band
  })
  if (v.gravityPlates !== undefined) level.gravityPlates = list(v.gravityPlates, MAX_GRAVITY_PLATES).map(item => {
    const p = object(item)
    if (typeof p.id !== 'string' || !p.id.trim() || p.id.length > 100) return fail()
    if (p.power !== undefined && p.power !== 'always' && p.power !== 'switched') return fail()
    if (p.ceiling !== undefined && typeof p.ceiling !== 'boolean') return fail()
    if (p.effect !== undefined && p.effect !== 'water') return fail()
    if (p.facing !== undefined && (p.facing !== 'left' && p.facing !== 'right' || p.ceiling !== undefined || p.effect !== undefined)) return fail()
    const w = num(p.w, 40, width), h = num(p.h, 40, 6000)
    const settings = parseSwitchSettings(p, fail), water = p.effect === 'water'
    if (!water && ['waterLevel', 'waterMinLevel', 'waterRate', 'waterDrainRate', 'fill', 'drain'].some(key => p[key] !== undefined)) return fail()
    const minimum = p.waterMinLevel === undefined ? 0 : num(p.waterMinLevel, 0, 100)
    const control = (value: unknown) => {
      const input = object(value)
      if (input.relay !== undefined || input.targets !== undefined) return fail()
      return parseSwitchSettings(input, fail)
    }
    return { ...objectName(p), ...(water ? settings.wireTerminal ? { wireTerminal: settings.wireTerminal } : {} : settings), id: p.id,
      x: num(p.x, 0, width - w), y: num(p.y, 0, levelHeight(level) - h), w, h, gravity: p.effect === 'water' ? -1 : num(p.gravity, -3, 3),
      ...(p.effect === undefined ? {} : { effect: p.effect as 'water' }),
      ...(p.waterLevel === undefined ? {} : { waterLevel: num(p.waterLevel, minimum, 100) }),
      ...(p.waterMinLevel === undefined ? {} : { waterMinLevel: minimum }),
      ...(p.waterRate === undefined ? {} : { waterRate: num(p.waterRate, .1, 100) }),
      ...(p.waterDrainRate === undefined ? {} : { waterDrainRate: num(p.waterDrainRate, .1, 100) }),
      ...(p.fill === undefined ? {} : { fill: control(p.fill) }), ...(p.drain === undefined ? {} : { drain: control(p.drain) }),
      ...(water || p.ceiling === undefined ? {} : { ceiling: p.ceiling as boolean }), ...(water || p.power === undefined ? {} : { power: p.power as PowerMode }),
      ...(p.facing === undefined ? {} : { facing: p.facing as 'left' | 'right' }) }
  })
  // Water floats bodies upright; a sideways field may not share its rectangle.
  const waterRects = level.gravityPlates?.filter(p => p.effect === 'water') ?? []
  for (const p of level.gravityPlates ?? []) if (p.facing && waterRects.some(w => p.x < w.x + w.w && w.x < p.x + p.w && p.y < w.y + w.h && w.y < p.y + p.h)) fail()
  if (v.forceFields !== undefined) level.forceFields = list(v.forceFields, MAX_FORCE_FIELDS).map(item => {
    const field = object(item)
    if (typeof field.id !== 'string' || !field.id.trim() || field.id.length > 100) return fail()
    if (field.orientation !== 'horizontal' && field.orientation !== 'vertical') return fail()
    if (field.power !== undefined && field.power !== 'always' && field.power !== 'switched') return fail()
    if (field.mode !== undefined && field.mode !== 'player' && field.mode !== 'objects') return fail()
    const horizontal = field.orientation === 'horizontal'
    const w = num(field.w, horizontal ? FORCE_FIELD_MIN_LENGTH : FORCE_FIELD_THICKNESS, horizontal ? width : FORCE_FIELD_THICKNESS)
    const h = num(field.h, horizontal ? FORCE_FIELD_THICKNESS : FORCE_FIELD_MIN_LENGTH, horizontal ? FORCE_FIELD_THICKNESS : levelHeight(level))
    return { ...objectName(field), ...parseSwitchSettings(field, fail), id: field.id,
      x: num(field.x, 0, width - w), y: num(field.y, 0, levelHeight(level) - h), w, h, orientation: field.orientation,
      ...(field.mode === undefined ? {} : { mode: field.mode }),
      ...(field.power === undefined ? {} : { power: field.power as PowerMode }) }
  })
  if (v.wallLights !== undefined) level.wallLights = list(v.wallLights, MAX_WALL_LIGHTS).map(item => {
    const light = object(item)
    if (typeof light.id !== 'string' || !light.id.trim() || light.id.length > 100) return fail()
    return { ...objectName(light), ...parseSwitchSettings(light, fail), id: light.id,
      x: num(light.x, WALL_LIGHT_RADIUS, width - WALL_LIGHT_RADIUS), y: num(light.y, WALL_LIGHT_RADIUS, levelHeight(level) - WALL_LIGHT_RADIUS) }
  })
  if (v.floatSwitches !== undefined) level.floatSwitches = list(v.floatSwitches, MAX_FLOAT_SWITCHES).map(item => {
    const f = object(item)
    if (typeof f.id !== 'string' || !f.id.trim() || f.id.length > 100 || f.power !== undefined || f.relay !== undefined || f.switchLogic !== undefined || f.switchReversed !== undefined) return fail()
    if (f.activeWhen !== undefined && f.activeWhen !== 'raised' && f.activeWhen !== 'lowered') return fail()
    for (const key of ['flipX', 'startsRaised']) if (f[key] !== undefined && typeof f[key] !== 'boolean') return fail()
    const definition: FloatSwitch = { ...objectName(f), ...parseWallWiring(f, fail), id: f.id, x: num(f.x, 0, width), y: num(f.y, 0, levelHeight(level)),
      armLength: num(f.armLength, 40, 400), size: num(f.size, 20, 100), targets: parseSwitchSettings(f, fail).targets ?? [],
      ...(f.travelAngle === undefined ? {} : { travelAngle: num(f.travelAngle, 10, 80) }),
      ...(f.activeWhen === undefined ? {} : { activeWhen: f.activeWhen as 'raised' | 'lowered' }),
      ...(f.flipX === undefined ? {} : { flipX: f.flipX as boolean }), ...(f.startsRaised === undefined ? {} : { startsRaised: f.startsRaised as boolean }) }
    const b = floatSwitchBounds(definition)
    if (b.x < 0 || b.y < 0 || b.x + b.w > width || b.y + b.h > levelHeight(level)) return fail()
    return definition
  })
  // A sensor input like a float switch: it has no power, relay or logic of its own.
  if (v.levelGauges !== undefined) level.levelGauges = list(v.levelGauges, MAX_LEVEL_GAUGES).map(item => {
    const g = object(item)
    if (typeof g.id !== 'string' || !g.id.trim() || g.id.length > 100 || g.power !== undefined || g.relay !== undefined || g.switchLogic !== undefined || g.switchReversed !== undefined) return fail()
    let definition: LevelGauge
    if (g.low !== undefined || g.high !== undefined) {
      // Two marks, each its own contact: the forms are exclusive.
      if (g.y !== undefined || g.targets !== undefined || g.activeWhen !== undefined) return fail()
      const mark = (value: unknown) => {
        const m = object(value)
        if (Object.keys(m).some(key => key !== 'y' && key !== 'targets')) return fail()
        return { y: num(m.y, 0, levelHeight(level)), targets: parseSwitchSettings({ targets: m.targets }, fail).targets ?? [] }
      }
      const low = mark(g.low), high = mark(g.high)
      if (high.y > low.y - MIN_MARK_GAP) return fail()
      definition = { ...objectName(g), ...parseWallWiring(g, fail), id: g.id, x: num(g.x, 0, width), low, high }
    } else {
      if (g.activeWhen !== undefined && g.activeWhen !== 'above' && g.activeWhen !== 'below') return fail()
      definition = { ...objectName(g), ...parseWallWiring(g, fail), id: g.id, x: num(g.x, 0, width), y: num(g.y, 0, levelHeight(level)),
        targets: parseSwitchSettings(g, fail).targets ?? [], ...(g.activeWhen === undefined ? {} : { activeWhen: g.activeWhen as 'above' | 'below' }) }
    }
    if (!levelGaugeFits(definition, width, levelHeight(level))) return fail()
    return definition
  })
  if (v.logicRelays !== undefined) level.logicRelays = list(v.logicRelays, MAX_LOGIC_RELAYS).map(item => {
    const relay = object(item)
    if (typeof relay.id !== 'string' || !relay.id.trim() || relay.id.length > 100 || relay.relay !== undefined || relay.power !== undefined) return fail()
    return { ...objectName(relay), ...parseSwitchSettings(relay, fail), id: relay.id,
      x: num(relay.x, LOGIC_RELAY_WIDTH / 2, width - LOGIC_RELAY_WIDTH / 2),
      y: num(relay.y, LOGIC_RELAY_HEIGHT / 2, levelHeight(level) - LOGIC_RELAY_HEIGHT / 2) }
  })
  if (v.environment !== undefined) {
    if (level.version !== 2) throw new Error('Landscapes require a version 2 level file.')
    level.environment = parseEnvironment(v.environment, width, levelHeight(level))
  }
  if (level.version === 2) level.lighting = parseLighting(v.lighting)
  if (v.editorGroups !== undefined) level.editorGroups = parseEditorGroups(v.editorGroups, level)
  // Older pools were wired like gravity devices. Water is now a passive region;
  // remove those obsolete connections before validating the remaining circuit.
  for (const plate of level.gravityPlates ?? []) if (plate.effect === 'water') removeSwitchTarget(level, plate.id)
  if (level.version === 2) {
    const issues = lightingProblems(level)
    if (issues.length) throw new Error(issues[0])
  }
  const ids = [...level.floatSwitches ?? [], ...level.levelGauges ?? [], ...level.logicRelays ?? [], ...level.mechanisms ?? [], ...level.lighting?.lights ?? [], ...level.wallLights ?? [], ...level.gravityPlates ?? [], ...level.forceFields ?? [], ...(level.goal?.id ? [level.goal] : []),
    ...level.climbables.ropes.flatMap(rope => rope.release ? [rope.release] : []),
    // Switched doors and bulkheads are wired by their own IDs.
    ...[...level.courseDoors ?? [], ...level.bulkheads ?? []].filter(door => door.power === 'switched')].map(item => item.id)
  for (const p of level.gravityPlates ?? []) if (p.effect === 'water') ids.push(waterControlId(p.id, 'fill'), waterControlId(p.id, 'drain'))
  if (new Set(ids).size !== ids.length) fail()
  // Legacy version-1 trigger references remain editor validation, as before.
  const wiring = switchWiringProblems(level, level.version === 2)
  if (wiring.length) throw new Error(wiring[0])
  return level
}
