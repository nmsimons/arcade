import { bootTimes, cabBootTimes, frontDoor, rearOpening } from './boarding.ts'
import { leadPlant } from './ball.ts'
import { cabDoor, cabVisit } from './pickup.ts'
import {
  liftedAt,
  stowedAt,
  sliderOpen,
  cargoOpening,
  tailgate,
  throughDoor,
  transferDuration,
} from './supplies.ts'
import { crossingTime } from './pilot.ts'
import type { Flight } from './flight.ts'
import { loadFoley, recordings, type Foley } from './foley.ts'
import { pitch, practiceDecks, span } from './gym.ts'
import { rung } from './ladder.ts'
import { onDeck, onStreet, verge } from './roadSurface.ts'
import { pullSpan } from './ropeClimb.ts'
import { pads, randomStream, pierAt, onBank } from './valley.ts'
import { upstream, waterLevel } from './lake.ts'
import { mouth } from './canyon.ts'
import { besideTrack } from './canyonForest.ts'
import { footbridge, deck as plankHeight } from './footbridge.ts'

type Pilot = Flight['pilot']
type Play = (sound: Foley, time: number, volume: number, rate?: number) => void
const unit = (n: number) => Math.max(0, Math.min(n, 1))

// Only sample the ground at a contact. The lead boot may be on the
// boards while the trailing boot is still running through long grass.
export function soleSound(f: Flight, { x, y, z }: Pick<Pilot, 'x' | 'y' | 'z'> = f.pilot): Foley {
  if (f.rooms?.name) return 'boards'
  if (z < waterLevel(x, y, f.region) - 0.015) return 'scoop'
  for (const pad of f.region?.pads ?? pads)
    if (Math.abs(z - pad.z) < 0.21 && (x - pad.x) ** 2 + (y - pad.y) ** 2 < 6.7 ** 2)
      return pad.surface === 'grass' || pad.surface === 'gravel' ? pad.surface : 'tread'
  if (f.region) return f.region.footing?.(x, y, z) ?? 'grass'
  if (x >= mouth) {
    if (Math.abs(x - footbridge.x) <= footbridge.w && Math.abs(y - footbridge.y) <= footbridge.half &&
        Math.abs(z - plankHeight(y)) < .18) return 'boards'
    if (onBank(x,y) || besideTrack(x,y,1.05)) return 'gravel'
  }
  if (onDeck(x, y) || z === 0.18 || z === 0.22 || pierAt(x, y)?.height === z) return 'boards'
  if (upstream(x) && onBank(x, y)) return 'gravel'
  if (z > 0.45) {
    const d = f.truck
    if (Math.abs(x - d.x) < 2.57 && Math.abs(y - d.y) < 2.57 && z > d.z + 0.66 && z < d.z + 2.13)
      return 'metal'
    for (const c of f.parking.cars) {
      const u = x - c.x,
        v = y - c.y
      if (
        z > c.z + 0.42 &&
        z < c.z + 3 &&
        Math.abs(u * c.c + v * c.s) <= c.length * 0.5 &&
        Math.abs(v * c.c - u * c.s) <= c.width
      )
        return 'metal'
    }
    if (Math.abs(x - span.x) < span.w && Math.abs(y - span.y) < span.d && Math.abs(z - span.h) < 0.08)
      return 'metal'
    for (const deck of practiceDecks)
      if (Math.abs(z - deck.h) < 0.08 && Math.abs(x - deck.x) < deck.w && Math.abs(y - deck.y) < deck.d)
        return deck.x < 0 ? 'boards' : 'tread'
    if (!f.pilot.terrain) return 'tread'
  }
  return onStreet(x, y) ? 'tread' : verge(x, y) < 0.67 ? 'gravel' : 'grass'
}

