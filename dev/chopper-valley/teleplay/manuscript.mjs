// The master is a readable Fountain file. Scene notes point to the day and
// mission, and an inline note after a speech names a game line in dialogue.json.
export const draftKey = 'chopper-valley:teleplay:season-one:1'
export const firstDraft = () => ({ format: draftKey, aircraft: 'dispatch', winter: 'stay', revisions: {} })
export const speaker = cue => cue.split(' (')[0]
export const dayLabel = day => day === '0' ? 'Arrival' : (day.includes('–') ? 'Days ' : 'Day ') + day
export const actLabel = act => act.toLowerCase().replace(/\b\w/g, c => c.toUpperCase())

function parse(source, episode) {
  const scenes = []
  let act
  let scene
  let count
  for (const block of source.replaceAll('\r', '').trim().split(/\n{2,}/)) {
    if (block.startsWith('Title:')) continue
    if (block.startsWith('# ')) {
      act = block.slice(2)
      continue
    }
    if (block.startsWith('[[')) {
      const [id, day, title, mission] = block.slice(2, -2).split(' | ')
      if (!mission || !act || !/^[a-z][a-z-]+$/.test(id)) throw Error('Bad scene note ' + block)
      scene = { id, day, title, mission, act, episode, beats: [] }
      count = 0
      scenes.push(scene)
      continue
    }
    if (!scene.heading) {
      if (!/^(INT|EXT)\. /.test(block)) throw Error('Expected a slug line for ' + scene.id)
      scene.heading = block
      continue
    }
    const [cue, ...speech] = block.split('\n')
    if (speech.length) {
      const aside = speech[0].startsWith('(') ? speech.shift().slice(1, -1) : ''
      const from = speech[0]?.match(/ \[\[(\w+\.\w+)\]\]$/)
      if (!/^[A-Z ]+(\([A-Z. ]+\))?$/.test(cue) || speech.length !== 1) throw Error('Invalid speech ' + block)
      const text = from ? speech[0].slice(0, from.index) : speech[0]
      const key = from ? 'game-' + from[1] : scene.id + '.' + ++count
      scene.beats.push({ key, original: { cue, aside, text }, source: from?.[1], sceneId: scene.id })
    } else {
      scene.beats.push({ action: block })
    }
  }
  return scenes
}

export function manuscript(main, other) {
  const episodes = main.map((source, i) => {
    const title = source.match(/\d\.\d+ · “(.+)”/)?.[1]
    if (!title) throw Error('Missing episode title')
    return { title, number: i + 1 }
  })
  const base = main.flatMap((source, i) => parse(source, episodes[i].number))
  const alternatives = parse(other, episodes.length)
  const all = [...base, ...alternatives]
  const scenes = new Map(all.map(scene => [scene.id, scene]))
  if (scenes.size !== all.length) throw Error('Duplicate scene number')
  const lines = new Map()
  for (const scene of all) {
    for (const beat of scene.beats) {
      if (!beat.key) continue
      const other = lines.get(beat.key)
      if (other && !same(other.original, beat.original)) throw Error('Inconsistent shared speech ' + beat.key)
      if (!other) lines.set(beat.key, beat)
    }
  }
  function cut({ aircraft, winter }, episode) {
    const reel = base.slice()
    if (aircraft === 'owner') reel[reel.findIndex(scene => scene.id === 'keys')] = scenes.get('title')
    if (winter === 'north') {
      reel.splice(reel.findIndex(scene => scene.id === 'stay'), reel.length, ...alternatives.filter(s => s.id !== 'title'))
    }
    return episode ? reel.filter(s => s.episode === episode) : reel
  }
  return { cut, lines, scenes, episodes }
}

// A revision replaces one speech with zero or more speeches. Common scenes
// have the same addresses in every cut. Keep the original in backups so a
// changed source can't silently attach a writer's work to the wrong line.
export function readings(draft, beat) {
  return draft.revisions[beat.key]?.after ?? [beat.original]
}

function same(a, b) {
  return a?.cue === b.cue && a.added === b.added && a.aside === b.aside && a.text === b.text
}

export function revise(draft, beat, after) {
  const revisions = { ...draft.revisions }
  if (after.length === 1 && same(after[0], beat.original)) delete revisions[beat.key]
  else revisions[beat.key] = { before: beat.original, after }
  return { ...draft, revisions }
}

