import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Field, IconButton, Pick, type Add, type Tools } from './controls'
import { clients, missionTemplate } from './library'
import { consignments, fixedRoutes, isRescue, kinds, type Mission } from './schema'
import { initialTiming, schedule } from './planning'
const singular = { days: 'day', missions: 'mission' }

export function Create({ tools, target, close }: { tools: Tools; target: Add; close: () => void }) {
  const { book, go, edit } = tools
  const { section } = target
  const dialog = useRef<HTMLDialogElement>(null)
  const [title, setTitle] = useState('')
  const [person, setPerson] = useState(target.person ?? 'doug')
  const [type, setType] = useState<Mission['type']>('ride')
  const [parcel, setParcel] = useState<NonNullable<Mission['parcel']>>('relay')
  const [mission, setMission] = useState('')
  const [day, setDay] = useState(target.day ?? 0)
  const [radio, setRadio] = useState(target.radio)
  const route = isRescue(type) || type === 'sling' ? fixedRoutes[type] : undefined
  const available = clients({ type, injury: type === 'medevac' || type === 'sar' ? { kind: 'arm', side: -1 } : undefined }, book)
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
            {type === 'sar' ? (
              <p className="bw-hint">Find a missing person from the air. Choose the forest and rescue timing in the mission editor.</p>
            ) : type === 'medevac' ? (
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
