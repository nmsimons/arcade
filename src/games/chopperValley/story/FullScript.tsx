import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { IconButton, type Tools } from './controls'
import { brief } from './brief'
import { condition, names, route, scenesFor, signalList, type Entry } from './library'
import { dayMissions, eventScene, type Choice, type Selection, type Story, type StoryEvent } from './schema'

type EditLine = (target: Selection, field: string, choice?: string) => void

function Exchange({
  speaker,
  choices,
  showReturn,
  jump,
}: {
  speaker: string
  choices: Choice[]
  showReturn: boolean
  jump: (field: string, choice: string) => void
}) {
  return (
    <ol className="bw-branches">
      {choices.map((c) => (
        <li key={c.id}>
          <button onClick={() => jump('Pilot', c.id)}>
            <span>Pilot</span>
            {c.prompt || '…'}
          </button>
          <button onClick={() => jump(speaker + ' replies', c.id)}>
            <span>{speaker}</span>
            {c.answer || '…'}
          </button>
          {showReturn && (
            <button className="bw-again" onClick={() => jump('On your return', c.id)}>
              <span>Return</span>
              {c.recall || '…'}
            </button>
          )}
          {c.replies && <Exchange speaker={speaker} choices={c.replies} showReturn={showReturn} jump={jump} />}
        </li>
      ))}
    </ol>
  )
}

function Passage({
  book,
  scene,
  cues,
  showReturn,
  edit,
  caption,
}: {
  book: Story
  scene: string
  cues: StoryEvent[]
  showReturn: boolean
  edit: EditLine
  caption: (cue: StoryEvent) => string
}) {
  const s = book.scenes[scene]
  const name = names[s.person],
    speaker = name.split(' ')[0]
  const target = { section: 'scenes', id: scene } as const
  const link = (e: StoryEvent) => ({ section: 'events', id: e.id }) as const
  const cue = (e: StoryEvent) => (
    <button className="bw-direction" onClick={() => edit(link(e), 'Callback title')}>
      {caption(e)}
    </button>
  )
  return (
    <section className="bw-passage">
      <button className="bw-scene-title" onClick={() => edit(target, 'Scene title')}>
        {name} · {s.title}
      </button>
      {cues.map((e) => e.effect === 'scene' && <div key={e.id}>{cue(e)}</div>)}
      <button className="bw-utterance" onClick={() => edit(target, 'Opening line')}>
        <span>{speaker}</span>
        {s.opening || '…'}
      </button>
      <Exchange
        speaker={speaker}
        choices={s.choices}
        showReturn={showReturn}
        jump={(field, id) => edit(target, field, id)}
      />
      {cues.map((e) => {
        if (e.effect !== 'question' && e.effect !== 'opening') return null
        return (
          <div className="bw-variant" key={e.id}>
            {cue(e)}
            {e.effect === 'question' ? (
              <Exchange
                speaker={speaker}
                choices={[e.question]}
                showReturn={showReturn}
                jump={(field, id) => edit(link(e), field, id)}
              />
            ) : (
              <button className="bw-utterance" onClick={() => edit(link(e), 'Alternate opening')}>
                <span>{speaker}</span>
                {e.line || '…'}
              </button>
            )}
          </div>
        )
      })}
    </section>
  )
}

// In the reader the pilot follows one path. Here the writer can compare
// neighbouring lines, including the paths a single playthrough would miss.
export function FullScript({ tools, list, close }: { tools: Tools; list: Entry[]; close: () => void }) {
  const { book, selected, go } = tools
  const dialog = useRef<HTMLDialogElement>(null)
  const [showReturn, setReturn] = useState(false)
  const [index, select] = useState(() => list.findIndex((e) => e.id === selected.id))
  const entry = list[index]
  const { section, id, title } = entry
  const day = section === 'days' && book.days[Number(id) - 1]
  const scenes = scenesFor(book, entry)
  const jobs = day
    ? dayMissions(day)
    : section === 'missions'
      ? [id]
      : section === 'cast'
        ? Object.keys(book.missions).filter((k) => book.missions[k].client === id)
        : Object.keys(book.missions).filter(
            (k) => scenes.includes(book.missions[k].before) || scenes.includes(book.missions[k].after),
          )
  const signals = useMemo(() => signalList(book), [book])
  const caption = (e: StoryEvent) => condition(book, e, signals) || e.title
  const events = book.events.filter((e) => !day || !e.when.day || e.when.day === Number(id))
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  const edit: EditLine = (target, field, choice) => {
    close()
    go(target.section, target.id)
    requestAnimationFrame(() => {
      const scope = document.querySelector('.bw-paper' + (choice ? ' [data-choice="' + choice + '"]' : ''))
      const input = scope?.querySelector<HTMLElement>('[aria-label="' + CSS.escape(field) + '"]')
      input?.focus({ preventScroll: true })
      input?.scrollIntoView({ block: 'center' })
    })
  }
  return (
    <dialog ref={dialog} className="bw-modal bw-script" onCancel={close} aria-label="Full script">
      <header className="bw-heading">
        <h2>
          <BookOpen size={18} />
          Full script
        </h2>
        <label>
          <input type="checkbox" checked={showReturn} onChange={(e) => setReturn(e.target.checked)} />
          Return lines
        </label>
        <IconButton title="Previous script" disabled={!index} click={() => select(index - 1)}>
          <ChevronLeft size={17} />
        </IconButton>
        <IconButton title="Next script" disabled={index === list.length - 1} click={() => select(index + 1)}>
          <ChevronRight size={17} />
        </IconButton>
        <IconButton title="Close script" click={close}>
          <X size={18} />
        </IconButton>
      </header>
      <div className="bw-pages" key={id}>
        <p className="bw-cap">{day ? 'Day ' + id : entry.sub}</p>
        <h1>{title}</h1>
        {day && day.note && <p>{day.note}</p>}
        {section === 'cast' && <p>{book.cast[id].note}</p>}
        <p className="bw-hint">Select any line to edit it.</p>
        {jobs.map((k) => {
          const m = book.missions[k]
          return (
            <section key={k} className="bw-script-job">
              <strong>
                {day && (day.jobs.includes(k) ? 'Booked · ' : 'Radio · ')}
                {m.title}
              </strong>
              <small>{route(m)}</small>
              <button className="bw-utterance" onClick={() => edit({ section: 'missions', id: k }, 'Request')}>
                <span>
                  {names[m.contacts?.find((c) => c.role === 'caller')?.person ?? m.client].split(' ')[0]}
                </span>
                {brief(m)}
              </button>
              {events.map(
                (e) =>
                  e.effect === 'request' &&
                  e.target === k && (
                    <div key={e.id} className="bw-variant">
                      <button
                        className="bw-direction"
                        onClick={() => edit({ section: 'events', id: e.id }, 'Callback title')}
                      >
                        {caption(e)}
                      </button>
                      <button
                        className="bw-utterance"
                        onClick={() => edit({ section: 'events', id: e.id }, 'Alternate request')}
                      >
                        <span>Request</span>
                        {e.line || '…'}
                      </button>
                    </div>
                  ),
              )}
            </section>
          )
        })}
        {scenes.map((key) => (
          <Passage
            key={key}
            book={book}
            scene={key}
            showReturn={showReturn}
            caption={caption}
            edit={edit}
            cues={events.filter((e) => eventScene(book, e) === key)}
          />
        ))}
      </div>
    </dialog>
  )
}
