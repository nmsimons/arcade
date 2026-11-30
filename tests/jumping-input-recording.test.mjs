import test from 'node:test'
import assert from 'node:assert/strict'
import { createRun, stepRun } from '../src/games/jumping/challenge.ts'
import { createInputRecorder, inputRecording, recordingFileName, recordStep, replayRecording } from '../src/games/jumping/inputRecording.ts'
import { blankTrial, parseLevel } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT } from '../src/games/jumping/model.ts'

// Input recordings of real play (inputRecording.ts): every physics step's controls from the entrance, replayed exactly.
const level = parseLevel({ ...blankTrial(), id: 'flat', name: 'Flat Out!', platforms: [{ x: 600, y: 820, w: 200, h: 100 }] })
/** The game's controls: every NEUTRAL_INPUT key defined, aim and swim always numbers, as UntitledJumpingGame builds them. */
const controls = (more = {}) => ({ ...NEUTRAL_INPUT, interact: false, use: false, aimX: 0, aimY: 0, swimVertical: 0, jumpStrength: undefined, ...more })
function play(recorder, run) {
  const steps = [...Array(200).fill(controls()), ...Array(300).fill(controls({ move: 1, aimX: 1 })), ...Array(24).fill(controls({ move: 1, aimX: 1, jump: true })),
    ...Array(200).fill(controls({ move: .3, aimX: 1, climb: true })), ...Array(120).fill(controls({ move: -1, aimX: -1 }))]
  for (const input of steps) { recordStep(recorder, run, input); stepRun(run, input) }
}

test('a recording run-length encodes each step’s controls from the entrance, as they differ from NEUTRAL_INPUT', () => {
  const recorder = createInputRecorder(), run = createRun(level)
  play(recorder, run)
  const recording = inputRecording(recorder, new Date('2026-11-29T18:00:00Z'))
  assert.equal(recording.frames, 844)
  assert.equal(recording.trace.reduce((sum, step) => sum + step.frames, 0), 844)
  assert.deepEqual(recording.trace[0], { frames: 200, input: { aimX: 0, aimY: 0, swimVertical: 0, interact: false, use: false } }, 'keys a replay would not restore are kept')
  assert.deepEqual(recording.trace[1].input, { move: 1, aimX: 1, aimY: 0, swimVertical: 0, interact: false, use: false })
  assert.equal(recordingFileName(recording), 'flat-out-2026-11-29T18-00-00-000Z.recording.json')
  // A new run, as after Restart, starts a new recording.
  const again = createRun(level)
  recordStep(recorder, again, controls())
  assert.equal(inputRecording(recorder).frames, 1)
})

test('replaying a saved recording ends exactly where play did', () => {
  const recorder = createInputRecorder(), run = createRun(level)
  play(recorder, run)
  const saved = JSON.parse(JSON.stringify(inputRecording(recorder)))
  assert.ok(Math.abs(run.player.x - level.entrance.x) > 100, `the play went somewhere (x ${run.player.x.toFixed(1)})`)
  const replay = replayRecording(level, saved)
  assert.deepEqual([replay.player.x, replay.player.y, replay.player.vx, replay.player.vy, replay.elapsed], [run.player.x, run.player.y, run.player.vx, run.player.vy, run.elapsed])
  assert.deepEqual(saved.player, { x: run.player.x, y: run.player.y })
})
