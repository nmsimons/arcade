import type { NamedObject } from './objectNames.ts'
import type { SwitchSettings } from './switchPower.ts'
import type { Grade } from './grading.ts'

export const MAX_COURSE_DOORS = 60, MAX_BULKHEADS = 12, MAX_EVALUATION_BOARDS = 4
/** A grade average's threshold: `a` is an A average, `d` a D or better. */
export type GradeLetter = 'a' | 'b' | 'c' | 'd'
export const GRADE_LETTERS: readonly GradeLetter[] = ['a', 'b', 'c', 'd']
/**
 * Doors open like a switched exit: always, or with `power: 'switched'` only
 * while their wiring is on, by its Logic and Reversed settings.
 */
export interface DoorPower extends Pick<SwitchSettings, 'switchLogic' | 'switchReversed'> { power?: 'switched' }
/**
 * A door in a hub's back wall that leads into one course, and goes by that
 * course's name. It is also a switch: on once the course is passed, at D or
 * better. `targets` lists what it switches. The robot comes back out of
 * `returnsTo`, another door or bulkhead in this area, or else this door. The
 * `dispatch` door is the facility's Exit, to the final course: a heavier
 * bulkhead lettered EXIT (exitGate.ts), released once the evaluation is complete, and
 * not itself part of the evaluation.
 */
export interface CourseDoor extends DoorPower, Pick<SwitchSettings, 'targets'> { id: string; x: number; y: number; course: string; returnsTo?: string; dispatch?: true }
/**
 * A door between facility areas; `to` is the level ID of the area it opens onto,
 * and it goes by that area's name. It is also a switch: on once that area is
 * complete (see areaComplete). The robot steps out of `arrivesAt`,
 * a door or bulkhead in that area, or else the bulkhead there that leads back.
 */
export interface Bulkhead extends DoorPower, Pick<SwitchSettings, 'targets'> { id: string; x: number; y: number; to: string; arrivesAt?: string }
/**
 * A studio-only node that averages the best grades of level doors in its
 * facility area and switches its targets while the average reaches `grade`.
 * Grades score A 4, B 3, C 2 and D 1; an F or a course not yet finished scores 0.
 */
export interface GradeGate extends NamedObject, SwitchSettings { id: string; x: number; y: number; doors: string[]; grade: GradeLetter }
export const MAX_GRADE_GATES = 20, GRADE_GATE_WIDTH = 72, GRADE_GATE_HEIGHT = 40
export const gradeGateBounds = (gate: Pick<GradeGate, 'x' | 'y'>) => ({ x: gate.x - GRADE_GATE_WIDTH / 2, y: gate.y - GRADE_GATE_HEIGHT / 2, w: GRADE_GATE_WIDTH, h: GRADE_GATE_HEIGHT })
const POINTS: Record<Grade, number> = { A: 4, B: 3, C: 2, D: 1, F: 0 }
/** Grade points for averages: A 4, B 3, C 2, D 1, and 0 for an F or no finish. */
export const gradePoints = (grade: Grade | null) => grade ? POINTS[grade] : 0
/** A level door's switch is on once its course is passed: at D or better, or a completed untimed level. */
export const coursePassed = (grade: Grade | null) => gradePoints(grade) > 0
/** A course's best grade, or null before its first finish. A completed untimed level counts as an A. */
export type CourseGrade = (course: string) => Grade | null
/** What a facility area's switches read from the save: courses' best grades, and which areas are complete. */
export interface FacilityRecords { levelsCompleted: number; grade: CourseGrade; complete: (area: string) => boolean }
/** Allow one unfinished course per area. A lone course must still be passed. */
export const areaPassTarget = (total: number) => total > 1 ? total - 1 : total

/** A second door to the same course adds no requirement. Dispatch is the way out. */
export function areaCourses(area: { courseDoors?: readonly CourseDoor[] }) {
  return [...new Set((area.courseDoors ?? []).flatMap(door => door.course && !door.dispatch ? [door.course] : []))]
}

export function areaComplete(area: { courseDoors?: readonly CourseDoor[] }, grade: CourseGrade) {
  const courses = areaCourses(area)
  return courses.filter(course => coursePassed(grade(course))).length >= areaPassTarget(courses.length)
}
export function gradeGateActive(gate: GradeGate, doors: readonly CourseDoor[], grade: CourseGrade) {
  const inputs = gate.doors.flatMap(id => doors.filter(door => door.id === id))
  const active = inputs.length > 0 && inputs.reduce((sum, door) => sum + gradePoints(grade(door.course)), 0) / inputs.length >= gradePoints(gate.grade.toUpperCase() as Grade) - 1e-9
  return gate.switchReversed ? !active : active
}
