import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, MessageCircle, Plus, Radio, Search, X } from 'lucide-react'
import { Stops, Visit } from './Stops'
import { shortPlan } from './stopPlan'
import { money } from '../daybook'
import { jobSites } from '../jobs'
import { Block, Field, IconButton, LinkTo, Pick, type Tools } from './controls'
import { names, pad, profiles, route } from './library'
import { callFor, describeCall, earliestPeriod, partIn } from './planning'
import { dayQuote } from './rates'
import { dayMissions, periods, type Period, type Moment as PeriodPlan, type PersonalDay, type Story } from './schema'

const parts = Object.keys(periods) as Period[]
const people: Record<string, string> = { pilot: 'Pilot', ...names }

function crossings(book: Story, id: string) {
  return book.days.map((day) =>
    dayMissions(day).flatMap((k) => {
      const role = id === 'pilot' ? 'Pilot' : partIn(book, k, id)
      return role ? [{ key: k, role, call: callFor(day, k), title: book.missions[k].title }] : []
    }),
  )
}
type Crossings = ReturnType<typeof crossings>[number]

function PersonalPlan({ tools, person, n, work }: { tools: Tools; person: string; n: number; work: Crossings }) {
  const { book, edit, create } = tools
  const plan = book.days[n - 1].lives?.[person]
  const scenes = Object.fromEntries(
    Object.entries(book.scenes)
      .filter(([, s]) => s.person === person)
      .map(([k, s]) => [k, s.title]),
  )
  function change(part: Period, patch: Partial<PeriodPlan>) {
    edit((b) => {
      const day = b.days[n - 1]
      day.lives ??= {}
      const draft: PersonalDay = (day.lives[person] ??= {})
      const moment = Object.assign((draft[part] ??= { note: '' }), patch)
      if (!moment.scene && !moment.note && !moment.steps) delete draft[part]
      if (!Object.keys(draft).length) delete day.lives[person]
      if (!Object.keys(day.lives).length) delete day.lives
    })
  }
  return (
    <>
      <div className="bw-links">
        <LinkTo section="cast" id={person}>
          {profiles[person].job}
        </LinkTo>
        <button className="bw-add" onClick={() => create({ section: 'missions', person, day: n })}>
          <Plus size={14} />
          New mission
        </button>
      </div>
      <p className="bw-hint">
        Notes are private. Stops tell {people[person].split(' ')[0]} where to go and what to do. Visit to walk with them in a separate practice game.
      </p>
      {parts.map((part) => {
        const beat = plan?.[part]
        const scene = beat?.scene
        return (
          <section className="bw-moment" data-part={part} key={part}>
            <div className="bw-heading">
              <h3>{periods[part]}</h3>
              <small>
                {part === 'morning' ? 'Wake-up' : part === 'afternoon' ? 'First payment' : 'Home at dusk'}
              </small>
            </div>
            <Field
              label={people[person] + ' · ' + periods[part]}
              rows={2}
              style="bw-compact"
              value={beat?.note ?? ''}
              placeholder={shortPlan(book,n,person,part)}
              limit={1500}
              set={(note) => change(part, { note })}
            />
            <Stops book={book} n={n} id={person} part={part} set={steps=>change(part,{steps})}/>
            <div className="bw-jump">
              <Pick
                compact
                label={periods[part] + ' conversation'}
                empty="Everyday dialogue"
                options={scenes}
                value={scene ?? ''}
                set={(v) => change(part, { scene: v || undefined })}
              />
              {scene && (
                <LinkTo section="scenes" id={scene}>
                  Edit
                </LinkTo>
              )}
              {!scene && (
                <button
                  className="bw-add"
                  onClick={() => create({ section: 'scenes', person, day: n, period: part })}
                >
                  New scene
                </button>
              )}
            </div>
            <Visit book={book} id={person} n={n} part={part}/>
            {part === 'afternoon' && scene && work.some((j) => book.missions[j.key].client === person) && (
              <small>After accepting this person’s job, you’ll hear their mission dialogue.</small>
            )}
          </section>
        )
      })}
    </>
  )
}

function Moment({
  book,
  n,
  who,
  jobs: work,
  part,
}: {
  book: Story
  n: number
  who: string
  jobs: Crossings
  part?: Period
}) {
  const day = book.days[n - 1]
  const plan = day.lives?.[who]
  const beat = part && plan?.[part]
  const story = part ? beat?.note : parts.map((p) => plan?.[p]?.note).find(Boolean)
  const scene = part && beat?.scene && book.scenes[beat.scene]
  return (
    <>
      {work.map((j) => (
        <span data-type={j.call ? 'radio' : 'job'} key={j.key}>
          {j.call ? <Radio size={13} /> : <CalendarDays size={12} />}
          <b>
            {j.title}
            {part && <small>{who === 'pilot' ? describeCall(book, j.call) : j.role}</small>}
          </b>
        </span>
      ))}
      {story && (
        <span data-type="story">
          <b>{story}</b>
        </span>
      )}
      {scene && (
        <span data-type="story">
          <MessageCircle size={13} />
          <b>{scene.title}</b>
        </span>
      )}
      {!part && !story && plan && (Object.values(plan).some(p=>p?.steps) ?
        <span data-type="story"><b>{Object.values(plan).find(p=>p?.steps)?.steps?.[0].action}</b></span> :
        <span data-type="story">
          <MessageCircle size={13} />
          Conversation
        </span>
      )}
      {!part && !plan && !work.length && (
        <span className="bw-empty">
          <Plus size={14} />
        </span>
      )}
      {part && who!=='pilot' && (beat?.steps || !story) && (
        <span className="bw-ordinary">{shortPlan(book,n,who,part)}</span>
      )}
      {part && who==='pilot' && !work.length && !story && !scene && (
        <span className="bw-ordinary">
          {part === 'evening'
              ? 'Back to Riverside for the night'
              : part === 'morning'
                ? 'Check in with dispatch'
                : 'Finish the day’s work'}
        </span>
      )}
    </>
  )
}

