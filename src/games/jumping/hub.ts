import { drawDoorway, entranceDoor, entranceFits } from './goal.ts'
import { drawExitGate, exitSign, exitSignBounds } from './exitGate.ts'
import type { NamedObject } from './objectNames.ts'
import type { Platform } from './model.ts'
import { drawWallTexts } from './wallText.ts'
import { drawEvaluationBoard, drawPlacard } from './facilityScreens.ts'
import { wallWear } from './wallWear.ts'
import { nightModeEnabled } from './ambientLight.ts'
import { hasRegionLighting } from './environment.ts'
import { terrainRegionLighting } from './terrainRegionLighting.ts'
import type { JumpLevel } from './level.ts'
import type { WallText } from './wallText.ts'
import type { WorldPaint } from './worldPaint.ts'
import type { Grade } from './grading.ts'

import { coursePassed, gradeGateBounds } from './hubRules.ts'
import type { Bulkhead, CourseDoor, GradeGate } from './hubRules.ts'
export * from './hubRules.ts'

/** Studio artwork only, like a logic relay: invisible during play. */
export function drawGradeGate(ctx: CanvasRenderingContext2D, gate: GradeGate, active: boolean) {
  const b = gradeGateBounds(gate)
  ctx.save()
  ctx.fillStyle = active ? '#d9e7d3' : '#eeeee6'; ctx.strokeStyle = '#60826a'; ctx.lineWidth = 2
  ctx.fillRect(b.x + 6, b.y + 2, b.w - 12, b.h - 4); ctx.strokeRect(b.x + 6, b.y + 2, b.w - 12, b.h - 4)
  ctx.beginPath(); ctx.moveTo(b.x, gate.y); ctx.lineTo(b.x + 6, gate.y); ctx.moveTo(b.x + b.w - 6, gate.y); ctx.lineTo(b.x + b.w, gate.y); ctx.stroke()
  ctx.fillStyle = '#365541'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(`${gate.switchReversed ? '¬' : ''}AVG ≥ ${gate.grade.toUpperCase()}`, gate.x, gate.y)
  ctx.restore()
}
/** A wall display of the evaluation's progress. Nothing on it is selectable. */
export interface EvaluationBoard extends NamedObject { id: string; x: number; y: number; w: number; h: number }

export type HubDoor = { kind: 'course'; door: CourseDoor } | { kind: 'bulkhead'; door: Bulkhead }
/**
 * A hub run's link to the facility. The facility sets which doors are open and
 * the placard text; the run reports the door taken.
 */
export interface HubState {
  /** Level door placards and evaluation boards, by ID: lines of data on a screen. */
  open: Set<string>; placards: Map<string, string[]>
  /** The lettering above each level door and bulkhead, by ID: where it leads. */
  signs: Map<string, string>
  /** Switched doors and bulkheads the facility lets open: each is open while its wiring is on. */
  switched: Set<string>
  /** Best grades of the courses behind this area's doors, by course ID, for door switches and grade averages. */
  grades: Map<string, Grade>
  /** The areas beyond this area's bulkheads that are complete, by level ID, for bulkhead switches. */
  complete: Set<string>
  climbHeld: boolean; departure: HubDoor | null
}
export const createHubState = (): HubState => ({ open: new Set(), placards: new Map(), signs: new Map(), switched: new Set(), grades: new Map(), complete: new Set(), climbHeld: true, departure: null })

/** Doors share the entrance's 40-by-80 doorway and its flat-sill rule. */
export const hubDoorBounds = entranceDoor
export const hubDoorFits = (door: Pick<CourseDoor, 'x' | 'y'>, terrain: readonly Platform[], width: number, height: number) => entranceFits(door, terrain, width, height)
/**
 * A placard, the screen of the level's data, hangs on the wall to the right of its level door. The Exit has none:
 * whether it is open says everything. This is the most room it takes: its cabinet fits its three lines
 * (facilityScreens.ts `placardCabinet`), this size at a narrow hub's closer camera and about 120 by 63 at the usual
 * one, short of the next door 240 units on and, at the Gravity hub's camera, of its rooms' walls.
 */
export const placardBounds = (door: Pick<CourseDoor, 'x' | 'y'>) => ({ x: door.x + 32, y: door.y - 80, w: 135, h: 70 })
/** A bulkhead's destination is lettered on the wall above its striped lintel, centered on the doorway. */
export const bulkheadSignBounds = (door: Pick<Bulkhead, 'x' | 'y'>) => ({ x: door.x - 150, y: door.y - 117, w: 300, h: 24 })
/** A level door's level is lettered above its lighter frame the same way, and the Exit's larger. */
export const courseDoorSignBounds = (door: Pick<CourseDoor, 'x' | 'y' | 'dispatch'>) => door.dispatch ? exitSignBounds(door) : ({ x: door.x - 150, y: door.y - 109, w: 300, h: 22 })

/**
 * Each door's lettering, kept while the door stays where it is and says the same. Wall text keeps its line layout
 * and its raster by the WallText object (wallText.ts, subpixelRaster.ts), so a sign made afresh every frame measured
 * and drew its lettering anew every frame.
 */
const doorSigns = new WeakMap<object, { key: string; sign: WallText }>()
function doorSign(door: Pick<CourseDoor, 'x' | 'y'> & { dispatch?: boolean }, kind: 'bulkhead' | 'door', text: string, make: () => WallText) {
  const key = `${kind}:${door.x},${door.y},${!!door.dispatch}:${text}`, cached = doorSigns.get(door)
  if (cached?.key === key) return cached.sign
  const sign = make()
  doorSigns.set(door, { key, sign })
  return sign
}
/**
 * A door's name is what the player steers by, so at night it is lettered in a pale ink that keeps its own colour
 * in a lamp's light and out of it: at least 3 to 1 against the wall either way, in every renderer. The day ink,
 * shaded with the wall, fell to about 1.5 to 1.
 */
