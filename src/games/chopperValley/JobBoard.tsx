import { ArrowRight, Check, Moon, Navigation, NotebookText, X } from 'lucide-react'
import { KeyboardDialog } from '../hardVacuum/KeyboardDialog'
import {
  balance,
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
} from './daybook'
import { client, introduction, jobHint, order } from './jobs'
import { bedtimeBlocker, type WorkingFlight } from './workingDay'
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
  confirm: () => void
  warning: string
}) {
  const { day, engine, time } = flight
  const { morning, jobs } = day
  const bedtime = desk === 'Turn in'
  const restart = desk === 'Restart day'
  const unfinished = jobs.some((job) => !job.paid)
  const blocked = bedtime && bedtimeBlocker(flight)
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
                <p>
                  You’ll wake up with <b>{money(takeHome(day))}</b> and <b>{fuel} L</b> in the tank.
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
                      onClick={confirm}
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
              <dt>After bills</dt>
              <dd data-debt={takeHome(day) < 0}>{money(takeHome(day), true)}</dd>
            </dl>
            <p>
              {money(serviceBase)} daily + {money(servicePerMinute)}/min · {minutes}m {seconds}s logged
            </p>
            <div className="valley-ledger-fuel" data-low={fuel <= reserveLitres}>
              <b>{fuel} L remaining</b>
              <br />
              Riverside pump · {money(litrePrice, true)}/L
            </div>
          </aside>
        </div>
      </section>
    </KeyboardDialog>
  )
}
