import { useRef } from 'react'
import { Stops } from './Stops'
import type { Period } from './schema'
import { BookOpen, Plus, X } from 'lucide-react'
import { money } from '../daybook'
import { Block, Field, IconButton, LinkTo, Order, Pick, type Tools, type Edit } from './controls'
import {
  assignClient,
  clients,
  condition,
  dayIDs,
  move,
  names,
  pad,
  profiles,
  relatedEvents,
  route,
  scenesForJob,
  shiftDay,
  reconfigure,
} from './library'
import {
  collectionPoints,
  consignments,
  fixedRoutes,
  handoffs,
  dayMissions,
  forecasts,
  roles,
  treating,
  eventScene,
  isRescue,
  kinds,
  meetsAtLanding,
  offRoad,
  passenger,
  places,
  type Mission,
  type Story,
  type StoryEvent,
} from './schema'
import { RouteMap } from './RouteMap'
import { brief } from './brief'
import { DaySlots, ScheduleJob } from './DispatchPlan'
import { callFor, participants, partIn } from './planning'
import { jobSites } from '../jobs'
import { price } from './rates'

export function SceneIndex({ book, scenes }: { book: Story; scenes: string[] }) {
  return (
    <div className="bw-index">
      {[...new Set(scenes)].map((key) => {
        const s = book.scenes[key]
        return (
          <LinkTo key={key} section="scenes" id={key}>
            <span>
              <small>{names[s.person]}</small>
              <b>{s.title}</b>
              <span>{s.opening}</span>
            </span>
          </LinkTo>
        )
      })}
    </div>
  )
}

export function EventIndex({ book, events }: { book: Story; events: StoryEvent[] }) {
  return (
    <div className="bw-index">
      {events.map((e) => (
        <LinkTo key={e.id} section="events" id={e.id}>
          <span>
            <b>{e.title}</b>
            <span>{condition(book, e)}</span>
          </span>
        </LinkTo>
      ))}
    </div>
  )
}

function Ticket({ id, book }: { book: Story; id: string }) {
  const m = book.missions[id]
  return (
    <article className="bw-ticket">
      <header>
        <span className="bw-cap">{kinds[m.type]}</span>
        {dayIDs(book, id).map((n) => (
          <LinkTo key={n} section="days" id={String(n)}>
            Day {n}
          </LinkTo>
        ))}
      </header>
      <div className="bw-heading">
        <LinkTo section="missions" id={id}>
          {m.title}
        </LinkTo>
        <strong>{money(price(m, jobSites()).fare)} base</strong>
      </div>
      <p className="bw-route">{route(m)}</p>
    </article>
  )
}