// The door and both boots use the pose clock, reversed when boarding.
// Taking the bag runs its transfer in reverse too.
function equipment(play: Play) {
  let open = 0,
    crossing = -1,
    bagTime = 0,
    cast = 0,
    bounces = 0,
    floating = false,
    wading = false,
    churn = -1
  return (f: Flight, now: number, continued: boolean) => {
    const p = f.pilot
    const cab = cabVisit(f)
    const cabin = p.mode === 'entering' || p.mode === 'exiting'
    const entering = cab ? cab.entering : p.mode === 'entering'
    const clock = cab ? cab.time : cabin ? (entering ? crossingTime - p.clock : p.clock) : -1
    const otherDoor =
      (cabin && frontDoor(clock) > 0.015) ||
      (f.pepper?.ride?.door ?? 0) > 0.015 ||
      cargoOpening(f) > 0.015 ||
      (cab?.open ?? 0) > 0.015 ||
      !!f.rooms?.open
    // Each latch still clicks when the opposite door is already open.
    const cargo = sliderOpen(f.kit) > 0.015 ? f.kit.transfer?.side : 0
    const stepDoor = (side: number, front = false) => {
      return f.riders.some(r => r.truck && !!r.front === front && r.side === side && (r.mode === 'boarding' || r.mode === 'leaving') &&
        cabDoor(r.clock, 1, r.mode === 'boarding') > .015)
    }
    const ajar = (otherDoor ? 1 : 0) | (stepDoor(1) ? 8 : 0) | (stepDoor(-1) ? 16 : 0) | (stepDoor(1, true) ? 32 : 0) |
      (rearOpening(f, 1) > 0.015 || cargo === 1 ? 2 : 0) |
      (rearOpening(f, -1) > 0.015 || cargo === -1 ? 4 : 0)
    const bag = f.kit.transfer
    const ball=f.ball, thrower=ball?.play
    const swing=thrower?.kind==='throw' && thrower.go!==undefined?thrower.time-thrower.go:0
    const wet=!!ball && ball.place==='flying' && ball.z<=waterLevel(ball.x, ball.y)+.032
    if (continued) {
      // A soft plant under the turn and one jacket swish. The free
      // stride already supplies all the sound while carrying the ball.
      if(thrower && cast<leadPlant && swing>=leadPlant){
        play(soleSound(f),now,.013+.01*thrower.power)
        play('cloth',now+.018,.012+.021*thrower.power,1.16)
      }
      if(ball && ball.place==='flying' && (ball.bounces>bounces || (wet && !floating))){
        const volume=.044/(1+.028*((ball.x-p.x)**2+(ball.y-p.y)**2))
        if(wet)play('scoop',now,volume,1.28)
        else play('grip',now,volume/ball.bounces,1.43)
      }
      const pitch = f.rooms?.name ? 0.84 : 1
      if (ajar & ~open) play('latch', now, 0.088, pitch)
      if (open & ~ajar) play('shut', now, 0.147, pitch)
      if (clock >= 0 && crossing >= 0) {
        const pair = cab ? cabBootTimes : bootTimes
        for (const boot of [pair.lead, pair.trail]) {
          if (
            entering
              ? crossing > boot.leaveStep && clock <= boot.leaveStep
              : crossing < boot.step && clock >= boot.step
          )
            play('metal', now, 0.048)
          if (!entering && !p.rappel && crossing < boot.ground && clock >= boot.ground)
            play(soleSound(f), now, 0.047)
        }
      }
      if (bag) {
        const vehicle = throughDoor(bag) || tailgate(bag)
        const lift = bag.action === 'pick' || bag.action === 'unload' || bag.action === 'take'
        const contact = vehicle ? stowedAt : liftedAt
        const when = (vehicle ? lift : !lift) ? transferDuration(bag) - contact : contact
        if (bagTime < when && bag.time >= when) {
          play('cloth', now, 0.037, 0.902)
          if (!lift) play(vehicle ? 'metal' : 'grip', now, 0.062, 0.825)
        }
      }
    }
    const wheelsWet = p.mode === 'driving' && f.truck.depth > .012
    if (wheelsWet && continued && now > churn) {
      const pace = Math.abs(f.truck.speed), slip = Math.abs(f.truck.wheelSlip)
      if (!wading) {
        play('splash', now, .035 + .053 * unit(pace / 2), .83)
        churn = now + .52
      } else if (slip > 1 || pace > .52) {
        const beat = Math.sin(f.truck.slipTravel * 1.13)
        play('scoop', now, .021 + .018 * unit(slip / 7), .9 + .12 * beat)
        churn = now + .42 + .08 * beat
      }
    }
    wading = wheelsWet
    cast=swing
    bounces=ball?.bounces??0
    floating=wet
    crossing = clock
    open = ajar
    bagTime = bag?.time ?? 0
  }
}

