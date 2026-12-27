import { useState } from 'react'
import { Check, Footprints, Pencil, Play, Plus, RotateCcw } from 'lucide-react'
import { Field, Order, Pick } from './controls'
import { bedside } from './itinerary'
import { places, planFor } from './stopPlan'
import { move, names } from './library'
import { dayMissions, periods, type Period, type Story } from './schema'
import { activities, drives, milestones, type Activity, type DriveId } from './stations'
import { rehearse } from './storage'
import { validateStory } from './validate'

const general = Object.fromEntries(Object.entries(activities).filter(([key]) => key !== 'paw'))

export function Stops({
  book,
  id,
  n,
  part,
  set,
}: {
  book: Story
  id: string
  n?: number
  part: Period
  set: (steps?: Activity[]) => void
}) {
  const [editing, edit] = useState(false)
  const { task, ride, call, accident, cot, steps, here, custom } = planFor(book, id, part, n)
  const when = periods[part]
  const jobs = n ? dayMissions(book.days[n - 1]) : []
  const conditions = Object.fromEntries(
    jobs.flatMap((key) =>
      Object.entries(milestones).map(([stage, label]) => [
        stage + ':' + key,
        label + ' · ' + (book.missions[key]?.title ?? key),
      ]),
    ),
  )
  const people = Object.fromEntries(
    Object.entries(names)
      .filter(([key]) => key !== id && book.cast[key])
      .map(([key, name]) => [key, 'Wait for ' + name]),
  )
  if (ride && !accident && !call) {
    const start = steps[0]?.at ?? 'here'
    return (
      <div className="bw-stops" role="group" aria-label="Morning pickup">
        <Pick
          label="Starting place"
          compact
          value={start}
          options={{ here, ...places }}
          set={(v) =>
            set(v === 'here' ? undefined : [{ at: v as Activity['at'], motion: 'look', action: 'Heading to pickup' }])
          }
        />
        <small>
          {start === 'here'
            ? 'Waits for the pilot at ' + ride.from + '.'
            : 'Heads straight to ' + ride.from + '. You can pick them up on the way.'}
        </small>
      </div>
    )
  }
  const final = ride ? 'Until the call' : part === 'evening' ? 'For the night' : 'Until the next shift'
  const label = call ? 'Before the call' : n ? (custom ? 'Today’s stops' : ride ? 'Rescue' : 'Usual routine') : when
  function arrange(next: Activity[]) {
    // Travel belongs to an incoming leg. A first stop has no such leg.
    if (next[0]?.via) next[0] = { ...next[0], via: undefined }
    set(next.length ? next : undefined)
  }
  function update(i: number, patch: Partial<Activity>) {
    set(steps.map((s, j) => (i === j ? { ...s, ...patch } : s)))
  }
  function remove(i: number) {
    const remaining = steps.filter((_, j) => i !== j)
    arrange(remaining)
    if (!remaining.length) edit(false)
  }
  return (
    <div className="bw-stops" role="group" aria-label={when + ' stops'}>
      <div className="bw-heading">
        <b>
          <Footprints size={14} />
          {label}
        </b>
        {!(accident && !call) && (
          <button
            className="bw-add"
            aria-label={(editing ? 'Finish editing ' : 'Edit ') + part + ' stops'}
            aria-expanded={editing}
            onClick={() => edit(!editing)}
          >
            {editing ? <Check size={13} /> : <Pencil size={12} />}
            {editing ? 'Done' : 'Edit'}
          </button>
        )}
      </div>
      {part === 'afternoon' && task && (
        <small>{cot ? 'After the examination' : 'After arriving at ' + task.to}</small>
      )}
      <ol>
        {steps.map((step, i) => {
          const title = when + ' stop ' + (i + 1)
          const end = i === steps.length - 1 ? final : null
          const duration = end ?? (step.seconds ?? 16) + ' s'
          const place = step.at === 'here' ? (i ? 'Same place' : here) : places[step.at]
          const rideTo = Object.keys(drives).find(
            (k) => drives[k as DriveId].owner === id && drives[k as DriveId].to === step.at,
          ) as DriveId | undefined
          return (
            <li key={i}>
              {editing ? (
                <div className="bw-stop-fields">
                  <div className="bw-heading">
                    <b>Stop {i + 1}</b>
                    <Order
                      name={title}
                      index={i}
                      total={steps.length}
                      move={(by) => {
                        const next = [...steps]
                        move(next, i, by)
                        arrange(next)
                      }}
                      remove={n || steps.length > 1 ? () => remove(i) : undefined}
                    />
                  </div>
                  {accident || cot ? (
                    <small>{here}</small>
                  ) : (
                    <Pick
                      label={title + ' place'}
                      compact
                      value={step.at}
                      options={{ here: i ? 'Same place' : here, ...places }}
                      set={(v) =>
                        update(i, {
                          at: v as Activity['at'],
                          via: undefined,
                          motion: step.motion === 'paw' ? 'look' : step.motion,
                        })
                      }
                    />
                  )}
                  {i > 0 && !ride && !cot && rideTo && (
                    <Pick
                      label={title + ' travel'}
                      compact
                      value={step.via ?? ''}
                      empty="On foot"
                      options={{ [rideTo]: drives[rideTo].name }}
                      set={(v) => update(i, { via: v ? rideTo : undefined })}
                    />
                  )}
                  <Field
                    label={title + ' action'}
                    style="bw-compact"
                    value={step.action}
                    set={(action) => update(i, { action })}
                    limit={100}
                  />
                  <Pick
                    label={title + ' movement'}
                    compact
                    value={step.motion}
                    options={cot ? bedside : step.at === 'stanley' ? activities : general}
                    set={(v) => update(i, { motion: v as Activity['motion'] })}
                  />
                  {!cot && !ride && (
                    <Pick
                      label={title + ' wait for'}
                      compact
                      value={step.after ? step.after.when + ':' + step.after.mission : (step.meet ?? '')}
                      empty="Start on arrival"
                      options={{ ...conditions, ...people }}
                      set={(v) => {
                        const [stage, mission] = v.split(':')
                        update(i, {
                          meet: mission ? undefined : v || undefined,
                          after: mission ? { mission, when: stage as keyof typeof milestones } : undefined,
                        })
                      }}
                    />
                  )}
                  {!end && (
                    <div className="bw-duration">
                      <label>
                        Seconds{' '}
                        <input
                          type="number"
                          aria-label={title + ' seconds'}
                          min={1}
                          max={3600}
                          value={step.seconds ?? 16}
                          onChange={(e) => update(i, { seconds: Number(e.target.value) })}
                        />
                      </label>
                      {call && <small>The call interrupts this activity.</small>}
                    </div>
                  )}
                  {end && <small>{end}</small>}
                </div>
              ) : (
                <div>
                  <b>{step.action}</b>
                  <small>
                    {place} · {duration}
                    {!ride && !cot && step.meet && ' with ' + names[step.meet]}
                  </small>
                  {step.via && <small>Drive the {drives[step.via].name}</small>}
                  {!ride && !cot && step.after && (
                    <small>
                      Starts when “{book.missions[step.after.mission]?.title}” is{' '}
                      {milestones[step.after.when].toLowerCase()}
                    </small>
                  )}
                </div>
              )}
            </li>
          )
        })}
        {ride && (
          <li className="bw-booking-stop">
            <div>
              <b>{ride.plan}</b>
              <small>{accident ? ride.from + ' · Rescue' : 'Heads to ' + ride.from + ' when called. You can pick them up on the way.'}</small>
            </div>
          </li>
        )}
      </ol>
      {editing && (
        <div className="bw-links">
          {(!cot || !steps.length) && (
            <button
              className="bw-add"
              onClick={() => set([...steps, { at: 'here', action: 'Taking a break', motion: 'rest' }])}
            >
              <Plus size={13} />
              Add stop
            </button>
          )}
          {custom && (
            <button
              className="bw-add"
              onClick={() => {
                set(undefined)
                edit(false)
              }}
            >
              <RotateCcw size={12} />
              {ride ? 'Use pickup only' : 'Use usual routine'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export function Visit({ book, id, n, part }: { book: Story; id: string; n: number; part: Period }) {
  const [error, setError] = useState('')
  function walk() {
    const problem = validateStory(book)[0]
    if (problem) return setError(problem.message)
    try {
      setError('')
      rehearse(book, n, { resident: { id, part } })
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <>
      <button
        className="bw-add bw-visit"
        onClick={walk}
        title="Start beside this person in a separate practice game"
        aria-label={'Visit ' + names[id] + ' · ' + periods[part]}
      >
        <Play size={12} />
        Visit {names[id].split(' ')[0]}
      </button>
      {error && <small role="alert">{error}</small>}
    </>
  )
}
