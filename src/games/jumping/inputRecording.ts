import { createRun, stepRun } from './challenge.ts'
import type { Run, RunLevel } from './challenge.ts'
import { NEUTRAL_INPUT, STEP } from './model.ts'
import type { JumpInput } from './model.ts'

/**
 * Input recordings of real play, for regression tests (docs/jumping-levels.md, Recording a run). The game steps
 * its physics at a fixed STEP, so the controls held at each step, replayed from the same start, reproduce the
 * run exactly. A recording starts as the run is created, at its entrance, and holds every step's controls,
 * run-length encoded, each as the difference from NEUTRAL_INPUT, so `{ ...NEUTRAL_INPUT, ...input }` gives back
 * exactly the controls played. Development builds only.
 */
export interface InputRecording {
  format: 'jumping-input-recording'; version: 1
  /** The level's ID and name, and when it was recorded. */
  level: string; levelName: string; recorded: string
  /** Replay from a fresh run, stepping its entrance too (`replayRecording`), one STEP per frame. */
  start: 'entrance'; step: number
  /** Where play stood when it was saved: a replay must end exactly there. */
  frames: number; finished: boolean; elapsed: number; player: { x: number; y: number }
  trace: { frames: number; input: Partial<JumpInput> }[]
}
export interface InputRecorder { run: Run | null; frames: number; trace: InputRecording['trace'] }
export const createInputRecorder = (): InputRecorder => ({ run: null, frames: 0, trace: [] })

/**
 * The controls as they differ from NEUTRAL_INPUT: every defined value a replay would not restore, such as `aimX`
 * of 0, which NEUTRAL_INPUT leaves out. (The game defines every NEUTRAL_INPUT key, so none is left undefined.)
 */
function difference(input: JumpInput) {
  const neutral = NEUTRAL_INPUT as unknown as Record<string, unknown>, out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) if (value !== undefined && neutral[key] !== value) out[key] = value
  return out as Partial<JumpInput>
}
const same = (a: Partial<JumpInput>, b: Partial<JumpInput>) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof JumpInput>
  for (const key of keys) if (a[key] !== b[key]) return false
  return true
}
/** Record one physics step of `run`: call it with the controls just before `stepRun`. A new run starts afresh. */
export function recordStep(recorder: InputRecorder, run: Run, input: JumpInput) {
  if (recorder.run !== run) Object.assign(recorder, { run, frames: 0, trace: [] })
  const step = difference(input), last = recorder.trace.at(-1)
  if (last && same(last.input, step)) last.frames++
  else recorder.trace.push({ frames: 1, input: step })
  recorder.frames++
}
/** The recording of the recorder's run so far, or null before it has one. */
export function inputRecording(recorder: InputRecorder, now = new Date()): InputRecording | null {
  const run = recorder.run
  if (!run || !recorder.frames) return null
  return { format: 'jumping-input-recording', version: 1, level: run.level.id, levelName: run.level.name, recorded: now.toISOString(),
    start: 'entrance', step: STEP, frames: recorder.frames, finished: run.finished, elapsed: run.elapsed, player: { x: run.player.x, y: run.player.y },
    trace: recorder.trace.map(({ frames, input }) => ({ frames, input: { ...input } })) }
}
/** Replay a recording on `level` from a fresh run, as the game played it. */
export function replayRecording(level: RunLevel, recording: Pick<InputRecording, 'trace'>, onStep?: (run: Run) => void) {
  const run = createRun(level)
  for (const { frames, input } of recording.trace) for (let i = 0; i < frames && !run.finished; i++) {
    stepRun(run, { ...NEUTRAL_INPUT, ...input }, STEP)
    onStep?.(run)
  }
  return run
}
/** A file name for the recording: the level's name, then when it was recorded. */
export const recordingFileName = (recording: InputRecording) =>
  `${recording.levelName.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'level'}-${recording.recorded.replace(/[:.]/g, '-')}.recording.json`
