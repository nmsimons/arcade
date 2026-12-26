import { riderFor } from './boarding.ts'
import type { Flight } from './flight.ts'
import { atPassengerStop, booked, order } from './jobs.ts'
import { handToBo } from './maintenance.ts'
import { passengerAction } from './passenger.ts'
import { inDropZone } from './tether.ts'

// Anything a job is waiting for takes a press. An action that would undo a
// job in progress takes a hold, so nobody is let out halfway by accident.
export type Interruption = 'use' | 'door' | 'release'
export const holdTime = .65

const changing = (f: Flight, id: string) => Math.hypot(f.truck.x - f.x, f.truck.y - f.y) < 21 &&
  !!f.day?.jobs.some(j => { const task = order(j); return !j.paid && task.party.some(p => p === id) && task.flight })

export function interruption(f: Flight): Interruption | undefined {
  if (!f.day || f.crash) return
  const p = f.pilot
  if (p.mode === 'seated') {
    if (f.cargo?.line) return f.cargo.grounded || inDropZone(f.cargo) ? undefined : 'release'
    // Leaving the rotor at full speed with nobody at the controls.
    if (f.grounded) return f.engine.stage === 'running' || f.engine.stage === 'spooling' ? 'door' : undefined
    // Down the line with a fare still in the back.
    return f.riders.some(r => !r.truck && r.mode === 'riding' && !r.assisted && booked(f, r.person.profile.id))
      ? 'door' : undefined
  }
  if (p.mode !== 'walking' || f.conversation || f.sliders.handle || handToBo(f)) return
  const action = passengerAction(f)
  if (!action?.person || action.booking) return
  const rider = riderFor(f, action.person.profile.id)
  if (!rider) return
  // Calling off someone who is already on the way.
  if (action.side === undefined && !action.open) return 'use'
  if (rider.mode !== 'riding' || (action.side !== undefined && action.label === 'Close rear door')) return
  const { id } = rider.person.profile
  if (!booked(f, id) || atPassengerStop(f, rider.person, rider.truck ? f.truck : f) || (rider.truck && changing(f, id))) return
  return 'use'
}

export function holdToConfirm() {
  let kind: Interruption | undefined, time = 0
  return {
    get progress() { return kind ? time / holdTime : 0 },
    // True once, on the step the hold completes.
    step(next: Interruption | undefined, pressed: boolean, held: boolean, dt: number) {
      if (pressed && next) {
        kind = next
        time = 0
      } else if (!held || next !== kind) kind = undefined
      if (!kind || (time += dt) < holdTime) return false
      kind = undefined
      return true
    },
  }
}
