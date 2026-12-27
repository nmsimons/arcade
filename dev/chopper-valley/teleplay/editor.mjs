import { connectGame } from './review.mjs'
import alternates from './other-takes.fountain?raw'
import {
  manuscript, actLabel, dayLabel, draftKey, firstDraft, loadDraft, readings, revise, speaker, fountain, scriptBlocks, episodeLabel,
} from './manuscript.mjs'

const scripts = import.meta.glob('./episodes/*.fountain', { eager: true, query: '?raw', import: 'default' })
const book = manuscript(Object.keys(scripts).sort().map(key => scripts[key]), alternates)
const id = name => document.getElementById(name)
const outline = id('list')
const stage = id('script')
const scroll = id('scroll')
const search = id('search')
const character = id('character')
const filter = id('filter')
const compact = matchMedia('(max-width:850px)')
const number = i => String(i + 1).padStart(2, '0')
const words = text => text.toLowerCase().replaceAll('’', "'").replace(/[“”]/g, '"')
const cleanCue = line => line.cue.trim().toUpperCase()
const viewCue = line => cleanCue(line) || 'Speaker'
const nameOf = line => speaker(cleanCue(line))
const speechText = line => [viewCue(line), line.aside && '(' + line.aside + ')', line.text].filter(Boolean).join(' ')
const undo = []
const redo = []
let draft = firstDraft()
let raw = null
let blocked = false
let series, cut, current, sections, focus, flash, flashTimer, messageTimer
let matched = false
let episode = 1
const episodeInfo = () => book.episodes[episode - 1]

function make(tag, cls, text) {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (text !== undefined) el.textContent = text
  return el
}
function button(label, fn, cls) {
  const b = make('button', cls, label)
  b.type = 'button'
  b.addEventListener('click', fn)
  return b
}
function notify(text) {
  clearTimeout(messageTimer)
  id('notice').textContent = text
  messageTimer = setTimeout(() => { id('notice').textContent = '' }, 3200)
}
function protect(message) {
  blocked = true
  id('alert').hidden = false
  id('alert').textContent = message + ' Use Export → Back up draft to keep changes in this tab.'
  id('saved').hidden = true
}
try {
  raw = localStorage.getItem(draftKey)
  if (raw !== null) draft = loadDraft(book, raw)
} catch (error) {
  protect('Couldn’t open the local draft. ' + error.message)
}
const game = connectGame({ book, draft: () => draft, findLines: () => {
  resetSearch()
  filter.value = 'game'
  filter.onchange()
  toggleIndex(true)
  search.focus()
} })
const conflict = () => protect('The saved draft changed in another tab. Autosave paused here.')
window.addEventListener('storage', event => {
  if ((event.key === draftKey || event.key === null) && event.newValue !== raw) conflict()
})
function save(next) {
  draft = next
  game.refresh()
  if (!blocked) {
    try {
      if (localStorage.getItem(draftKey) !== raw) conflict()
      else {
        const encoded = JSON.stringify(next)
        localStorage.setItem(draftKey, encoded)
        raw = encoded
      }
    } catch {
      protect('Browser storage is unavailable. Autosave paused.')
    }
  }
  id('undo').disabled = !undo.length && !dirty()
  id('redo').disabled = !redo.length || dirty()
}
function commit(before) {
  if (JSON.stringify(before) === JSON.stringify(draft)) return
  undo.push(before)
  if (undo.length > 150) undo.shift()
  redo.length = 0
  save(draft)
}
function move(from, to) {
  finish()
  if (!from.length) return
  const before = draft
  const next = from.pop()
  to.push(before)
  save(next)
  const key = [...new Set([...Object.keys(before.revisions), ...Object.keys(next.revisions)])]
    .find(k => before.revisions[k] !== next.revisions[k])
  redraw(key)
}
id('undo').onclick = () => move(undo, redo)
id('redo').onclick = () => move(redo, undo)

// The outline and the manuscript are different views of the same scenes.
// Searching never removes context from the printed or on-screen script.
function toggleIndex(open) {
  document.body.classList.toggle(compact.matches ? 'drawer' : 'collapsed', compact.matches ? open : !open)
  id('toggle-index').setAttribute('aria-expanded', String(open))
  document.querySelector('main').inert = open && compact.matches
}
function dismissIndex() {
  if (compact.matches) toggleIndex(false)
}
function layout() {
  document.body.classList.remove('drawer', 'collapsed')
  toggleIndex(!compact.matches)
}
layout()
compact.addEventListener('change', layout)
id('toggle-index').onclick = () => toggleIndex(id('toggle-index').getAttribute('aria-expanded') !== 'true')
id('close-index').onclick = id('scrim').onclick = dismissIndex
id('help').onclick = () => id('guide').showModal()
document.querySelectorAll('.dismiss').forEach(b => { b.onclick = () => b.closest('dialog').close() })

