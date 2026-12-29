import { useState } from 'react'
import { ArrowRight, Check, ChevronDown, MapPinned } from 'lucide-react'
import type { BoardAction } from './autosave'
import { money, type Booking, type Day } from './daybook'
import { availableTours, offerTour, scenery, tourNames, type TourRequest } from './guestFlights'
import { profileFor } from './residents'
import { party } from './story/schema'
import './blackwood.css'

type Props = { day: Day; job: Booking; send: (action: BoardAction) => void }

export function GuestNote({ day, job }: Pick<Props, 'day' | 'job'>) {
  if (!job.referral || job.closed || job.paid || !job.terms) return null
  const who = party(job.terms)
  const source = day.morning.season?.town?.reviews.find(r => !who.includes(r.guest))
  const name = source && profileFor(source.guest).name.split(' ')[0]
  const solo = who.length === 1
  const recommendation = name ? (solo ? 'I' : 'We') + ' saw ' + name + '’s review.' :
    (solo ? 'I' : 'We') + ' picked up your card at the Switchback.'
  const breakfast = [
    solo ? 'That’s my name on the bag from June’s.' : 'June put our names on the breakfast bags.',
    'Val asked about breakfast when I booked. Tell June yes, please.',
    'Val said to get to the hotel desk early for the warm rolls.',
  ]
  return <span className="bw-guest-note">“{recommendation} {job.referral === 'breakfast'
    ? breakfast[day.morning.number % breakfast.length] : 'Val said to ask for you.'}”</span>
}

// The posted card is always the default. Selecting two places is a draft,
// and only the button with a complete, quoted itinerary accepts a job.
export function TourChoices({ day, job, send }: Props) {
  const [open, setOpen] = useState(false)
  const [sights, setSights] = useState<string[]>([])
  if (!job.referral || job.closed || job.paid || !job.offer || !job.terms ||
      job.discount || day.shift?.orders.risking === job.id) return null
  const options = availableTours(day.morning.season!, job)
  if (!options.length) return null
  const index = day.jobs.indexOf(job)
  const { from, to } = job.terms
  const quote = (req: TourRequest) => {
    const j = offerTour(day, job, req)
    if (!j) return null
    return <button key={req.tour} className="bw-itinerary" data-slot="button" onClick={() => send({ index, ...req })}>
      <span><b>{tourNames[req.tour]} · {money(j.agreed!)}</b>
        <span>{from} → {j.terms!.sights!.join(' → ')} → {to}</span>
        {!!j.premium && <small>Includes recommended pilot +{money(j.premium)}</small>}
      </span>
      <b>Accept <ArrowRight size={16} /></b>
    </button>
  }
  return <div className="bw-tour">
    <button className="bw-expand" data-slot="button" aria-expanded={open} onClick={() => setOpen(!open)}>
      <MapPinned size={17} />{open ? 'Hide other routes' : options.includes('private') ? 'Other routes & private tour' :
        options.length > 1 ? 'Offer a different route' : 'Offer ' + tourNames[options[0]]}
      <ChevronDown size={16} />
    </button>
    {open && <div className="bw-options">
      {options.filter(t => t !== 'private').map(tour => quote({ tour }))}
      {options.includes('private') && <>
        <b>Private tour · Pick two sights in order</b>
        <span>“You know this place better than we do. Where would you take a friend?”</span>
        <div className="summer-presets" data-menu-grid="rows">
          {scenery.filter(p => p !== from && p !== to).map(p => {
            const selected = sights.includes(p)
            return <button key={p} data-slot="button" aria-pressed={selected}
              onClick={() => setSights(selected ? sights.filter(v => v !== p) : [...sights.slice(0, 1), p])}>
              {selected && <><Check size={14} /> {sights.indexOf(p) + 1} · </>}{p}
            </button>
          })}
        </div>
        {sights.length === 2 && quote({ tour: 'private', sights })}
      </>}
    </div>}
  </div>
}
