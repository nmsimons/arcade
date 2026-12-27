import { shutterSample } from './cameraSound.ts'
import { penSample } from './ballpoint.ts'
import { sandingStroke } from './tableLeaf.ts'
import type { Spoken } from './speech.ts'
import { greetingSounds, speaking } from './voices.ts'
import { pilotSounds } from './pilotAudio.ts'
import { idleCollectiveRaised } from './engine.ts'
import { tankLitres } from './aircraft.ts'
import { motors } from './motor.ts'
import { tyreSounds } from './tyreAudio.ts'
import { pickupEngine } from './v8.ts'
import type { Flight } from './flight'
import { creek, bank, dam, ground, randomStream, terrainHeight } from './valley.ts'
import { brink, channel, mouth, riverLevel, sink } from './canyon.ts'
import { upstream } from './lake.ts'
import type { Lift } from './lumber.ts'
import { millFor } from './millStation.ts'
import { delivery, island } from './fillingStation.ts'

// Follow the listener out of the cabin. Rotor pitch and wash still belong
// to the aircraft, even if the pilot walks all the way to the water.
export function listeningPosition(f: Flight) {
  const p = f.pilot
  const x = f.x + p.focus * (p.x - f.x),
    y = f.y + p.focus * (p.y - f.y),
    z = f.z + p.focus * (p.z - f.z)
  const distance = Math.hypot(x - f.x, y - f.y, z - f.z)
  const edge = f.region ? (f.region.riverDistance?.(x, y) ?? Infinity)
    : x >= sink ? Infinity : upstream(x) ? (terrainHeight(x, y) - dam.pool) * 5 : Math.abs(y - creek(x)) - bank(x)
  let falls = f.region ? 0 : Math.max(0, 1 - Math.hypot(x - dam.x, y - dam.y, z - 9) / 84)
  if (!f.region && x > mouth - 50) {
    const run = Math.max(684, Math.min(810,x))
    const whitewater = 1 - Math.hypot(x-run,y-channel(run),z-riverLevel(run))/58
    const plunge = 1 - Math.hypot(x-brink,y-channel(brink),z-riverLevel(brink))/88
    falls = Math.max(0, .89*whitewater, plunge)
  }
  const low = Math.max(0, 1 - Math.abs(z - (f.region?.ground ?? ground)(x, y)) / 14)
  return {
    proximity: 1 / Math.sqrt(1 + (distance / 6) ** 2),
    wet: Math.max(0, 1 - Math.max(0, edge) / 6),
    falls,
    low,
  }
}

// An integral number of rotor revolutions keeps the loop seamless. Each
// blade passage excites a short low resonance and a burst of filtered air.
export function rotorLoop(rate: number, blades = 4) {
  const turns = 17,
    samples = Math.round((turns * rate * 2 * Math.PI) / 35)
  const data = new Float32Array(samples),
    rand = randomStream(8395)
  let rumble = 0,
    air = 0
  for (let i = 0; i < samples; i++) {
    const rev = (i * turns) / samples,
      blade = rev * blades
    const phase = blade % 1,
      pulse = Math.exp(-phase * 5) * Math.min(1, phase * 50)
    const beat = 1 + 0.32 * Math.cos(rev * 2 * Math.PI)
    const noise = rand() * 2 - 1
    air += (noise - air) * 0.22
    rumble += (air - rumble) * 0.04
    data[i] =
      Math.sin(blade * 4 * Math.PI) * 0.055 +
      pulse * beat * (0.26 * Math.sin(phase * 7 * Math.PI) + 0.54 * air) +
      rumble * 0.56 +
      // Casing and tail rotor harmonics follow the rotor through spin-down.
      Math.sin(2 * Math.PI * rev * 13) * 0.027 * beat +
      Math.sin(2 * Math.PI * rev * 47) * 0.011 +
      Math.sin(2 * Math.PI * rev * 24) * pulse * 0.05
  }
  return data
}