function resetSearch() {
  search.value = character.value = ''
  filter.value = 'all'
  index()
  follow()
}
function voices() {
  const names = new Set()
  for (const scene of series) for (const beat of scene.beats) {
    if (!beat.key) continue
    for (const line of readings(draft, beat)) if (nameOf(line)) names.add(nameOf(line))
  }
  const selected = character.value
  character.replaceChildren(new Option('All characters', ''))
  for (const name of [...names].sort()) character.add(new Option(actLabel(name), name))
  if (names.has(selected)) character.value = selected
}
function index() {
  const needle = words(search.value.trim())
  const person = character.value
  const kind = filter.value
  matched = !!(needle || person || kind !== 'all')
  character.classList.toggle('active', !!person)
  filter.classList.toggle('active', kind !== 'all')
  const open = Array.from(outline.querySelectorAll('details[open]'), d => d.dataset.act)
  const results = document.createDocumentFragment()
  let group
  for (const [i, scene] of (matched ? series : cut).entries()) {
    const { day, title, heading, mission, act, beats } = scene
    const info = dayLabel(day)
    if (!matched) {
      if (group?.dataset.act !== act) {
        group = make('details')
        group.dataset.act = act
        group.open = !open.length || open.includes(act)
        group.append(make('summary', '', actLabel(act)))
        results.append(group)
      }
      const entry = button('', () => jump(i), beats.some(b => draft.revisions[b.key]) ? 'changed' : '')
      entry.dataset.scene = i
      entry.append(make('span', 'number', number(i)), make('span', '', title), make('small', 'date', info))
      group.append(entry)
      continue
    }
    const contains = text => words(text).includes(needle)
    function match(label, excerpt, key, at = 0) {
      const item = button('', () => locate(scene.id, key, at), 'result')
      item.append(make('small', '', 'Ep. ' + scene.episode + '  ·  ' + title + '  ·  ' + info), make('b', '', label), make('span', '', excerpt))
      results.append(item)
    }
    if (!person && kind === 'all' && contains([info, title, heading, mission, act].join(' '))) {
      match(actLabel(act), mission)
    }
    for (const [j, beat] of beats.entries()) {
      if (!beat.key) {
        if (!person && kind === 'all' && contains(beat.action)) match('Action', beat.action, scene.id + '-a' + j)
        continue
      }
      const edited = !!draft.revisions[beat.key]
      if ((kind === 'changed' && !edited) || (kind === 'game' && !beat.source)) continue
      const lines = readings(draft, beat)
      const removed = !lines.length
      for (const [n, line] of (removed ? [beat.original] : lines).entries()) {
        if ((person && person !== nameOf(line)) || (kind === 'game' && line.added)) continue
        if (needle && !contains(speechText(line)) && !(edited && contains(speechText(beat.original)))) continue
        match((removed ? 'Cut · ' : '') + viewCue(line), line.text || '(Empty speech)', beat.key, n)
      }
    }
  }
  if (matched) {
    const count = results.childElementCount
    const row = make('div', 'results', count + (count === 1 ? ' match' : ' matches'))
    row.append(button('Clear', resetSearch))
    results.prepend(row)
    if (!count) results.append(make('p', '', kind === 'changed' ? 'No matching revisions in this version. Select a speech on the page to edit it.' : 'No matches in this version. Try another character or a shorter phrase.'))
  }
  outline.replaceChildren(results)
  if (!matched && current !== undefined) markCurrent()
}

