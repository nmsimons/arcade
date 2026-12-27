import { useState, type Ref } from 'react'
import { CalendarDays, ClipboardList, Plus, Radio, X } from 'lucide-react'
import { jobSites } from '../jobs'
import { money } from '../daybook'
import { Block, IconButton, LinkTo, Order, Pick, type Edit, type Tools } from './controls'
import { dayIDs, move, names, route } from './library'
import {
  callFor,
  describeCall,
  initialTiming,
  participants,
  schedule,
  takeOffDay,
  timings,
  type Timing,
} from './planning'
import { callPremium, dayQuote, nightRescue, storyQuote } from './rates'
import { dayMissions, forecasts, kinds, serviceFor, travelLabel, type Story, type Selection } from './schema'
import { RouteMap } from './RouteMap'
import { brief } from './brief'

type Slot = { book: Story; n: number; id: string; edit: Edit }
export function TimingFields({ book, n, id, edit }: Slot) {
  const day = book.days[n - 1]
  const call = callFor(day, id)
  const others = dayMissions(day).filter((k) => id !== k)
  // If the referenced booking was just removed, keep the actual trigger
  // visible so the writer can repair it or choose a different timing.
  const options =
    others.length || (call && 'after' in call)
      ? timings
      : {
          board: timings.board,
          'check-in': timings['check-in'],
          delay: timings.delay,
        }
  const title = book.missions[id].title
  const overnight = nightRescue(book, n, id)
  const canChooseNight = book.edition && book.missions[id].type === 'sar'
  return (
    <div className="bw-timing">
      <Pick
        label={'Timing for ' + title + ' on day ' + n}
        compact
        options={canChooseNight ? { ...options, night: 'Overnight rescue' } :
          overnight ? { ...options, board: 'Overnight rescue' } : options}
        value={call?.when ?? (canChooseNight && overnight ? 'night' : 'board')}
        set={(value) => edit((b) => {
          if (canChooseNight) {
            if (value === 'night') b.edition!.nights[n] = id
            else if (overnight) delete b.edition!.nights[n]
          }
          schedule(b.days[n - 1], id, value === 'night' ? 'board' : value as Timing)
        })}
      />
      {canChooseNight && overnight && !call && (
        <p className="bw-hint">The radio wakes the pilot after bedtime. Include the searchlight and two flashes in the brief.</p>
      )}
      {call && 'seconds' in call && (
        <label className="bw-time">
          <input
            aria-label={'Seconds after check-in for ' + title}
            type="number"
            min={1}
            max={3600}
            value={call.seconds || ''}
            onChange={(e) =>
              edit((b) => {
                const c = callFor(b.days[n - 1], id)!
                if ('seconds' in c) c.seconds = Number(e.target.value)
              })
            }
          />
          sec after check-in
        </label>
      )}
      {call && 'after' in call && (
        <label className="bw-dependency">
          {call.when === 'either' && <span>or finish</span>}
          <select
            aria-label={'Trigger mission for ' + title}
            value={others.includes(call.after) ? call.after : ''}
            onChange={(e) =>
              edit((b) => {
                const c = callFor(b.days[n - 1], id)!
                if ('after' in c) c.after = e.target.value
              })
            }
          >
            {!others.includes(call.after) && <option value="">Choose another job</option>}
            {others.map((k) => (
              <option value={k} key={k}>
                {book.missions[k].title}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}

function SlotCard({ slot, inDay }: { slot: Slot; inDay?: boolean }) {
  const { book, n, id, edit } = slot
  const day = book.days[n - 1]
  const call = callFor(day, id)
  const m = book.missions[id]
  const list = call ? day.calls!.map((c) => c.id) : day.jobs
  const remove = () => edit((b) => {
    takeOffDay(b.days[n - 1], id)
    if (b.edition?.nights[n] === id) delete b.edition.nights[n]
  })
  const index = list.indexOf(id)
  return (
    <article className="bw-ticket bw-slot" data-call={!!call}>
      <header>
        <span className="bw-cap">
          {call ? <Radio size={14} /> : <CalendarDays size={14} />}
          {inDay ? kinds[m.type] + ' · ' + names[m.client] : call ? 'Radio call' : nightRescue(book, n, id) ? 'Overnight rescue' : 'Scheduled'}
        </span>
        {inDay ? (
          <Order
            name={m.title}
            index={index}
            total={list.length}
            move={(by) =>
              edit((b) => {
                const d = b.days[n - 1]
                if (call) move(d.calls!, index, by)
                else move(d.jobs, index, by)
              })
            }
            remove={remove}
          />
        ) : (
          <IconButton click={remove} title={'Remove from day ' + n}>
            <X size={15} />
          </IconButton>
        )}
      </header>
      <div className="bw-heading">
        {inDay ? (
          <LinkTo section="missions" id={id}>
            {m.title}
          </LinkTo>
        ) : (
          <LinkTo section="days" id={String(n)}>
            Day {n} · {day.title}
          </LinkTo>
        )}
        <strong>{money(storyQuote(book, id, jobSites(), !!call || nightRescue(book, n, id)).fare)}</strong>
      </div>
      {inDay && <p className="bw-route">{route(m)}</p>}
      <TimingFields {...slot} />
      {call?.when === 'either' && <small>Whichever happens first.</small>}
      {inDay && (
        <details>
          <summary>Mission brief</summary>
          <p className="bw-request">{brief(m)}</p>
        </details>
      )}
    </article>
  )
}

export function DaySlots({ book, selected, edit, create }: Tools) {
  const n = Number(selected.id)
  const day = book.days[n - 1]
  const options = Object.fromEntries(
    Object.entries(book.missions)
      .filter(([k]) => !dayMissions(day).includes(k))
      .map(([k, m]) => [k, m.title + ' · ' + names[m.client]]),
  )
  return (
    <>
      {[false, true].map((radio) => (
        <Block
          key={String(radio)}
          title={radio ? 'Radio calls' : 'Scheduled'}
          action={
            <button className="bw-add" onClick={() => create({ section: 'missions', day: n, radio })}>
              <Plus size={15} />
              {radio ? 'New call' : 'New mission'}
            </button>
          }
        >
          <p className="bw-hint">
            {radio
              ? 'Dispatch calls the pilot when these come in. They pay ' +
                callPremium +
                '% extra for short notice.'
              : 'On the board when the pilot wakes up.'}
          </p>
          {(radio ? (day.calls?.map((c) => c.id) ?? []) : day.jobs).map((id) => (
            <SlotCard key={id} inDay slot={{ book, n, id, edit }} />
          ))}
          <Pick
            label={radio ? 'Add a radio call' : 'Schedule an existing mission'}
            compact
            value=""
            empty={radio ? '+  Call about an existing mission' : '+  Schedule an existing mission'}
            options={options}
            set={(id) => {
              if (id) edit((b) => schedule(b.days[n - 1], id, initialTiming(day, radio)))
            }}
          />
        </Block>
      ))}
    </>
  )
}

export function ScheduleJob({ id, book, edit, addToDay }: Omit<Slot, 'n'> & { addToDay: Ref<HTMLSelectElement> }) {
  const days = dayIDs(book, id)
  return (
    <Block title="When it happens">
      {days.map((n) => (
        <SlotCard key={n} slot={{ book, edit, id, n }} />
      ))}
      <Pick
        inputRef={addToDay}
        label="Add to a day"
        compact
        value=""
        empty={days.length ? '+  Schedule again' : '+  Add to a day'}
        options={Object.fromEntries(
          book.days.flatMap((d, i) =>
            days.includes(i + 1) ? [] : [[String(i + 1), 'Day ' + (i + 1) + ' · ' + d.title]],
          ),
        )}
        set={(n) => {
          if (n) edit((b) => schedule(b.days[Number(n) - 1], id, 'board'))
        }}
      />
    </Block>
  )
}

function MissionPreview({ book, id }: { book: Story; id: string }) {
  const m = book.missions[id]
  const days = dayIDs(book, id)
  const [choice, setChoice] = useState<string>()
  const first = days[0] && (callFor(book.days[days[0] - 1], id) || nightRescue(book, days[0], id)) ? 'radio' : 'booked'
  const radio = (choice ?? first) === 'radio'
  const quote = storyQuote(book, id, jobSites(), radio)
  const caller = m.contacts?.find((c) => c.role === 'caller')
  return (
    <>
      <div className="bw-heading">
        <h2>
          <ClipboardList size={17} /> Dispatch quote
        </h2>
      </div>
      <div className="bw-switch">
        <button aria-pressed={!radio} onClick={() => setChoice(first === 'booked' ? undefined : 'booked')}>
          Scheduled
        </button>
        <button aria-pressed={radio} onClick={() => setChoice(first === 'radio' ? undefined : 'radio')}>
          Radio +{callPremium}%
        </button>
      </div>
      <div className="bw-quote">
        <dl>
          {quote.lines.map(({ label, cents }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{money(cents)}</dd>
            </div>
          ))}
        </dl>
        <div>
          <b>{radio ? 'Radio fare' : 'Scheduled fare'}</b>
          <output aria-label="Calculated fare">{money(quote.fare)}</output>
        </div>
      </div>
      {serviceFor(m) === 'local' && (
        <p className="bw-hint">The local fare covers an SUV trip. Flying it costs extra fuel and service time.</p>
      )}
      <Block title="What the pilot sees">
        <article className="bw-ticket">
          <header>
            <span className="bw-cap">{[kinds[m.type], travelLabel(m)].filter(Boolean).join(' · ')}</span>
          </header>
          <div className="bw-heading">
            <b>{m.title}</b>
          </div>
          <p className="bw-route">{route(m)}</p>
          {caller && <p className="bw-hint">Called in by {names[caller.person]}</p>}
          <p className="bw-request">{brief(m)}</p>
          <span className="bw-hint">{forecasts[m.weather ?? 'calm']}</span>
        </article>
      </Block>
      <Block title="People involved">
        {[...participants(m)].map(([who, role]) => (
          <div key={who} className="bw-involved">
            <LinkTo section="cast" id={who}>
              {names[who]}
            </LinkTo>
            <span>{role}</span>
          </div>
        ))}
      </Block>
    </>
  )
}

function PlanPreview({ book, n }: { book: Story; n: number }) {
  const day = book.days[n - 1]
  const ids = dayMissions(day)
  const [pick, select] = useState('')
  const id = ids.includes(pick) ? pick : ids[0]
  const work = ids.map((k) => ({ id: k, m: book.missions[k], call: callFor(day, k) }))
  const { booked, radio, total, metres } = dayQuote(book, day, jobSites())
  return (
    <>
      <div className="bw-heading">
        <h2>Day {n} · Pilot’s plan</h2>
      </div>
      <div className="bw-quote">
        <dl>
          <div>
            <dt>Scheduled</dt>
            <dd>{money(booked)}</dd>
          </div>
          <div>
            <dt>Radio calls</dt>
            <dd>{money(radio)}</dd>
          </div>
        </dl>
        <div>
          <b>All fares</b>
          <output aria-label="Potential earnings">{money(total)}</output>
        </div>
      </div>
      <p className="bw-hint">Before fuel, bills and the clean flying bonus.</p>
      {!!work.length && (
        <p className="bw-route">
          {work.length} {work.length === 1 ? 'job' : 'jobs'} · {(metres / 1000).toFixed(1)} km of paid travel
        </p>
      )}
      {id && <RouteMap mission={book.missions[id]} />}
      <div className="bw-agenda">
        {work.map((item) => (
          <button key={item.id} aria-pressed={item.id === id} onClick={() => select(item.id)}>
            {item.call ? <Radio size={15} /> : <CalendarDays size={15} />}
            <span>
              <b>{item.m.title}</b>
              <small>{!item.call && nightRescue(book, n, item.id) ? 'Overnight rescue' : describeCall(book, item.call)}</small>
            </span>
          </button>
        ))}
      </div>
      <a className="bw-link" href={'#timeline/' + n + '/pilot/morning'}>
        See everyone’s day →
      </a>
    </>
  )
}
export function PlanPreviewPanel({ book, selected }: { book: Story; selected: Selection }) {
  return (
    <aside className="bw-reader" aria-label="Dispatch">
      {selected.section === 'missions' ? (
        <MissionPreview book={book} id={selected.id} />
      ) : (
        <PlanPreview book={book} n={Number(selected.id)} />
      )}
    </aside>
  )
}