export function DayDetails(tools: Tools) {
  const { book, selected, edit, create, go } = tools
  const n = Number(selected.id),
    day = book.days[n - 1]
  const ids = dayMissions(day)
  const scenes = [
    ...ids.flatMap((id) => scenesForJob(book, id)),
    ...Object.values(day.lives ?? {}).flatMap((plan) =>
      Object.values(plan).flatMap((p) => (p.scene ? [p.scene] : [])),
    ),
  ]
  const events = book.events.filter(
    (e) =>
      e.when.day === n ||
      (!!e.when.mission && ids.includes(e.when.mission)) ||
      scenes.includes(eventScene(book, e)),
  )
  const cast = [
    ...new Set([
      ...ids.flatMap((k) => [...participants(book.missions[k]).keys()]),
      ...Object.keys(day.lives ?? {}),
      ...events.map((e) => book.scenes[eventScene(book, e)]?.person),
    ]),
  ]
  const days = book.days.length
  const hasEvents = book.events.some((e) => e.when.day === n)
  const shift = (by: number) => {
    edit((b) => shiftDay(b, n - 1, by))
    go('days', String(n + by))
  }
  return (
    <>
      <Field
        label="Day title"
        style="bw-title"
        value={day.title}
        set={(v) =>
          edit((b) => {
            b.days[n - 1].title = v
          })
        }
        limit={80}
      />
      <Field
        label="Story note"
        rows={2}
        style="bw-intro"
        placeholder="What does this day change for someone?"
        value={day.note}
        set={(v) =>
          edit((b) => {
            b.days[n - 1].note = v
          })
        }
        limit={1500}
      />
      <div className="bw-links">
        <a className="bw-link" href={'#timeline/' + n + '/pilot/morning'}>
          Open this day on the timeline →
        </a>
      </div>
      <DaySlots {...tools} />
      {cast.length > 0 && (
        <Block title="People involved">
          <div className="bw-links">
            {cast.map((k) => (
              <a key={k} className="bw-link" href={'#timeline/' + n + '/' + k + '/morning'}>
                {names[k]}
              </a>
            ))}
          </div>
        </Block>
      )}
      {scenes.length > 0 && (
        <Block title="Conversations">
          <SceneIndex book={book} scenes={scenes} />
        </Block>
      )}
      <Block
        title="Callbacks"
        action={
          <button className="bw-add" onClick={() => create({ section: 'events', day: n })}>
            <Plus size={15} />
            New callback
          </button>
        }
      >
        <EventIndex book={book} events={events} />
      </Block>
      {hasEvents && <p className="bw-hint">Move callbacks tied to this date before removing the day.</p>}
      <div className="bw-foot">
        <Order
          name={'day ' + n}
          index={n - 1}
          total={days}
          move={shift}
          remove={
            days > 1 && !hasEvents
              ? () => {
                  if (
                    !confirm(
                      'Remove day ' +
                        n +
                        ' from the schedule? Its missions and dialogue will remain in the library.',
                    )
                  )
                    return
                  edit((b) => {
                    b.days.splice(n - 1, 1)
                    for (const { when } of b.events) if (when.day && when.day > n) when.day--
                  })
                  go('days', String(Math.min(days - 1, n)))
                }
              : undefined
          }
        />
        <span>
          Day {pad(n)} of {days} · The schedule repeats.
        </span>
      </div>
    </>
  )
}

export function PersonDetails({ selected, book, edit, create }: Tools) {
  const { id } = selected
  const p = profiles[id],
    person = book.cast[id]
  const scenes = Object.entries(book.scenes).filter(([, s]) => s.person === id)
  const missions = Object.keys(book.missions).filter((k) => !!partIn(book, k, id))
  const events = book.events.filter(
    (e) =>
      book.scenes[eventScene(book, e)]?.person === id ||
      e.when.heard?.some((k) => book.scenes[k.split('.')[0]]?.person === id),
  )
  return (
    <>
      <h1>{p.name}</h1>
      <p className="bw-occupation">
        {p.job} · {p.visitor ? 'Visitor' : 'Resident'}
      </p>
      <div className="bw-links">
        <a className="bw-link" href={'#timeline/1/' + id}>
          Follow {p.name.split(' ')[0]} across {book.days.length} days →
        </a>
      </div>
      <div className="bw-facts">
        <div>
          <span>{p.visitor ? 'Staying at' : 'Home'}</span>
          {p.home.name}
        </div>
        <div>
          <span>{p.visitor ? 'Visiting' : 'Work'}</span>
          {p.work.name}
        </div>
      </div>
      <Field
        label="Character note"
        value={person.note}
        set={(v) =>
          edit((b) => {
            b.cast[id].note = v
          })
        }
        rows={3}
        limit={1500}
      />
      <div className="bw-jump">
        <Pick
          label="Everyday conversation"
          value={person.scene}
          options={Object.fromEntries(scenes.map(([k, s]) => [k, s.title]))}
          set={(v) =>
            edit((b) => {
              b.cast[id].scene = v
            })
          }
        />
        <LinkTo section="scenes" id={person.scene}>
          Edit
        </LinkTo>
      </div>
      <Block title="Usual routine">
        <p className="bw-hint">Applies to every day unless a booking or a personal plan takes its place.</p>
        {(['morning','afternoon','evening'] as Period[]).map(part=>
          <Stops key={part} book={book} id={id} part={part} set={steps=>edit(b=>{
            const member=b.cast[id]
            member.routine??={}
            member.routine[part]=steps
          })}/>
        )}
      </Block>
      <Block
        title="Missions"
        action={
          <button className="bw-add" onClick={() => create({ section: 'missions', person: id })}>
            <Plus size={15} />
            New mission
          </button>
        }
      >
        {missions.map((k) => (
          <Ticket key={k} book={book} id={k} />
        ))}
      </Block>
      <Block
        title="Dialogue"
        action={
          <button className="bw-add" onClick={() => create({ section: 'scenes', person: id })}>
            <Plus size={15} />
            New scene
          </button>
        }
      >
        <SceneIndex book={book} scenes={scenes.map(([k]) => k)} />
      </Block>
      {!!events.length && (
        <Block title="Connections">
          <EventIndex book={book} events={events} />
        </Block>
      )}
    </>
  )
}