// Catch short pose transitions even when several physics updates ran
// between audio updates. Never advance a metronome against controller input.
export function pilotContacts(play: Play) {
  const gear = equipment(play)
  let last: Flight | undefined,
    awake = false
  let mode: Pilot['travel']['mode'] = 'ground'
  let turning = false
  let floor: Foley | undefined
  let raised = 0,
    speed = 0,
    falling = 0,
    loaded = 0,
    wall = 0,
    charge = 0,
    impact = 0
  let stroke = -1,
    reach = 0,
    tension = 0,
    peak = 0
  let lastStep = -1,
    lastGrab = -1,
    lastSlide = -1,
    lastPull = -1
  return (f: Flight, active: boolean, now: number) => {
    gear(f, now, active && last === f)
    const p = f.pilot,
      t = p.travel
    const moving = p.mode === 'walking' || p.mode === 'approaching' || p.mode === 'toTruck'
    if (!moving || !active) {
      last = active ? f : undefined
      awake = false
      mode = t.mode
      raised = speed = peak = 0
      floor = undefined
      return
    }
    const ground = t.mode === 'ground'
    const l = p.feet[0],
      r = p.feet[1]
    const air = ground ? Number(l.lift > 0.002) + 2 * Number(r.lift > 0.002) : 0
    const q = t.pendulum,
      a = t.ride,
      w = t.support
    const plant = w && w.weight > 0.47 ? Number(w.left.plant) + 2 * Number(w.right.plant) : 0
    const pulling = q
      ? q.original - q.length
      : t.descent
        ? t.descent.length - t.descent.travel
        : p.z - (a?.rise ?? 0) - (p.rappel?.floor ?? 0)
    const climbing = t.mode === 'climb' || t.mode === 'tree'
    const line = t.mode === 'rope' || t.mode === 'abseil' || t.mode === 'swing' || t.mode === 'rappel'
    const beat =
      t.ascent?.route?.grips ??
      Math.floor(
        t.mode === 'swim'
          ? t.cycle / (2 * Math.PI) - 0.223
          : t.mode === 'ladder'
            ? p.z / rung + 0.068
            : climbing
              ? (p.z - (t.ascent?.bottom ?? 0) + 0.213) / pitch
              : pulling / pullSpan,
      )
    const shift = t.shift ?? t.ascent?.shift
    const hands = (shift?.left ?? 0) + (shift?.right ?? 0)
    const load = line ? (q ? Math.hypot(q.vx, q.vy, q.vz) : Math.hypot(a?.speed ?? 0, a?.sideways ?? 0)) : 0
    if (last !== f || !awake) {
      lastStep = lastPull = lastGrab = lastSlide = -1
      floor = undefined
      peak = 0
    } else {
      const changed = mode !== t.mode
      const newStep = raised & ~air
      const force = unit(Math.max(p.speed, speed) / 5.4)
      if (ground && changed) {
        const weight = unit(Math.max(t.impact / 0.21, -falling / 9))
        const level = 0.037 + 0.135 * weight
        floor = soleSound(f)
        play(floor, now, level * 0.455, 1 - 0.156 * weight)
        if (weight > 0.22) play('land', now + 0.022, level * 0.758, 1 - 0.151 * weight)
        play('cloth', now + 0.022, level * 0.195, 1.09)
        lastStep = now
      } else if (ground) {
        const braking =
          (p.turn && !turning && speed > 2.4) || (speed > 3.6 && p.speed < speed - 0.32 && p.drive < -0.28)
        if (braking && now - lastSlide > 0.42) {
          play('skid', now, 0.015 + 0.018 * force, 0.91)
          lastSlide = now
        }
        if (newStep && now - lastStep > 0.085 && Math.max(peak, p.speed) > 0.21) {
          const foot = newStep & 1 ? l : r
          const volume = 0.019 + 0.027 * force + 0.006 * unit(peak / 4)
          const rate = (0.974 + 0.11 * force) * (foot.side === 1 ? 1.018 : 0.982)
          floor = soleSound(f, foot)
          play(floor, now, volume, rate)
          lastStep = now
          peak = 0
        }
        peak = Math.max(peak * 0.966, p.speed)
      }
      if (changed && t.mode === 'air' && t.vz > 1.7) {
        if (mode === 'ground') {
          if (now - lastStep > 0.103) play(floor ?? soleSound(f), now, 0.028, 1.03)
          play('push', now, 0.036, 1.022)
        } else play('grip', now, 0.031)
        play('cloth', now + 0.033, 0.043, 1.029)
      }
      if (t.mode === 'swim') {
        if (changed && t.fromAir) play('splash', now, 0.125 + 0.111 * unit(-falling / 9), 1.07)
        else if (changed) play('scoop', now, 0.044, 0.91)
        else if (beat !== stroke && t.stroke > 0.24 && p.speed > 0.23)
          play('scoop', now, 0.063 * t.stroke * unit(p.speed / 1.6))
      }
      if (
        changed &&
        (line ||
          climbing ||
          t.mode === 'hang' ||
          t.mode === 'vault' ||
          t.mode === 'ladder' ||
          t.mode === 'wall')
      ) {
        const hit = mode === 'air'
        play('grip', now, hit ? 0.079 : 0.042, hit ? 0.92 : 1.07)
        if (line) {
          play('strain', now + 0.027, hit ? 0.059 : 0.038, 0.94)
          if (t.mode === 'rappel' || t.mode === 'abseil') play('clip', now + 0.04, 0.05)
        }
        lastGrab = now
      } else if (changed && (t.mode === 'mantle' || t.mode === 'lower')) {
        play('cloth', now, 0.032, 0.91)
      } else if (!changed) {
        if (t.mode === 'ladder' && t.time > 0.26 && beat !== stroke && now - lastStep > 0.13) {
          play('metal', now, 0.038, 1.013)
          lastStep = now
        }
        if ((hands !== reach && shift) || (climbing && beat !== stroke)) {
          if (now - lastGrab > 0.132) {
            play(t.mode === 'tree' ? 'boards' : 'grip', now, 0.035)
            lastGrab = now
          }
        }
        if (line) {
          if ((a?.impact ?? 0) > impact + 0.14) {
            play('tread', now, 0.032 + 0.078 * (a?.impact ?? 0), 0.848)
            lastStep = now
          } else if ((plant & ~wall) !== 0 && now - lastStep > 0.136) {
            play('tread', now, now - lastGrab > 0.105 ? 0.032 : 0.016)
            lastStep = now
          }
          if (charge && !a?.charge) play('push', now, 0.039)
          if (load >= 3.3 && tension < 3.3 && now - lastPull > 0.344) {
            play('strain', now, 0.039, 0.889)
            play('cloth', now, 0.034, 0.81)
            lastPull = now
          }
          if (pulling < loaded - 0.009 && now - lastSlide > 0.171) {
            play('slide', now, 0.014 + 0.025 * unit((loaded - pulling) * 11), 0.943)
            lastSlide = now
          } else if (beat !== stroke && pulling > loaded && now - lastGrab > 0.16) {
            play('grip', now, now - lastStep > 0.107 ? 0.037 : 0.019)
            play('cloth', now + 0.012, 0.018, 1.12)
            lastGrab = now
          }
        }
      }
    }
    awake = true
    if (!ground) peak = 0
    last = f
    mode = t.mode
    raised = air
    speed = p.speed
    falling = t.vz
    loaded = pulling
    stroke = beat
    wall = plant
    charge = a?.charge ?? 0
    impact = a?.impact ?? 0
    tension = load
    reach = hands
    turning = !!p.turn
  }
}

export function pilotSounds(ctx: BaseAudioContext, output: AudioNode) {
  const random = randomStream(70317)
  const previous = new Map<Foley, number>()
  let bank: AudioBuffer | undefined
  void loadFoley(ctx).then((buffer) => {
    bank = buffer
  })
  return pilotContacts((sound, time, volume, rate = 1) => {
    if (!bank) return
    const [start, spacing, count] = recordings[sound]
    const last = previous.get(sound)
    const variant =
      last === undefined
        ? Math.floor(random() * count)
        : (last + 1 + Math.floor(random() * (count - 1))) % count
    previous.set(sound, variant)
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = bank
    source.playbackRate.value = rate * (0.942 + 0.116 * random())
    gain.gain.value = volume * (0.936 + 0.128 * random())
    source.connect(gain).connect(output)
    source.start(time, (start + spacing * variant) / 1000, (spacing - 22) / 1000)
  })
}
