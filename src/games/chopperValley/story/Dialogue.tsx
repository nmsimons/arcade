import { MessageCircle } from 'lucide-react'
import { LinkTo, type Tools } from './controls'
import { dayIDs, names } from './library'
import { conversationsOn, newTalks, relatedCue, sceneDate, scenesOn, script } from './script'
import { ConversationEditor, LinkedText, ReadThrough } from './Conversation'
import { sources } from './conversations'
import type { Story } from './schema'


export function RelatedScenes({ book, day, mission, person }: { book: Story; day?: number; mission?: string; person?: string }) {
  if (!book.dialogue) return null
  const dates = mission ? dayIDs(book, mission) : []
  const scenes = day ? scenesOn(day) : person ? script.filter(s =>
    s.lines.some(l => l.who.split(' · ')[0] === names[person].split(' ')[0]) ||
    conversationsOn(book,s.id).some(({talk}) => talk.lines.some(l => l.speaker === person))) : [...new Set(dates.flatMap(scenesOn))]
  const added = newTalks(book).filter(({start, lines}) => day ? day === start.day :
    person ? start.person === person || lines.some(l => l.speaker === person) : dates.includes(start.day))
  if (!scenes.length && !added.length) return null
  return <div className="bw-related">
    <div className="bw-cap"><MessageCircle size={14} /> {person ? 'Dialogue' : 'Dialogue on this day'}</div>
    <div className="bw-links">{[...added, ...scenes].map(s =>
      <LinkTo section="dialogue" id={s.id} key={s.id}>{s.title}</LinkTo>)}</div>
  </div>
}

function contents(book: Story, page: string) {
  const scene = script.find(s => s.id === page)
  const talks = conversationsOn(book,page)
  const used = new Set(talks.flatMap(({id,talk}) => talk.lines.flatMap(line => sources(id,line))))
  const other = (scene?.lines ?? []).flatMap(({who,group,key},i) => {
    const source = group + '.' + key
    return used.has(source) ? [] : [{source, who, group, key, n: i+1}]
  })
  return { scene, talks, other }
}

export function Dialogue(tools: Tools) {
  const { book, selected } = tools
  const { scene, talks, other } = contents(book,selected.id)
  return <>
    {scene && <>
      <h1>{scene.title}</h1>
      <p className="bw-occupation">{sceneDate(scene)} · {scene.mission}</p>
      {!!talks.length && <p className="bw-hint">Choose who speaks and what happens after each line. The game still starts each conversation at its original cue.</p>}
    </>}
    {talks.map(({id, talk},i) => <ConversationEditor number={talks.length > 1 ? i+1 : undefined} key={id} id={id} talk={talk} tools={tools}
      day={scene ? parseInt(scene.day) : undefined} />)}
    {!!other.length && !!talks.length && <h2>Other game lines</h2>}
    {other.map(({who,source,n}) => {
      const owner = relatedCue.get(source)
      return <div className="bw-speech" key={source + n} data-pilot={who === 'Jason'}>
        <LinkedText tools={tools} source={source} label={who + ' · Line ' + n}/>
        {owner && owner !== selected.id && <LinkTo section="dialogue" id={owner}>Edit speakers and branches</LinkTo>}
      </div>
    })}
  </>
}

export function DialoguePreview({ book, selected }: Pick<Tools, 'book' | 'selected'>) {
  const { scene, talks, other } = contents(book, selected.id)
  const dates = scene ? book.days.flatMap((_,i) => scenesOn(i+1).includes(scene) ? [i+1] : []) :
    [talks[0].talk.start!.day]
  return <aside className="bw-reader">
    {talks.map(({id,talk},i) => <ReadThrough number={talks.length > 1 ? i+1 : undefined} key={id + JSON.stringify(talk.lines)} book={book} id={id} talk={talk} />)}
    <h2>In the game</h2>
    <p className="bw-hint">{talks.length ? 'Reply uses the pilot’s usual button. Waiting takes the silent path. Speakers and choices are independent.' :
      'These lines are used by game events, letters or directions. Their speakers are fixed.'}</p>
    {dates.map(n => <div className="bw-related" key={n}>
      <LinkTo section="days" id={String(n)}>Day {n} · {book.days[n-1].title}</LinkTo>
      <div className="bw-links">{book.days[n-1].jobs.map(id =>
        <LinkTo section="missions" key={id} id={id}>{book.missions[id].title}</LinkTo>)}</div>
    </div>)}
    {other.length > 0 && <h3>Read through</h3>}
    {other.map(({who, group, key,n}) => <p key={n} className="bw-reading">
      <b>{who}</b> {book.dialogue![group][key]}</p>)}
    {scene && <a href="/dev/chopper-valley/teleplay/" className="bw-link" target="_blank" rel="noreferrer">Open the full teleplay ↗</a>}
  </aside>
}