const stops = Object.fromEntries(places.map((k) => [k, k]))
const medicalStops = Object.fromEntries(places.filter((k) => k !== fixedRoutes.medevac.to).map((k) => [k, k]))
const poses = { read: 'Reading', watch: 'Looking around' }
const parcels = Object.fromEntries(Object.entries(consignments).map(([k, v]) => [k, v[2]]))

export function MissionDetails({ book, selected, edit, create }: Tools) {
  const { id } = selected
  const dates = dayIDs(book, id)
  const addToDay = useRef<HTMLSelectElement>(null)
  const m = book.missions[id],
    flexible = passenger(m)
  const scenes = Object.fromEntries(
    Object.entries(book.scenes)
      .filter(([, s]) => s.person === m.client)
      .map(([k, s]) => [k, s.title]),
  )
  const change = (patch: Partial<Mission>) => edit((b) => Object.assign(b.missions[id], patch))
  const unused = places.filter((p) => !m.sights?.includes(p))
  const remote = [...new Set([m.from, m.to].filter((p) => offRoad.has(p)))]
  const witnesses = isRescue(m.type)
    ? book.events.flatMap((e) =>
        e.effect === 'scene' &&
        e.when.mission === id &&
        (e.when.phase === 'search' || e.when.phase === 'open' || !e.when.phase) &&
        e.scene !== m.before &&
        book.scenes[e.scene].person === m.client
          ? [e.scene]
          : [],
      )
    : []
  return (
    <>
      <Field
        style="bw-title"
        label="Mission title"
        value={m.title}
        set={(title) => change({ title })}
        limit={64}
      />
      <p className="bw-occupation bw-job-dates">
        <span>
          {kinds[m.type]} · {names[m.client]}
        </span>
        {dates.map((n) => (
          <LinkTo key={n} section="days" id={String(n)}>
            {callFor(book.days[n - 1], id) ? 'Radio call' : 'Scheduled'} on day {n}
          </LinkTo>
        ))}
        {!dates.length && (
          <button
            className="bw-add"
            onClick={() => {
              const field = addToDay.current
              field?.focus({ preventScroll: true })
              field?.scrollIntoView({ block: 'center' })
            }}
          >
            Add to a day
          </button>
        )}
      </p>
      <RouteMap mission={m} />
      <Block
        title="Mission details"
        action={
          <LinkTo section="cast" id={m.client}>
            {isRescue(m.type) ? 'View patient' : 'View client'}
          </LinkTo>
        }
      >
        <div className="bw-pair">
          <Pick
            label="Mission type"
            value={m.type}
            options={kinds}
            set={(v) => edit((b) => reconfigure(b.missions[id], v as Mission['type']))}
          />
          <Pick
            label={isRescue(m.type) ? 'Person to rescue' : 'Client'}
            value={m.client}
            options={{ ...clients(m), [m.client]: names[m.client] }}
            set={(v) => edit((b) => assignClient(b, id, v))}
          />
        </div>
        <Contacts book={book} id={id} edit={edit} />
        {Array.from(new Set(witnesses)).map((k) => (
          <p className="bw-warning" key={k}>
            {names[m.client]} also speaks in{' '}
            <LinkTo section="scenes" id={k}>
              {book.scenes[k].title}
            </LinkTo>{' '}
            during the search. That scene takes priority when its conditions match. Check who should say those
            lines.
          </p>
        ))}
        {isRescue(m.type) && (
          <>
            <Field
              label={m.type === 'medevac' ? 'How to recognise the patient' : 'Search clue'}
              limit={44}
              value={m.clue ?? ''}
              placeholder="A distinctive detail to spot on approach"
              set={(clue) => change({ clue: clue || undefined })}
            />
            <Pick
              label="Injury"
              value={m.injury ? (m.injury.kind === 'head' ? 'head' : m.injury.kind + m.injury.side) : 'none'}
              options={{
                none: 'None',
                'leg-1': 'Left leg',
                leg1: 'Right leg',
                'arm-1': 'Left arm',
                arm1: 'Right arm',
                head: 'Head',
              }}
              set={(value) =>
                change({
                  injury:
                    value === 'none'
                      ? undefined
                      : value === 'head'
                        ? { kind: 'head' }
                        : { kind: value.startsWith('arm') ? 'arm' : 'leg', side: value.endsWith('-1') ? -1 : 1 },
                })
              }
            />
            <p className="bw-hint">
              {m.injury
                ? 'Take the patient to Sal in Treatment.'
                : 'Sal will meet you at the Riverside pad.'}
            </p>
          </>
        )}
        {m.type === 'freight' && (
          <Pick
            label="Parcel"
            options={parcels}
            value={m.parcel!}
            set={(v) => change({ parcel: v as NonNullable<Mission['parcel']> })}
          />
        )}
        <div className="bw-pair">
          <Pick
            label="From"
            options={m.type === 'freight' ? collectionPoints : m.type === 'medevac' ? medicalStops : stops}
            value={m.from}
            set={(from) => change({ from })}
            disabled={!meetsAtLanding(m) && m.type !== 'freight'}
          />
          <Pick
            label="To"
            options={m.type === 'freight' ? handoffs : stops}
            value={m.to}
            set={(to) => change({ to })}
            disabled={!flexible && m.type !== 'freight'}
          />
        </div>
        {!meetsAtLanding(m) && m.type !== 'freight' && (
          <p className="bw-hint">This operation uses fixed locations in the valley.</p>
        )}
        {remote.length > 0 && <p className="bw-hint">No road access at {remote.join(' or ')}.</p>}
        {m.sights && (
          <>
            {m.sights.map((p, i) => (
              <div key={i} className="bw-jump">
                <Pick
                  label={'Sight ' + (i + 1)}
                  options={stops}
                  value={p}
                  set={(v) => change({ sights: m.sights!.map((s, n) => (i === n ? v : s)) })}
                />
                <Order
                  name={'sight ' + (i + 1)}
                  index={i}
                  total={m.sights!.length}
                  move={(by) => edit((b) => move(b.missions[id].sights!, i, by))}
                  remove={
                    m.sights!.length > 1 ? () => edit((b) => b.missions[id].sights!.splice(i, 1)) : undefined
                  }
                />
              </div>
            ))}
            {!!unused.length && (
              <Pick
                label="Add a sight"
                compact
                value=""
                empty="+  Add a sight"
                options={Object.fromEntries(unused.map((p) => [p, p]))}
                set={(v) => {
                  if (v) change({ sights: [...m.sights!, v] })
                }}
              />
            )}
          </>
        )}
        <div className="bw-pair">
          <Pick
            label="Route weather"
            options={forecasts}
            value={m.weather ?? 'calm'}
            set={(v) => change({ weather: v as Mission['weather'] })}
          />
          {meetsAtLanding(m) && (
            <Pick
              label="Meet at the landing site"
              value={String(m.side)}
              options={{ '-1': 'West side', '1': 'East side' }}
              set={(v) => change({ side: v === '1' ? 1 : -1 })}
            />
          )}
        </div>
        <Field
          label="Request"
          rows={3}
          limit={360}
          value={m.request}
          placeholder={m.request ? undefined : brief(m)}
          set={(request) => change({ request })}
        />
        <div className="bw-auto-request">
          <p className="bw-hint">
            {m.request.trim()
              ? 'Clear the request to let dispatch describe the job.'
              : 'Dispatch updates this request as you edit the job.'}
          </p>
          {!m.request.trim() && (
            <button className="bw-add" onClick={() => change({ request: brief(m) })}>
              Use as a draft
            </button>
          )}
        </div>
      </Block>
      <ScheduleJob book={book} edit={edit} id={id} addToDay={addToDay} />
      {m.plan !== undefined && (
        <Block title="Passenger activity">
          <div className="bw-pair">
            <Field label="Waiting activity" value={m.plan} limit={100} set={(plan) => change({ plan })} />
            <Field
              label="Arrival activity"
              value={m.arrival!}
              limit={100}
              set={(arrival) => change({ arrival })}
            />
          </div>
          {flexible && (
            <div className="bw-pair">
              <Pick
                label="Waiting pose"
                value={m.waitingPose ?? 'read'}
                options={poses}
                set={(v) => change({ waitingPose: v as Mission['waitingPose'] })}
              />
              <Pick
                label="Arrival pose"
                value={m.arrivalPose ?? 'watch'}
                options={poses}
                set={(v) => change({ arrivalPose: v as Mission['arrivalPose'] })}
              />
            </div>
          )}
        </Block>
      )}
      <Block
        title="Dialogue"
        action={
          <button className="bw-add" onClick={() => create({ section: 'scenes', person: m.client, mission: id })}>
            <BookOpen size={15} />
            New scene
          </button>
        }
      >
        <p className="bw-hint">
          New jobs come with starter lines. Edit them here or pick a conversation you’ve written.
        </p>
        {(['before', 'after'] as const).map((part) => (
          <div className="bw-jump" key={part}>
            <Pick
              label={part === 'before' ? 'Before payment' : 'After payment'}
              options={scenes}
              value={m[part]}
              set={(v) => change({ [part]: v })}
            />
            <LinkTo section="scenes" id={m[part]}>
              Edit
            </LinkTo>
          </div>
        ))}
      </Block>
      <Block
        title="Callbacks"
        action={
          <button className="bw-add" onClick={() => create({ section: 'events', mission: id })}>
            <Plus size={15} />
            New callback
          </button>
        }
      >
        <EventIndex book={book} events={relatedEvents(book, id)} />
      </Block>
    </>
  )
}