// Keep impacts and the outside world audible through rotor spin-down.
// The graph can also be rendered on an offline context for mix checks.
export function flightMix(ctx: BaseAudioContext, blades = 4) {
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  function channel(output: AudioNode = master) {
    const g = ctx.createGain()
    g.gain.value = 0
    g.connect(output)
    return g
  }
  const engine = channel()
  const data = rotorLoop(ctx.sampleRate, blades)
  const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate)
  buffer.copyToChannel(data, 0)
  const rotor = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  rotor.buffer = buffer
  rotor.loop = true
  rotor.connect(filter).connect(engine)
  rotor.start()
  const turbine = ctx.createOscillator(),
    tone = ctx.createGain()
  tone.gain.value = 0
  turbine.connect(tone).connect(master)
  turbine.start()

  // A steady cockpit horn sits above the slowing blade pulses. Fade its
  // edges to avoid clicks when the collective crosses the lower stop.
  const horn = ctx.createOscillator()
  const hornLevel = channel()
  horn.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(5), new Float32Array([0, 1, 0.36, 0.23, 0.09])))
  horn.frequency.value = 690
  horn.connect(hornLevel)
  horn.start()
  let sounding = false

  const grit = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 2.7), ctx.sampleRate)
  const rand = randomStream(9823)
  for (let i = 0; i < 2; i++) {
    const samples = grit.getChannelData(i)
    for (let k = 0; k < samples.length; k++) samples[k] = rand() * 2 - 1
  }
  function air(frequency: number, rate: number, output?: AudioNode, q = .52) {
    const source = ctx.createBufferSource(),
      band = ctx.createBiquadFilter(),
      gain = channel(output)
    source.buffer = grit
    source.loop = true
    source.playbackRate.value = rate
    band.type = 'bandpass'
    band.Q.value = q
    band.frequency.value = frequency
    source.connect(band).connect(gain)
    source.start()
    return { level: gain.gain, frequency: band.frequency, source }
  }
  const rush = air(300, 0.89),
    wash = air(600, 1.1),
    river = air(1450, 0.77)
  let sanding: ReturnType<typeof air> | undefined
  // Start these voices on the first drive. Keep the tread separate from
  // engine speed so braking and coasting have their own sound.
  const motor = motors(ctx)
  function truckMix() {
    return { rev: pickupEngine(ctx, master, motor), tyres: air(520, 0.64) }
  }
  let truck: ReturnType<typeof truckMix> | undefined
  // Two reusable sources follow the nearest road user on either side.
  // Their pitch drops naturally as relative velocity changes sign.
  function passingMix() {
    const pan = ctx.createStereoPanner()
    pan.connect(master)
    return { rev: motor(pan, true), tyres: air(520, 0.64, pan), pan }
  }
  let passing: ReturnType<typeof passingMix>[] | undefined
  function neighbours(f: Flight, t: number) {
    const p = f.pilot,
      forward = Math.cos(p.yaw),
      side = Math.sin(p.yaw)
    type Passing = Pick<Flight['traffic'][number], 'x' | 'y' | 'z' | 'c' | 's' | 'speed' | 'braking' | 'kind' | 'dirt'>
    let road: Passing[] = f.traffic
    if (p.focus > .5 && !f.region && f.parking.mask) {
      for (const car of f.parking.moved) {
        if (Math.abs(car.x - p.x) > 26 || Math.abs(car.y - p.y) > 26) continue
        const d = f.staff.find(a => a.trip?.driving?.id === car.id)?.trip?.driving
        if (d?.phase === 'road') road = [...road, { ...car, kind: 'car', braking: d.braking, dirt: !!car.tray }]
      }
    }
    for (const sign of [-1, 1]) {
      let nearest: Passing | undefined
      let distance = 26
      if (p.focus > 0.5 && !f.region)
        for (const car of road) {
          const dx = car.x - p.x,
            dy = car.y - p.y
          if ((dy * forward - dx * side < 0 ? -1 : 1) !== sign) continue
          const d = Math.hypot(dx, dy, car.z - p.z)
          if (d < distance) {
            nearest = car
            distance = d
          }
        }
      if (nearest) passing ??= [passingMix(), passingMix()]
      if (!passing) continue
      const v = passing[sign > 0 ? 1 : 0]
      if (!nearest) {
        v.rev(t, 850, 0, 0)
        v.tyres.level.setTargetAtTime(0, t, 0.08)
        continue
      }
      const car = nearest
      const dx = car.x - p.x,
        dy = car.y - p.y
      const speed = p.mode === 'driving' ? f.truck.speed : 0
      const approach =
        ((speed * forward - car.c * car.speed) * dx + (speed * side - car.s * car.speed) * dy) /
        Math.max(1, distance)
      const strength = (1 - distance / 26) ** 2 / (1 + (distance / 10) ** 2)
      const heavy = car.kind === 'bus' || car.kind === 'timber'
      v.pan.pan.setTargetAtTime(
        Math.max(-0.78, Math.min(0.78, (dy * forward - dx * side) / Math.max(4, distance))),
        t,
        0.08,
      )
      const rpm =
        (heavy ? 670 + 79 * Math.abs(car.speed) : 800 + 119 * Math.abs(car.speed)) * (1 + approach / 343)
      v.rev(t, rpm, car.braking ? 0 : 0.44, (heavy ? 0.061 : 0.038) * strength)
      v.tyres.level.setTargetAtTime(
        strength * Math.min(0.06, 0.0036 * (Math.abs(car.speed) + Math.abs(approach))),
        t,
        0.062,
      )
      v.tyres.frequency.setTargetAtTime((car.dirt ? 1130 : 740) + approach * 9, t, 0.08)
    }
  }
  let joint = 0,
    surface: ReturnType<typeof tyreSounds> | undefined,
    road: ReturnType<typeof air> | undefined,
    scrub: ReturnType<typeof air> | undefined,
    lastBump = -1
  function knock(t: number, strength: number, pitch: number) {
    const oscillator = ctx.createOscillator(),
      gain = ctx.createGain()
    oscillator.frequency.setValueAtTime(pitch, t)
    oscillator.frequency.exponentialRampToValueAtTime(42, t + 0.14)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(strength, t + 0.004)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.31)
    oscillator.connect(gain).connect(master)
    oscillator.start(t)
    oscillator.stop(t + 0.32)
  }
  // Short filtered transients reuse the same noise buffer as the wash.
  function tap(t: number, hz: number, volume: number, tail: number) {
    const hit = ctx.createBufferSource(),
      band = ctx.createBiquadFilter(),
      env = ctx.createGain()
    hit.buffer = grit
    band.type = 'bandpass'
    band.frequency.value = hz
    band.Q.value = 1.1
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(volume, t + 0.003)
    env.gain.exponentialRampToValueAtTime(0.0001, t + tail)
    hit.connect(band).connect(env).connect(master)
    hit.start(t, rand() * 2, tail)
  }
  // A breath into one rising note, answered by two shorter calls.
  // Only start sources on the actual call, never when loading a save.
  function whistle(when: number, hz: number, vol: number, duration: number, pan: number) {
    const note=ctx.createOscillator(), gain=ctx.createGain(), stereo=ctx.createStereoPanner()
    stereo.pan.value=pan
    const end=when+duration
    note.frequency.setValueAtTime(hz*.83,when)
    note.frequency.exponentialRampToValueAtTime(hz,when+.066)
    note.frequency.exponentialRampToValueAtTime(hz*1.036,end-.07)
    note.frequency.exponentialRampToValueAtTime(hz*.93,end)
    gain.gain.setValueAtTime(0,when)
    gain.gain.linearRampToValueAtTime(vol,when+.049)
    gain.gain.linearRampToValueAtTime(vol*.74,end-.074)
    gain.gain.linearRampToValueAtTime(0,end)
    note.connect(gain).connect(stereo).connect(master)
    note.start(when)
    note.stop(end)
    tap(when,hz*1.29,vol*.71,duration)
  }
  let called: number | undefined, heard: number | undefined
  let birdCall: number | undefined
  let callingPepper = false
  let lastWoof = -Infinity
  const pilot = pilotSounds(ctx, master)
  const greet = greetingSounds(ctx, master)
  // The motor is across the apron at the reel. Most of what reaches
  // the pilot is the soft rush at the nozzle, inside the tank.
  function pumpMix() {
    const wall = ctx.createBiquadFilter()
    wall.type = 'lowpass'
    wall.frequency.value = 1710
    wall.Q.value = -4
    wall.connect(master)
    const motor = air(83, .47, wall, 2.1)
    const hose = air(430, .79, wall, .83)
    const tank = air(260, 1.18, wall, 1.65)
    const bubbles = air(550, .92, wall, 5)
    return (t: number, seconds: number, fill: number, gain: number) => {
      const on = gain > 0
      const pressure = Math.min(1, seconds * seconds)
      const ripple = Math.sin(seconds * 8.4) + .65 * Math.sin(seconds * 14.7 + 1.2) + .4 * Math.sin(seconds * 24.2)
      const surge = Math.max(0, Math.sin(seconds * 27 + ripple) + Math.sin(seconds * 18.7) * .65 + .5 * ripple)
      motor.frequency.setTargetAtTime(on ? 69 + 26 * pressure : 52, t, .097)
      motor.level.setTargetAtTime(gain * .138, t, on ? .087 : .052)
      hose.frequency.setTargetAtTime(310 + 195 * pressure + ripple * 25, t, .043)
      hose.level.setTargetAtTime(gain * (.013 + .072 * pressure) * (1 + .042 * ripple), t, on ? .061 : .026)
      // As the space above the fuel shrinks, its resonance rises. The
      // liquid settles a little after the valve has snapped shut.
      tank.frequency.setTargetAtTime(171 + fill * 177 + 25 * surge, t, .043)
      tank.level.setTargetAtTime(gain * pressure * (.062 + .016 * surge), t, on ? .033 : .096)
      bubbles.frequency.setTargetAtTime(417 + 163 * fill + 159 * surge, t, .019)
      bubbles.level.setTargetAtTime(gain * pressure * .059 * surge ** 2, t, .022)
    }
  }
  let pump: ReturnType<typeof pumpMix> | undefined
  let pumping = false
  let forecourtGain = 0
  let ratchet = -1
  let crane: { drive: OscillatorNode; gain: AudioParam; wheels: ReturnType<typeof air> } | undefined
  let lifting: Lift | undefined, switchedOn = false
  let hookZ = 0
  function craneSounds(f: Flight, active: boolean, t: number) {
    const m = millFor(f)
    if (!active || !m?.operating) {
      if (crane && lifting) {
        crane.gain.setTargetAtTime(0, t, .044)
        crane.wheels.level.setTargetAtTime(0, t, .042)
      }
      lifting = undefined
      return
    }
    if (!crane) {
      const drive = ctx.createOscillator(), level = channel()
      drive.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(6), new Float32Array([0, .86, .2, .05, .018, .05])))
      drive.connect(level)
      drive.start()
      crane = { drive, gain: level.gain, wheels: air(520, .42) }
    }
    const stage = m.stage
    const winding = lifting && hookZ !== m.z
    hookZ = m.z
    const speed = winding ? .85 : Math.min(1, Math.hypot(m.vx, m.vy) / 4.45)
    crane.drive.frequency.setTargetAtTime(68 + speed * (winding ? 110 : 75), t, .094)
    crane.gain.setTargetAtTime(.034 * speed, t, .056)
    crane.wheels.frequency.setTargetAtTime((winding ? 910 : 360) + speed * 440, t, .074)
    crane.wheels.level.setTargetAtTime(.083 * speed, t, .052)
    if (lifting && f === previous && stage !== lifting) {
      if (stage === 'strap') {
        knock(t, .19, 115)
        knock(t + .069, .095, 148)
        tap(t, 610, .2, .22)
      } else if (stage === 'miss' || (stage === 'hoist' && lifting === 'lower')) {
        knock(t, .085, 244)
        tap(t + .046, 1290, .082, .075)
      } else if (stage === 'rig' || stage === 'clear' || stage === 'raise') {
        tap(t, 3180, .16, .116)
        tap(t + .092, 1820, .144, .124)
      }
    }
    lifting = stage
  }
  let lastNozzle: Flight['hose']['place'] = 'pump'
  let previous: Flight | undefined
  let lastStage: Flight['engine']['stage'] | undefined
  let lastHit: Flight['impact'] = null
  let contact = 0,
    live = false
  return function update(f: Flight, active: boolean, t = ctx.currentTime, talking?: string) {
    const p = f.pilot
    const operating = !!millFor(f)?.operating
    if (active && f === previous && operating !== switchedOn) {
      knock(t, .105, operating ? 425 : 275)
      if (operating) tap(t + .055, 1080, .068, .083)
    }
    switchedOn = operating
    // The noise follows the speed of the block. Feeling for a scratch
    // with the other hand and each change of direction fall quiet.
    const start = f.day?.shift?.sanding
    if (active && typeof start === 'number') {
      const { speed } = sandingStroke(f.time - start)
      sanding ??= air(1500, .96)
      sanding.level.setTargetAtTime(.087 * Math.abs(speed), t, .016)
      sanding.frequency.setTargetAtTime(1560 + 410 * speed, t, .03)
    } else if (sanding) {
      sanding.level.setTargetAtTime(0, t, .02)
      sanding.source.stop(t + .1)
      sanding = undefined
    }
    if (lifting || operating) craneSounds(f, active, t)
    const service = f.day?.shift?.service
    const ratchetTurn = active && service?.stage === 'fitting' && f.kit.delivered ?
      Math.floor((f.time - service.since!) / .86) : -1
    if (ratchetTurn >= 0 && ratchetTurn !== ratchet && f === previous) {
      const gain = .084 * Math.max(0, 1 - Math.hypot(p.x - f.x, p.y - f.y) / 17)
      knock(t, gain, 455)
      for (let i = 0; i < 4; i++) tap(t + .07 + .034 * i, 2100 + 210 * i, gain, .04)
    }
    ratchet = ratchetTurn
    const warning = active && idleCollectiveRaised(f)
    if (warning !== sounding) {
      hornLevel.gain.setTargetAtTime(warning ? 0.025 : 0, t, 0.012)
      sounding = warning
    }
    pilot(f, active, t)
    // What they say in text replaces the short reply.
    greet(f, active && f.conversation?.id !== talking, t)
    const dog = f.pepper
    const call = !!dog?.ride?.call || f.time - (dog?.calledAt ?? -Infinity) < .4
    if (call && !callingPepper && live && active && f === previous) {
      whistle(t, 1580, .016, .176, 0)
      whistle(t + .195, 1310, .012, .207, 0)
    }
    callingPepper = call
    // A short, breathy answer from her actual position. Skip stale
    // responses on resume and let the same master control mute it.
    if (f !== previous) lastWoof = -Infinity
    if (dog?.woof !== undefined && dog.woof <= f.time && dog.woof !== lastWoof) {
      lastWoof = dog.woof
      if (active && live && f === previous && f.time - dog.woof < .16) {
        const dx = dog.x - p.x, dy = dog.y - p.y
        const volume = .046 / (1 + Math.hypot(dx, dy) * .09)
        const voice = ctx.createOscillator(), shape = ctx.createBiquadFilter()
        const level = ctx.createGain(), stereo = ctx.createStereoPanner()
        stereo.pan.value = .8 * Math.sin(Math.atan2(dy, dx) - p.yaw)
        voice.type = 'sawtooth'
        voice.frequency.setValueAtTime(274, t)
        voice.frequency.exponentialRampToValueAtTime(431, t + .035)
        voice.frequency.exponentialRampToValueAtTime(149, t + .195)
        shape.type = 'lowpass'
        shape.frequency.value = 1230
        level.gain.setValueAtTime(0, t)
        level.gain.linearRampToValueAtTime(volume, t + .023)
        level.gain.exponentialRampToValueAtTime(.0001, t + .22)
        voice.connect(shape).connect(level).connect(stereo).connect(master)
        voice.start(t)
        voice.stop(t + .23)
        tap(t, 715, volume * 1.4, .18)
      }
    }
    const search=f.day?.jobs.find(job=>job.rescue?.stage==='search' && job.rescue.call==='woods')?.rescue
    if (search && active && live && f===previous) {
      if (search.lastCall!==undefined && search.lastCall!==called)
        whistle(t,1330,.041,.42,0)
      if (search.answer!==undefined && search.answer!==heard && search.bearing!==undefined) {
        const hiker=f.staff.find(a=>a.profile.id===search.id)
        if (hiker) {
          const dx=hiker.x-p.x,dy=hiker.y-p.y
          const strength=.041/(1+Math.hypot(dx,dy)*.043)
          const side=.74*Math.sin(Math.atan2(dy,dx)-p.yaw)
          whistle(t,1125,strength,.229,side)
          whistle(t+.36,1220,strength*.89,.274,side)
        }
      }
    }
    called=search?.lastCall
    heard=search?.answer
    // Lou's bird is much higher and faster than the two human whistles.
    // Wait for the rescue signal to finish and never replay it on load.
    const turn = f.day?.shift?.firstWeek?.turn
    const wren = turn?.scene === 'found' && turn.index === 0 ? turn.until : undefined
    if (wren !== undefined && wren !== birdCall && active && live && f === previous) {
      for (const [offset, hz] of [[0, 4180], [.12, 5760], [.23, 4400], [.53, 5340], [.64, 5580], [.76, 4580]])
        whistle(t + offset, hz, .005, .148, -.34)
    }
    birdCall = wren
    const flowing = active && f.engine.refuelling
    // The same muted rush carries a few metres from a neighbour's
    // tank. Keep it separate from the pilot's hose and fuel accounting.
    const local = active && !f.region && p.focus > .5 && Math.abs(p.x - island.x) < 17 && Math.abs(p.y - island.y) < 16
      ? f.staff.find(({ trip }) => trip?.fuel && trip.path[trip.next - 1].nozzle === 'fill')
      : undefined
    const sale = local?.trip && !local.trip.aside ? delivery(local.trip) : undefined
    const gain = local && sale && sale.seconds && sale.fraction < 1
      ? .58 * Math.max(0, 1 - Math.hypot(local.x - p.x, local.y - p.y, local.z - p.z) / 14) ** 2
      : 0
    if (flowing || pumping || gain || forecourtGain) {
      pump ??= pumpMix()
      if (!flowing && gain && sale) pump(t, sale.seconds, sale.fraction, gain)
      else pump(t, f.hose.flowTime, f.engine.fuel / tankLitres, Number(flowing))
      if (active && live && f === previous && forecourtGain && sale?.fraction === 1)
        tap(t, 1450, .153 * forecourtGain, .079)
    }
    forecourtGain = gain
    if (active && live && f === previous) {
      if (!pumping && flowing) knock(t + .024, .028, 155)
      if (pumping && !flowing) {
        tap(t, 1680, .161, .064)
        knock(t + .012, .052, 265)
        tap(t + .073, 741, .091, .139)
      }
      if (lastNozzle !== f.hose.place) tap(t, 1040, .138, .116)
      if (f.engine.stage !== lastStage) {
        if (f.engine.stage === 'starting') tap(t, 1160, 0.17, 0.18)
        if (f.engine.stage === 'ignition') {
          knock(t, 0.086, 134)
          tap(t, 420, 0.32, 0.81)
        }
        if (f.engine.stage === 'stopping' || f.engine.stage === 'flameout') tap(t, 780, 0.17, 0.46)
      }
    }
    lastStage = f.engine.stage
    lastNozzle = f.hose.place
    pumping = flowing
    previous = f
    if (active !== live) {
      live = active
      master.gain.setTargetAtTime(active ? 0.83 : 0, t, 0.014)
    }
    if (active) {
      const speed = Math.min(1, Math.hypot(f.vx, f.vy) / 35)
      const { low, wet, falls, proximity } = listeningPosition(f)
      const indoor = f.rooms?.name ? f.rooms.focus : 0
      const d = f.truck
      if (!d.shotgun && (p.mode === 'mounting' || p.mode === 'driving')) truck ??= truckMix()
      if (p.focus || passing) neighbours(f, t)
      if (truck) {
        const on = p.mode === 'driving' && !d.shotgun
        if (on && live && previous === f && d.bumpTime > lastBump && f.time - d.bumpTime < 0.1) {
          const hit = d.bump
          if (d.metal) {
            // Buckling panels and a shorter second hit as the mounts settle.
            tap(t + 0.009, 2350, 0.28 * hit, 0.13)
            tap(t + 0.031, 516, 0.54 * hit, 0.31)
            tap(t + 0.068, 1490, 0.23 * hit, 0.23)
            knock(t + 0.054, 0.19 * hit, 148)
          }
          if (d.scrape > 0.18) {
            const grit = Math.min(0.28, d.scrape * 0.34)
            tap(t + 0.032, 725, grit, 0.42)
            tap(t + 0.085, 1170, grit * 0.6, 0.33)
            tap(t + 0.152, 615, grit * 0.42, 0.27)
          }
          knock(t, 0.47 * hit, 88)
          tap(t, 398, 0.82 * hit, 0.29)
          tap(t + 0.012, 1850, 0.42 * hit, 0.13)
          tap(t + 0.049, 730, 0.38 * hit, 0.21)
          knock(t + 0.102, 0.15 * hit, 77)
          tap(t + 0.147, 1320, 0.15 * hit, 0.18)
        }
        lastBump = d.bumpTime
        const rolling = Math.abs(d.speed)
        const deck = d.deck
        const pace = Math.min(1, rolling / 15)
        truck.rev(d, on, t)
        road ??= air(160, 0.72)
        scrub ??= air(840, 1.12)
        surface ??= tyreSounds(ctx, master)
        const tread = on ? Math.min(1, Math.hypot(rolling, d.slide) / 14) ** 0.74 : 0
        surface(d, tread, t)
        const gravelRoad = !deck && !d.paved
        road.level.setTargetAtTime(tread * (deck ? 0.138 : 0.09), t, 0.072)
        road.frequency.setTargetAtTime(107 + rolling * 5, t, 0.075)
        truck.tyres.level.setTargetAtTime(tread * (gravelRoad ? 0.071 - 0.021 * d.grass : 0.052), t, 0.08)
        truck.tyres.frequency.setTargetAtTime(
          deck ? 360 : d.paved ? 472 + rolling * 15 : 680 + rolling * 17 - d.grass * 287,
          t,
          0.07,
        )
        const slip = Math.abs(d.slide) + 1.5 * Math.abs(d.spin)
        scrub.level.setTargetAtTime(
          on ? Math.min(deck ? 0.18 : 0.1, 0.033 * slip + 0.03 * Number(d.braking) * pace) : 0,
          t,
          0.035,
        )
        scrub.frequency.setTargetAtTime((d.paved ? 1040 : 530) + 52 * slip, t, 0.05)
        const plank = Math.floor(d.distance * 0.5)
        if (on && deck && plank !== joint) {
          tap(t, 282, 0.22 * tread, 0.16)
          knock(t, 0.041 * tread, 87 + 14 * rand())
        }
        joint = plank
      }
      const cabin = p.mode === 'driving' ? 0.27 : 1
      rush.level.setTargetAtTime(0.18 * speed * speed, t, 0.18)
      rush.frequency.setTargetAtTime(220 + speed * 490, t, 0.16)
      wash.level.setTargetAtTime(
        cabin * proximity * (1 - 0.74 * indoor) * low * f.lever * f.rpm * (0.126 + 0.111 * wet),
        t,
        0.105,
      )
      wash.frequency.setTargetAtTime(390 + wet * 1700 + 210 * speed, t, 0.13)
      const outdoors = p.mode === 'driving' ? 0 : p.focus
      if (outdoors || wet || falls) river.frequency.setTargetAtTime(1450 - 826 * outdoors, t, 0.21)
      river.level.setTargetAtTime(
        cabin * (1 - 0.76 * indoor) * (0.048 - 0.017 * outdoors) * wet * low +
          (0.29 - 0.14 * outdoors) * falls * falls,
        t,
        0.25,
      )
      rotor.playbackRate.setTargetAtTime(Math.max(0.03, f.rpm), t, 0.05)
      filter.frequency.setTargetAtTime(
        (1 - 0.68 * indoor) *
          (600 + f.lever * 1750 + speed * 3325 + 530 * p.focus) *
          (0.42 + 0.58 * proximity),
        t,
        0.1,
      )
      const distanceGain = cabin * proximity * (1 - 0.56 * indoor) * (1 - .32*outdoors)
      const spin = f.crash || f.engine.stage === 'running' ? f.rpm : f.engine.turbine
      // Pulling pitch at ground idle loads the rotor without opening the throttle.
      const throttle = f.engine.stage === 'idle' ? 0 : f.lever
      turbine.frequency.setTargetAtTime(85 + 305 * spin + throttle * 90, t, 0.09)
      tone.gain.setTargetAtTime(distanceGain * spin * (f.engine.stage === 'starting' ? 0.035 : 0.005 + 0.006 * f.lever), t, 0.06)
      engine.gain.setTargetAtTime(
        f.crash ? 0.55 * f.rpm : distanceGain * (0.34 + f.lever * 0.48) * f.rpm,
        t,
        0.08,
      )
      if (f.impact && f.impact !== lastHit) {
        const { surface, strength } = f.impact
        const metal = surface === 'metal',
          water = surface === 'water'
        const duration = f.crash ? 0.65 : water ? 0.45 : 0.22
        const noise = ctx.createBufferSource(),
          resonance = ctx.createBiquadFilter(),
          level = ctx.createGain()
        noise.buffer = grit
        resonance.type = metal ? 'bandpass' : 'lowpass'
        resonance.frequency.setValueAtTime(metal ? 3200 : water ? 2100 : surface === 'leaves' ? 4100 : 980, t)
        resonance.frequency.exponentialRampToValueAtTime(metal ? 630 : 170, t + duration)
        level.gain.setValueAtTime(0.52 * strength, t)
        level.gain.exponentialRampToValueAtTime(0.0001, t + duration)
        noise.connect(resonance).connect(level).connect(master)
        noise.start(t)
        noise.stop(t + duration)
        if (f.crash || metal) knock(t, 0.31 * strength, metal ? 184 : 102)
        if (f.crash) {
          knock(t + 0.083, 0.121 * strength, 118)
          knock(t + 0.216, 0.058 * strength, 96)
        }
      }
      if (f.touchdown && f.touchdown !== contact) knock(t, Math.min(0.26, 0.067 + 0.047 * f.landingRate), 135)
    }
    lastHit = f.impact
    contact = f.touchdown
  }
}

