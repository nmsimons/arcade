import { cast } from './cast.ts'
import type { Flight } from './flight.ts'

// Everyone who speaks in text is shown as 'Name · What they say'. Give each
// of those lines a voice, in time with its words.
export type Spoken = { id: string; words: string; radio: boolean; duration: number; phrases: Phrase[] }
export type Phrase = { at: number; length: number; syllables: number; rise: number }
// Rows keep changing as the flight goes on. A notice is said once.
export type Shown = { slot: string; text: string; row?: boolean; call?: boolean; until?: number }

const click = .13

export function syllables(word: string) {
  const digits = word.replace(/\D/g, '')
  if (digits) return Math.min(5, digits.replace(/0+$/, '').length + 1)
  const sounds = word.toLowerCase().replace(/[^a-z]/g, '').replace(/(?<=[a-z]{2})(?<![^aeiou]l)e$|(?<=[^td])ed$/, '').match(/[aeiouy]+/g)
  return Math.max(1, sounds?.length ?? 0)
}

// Break at punctuation, and take a breath in anything too long to say at once.
export function phrasing(words: string, limit = Infinity) {
  const phrases: Phrase[] = []
  let at = 0
  const add = (count: number, mark: string) => {
    if (!count) return
    const length = .07 + count * .168
    const rise = mark === '?' ? .27 : mark === '!' ? .04 : mark === ',' ? .07 : mark ? -.2 : .02
    phrases.push({ at, length, syllables: count, rise })
    at += length + (mark === ',' ? .13 : mark ? .27 : .03)
  }
  let count = 0
  for (const word of words.replace(/(\d)[.,](?=\d)/g, '$1').split(/\s+/)) {
    if (!/[a-z\d]/i.test(word)) continue
    const mark = /[.,!?…;:](?=[”’]?$)/.exec(word)?.[0] ?? ''
    count += syllables(word)
    if (mark || count >= 9) {
      add(count, mark === ';' || mark === ':' ? ',' : mark)
      count = 0
    }
  }
  add(count, '.')
  const last = phrases.at(-1)
  const duration = last ? last.at + last.length : 0
  // Talk a little faster rather than run past the text.
  const pace = Math.max(.62, Math.min(1, limit / duration))
  return { duration: duration * pace, phrases: phrases.map(p => ({ ...p, at: p.at * pace, length: p.length * pace })) }
}

// The numbers and key hints after the words are for reading, not saying.
export function spokenWords(text: string) {
  const [name, first, ...rest] = text.split('\n')[0].split(' · ')
  if (!first || !/^[A-Z][a-z]+$/.test(name)) return
  return { name, words: [first, ...rest.filter(part => /[.!?…]$/.test(part))].join(' ') }
}

// Someone on the radio while the job board is open.
export function radioCall(name: string, words: string): Spoken {
  const { duration, phrases } = phrasing(words)
  return { id: name.toLowerCase(), words, radio: true, duration: click + duration, phrases: phrases.map(p => ({ ...p, at: p.at + click })) }
}

const firstName = (name: string) => name.split(' ')[0]

function whereabouts(f: Flight, name: string) {
  const rider = f.riders.find(r => firstName(r.person.profile.name) === name)
  const person = rider?.person ?? f.staff.find(a => firstName(a.profile.name) === name)
  const known = person?.profile.id ?? (name.toLowerCase() in cast || name === 'Dispatch' ? name.toLowerCase() : undefined)
  const { pilot: p } = f
  const aboard = rider?.mode === 'riding' && (p.mode === 'seated' || p.mode === 'driving')
  const radio = !aboard && (!person || Math.hypot(person.x - p.x, person.y - p.y) > 22)
  return known && { id: known, radio }
}

export function speech() {
  let line: { slot: string; name: string; words: string; text: string; until: number; radio: boolean } | undefined
  let clock = 0
  const said = new Map<string, number>()
  return (f: Flight, texts: Shown[]) => {
    const now = f.time
    if (now < clock) { line = undefined; said.clear() }
    clock = now
    const talking = line && now < line.until ? line : undefined
    // Notices first. A passenger waits for those before going on.
    const notice = texts.find(t => !t.row && !t.call && spokenWords(t.text))
    let next: Spoken | undefined
    let cut = !!talking && !texts.some(t => t.slot === talking.slot && t.text)
    const shown = texts.map(t => {
      const spoken = t.call ? spokenWords(t.text) ?? { name: 'Kit', words: t.text } : spokenWords(t.text)
      const same = !!talking && spoken?.name === talking.name && spoken.words === talking.words
      if (same) return t.text
      if (talking && !cut && t.row && t.slot === talking.slot && !(notice && notice !== t)) {
        // Let a passenger finish before saying the next thing. Directions on
        // the radio, and anything that isn't speech, can't wait.
        if (!talking.radio && spoken?.name === talking.name) return talking.text
        cut = true
      }
      if (!spoken || next) return t.text
      if (talking && !cut && (t !== notice || (talking.slot === t.slot && t.row))) return t.text
      if (notice && t !== notice) return t.text
      const who = whereabouts(f, spoken.name) ?? (t.call ? { id: spoken.name.toLowerCase(), radio: true } : undefined)
      if (!who) return t.text
      // A new notice is always news, even with the same words.
      const key = spoken.name + spoken.words + (t.row || t.call ? '' : t.until ?? '')
      const last = said.get(key)
      if (last !== undefined && (t.call || now - last < 20)) return t.text
      const radio = t.call || who.radio
      // A call follows the two tones of the pager.
      const lead = (t.call ? .5 : 0) + (radio ? click : 0)
      const { duration, phrases } = phrasing(spoken.words, t.until === undefined ? Infinity : t.until - now - lead - .3)
      if (!phrases.length) return t.text
      next = { id: who.id, words: spoken.words, radio, duration: lead + duration,
        phrases: phrases.map(p => ({ ...p, at: p.at + lead })) }
      said.set(key, now)
      line = { slot: t.slot, name: spoken.name, words: spoken.words, text: t.text, until: now + next.duration + .35, radio }
      return t.text
    })
    if (next) cut = !!talking
    else if (cut) line = undefined
    return { shown, next, cut }
  }
}