export function Timeline({ tools, person, period }: { tools: Tools; person: string; period?: Period }) {
  const { book, selected, go } = tools
  const n = Number(selected.id)
  const day = book.days[n - 1]
  const [query, setQuery] = useState('')
  const [focus, setFocus] = useState(false)
  const [details, show] = useState(false)
  const grid = useRef<HTMLDivElement>(null)
  const inspector = useRef<HTMLElement>(null)
  const matrix = useMemo(
    () => Object.fromEntries(Object.keys(people).map((who) => [who, crossings(book, who)])),
    [book],
  )
  const workload = useMemo(
    () =>
      book.days.map((day) => {
        const { total, metres } = dayQuote(book, day, jobSites())
        return money(total) + ' · ' + (metres / 1000).toFixed(1) + ' km'
      }),
    [book],
  )
  const rows = Object.keys(people).filter(
    (who) =>
      who === 'pilot' ||
      ((!focus || matrix[who][n - 1].length || day.lives?.[who]) &&
        (people[who] + ' ' + profiles[who].job).toLowerCase().includes(query.trim().toLowerCase())),
  )
  const work = matrix[person][n - 1]
  const columns = period
    ? parts.map((part) => ({ n, part }))
    : book.days.map((_, i) => ({ n: i + 1, part: undefined }))
  const choose = (i: number, who: string, open = true, part = period) => {
    go('days', String(i), who, part)
    show(open)
  }
  // Keep the pilot directly over each person's day when there is room.
  // Both rows grow with the writing, so measure the actual occlusion
  // for keyboard scrolling as well as for the sticky cells.
  useLayoutEffect(() => {
    const pane = grid.current!
    const header = pane.querySelector('thead')!
    const pilot = pane.querySelector('tbody tr')!
    const measure = () => {
      const top = header.getBoundingClientRect().height
      const height = pilot.getBoundingClientRect().height
      const pin = pane.clientHeight - top - height >= 225
      pane.dataset.pin = String(pin)
      pane.style.setProperty('--bw-header', top + 'px')
      pane.style.scrollPaddingTop = top + (pin ? height : 0) + 'px'
    }
    measure()
    const observer = new ResizeObserver(measure)
    for (const el of [pane, header, pilot]) observer.observe(el)
    return () => observer.disconnect()
  }, [period])
  useEffect(() => {
    const el = grid.current?.querySelector('button[aria-pressed=true]')
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (period)
      inspector.current?.querySelector('[data-part=' + period + ']')?.scrollIntoView({ block: 'nearest' })
  }, [n, person, period, details, focus, query])
  return (
    <div
      className="bw-timeline"
      data-details={details}
      onKeyDown={(e) => {
        if (e.key === 'Escape') show(false)
      }}
    >
      <div className="bw-calendar">
        <header>
          <h1>Valley timeline</h1>
          <div className="bw-switch" aria-label="Timeline view">
            <button aria-pressed={!period} onClick={() => go('days', String(n), person)}>
              All days
            </button>
            <button aria-pressed={!!period} onClick={() => choose(n, person, false, period ?? 'morning')}>
              Day {pad(n)}
            </button>
          </div>
          <label className="bw-search">
            <Search size={15} />
            <input
              type="search"
              aria-label="Find a person"
              placeholder="Find a person"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button className="bw-focus" aria-pressed={focus} onClick={() => setFocus(!focus)}>
            Active on day {n}
          </button>
        </header>
        <div className="bw-key">
          <span>Scheduled</span>
          <span>Radio call</span>
          <span>Personal story</span>
          {period && (
            <div className="bw-order">
              <IconButton title="View previous day" disabled={n === 1} click={() => choose(n - 1, person, false)}>
                <ChevronLeft size={16} />
              </IconButton>
              <LinkTo section="days" id={String(n)}>
                {day.title}
              </LinkTo>
              <IconButton
                title="View next day"
                disabled={n === book.days.length}
                click={() => choose(n + 1, person, false)}
              >
                <ChevronRight size={16} />
              </IconButton>
            </div>
          )}
        </div>
        <div className="bw-scroll" ref={grid} data-zoom={!!period}>
          <table aria-label={period ? 'People on day ' + n : 'People by day'}>
            <thead>
              <tr>
                <th scope="col">People</th>
                {columns.map(({ n: date, part }, i) => (
                  <th key={i} scope="col" data-day={date === n && part === period}>
                    <button onClick={() => choose(date, 'pilot', true, part)}>
                      {part ? (
                        <>
                          <b>{periods[part]}</b>
                          <small>
                            {part === 'morning'
                              ? 'From wake-up'
                              : part === 'afternoon'
                                ? 'First payment'
                                : 'Home at dusk'}
                          </small>
                        </>
                      ) : (
                        <>
                          <small>Day {pad(date)}</small>
                          <b>{book.days[date - 1].title}</b>
                        </>
                      )}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((who) => (
                <tr key={who} data-pilot={who === 'pilot'} data-current={person === who}>
                  <th scope="row">
                    <button onClick={() => choose(n, who)}>
                      {people[who]}
                      <small>{who === 'pilot' ? 'Work for the day' : profiles[who].job}</small>
                    </button>
                  </th>
                  {columns.map(({ n: date, part }, i) => {
                    const datePlan = book.days[date - 1]
                    const plan = datePlan.lives?.[who]
                    const jobs = matrix[who][date - 1]
                    const showJobs = part ? jobs.filter((j) => earliestPeriod(datePlan, j.key) === part) : jobs
                    const notes = (part ? [part] : parts).flatMap((p) => (plan?.[p]?.note ? [plan[p]!.note] : []))
                    const pay = !part && who === 'pilot' && jobs.length ? workload[date - 1] : ''
                    const label = showJobs
                      .map((j) => j.role + ' · ' + j.title)
                      .concat(notes, pay ? [pay] : [])
                      .join(' / ')
                    const current = n === date && part === period
                    const active = person === who && current
                    return (
                      <td key={i} data-day={current}>
                        <button
                          aria-label={
                            people[who] +
                            ' · Day ' +
                            date +
                            (part ? ' · ' + periods[part] : '') +
                            (label ? ' · ' + label : '')
                          }
                          title={label || 'Plan this day'}
                          tabIndex={current ? 0 : -1}
                          onClick={() => choose(date, who, true, part)}
                          aria-pressed={active}
                          onKeyDown={(e) => {
                            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
                            e.preventDefault()
                            const x = i + (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0)
                            const y =
                              rows.indexOf(who) + (e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0)
                            if (!rows[y] || !columns[x]) return
                            choose(columns[x].n, rows[y], false, columns[x].part)
                            requestAnimationFrame(() =>
                              grid.current?.querySelector<HTMLButtonElement>('button[aria-pressed=true]')?.focus(),
                            )
                          }}
                        >
                          <Moment book={book} n={date} who={who} jobs={showJobs} part={part} />
                          {pay && <small className="bw-workload">{pay}</small>}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="bw-grid-hint">
          {period
            ? 'Jobs appear at the earliest they can start. Grey text shows the first stop.'
            : 'The pilot’s row shows all fares and paid travel. Blank cells follow the usual routine.'}
        </p>
      </div>
      <button className="bw-shade" aria-label="Close day" onClick={() => show(false)} />
      <aside ref={inspector} className="bw-inspect" aria-label="Daily story" key={person + '/' + n}>
        <div className="bw-heading">
          <LinkTo section="days" id={String(n)}>
            Day {n} · {day.title}
          </LinkTo>
          <span className="bw-order">
            <IconButton title="Previous day" disabled={n === 1} click={() => choose(n - 1, person)}>
              <ChevronLeft size={16} />
            </IconButton>
            <IconButton title="Next day" disabled={n === book.days.length} click={() => choose(n + 1, person)}>
              <ChevronRight size={16} />
            </IconButton>
            <button className="bw-close-plan" aria-label="Close daily story" onClick={() => show(false)}>
              <X size={16} />
            </button>
          </span>
        </div>
        <h2>{people[person]}</h2>
        {person === 'pilot' && (
          <>
            <p className="bw-day-distance">{workload[n - 1]} of paid travel</p>
            <p>{day.note}</p>
          </>
        )}
        {work.length > 0 && (
          <Block title={person === 'pilot' ? 'Assignments' : 'With the pilot'}>
            {work.map((j) => (
              <article className="bw-slot" data-call={!!j.call} key={j.key}>
                <small>{person === 'pilot' ? names[book.missions[j.key].client] : j.role}</small>
                <LinkTo section="missions" id={j.key}>
                  {j.title}
                </LinkTo>
                <p>{route(book.missions[j.key])}</p>
                <small>{describeCall(book, j.call)}</small>
              </article>
            ))}
          </Block>
        )}
        {person === 'pilot' ? (
          <div className="bw-links">
            <LinkTo section="days" id={String(n)}>
              Plan day {n}
            </LinkTo>
            <button className="bw-add" onClick={() => tools.create({ section: 'missions', day: n })}>
              <Plus size={14} />
              New mission
            </button>
          </div>
        ) : (
          <PersonalPlan tools={tools} person={person} n={n} work={work} />
        )}
      </aside>
    </div>
  )
}
