import { Check, ChevronRight, Medal, Helicopter } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { exercises } from './exercises'
import { KeyboardDialog } from '../hardVacuum/KeyboardDialog'
import { DialogPad } from './DialogPad'
import { cycleFocus } from './menuNavigation'
import { checkpoint, drills, free, lessons, qualified, type School } from './training'
import './school.css'

// The rising sun and bird also appear on both sides of the Finch.
function Wings() {
  return (
    <svg
      className="school-wings"
      viewBox="0 0 112 44"
      width="96"
      height="38"
      role="img"
      aria-label="Kestrel Field pilot wings"
    >
      {[1, -1].map((side) => (
        <g key={side} transform={side < 0 ? 'translate(112 0) scale(-1 1)' : undefined}>
          <path fill="#ffe2a0" d="M1 8h43v7H9z" />
          <path fill="#ffc35d" d="M11 17h33v6H18z" />
          <path fill="#e69a43" d="M21 25h23v6H28z" />
        </g>
      ))}
      <circle cx="56" cy="22" r="20" fill="#102d2a" />
      <circle cx="56" cy="22" r="17" fill="#f97937" stroke="#ffe2a0" strokeWidth="3" />
      <path fill="#fff7dc" d="M42 23h28l-1 3H43zM45 29h22l-3 3H48z" />
      <path fill="#102d2a" d="M37 14q12 0 19 7 7-7 19-7-12 5-19 15-7-10-19-15" />
    </svg>
  )
}

export function Logbook({
  school,
  close,
  choose,
  leave,
  practise,
  fromPause,
}: {
  school: School
  close: () => void
  choose: (id: string) => void
  leave: () => void
  practise: () => void
  fromPause: boolean
}) {
  const { book, awarded, warning } = school
  const passed = qualified(book)
  function row(l: { id: string; name: string; brief: string }, i: number) {
    const complete = book.completed.includes(l.id)
    const resume = school.id !== l.id && l.id === book.current && checkpoint(book)
    return (
      <button
        key={l.id}
        className="school-row"
        onClick={() => choose(l.id)}
        data-passed={complete || undefined}
        aria-current={l.id === school.id ? 'step' : undefined}
      >
        <span>{complete ? <Check size={17} aria-label="Passed" /> : i + 1}</span>
        <div>
          <strong>{l.name}</strong>
          {resume ? (
            <em>Continue · {resume}</em>
          ) : (
            book.records[l.id] && <em>Best · {book.records[l.id].toFixed(1)} s</em>
          )}
          <small>{l.brief}</small>
        </div>
        <ChevronRight size={17} />
      </button>
    )
  }
  return (
    <KeyboardDialog
      className="school-dialog"
      label="Pilot logbook"
      globalMenu
      focusKey="school"
      onClose={close}
    >
      <article>
        <div className="school-heading">
          <div>
            <b>KESTREL FIELD · FLIGHT SCHOOL</b>
            <h2>{awarded ? 'You earned your wings' : 'Pilot logbook'}</h2>
          </div>
          <button className="school-resume" data-initial-focus onClick={close}>
            {awarded ? 'Keep flying' : fromPause ? 'Back' : 'Resume'}
          </button>
        </div>
        <div className="school-status" data-awarded={awarded || undefined}>
          {passed ? <Wings /> : <Medal size={34} />}
          <div>
            <strong>
              {passed
                ? 'Qualified pilot · Finch'
                : lessons.filter((l) => book.completed.includes(l.id)).length +
                  ' of ' +
                  lessons.length +
                  ' lessons signed off'}
            </strong>
            <p>
              {passed
                ? 'Fly another lap, hit the gym or head to Blackwood.'
                : 'Fly in any order. Earn all six for your wings. Gym drills are optional.'}
            </p>
          </div>
        </div>
        {warning && <p role="status">{warning}</p>}
        <div className="school-list" data-menu-grid data-controller-scroll>
          <section data-pad-column>
            <h3>Flying lessons</h3>
            {lessons.map(row)}
          </section>
          <section data-pad-column>
            <h3>Gym drills</h3>
            {drills.map(row)}
            <footer>
              <button onClick={practise}>Blackwood practice</button>
              <button onClick={() => choose(free.id)}>
                <Helicopter size={15} /> Free practice
              </button>
              <button onClick={leave}>Main menu</button>
            </footer>
          </section>
        </div>
        <DialogPad scroll bumpers={['Section', (step, root) => {
          const here = document.activeElement?.closest('[data-pad-column]')
          const group = here?.nextElementSibling ?? here?.previousElementSibling
          cycleFocus(group instanceof HTMLElement ? group : root, '.school-row:first-of-type', step)
        }]} x={school.id === free.id ? undefined : ['Current lesson', root => cycleFocus(root, '[aria-current="step"]')]} />
      </article>
    </KeyboardDialog>
  )
}

export function Approaches({ current, close }: { current?: string; close: () => void }) {
  const navigate = useNavigate()
  return <KeyboardDialog className="school-dialog" label="Blackwood practice" globalMenu focusKey="approaches" onClose={close}>
    <article>
      <div className="school-heading">
        <div><b>KESTREL FIELD · FLIGHT SCHOOL</b><h2>Blackwood practice</h2></div>
        <button className="school-resume" onClick={close}>Back</button>
      </div>
      <div className="school-status">
        <Helicopter size={34} />
        <div>
          <strong>Start on approach · Your summer stays saved</strong>
          <p>Practice pays no fares. Press R or choose Retry approach from pause to fly it again.</p>
        </div>
      </div>
      <div className="school-list" data-menu-grid data-controller-scroll>
        {['Passenger & sling work', 'High line'].map((title, column) => <section key={title} data-pad-column>
          <h3>{title}</h3>
          {exercises.slice(column * 3, column * 3 + 3).map(({ id, title, brief }, index) =>
            <button key={id} className="school-row" data-initial-focus={current === id || (!current && !column && !index) || undefined}
              aria-current={current === id ? 'step' : undefined}
              onClick={() => current === id ? close() : navigate('/chopper-valley/blackwood?drill=' + id, { replace: true })}>
              <span>{column * 3 + index + 1}</span>
              <div><strong>{title}</strong><small>{brief}</small></div>
              <ChevronRight size={17} />
            </button>)}
        </section>)}
      </div>
      <DialogPad scroll bumpers={['Section', (step, root) => {
        const here = document.activeElement?.closest('[data-pad-column]')
        const group = here?.nextElementSibling ?? here?.previousElementSibling
        cycleFocus(group instanceof HTMLElement ? group : root, '.school-row:first-of-type', step)
      }]} />
    </article>
  </KeyboardDialog>
}
