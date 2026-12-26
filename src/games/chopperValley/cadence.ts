// How a line would be said, without any of its sounds: when each syllable
// falls, how long it lasts and how hard it lands.
export type Beat = { at: number; length: number; stress: number; joined: boolean }
export type Phrase = { at: number; length: number; rise: number; beats: Beat[] }

export function syllables(word: string) {
  const digits = word.replace(/\D/g, '')
  if (digits) return Math.min(5, digits.replace(/0+$/, '').length + 1)
  const plain = word.toLowerCase().replace(/’s$/, '').replace(/[^a-z]/g, '')
  if (plain === 'aisle') return 1
  // Silent endings: home, takes, slowed. Not little, boxes or wanted.
  const sounds = plain.replace(/(?<=[a-z]{2})(?<![^aeiou]l)e$|(?<=[a-z][^aeiousxzcghl])es$|(?<=[aeiou]l)es$|(?<=[^td])ed$/, '').match(/[aeiouy]+/g)
  // Two vowels that are said apart: fly-ing, ra-di-o.
  const apart = /[aeiouy]ing/.test(plain) || /[^tcsg]i[ao](?!n|us)|^lucia/.test(plain)
  return Math.max(1, (sounds?.length ?? 0) + Number(apart))
}

// Small words nobody leans on.
const light = new Set(('a an the to of and or but for in on at by as if is it its it’s i i’m i’ll i’ve me my we we’re us our you your you’re you’ll he she her him his they them ' +
  'that’s this was were be been am are do did can could would will with from up so than then there there’s some just have has had he’s she’s let’s not').split(' '))

// Most words lean on their first syllable. These don't: along, before, today,
// and the ones no rule would catch.
const prefixed = /^(a(?![eiou])[a-z]*[aeiou]|be|to(?=[dmn])|re|de|ex|com|con|en|un)/
const late = /^(anita|another|together|tomorrow|already|remember|record|reserve|return|deliver|along|allow|expect|collect|connect|control|support|suppl(ied|ies|y)|surprise|hotel|guitar|canoe|canary|engag|explor|descend|import|discover|inspect|invite|isolat|himself|herself|itself|yourself|myself|rappel|ravine|secur|without|until|inside|outside|toward|patrol|police|arriv|appear|disappear|afternoon|overnight|disagree|understood|understand|upstairs|unlimited|unable|unreadable|lucia|binocular)/
const lateLast = /^(afternoon|overnight|disagree|disappear|understand|understood)/
const early = /^(ada|alpha|also|anchor|any|apron|area|arrow|concert|extra|engine|depot|read|reckon|relay|registered|recogni|deck)/

function emphasis(word: string, count: number, i: number) {
  const plain = word.toLowerCase().replace(/[^a-z’]/g, '')
  if (light.has(plain)) return count > 1 && !i ? .35 : .1
  if (count === 1) return 1
  const main = early.test(plain) ? 0 : late.test(plain) ? count === 3 && lateLast.test(plain) ? 2 : 1
    : count === 2 && prefixed.test(plain) && !/(er|y|le|ic|ing|ed)$/.test(plain) ? 1
    : /([ts]ion|ic|ical|ity)$/.test(plain) ? Math.max(0, count - (/(ical|ity)$/.test(plain) ? 3 : 2)) : 0
  return i === main ? 1 : Math.abs(i - main) === 2 ? .5 : .12
}

// A quick talker has a pace above 1. The limit is how long the words are up.
export function cadence(words: string, limit = Infinity, talker = 1) {
  const phrases: Phrase[] = []
  let at = 0, said: { stress: number; length: number; joined: boolean }[] = []
  function close(mark: string) {
    if (!said.length) return
    // The last word that matters carries the point of the sentence.
    let key = said.length - 1
    while (key >= 0 && said[key].stress < 1) key--
    if (key < 0) key = said.length - 1
    said[key].stress = Math.max(said[key].stress, mark === '!' ? 1.5 : 1.3)
    said[key].length *= 1.18
    said[said.length - 1].length *= mark === ',' ? 1.2 : 1.38
    const beats: Beat[] = []
    let t = 0
    for (const s of said) { beats.push({ at: t, ...s }); t += s.length }
    phrases.push({ at, length: t, beats, rise: mark === '?' ? .3 : mark === ',' ? .09 : mark === '!' ? -.08 : -.2 })
    at += t + (mark === ',' ? .14 : .3)
    said = []
  }
  for (const word of words.replace(/(\d)[.,](?=\d)/g, '$1').split(/\s+/)) {
    if (!/[a-z\d]/i.test(word)) continue
    const mark = /[.,!?…;:](?=[”’]?$)/.exec(word)?.[0] ?? ''
    const count = syllables(word), letters = word.replace(/[^a-z]/gi, '').length || count * 3
    const long = /ee|oo|ow|ou|igh|ay|ai|oa|ea|ew|[aio][^aeiou\W]e\b/i.test(word)
    for (let i = 0; i < count; i++) {
      const stress = emphasis(word, count, i)
      const length = .098 + .072 * Math.min(1, stress) + .011 * Math.max(-1, letters / count - 2.6) + (long && stress >= .5 ? .042 : 0)
      said.push({ stress, length, joined: i > 0 })
    }
    if (mark) close(mark === ';' || mark === ':' ? ',' : mark)
  }
  close('.')
  const last = phrases.at(-1)
  const duration = last ? last.at + last.length : 0
  const pace = Math.max(.62, Math.min(1 / talker, limit / duration))
  return { duration: duration * pace, phrases: phrases.map(p => ({ ...p, at: p.at * pace, length: p.length * pace,
    beats: p.beats.map(b => ({ ...b, at: b.at * pace, length: b.length * pace })) })) }
}
