import { useState } from 'react'
import { CornerDownRight, GitBranch, Plus, RotateCcw } from 'lucide-react'
import { pilotName } from '../pilotName'
import { presentOn } from '../visitors'
import { Field, Order, Pick, type Tools } from './controls'
import { dayMissions, isRescue, party, passenger, type Story } from './schema'
import { names, move } from './library'
import { defaults, destination, rules, sources, starts, unreachable, wording,
  type Conversation, type Line, type Trigger } from './conversations'
import { variableFor } from './script'

const speakers: Record<string, string> = { jason: pilotName, ...names }
const who = (line: Line) => speakers[line.speaker].split(' ')[0]
const newLine = (speaker: string, text = ''): Line => ({
  id: 'l' + crypto.randomUUID(), speaker, text, rule: 'auto', to: 'next',
})
export function NewConversation({ tools, day = 1, person }: { tools: Tools; day?: number; person?: string }) {
  const add = () => {
    const id = 'talk-' + crypto.randomUUID()
    tools.edit(b => {
      const conversations = b.conversations ??= {}
      conversations[id] = {
        title: '', start: person ? { day, when: 'near', person } : { day, when: 'morning' },
        lines: [newLine(person ?? 'kit')],
      }
    })
    tools.go('dialogue', id)
  }
  return <button className="bw-add bw-new-talk" onClick={add}><Plus size={15} /> New conversation</button>
}

export function LinkedText({ tools, source, label }: { tools: Tools; source: string; label: string }) {
  const [group, key] = source.split('.')
  const variable = variableFor(source)
  return <>
    <Field label={label} rows={2} limit={360} value={tools.book.dialogue![group][key]}
      set={value => tools.edit(b => { b.dialogue![group][key] = value })} />
    {variable && <small>Use {'{' + variable + '}'} for the {variable === 'pilot' ? 'pilot’s name' :
      variable === 'price' ? 'aircraft price' : variable === 'days' ? 'summer length' :
        variable === 'patient' ? 'patient’s name' : variable === 'span' ? 'span number' : 'destination'}.</small>}
  </>
}

function jobsOn(book: Story, day?: number) {
  if (day !== undefined && !book.days[day-1]) return {}
  return Object.fromEntries((day ? dayMissions(book.days[day-1]) : Object.keys(book.missions))
    .map(id => [id, book.missions[id].title]))
}

type Change = (update: (c: Conversation) => void) => void

function Setup({ book, talk, change }: { book: Story; talk: Conversation; change: Change }) {
  const start = talk.start!
  const { day, when } = start
  const days = Object.fromEntries(book.days.map((d,i) => [i+1, 'Day ' + (i+1) + ' · ' + d.title]))
  const options = (n: number, trigger: Trigger['when']) => {
    const jobs = jobsOn(book, n)
    if (trigger === 'accepted' || trigger === 'paid') return jobs
    const riders = Object.keys(jobs).flatMap(id => {
      const m = book.missions[id]
      return passenger(m) || isRescue(m.type) ? party(m) : []
    })
    return Object.fromEntries(Object.entries(names).filter(([id]) =>
      presentOn(id, n) && (trigger !== 'rider' || riders.includes(id))))
  }
  function set(n: number, trigger: Trigger['when']) {
    const next: Trigger = { day: n, when: trigger }
    const available = options(n, trigger)
    if (trigger === 'near' || trigger === 'rider')
      next.person = start.person && available[start.person] ? start.person :
        available[talk.lines[0].speaker] ? talk.lines[0].speaker : Object.keys(available)[0]
    if (trigger === 'accepted' || trigger === 'paid')
      next.mission = start.mission && available[start.mission] ? start.mission : Object.keys(available)[0]
    change(c => { c.start = next })
  }
  const choices = options(day, when)
  return <>
    <Field label="Conversation title" placeholder="Name this conversation" style="bw-title" limit={80}
      value={talk.title ?? ''} set={v => change(c => { c.title = v })} />
    <div className="bw-pair">
      <Pick label="Conversation day" value={String(day)} options={days} set={v => set(Number(v), when)} />
      <Pick label="Start conversation" value={when} options={starts} set={v => set(day, v as Trigger['when'])} />
    </div>
    {(when === 'paid' || when === 'accepted') && <Pick label="Trigger mission"
      options={choices} value={start.mission ?? ''} empty={!choices[start.mission ?? ''] ? 'Choose a booking on this day' : undefined}
      set={v => change(c => { c.start!.mission = v })} />}
    {(when === 'near' || when === 'rider') && <Pick label={when === 'near' ? 'Meet in person' : 'Passenger'}
      options={choices} value={start.person ?? ''} empty={!choices[start.person ?? ''] ? 'Choose someone available on this day' : undefined}
      set={v => change(c => { c.start!.person = v })} />}
    <p className="bw-hint">Plays once when the channel is clear.{when === 'near' ? ' Walking away ends the exchange.' :
      when === 'rider' ? ' The pilot and passenger must be in the same vehicle.' :
      when === 'afternoon' ? ' Afternoon begins after the first payment.' : when === 'evening' ? ' Evening starts at dusk.' : ''}</p>
  </>
}

