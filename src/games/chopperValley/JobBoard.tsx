import { Fragment, useState } from 'react'
import { ArrowRight, Check, Moon, Navigation, NotebookText, X } from 'lucide-react'
import { KeyboardDialog } from '../hardVacuum/KeyboardDialog'
import {
  balance,
  bonus,
  cleanDayBonus,
  fines,
  type Violation,
  money,
  fuelBill,
  maintenance,
  takeHome,
  phaseOfDay,
  rent,
  food,
  litrePrice,
  serviceBase,
  servicePerMinute,
  recoveryFee,
} from './daybook'
import { client, introduction, jobHint, order } from './jobs'
import { bedtimeBlocker, recoveryStatus, type WorkingFlight } from './workingDay'
import { quietHeight } from './flyingRules'
import { reserveLitres } from './engine'
import './jobBoard.css'

export type Desk = 'Job board' | 'Turn in' | 'Restart day'

export function JobBoard({
  flight,
  desk,
  close,
  track,
  confirm,
  warning,
}: {
  flight: WorkingFlight
  desk: Desk
  close: () => void
  track: (index: number) => void
  confirm: (recover: boolean) => void
  warning: string
}) {
  const { day, engine, time } = flight
  const { morning, jobs } = day
  const bedtime = desk === 'Turn in'
  const restart = desk === 'Restart day'
  const unfinished = jobs.some((job) => !job.paid)
  const blocked = bedtime && bedtimeBlocker(flight)
  const [requested, setRequested] = useState(false)
  const recovery = !blocked && !restart && recoveryStatus(flight)
  const recover = bedtime && recovery === 'available' && requested
  const afterBills = takeHome(day, recover)
  const fuel = Math.floor(engine.fuel)
  const minutes = Math.floor(day.engineTicks / 3600)
  const seconds = Math.floor(day.engineTicks / 60) % 60
  const title = bedtime ? 'Call it a day?' : restart ? 'Start this day over?' : 'Job board'
  return (
    <KeyboardDialog className="valley-book" globalMenu label={desk} focusKey={desk} onClose={close}>
      <section data-controller-scroll>
        <div className="valley-book-head">
          <span>Riverside Dispatch</span>
          <b>
            Day {morning.number} · {phaseOfDay(day, time)}
          </b>
          <button data-slot="button" onClick={close} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <div className="valley-book-grid">
          <div className="valley-orders">
            <h2>{title}</h2>
            {restart ? (
              <p>
                Go back to this morning in the cabin with {money(morning.balance)} and{' '}
                {Math.floor(morning.aircraft.fuel)} L in the tank. Today’s work, pay and spending will be
                undone.
              </p>
            ) : bedtime ? (
              <>
                <p>
                  {blocked ||
                    (unfinished
                      ? 'You still have work on the board. Sleeping gives up the remaining fares. You’ll still pay tonight’s bills.'
                      : 'Everyone’s accounted for. Sleep until morning and settle tonight’s bills.')}
                </p>
                {recovery === 'blocked' && <p>Move your pickup off the Riverside pad to arrange recovery.</p>}
                {recovery === 'available' && (
                  <button
                    data-slot="button"
                    className="valley-order"
                    aria-pressed={recover}
                    onClick={() => setRequested(!recover)}
                  >
                    <span className="valley-order-title">
                      <b>Recover helicopter</b>
                      <strong>{money(recoveryFee)}</strong>
                    </span>
                    <span>Bo Ward can bring it back to Riverside overnight. You’ll still need to refuel.</span>
                    <span className="valley-order-task">
                      {recover ? (
                        <>
                          <Check size={14} /> Added to tonight’s bills
                        </>
                      ) : (
                        'Add to tonight’s bills'
                      )}
                    </span>
                  </button>
                )}
                <p aria-live="polite">
                  You’ll wake up with <b>{money(afterBills)}</b> and <b>{fuel} L</b> in the tank.
                </p>
              </>
            ) : (
              <>
                {jobs.map((job, i) => {
                  const request = order(job)
                  const active = i === day.selected && !job.paid
                  return (
                    <button
                      data-slot="button"
                      key={job.id}
                      className="valley-order"
                      data-initial-focus={active || undefined}
                      aria-pressed={active}
                      disabled={job.paid}
                      onClick={() => track(i)}
                    >
                      <span className="valley-order-title">
                        <b>{request.title}</b>
                        <strong>
                          {job.paid && <Check size={16} />} {money(request.fare)}
                        </strong>
                      </span>
                      <span className="valley-order-route">
                        {request.from} <ArrowRight size={14} /> {request.to}
                      </span>
                      <span>
                        <b>{client(job).name}</b> · {introduction(job)}
                      </span>
                      <span>{request.request}</span>
                      <span className="valley-order-task">
                        {job.paid ? (
                          <>
                            <Check size={14} /> Paid
                          </>
                        ) : active ? (
                          <>
                            <Navigation size={14} /> {jobHint(flight, job)}
                          </>
                        ) : (
                          <>
                            <ArrowRight size={14} /> Follow this job
                          </>
                        )}
                      </span>
                    </button>
                  )
                })}
                {!unfinished && (
                  <p>
                    {day.dusk === null ? 'Head back to Riverside before sunset.' : 'Your evening is free.'} Your
                    cabin is southwest of Dispatch.
                  </p>
                )}
              </>
            )}
            <div className="valley-book-buttons">
              {desk === 'Job board' ? (
                <button
                  data-slot="button"
                  className="valley-accept"
                  onClick={close}
                  data-initial-focus={!unfinished || undefined}
                >
                  Back to the valley <ArrowRight size={18} />
                </button>
              ) : (
                <>
                  <button
                    data-slot="button"
                    data-initial-focus={unfinished || restart || !!blocked || undefined}
                    onClick={close}
                  >
                    {restart ? 'Keep going' : 'Stay up'}
                  </button>
                  {!blocked && (
                    <button
                      data-slot="button"
                      className="valley-accept"
                      data-initial-focus={(!unfinished && !restart) || undefined}
                      onClick={() => confirm(recover)}
                    >
                      {bedtime ? (
                        <>
                          <Moon size={16} /> Sleep until morning
                        </>
                      ) : (
                        'Restart day'
                      )}
                    </button>
                  )}
                </>
              )}
            </div>
            {warning && <p role="alert">{warning}</p>}
          </div>
          <aside className="valley-ledger">
            <h3>
              <NotebookText size={17} /> Day {morning.number} accounts
            </h3>
            <dl>
              <dt>Opening balance</dt>
              <dd>{money(morning.balance, true)}</dd>
              <dt>Fares earned</dt>
              <dd>+{money(day.earnings, true)}</dd>
              <dt>Fuel · {day.litres.toFixed(1)} L</dt>
              <dd>−{money(fuelBill(day), true)}</dd>
              {(Object.keys(fines) as Violation[]).map(kind => {
                const count = day.record.counts[kind]
                return count > 0 && (
                  <Fragment key={kind}>
                    <dt data-debt>{fines[kind].title}{count > 1 && ' × ' + count}</dt>
                    <dd data-debt>−{money(count * fines[kind].cents, true)}</dd>
                  </Fragment>
                )
              })}
              <dt>Balance now</dt>
              <dd>{money(balance(day), true)}</dd>
            </dl>
            <h4>Due tonight</h4>
            <dl>
              <dt>Cabin rent</dt>
              <dd>−{money(rent, true)}</dd>
              <dt>Food</dt>
              <dd>−{money(food, true)}</dd>
              <dt>Maintenance</dt>
              <dd>−{money(maintenance(day), true)}</dd>
              {bedtime && recovery === 'available' && (
                <>
                  <dt>Recovery</dt>
                  <dd>{recover ? '−' + money(recoveryFee, true) : '—'}</dd>
                </>
              )}
              {bonus(day) > 0 && (
                <>
                  <dt>Clean day bonus</dt>
                  <dd>+{money(bonus(day), true)}</dd>
                </>
              )}
              <dt>After bills</dt>
              <dd data-debt={afterBills < 0}>{money(afterBills, true)}</dd>
            </dl>
            <p>
              {money(serviceBase)} daily + {money(servicePerMinute)}/min · {minutes}m {seconds}s logged
            </p>
            <div className="valley-ledger-fuel" data-low={fuel <= reserveLitres}>
              <b>{fuel} L remaining</b>
              <br />
              Riverside pump · {money(litrePrice, true)}/L
              {desk === 'Job board' && recovery && <p>Arrange helicopter recovery at bedtime in your cabin.</p>}
            </div>
            {desk === 'Job board' && (
              <div className="valley-flight-rules">
                <h4>Flying over Blackwood</h4>
                <p>Use the white corners on Town green north of Main Street.
                  Other town landings cost {money(fines.town.cents)}.
                  Blocking the highway or bridge costs {money(fines.road.cents)}.</p>
                <p>Keep {quietHeight.day} m above homes by day and {quietHeight.night} m at night.
                  Fines are {money(fines.noise.cents)} and {money(fines.night.cents)}.
                  Flameouts and rescue patients aboard are exempt.</p>
                <p>Finish all jobs without a fine for {money(cleanDayBonus)} extra at bedtime.
                  The pickup is free to drive.</p>
              </div>
            )}
          </aside>
        </div>
      </section>
    </KeyboardDialog>
  )
}
