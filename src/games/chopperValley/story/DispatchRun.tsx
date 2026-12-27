import { useState } from 'react'
import { Check, FastForward, Play, Radio, RotateCcw } from 'lucide-react'
import { acceptOffer, assignments, boardJobs, checkBoard, dayClear, money, openDay, settle, updateRadio } from '../daybook'
import { jobSites } from '../jobs'
import { firstMorning } from '../workingDay'
import { IconButton, LinkTo, Pick } from './controls'
import { names, route } from './library'
import { describeCall } from './planning'
import { nightRescue, storyQuote } from './rates'
import { receipts, laterChanges } from './rehearsal'
import { rehearse } from './storage'
import { validateStory } from './validate'
import { requestFor } from './runtime'
import { isRescue, type Story } from './schema'

function Later({ book, n, paid }: { book: Story; n: number; paid: string[] }) {
  const [pick, select] = useState('')
  const [skipped, compare] = useState('')
  const [error, fail] = useState('')
  const lines = laterChanges(book, n, paid)
  const hit = lines.find((l) => l.id === pick) ?? lines[0]
  if (!hit) return null
  const skip = hit.id === skipped
  const labels = Object.fromEntries(
    lines.map((l) => [
      l.id,
      'Day ' +
        l.day +
        ' · ' +
        'Brief for “' + book.missions[l.target].title + '”',
    ]),
  )
  function play() {
    try {
      rehearse(book, hit.day, { memories: skip ? hit.without : hit.memories })
      fail('')
    } catch (e) {
      fail((e as Error).message)
    }
  }
  return (
    <section className="bw-later" aria-label="What changes later">
      <h3>What changes later</h3>
      {lines.length > 1 ? (
        <Pick
          label="Later moment"
          compact
          options={labels}
          value={hit.id}
          set={(id) => {
            select(id)
            compare('')
          }}
        />
      ) : (
        <b>{labels[hit.id]}</b>
      )}
      <div className="bw-ticket">
        <p className="bw-hint">
          If you {skip ? 'skip' : 'finish'} “{book.missions[hit.job].title}”
        </p>
        <p className="bw-request" aria-live="polite">
          {skip ? hit.prior : hit.line}
        </p>
        <div className="bw-heading">
          <button onClick={() => compare(skip ? '' : hit.id)}>
            {skip ? 'With this job' : 'Without this job'}
          </button>
          <LinkTo section="missions" id={hit.target}>
            Edit brief
          </LinkTo>
        </div>
      </div>
      <button className="bw-meet" disabled={!!validateStory(book).length} onClick={play}>
        <Play size={15} />
        Play this version of day {hit.day}
      </button>
      {error && (
        <p className="bw-warning" role="alert">
          {error}
        </p>
      )}
      <p className="bw-hint">
        People remember the work you chose here. The pilot starts with a fresh balance and no prior meetings.
      </p>
    </section>
  )
}

