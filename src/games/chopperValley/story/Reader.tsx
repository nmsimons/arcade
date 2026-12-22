import { useState } from 'react'
import { ArrowLeft, CornerDownRight, Footprints, MessagesSquare, RotateCcw, Undo2 } from 'lucide-react'
import { IconButton, LinkTo, Pick } from './controls'
import { condition, names, profiles, sceneName, scenesFor } from './library'
import { readThrough, situation, type Step } from './rehearsal'
import { rehearse } from './storage'
import { validateStory } from './validate'
import { eventScene, type Selection, type Story, type StoryEvent } from './schema'

export function Reader({ book, selected }: { book: Story; selected: Selection }) {
  const scenes = scenesFor(book, selected)
  const [pick, choose] = useState('')
  const key = scenes.includes(pick) ? pick : scenes[0]
  return (
    <aside className="bw-reader" aria-label="Read-through">
      <div className="bw-heading">
        <h2>
          <MessagesSquare size={18} />
          Read-through
        </h2>
        {key && selected.section !== 'scenes' && (
          <LinkTo section="scenes" id={key}>
            Edit scene
          </LinkTo>
        )}
      </div>
      {!key ? (
        <p>Schedule a mission to see its conversations here.</p>
      ) : (
        <>
          {scenes.length > 1 && (
            <Pick
              label="Read scene"
              compact
              value={key}
              set={choose}
              options={Object.fromEntries(scenes.map((k) => [k, sceneName(book.scenes[k])]))}
            />
          )}
          <ReadScene key={key} book={book} scene={key} event={selected.section === 'events' ? selected.id : ''} />
        </>
      )}
    </aside>
  )
}

function ReadScene({ book, scene, event }: { book: Story; scene: string; event: string }) {
  const [context, set] = useState(event)
  const events = book.events.filter((e) => eventScene(book, e) === scene)
  const driver = events.find((e) => e.effect === 'scene')
  const cue = events.find((e) => e.id === context) ?? driver
  return (
    <>
      {events.some((e) => e.effect !== 'scene') && (
        <Pick
          label="Read under these conditions"
          compact
          options={Object.fromEntries(events.filter((e) => e.effect !== 'scene').map((e) => [e.id, e.title]))}
          empty="First meeting"
          value={context === driver?.id ? '' : context}
          set={set}
        />
      )}
      {cue && <p className="bw-context">{condition(book, cue)}</p>}
      <Performance key={cue?.id ?? ''} book={book} scene={scene} cue={cue} />
    </>
  )
}

function Performance({ book, scene, cue }: { book: Story; scene: string; cue?: StoryEvent }) {
  const [steps, set] = useState<Step[]>([])
  const [error, fail] = useState('')
  const { line, choices, transcript, last, active, connected, other, request } = readThrough(
    book,
    scene,
    steps,
    cue,
  )
  const person = book.scenes[scene].person
  const profile = profiles[person]
  const consequence = last && book.events.filter((e) => e.when.heard?.includes(scene + '.' + last.id))
  const stage = situation(book, scene, cue)
  const meet = () => {
    try {
      rehearse(book, stage.day, { scene: { key: scene, state: stage } })
      fail('')
    } catch (e) {
      fail((e as Error).message)
    }
  }
  return (
    <>
      {!connected ? (
        <p className="bw-warning">This scene has no way into the game yet.</p>
      ) : (
        !active && (
          <p className="bw-warning">
            Reading in isolation. Check the conditions
            {other && other !== scene ? (
              <>
                {' '}
                for{' '}
                <LinkTo section="scenes" id={other}>
                  {book.scenes[other].title}
                </LinkTo>
              </>
            ) : null}
            .
          </p>
        )
      )}
      {request && cue?.effect === 'request' && (
        <article className="bw-ticket">
          <span className="bw-cap">Job board</span>
          <p>
            <LinkTo section="missions" id={cue.target}>
              {book.missions[cue.target].title}
            </LinkTo>
          </p>
          <p className="bw-request">{request.line}</p>
        </article>
      )}
      <div className="bw-reading">
        <header>
          <span className="bw-initials">
            {profile.name
              .split(' ')
              .map((s) => s[0])
              .join('')}
          </span>
          <span>
            <strong>{names[person]}</strong>
            <small>{profile.job}</small>
          </span>
          <IconButton title="Start reading again" click={() => set([])}>
            <RotateCcw size={16} />
          </IconButton>
        </header>
        {transcript.map((t, i) => (
          <p className={t.pilot ? 'bw-said' : 'bw-earlier'} key={i}>
            {t.pilot && <CornerDownRight size={14} />}
            {t.line}
          </p>
        ))}
        <p className="bw-line" aria-live="polite">
          {line || '…'}
        </p>
        {choices.length > 0 && <small className="bw-cap">Pilot</small>}
        {choices.map((c, i) => (
          <button className="bw-say" key={c.id} onClick={() => set([...steps, { say: c.id }])}>
            <b>{i + 1}</b>
            {c.prompt || '…'}
          </button>
        ))}
        {last && (
          <div className="bw-reader-tools">
            <button onClick={() => set(steps.slice(0, -1))}>
              <ArrowLeft size={14} />
              Back
            </button>
            <button onClick={() => set([...steps, { return: true }])}>
              <Undo2 size={14} />
              Talk again
            </button>
          </div>
        )}
      </div>
      {active && connected && (!!stage.jobs.length || !!stage.period) && (
        <button
          className="bw-meet"
          onClick={meet}
          disabled={!!validateStory(book).length}
          title="Start this exchange at the speaker’s location in a practice tab"
        >
          <Footprints size={16} />
          Meet {profile.name.split(' ')[0]} in game
        </button>
      )}
      {error && (
        <p className="bw-warning" role="alert">
          {error}
        </p>
      )}
      {last && (
        <section className="bw-recall">
          <span className="bw-cap">On your return</span>
          <p>{last.recall}</p>
          {!!consequence?.length && (
            <>
              <span className="bw-cap">This reply matters later</span>
              {consequence.map((e) => (
                <LinkTo key={e.id} section="events" id={e.id}>
                  {e.title}
                </LinkTo>
              ))}
            </>
          )}
        </section>
      )}
    </>
  )
}
