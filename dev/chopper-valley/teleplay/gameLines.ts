// Both sides of the local editor speak in IDs. Never find and replace a
// matching English sentence in game source or edit an in-progress save.
export type Lines = Record<string, Record<string, string>>

// Only these game call sites substitute a value. Keep their templates
// available even after a rewrite that drops the name or price entirely.
export function variableFor(id: string) {
  if (id === 'incidental.kitPier' || id === 'incidental.kitCove') return 'patient'
  if (id === 'incidental.kenSpan') return 'span'
  if (id === 'incidental.passengerHitch') return 'destination'
  if (id === 'incidental.kitDays') return 'days'
  if (id === 'arrival.price') return 'price'
  if (['arrival.welcome', 'arrival.home', 'handoff.lou', 'handoff.bridge'].includes(id)) return 'pilot'
}

export function lookup(lines: Lines, id: string) {
  const [group, key, extra] = id.split('.')
  if (extra !== undefined || !Object.hasOwn(lines, group) || !Object.hasOwn(lines[group], key)) return
  return lines[group][key]
}

export function problemWithLine(id: string, text: unknown) {
  if (typeof text !== 'string' || !text.trim()) return 'Keep at least one spoken word for the game.'
  if (/[\p{Cc}\p{Zl}\p{Zp}]/u.test(text)) return 'Send one line of dialogue at a time.'
  const variable = variableFor(id)
  if (/[{}]/.test(variable ? text.replace('{' + variable + '}', '') : text))
    return 'Use ordinary words in place of braces.'
  // The longest mission adds directions and a night-search clue after the
  // caller speaks. Leave room for those in the 360-character mission brief.
  const reply = id === 'winter.stay' || id === 'winter.north'
  const max = reply ? 64 : id.startsWith('dispatch.') || id === 'summer.breakfast' ? 200 : 360
  if (text.length > max) return 'Shorten this line to ' + max + ' characters for the game.'
}

export function patchLines(lines: Lines, changes: unknown) {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes) || !Object.keys(changes).length)
    throw Error('Choose dialogue to apply.')
  const copy = structuredClone(lines)
  for (const [id, text] of Object.entries(changes)) {
    if (typeof lookup(lines, id) !== 'string') throw Error('Unknown game line.')
    const problem = problemWithLine(id, text)
    if (problem) throw Error(problem)
    const [group, key] = id.split('.')
    copy[group][key] = text.trim()
  }
  return copy
}
