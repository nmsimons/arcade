import { cabinPad } from './district.ts'
import { tankLitres } from './aircraft.ts'
import type { Flight } from './flight.ts'
import { powerButton } from './buttons.ts'
import { ground, pads } from './valley.ts'
import { canPump, inReach } from './hose.ts'
import { fuelBudget, fuelBill, litrePrice, pending } from './daybook.ts'
import { limited } from './season.ts'

type Stage = 'off' | 'starting' | 'ignition' | 'idle' | 'spooling' | 'running' | 'cooling' | 'stopping' | 'flameout'

export { tankLitres }
export const reserveLitres = tankLitres * 0.25
export const criticalLitres = tankLitres * 0.1
const cutoffSeconds = 2

export function engine(cold: boolean) {
  return {
    stage: (cold ? 'off' : 'running') as Stage,
    turbine: cold ? 0 : 1,
    fuel: tankLitres,
    fuelAlertUntil: 0,
    refuelling: false,
    cutoffTime: 0,
    held: false,
    idlePress: 0,
  }
}

const idle = 0.52
// Allow half a percent at the lower stop, where the gauge reads zero.
export const idleCollectiveRaised = (f: Flight) => f.engine.stage === 'idle' && f.lever >= 0.005
const approach = (x: number, target: number, step: number) =>
  x + Math.max(-step, Math.min(step, target - x))

function cutFuel(f: Flight) {
  const e = f.engine
  e.stage = f.grounded ? 'stopping' : 'flameout'
  e.idlePress = e.cutoffTime = 0
  f.autoHover = false
  f.hoverAnchor = null
  f.hoverHintUntil = f.steadyTime = 0
}

// Never cut power in flight or prevent someone leaving an outlying site.
// At home, a pilot working off bills can still fly any accepted duty.
const parkedForBills = (f: Flight) => f.day && limited(f.day) && inReach(f) &&
  !f.rider && !f.carry && !f.day.jobs.some(j => !j.offer && pending(j) && (j.priority !== 'outing' || j.aboard || j.transport))

// Accelerated game time. A full tank lasts 15 minutes at full collective
// and about 25 minutes in an empty hover. The starter alone burns nothing.
export function updateFuel(f: Flight, dt: number) {
  const e = f.engine
  const shift = f.day?.shift
  if (shift && f.hose.place !== 'connected') delete shift.fuelPaused
  const connected = e.refuelling
  e.refuelling = e.fuel < tankLitres && canPump(f)
  let authorised = Infinity
  let before = 0
  if (shift && f.day) {
    if (connected && !e.refuelling) delete shift.fuelLimit
    if (e.refuelling) {
      before = fuelBill(f.day)
      const remaining = fuelBudget(f.day) + (shift.fuelLimit ?? 0)
      // Keep the fractional cent from the pump between stops. An old
      // unpaid fine or fuel invoice must never consume a new authorisation.
      authorised = remaining ? Math.max(0, (before + remaining) / litrePrice - f.day.litres) : 0
      if (shift.fuelPaused || authorised < 1e-8 || parkedForBills(f)) e.refuelling = false
    }
  }
  f.hose.flowTime = e.refuelling ? f.hose.flowTime + dt : 0
  if (e.refuelling) {
    // Let the pump wind up before reaching its full delivery rate.
    const litres = Math.min(authorised, tankLitres - e.fuel, 24 * dt * Math.min(1, f.hose.flowTime ** 2))
    e.fuel += litres
    if (f.day) f.day.litres += litres
    if (shift && f.day && shift.fuelLimit) {
      const used = Math.max(0, fuelBill(f.day) - Math.max(before, f.day.morning.balance))
      shift.fuelLimit -= used
      shift.fuelAdvance = (shift.fuelAdvance ?? 0) + used
    }
    if (e.fuel === tankLitres || litres >= authorised || shift?.fuelLimit === 0) {
      e.refuelling = false
      if (shift) delete shift.fuelLimit
    }
    e.fuelAlertUntil = 0
    return
  }
  if (e.stage === 'off' || e.stage === 'starting' || e.stage === 'stopping' || e.stage === 'flameout') return
  const flow = e.stage === 'running' ? 3 + 13 * f.lever : 1 + 2 * e.turbine
  const previous = e.fuel
  if (f.day && previous > 0) f.day.engineTicks++
  e.fuel = Math.max(0, e.fuel - flow * dt / 60)
  if (f.day && shift?.suppliedLeft) {
    const used = Math.min(shift.suppliedLeft, previous - e.fuel)
    shift.suppliedLeft -= used
    f.day.litres += used
  }
  if ((previous > reserveLitres && e.fuel <= reserveLitres) ||
      (previous > criticalLitres && e.fuel <= criticalLitres)) e.fuelAlertUntil = f.time + 5
  if (!e.fuel) cutFuel(f)
}

