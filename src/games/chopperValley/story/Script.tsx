import { Plus, Trash2, Waypoints, X } from 'lucide-react'
import { Block, Field, IconButton, LinkTo, Order, Pick, type Tools } from './controls'
import { effects, move, names, newChoice, personalScene, sceneName, signalList, vehicles } from './library'
import { EventIndex } from './Schedule'
import { brief } from './brief'
import {
  canTravel,
  eventScene,
  phaseLabels,
  phases,
  type Choice,
  type Story,
  type StoryEvent,
  type Trigger,
} from './schema'

function Replies({
  tools,
  scene,
  get,
  depth = 0,
  fixed = false,
}: {
  tools: Tools
  scene: string
  get: (book: Story) => Choice[]
  depth?: number
  fixed?: boolean
}) {
  const { book, edit } = tools
  const list = get(book)
  const person = names[book.scenes[scene].person].split(' ')[0]
  return (
    <div className="bw-choices">
      {list.map((c, i) => {
        const set = (patch: Partial<Choice>) => edit((b) => Object.assign(get(b)[i], patch))
        const later = book.events.filter((e) => e.when.heard?.includes(scene + '.' + c.id))
        return (
          <article className="bw-option" key={c.id} data-choice={c.id}>
            <header>
              <span className="bw-cap">
                {fixed ? 'Extra question' : (depth ? 'Follow-up ' : 'Choice ') + (i + 1)}
              </span>
              {!fixed && (
                <Order
                  name={'choice ' + (i + 1)}
                  index={i}
                  total={list.length}
                  move={(by) => edit((b) => move(get(b), i, by))}
                  remove={list.length > 1 ? () => edit((b) => get(b).splice(i, 1)) : undefined}
                />
              )}
            </header>
            <Field
              label="Pilot"
              value={c.prompt}
              limit={60}
              set={(prompt) => set({ prompt })}
              placeholder="What does the pilot say?"
            />
            <Field
              label={person + ' replies'}
              value={c.answer}
              limit={220}
              rows={2}
              set={(answer) => set({ answer })}
            />
            <Field
              label="On your return"
              value={c.recall}
              rows={2}
              limit={220}
              set={(recall) => set({ recall })}
              placeholder="The next time the pilot speaks to them"
            />
            {!!later.length && (
              <div className="bw-links">
                {later.map((e) => (
                  <LinkTo section="events" key={e.id} id={e.id}>
                    {e.title}
                  </LinkTo>
                ))}
              </div>
            )}
            {c.replies && (
              <>
                <Replies tools={tools} scene={scene} depth={depth + 1} get={(b) => get(b)[i].replies!} />
                <button className="bw-small" onClick={() => set({ replies: undefined })}>
                  <X size={14} />
                  End here instead
                </button>
              </>
            )}
            <div className="bw-choice-actions">
              {!c.replies && depth < 2 && (
                <button className="bw-add" onClick={() => set({ replies: [newChoice()] })}>
                  <Plus size={14} />
                  Add a follow-up
                </button>
              )}
              {c.prompt.trim() && (
                <button
                  className="bw-small"
                  onClick={() => tools.create({ section: 'events', scene, heard: scene + '.' + c.id })}
                >
                  <Waypoints size={14} />
                  Create a callback
                </button>
              )}
            </div>
          </article>
        )
      })}
      {!fixed && list.length < 3 && (
        <button className="bw-add" onClick={() => edit((b) => get(b).push(newChoice()))}>
          <Plus size={15} />
          {depth ? 'Add a different reply' : 'Add a choice'}
        </button>
      )}
    </div>
  )
}

