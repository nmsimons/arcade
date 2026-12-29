import { breadAvailable } from './bread'
import { BlackwoodDesk, ReputationReport, TownNotice } from './BlackwoodDesk'
import { GuestNote, TourChoices } from './TourChoices'
import { OrderPreview } from './CommunityOrders'
import dialogue from './gameDialogue.ts'
import { breadDone, breadStops, meteorShower } from './summerStories'
import { invitation } from './wedding'
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowRight, Binoculars, Bird, BookOpen, Cable, Check, ChevronLeft, CircleCheck, Clock3, Fish,
  Cross, Fuel, Helicopter, Moon, Navigation, NotebookText, Package, Radio, RotateCcw,
  Stars, Sun, Sunrise, Sunset, TriangleAlert, UserRound, Wind, Wrench, X,
} from 'lucide-react'
import { KeyboardDialog } from '../hardVacuum/KeyboardDialog'
import { useControlHints } from '../hardVacuum/controlHints'
import {
  activeCall, boardJobs, bonus, declineCost, fines, money, fuelBill, maintenance, pending, quote, repairCosts,
  service, standbyMessage, takeHome, phaseOfDay, cabinRent, food, litrePrice, serviceBase, servicePerMinute,
  checkFlight, earnedToday, localRate, recoveryFee, workPay, type Booking, type Damage, type Day, type Violation,
} from './daybook'
import { favourTitle, movedIn, ruthsFavour } from './home'
import { roadGrace } from './flyingRules'
import { eddieNote } from './eddie'
import { meetingMina, minaNote } from './mina'
import { cabinNote } from './turnoff'
import { pilotName } from './pilotName'
import { caller, passengerNames, introduction, jobHint, jobRoute, order } from './jobs'
import { forecasts } from './story/schema'
import { callPremium } from './story/rates'
import { story } from './story/book'
import { requestFor } from './story/runtime'
import { bedtimeBlocker, recoveryStatus, type WorkingFlight } from './workingDay'
import { reserveLitres, tankLitres } from './engine'
import { AircraftTitle, DispatchScene, DispatchStamp } from './DispatchScene'
import { JobChart } from './JobChart'
import './jobBoard.css'
import { Choices, DispatchHelp, DispatchNote, EmergencyChoice, EveningPayment, KitsAdvice, ExtraOrders, OrderLog, OrderReview, SeasonEnd, SummerStatus } from './SeasonDesk'
import { calendar, seasonLength, statement, type Settlement, type WinterAction } from './season'
import { canPractise, inCharge, limited, onHold, orderBlock, type Order } from './extraWork'
import { DialogPad } from './DialogPad'
import { cycleFocus, cycleTab, openPanel, type MenuBindings } from './menuNavigation'
import { remainingJob, trackedJobs } from './trackedJobs'
import { directionsFor } from './landmarks'
import { Postcards } from './Postcards'
import type { Exposure } from './aerial'
import type { BoardAction } from './autosave'

export type Desk = 'Job board' | 'Turn in' | 'Restart day'

function bookingRequest(f: WorkingFlight, job: Booking) {
  if (job.id === 'spare-seat' && f.day.hydroDeparture === 'blocked') return dialogue.incidental.kitHydroRide
  return requestFor(story, f.day.morning.number, job.id, f.memories, job.terms)
}

function jobType(job: Booking) {
  const work = order(job)
  if (job.terms?.line) return { name: 'Line work', Icon: Cable }
  if (work.kind === 'freight') return { name: 'Freight', Icon: Package }
  if (work.kind === 'sling') return { name: 'Sling load', Icon: Cable }
  if (work.call) return { name: 'Rescue', Icon: Cross }
  if (work.sights) return { name: 'Sightseeing', Icon: Binoculars }
  return { name: 'Passenger', Icon: UserRound }
}

