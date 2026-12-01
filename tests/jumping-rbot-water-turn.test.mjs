import test from 'node:test'
import assert from 'node:assert/strict'
import { stepPlayer, NEUTRAL_INPUT, STEP } from '../src/games/jumping/model.ts'
import { createGravityField, updateGravityField } from '../src/games/jumping/gravity.ts'
import { presentedAthletePose } from '../src/games/jumping/athlete.ts'
import { repulsorBotPose } from '../src/games/jumping/repulsorBotRig.ts'
import { createRepulsorActor, repulsorBotHand } from '../src/games/jumping/repulsorBot.ts'
import { robotHeadlightPose } from '../src/games/jumping/robotHeadlight.ts'
import { bodySize } from '../src/games/jumping/sizeFrame.ts'

for (const dt of [STEP, 1 / 30]) for (const side of [-1, 1])
test(`swimming Rbot turns retain native joints, palms and emitter alignment (${side}, ${dt})`, () => {
  const field = createGravityField()
  updateGravityField(field, [{ id: 'pool', x: 0, y: 400, w: 3000, h: 1200, effect: 'water' }], new Map(), true)
  for (const depth of [450, 1000]) {
    const actor = createRepulsorActor(1500, depth); actor.grounded = false; actor.facing = side
    const bot = { actor, facing: side, x: actor.x, y: actor.y, phase: 'chase' }
    for (const [seconds, move] of [[1, side], [.8, -side], [.25, side], [1, -side]])
      for (let frame = 0; frame < Math.round(seconds / dt); frame++) {
        stepPlayer(actor, { ...NEUTRAL_INPUT, move }, dt, [], undefined, undefined, undefined, field)
        Object.assign(bot, { x: actor.x, y: actor.y, facing: actor.facing })
        const before = structuredClone(actor), native = presentedAthletePose(actor), pose = repulsorBotPose(actor)
        // Rbot's build is cosmetic: every joint, wrist and palm is the shared solved stroke's, in water and out.
        for (const name of ['hip', 'waist', 'shoulder']) assert.deepEqual(pose[name], native[name])
        for (const name of ['frontArm', 'backArm']) assert.deepEqual(pose[name], native[name])
        // Poses are in Rbot's own units; its muzzle and lamp are in the world, at its size.
        const arm = pose[actor.facing < 0 ? 'backArm' : 'frontArm'], palm = arm.hand ?? arm.end, muzzle = repulsorBotHand(bot), size = bodySize(actor)
        assert.ok(Math.abs(muzzle.from[0] - actor.x - palm[0] * actor.facing * size) < 1e-8)
        assert.ok(Math.abs(muzzle.from[1] - actor.y - palm[1] * size) < 1e-8)
        const lamp = robotHeadlightPose(bot)
        assert.ok(Math.abs(lamp.x - actor.x - (pose.head[0] + 11) * actor.facing * size) < 1e-8)
        assert.deepEqual(actor, before, 'presentation does not alter movement or turn state')
      }
  }
})