export function SceneDetails(tools: Tools) {
  const {
    book,
    edit,
    selected: { id },
    create,
    go,
  } = tools
  const s = book.scenes[id]
  const everyday = book.cast[s.person].scene === id
  const jobs = Object.entries(book.missions).filter(([, m]) => m.before === id || m.after === id)
  const attached = book.events.filter(
    (e) => eventScene(book, e) === id || e.when.heard?.some((k) => k.startsWith(id + '.')),
  )
  const planned = personalScene(book, id)
  const used = everyday || !!jobs.length || !!attached.length || !!planned
  return (
    <>
      <Field
        style="bw-title"
        label="Scene title"
        limit={80}
        value={s.title}
        set={(v) =>
          edit((b) => {
            b.scenes[id].title = v
          })
        }
      />
      <div className="bw-links">
        <LinkTo section="cast" id={s.person}>
          {names[s.person]}
        </LinkTo>
        {everyday && <span>Everyday conversation</span>}
        {planned && (
          <a className="bw-link" href={'#timeline/' + planned.day + '/' + s.person + '/' + planned.period}>
            Day {planned.day} · {planned.period}
          </a>
        )}
        {jobs.map(([k, m]) => (
          <LinkTo key={k} section="missions" id={k}>
            {m.title}
          </LinkTo>
        ))}
      </div>
      {!everyday && !jobs.length && !planned && (
        <Pick
          label="Speaker"
          value={s.person}
          options={names}
          set={(person) =>
            edit((b) => {
              b.scenes[id].person = person
            })
          }
        />
      )}
      <Field
        label="Opening line"
        rows={2}
        value={s.opening}
        set={(v) =>
          edit((b) => {
            b.scenes[id].opening = v
          })
        }
        limit={220}
      />
      <Block title="Choices">
        <Replies tools={tools} scene={id} get={(b) => b.scenes[id].choices} />
      </Block>
      <Block
        title="Callbacks"
        action={
          <button className="bw-add" onClick={() => create({ section: 'events', scene: id })}>
            <Plus size={15} />
            New callback
          </button>
        }
      >
        <EventIndex book={book} events={attached} />
      </Block>
      {!used && (
        <div className="bw-foot">
          <button
            className="bw-small"
            onClick={() => {
              edit((b) => {
                delete b.scenes[id]
              })
              go('cast', s.person)
            }}
          >
            <Trash2 size={14} />
            Remove unused scene
          </button>
        </div>
      )}
    </>
  )
}

function Heard({ book, keys, set }: { book: Story; keys: string[]; set: (heard?: string[]) => void }) {
  const signals = signalList(book)
  const entries = Object.keys(signals)
  const sceneLabels = Object.fromEntries(Object.entries(book.scenes).map(([id, scene]) => [id, sceneName(scene)]))
  const add = entries.find((k) => !keys.includes(k))
  return (
    <>
      {keys.map((v, i) => {
        const id = v.split('.')[0]
        const change = (k: string) => set(keys.map((old, n) => (n === i ? k : old)))
        const options = Object.fromEntries(
          entries.filter((k) => k.startsWith(id + '.')).map((k) => [k, signals[k].split(' / ').at(-1)!]),
        )
        return (
          <div key={i} className="bw-trigger">
            <header>
              <span className="bw-cap">{i ? 'Or the pilot said' : 'The pilot said'}</span>
              <IconButton
                title="Forget this condition"
                click={() => set(keys.length === 1 ? undefined : keys.filter((_, n) => n !== i))}
              >
                <X size={15} />
              </IconButton>
            </header>
            <Pick
              label="Earlier scene"
              compact
              value={id}
              options={sceneLabels}
              set={(k) => change(entries.find((n) => n.startsWith(k + '.'))!)}
            />
            <Pick
              label="Earlier choice"
              compact
              value={v}
              options={options}
              empty={signals[v] ? undefined : 'Pick an existing reply'}
              set={(k) => {
                if (k) change(k)
              }}
            />
            {book.scenes[id] && (
              <LinkTo section="scenes" id={id}>
                Read the earlier scene
              </LinkTo>
            )}
          </div>
        )
      })}
      {add && (
        <button className="bw-add" onClick={() => set([...keys, add])}>
          <Plus size={14} />
          {keys.length ? 'Allow another reply' : 'Require an earlier reply'}
        </button>
      )}
    </>
  )
}