function Orders({ flight, jobs, track, send }: {
  flight: WorkingFlight; jobs: Booking[]; track: (index: number) => void; send: (action: BoardAction) => void
}) {
  const { day } = flight
  const initial = activeCall(day) ?? jobs.find(job => job.offer === 'radio') ?? day.jobs[day.selected] ?? jobs.find(pending)
  const routes = trackedJobs(flight)
  const single = !routes && remainingJob(flight, false)
  return (
    <>
      {jobs.map(job => {
        const request = order(job)
        const { name, Icon } = jobType(job)
        const route = single && single.job === job ? single : routes?.find(r => r.job === job)
        const held = route?.held || onHold(flight, job)
        const active = !held && job === day.jobs[day.selected] && pending(job)
        const locked = limited(day) && job.priority === 'outing' && !!job.offer
        const radio = job.offer === 'radio'
        const source = caller(job)
        return (
          <Fragment key={job.id}><button
            data-slot="button"
            className="valley-order"
            data-menu-id={'job-' + job.id}
            data-initial-focus={job === initial || undefined}
            data-offer={job.offer}
            data-closed={!!job.closed}
            aria-pressed={active}
            disabled={!pending(job) || locked || held}
            onClick={() => track(day.jobs.indexOf(job))}
          >
            <span className="valley-order-title">
              <span className="valley-kind" data-kind={name}>{radio ? <Radio size={23} /> : <Icon size={22} />}</span>
              <span>
                <span className="valley-label">{job.community === 'return' ? 'Return flight' : radio ? (name === 'Rescue' ? 'Emergency' : 'Late request') : name}
                  {(job.call || job.overnight) && !job.community && pending(job) && <em>+{callPremium}% included</em>}
                  {job.closed && <em>{job.closed === 'declined' ? 'Declined' : 'Cancelled'}</em>}
                  {job.priority && !job.closed && job.priority !== 'rescue' && <em>{job.priority === 'outing' ? 'Flexible' : 'Essential'}</em>}
                  {route ? <em className="valley-job-slot" data-route={route.slot}>{route.slot} · {active ? 'In focus' : held ? 'Held' : 'Tracking'}</em>
                    : active ? <em>Tracking</em> : !job.paid && !job.offer && <em>Accepted</em>}
                  {job.paid && <em><Check size={13} /> Complete</em>}
                </span>
                <b>{request.title}</b>
              </span>
              <strong>{job.community ? job.community === 'timber' ? 'Favor' : 'Prepaid' :
                money(job.received ?? quote(job, request.fare) - (job.closed ? job.premium ?? 0 : 0))}</strong>
            </span>
            {jobs.length === 1 && pending(job) && <JobChart job={job} />}
            {!!job.holiday && !job.closed && <span className="valley-client">
              Holiday fee · {money(job.holiday)} included{job.discount && ' · ' + money(job.discount) + ' waiting discount'}
            </span>}
            {!!job.premium && !job.closed && <span className="bw-premium">Recommended pilot +{money(job.premium)}</span>}
            <span className="valley-order-route">
              {jobRoute(job).map((name, i) => (
                <span key={i}>{i > 0 && <ArrowRight size={16} />}{name}</span>
              ))}
            </span>
            <span className="valley-client">
              <span><b>{passengerNames(job)}</b> · {request.party.length > 1 ? request.party.length + ' passengers' : introduction(job)}</span>
              {request.travel && <span>{request.travel}</span>}
              {request.weather && request.weather !== 'calm' && (
                <span className="valley-wind"><Wind size={15} /> {forecasts[request.weather]}</span>
              )}
            </span>
            {source && <span className="valley-client">Called in by {source.name}</span>}
            <span className="valley-request">{bookingRequest(flight, job)}</span>
            <GuestNote day={day} job={job} />
            {pending(job) && <span className="valley-order-task">
              {held ? route?.hint ?? 'Held until the rescue is complete' : locked ? 'Essential jobs only today' : radio ? <><Radio size={17} /> Respond to call</> :
                job.offer ? <><Check size={16} /> Accept job</> :
                route && !active ? <><ArrowRight size={16} /> {route.hint}</> :
                active ? <><Navigation size={16} /> {jobHint(flight, job)}</> : <><ArrowRight size={16} /> Follow this job</>}
            </span>}
          </button>
          {day.shift && !locked && !held && !activeCall(day) && <TourChoices day={day} job={job} send={send} />}
          </Fragment>
        )
      })}
      {day.finished === null && jobs.every(j => !pending(j)) && (
        <p className="valley-advice"><Radio size={19} /> {standbyMessage}</p>
      )}
      {day.finished !== null && !day.shift?.off && (
        <p className="valley-advice">
          <CircleCheck size={19} />
          {!day.shift && day.dusk === null && 'Head back to Riverside before sunset. '}{movedIn(day) ? 'Turn west at the red mailbox north of South muster.' : 'Kit’s Cabin is southwest of Dispatch.'}
        </p>
      )}
    </>
  )
}

function FlightLog({ flight }: { flight: WorkingFlight }) {
  const { engine, day } = flight
  const seconds = Math.floor(day.engineTicks / 60)
  return (
    <div className="valley-flight-log">
      <div>
        <span className="valley-label"><Clock3 size={15} /> Engine time</span>
        <b>{Math.floor(seconds / 60)}m {String(seconds % 60).padStart(2, '0')}s</b>
        <span>{money(serviceBase)} daily + {money(servicePerMinute)}/min</span>
      </div>
      <div data-low={engine.fuel <= reserveLitres}>
        <span className="valley-label"><Fuel size={15} /> Fuel remaining</span>
        <b>{Math.floor(engine.fuel)} L <meter aria-label="Fuel remaining" max={tankLitres} value={engine.fuel} /></b>
        <span>{flight.parking.upgrades.helipad ? 'Both pumps' : 'Riverside'} · {money(litrePrice, true)}/L</span>
      </div>
      {day.shift && <small>At 62% collective, fuel and service cost about {money(100 * Math.round((servicePerMinute + litrePrice * (3 + 13 * .62)) / 100))} per minute.</small>}
    </div>
  )
}

