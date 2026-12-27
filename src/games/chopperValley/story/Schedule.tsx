import { searchAreas } from '../backcountry'
import { NewConversation } from './Conversation'
import { RelatedScenes } from './Dialogue'
import { presentOn } from '../visitors'
import { useRef } from 'react'
import { Stops } from './Stops'
import type { Period } from './schema'
import { Plus, X } from 'lucide-react'
import { money } from '../daybook'
import { Block, Field, IconButton, LinkTo, Order, Pick, type Tools, type Edit } from './controls'
import {
  assignClient,
  clients,
  dayIDs,
  move,
  names,
  pad,
  profiles,
  route,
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
  isRescue,
  kinds,
  landings,
  meetsAtLanding,
  offRoad,
  passenger,
  party,
  partyNames,
  places,
  type Mission,
  type Story,
} from './schema'
import { RouteMap } from './RouteMap'
import { brief } from './brief'
import { DaySlots, ScheduleJob } from './DispatchPlan'
import { callFor, participants, partIn } from './planning'
import { jobSites } from '../jobs'
import { price } from './rates'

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
  const { book, selected, edit, go } = tools
  const n = Number(selected.id),
    day = book.days[n - 1]
  const ids = dayMissions(day)
  const cast = [
    ...new Set([
      ...ids.flatMap((k) => [...participants(book.missions[k]).keys()]),
      ...Object.keys(day.lives ?? {}),
    ]),
  ]
  const alternatives = Object.entries(book.edition?.alternatives ?? {}).filter(([, option]) => option.date === n)
  const days = book.days.length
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
      {book.edition && <p className="bw-hint">
        {!ids.length ? 'Day off. Add a booking to make this a workday.' :
          'The story note appears on the dispatch board. Changing the schedule fixes the bookings for this date.'}
      </p>}
      {alternatives.map(([key, option]) => <div className="bw-related" key={key}>
        <div className="bw-cap">{option.replaces ? 'Alternate booking' : 'Optional passenger'}</div>
        <LinkTo section="missions" id={key}>{book.missions[key].title}</LinkTo>
        {option.replaces ? <>
          <p className="bw-hint">The summer can draw this trip instead of {book.missions[option.replaces].title}. Change the schedule to choose one for every summer.</p>
          {day.jobs.some(k => k === key || k === option.replaces) &&
            <button className="bw-add" onClick={() => edit(b => {
              const jobs = b.days[n-1].jobs
              const i = jobs.findIndex(k => k === key || k === option.replaces)
              jobs[i] = jobs[i] === key ? option.replaces! : key
            })}>Use {book.missions[day.jobs.includes(key) ? option.replaces : key].title}</button>}
        </> : <p className="bw-hint">Art asks for a lift after delivery if the pilot helped with the shears earlier.</p>}
      </div>)}
      <RelatedScenes book={book} day={n} />
      {book.dialogue && <NewConversation tools={tools} day={n} />}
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
      {!book.edition && <div className="bw-foot">
        <Order
          name={'day ' + n}
          index={n - 1}
          total={days}
          move={shift}
          remove={
            days > 1
              ? () => {
                  if (
                    !confirm(
                      'Remove day ' +
                        n +
                        ' from the schedule? Its missions will remain in the library.',
                    )
                  )
                    return
                  edit((b) => {
                    b.days.splice(n - 1, 1)
                  })
                  go('days', String(Math.min(days - 1, n)))
                }
              : undefined
          }
        />
        <span>
          Day {pad(n)} of {days} · The schedule repeats.
        </span>
      </div>}
    </>
  )
}

export function PersonDetails(tools: Tools) {
  const { selected, book, edit, create } = tools
  const { id } = selected
  const first = book.edition ? book.days.findIndex((_, i) => presentOn(id,i+1)) + 1 : 1
  const p = profiles[id],
    person = book.cast[id]
  return (
    <>
      <h1>{p.name}</h1>
      <p className="bw-occupation">
        {p.job} · {p.visitor ? 'Visitor' : 'Resident'}
      </p>
      <div className="bw-links">
        <a className="bw-link" href={'#timeline/' + first + '/' + id}>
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
      <RelatedScenes book={book} person={id} />
      {book.dialogue && <NewConversation tools={tools} day={first} person={id} />}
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
      <div className="bw-foot">
          <button className="bw-add" onClick={() => create({ section: 'missions', person: id })}>
            <Plus size={15} />
            New mission
          </button>
      </div>
    </>
  )
}