export function fuelStop(f: Flight) {
  const base = (f.region?.pads ?? pads)[0]
  return f.parking.upgrades.helipad && Math.hypot(f.x - cabinPad.x, f.y - cabinPad.y) < Math.hypot(f.x - base.x, f.y - base.y)
    ? cabinPad : base
}

export function fuelHint(f: Flight, controller: boolean, fill: boolean) {
  const e = f.engine
  if (e.cutoffTime) return 'Fuel cut in ' + (cutoffSeconds - e.cutoffTime).toFixed(1) + ' s · Release to cancel'
  if (e.stage === 'flameout') {
    // Keyboard collective takes longer to travel from zero to full.
    const flare = f.z - (f.region?.ground ?? ground)(f.x, f.y) < (controller ? 9 : 17)
    if (flare) return 'Flare · ' + (controller ? 'Squeeze RT / R2' : 'Hold W')
    return 'Autorotation · ' + (controller ? 'Release RT / R2' : 'Hold S')
  }
  if (fill && !f.grounded) return ''
  if (fill && f.grounded && e.stage !== 'off') return 'Shut down and wait for rotor stop'
  if (e.stage === 'off' && e.fuel < tankLitres / 2 && inReach(f))
    return (controller ? 'Y / △' : 'E') + '  Exit to refuel' + (e.fuel ? ' · Hold ' + (controller ? powerButton.label : 'I') + ' to start' : '')
  if (!e.fuel && e.stage === 'off')
    return f.day ? 'Fuel empty · Arrange recovery at bedtime' : 'Fuel empty · Restart from Pause'
  if (fill || (e.fuelAlertUntil > f.time && e.stage === 'running'))
    return (e.fuel <= criticalLitres ? 'Fuel critical' : e.fuel <= reserveLitres ? 'Low fuel' : 'Refuel') + ' · ' + fuelStop(f).name
  return ''
}