function DailyResult({ day, recover }: { day: Day; recover: boolean }) {
  const income = earnedToday(day)
  const net = takeHome(day, recover) - day.morning.balance
  return (
    <div className="valley-outcome">
      <div>
        <span className="valley-label">Net today</span>
        <strong data-debt={net < 0}>{net > 0 && '+'}{money(net, true)}</strong>
        <span>{money(income)} income · {money(income - net)} expenses</span>
      </div>
      <DispatchStamp day={day.morning.number} />
    </div>
  )
}

function WorkLog({ jobs }: { jobs: Booking[] }) {
  return (
    <div className="valley-work-log">
      <h3>Today’s jobs</h3>
      {!jobs.length && <p>No jobs taken today.</p>}
      {jobs.map(job => {
        const request = order(job)
        const { name, Icon } = jobType(job)
        return (
          <div key={job.id}>
            <span className="valley-kind" data-kind={name}><Icon size={21} /></span>
            <span>
              <b>{request.title}</b>
              <span>{passengerNames(job)} · {request.to}{job.premium && job.paid ? ' · Recommended pilot +' + money(job.premium) : ''}{job.tip ? ' · Local knowledge +' + money(job.tip) : ''}{job.polish ? ' · Fresh paint +' + money(job.polish) : ''}{job.thanks ? ' · Tip +' + money(job.thanks) : ''}</span>
            </span>
            {job.paid
              ? <strong><CircleCheck size={15} /> {job.community ? job.community === 'timber' ? 'Delivered' : 'Prepaid' : '+' + money(job.received ?? request.fare)}</strong>
              : <em>{job.closed ?? (job.offer === 'radio' ? 'Unanswered' : job.offer ? 'Not taken' : 'Unfinished')}</em>}
          </div>
        )
      })}
    </div>
  )
}

// Tucked into the evening accounts. These are mementos of actual jobs,
// never another task to acknowledge before turning in.
function TuckedAway({ day }: { day: Day }) {
  const { shift, morning } = day
  if (!shift || day.arrival) return null
  const paid = (id: string) => day.jobs.some(j => j.id === id && j.paid)
  const replied = shift.firstWeek?.answered
  const past = morning.season?.keepsakes
  if (paid('registered') && ((morning.number === 11 && replied?.includes('mail')) ||
      (morning.number === 61 && replied?.includes('forwarding')))) return (
    <figure className="valley-scrap" data-paper="form">
      <figcaption>Change of address</figcaption>
      <span>Forward to {morning.number === 11 ? '________________' : 'Turnoff Cabin, Blackwood'}</span>
      <span>End date ________________</span>
    </figure>
  )
  if (morning.number === 12 && paid('provisions')) return (
    <figure className="valley-scrap" data-paper="tape">
      <figcaption>Off the lunch tins</figcaption>
      <span>RED IS NATE’S</span><span>YELLOW IS FRAN’S</span>
    </figure>
  )
  if (morning.number === 37 && paid('relief')) return (
    <figure className="valley-scrap" data-paper="invitation">
      <figcaption>Fran &amp; Nate</figcaption>
      <span>Canyon camp · Day 42</span>
      <i>For Jason and Pepper</i>
    </figure>
  )
  if (morning.number === 45 && past?.portrait?.image) return (
    <figure className="valley-scrap" data-paper="print">
      <img src={past.portrait.image} alt="Fran and Nate at the pier on their wedding day" />
      <figcaption>{past.portrait.withJason ? dialogue.incidental.valPrint : 'Photo by Jason · Canyon camp'}</figcaption>
    </figure>
  )
  if (morning.number === 57 && past?.winterList) return (
    <figure className="valley-scrap" data-paper="receipt">
      <figcaption><Wrench size={16} /> Bo’s winter list</figcaption>
      <span>1. Straighten two lower hinges.</span>
      <i>{past.hinges ? 'I left those for you.' : 'That’s the whole list. — Bo'}</i>
    </figure>
  )
  if (morning.number === 58 && past?.bread && past.breakfasts && paid('two-rolls')) return (
    <figure className="valley-scrap" data-paper="bag">
      <figcaption>Under the string · For Jason</figcaption>
      <i>I got to sit with her till she fell asleep. — June</i>
    </figure>
  )
  if (morning.number === 1 && checkFlight(day)) return (
    <figure className="valley-scrap" data-paper="receipt">
      <figcaption>Bo’s check flight</figcaption>
      <span>Blackwood Hydro → Riverside</span>
      <i>Rattle traced to lunch box.</i>
    </figure>
  )
  if (morning.number === 2 && paid('pier') && replied?.includes('form')) return (
    <figure className="valley-scrap" data-paper="form">
      <figcaption>Riverside · Patient comments</figcaption>
      <i>FISH STILL THERE. <Fish size={28} /></i>
      <span>Lucia Solis</span>
    </figure>
  )
  if (morning.number === 3 && paid('tour') && shift.birthday?.image) return (
    <figure className="valley-scrap" data-paper="print">
      <img src={shift.birthday.image} alt="The spillway from Sylvie’s window" />
      <figcaption>Dad’s pour. Third one in. — Sylvie</figcaption>
    </figure>
  )
  const guide = morning.number === 5 && paid('lost') && paid('field-notes')
  if (!guide && !(morning.number === 4 && paid('two-rolls') && replied?.includes('name'))) return null
  return (
    <figure className="valley-scrap" data-paper={guide ? 'guide' : 'card'}>
      <figcaption>{guide ? <><Bird size={19} /> Lou’s field guide · Pacific wren</> : 'In June’s handwriting'}</figcaption>
      <span className="valley-calling-card">
        <Helicopter size={29} strokeWidth={1.65} />
        {guide ? <><s>555-0148</s><i>Riverside · 555-0162</i></> : <>555-0148<i>{pilotName}</i></>}
      </span>
    </figure>
  )
}