export function rotorSound(ctx = new AudioContext(), blades = 4, onBlocked: (blocked: boolean) => void) {
  // A short rising pair for a sign-off. Leave the low-RPM horn and
  // turbine clearly audible beneath it. The third note awards wings.
  function signal(notes: number) {
    for (let i = 0; i < notes; i++) {
      const t = ctx.currentTime + i * 0.12
      const tone = ctx.createOscillator(), gain = ctx.createGain()
      tone.frequency.value = [523, 784, 1046][i]
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(0.039, t + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35)
      tone.connect(gain).connect(ctx.destination)
      tone.start(t)
      tone.stop(t + 0.36)
    }
  }
  // A short, two-tone dispatch page. The first call can arrive with the
  // board open, when the rest of the flight mix is suspended.
  function radio() {
    const t = ctx.currentTime
    const tone = ctx.createOscillator(), gain = ctx.createGain()
    tone.type = 'triangle'
    tone.frequency.setValueAtTime(930, t)
    tone.frequency.setValueAtTime(1350, t + 0.16)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(0.044, t + 0.009)
    gain.gain.setValueAtTime(0.044, t + 0.13)
    gain.gain.linearRampToValueAtTime(0, t + 0.15)
    gain.gain.linearRampToValueAtTime(0.036, t + 0.18)
    gain.gain.setValueAtTime(0.036, t + 0.38)
    gain.gain.linearRampToValueAtTime(0, t + 0.42)
    tone.connect(gain).connect(ctx.destination)
    tone.start(t)
    tone.stop(t + 0.43)
  }
  function playSample(buffer: AudioBuffer | undefined, create: (rate: number) => Float32Array) {
    if (!buffer) {
      const sample = create(ctx.sampleRate)
      buffer = ctx.createBuffer(1, sample.length, ctx.sampleRate)
      buffer.getChannelData(0).set(sample)
    }
    const sound = ctx.createBufferSource()
    sound.buffer = buffer
    sound.connect(ctx.destination)
    sound.start()
    return buffer
  }
  let click: AudioBuffer | undefined
  const shutter = () => { click = playSample(click, shutterSample) }
  const pen = () => { playSample(undefined, penSample) }
  const mix = flightMix(ctx, blades)
  const talk = speaking(ctx, ctx.destination)
  function update(f: Flight, active: boolean) {
    mix(f, active, undefined, talk.id)
    if (active) talk.update()
  }
  // Raise a voice just enough to follow it over the rotor.
  function say(spoken: Spoken, f?: Flight) {
    const inside = f?.pilot.mode === 'seated' ? 1.5 * f.rpm : f?.pilot.mode === 'driving' ? .35 : 0
    talk.say(spoken, ctx.currentTime, .9 + inside)
    // With a menu open nothing else asks for the next phrase.
    if (!f) while (talk.pending) talk.update()
  }
  // A controller press can leave resume() pending until a tap. Allow a
  // normal device startup to finish before asking the player for one.
  let check: number | undefined
  function playbackChanged() {
    if (ctx.state === 'running' || ctx.state === 'closed') {
      window.clearTimeout(check)
      check = undefined
      onBlocked(false)
    } else if (check === undefined) {
      check = window.setTimeout(() => {
        check = undefined
        onBlocked(ctx.state === 'suspended' || ctx.state === 'interrupted')
      }, 350)
    }
  }
  ctx.addEventListener('statechange', playbackChanged)
  function resume() {
    if (ctx.state === 'running') return
    void ctx.resume().catch(() => { /* The state check also covers rejected requests. */ })
    playbackChanged()
  }
  function dispose() {
    window.clearTimeout(check)
    ctx.removeEventListener('statechange', playbackChanged)
    void ctx.close()
  }
  return { update, say, hush: () => talk.stop(ctx.currentTime), signal, radio, shutter, pen, resume, dispose }
}
