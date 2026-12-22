import { Fragment, useState } from 'react'
import {
  ArrowRight, Binoculars, BookOpen, Cable, Check, ChevronLeft, CircleCheck, Clock3,
  Cross, Fuel, Helicopter, Moon, Navigation, NotebookText, Package, Radio, RotateCcw,
  Sun, Sunrise, Sunset, TriangleAlert, UserRound, Wind, Wrench, X,
} from 'lucide-react'
import { KeyboardDialog } from '../hardVacuum/KeyboardDialog'
import {
  balance, boardJobs, bonus, cleanDayBonus, fines, money, fuelBill, maintenance, repairCosts,
  service, takeHome, phaseOfDay, rent, food, litrePrice, serviceBase, servicePerMinute,
  recoveryFee, type Booking, type Damage, type Day, type Violation,
} from './daybook'
import { caller, passengerNames, introduction, jobHint, jobRoute, order } from './jobs'
import { forecasts } from './story/schema'
import { callPremium } from './story/rates'
import { story } from './story/book'
import { requestFor } from './story/runtime'
import { bedtimeBlocker, recoveryStatus, type WorkingFlight } from './workingDay'
import { quietHeight } from './flyingRules'
import { reserveLitres, tankLitres } from './engine'
import { DispatchScene, DispatchStamp } from './DispatchScene'
import { JobChart } from './JobChart'
import './jobBoard.css'

export type Desk = 'Job board' | 'Turn in' | 'Restart day'

function jobType(job: Booking) {
  const work = order(job)
  if (work.kind === 'freight') return { name: 'Freight', Icon: Package }
  if (work.kind === 'sling') return { name: 'Sling load', Icon: Cable }
  if (work.call) return { name: 'Rescue', Icon: Cross }
  if (work.sights) return { name: 'Sightseeing', Icon: Binoculars }
  return { name: 'Passenger', Icon: UserRound }
}

function Orders({ flight, jobs, track }: { flight: WorkingFlight; jobs: Booking[]; track: (index: number) => void }) {
  const { day } = flight
  const initial = jobs.find(job => job.offer === 'radio') ?? day.jobs[day.selected] ?? jobs.find(job => !job.paid)
  return (
    <>
      {jobs.map(job => {
        const request = order(job)
        const { name, Icon } = jobType(job)
        const active = job === day.jobs[day.selected] && !job.paid
        const radio = job.offer === 'radio'
        const source = caller(job)
        return (
          <button
            data-slot="button"
            key={job.id}
            className="valley-order"
            data-initial-focus={job === initial || undefined}
            data-offer={job.offer}
            aria-pressed={active}
            disabled={job.paid}
            onClick={() => track(day.jobs.indexOf(job))}
          >
            <span className="valley-order-title">
              <span className="valley-kind" data-kind={name}>{radio ? <Radio size={23} /> : <Icon size={22} />}</span>
              <span>
                <span className="valley-label">{radio ? (name === 'Rescue' ? 'Emergency' : 'Late request') : name}
                  {job.call && !job.paid && <em>+{callPremium}% included</em>}
                  {active && <em>Tracking</em>}
                  {!active && !job.paid && !job.offer && <em>Accepted</em>}
                  {job.paid && <em><Check size={13} /> Paid</em>}
                </span>
                <b>{request.title}</b>
              </span>
              <strong>{money(job.received ?? request.fare)}</strong>
            </span>
            {jobs.length === 1 && !job.paid && <JobChart job={job} />}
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
            <span className="valley-request">{requestFor(story, flight.day.morning.number, job.id, flight.memories, job.terms)}</span>
            {!job.paid && <span className="valley-order-task">
              {radio ? <><Radio size={17} /> Respond to call</> :
                job.offer ? <><Check size={16} /> Accept job</> :
                active ? <><Navigation size={16} /> {jobHint(flight, job)}</> : <><ArrowRight size={16} /> Follow this job</>}
            </span>}
          </button>
        )
      })}
      {day.finished === null && jobs.every(j => j.paid) && (
        <p className="valley-advice"><Radio size={19} /> On standby. Keep the radio on for the next call.</p>
      )}
      {day.finished !== null && (
        <p className="valley-advice">
          <CircleCheck size={19} />
          {day.dusk === null ? 'Head back to Riverside before sunset.' : 'Your evening is free.'} Your cabin is southwest of Dispatch.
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
        <span>Riverside · {money(litrePrice, true)}/L</span>
      </div>
    </div>
  )
}

function DailyResult({ day, recover }: { day: Day; recover: boolean }) {
  const income = day.earnings + bonus(day)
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
              <span>{passengerNames(job)} · {request.to}</span>
            </span>
            {job.paid
              ? <strong><CircleCheck size={15} /> +{money(job.received ?? request.fare)}</strong>
              : <em>{job.offer === 'radio' ? 'Unanswered' : job.offer ? 'Not taken' : 'Unfinished'}</em>}
          </div>
        )
      })}
    </div>
  )
}