function Accounts({ flight, recover, offer, report }: { flight: WorkingFlight; recover: boolean; offer: boolean; report?: Settlement }) {
  const { day } = flight
  const { repairs } = day
  const afterBills = takeHome(day, recover)
  return (
    <aside className="valley-ledger" aria-label="Daily accounts">
      {day.shift && !report && <SummerStatus day={day} />}
      <h3><NotebookText size={19} /> {report ? 'Tonight’s accounts' : 'Today so far'}</h3>
      <dl>
        <dt>Opening balance</dt>
        <dd>{money(day.morning.balance, true)}</dd>
        <dt>{day.shift ? 'Fares and orders' : 'Fares earned'}</dt>
        <dd data-credit={day.earnings > 0}>{day.earnings > 0 && '+'}{money(day.earnings, true)}</dd>
        {checkFlight(day) > 0 && <><dt>Bo’s check flight</dt><dd data-credit>+{money(checkFlight(day), true)}</dd></>}
        {workPay(day) > 0 && <><dt>Dispatch share in cash</dt><dd data-credit>+{money(workPay(day), true)}</dd></>}
        <dt>Fuel · {day.litres.toFixed(1)} L</dt>
        <dd>{money(-fuelBill(day), true)}</dd>
        {(Object.keys(fines) as Violation[]).map(kind => {
          const count = day.record.counts[kind]
          return count > 0 && (
            <Fragment key={kind}>
              <dt data-debt>{fines[kind].title}{count > 1 && ' × ' + count}</dt>
              <dd data-debt>−{money(count * fines[kind].cents, true)}</dd>
            </Fragment>
          )
        })}
        <dt>Cabin rent</dt>
        <dd>{cabinRent(day) ? '−' + money(cabinRent(day), true) : 'Rent-free'}</dd>
        <dt>Food</dt>
        <dd>−{money(food, true)}</dd>
        <dt>Maintenance</dt>
        <dd>−{money(maintenance(day), true)}</dd>
        {repairs && (
          <>
            <dt className="valley-service">Routine service</dt>
            <dd className="valley-service">{money(service(day), true)}</dd>
            {(Object.keys(repairCosts) as Damage[]).map(kind => {
              const count = repairs.counts[kind]
              return count ? (
                <Fragment key={kind}>
                  <dt className="valley-service" data-repair><Wrench size={13} />{kind}{count > 1 && ' × ' + count}</dt>
                  <dd className="valley-service" data-repair>{money(count * repairCosts[kind], true)}</dd>
                </Fragment>
              ) : null
            })}
          </>
        )}
        {offer && <><dt>Recovery</dt><dd>{recover ? '−' + money(recoveryFee, true) : '—'}</dd></>}
        {!!day.shift?.towing && <><dt>Bo’s recovery</dt><dd>{money(-day.shift.towing)}</dd></>}
        {bonus(day) > 0 && <><dt>Clean day bonus</dt><dd data-credit>+{money(bonus(day), true)}</dd></>}
      </dl>
      <dl className="valley-net" aria-live="polite" data-debt={afterBills < 0}>
        <dt><Sunrise size={19} /> {report ? 'After bills' : 'Estimated after bills'}</dt>
        <dd>{money(afterBills, true)}</dd>
      </dl>
      {report && <TuckedAway day={day} />}
      <FlightLog flight={flight} />
      {day.shift && report && <OrderPreview day={day} choice={report} />}
    </aside>
  )
}

function FlyingRules() {
  return (
    <div className="valley-flight-rules">
      <div>
        <h3>Flying over Blackwood</h3>
        <p>Blocking a road for {roadGrace} seconds incurs a fine. Open fields and designated landing areas are best.</p>
        <p>In town, stick to the green just north of Main Street. Look for the four white corners.</p>
        <p>Give the houses a wide berth, especially at night.</p>
      </div>
      <div>
        <h3>Bo’s repair rates</h3>
        <dl>
          <dt>Hard landing</dt><dd>{money(repairCosts['Hard landing'])}</dd>
          <dt>Clipped a tree or obstacle</dt><dd>{money(repairCosts['Obstacle strike'])}</dd>
          <dt>Vehicle strike</dt><dd>{money(repairCosts['Vehicle strike'])}</dd>
          <dt>Water contact</dt><dd>{money(repairCosts['Water contact'])}</dd>
          <dt>Tail strike</dt><dd>{money(repairCosts['Tail strike'])}</dd>
          <dt>Main rotor strike</dt><dd>{money(repairCosts['Rotor strike'])}</dd>
        </dl>
      </div>
    </div>
  )
}

