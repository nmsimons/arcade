import type { Booking, Day } from './daybook.ts'
import type { Flight } from './flight.ts'

// Visitors tip for a smooth ride. Pepper adds a little by coming along, and
// more in her scarf, but nobody tips for a trip that shook them up.
export const smoothTip = 0.1
export const pepperTip = 0.05
export const scarfTip = 0.1

type Party = { fare: number; party: string[] }

// Remember that Pepper shared the cabin or the cab with the guests.
export function noteCompany(f: Flight, job: Booking) {
  const ride = f.pepper?.ride
  if (ride?.stage === 'riding' && ride.kind === (job.transport === 'truck' ? 'truck' : 'aircraft')) job.pepper = true
}

export const dressed = (day: Pick<Day, 'morning'> | undefined) =>
  !day?.morning.season || !!day.morning.season.extras?.scarf

export function touristRate(f: Flight, job: Booking, { party }: Party) {
  const { day } = f
  if (!day?.morning.season || job.priority === 'rescue' || job.rescue) return 0
  const guests = party.map(id => f.staff.find(a => a.profile.id === id))
  if (!guests.every(a => a?.profile.visitor)) return 0
  if (party.some(id => f.memories?.[id]?.upset === day.morning.number)) return 0
  return smoothTip + (job.pepper ? dressed(day) ? scarfTip : pepperTip : 0)
}