const sights = Object.fromEntries(places.map((k) => [k, k]))
const stops = Object.fromEntries(landings.map((k) => [k, k]))
const searchStops = Object.fromEntries(searchAreas.map(({ name }) => [name, name]))
const medicalStops = Object.fromEntries(landings.filter((k) => k !== fixedRoutes.medevac.to).map((k) => [k, k]))
const poses = { read: 'Reading', watch: 'Looking around' }
const parcels = Object.fromEntries(Object.entries(consignments).map(([k, v]) => [k, v[2]]))

export function PersonMissions({ book, id }: { book: Story; id: string }) {
  const missions = Object.keys(book.missions).filter(k => partIn(book, k, id))
  return (
    <aside className="bw-reader" aria-label="Missions">
      <h2>Missions</h2>
      {missions.map(key => <Ticket key={key} book={book} id={key} />)}
      {!missions.length && <p className="bw-hint">No missions yet for {names[id]}.</p>}
    </aside>
  )
}

export function MissionDetails({ book, selected, edit }: Tools) {
  const { id } = selected
  const dates = dayIDs(book, id)
  const addToDay = useRef<HTMLSelectElement>(null)
  const m = book.missions[id],
    flexible = passenger(m)
  const change = (patch: Partial<Mission>) => edit((b) => Object.assign(b.missions[id], patch))
  const unused = places.filter((p) => !m.sights?.includes(p))
  const remote = [...new Set([m.from, m.to].filter((p) => offRoad.has(p)))]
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
          {kinds[m.type]} · {partyNames(party(m).map(who => names[who]))}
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
      {book.edition?.alternatives[id] && <LinkTo section="days" id={String(book.edition.alternatives[id].date)}>
        Optional on day {book.edition.alternatives[id].date}
      </LinkTo>}
      <RelatedScenes book={book} mission={id} />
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
            options={{ ...clients(m, book), [m.client]: names[m.client] }}
            set={(v) => edit((b) => assignClient(b, id, v))}
          />
        </div>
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
                ...(m.type !== 'sar' && { none: 'None' }),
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
            label={m.type === 'sar' ? 'Search area' : 'From'}
            options={m.type === 'sar' ? searchStops : m.type === 'freight' ? collectionPoints : m.type === 'medevac' ? medicalStops : stops}
            value={m.from}
            set={(from) => change({ from })}
            disabled={!!m.line || !meetsAtLanding(m) && m.type !== 'freight' && m.type !== 'sar'}
          />
          <Pick
            label="To"
            options={m.type === 'freight' ? handoffs : stops}
            value={m.to}
            set={(to) => change({ to })}
            disabled={!!m.line || !flexible && m.type !== 'freight'}
          />
        </div>
        {m.type === 'sar' ? (
          <p className="bw-hint">The circle marks a 60 m search radius. Spot the orange cross by day or sweep the searchlight for two flashes at night. Land nearby or use the hoist.</p>
        ) : !meetsAtLanding(m) && m.type !== 'freight' && (
          <p className="bw-hint">This operation uses fixed locations in the valley.</p>
        )}
        {m.type === 'ride' && !m.line && !remote.length && (
          <label className="bw-choice">
            <input
              type="checkbox"
              checked={!!m.helicopter}
              onChange={(e) => change({ helicopter: e.target.checked || undefined })}
            />
            Customer requires a helicopter
          </label>
        )}
        {remote.length > 0 && (
          <p className="bw-hint">
            {m.type === 'ride' || m.type === 'freight' ? 'Helicopter required. ' : ''}
            No road access at {remote.join(' or ')}.
          </p>
        )}
        {flexible && (
          <div className={m.companions?.length ? 'bw-pair' : undefined}>
            {(m.companions?.length ? [0, 1] : [0]).map((i) => (
              <Pick
                key={i}
                label={i ? 'Third passenger' : 'Second passenger'}
                value={m.companions?.[i] ?? ''}
                empty={i ? 'No third passenger' : 'Travelling solo'}
                options={Object.fromEntries(Object.entries(names).filter(([who]) => !!book.cast[who] && who !== 'eddie' &&
                  who !== m.client && !m.contacts?.some(c => c.person === who) &&
                  !m.companions?.some((other, slot) => slot !== i && other === who)))}
                set={(who) => {
                  const companions = [...(m.companions ?? [])]
                  if (who) companions[i] = who
                  else companions.splice(i)
                  change({ companions: companions.length ? companions : undefined })
                }}
              />
            ))}
          </div>
        )}
        {m.sights && (
          <>
            {m.sights.map((p, i) => (
              <div key={i} className="bw-jump">
                <Pick
                  label={'Sight ' + (i + 1)}
                  options={sights}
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
          label="Mission brief"
          rows={3}
          limit={360}
          value={m.request}
          placeholder={m.request ? undefined : brief(m)}
          set={(request) => change({ request })}
        />
        <div className="bw-auto-request">
          <p className="bw-hint">
            {m.request.trim()
              ? 'Clear the brief to let dispatch describe the job.'
              : 'Dispatch updates this brief as you edit the job.'}
          </p>
          {!m.request.trim() && (
            <button className="bw-add" onClick={() => change({ request: brief(m) })}>
              Use as a draft
            </button>
          )}
        </div>
        <AlternateBriefs book={book} id={id} change={change} />
        {book.edition && <>
          <Field label="Completion dialogue" rows={2} limit={160} value={m.completion ?? ''}
            placeholder="Use the usual handoff"
            set={line => change({ completion: line || undefined })} />
          <p className="bw-hint">{names[m.client]} says this when the job pays. Leave blank for the usual handoff.</p>
        </>}
      </Block>
      <ScheduleJob book={book} edit={edit} id={id} addToDay={addToDay} />
      <Block title="Other people">
        <Contacts book={book} id={id} edit={edit} />
      </Block>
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
                options={{ ...poses, pour: 'Drinking coffee' }}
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
    </>
  )
}

function AlternateBriefs({ book, id, change }: {
  book: Story
  id: string
  change: (patch: Partial<Mission>) => void
}) {
  const mission = book.missions[id]
  const briefs = mission.briefs ?? []
  const jobs = Object.keys(book.missions).filter(key => key !== id)
  const options = Object.fromEntries(jobs.map(key => [key, book.missions[key].title]))
  const first = jobs.find(key => !briefs.some(b => b.after === key))
  const set = (next: typeof briefs) => change({ briefs: next.length ? next : undefined })
  return (
    <>
      {briefs.map((b, i) => {
        const update = (patch: Partial<typeof b>) => set(briefs.map((v, j) => i === j ? { ...v, ...patch } : v))
        return (
          <div className="bw-ticket" key={i}>
            <div className="bw-heading">
              <b>Alternate brief {i + 1}</b>
              <Order name={'Alternate brief ' + (i + 1)} index={i} total={briefs.length}
                move={by => {
                  const next = [...briefs]
                  move(next, i, by)
                  set(next)
                }}
                remove={() => set(briefs.filter((_, j) => i !== j))} />
            </div>
            <Pick label="After completing" value={b.after} options={options} set={after => update({ after })} />
            <label className="bw-choice">
              <input type="checkbox" checked={!!b.visit} onChange={e => update({ visit: e.target.checked || undefined })} />
              {' '}Also require a visit to {names[book.missions[b.after]?.client]} after that job
            </label>
            <Field label={'Alternate brief ' + (i + 1)} rows={3} limit={360} value={b.request} set={request => update({ request })} />
          </div>
        )
      })}
      {briefs.length > 1 && <p className="bw-hint">If more than one brief applies, dispatch uses the last one.</p>}
      {first && (
        <button className="bw-add" onClick={() => set([...briefs, { after: first, request: brief(mission) }])}>
          <Plus size={15} />
          Add alternate brief
        </button>
      )}
    </>
  )
}

function Contacts({ book, id, edit }: { book: Story; id: string; edit: Edit }) {
  const m = book.missions[id]
  const involved = participants(m)
  const available = Object.fromEntries(Object.entries(names).filter(([who]) => !!book.cast[who] && !involved.has(who)))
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