export const NIGHT_SIGN_COLOR = '#c4cfc6'
/** Door and bulkhead lettering is painted on the wall and stays when the door is shut. */
export function bulkheadSign(door: Pick<Bulkhead, 'x' | 'y'>, text: string): WallText {
  return doorSign(door, 'bulkhead', text, () => ({ ...bulkheadSignBounds(door), text, fontSize: 18, align: 'center', style: 'official', nightInk: NIGHT_SIGN_COLOR }))
}
export function courseDoorSign(door: Pick<CourseDoor, 'x' | 'y' | 'dispatch'>, text: string): WallText {
  return doorSign(door, 'door', text, () => door.dispatch ? { ...exitSign(door, text), nightInk: NIGHT_SIGN_COLOR } : { ...courseDoorSignBounds(door), text, fontSize: 16, align: 'center', style: 'official', nightInk: NIGHT_SIGN_COLOR })
}
/** A facility area's doors and boards, and what ages them: its ID, stains and water. */
export type HubArt = { courseDoors?: CourseDoor[]; bulkheads?: Bulkhead[]; evaluationBoards?: EvaluationBoard[]; lighting?: JumpLevel['lighting']; environment?: JumpLevel['environment'] } & NonNullable<Parameters<typeof wallWear>[0]>
/**
 * Doors sit in the back wall with no collision. An open door is a dark doorway;
 * a locked one stays shut. Every door has where it leads lettered above it, and
 * a level door has a placard screen of its level's data beside it. Bulkheads
 * carry a heavier frame and a striped lintel, and the Exit is a bigger, heavier
 * bulkhead, lettered larger (exitGate.ts). The editor shows every door open.
 * Its placards and lettering come from the hub state when the studio supplies
 * them, or else name the destination.
 */
export function drawHubDoors(ctx: CanvasRenderingContext2D, level: HubArt, hub: HubState | undefined, editor: boolean, paint: WorldPaint) {
  // Evaluation boards and placards are plain cabinets (facilityScreens.ts).
  for (const board of level.evaluationBoards ?? []) drawEvaluationBoard(ctx, board, hub?.placards.get(board.id) ?? (editor ? [board.name ?? 'EVALUATION'] : []), paint)
  const doors = [...level.courseDoors ?? [], ...level.bulkheads ?? []]
  for (const door of doors) {
    const b = hubDoorBounds(door), open = editor || !!hub?.open.has(door.id), bulkhead = 'to' in door, frame = bulkhead ? 7 : 3
    if (!bulkhead && door.dispatch) { drawExitGate(ctx, door, open, paint); continue }
    paint(ctx, 0, () => {
      ctx.fillStyle = bulkhead ? '#5c6460' : '#9aa19c'; ctx.fillRect(b.x - frame, b.y - frame, b.w + frame * 2, b.h + frame)
      if (bulkhead) for (let x = b.x - frame, i = 0; x < b.x + b.w + frame; x += 8, i++) {
        ctx.fillStyle = i % 2 ? '#2f3431' : '#d9b545'; ctx.fillRect(x, b.y - frame, Math.min(8, b.x + b.w + frame - x), 4)
      }
      if (!open) {
        ctx.fillStyle = bulkhead ? '#424a46' : '#4a5450'; ctx.fillRect(b.x, b.y, b.w, b.h)
        ctx.fillStyle = '#00000030'; ctx.fillRect(b.x + b.w / 2 - .5, b.y, 1, b.h)
      }
    })
    if (open) paint(ctx, 0, () => drawDoorway(ctx, b, 1))
  }
  // A switched level door's placard goes dark while the door is shut, like a locked door's.
  const screen = (door: CourseDoor) => !editor && hub?.switched.has(door.id) && !hub.open.has(door.id) ? [] : hub?.placards.get(door.id) ?? []
  const sign = (door: CourseDoor | Bulkhead) => hub?.signs.get(door.id) ?? (editor ? 'course' in door ? door.course || 'NO LEVEL' : door.to || 'NOWHERE' : '')
  // Each placard is a small cabinet with a lamp: green once its course is passed (facilityScreens.ts).
  for (const door of level.courseDoors ?? []) if (!door.dispatch)
    drawPlacard(ctx, { id: door.id, ...placardBounds(door) }, screen(door), coursePassed(hub?.grades.get(door.course) ?? null), paint)
  // A door with nowhere to lead has no lettering.
  drawDoorSigns(ctx, level, sign, !editor, paint)
}
/** Letters every door's name, each in the ink of the room it is in. The studio shows a level by day. */
export function drawDoorSigns(ctx: CanvasRenderingContext2D, level: HubArt, name: (door: CourseDoor | Bulkhead) => string, lit: boolean, paint: WorldPaint) {
  for (const text of [...(level.courseDoors ?? []).map(door => courseDoorSign(door, name(door))), ...(level.bulkheads ?? []).map(door => bulkheadSign(door, name(door)))]) {
    if (text.text) drawWallTexts(ctx, [text], lit && nightAt(level, text), paint)
  }
}
/** Whether a fixed thing on the wall stands in the dark: in a night room, or in the night part of a room lit by regions. */
const nightAt = (level: HubArt, bounds: { x: number; y: number; w: number; h: number }) => nightModeEnabled(level.lighting)
  && (!hasRegionLighting(level.environment) || terrainRegionLighting(level.environment!, bounds) === 'night')
