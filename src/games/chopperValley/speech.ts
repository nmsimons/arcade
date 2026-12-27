import { cadence, type Phrase } from './cadence.ts'
import { cast } from './cast.ts'
import type { Flight } from './flight.ts'
import { hasVoice, voiceOf } from './voiceCast.ts'
import { pilotName } from './pilotName.ts'

// Everyone who speaks in text is shown as 'Name · What they say'. Give each
// of those lines a voice, in time with its words.
export type Spoken = { id: string; words: string; radio: boolean; duration: number; phrases: Phrase[] }
// Rows keep changing as the flight goes on. A notice is said once.
export type Shown = { slot: string; text: string; row?: boolean; call?: boolean; until?: number }

const click = .13

// The numbers and key hints after the words are for reading, not saying.
export function spokenWords(text: string) {
  const [name, first, ...rest] = text.split('\n')[0].split(' · ')
  if (!first || !/^[A-Z][a-z]+$/.test(name)) return
  return { name, words: [first, ...rest.filter(part => /[.!?…]$/.test(part))].join(' ') }
}

// Receipts and place names also use a middle dot. Only a named speaker
// gets a subtitle. Keep navigation, numbers and controls in the HUD.
export function dialogueCaption(text: string) {
  const line = spokenWords(text)
  return !!line && (line.name === 'Dispatch' || hasVoice(line.name.toLowerCase()))
}

// Someone on the radio while the job board is open.
export function radioCall(name: string, words: string): Spoken {
  const id = name.toLowerCase()
  const { duration, phrases } = cadence(words, Infinity, voiceOf(id).pace)
  return { id, words, radio: true, duration: click + duration, phrases: phrases.map(p => ({ ...p, at: p.at + click })) }
}

const firstName = (name: string) => name.split(' ')[0]

function whereabouts(f: Flight, name: string) {
  if (name === pilotName) return { id: 'jason', radio: false }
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
      const { duration, phrases } = cadence(spoken.words, t.until === undefined ? Infinity : t.until - now - lead - .3, voiceOf(who.id).pace)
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
