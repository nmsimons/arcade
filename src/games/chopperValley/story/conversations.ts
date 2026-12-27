import { cues, isOriginal, type Original } from './cues.ts'
import { dayMissions, isRescue, party, passenger, type Story, type Problem } from './schema.ts'
import { presentOn } from '../visitors.ts'

export const starts = {
  morning: 'Morning radio', afternoon: 'Afternoon radio', evening: 'Evening radio',
  check: 'After check-in', accepted: 'Mission accepted', paid: 'Mission completed',
  near: 'Walk up to someone', rider: 'Passenger aboard',
}
export const rules = {
  auto: 'Continue automatically', reply: 'Wait for a reply',
  accepted: 'Mission accepted?', paid: 'Mission completed?',
}
export type Trigger = { day: number; when: keyof typeof starts; person?: string; mission?: string }
export type Line = {
  id: string
  speaker: string
  // Built-in turns reference the same words as the teleplay. A new
  // turn belongs to this conversation alone.
  source?: number
  text?: string
  rule: keyof typeof rules
  mission?: string
  to: string
  otherwise?: string
}
export type Conversation = { title?: string; start?: Trigger; lines: Line[] }
export type Conversations = Record<string, Conversation>

export function originalConversation(id: Original): Conversation {
  const turns = cues[id]
  return { lines: turns.map(({ speaker }, i) => {
    const reply = turns[i + 1]?.speaker === 'jason'
    return { id: 's' + i, speaker, source: i, to: 'next', rule: reply ? 'reply' : 'auto',
      ...(reply && { otherwise: 'end' }) }
  }) }
}
export const defaults: Conversations = Object.fromEntries(
  (Object.keys(cues) as Original[]).map(id => [id, originalConversation(id)]),
)

export function sources(id: string, line: Line): string[] {
  return isOriginal(id) && line.source !== undefined ? cues[id][line.source].keys : []
}
export function wording(id: string, line: Line, dialogue: NonNullable<Story['dialogue']>) {
  return line.text ?? sources(id, line).map(key => {
    const [group, name] = key.split('.')
    return dialogue[group][name]
  }).join(' ')
}

// Both the reader and the game use the same forward-only routing.
// Explicit links keep pointing to the same turn after a line is inserted.
export function destination(lines: Line[], index: number, positive: boolean) {
  const line = lines[index]
  const target = positive || line.rule === 'auto' ? line.to : line.otherwise
  const next = target === 'next' ? index + 1 : lines.findIndex(l => l.id === target)
  return next > index && next < lines.length ? next : -1
}

export function unreachable(lines: Line[]) {
  const reached = new Set([0])
  lines.forEach((_, i) => {
    if (!reached.has(i)) return
    reached.add(destination(lines, i, true))
    reached.add(destination(lines, i, false))
  })
  return lines.flatMap((_, i) => reached.has(i) ? [] : [i + 1])
}

export function conversationIssues(book: Story): Problem[] {
  const result: Problem[] = []
  const list = book.conversations
  if (list === undefined) return result
  if (!list || typeof list !== 'object' || Array.isArray(list) || !book.edition)
    return [{section:'days', id:'1', message:'Check the summer conversations.'}]
  const text = (s: unknown, max: number) => typeof s === 'string' && s.trim() && s.length <= max && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(s)
  for (const [id, talk] of Object.entries(list)) {
    const fail = (message: string) => result.push({section:'dialogue', id, message})
    if (!talk || !Array.isArray(talk.lines) || !talk.lines.length) {
      fail('Keep at least one line in this conversation.')
      continue
    }
    const start = talk.start
    if (!isOriginal(id)) {
      if (!/^talk-[a-z0-9-]{1,64}$/.test(id) || !text(talk.title, 80)) fail('Give the conversation a title.')
      if (!start || !Number.isInteger(start.day) || !book.days[start.day-1] || !Object.hasOwn(starts, start.when)) {
        fail('Choose a summer day and a time to start.')
        continue
      }
      const jobs = dayMissions(book.days[start.day-1])
      if (start.when === 'near' || start.when === 'rider') {
        if (!start.person || !Object.hasOwn(book.cast, start.person) || !presentOn(start.person, start.day))
          fail('Choose someone in the valley on this day.')
        else if (start.when === 'rider' && !jobs.some(key => {
          const job = book.missions[key]
          return job && (passenger(job) || isRescue(job.type)) && party(job).includes(start.person!)
        })) fail('Choose an available passenger or change the conversation day.')
      } else if (start.when === 'paid' || start.when === 'accepted') {
        if (!start.mission || !jobs.includes(start.mission)) fail('Choose a mission on this day for the conversation.')
      }
    } else if (start !== undefined) fail('The original conversation keeps its game cue.')
    const ids = new Set<string>()
    for (const [i, line] of talk.lines.entries()) {
      const prefix = 'Line ' + (i+1) + ' · '
      if (!line || typeof line.id !== 'string' || !/^[ls][0-9a-z-]{1,64}$/.test(line.id) || ids.has(line.id)) {
        fail(prefix + 'Check the line identifier.')
        continue
      }
      ids.add(line.id)
      if (line.speaker !== 'jason' && (typeof line.speaker !== 'string' || !Object.hasOwn(book.cast,line.speaker)))
        fail(prefix + 'Choose a speaker.')
      if (line.source === undefined) {
        if (!text(line.text, 360) || /[{}]/.test((line.text ?? '').replace('{pilot}', '')))
          fail(prefix + 'Write one line, up to 360 characters. Only {pilot} can use braces.')
      } else if (!isOriginal(id) || !Number.isInteger(line.source) || !cues[id][line.source] || line.text !== undefined)
        fail(prefix + 'Check the linked game line.')
      if (!Object.hasOwn(rules,line.rule)) fail(prefix + 'Choose a branching rule.')
      if ((line.rule === 'accepted' || line.rule === 'paid') &&
          (!line.mission || !Object.hasOwn(book.missions,line.mission) ||
            start && !dayMissions(book.days[start.day-1]).includes(line.mission)))
        fail(prefix + 'Choose a mission for this branch.')
      for (const target of line.rule === 'auto' ? [line.to] : [line.to, line.otherwise])
        if (target !== 'next' && target !== 'end' && !talk.lines.some((l,j) => j > i && l?.id === target))
          fail(prefix + 'Choose a later line or end the conversation.')
    }
  }
  return result
}