export function JobBoard({
  flight,
  rehearsal,
  desk,
  close,
  say,
  clickPen,
  fromPause,
  track,
  confirm,
  warning,
  send,
  keep,
  startOver,
  leave,
}: {
  flight: WorkingFlight
  desk: Desk
  rehearsal?: boolean
  close: () => void
  say?: (name: string, words: string) => void
  clickPen?: () => void
  fromPause: boolean
  track: (index: number) => void
  confirm: (recover: boolean, choice?: Settlement, restart?: boolean) => void
  send: (action: BoardAction, stay?: boolean) => void
  keep: (action: WinterAction) => void
  startOver: () => void
  leave: () => void
  warning: string
}) {
  const { day, time } = flight
  const { connected } = useControlHints()
  const { morning } = day
  const jobs = boardJobs(day)
  const incoming = jobs.filter(job => job.offer === 'radio')
  const bedtime = desk === 'Turn in'
  // Kit reads out the call that's waiting.
  const waiting = bedtime ? undefined : incoming.find(job => job.id === day.transmission)
  const request = waiting && bookingRequest(flight, waiting)
  useEffect(() => { if (request) say?.('Kit', request) }, [request, say])
  const completed = jobs.filter(job => job.paid).length
  const unfinished = day.finished === null
  const available = jobs.filter(job => job.offer === 'board' && pending(job)).length
  const status = incoming.length > 1 ? incoming.length + ' incoming calls' :
    incoming.length ? jobType(incoming[0]).name === 'Rescue' ? 'Incoming rescue call' : 'Last-minute request' :
    day.shift?.off ? 'Day off' : !jobs.length ? 'On standby' :
    available === jobs.length ? available === 1 ? '1 job available' : available + ' jobs available' :
    completed + ' of ' + jobs.length + ' complete'
  const blocked = bedtime && bedtimeBlocker(flight)
  const [requested, setRequested] = useState(!!day.shift?.draft?.recover)
  const [rules, setRules] = useState(false)
  const [page, setPage] = useState('Jobs')
  const tabRow = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    // A click or Enter can leave a different tab as the last focus on this
    // page. Keep the active tab selected without disturbing a saved card.
    const row = tabRow.current
    if (row?.contains(document.activeElement)) {
      row.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true })
    }
  }, [page])
  const [print, showPrint] = useState<Exposure>()
  const [learning, showPractice] = useState(false)
  const [review, setReview] = useState<Order | 'release'>()
  const [choice, saveChoice] = useState<Settlement>(day.shift?.draft ?? {})
  const [end, setEnd] = useState(false)
  const [refuse, setRefuse] = useState(false)
  const [decline, setDecline] = useState<Booking>()
  const call = activeCall(day)
  if (day.shift?.final) return <SeasonEnd flight={flight} warning={warning} keep={keep} clickPen={clickPen} leave={leave} startOver={rehearsal ? undefined : startOver} />
  if (print) return <KeyboardDialog className="valley-book valley-prints" globalMenu label="Aerial photographs"
    focusKey="prints" onClose={() => showPrint(undefined)}>
    <Postcards day={day} initial={print} close={() => showPrint(undefined)} />
  </KeyboardDialog>
  if (call && (desk !== 'Job board' || refuse)) return <EmergencyChoice day={day}
    back={() => track(day.jobs.indexOf(call))} restart={() => confirm(false, {}, true)} />
  if (decline) {
    const keepBooking = () => setDecline(undefined)
    const request = order(decline)
    const cost = declineCost(day, decline)
    const lost = [cost.share && 'today’s ' + money(cost.share) + ' share',
      cost.bonus && 'the ' + money(cost.bonus) + ' clean day bonus'].filter(Boolean)
    return <KeyboardDialog className="menu-overlay valley-menu" globalMenu confirmation
      label="Decline trip?" focusKey="decline" onClose={keepBooking}>
      <section className="menu-surface">
        <div className="valley-menu-heading"><h2>Decline trip?</h2></div>
        <p>{decline.community === 'timber' ? 'Leave the timber for the crew? They’ll deliver by road. Your pay stays the same.' :
          'Give up “' + request.title + '” and its ' + money(quote(decline, request.fare)) + ' fare?'}
          {lost.length > 0 && <> You’ll also miss {lost.join(' and ')}.</>}
          {' '}You won’t be able to take this trip again today.</p>
        <div className="valley-menu-list">
          <button data-slot="cancel" data-initial-focus onClick={keepBooking}><ChevronLeft /> Keep booking</button>
          <button data-slot="restart" onClick={() => {
            keepBooking()
            send({ decline: day.jobs.indexOf(decline) }, true)
          }}>Decline trip</button>
        </div>
        <DialogPad back="Keep" />
      </section>
    </KeyboardDialog>
  }
  if (desk === 'Restart day') {
    return (
      <KeyboardDialog className="menu-overlay valley-menu" label="Restart day?" focusKey={desk}
        globalMenu confirmation onClose={close}>
        <section className="menu-surface">
          <div className="valley-menu-heading"><h2>Restart day {morning.number}?</h2></div>
          <p>Today’s jobs, earnings and expenses will reset. You’ll wake up in your cabin
            with <b>{money(morning.balance)}</b> and <b>{Math.floor(morning.aircraft.fuel)} L</b> of fuel.</p>
          {warning && <p role="alert">{warning}</p>}
          <div className="valley-menu-list">
            <button data-slot="cancel" data-initial-focus onClick={close}><ChevronLeft /> Cancel</button>
            <button data-slot="restart" onClick={() => confirm(false)}><RotateCcw /> Restart day</button>
          </div>
          <DialogPad back="Cancel" />
        </section>
      </KeyboardDialog>
    )
  }
  const recovery = !blocked && recoveryStatus(flight)
  const offer = bedtime && recovery === 'available'
  const recover = offer && requested
  function setChoice(next: Settlement, tow = recover) {
    // A larger payment or a tow can use up the workshop budget.
    // Restoring the balance shouldn't reorder a cancelled purchase.
    const { extra, project } = statement(day, { ...next, recover: tow }).receipt
    saveChoice({ ...next, extra, project })
  }
  const draft = { ...choice, recover }
  const report = day.shift && bedtime ? statement(day, draft) : undefined
  const receipt = report?.receipt
  const last = !!receipt && morning.number === seasonLength
  const losing = last && !!receipt?.owing
  if (end && losing) return <KeyboardDialog className="menu-overlay valley-menu" globalMenu confirmation
    label="End season without ownership?" focusKey="loss" onClose={() => setEnd(false)}>
    <section className="menu-surface">
      <div className="valley-menu-heading"><h2>End season without ownership?</h2></div>
      <p>You still owe {money(receipt.owing)}. Return the keys and the purchase agreement ends. You can still fly for Dispatch. Go back to change the payment or earn more tonight.</p>
      {warning && <p role="alert">{warning}</p>}
      <div className="valley-menu-list">
        <button data-slot="cancel" data-initial-focus onClick={() => setEnd(false)}><ChevronLeft /> Back to report</button>
        <button data-slot="restart" onClick={() => confirm(recover, { ...draft, confirmLoss: true })}>End season without ownership</button>
      </div>
      <DialogPad back="Report" />
    </section>
  </KeyboardDialog>
  const phase = phaseOfDay(day, time)
  const Light = { Dawn: Sunrise, Morning: Sunrise, Afternoon: Sun, Dusk: Sunset, Night: Moon }[phase]
  const title = rules ? 'Flying rules' : bedtime ? day.shift ? 'Kit’s evening report' : 'Daily report' :
    review === 'release' ? 'Release order?' : review ? 'Take the order?' :
    incoming.length && jobs.length === 1 ? 'Dispatch radio' : 'Job board'
  const showTabs = day.shift && !bedtime && !rules && !review
  const practice = showTabs && page === 'Extra work' && learning
  const focusKey = practice ? 'Practice' : showTabs ? page : title
  const back = () => {
    if (review) return setReview(undefined)
    if (rules) return setRules(false)
    if (practice) return showPractice(false)
    close()
  }
  const pad: MenuBindings = {}
  if (showTabs) pad.bumpers = ['Tabs', cycleTab]
  if (report?.maximum && !blocked) {
    const amount = (root: HTMLElement) => cycleFocus(root, '#extra-payment')
    const adjust = (cents: number) => setChoice({ ...choice,
      payment: Math.min(report.maximum, Math.max(0, report.receipt.payment + cents)) })
    pad.bumpers = ['±$25', (step, root) => { amount(root); adjust(step * 2500) }]
    pad.horizontal = (step, current) => {
      if (current.id !== 'extra-payment') return false
      adjust(step * 100)
      return true
    }
    pad.x = ['Payment', amount]
    pad.y = ['Bedtime', root => cycleFocus(root, '[data-bedtime]')]
  } else if (!bedtime && !rules && !review && page === 'Jobs') {
    pad.x = ['Rules', () => setRules(true)]
    if (jobs.filter(pending).length > 1 && !call) pad.y = ['Next job', root => cycleFocus(root, '.valley-order')]
  } else if (showTabs && page === 'Extra work') {
    if (canPractise(flight)) pad.x = [learning ? 'Paid work' : 'Practice', () => showPractice(!learning)]
    if (!learning && (['photos', 'angle', 'rack'] as const).some(kind => !orderBlock(flight, kind))) {
      pad.y = ['Orders', root => cycleFocus(root, '.summer-orders .summer-choice')]
    } else if (!learning && day.shift?.orders.prints.some(shot => shot.image)) {
      pad.y = ['Prints', openPanel('.summer-strip button')]
    }
  }
  const invite = invitation(day)
  const eddie = eddieNote(day)
  const mina = minaNote(day)
  const cabin = day.shift && cabinNote(day)
  const favour = ruthsFavour(day)
  const listings = (
    <div className="valley-orders" data-count={jobs.length}>
      {morning.number <= seasonLength && morning.season?.owned === morning.number - 1 &&
        <AircraftTitle day={morning.number - 1} />}
      {day.shift && <DispatchNote day={day} />}
      {invite && !call && <div className="summer-note"><NotebookText size={21} /><div>
        <b>Fran & Nate · Day 42 · Canyon camp pier</b>
        <p>{invite}</p>
      </div></div>}
      <Orders flight={flight} jobs={jobs} track={track} send={send} />
      {day.shift && !call && <TownNotice day={day} show={() => setPage('Blackwood')} />}
      {day.shift && <Choices flight={flight} decline={setDecline} />}
      {day.shift && <OrderLog day={day} />}
      {eddie && !call && <div className="summer-note"><UserRound size={21} /><div>
        <b>Day off · The old crew</b>
        <p>{eddie}</p>
      </div></div>}
      {mina && !call && <div className="summer-note"><NotebookText size={21} /><div>
        <b>{meetingMina(day) ? 'The noon bus' : day.shift?.mina === 'race' ? 'Next June' : 'Breakfast on the green'}</b>
        <p>{mina}</p>
      </div></div>}
      {day.shift && morning.number === 43 && !call && <div className="summer-note"><NotebookText size={21} /><div>
        <b>Jo’s bread route · A favor for June</b>
        {breadDone(day) ? <p>Empty trays back at the bakery. June’s on her way to see Jo.</p> : day.dusk !== null
          ? <p>June’s finished the rounds for today.</p> : <>
            <p>June · {dialogue.incidental.juneOven}</p>
            <p>No fare · Take the SUV to June’s Bakery. Hand off the bread at Stockyard, Riverside and Mill yard. Bring the trays back to June.</p>
            <div className="summer-presets">
              <button data-slot="button" disabled={!breadAvailable(flight)} onClick={() => send('bread')}>
                {day.shift.bread ? 'Resume · ' + breadStops[day.shift.bread.stop][1] : dialogue.bread.volunteer}
              </button>
            </div>
          </>}
      </div></div>}
      {cabin && !call && <div className="summer-note"><Wrench size={21} /><div>
        <b>{favour ? favourTitle + ' · A favor for Ruth' : 'Turnoff Cabin'}</b>
        <p>{cabin}</p>
        {favour && <div className="summer-presets">
          <button data-slot="button" disabled={inCharge(flight)} onClick={() => send('ruth')}>
            {favour === 'available' ? 'Help Ruth' : favour === 'search' ? 'Find the cabin' : 'Find Ruth'}
          </button>
        </div>}
      </div></div>}
      {day.shift && (day.shift.landmarks || !!morning.season?.worked) && !call &&
        <div className="summer-intro summer-navigation">
          <Navigation size={20} />
          <div>
            <b>Kit’s directions</b>
            <p>Fly without sky markers until you turn the full route back on. The chart still shows the route, and landing markers return on approach. Fly one routine job at a time this way for a {100 * localRate}% tip.</p>
            <div className="summer-presets">
              <button data-slot="button" aria-pressed={!!day.shift.landmarks} onClick={() => send('landmarks', true)}>
                {day.shift.landmarks ? 'Restore full route' : 'Fly by landmarks'}
              </button>
              {directionsFor(flight)?.clue && <button data-slot="button" onClick={() => send('directions')}>Say again, Kit</button>}
            </div>
          </div>
        </div>}
      {recovery && <p>Arrange helicopter recovery at bedtime in your cabin.</p>}
    </div>
  )
  const accounts = <Accounts flight={flight} recover={recover} offer={offer} report={bedtime && !blocked ? draft : undefined} />
  return (
    <KeyboardDialog className="valley-book" globalMenu confirmation={!!review} label={rules || review ? title : desk}
      focusKey={focusKey} onClose={back}>
      <section className={showTabs ? 'summer-board' : undefined}>
        <div className="valley-book-head">
          <DispatchScene evening={bedtime || phase === 'Dusk' || phase === 'Night'} night={phase === 'Night'} />
          <div className="valley-heading">
            <span className="valley-label"><Helicopter size={19} /> Riverside Dispatch</span>
            <h2>{title}</h2>
            <div><Light size={16} /> {day.shift ? calendar(morning.number) : 'Day ' + morning.number} · {phase}
              {!rules && <span>{status}</span>}
            </div>
          </div>
          <button data-slot="button" data-menu-secondary onClick={review ? back : close} aria-label="Close"><X size={20} /></button>
        </div>
        {showTabs ? (
          <div className="valley-book-grid">
            <div className="summer-pages">
              <div ref={tabRow} className="summer-tabs" role="group" aria-label="Job board pages" data-pad-tabs>
                {['Jobs', 'Extra work', 'Dispatch help', 'Blackwood'].map(name => <button key={name} data-slot="button"
                  aria-pressed={page === name}
                  data-initial-focus={name === page && page !== 'Jobs' && !practice || undefined}
                  onClick={() => setPage(name)}>{name}</button>)}
              </div>
              <div key={focusKey} className="valley-book-scroll" role="region" aria-label={focusKey} data-controller-scroll>
                {page === 'Extra work' ? <ExtraOrders flight={flight} send={send} showPrint={showPrint}
                  learning={learning} showPractice={showPractice} review={setReview} /> :
                  page === 'Dispatch help' ? <DispatchHelp flight={flight} send={send} rehearsal={rehearsal} /> :
                  page === 'Blackwood' ? <BlackwoodDesk flight={flight} send={send} /> : listings}
              </div>
            </div>
            <div className="valley-book-scroll" data-controller-scroll>{accounts}</div>
          </div>
        ) : (
          <div key={title} className="valley-book-scroll" data-controller-scroll>
            {rules ? <FlyingRules /> : review ? <OrderReview day={day} choice={review} /> : (
              <div className="valley-book-grid">
                {desk === 'Job board' ? listings : (
                  <div className="valley-orders">
                    {bedtime && <DailyResult day={day} recover={recover} />}
                    {day.shift && !blocked && <KitsAdvice flight={flight} send={send} say={say} choice={draft} />}
                    {day.shift && !blocked && <ReputationReport flight={flight} choice={draft} />}
                    {day.shift && !blocked && <EveningPayment day={day} choice={draft} change={setChoice} />}
                    <WorkLog jobs={jobs} />
                    {day.shift && <OrderLog day={day} />}
                    {offer && (
                      <button data-slot="button" className="valley-recovery" aria-pressed={recover} onClick={() => {
                        setRequested(!recover)
                        setChoice(choice, !recover)
                      }}>
                        <span className="valley-toggle">{recover && <Check size={16} />}</span>
                        <b>Recover helicopter</b>
                        <strong>{money(recoveryFee)}</strong>
                        <span>Bo can bring it back to Riverside overnight.</span>
                      </button>
                    )}
                    {recovery === 'blocked' && <p>Move your SUV off the Riverside pad to arrange recovery.</p>}
                    {(blocked || unfinished) && <p className="valley-advice" data-alert>
                      <TriangleAlert size={19} />
                      {blocked || 'Turn in now and you’ll miss the remaining fares.'}
                    </p>}
                  </div>
                )}
                {accounts}
              </div>
            )}
          </div>
        )}
        {warning && <p role="alert">{warning}</p>}
        {!(connected && rules) && <div className={'valley-book-buttons' + (day.shift ? ' summer-footer' : '')}>
          {review ? (
            <>
              <button data-slot="cancel" data-initial-focus onClick={back}><ChevronLeft size={17} /> Go back</button>
              <button className={review === 'release' ? 'summer-risk' : 'valley-accept'} data-slot="button"
                onClick={() => send(review === 'release' ? 'release' : { order: review, acceptRisk: true })}>
                {review === 'release' ? 'Release order' : 'Take the order'}
              </button>
            </>
          ) : rules ? (
            <button data-slot="button" data-initial-focus onClick={back}><ChevronLeft size={17} />
              Back to job board</button>
          ) : desk === 'Job board' ? (
            <>
              <button data-slot="button" data-menu-id="rules" onClick={() => setRules(true)}><BookOpen size={17} /> Flying rules</button>
              {call && <button data-slot="button" onClick={() => setRefuse(true)}>
                {call.offer ? 'Ignore call…' : 'Abandon rescue…'}</button>}
              <button data-slot="button" className="valley-accept" onClick={close} data-initial-focus={!unfinished || undefined}>
                {fromPause ? 'Back to pause' : 'Back to the valley'} <ArrowRight size={18} />
              </button>
            </>
          ) : (
            <>
              <button data-slot="button" data-initial-focus={unfinished || !!blocked || losing || undefined} onClick={close}>
                <ChevronLeft size={17} /> Stay up
              </button>
              {day.shift && !blocked && day.dusk === null && <button data-slot="button" onClick={() => send('sunset')}>
                <Sunset size={17} /> Watch the sunset</button>}
              {!blocked && meteorShower(day) && <button data-slot="button" onClick={() => send('stars')}>
                <Stars size={17} /> Watch the stars</button>}
              {!blocked && (
                <button data-slot="button" data-bedtime className={losing ? 'summer-risk' : 'valley-accept'}
                  data-initial-focus={!unfinished && !losing || undefined} onClick={() => losing ? setEnd(true) : confirm(recover, draft)}>
                  <Moon size={17} /> {last ? losing ? 'End season…' : 'Finish summer' : 'Sleep until morning'}
                </button>
              )}
            </>
          )}
        </div>}
        <DialogPad {...pad} scroll={!review} back={rules ? 'Job board' : practice ? 'Paid work' : bedtime ? 'Stay up' : 'Back'}
          backButton={rules ? back : undefined} />
      </section>
    </KeyboardDialog>
  )
}