export function loadDraft(book, data) {
  const value = JSON.parse(data)
  if (value?.format !== draftKey || !['dispatch', 'owner'].includes(value.aircraft) ||
      !['stay', 'north'].includes(value.winter) || !value.revisions ||
      Array.isArray(value.revisions) || typeof value.revisions !== 'object') {
    throw Error('Choose a Chopper Valley season one draft.')
  }
  let draft = { ...firstDraft(), aircraft: value.aircraft, winter: value.winter }
  for (const [key, edit] of Object.entries(value.revisions)) {
    let beat = book.lines.get(key)
    // Linking an existing speech to the game changes its key and can
    // renumber later script-only speeches. Recover an older draft only
    // when the original cue, direction and words match once in that scene.
    if ((!beat || !same(edit?.before, beat.original)) && /^[a-z-]+\.\d+$/.test(key)) {
      const scene = book.scenes.get(key.split('.')[0])
      const matches = scene?.beats.filter(b => b.key && same(edit?.before, b.original))
      if (matches?.length === 1) beat = matches[0]
    }
    if (!beat || !same(edit?.before, beat.original) || draft.revisions[beat.key])
      throw Error('A speech has changed in the master. Check your backup before restoring it.')
    if (!Array.isArray(edit.after)) throw Error('Missing dialogue in the draft.')
    const after = edit.after.map((line, i) => {
      if (!line || !['cue', 'aside', 'text'].every(k => typeof line[k] === 'string') ||
          /[\n\r]/.test(line.cue + line.aside)) throw Error('Invalid dialogue in the draft.')
      return { cue: line.cue, aside: line.aside, text: line.text, ...(line.added || i ? { added: true } : {}) }
    })
    draft = revise(draft, beat, after)
  }
  return draft
}

export function scriptBlocks(book, draft, episode) {
  const blocks = []
  let act
  for (const [i, scene] of book.cut(draft, episode).entries()) {
    if (scene.act !== act) {
      if (act) blocks.push({ type: 'end', text: 'END OF ' + act })
      act = scene.act
      blocks.push({ type: 'act', text: act })
    }
    blocks.push({ type: 'slug', text: scene.heading, number: i + 1 })
    for (const beat of scene.beats) {
      if (beat.action) {
        const centered = beat.action.startsWith('> ') && beat.action.endsWith(' <')
        const type = centered ? 'center' : beat.action.startsWith('> ') ? 'transition' : 'action'
        blocks.push({ type, text: beat.action.replace(/^> | <$/g, '') })
      } else for (const line of readings(draft, beat)) {
        // Empty fields can survive a refresh in the middle of typing.
        if (line.text.trim()) blocks.push({
          type: 'speech', cue: line.cue.trim().toUpperCase() || beat.original.cue,
          aside: line.aside.trim(), text: line.text.trim(),
        })
      }
    }
  }
  blocks.push({ type: 'end', text: 'END OF EPISODE' })
  return blocks
}

export function episodeLabel({ number, title }) {
  return '1.' + String(number).padStart(2, '0') + ' · “' + title + '”'
}

export function fountain(book, draft, episode) {
  const selected = book.episodes.filter(e => !episode || e.number === episode)
  const title = 'Title: CHOPPER VALLEY\n    ' + (episode ? episodeLabel(selected[0]) : 'Season One · The Turnoff') +
    '\nSource: Based on the Blackwood summer in Chopper Valley'
  const blocks = selected.map(e => (episode ? '' : '> **' + episodeLabel(e) + '** <\n\n') + scriptBlocks(book, draft, e.number).map(({ type, cue, aside, text, number }) => {
    if (type === 'speech') {
      const label = /^[A-Z ]+(\([A-Z. ]+\))?$/.test(cue) ? cue : '@' + cue
      return [label, aside && '(' + aside + ')', text.replace(/\n[ \t]*(?=\n)/g, '\n  ')].filter(Boolean).join('\n')
    }
    if (type === 'slug') return text + ' #' + number + '#'
    if (type === 'act') return (text === 'TEASER' ? '' : '===\n\n') + '> _' + text + '_ <'
    if (type === 'end' || type === 'center') return '> ' + text + ' <'
    if (type === 'transition') return '> ' + text
    return text
  }).join('\n\n'))
  return title + '\n\n' + blocks.join('\n\n===\n\n') + '\n'
}
