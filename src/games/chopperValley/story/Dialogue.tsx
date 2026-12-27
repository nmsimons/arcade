import { MessageCircle } from 'lucide-react'
import { Field, LinkTo, type Tools } from './controls'
import { dayIDs, names } from './library'
import { sceneDate, scenesOn, script, variableFor } from './script'
import type { Story } from './schema'

export function RelatedScenes({ book, day, mission, person }: { book: Story; day?: number; mission?: string; person?: string }) {
  if (!book.dialogue) return null
  const dates = mission ? dayIDs(book, mission) : []
  const scenes = day ? scenesOn(day) : person ? script.filter(s =>
    s.lines.some(l => l.who.split(' · ')[0] === names[person].split(' ')[0])) : [...new Set(dates.flatMap(scenesOn))]
  if (!scenes.length) return null
  return <div className="bw-related">
    <div className="bw-cap"><MessageCircle size={14} /> {person ? 'Dialogue' : 'Dialogue on this day'}</div>
    <div className="bw-links">{scenes.map(s =>
      <LinkTo section="dialogue" id={s.id} key={s.id}>{s.title}</LinkTo>)}</div>
  </div>
}

export function Dialogue({ book, selected, edit }: Tools) {
  const scene = script.find(s => s.id === selected.id)!
  return <>
    <h1>{scene.title}</h1>
    <p className="bw-occupation">{sceneDate(scene)} · {scene.mission}</p>
    {scene.lines.map(({ who, group, key }, i) => {
      const id = group + '.' + key
      const variable = variableFor(id)
      return <div className="bw-speech" key={id + i} data-pilot={who === 'Jason'}>
        <Field label={who + ' · Line ' + (i + 1)} rows={2} limit={360}
          value={book.dialogue![group][key]}
          set={value => edit(b => { b.dialogue![group][key] = value })} />
        {variable && <small>Use {'{' + variable + '}'} for the {variable === 'pilot' ? 'pilot’s name' :
          variable === 'price' ? 'aircraft price' : variable === 'days' ? 'summer length' :
          variable === 'patient' ? 'patient’s name' : variable === 'span' ? 'span number' : 'destination'}.</small>}
      </div>
    })}
  </>
}

export function DialoguePreview({ book, selected }: Pick<Tools, 'book' | 'selected'>) {
  const scene = script.find(s => s.id === selected.id)!
  const dates = book.days.flatMap((_,i) => scenesOn(i+1).includes(scene) ? [i+1] : [])
  return <aside className="bw-reader">
    <h2>In the game</h2>
    <p className="bw-hint">Save updates these lines wherever they are spoken. The game decides when they play, based on the route and the pilot’s choices.</p>
    {dates.map(n => <div className="bw-related" key={n}>
      <LinkTo section="days" id={String(n)}>Day {n} · {book.days[n-1].title}</LinkTo>
      <div className="bw-links">{book.days[n-1].jobs.map(id =>
        <LinkTo section="missions" key={id} id={id}>{book.missions[id].title}</LinkTo>)}</div>
    </div>)}
    <h3>Read through</h3>
    {scene.lines.map(({who, group, key}, i) => <p key={i} className="bw-reading">
      <b>{who}</b> {book.dialogue![group][key]}</p>)}
    <a href="/dev/chopper-valley/teleplay/" className="bw-link" target="_blank" rel="noreferrer">Open the full teleplay ↗</a>
  </aside>
}