function markCurrent() {
  const li = outline.querySelector('[data-scene="' + current + '"]')
  if (!li) return
  outline.querySelector('[aria-current]')?.removeAttribute('aria-current')
  li.setAttribute('aria-current', 'true')
}
function follow() {
  const li = outline.querySelector('[aria-current]')
  if (!li) return
  li.closest('details').open = true
  const rect = li.getBoundingClientRect()
  const box = outline.getBoundingClientRect()
  if (rect.top < box.top || rect.bottom > box.bottom) outline.scrollTop += rect.top - box.top - box.height * .32
}
function select(i, track = true) {
  current = i
  id('act').textContent = actLabel(cut[i].act)
  id('here').textContent = cut[i].title
  id('counter').textContent = number(i) + ' / ' + cut.length
  id('previous').disabled = i === 0 && episode === 1
  id('next').disabled = i === cut.length - 1 && episode === book.episodes.length
  if (!location.protocol.startsWith('file') && location.hash !== '#' + cut[i].id) {
    history.replaceState(null, '', '#' + cut[i].id)
  }
  markCurrent()
  if (track) follow()
}
function locate(sceneId, key, position) {
  finish()
  const scene = series.find(s => s.id === sceneId)
  if (!scene) return
  if (scene.episode !== episode) {
    episode = scene.episode
    script()
  }
  jump(cut.findIndex(s => s.id === sceneId), key, position)
}

function switchEpisode(n, end = false) {
  finish()
  episode = n
  script()
  jump(end ? cut.length - 1 : 0)
}

function jump(i, key, position = 0) {
  finish()
  dismissIndex()
  const target = key && id(key)
  if (flash) flash.classList.remove('target')
  if (target) {
    const line = target.querySelectorAll('.speech')[position] ?? target
    line.scrollIntoView({ block: 'center' })
    flash = line
    line.classList.add('target')
    clearTimeout(flashTimer)
    flashTimer = setTimeout(() => line.classList.remove('target'), 2200)
    if (line.matches('button')) line.focus({ preventScroll: true })
  } else if (i === 0) scroll.scrollTop = 0
  else sections[i].scrollIntoView({ block: 'start' })
  select(i)
}
scroll.addEventListener('scroll', () => {
  const top = scroll.getBoundingClientRect().top + 65
  const last = scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 2
  const index = last ? cut.length - 1 : sections.findLastIndex(s => s.getBoundingClientRect().top <= top)
  // A centered search result may be in a short scene lower on the page.
  const seen = sections[current]?.getBoundingClientRect()
  if (flash?.classList.contains('target') && seen?.top < top + scroll.clientHeight - 65 && seen?.bottom > top) return
  if (Math.max(0, index) !== current) select(Math.max(0, index))
}, { passive: true })
id('next').onclick = () => current === cut.length - 1 ? switchEpisode(episode + 1) : jump(current + 1)
id('previous').onclick = () => current ? jump(current - 1) : switchEpisode(episode - 1, true)
search.oninput = character.onchange = filter.onchange = () => {
  index()
  if (matched) outline.scrollTop = 0
  else follow()
}

function typeset(el, line, original) {
  el.append(make('span', 'cue', cleanCue(line) || original?.cue))
  if (line.aside) el.append(make('span', 'direction', '(' + line.aside + ')'))
  el.append(make('span', 'words', line.text || '(Empty speech)'))
}
function showUnit(unit, beat) {
  const changed = !!draft.revisions[beat.key]
  unit.className = 'unit' + (changed ? ' changed' : '')
  unit.replaceChildren()
  const lines = readings(draft, beat)
  if (!lines.length) {
    unit.append(button('Cut · ' + beat.original.cue + ' · Restore or edit', () => edit(unit, beat, 0), 'speech cut'))
  }
  for (const [i, line] of lines.entries()) {
    const b = button('', () => edit(unit, beat, i), 'speech')
    typeset(b, line, beat.original)
    const pen = make('span', 'pen')
    pen.setAttribute('aria-hidden', 'true')
    pen.append(id('help').firstElementChild.cloneNode(true), !line.added && beat.source ? 'Game line' : 'Edit')
    b.append(pen)
    unit.append(b)
  }
}
function script() {
  series = book.cut(draft)
  cut = series.filter(s => s.episode === episode)
  id('episode').value = String(episode)
  id('episode-file').textContent = 'Episode ' + episode + ' · ' + episodeInfo().title
  document.title = episodeInfo().title + ' · Chopper Valley'
  let act
  const body = document.createDocumentFragment()
  sections = cut.map((scene, i) => {
    if (scene.act !== act) {
      if (act) body.append(make('p', 'end', 'END OF ' + act))
      act = scene.act
      body.append(make('h2', 'act', act))
    }
    const section = make('section', 'scene')
    section.id = 'scene-' + scene.id
    section.setAttribute('aria-label', scene.title)
    const meta = make('div', 'context')
    meta.append(make('span', '', dayLabel(scene.day)), make('span', 'dot', '·'), scene.mission)
    const slug = make('h3', 'slug', scene.heading)
    slug.prepend(make('span', '', number(i)))
    section.append(meta, slug)
    for (const [j, beat] of scene.beats.entries()) {
      if (beat.action) {
        const formatted = beat.action.startsWith('> ')
        const p = make('p', formatted ? beat.action.endsWith(' <') ? 'center' : 'transition' : 'action', beat.action.replace(/^> | <$/g, ''))
        p.id = scene.id + '-a' + j
        section.append(p)
      } else {
        const unit = make('div')
        unit.id = beat.key
        showUnit(unit, beat)
        section.append(unit)
      }
    }
    body.append(section)
    return section
  })
  body.append(make('p', 'end', 'END OF EPISODE'))
  if (episode < book.episodes.length) {
    body.append(button('Next episode  ·  ' + book.episodes[episode].title + '  →', () => switchEpisode(episode + 1), 'next-episode'))
  } else {
    body.append(button('Read another ending', () => id('versions').click(), 'next-episode'))
  }
  stage.replaceChildren(body)
  voices()
  index()
}
function redraw(key, readEnd = false) {
  const place = cut[current].id
  const offset = sections[current].getBoundingClientRect().top - scroll.getBoundingClientRect().top
  if (readEnd) episode = book.episodes.length
  script()
  const index = cut.findIndex(scene => scene.id === place)
  const edited = key && series.find(s => s.beats.some(beat => beat.key === key))
  if (readEnd || index < 0) jump(Math.max(0, cut.findIndex(s => s.id === 'title' || s.id === 'keys')))
  else if (edited) locate(edited.id, key)
  else {
    scroll.scrollTop += sections[index].getBoundingClientRect().top - scroll.getBoundingClientRect().top - offset
    select(index)
  }
}