function Accounts({ flight, recover, offer }: { flight: WorkingFlight; recover: boolean; offer: boolean }) {
  const { day } = flight
  const { repairs } = day
  const afterBills = takeHome(day, recover)
  return (
    <aside className="valley-ledger" aria-label="Daily accounts">
      <h3><NotebookText size={19} /> Day {day.morning.number} accounts</h3>
      <dl>
        <dt>Opening balance</dt>
        <dd>{money(day.morning.balance, true)}</dd>
        <dt>Fares earned</dt>
        <dd data-credit={day.earnings > 0}>{day.earnings > 0 && '+'}{money(day.earnings, true)}</dd>
        <dt>Fuel bought · {day.litres.toFixed(1)} L</dt>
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
        <dt className="valley-subtotal">Balance now</dt>
        <dd className="valley-subtotal" data-debt={balance(day) < 0}>{money(balance(day), true)}</dd>
      </dl>
      <h4 className="valley-label"><Moon size={15} /> Due tonight</h4>
      <dl>
        <dt>Cabin rent</dt>
        <dd>−{money(rent, true)}</dd>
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
        {bonus(day) > 0 && <><dt>Clean day bonus</dt><dd data-credit>+{money(bonus(day), true)}</dd></>}
      </dl>
      <dl className="valley-net" aria-live="polite" data-debt={afterBills < 0}>
        <dt><Sunrise size={19} /> After bills</dt>
        <dd>{money(afterBills, true)}</dd>
      </dl>
      <FlightLog flight={flight} />
    </aside>
  )
}