export function EventDetails(tools: Tools) {
  const {
    book,
    edit,
    selected: { id },
    go,
  } = tools
  const i = book.events.findIndex((e) => e.id === id)
  const event = book.events[i],
    { when } = event,
    scene = eventScene(book, event)
  const missionOptions = Object.fromEntries(Object.entries(book.missions).map(([k, m]) => [k, m.title]))
  const sceneLabels = Object.fromEntries(Object.entries(book.scenes).map(([k, s]) => [k, sceneName(s)]))
  const condition = (patch: Partial<Trigger>) => edit((b) => Object.assign(b.events[i].when, patch))
  const effect = (type: string) =>
    edit((b) => {
      const basic = { id, title: event.title, when: { ...when } }
      const target =
        when.mission ??
        Object.keys(b.missions).find((k) => b.missions[k].before === scene) ??
        Object.keys(b.missions)[0]
      b.events[i] =
        type === 'request'
          ? { ...basic, effect: 'request', target, line: brief(b.missions[target]) }
          : type === 'scene'
            ? { ...basic, effect: 'scene', scene }
            : type === 'opening'
              ? { ...basic, effect: 'opening', scene, line: book.scenes[scene].opening }
              : { ...basic, effect: 'question', scene, question: newChoice() }
    })
  const type = when.mission && book.missions[when.mission].type
  return (
    <>
      <Field
        style="bw-title"
        label="Callback title"
        limit={80}
        value={event.title}
        set={(v) =>
          edit((b) => {
            b.events[i].title = v
          })
        }
      />
      <Block title="When this happens">
        <p className="bw-hint">All the conditions you choose must be true.</p>
        <Pick
          label="Day"
          empty="Any day"
          options={Object.fromEntries(
            book.days.map((d, n) => [String(n + 1), 'Day ' + (n + 1) + ' · ' + d.title]),
          )}
          value={String(when.day ?? '')}
          set={(v) => condition({ day: Number(v) || undefined })}
        />
        <div className="bw-pair">
          <Pick
            label="On today’s board"
            options={missionOptions}
            value={when.mission ?? ''}
            empty="Any mission"
            set={(v) =>
              condition({
                mission: v || undefined,
                phase: v ? 'open' : undefined,
                transport: undefined,
                whistle: undefined,
              })
            }
          />
          {type && (
            <Pick
              label="Mission stage"
              options={Object.fromEntries(phases(type).map((k) => [k, phaseLabels[k]]))}
              value={when.phase ?? 'open'}
              set={(v) => {
                const phase = v as Trigger['phase']
                condition({ phase, transport: canTravel(type, phase) ? when.transport : undefined })
              }}
            />
          )}
        </div>
        {type && canTravel(type, when.phase) && (
          <Pick
            label="Last vehicle used for this job"
            options={vehicles}
            empty="Any or none"
            value={when.transport ?? ''}
            set={(v) => condition({ transport: (v || undefined) as Trigger['transport'] })}
          />
        )}
        {type === 'woods' && (
          <Pick
            label="Whistle"
            options={{ yes: 'Lou answered the pilot' }}
            empty="Any"
            value={when.whistle ? 'yes' : ''}
            set={(v) => condition({ whistle: v ? true : undefined })}
          />
        )}
        <Pick
          label="Already completed this cycle"
          options={missionOptions}
          value={when.completed ?? ''}
          empty="No prior mission required"
          set={(v) => condition({ completed: v || undefined })}
        />
        <Heard book={book} keys={when.heard ?? []} set={(heard) => condition({ heard })} />
      </Block>
      <Block
        title="What changes"
        action={
          <LinkTo section="scenes" id={scene}>
            Edit scene
          </LinkTo>
        }
      >
        <Pick label="Effect" options={effects} value={event.effect} set={effect} />
        {event.effect === 'request' ? (
          <>
            <Pick
              label="Change request for"
              options={missionOptions}
              value={event.target}
              set={(target) =>
                edit((b) => {
                  b.events[i] = { ...event, target }
                })
              }
            />
            <Field
              label="Alternate request"
              rows={3}
              limit={360}
              value={event.line}
              set={(line) =>
                edit((b) => {
                  b.events[i] = { ...event, line }
                })
              }
            />
          </>
        ) : (
          <Pick
            label="Scene"
            options={sceneLabels}
            value={scene}
            set={(v) =>
              edit((b) => {
                b.events[i] = { ...event, scene: v }
              })
            }
          />
        )}
        {event.effect === 'opening' && (
          <Field
            label="Alternate opening"
            rows={3}
            limit={220}
            value={event.line}
            set={(line) =>
              edit((b) => {
                b.events[i] = { ...event, line }
              })
            }
          />
        )}
        {event.effect === 'question' && (
          <Replies
            tools={tools}
            scene={scene}
            fixed
            get={(b) => [(b.events[i] as Extract<StoryEvent, { effect: 'question' }>).question]}
          />
        )}
        <p className="bw-hint">Later matches take priority for the same scene or line.</p>
        <div className="bw-foot">
          <span>
            Callback {i + 1} of {book.events.length}
          </span>
          <Order
            name="callback"
            index={i}
            total={book.events.length}
            move={(by) => edit((b) => move(b.events, i, by))}
            remove={() => {
              edit((b) => b.events.splice(i, 1))
              go('scenes', scene)
            }}
          />
        </div>
      </Block>
    </>
  )
}
