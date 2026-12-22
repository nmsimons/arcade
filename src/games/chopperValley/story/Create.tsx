import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Field, IconButton, Pick, type Add, type Tools } from './controls'
import {
  clients,
  effects,
  missionTemplate,
  names,
  newChoice,
  newScene,
  sceneName,
  signalList,
  unique,
} from './library'
import { consignments, fixedRoutes, isRescue, kinds, type Mission, type StoryEvent } from './schema'
import { initialTiming, schedule } from './planning'
import { brief } from './brief'

const singular = { days: 'day', missions: 'mission', scenes: 'scene', events: 'callback' }

export function Create({ tools, target, close }: { tools: Tools; target: Add; close: () => void }) {
  const { book, go, edit } = tools
  const { section } = target
  const dialog = useRef<HTMLDialogElement>(null)
  const [title, setTitle] = useState('')
  const [person, setPerson] = useState(target.person ?? 'doug')
  const [type, setType] = useState<Mission['type']>('ride')
  const [parcel, setParcel] = useState<NonNullable<Mission['parcel']>>('relay')
  const [mission, setMission] = useState(target.mission ?? '')
  const [request, setRequest] = useState(
    target.mission ?? book.days[(target.day || 1) - 1]?.jobs[0] ?? Object.keys(book.missions)[0],
  )
  const [day, setDay] = useState(target.day ?? 0)
  const [radio, setRadio] = useState(target.radio)
  const [scene, setScene] = useState(target.scene ?? book.missions[mission]?.before ?? book.cast[person].scene)
  const [use, setUse] = useState(target.mission ? 'before' : 'library')
  const [effect, setEffect] = useState<StoryEvent['effect']>(target.heard ? 'opening' : 'scene')
  const route = isRescue(type) || type === 'sling' ? fixedRoutes[type] : undefined
  const available = clients({ type, injury: type === 'medevac' ? { kind: 'arm', side: -1 } : undefined })
  const needsClient = section === 'missions' && !available[person]
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    el.querySelector('input')?.focus()
    return () => el.close()
  }, [])
  const name = singular[section]
  const days = Object.fromEntries(book.days.map((d, i) => [String(i + 1), 'Day ' + (i + 1) + ' · ' + d.title]))
  const missions = Object.fromEntries(Object.entries(book.missions).map(([k, m]) => [k, m.title]))
  const scenes = Object.fromEntries(Object.entries(book.scenes).map(([k, s]) => [k, sceneName(s)]))
  const add = () => {
    const heading = title.trim()
    if (!heading || needsClient) return
    let id = ''
    edit((b) => {
      switch (section) {
        case 'days':
          b.days.push({ title: heading, note: '', jobs: mission ? [mission] : [] })
          id = String(b.days.length)
          break
        case 'missions':
          id = missionTemplate(b, type, person, heading, parcel)
          if (day) {
            const plan = b.days[day - 1]
            schedule(plan, id, initialTiming(plan, radio ?? isRescue(type)))
          }
          break
        case 'scenes':
          id = newScene(b, person, heading)
          if (target.period && target.day) {
            const d = b.days[target.day - 1]
            d.lives ??= {}
            const plan = (d.lives[person] ??= {})
            const part = (plan[target.period] ??= { note: '' })
            part.scene = id
          }
          if (use === 'everyday') b.cast[person].scene = id
          if (mission && (use === 'before' || use === 'after')) b.missions[mission][use] = id
          break
        case 'events': {
          id = unique(
            heading,
            b.events.map((e) => e.id),
          )
          const after = target.heard && Object.keys(b.missions).find((k) => b.missions[k].after === target.scene)
          const when = {
            day: day || undefined,
            mission: mission || undefined,
            completed: after || undefined,
            heard: target.heard ? [target.heard] : undefined,
          }
          const basic = { id, title: heading, when }
          b.events.push(
            effect === 'request'
              ? { ...basic, effect, target: request, line: brief(b.missions[request]) }
              : effect === 'opening'
                ? { ...basic, effect, scene, line: b.scenes[scene].opening }
                : effect === 'question'
                  ? { ...basic, effect, scene, question: newChoice() }
                  : { ...basic, effect, scene },
          )
        }
      }
    })
    close()
    go(section, id)
  }
  return (
    <dialog ref={dialog} className="bw-modal" aria-label={'New ' + name} onCancel={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <div className="bw-heading">
          <h2>New {name}</h2>
          <IconButton title="Cancel" click={close}>
            <X size={18} />
          </IconButton>
        </div>
        <Field label="Title" value={title} set={setTitle} limit={section === 'missions' ? 64 : 80} />
        {section === 'days' && (
          <Pick label="First mission" value={mission} options={missions} empty="Choose later" set={setMission} />
        )}
        {section === 'missions' && (
          <>
            <Pick label="Mission type" value={type} options={kinds} set={(v) => setType(v as Mission['type'])} />
            <Pick
              label={isRescue(type) ? 'Person to rescue' : 'Client'}
              value={needsClient ? '' : person}
              options={available}
              empty={needsClient ? 'Choose someone outside the treatment team' : undefined}
              set={setPerson}
            />
            {type === 'freight' && (
              <Pick
                label="Parcel"
                value={parcel}
                options={Object.fromEntries(Object.entries(consignments).map(([id, p]) => [id, p[2]]))}
                set={(v) => setParcel(v as NonNullable<Mission['parcel']>)}
              />
            )}
            {type === 'medevac' ? (
              <p className="bw-hint">Pick up the patient and fly to Riverside. The hospital is across the lane from the pad.</p>
            ) : (
              route && (
                <p className="bw-hint">
                  {route.from} → {route.to} · Uses the existing {kinds[type].toLowerCase()} setup.
                </p>
              )
            )}
            <Pick
              label="Schedule"
              value={String(day || '')}
              options={days}
              empty="Leave unscheduled"
              set={(v) => setDay(Number(v))}
            />
            {!!day && (
              <Pick
                label="Availability"
                value={(radio ?? isRescue(type)) ? 'radio' : 'board'}
                set={(v) => setRadio(v === 'radio')}
                options={{ board: 'Scheduled at wake-up', radio: 'Radio call during the day' }}
              />
            )}
            <p className="bw-hint">Set the route, people and timing next. Dispatch calculates the fare.</p>
          </>
        )}
        {section === 'scenes' && (
          <>
            <Pick
              label="Speaker"
              options={names}
              value={person}
              set={setPerson}
              disabled={!!mission || !!target.period}
            />
            {target.period ? (
              <p>
                Day {day} · {target.period}
              </p>
            ) : (
              <Pick
                label="Use this scene"
                options={
                  mission
                    ? { before: 'Before payment', after: 'After payment', library: 'Keep in the library' }
                    : { everyday: 'As the everyday conversation', library: 'Keep in the library' }
                }
                value={use}
                set={setUse}
              />
            )}
          </>
        )}
        {section === 'events' && (
          <>
            {target.heard && (
              <p className="bw-hint">
                After the pilot says “{signalList(book)[target.heard].split(' / ').at(-1)}”
              </p>
            )}
            <Pick
              label="Day"
              options={days}
              value={String(day || '')}
              set={(v) => setDay(Number(v))}
              empty="Any day"
            />
            <Pick
              label="On today’s board"
              options={missions}
              value={mission}
              set={setMission}
              empty="Any mission"
            />
            <Pick
              label="Effect"
              options={effects}
              value={effect}
              set={(v) => setEffect(v as StoryEvent['effect'])}
            />
            {effect === 'request' ? (
              <Pick label="Change request for" options={missions} value={request} set={setRequest} />
            ) : (
              <Pick label="Scene" options={scenes} value={scene} set={setScene} />
            )}
            <p className="bw-hint">
              {target.heard
                ? 'Choose where that reply comes up again. You can write the new line next.'
                : 'You can add a specific stage, completed job or earlier reply next.'}
            </p>
          </>
        )}
        <footer>
          <button type="button" className="bw-small" onClick={close}>
            Cancel
          </button>
          <button className="bw-primary" disabled={!title.trim() || needsClient}>
            Create {name}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