// Use the actual dispatch ledger in isolation. No elapsed time is
// inferred from the route. The writer can play out either ordering of
// a payment and a timer without ever running a flight or a save.
export function DispatchRun({ book, n }: { book: Story; n: number }) {
  const start = () => ({
    now: 0,
    day: openDay({ ...firstMorning(), number: n }, assignments(book.days[n - 1]).map(row =>
      typeof row !== 'string' && nightRescue(book, n, row.id) && !row.call
        ? { ...row, overnight: true, offer: 'standby' as const } : row)),
    log: [] as string[],
  })
  const [trial, set] = useState(start)
  const { day, now, log } = trial
  const checked = day.checkedIn !== undefined
  const work = boardJobs(day).filter((j) => !j.paid)
  const incoming = work.filter((j) => j.offer === 'radio')
  const memories = receipts(book, n, day.jobs.filter(j => j.paid).map(j => j.id))
  const clock = day.radioAt
  const finished = day.finished !== null
  const period = finished ? 'evening' : day.jobs.some((j) => j.paid) ? 'afternoon' : 'morning'
  function advance(action: 'check' | 'wait' | number) {
    const next = structuredClone(trial)
    const shift = next.day
    if (action === 'check') {
      checkBoard(shift, now)
      next.log.push('Checked in at Riverside')
    } else if (action === 'wait') {
      if (clock === undefined) return
      next.now = clock
      next.log.push('Waited ' + (clock - now) + ' sec')
      updateRadio(shift, clock)
    } else {
      const job = shift.jobs[action]
      const m = book.missions[job.id]
      if (acceptOffer(shift, job, now)) {
        next.log.push('Accepted “' + m.title + '”')
      } else {
        const value = storyQuote(book, job.id, jobSites(), !!job.call || nightRescue(book, n, job.id)).fare
        settle(shift, job, value, now, m.title)
        next.log.push(money(value) + ' earned · ' + m.title)
      }
    }
    const alarm = shift.jobs.find(j => j.overnight && j.offer === 'standby')
    if (alarm && dayClear(shift)) {
      shift.finished = null
      alarm.offer = 'radio'
      shift.transmission = alarm.id
      next.log.push('Overnight rescue')
    }
    for (const [i, j] of shift.jobs.entries()) {
      if (day.jobs[i].offer === 'standby' && j.offer === 'radio')
        next.log.push('Call · ' + book.missions[j.id].title)
    }
    set(next)
  }
  return (
    <aside className="bw-reader bw-run" aria-label="Dispatch rehearsal">
      <div className="bw-heading">
        <h2>Day {n} · Rehearsal</h2>
        <IconButton title="Restart rehearsal" click={() => set(start())}>
          <RotateCcw size={16} />
        </IconButton>
      </div>
      <p className="bw-hint">
        Check in and try the jobs in any order. Only waiting advances the timer. This stays in the editor.
      </p>
      <div className="bw-quote" aria-live="polite">
        <p>
          {finished
            ? 'All jobs paid · Return to base'
            : incoming.length > 1
              ? incoming.length + ' incoming calls'
              : incoming.length
                ? 'On the radio · ' + book.missions[incoming[0].id].title
                : checked
                  ? 'On duty · ' + (period === 'morning' ? 'Morning' : 'Afternoon')
                  : 'Before check-in'}
        </p>
        <div>
          <b>Fares earned</b>
          <output aria-label="Fares earned">{money(day.earnings)}</output>
        </div>
      </div>
      {!checked && (
        <button className="bw-primary" disabled={!day.jobs.length} onClick={() => advance('check')}>
          Check in
        </button>
      )}
      {checked && clock !== undefined && (
        <button className="bw-advance" onClick={() => advance('wait')}>
          <FastForward size={15} />
          Wait {clock - now} seconds
        </button>
      )}
      {!day.jobs.length && <p className="bw-hint">Add a job to try this day.</p>}
      {checked && !finished && !work.length && (
        <p className="bw-hint">
          {clock !== undefined
            ? 'No jobs on the board yet. Try waiting for a call.'
            : 'Check the triggers. No one can call next.'}
        </p>
      )}
      {work.map((j) => {
        const m = book.missions[j.id]
        const person = m.contacts?.find((c) => c.role === 'caller')?.person ?? m.client
        const label = j.offer === 'radio' ? 'Answer' : j.offer ? 'Accept' : 'Finish'
        return (
          <article key={j.id} data-call={!!j.call} className="bw-ticket bw-slot">
            <header>
              <span className="bw-cap">
                {j.offer === 'radio' ? (
                  <>
                    <Radio size={15} />
                    {isRescue(m.type) ? 'Rescue' : 'Call'}
                  </>
                ) : j.offer ? (
                  'Booked'
                ) : (
                  'Accepted'
                )}{' '}
                · {names[person]}
              </span>
            </header>
            <div className="bw-heading">
              <b>{m.title}</b>
              <strong>{money(storyQuote(book, j.id, jobSites(), !!j.call || nightRescue(book, n, j.id)).fare)}</strong>
            </div>
            <p className="bw-route">{route(m)}</p>
            {j.offer === 'radio' && <p className="bw-request">{requestFor(book, n, j.id, memories)}</p>}
            {j.call && <small>{describeCall(book, j.call)}</small>}
            {checked && (
              <button
                className="bw-run-action"
                aria-label={label + ' ' + m.title}
                onClick={() => advance(day.jobs.indexOf(j))}
              >
                {!j.offer && <Check size={15} />}
                {label}
                {j.offer === 'radio' ? ' call' : ' job'}
              </button>
            )}
          </article>
        )
      })}
      {day.earnings > 0 && <Later book={book} n={n} paid={day.jobs.filter((j) => j.paid).map((j) => j.id)} />}
      {!!log.length && (
        <ol aria-label="Dispatch history">
          {log.map((entry, i) => (
            <li key={i}>{entry}</li>
          ))}
        </ol>
      )}
      <a className="bw-link" href={'#timeline/' + n + '/pilot/' + period}>
        See everyone’s {period} →
      </a>
    </aside>
  )
}
