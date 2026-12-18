import { KeyboardDialog } from '../../hardVacuum/KeyboardDialog'
import type { Entry } from './directory'
import type { Screen } from './session'
import './townGuide.css'

type Props = {
  guide: NonNullable<Screen['guide']>
  select: (entry: Entry) => void
  close: () => void
}

export function TownGuide({ guide: { entries, selected: e }, select, close }: Props) {
  const groups = [...new Set(entries.map((entry) => entry.group))]
  const group = entries.filter((entry) => e.group === entry.group)
  const index = group.indexOf(e)
  const move = (step: number) => select(group[(index + step + group.length) % group.length])
  return (
    <KeyboardDialog className="sr-guide" label="South River town guide" focusKey="guide" onClose={close}>
      <header>
        <strong>South River</strong>
        <button onClick={close}>Back</button>
      </header>
      <nav data-menu-grid="rows" aria-label="Town guide sections">
        {groups.map((g) => (
          <button key={g} aria-pressed={e.group === g} onClick={() => select(entries.find((a) => a.group === g)!)}>
            {g}
          </button>
        ))}
      </nav>
      <div className="sr-pager">
        <button onClick={() => move(-1)} aria-label="Previous entry">
          ←
        </button>
        <span>
          {e.group} · {index + 1} / {group.length}
        </span>
        <button onClick={() => move(1)} aria-label="Next entry">
          →
        </button>
      </div>
      <article aria-live="polite">
        <small>
          {e.address && e.address !== e.title && e.address + ' · '}
          {e.district} · {Math.round(e.point.x)}, {Math.round(e.point.y)}
        </small>
        <h2>{e.title}</h2>
        <strong>
          {e.type} · Since {e.since}
        </strong>
        <p>{e.story}</p>
        <div className="sr-hours">{e.hours}</div>
        {e.people.map((p) => (
          <div key={p}>{p}</div>
        ))}
      </article>
      {e.links.map(({ label, entry }, i) => (
        <button key={i} className="sr-link" onClick={() => select(entry)}>
          <span>{label}</span>
          <b>{entry.title} ↗</b>
        </button>
      ))}
      <footer>Click a place or vehicle to inspect it. Hours reflect life before the evacuation.</footer>
    </KeyboardDialog>
  )
}