function Contacts({ book, id, edit }: { book: Story; id: string; edit: Edit }) {
  const m = book.missions[id]
  const involved = participants(m)
  const available = Object.fromEntries(Object.entries(names).filter(([who]) => !involved.has(who)))
  const patient = isRescue(m.type)
  const assigned = m.contacts ?? []
  const caller = assigned.some((c) => c.role === 'caller')
  return (
    <>
      {assigned.map((c, i) => (
        <div key={c.person} className="bw-involved">
          <LinkTo section="cast" id={c.person}>
            {names[c.person]}
          </LinkTo>
          <Pick
            compact
            label={'Role for ' + names[c.person]}
            value={c.role}
            options={Object.fromEntries(
              Object.entries(roles).filter(([k]) => k !== 'caller' || !caller || c.role === 'caller'),
            )}
            set={(v) =>
              edit((b) => {
                b.missions[id].contacts![i].role = v as typeof c.role
              })
            }
          />
          <IconButton
            title={'Remove ' + names[c.person]}
            click={() =>
              edit((b) => {
                b.missions[id].contacts!.splice(i, 1)
                if (!b.missions[id].contacts!.length) delete b.missions[id].contacts
              })
            }
          >
            <X size={16} />
          </IconButton>
        </div>
      ))}
      <Pick
        compact
        label="Add a person"
        value=""
        empty="+  Add a person involved"
        options={available}
        set={(person) => {
          if (person)
            edit((b) => {
              b.missions[id].contacts ??= []
              b.missions[id].contacts!.push({ person, role: caller ? 'crew' : 'caller' })
            })
        }}
      />
      {patient && (
        <p className="bw-hint">
          {Object.keys(names)
            .filter((who) => treating(m, who))
            .map((who) => names[who])
            .join(' and ')}{' '}
          assigned at the hospital.
        </p>
      )}
    </>
  )
}