// Only the seated pilot can change power. Once lit, the turbine runs
// independently, and the rotor keeps its inertia even after shutdown.
export function groundPower(f: Flight, button: boolean, dt: number) {
  const e = f.engine
  const seated = f.pilot.mode === 'seated'
  const held = seated && button
  const press = held && !e.held
  e.held = held
  // A fresh press must start in flight. Never carry a hold through
  // takeoff, touchdown, a bounce or a change of pilot.
  if (e.stage === 'running' && !f.grounded && !f.bouncing && !f.wet && held && (press || e.cutoffTime)) {
    e.cutoffTime += dt
    if (e.cutoffTime + 1e-9 < cutoffSeconds) return false
    cutFuel(f)
  } else e.cutoffTime = 0
  if (e.stage === 'flameout') {
    if (!f.grounded) {
      e.turbine = approach(e.turbine, 0, dt * 0.7)
      return false
    }
    e.stage = 'stopping'
    f.vx = f.vy = 0
  }
  if (e.stage === 'running') {
    if (!press) return false
    if (!f.grounded || f.bouncing || f.wet || Math.hypot(f.vx, f.vy) > 0.1 || f.lever > 0.05) {
      f.pilot.feedback = f.grounded ? 'Stop and lower collective to idle' : 'Land before switching to idle'
      f.pilot.clock = 1.6
      return false
    }
    e.stage = 'cooling'
    f.pilot.feedback = ''
  } else if (e.stage === 'off' && press && e.fuel && f.hose.place === 'pump' && !f.hose.transfer) {
    const service = f.day?.shift?.service
    if (service && service.stage !== 'ready') {
      f.pilot.feedback = 'Grounded · Bo needs the ' + service.part
      f.pilot.clock = 2.6
      return false
    }
    if (parkedForBills(f)) {
      f.pilot.feedback = 'Dispatch · Accept an essential job or call for help'
      f.pilot.clock = 2.6
      return false
    }
    e.stage = 'starting'
  } else if (e.stage === 'starting' && !held) {
    e.stage = 'off'
  } else if (e.stage === 'idle') {
    // Holding through light-off cannot double as a shutdown request.
    // A fresh tap engages the governor. A long press cuts fuel instead.
    if (held && (press || e.idlePress)) {
      e.idlePress += dt
      if (e.idlePress >= 0.85) {
        e.stage = 'stopping'
        e.idlePress = 0
      }
    } else if (!held && e.idlePress) {
      if (seated && e.idlePress < 0.4 && !idleCollectiveRaised(f)) e.stage = 'spooling'
      e.idlePress = 0
    }
  } else if (e.stage === 'spooling' && press) e.stage = 'cooling'

  const flight = e.stage === 'spooling'
  const lit = flight || e.stage === 'ignition' || e.stage === 'idle' || e.stage === 'cooling'
  const target = flight ? 1 : lit ? 0.62 : e.stage === 'starting' ? 0.45 : 0
  e.turbine = approach(e.turbine, target, dt * (e.stage === 'starting' ? 0.36 : 0.7))
  // At fixed idle power, extra blade drag lowers the equilibrium speed.
  // Ease into that speed within the existing spin-up and coast-down rates.
  const atIdle = e.stage === 'idle'
  const idleSpeed = atIdle ? idle / Math.sqrt(1 + 2.4 * f.lever ** 2) : idle
  const rotor = flight ? 1 : lit ? idleSpeed : 0
  const rate = rotor > f.rpm ? 0.31 : 0.12 + f.rpm * 0.18
  const response = atIdle ? Math.min(rate, 0.015 + 2.6 * Math.abs(rotor - f.rpm)) : rate
  f.rpm = approach(f.rpm, rotor, dt * response)
  f.phase += dt * 35 * f.rpm
  if (!atIdle) f.lever = 0
  f.discPitch = f.discRoll = 0
  if (e.stage === 'starting' && e.turbine >= 0.45) e.stage = 'ignition'
  if (e.stage === 'ignition' && f.rpm === idle) e.stage = 'idle'
  if (flight && f.rpm === 1 && e.turbine === 1) e.stage = 'running'
  if (e.stage === 'cooling' && f.rpm === idle) {
    e.stage = 'idle'
    if (held) e.idlePress = 0.4
  }
  if (e.stage === 'stopping' && !f.rpm) e.stage = 'off'
  return true
}

// Use the existing flight hint strip, leaving the aircraft in view. After the
// day's last landing there's only one thing to do: shut down.
export function powerHint(f: Flight, controller: boolean, last = false) {
  const key = controller ? powerButton.label : 'I'
  const e = f.engine
  const returning = f.day?.finished != null && !last
  switch (e.stage) {
    case 'flameout': return ''
    case 'off': return (controller ? 'Y / △' : 'E') + '  Exit    Hold ' + key + ' to start turbine'
    case 'starting': return 'Keep holding ' + key + ' · Starter ' + Math.floor(e.turbine / 0.45 * 100) + '%'
    case 'ignition': return 'Turbine lit · Blades turning'
    case 'idle':
      if (e.idlePress) return 'Hold to cut fuel · ' + Math.floor(e.idlePress / 0.85 * 100) + '%'
      if (idleCollectiveRaised(f)) return 'Low rotor RPM · Lower collective'
      if (e.held) return 'Idle · Release ' + key
      if (last) return 'Hold ' + key + ' to shut down'
      return (controller ? 'Y / △' : 'E') + '  Exit    ' + key + ' · Tap to fly' + (returning ? '' : ', hold to shut down')
    case 'spooling': return 'Building flight RPM'
    case 'cooling': return last ? (e.held ? 'Keep holding ' : 'Hold ') + key + ' to shut down' :
      returning ? 'Reducing to idle' : 'Reducing to idle · Hold to shut down'
    case 'stopping': return 'Fuel off · Rotor coasting'
    case 'running':
      if (!f.grounded || f.lever > 0.05 || returning) return ''
      return last ? 'Hold ' + key + ' to shut down' : 'Tap ' + key + ' for ground idle before exit · Hold to shut down'
  }
}
