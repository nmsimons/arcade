import { traceScript } from './jumping-golden.mjs'

// Name the columns of physicsProjection for diagnostics. Nested arrays keep their indices.
const actor = 'x y vx vy facing grounded groundAngle coyote buffer jumpStrength jumpHeld jumpLift grabCooldown ladderJumpGrace wallJumpBuffer wallJump crouching crouch reach inverted gravity swimAcceleration waterJump waterPushOff sliding wallBrace hang mantle climbing pushRig freeFall shove stagger heldTool releaseTurn spawnX spawnY checkpoint ropes'.split(' ')
const fields = [
  ['player', actor],
  ['props', 'x y vx vy angle angularVelocity grounded gravity waterImmersion gadgetCooldown'.split(' ')],
  ['robots', 'x y vx angle facing phase time seesPlayer recoilVx fallVelocity deactivated aim shots rams actor'.split(' ')],
  ['mechanisms', ['x', 'y', 'direction', 'wait', 'active', 'safetyHold']],
  ['triggers', ['held', 'pressed', 'active']], ['forceFields', ['active', 'pending']],
  ['floatSwitches', ['raised', 'active']], ['water', ['level', 'pending', 'rise']],
  ['gadgets', 'held aiming angle blocked shots serial bolts'.split(' ')], ['pickups'],
  ['run', 'elapsed activeTime pickupTime coinsCollected timeStopRemaining timeFastRemaining empRemaining goalLit goalElapsed exit finished grade failed started'.split(' ')],
]

function field([group, ...path]) {
  const [name, columns] = fields[group]
  let label = name
  if (!['player', 'gadgets', 'run'].includes(name) && path.length) label += `[${path.shift()}]`
  if (columns?.[path[0]]) label += '.' + columns[path.shift()]
  if (label.endsWith('.actor') && actor[path[0]]) label += '.' + actor[path.shift()]
  return label + path.map(i => `[${i}]`).join('')
}

function difference(a, b, path = []) {
  if (a === b) return
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const mismatch = difference(a[i], b[i], [...path, i])
      if (mismatch) return mismatch
    }
  } else return `${field(path)} changed from ${JSON.stringify(a)} to ${JSON.stringify(b)}`
}

/** Only pay for detailed values on a mismatching route. Ticks are zero-based like --print. */
export function firstPhysicsDifference(base, candidate, { url, script }) {
  const before = []
  traceScript(base, url, script, { kinds: ['physics'], onTick: (tick, values) => { before[tick] = values.physics } })
  let first
  const { ticks } = traceScript(candidate, url, script, { kinds: ['physics'], onTick(tick, { physics }) {
    if (first || before[tick] === physics) return
    first = `tick ${tick}: ` + (before[tick] === undefined ? 'base ended' : difference(JSON.parse(before[tick]), JSON.parse(physics)))
  } })
  return first ?? (ticks < before.length ? `tick ${ticks}: candidate ended` : null)
}
