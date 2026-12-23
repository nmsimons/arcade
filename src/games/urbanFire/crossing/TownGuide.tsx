import { useLayoutEffect, useRef } from 'react'
import { MenuGuide } from '../../dialogs/MenuGuide'
import { focusDialogButton } from '../../hardVacuum/dialogNavigation'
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
  const body = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const pane = body.current!
    // A followed link may disappear or lead to a different section.
    const current = pane.parentElement!.querySelector<HTMLButtonElement>('nav [aria-pressed="true"]')!
    current.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (document.activeElement?.closest('.sr-guide nav')) focusDialogButton(current)
    else if (pane.contains(document.activeElement) || document.activeElement === document.body)
      focusDialogButton(pane.parentElement!.querySelector<HTMLButtonElement>('.sr-pager button:last-child')!)
    pane.scrollTop = 0
  }, [e])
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
        <button data-initial-focus onClick={() => move(1)} aria-label="Next entry">
          →
        </button>
      </div>
      <div ref={body} className="sr-reading" data-controller-scroll>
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
        <footer>Hours reflect life before the evacuation.</footer>
      </div>
      <MenuGuide
        scroll
        bumpers={['Entry', move]}
        y={[
          'Section',
          () => {
            const next = groups[(groups.indexOf(e.group) + 1) % groups.length]
            select(entries.find((entry) => entry.group === next)!)
          },
        ]}
      />
    </KeyboardDialog>
  )
}