type Props = { id: string; talk: Conversation; number?: number }
export function ConversationEditor({ id, talk, tools, day, number }: Props & { tools: Tools; day?: number }) {
  const { book, edit, go } = tools
  const change: Change = update => edit(b => {
    const talks = b.conversations ??= {}
    update(talks[id] ??= structuredClone(defaults[id]))
  })
  const { lines, start } = talk
  const add = () => change(c => {
    c.lines.push(newLine(lines.at(-1)!.speaker === 'jason' ? lines[0].speaker : 'jason'))
  })
  const remove = () => {
    if (!confirm(start ? 'Remove this conversation from the summer?' :
        'Restore the original speakers, lines and branches? Shared wording will stay as edited.')) return
    edit(b => {
      delete b.conversations![id]
      if (!Object.keys(b.conversations!).length) delete b.conversations
    })
    if (start) go('days', String(start.day))
  }
  const jobs = jobsOn(book, start?.day ?? day)
  const missed = unreachable(lines)
  return <section className="bw-conversation">
    {start && <Setup book={book} talk={talk} change={change} />}
    <div className="bw-heading">
      <h2><GitBranch size={17} /> Conversation {number} <small>{lines.length} {lines.length === 1 ? 'line' : 'lines'}</small></h2>
      {!start && book.conversations?.[id] && <button className="bw-link" onClick={remove}><RotateCcw size={13}/> Restore flow</button>}
    </div>
    {lines.map((line, i) => {
      const label = 'Line ' + (i+1)
      const patch = (values: Partial<Line>) => change(c => Object.assign(c.lines[i], values))
      const targets = Object.fromEntries(lines.slice(i+1).map((l, j) => [
        l.id, (i+j+2) + ' · ' + who(l) + ' · ' + wording(id,l,book.dialogue!).slice(0,32),
      ]))
      const route = (name: string, key: 'to' | 'otherwise') => <Pick label={name + ' · ' + label}
        value={line[key] ?? 'end'} options={{next: i+1 === lines.length ? 'Next line (end)' : 'Next line', end:'End conversation', ...targets}}
        empty={line[key] && !['next','end'].includes(line[key]) && !targets[line[key]] ? 'Choose a later line' : undefined}
        set={v => patch({ [key]: v })} />
      const reply = line.rule === 'reply'
      const mission = line.rule === 'paid' || line.rule === 'accepted'
      const linked = sources(id, line)
      return <article className="bw-speech" key={line.id} data-pilot={line.speaker === 'jason'}>
        <div className="bw-heading">
          <span className="bw-cap">{label}</span>
          <Pick label={'Speaker · ' + label} compact options={speakers} value={line.speaker} set={speaker => patch({speaker})}/>
          <Order name={'line ' + (i+1)} index={i} total={lines.length}
            move={by => change(c => move(c.lines, i, by))}
            remove={lines.length > 1 ? () => change(c => {
              c.lines.splice(i,1)
              for (const other of c.lines) {
                if (other.to === line.id) other.to = 'end'
                if (other.otherwise === line.id) other.otherwise = 'end'
              }
            }) : undefined} />
        </div>
        {linked.length ? linked.map((source, j) => <LinkedText tools={tools} key={source} source={source}
          label={who(line) + ' · ' + label + (linked.length > 1 ? ' · Part ' + (j+1) : '')}/>) :
          <Field rows={2} limit={360} label={who(line) + ' · ' + label}
            placeholder="Write the spoken words…" value={line.text ?? ''} set={text => patch({ text })}/>}
        <div className="bw-route-fields">
          <Pick label={'After ' + label.toLowerCase()} value={line.rule}
            options={mission || Object.keys(jobs).length ? rules : {auto: rules.auto, reply: rules.reply}}
            set={v => patch({rule: v as Line['rule'], otherwise: v === 'auto' ? undefined : line.otherwise ?? 'end',
              mission: v === 'accepted' || v === 'paid' ? line.mission ?? Object.keys(jobs)[0] : undefined})} />
          {mission && <Pick label={'Check mission · ' + label} value={line.mission ?? ''} options={jobs}
            empty={!jobs[line.mission ?? ''] ? 'Choose a mission' : undefined} set={mission => patch({mission})} />}
          {route(reply ? 'If the pilot replies' : mission ? 'If yes' : 'Go to', 'to')}
          {line.rule !== 'auto' && route(reply ? 'If silent' : 'If no', 'otherwise')}
        </div>
        {missed.includes(i+1) && <p className="bw-hint">No path reaches this line. Link it from an earlier line to hear it.</p>}
      </article>
    })}
    <div className="bw-foot">
      <button className="bw-add" onClick={add}><Plus size={15} /> Add line</button>
      {start && <button className="bw-link" onClick={remove}>Remove conversation</button>}
    </div>
  </section>
}

export function ReadThrough({ book, id, talk, number }: Props & { book: Story }) {
  const [path, set] = useState<number[]>([0])
  const { lines } = talk
  const index = path.at(-1)!
  const line = lines[index]
  const pick = (yes: boolean) => set([...path, destination(lines,index,yes)])
  return <section className="bw-play-path">
    <div className="bw-heading">
      <h2>Try a path{number && ' · ' + number}</h2>
      <button className="bw-link" onClick={() => set([0])}><RotateCcw size={14}/> Restart</button>
    </div>
    {path.map(i => i >= 0 && <p key={i} className="bw-reading"><b>{who(lines[i])} · Line {i+1}</b>
      {wording(id,lines[i],book.dialogue!).replace('{pilot}',pilotName) || '…'}</p>)}
    {line && line.mission && <p className="bw-hint">{book.missions[line.mission]?.title} · {rules[line.rule]}</p>}
    {line ? <div className="bw-links">
      <button className="bw-primary" onClick={() => pick(true)}><CornerDownRight size={14}/>
        {line.rule === 'reply' ? 'Reply' : line.rule === 'auto' ? 'Continue' : 'Yes'}</button>
      {line.rule !== 'auto' && <button className="bw-link" onClick={() => pick(false)}>
        {line.rule === 'reply' ? 'Stay silent' : 'No'}</button>}
    </div> : <p className="bw-hint">End of conversation</p>}
  </section>
}