function FlyingRules() {
  return (
    <div className="valley-flight-rules">
      <div>
        <h3>Flying over Blackwood</h3>
        <p>Land inside the four white corners on Town green, north of Main Street.
          Other town landings cost {money(fines.town.cents)}. Blocking the highway or bridge costs {money(fines.road.cents)}.</p>
        <p>Stay {quietHeight.day} m above homes by day and {quietHeight.night} m at night.
          A noise complaint costs {money(fines.noise.cents)} by day or {money(fines.night.cents)} at night.</p>
        <p>Fines come out of your balance immediately. Flameouts and rescue patients aboard are exempt.</p>
        <p>Finish all jobs without a fine for {money(cleanDayBonus)} extra at bedtime. The SUV is free to drive.</p>
        <p>Flying a local job pays the same fare. Fuel and service can cost more than you earn.</p>
      </div>
      <div>
        <h3>Helicopter maintenance</h3>
        <p>Service costs {money(serviceBase)} daily plus {money(servicePerMinute)} per engine minute.
          Repairs are due at bedtime. One scrape or a string of bounces counts once, at the highest rate.</p>
        <dl>
          <dt>Hard landing</dt><dd>{money(repairCosts['Hard landing'])}</dd>
          <dt>Tree, edge or obstacle</dt><dd>{money(repairCosts['Obstacle strike'])}</dd>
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
  desk,
  close,
  fromPause,
  track,
  confirm,
  warning,
}: {
  flight: WorkingFlight
  desk: Desk
  close: () => void
  fromPause: boolean
  track: (index: number) => void
  confirm: (recover: boolean) => void
  warning: string
}) {
  const { day, time } = flight
  const { morning } = day
  const jobs = boardJobs(day)
  const incoming = jobs.filter(job => job.offer === 'radio')
  const bedtime = desk === 'Turn in'
  const completed = jobs.filter(job => job.paid).length
  const unfinished = day.finished === null
  const available = jobs.filter(job => job.offer === 'board').length
  const status = incoming.length > 1 ? incoming.length + ' incoming calls' :
    incoming.length ? jobType(incoming[0]).name === 'Rescue' ? 'Incoming rescue call' : 'Last-minute request' :
    !jobs.length ? 'On standby' :
    available === jobs.length ? available === 1 ? '1 job available' : available + ' jobs available' :
    completed + ' of ' + jobs.length + ' complete'
  const blocked = bedtime && bedtimeBlocker(flight)
  const [requested, setRequested] = useState(false)
  const [rules, setRules] = useState(false)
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
        </section>
      </KeyboardDialog>
    )
  }
  const recovery = !blocked && recoveryStatus(flight)
  const offer = bedtime && recovery === 'available'
  const recover = offer && requested
  const phase = phaseOfDay(day, time)
  const Light = { Morning: Sunrise, Afternoon: Sun, Dusk: Sunset, Night: Moon }[phase]
  const title = rules ? 'Flying rules' : bedtime ? 'Daily report' :
    incoming.length && jobs.length === 1 ? 'Dispatch radio' : 'Job board'
  const back = () => setRules(false)
  return (
    <KeyboardDialog className="valley-book" globalMenu label={rules ? title : desk}
      focusKey={rules ? title : desk} onClose={rules ? back : close}>
      <section>
        <div className="valley-book-head">
          <DispatchScene evening={bedtime || phase === 'Dusk' || phase === 'Night'} />
          <div className="valley-heading">
            <span className="valley-label"><Helicopter size={19} /> Riverside Dispatch</span>
            <h2>{title}</h2>
            <div><Light size={16} /> Day {morning.number} · {phase}
              {!rules && <span>{status}</span>}
            </div>
          </div>
          <button data-slot="button" onClick={close} aria-label="Close"><X size={20} /></button>
        </div>
        <div key={title} className="valley-book-scroll" data-controller-scroll>
          {rules ? <FlyingRules /> : (
            <div className="valley-book-grid">
              <div className="valley-orders" data-count={jobs.length}>
                {desk === 'Job board' ? <Orders flight={flight} jobs={jobs} track={track} /> : (
                  <>
                    {bedtime && <DailyResult day={day} recover={recover} />}
                    <WorkLog jobs={jobs} />
                    {offer && (
                      <button data-slot="button" className="valley-recovery" aria-pressed={recover} onClick={() => setRequested(!recover)}>
                        <span className="valley-toggle">{recover && <Check size={16} />}</span>
                        <b>Recover helicopter</b>
                        <strong>{money(recoveryFee)}</strong>
                        <span>Bo Ward can bring it back to Riverside overnight. You’ll still need to refuel.</span>
                      </button>
                    )}
                    {recovery === 'blocked' && <p>Move your SUV off the Riverside pad to arrange recovery.</p>}
                    <p className="valley-advice" data-alert={!!blocked || unfinished}>
                      {blocked || unfinished ? <TriangleAlert size={19} /> : <CircleCheck size={19} />}
                      {blocked || (unfinished
                        ? 'Sleeping gives up the remaining fares. You’ll still pay tonight’s bills.'
                        : 'All jobs complete. Sleep until morning to settle tonight’s bills.')}
                    </p>
                  </>
                )}
                {desk === 'Job board' && recovery && <p>Arrange helicopter recovery at bedtime in your cabin.</p>}
              </div>
              <Accounts flight={flight} recover={recover} offer={offer} />
            </div>
          )}
        </div>
        {warning && <p role="alert">{warning}</p>}
        <div className="valley-book-buttons">
          {rules ? (
            <button data-slot="button" data-initial-focus onClick={back}><ChevronLeft size={17} /> Back to job board</button>
          ) : desk === 'Job board' ? (
            <>
              <button data-slot="button" onClick={() => setRules(true)}><BookOpen size={17} /> Flying rules</button>
              <button data-slot="button" className="valley-accept" onClick={close} data-initial-focus={!unfinished || undefined}>
                {fromPause ? 'Back to pause' : 'Back to the valley'} <ArrowRight size={18} />
              </button>
            </>
          ) : (
            <>
              <button data-slot="button" data-initial-focus={unfinished || !!blocked || undefined} onClick={close}>
                <ChevronLeft size={17} /> Stay up
              </button>
              {!blocked && (
                <button data-slot="button" className="valley-accept"
                  data-initial-focus={!unfinished || undefined} onClick={() => confirm(recover)}>
                  <Moon size={17} /> Sleep until morning
                </button>
              )}
            </>
          )}
        </div>
      </section>
    </KeyboardDialog>
  )
}