function dirty() {
  return focus && focus.before !== draft
}
function finish(cancel = false, keyboard = false) {
  if (!focus) return
  const { unit, beat, before } = focus
  focus = null
  if (cancel) save(before)
  else commit(before)
  const previous = unit.getBoundingClientRect().top
  showUnit(unit, beat)
  if (previous < scroll.getBoundingClientRect().top) scroll.scrollTop += unit.getBoundingClientRect().top - previous
  if (keyboard) unit.querySelector('button')?.focus({ preventScroll: true })
  if (before !== draft) {
    voices()
    index()
  }
  id('undo').disabled = !undo.length
  id('redo').disabled = !redo.length
}

function fit(input) {
  input.style.height = '0'
  input.style.height = input.scrollHeight + 3 + 'px'
}
function edit(unit, beat, field) {
  finish()
  const before = draft
  focus = { unit, beat, before }
  let lines = readings(draft, beat)
  const changed = () => save(revise(draft, beat, lines))
  function render(chosen) {
    unit.className = 'unit editing'
    const head = make('div', 'edit-head')
    const source = beat.source ? 'Game line' : 'Teleplay'
    head.append(make('strong', '', source), make('span', 'presentation', beat.source ? '· ' + game.description(beat) : '· Original dialogue'))
    head.append(make('span', 'grow'), button('Cancel', () => finish(true, true)))
    unit.replaceChildren(head)
    const saved = beat.source && game.wording(beat)
    for (const [i, line] of lines.entries()) {
      const form = make('div', 'editor')
      function input(kind, type, label, cls) {
        const control = make(kind, cls)
        control.value = line[type]
        control.placeholder = label
        control.setAttribute('aria-label', label)
        if (kind === 'textarea') control.rows = 1
        control.oninput = () => {
          lines = lines.map((value, n) => n === i ? { ...value, [type]: control.value } : value)
          if (type === 'text') fit(control)
          changed()
          if (beat.source) head.querySelector('.presentation').textContent = '· ' + game.description(beat)
          compare.hidden = !draft.revisions[beat.key]
        }
        form.append(control)
        return control
      }
      input('input', 'cue', 'Speaker', 'who')
      const aside = input('input', 'aside', 'Direction', 'aside')
      aside.hidden = !line.aside
      const text = input('textarea', 'text', 'Dialogue', 'dialogue')
      const options = make('div', 'options')
      const parenthetical = button('Direction', () => {
        aside.hidden = !aside.hidden
        if (aside.hidden) {
          aside.value = ''
          aside.oninput()
        } else aside.focus()
        parenthetical.setAttribute('aria-pressed', String(!aside.hidden))
      })
      parenthetical.setAttribute('aria-pressed', String(!aside.hidden))
      const add = button('+ Speech', () => {
        lines = [...lines.slice(0, i + 1), { cue: '', aside: '', text: '', added: true }, ...lines.slice(i + 1)]
        changed()
        render(i + 1)
      })
      const remove = button('Cut', () => {
        lines = lines.filter((_, n) => n !== i)
        changed()
        render(Math.max(i - 1, 0))
      })
      remove.title = 'Remove this speech'
      options.append(add, parenthetical, make('span', 'grow'), remove)
      form.append(options)
      unit.append(form)
      fit(text)
    }
    const compare = make('div', 'baseline')
    compare.append(make('strong', '', 'Original'), speechText(beat.original), button('Restore', () => {
      lines = [beat.original]
      changed()
      finish(false, true)
    }))
    compare.hidden = !draft.revisions[beat.key]
    const footer = make('div', 'tools')
    if (saved && saved !== beat.original.text && lines.some(line => !line.added && line.text !== saved)) {
      const use = button('Use game wording', () => {
        lines = lines.map(line => line.added ? line : { ...line, text: saved })
        changed()
        render(0)
      })
      use.title = saved
      footer.append(use)
    } else footer.append(make('span', 'presentation', blocked ? 'Local save paused' : 'Saves as you type'))
    footer.append(make('span', 'grow'))
    footer.append(button('Done', () => finish(false, true), 'primary'))
    unit.append(compare, footer)
    const form = unit.querySelectorAll('.editor')[chosen]
    const active = form?.querySelector(lines[chosen]?.cue ? 'textarea' : '.who') ?? compare.querySelector('button')
    active.focus({ preventScroll: true })
    const rect = unit.getBoundingClientRect()
    const frame = scroll.getBoundingClientRect()
    if (rect.top < frame.top || rect.bottom > frame.bottom) {
      if (rect.height < frame.height) unit.scrollIntoView({ block: 'center' })
      else active.scrollIntoView({ block: 'center' })
    }
  }
  render(field)
}
new ResizeObserver(() => focus?.unit.querySelectorAll('textarea').forEach(fit)).observe(stage)
// Closing an editor changes the height of the page and rebuilds the index.
// Let the pointer hit its intended speech or scene before either can move.
let pointing = false
document.addEventListener('pointerdown', event => {
  pointing = true
  if (!event.target.closest('.files')) fileMenu(false)
  if (focus && !event.target.closest('#script, #list')) finish()
}, true)
for (const type of ['pointerup', 'pointercancel']) {
  document.addEventListener(type, () => { pointing = false }, true)
}
document.addEventListener('click', event => {
  if (focus && !focus.unit.contains(event.target) && event.target.isConnected) finish()
})
document.addEventListener('focusin', event => {
  if (!pointing && focus && !focus.unit.contains(event.target)) finish()
})

function fileMenu(open) {
  id('file-menu').setAttribute('aria-expanded', String(open))
  id('file-list').hidden = !open
}
id('file-menu').onclick = () => fileMenu(id('file-list').hidden)
id('file-list').addEventListener('click', event => {
  if (event.target.closest('button')) fileMenu(false)
})
function download(data, ext, type, which) {
  finish()
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = make('a')
  a.href = url
  a.download = 'Chopper Valley - ' + (which ? number(which - 1) + ' - ' + episodeInfo().title : 'Season One') + (ext === 'json' ? ' - Draft' : '') + '.' + ext
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
id('fountain').onclick = () => download(fountain(book, draft, episode), 'fountain', 'text/plain;charset=utf-8', episode)
id('season-fountain').onclick = () => download(fountain(book, draft), 'fountain', 'text/plain;charset=utf-8')
id('download').onclick = () => download(JSON.stringify(draft, null, 2), 'json', 'application/json')
id('restore').onclick = () => id('backup-file').click()
id('backup-file').onchange = async event => {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  try {
    if (file.size > 5_000_000) throw Error('That file is too big for a script backup.')
    const next = loadDraft(book, await file.text())
    const count = Object.keys(next.revisions).length
    id('backup-message').textContent = 'This copy has ' + count + (count === 1 ? ' revision' : ' revisions') +
      '. It will replace this draft. You can undo this until you close the tab.'
    id('replace').onclick = () => {
      const before = draft
      save(next)
      commit(before)
      id('confirm').close()
      resetSearch()
      redraw()
      notify('Backup opened')
    }
    id('confirm').showModal()
  } catch (error) {
    notify(error instanceof SyntaxError ? 'Choose a valid draft backup.' : error.message)
  }
}

id('versions').onclick = () => {
  const dialog = id('choices')
  const form = dialog.querySelector('form')
  form.elements.aircraft.value = draft.aircraft
  form.elements.winter.value = draft.winter
  dialog.showModal()
  form.onsubmit = event => {
    event.preventDefault()
    const before = draft
    const next = { ...draft, aircraft: form.elements.aircraft.value, winter: form.elements.winter.value }
    dialog.close()
    dismissIndex()
    save(next)
    commit(before)
    resetSearch()
    redraw(undefined, event.submitter.value === 'read')
  }
}
let printSeason = false
function printPages() {
  const pages = id('pages')
  pages.replaceChildren()
  if (printSeason) {
    document.title = 'Chopper Valley · Season One · The Turnoff'
    const contents = make('section', 'cover contents')
    contents.append(make('h1', '', 'CHOPPER VALLEY'), make('p', '', 'Season One · The Turnoff'))
    for (const e of book.episodes) {
      const scenes = book.cut(draft, e.number)
      const start = scenes[0].day.split('–')[0]
      const end = scenes.at(-1).day.split('–').at(-1)
      const entry = make('a', '', episodeLabel(e))
      entry.href = '#episode-' + e.number
      entry.append(make('small', '', start === '0' ? 'Arrival to day ' + end : 'Days ' + start + '–' + end))
      contents.append(entry)
    }
    pages.append(contents)
  }
  for (const e of book.episodes) {
    if (printSeason || e.number === episode) printEpisode(pages, e)
  }
}
function printEpisode(pages, e) {
  const cover = make('section', 'cover')
  cover.id = 'episode-' + e.number
  cover.append(make('p', 'series-title', 'CHOPPER VALLEY'), make('h1', 'episode-title', episodeLabel(e)), make('br'),
    make('p', '', 'Season One · The Turnoff'), make('p', '', 'Based on the Blackwood summer in Chopper Valley'))
  pages.append(cover)
  for (const block of scriptBlocks(book, draft, e.number)) {
    if (block.type === 'speech') {
      const p = make('p', 'reading')
      typeset(p, block)
      pages.append(p)
    } else if (block.type === 'end') {
      // Carry the last exchange to a new page together with the act break.
      const closing = make('div', 'closing')
      for (let i = 0; i < 5 && !pages.lastElementChild.matches('.act'); i++) {
        closing.prepend(pages.lastElementChild)
      }
      closing.append(make('p', 'end', block.text))
      pages.append(closing)
    } else {
      const p = make(block.type === 'act' ? 'h2' : 'p', block.type, block.text)
      if (block.number) p.prepend(make('span', '', number(block.number - 1)))
      pages.append(p)
    }
  }
}
id('print-page').onclick = () => window.print()
id('season-print').onclick = () => {
  printSeason = true
  window.print()
}
window.addEventListener('beforeprint', printPages)
window.addEventListener('afterprint', () => {
  printSeason = false
  id('pages').replaceChildren()
  document.title = episodeInfo().title + ' · Chopper Valley'
})

document.addEventListener('keydown', event => {
  if (document.querySelector('dialog[open]') || event.isComposing) return
  const cmd = event.metaKey || event.ctrlKey
  const key = event.key.toLowerCase()
  if (cmd && key === 's') {
    event.preventDefault()
    id('download').click()
  } else if (cmd && key === 'k') {
    event.preventDefault()
    toggleIndex(true)
    search.focus()
    search.select()
  } else if (cmd && key === 'z' && !event.target.matches('input,textarea')) {
    event.preventDefault()
    id(event.shiftKey ? 'redo' : 'undo').click()
  } else if (key === 'escape') {
    if (!id('file-list').hidden) { fileMenu(false); id('file-menu').focus() }
    else if (focus) finish(true, true)
    else if (matched) resetSearch()
    else dismissIndex()
  } else if (key === 'enter' && focus && !event.shiftKey && event.target.matches('input,textarea')) {
    event.preventDefault()
    finish(false, true)
  }
})

for (const e of book.episodes) id('episode').add(new Option(number(e.number - 1) + '  ·  ' + e.title, e.number))
id('episode').onchange = event => switchEpisode(Number(event.target.value))
const savedScene = book.cut(draft).find(scene => '#' + scene.id === location.hash)
episode = savedScene?.episode ?? 1
script()
jump(Math.max(0, cut.indexOf(savedScene)))
window.addEventListener('hashchange', () => locate(location.hash.slice(1)))
