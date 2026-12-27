import { readings, speaker, dayLabel } from './manuscript.mjs'
import { lookup, problemWithLine, variableFor } from './gameLines.ts'
import { pilotName } from '../../../src/games/chopperValley/pilotName.ts'

const endpoint = '/__arcade/blackwood-dialogue'
const id = name => document.getElementById(name)
const slot = { pilot: pilotName, price: '$12,000' }
function show(id, line) {
  const key = variableFor(id)
  return key ? line.replace('{' + key + '}', slot[key]) : line
}
function proposal(id, text) {
  const key = variableFor(id)
  const token = '{' + key + '}'
  return key && !text.includes(token) ? text.replace(slot[key], token) : text
}

// Use the original speech, never an inserted one that has moved into the
// same position after a cut. A new actor or stage direction is script-only.
export function comparison(book, draft, dialogue) {
  const pending = [], skipped = []
  let inGame = 0
  for (const beat of book.lines.values()) {
    if (!beat.source) continue
    const original = beat.original
    const disk = lookup(dialogue, beat.source)
    const line = readings(draft, beat).find(l => !l.added)
    const scene = book.scenes.get(beat.sceneId)
    const item = { key: beat.source, scene, actor: speaker(original.cue), text: line?.text.trim() ?? '' }
    const problem = !disk ? 'No matching line in this checkout.' :
      !line ? 'This speech was cut.' :
      speaker(line.cue.toUpperCase().trim()) !== item.actor ? 'The speaker changed.' :
      problemWithLine(item.key, item.text)
    if (problem) {
      skipped.push({ ...item, problem })
      continue
    }
    const now = show(item.key, disk)
    if (now === item.text) {
      if (original.text !== item.text) inGame++
      continue
    }
    const updated = proposal(item.key, item.text)
    const warning = problemWithLine(item.key, updated)
    if (warning) skipped.push({ ...item, problem: warning })
    else pending.push({ ...item, now, updated, selected: original.text === now })
  }
  return { pending, skipped, inGame }
}

async function request(change) {
  const response = await fetch(endpoint, change ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-blackwood-session': change.token },
    body: JSON.stringify({ revision: change.revision, changes: change.changes }),
  } : { cache: 'no-store' })
  if (!response.headers.get('content-type')?.includes('application/json')) throw Error('Open the scripts on the local Arcade development server to update the game.')
  const data = await response.json()
  if (!response.ok) throw Error(data.error || 'Could not read the game dialogue.')
  return data
}

function make(tag, text, cls) {
  const el = document.createElement(tag)
  el.textContent = text
  if (cls) el.className = cls
  return el
}
function label(item) {
  const { scene, actor } = item
  return 'Ep. ' + scene.episode + ' · ' + dayLabel(scene.day) + ' · ' + scene.title + ' · ' + actor
}

// Only offer existing rehearsals. A regular Blackwood URL would open the
// player's actual summer, and some branches require specific keepsakes.
export function rehearsal(key) {
  const [book, line] = key.split('.')
  if (book === 'arrival' || book === 'firstLook' || key === 'handoff.firstLook') return ['one-spare-seat', 'First evening']
  if (book === 'hydro') return ['opening-1', 'One spare seat']
  if (book === 'climb' || key === 'handoff.lucia') return ['opening-2', 'First pitch']
  if (book === 'spillway' || key === 'handoff.birthday') return ['opening-3', 'A window seat']
  if (book === 'rolls' || key === 'cabin.inches') return ['opening-4', 'Two extra rolls']
  if (book === 'whistles' || key === 'handoff.lou') return ['opening-5', 'Two whistles']
  if (book === 'mina' && line !== 'weekend') return ['mina', 'Breakfast with Mina']
  if (book === 'porch') return ['porch-swing', 'Ruth on the swing']
  if (book === 'stars' && ['first', 'howLong', 'next'].includes(line)) return ['stars', 'Omar on the radio']
  if (book === 'oven' && ['early', 'here'].includes(line)) return ['sisters', 'June’s bakery']
  if (book === 'visit' && ['thursday', 'nextWeek', 'table'].includes(line)) return ['supper', 'Thursday at the Harts’']
  if (book === 'bakery' && line !== 'message') return ['dark-pier', 'The last boat']
  if (book === 'wedding') return ['wedding', 'Fran and Nate’s wedding']
  if (book === 'winter') return ['winter', 'The winter roster']
  if (book === 'eddie' && ['swing', 'level', 'surveyor', 'truck', 'rooms', 'door', 'yard', 'pay', 'held', 'may', 'call', 'answer', 'visit'].includes(line))
    return ['eddie-porch', 'On the porch with Eddie']
  if (book === 'bread' || (book === 'summer' && ['trays', 'art', 'sal', 'ruth', 'june'].includes(line)))
    return ['bread', 'The bread route']
  if (key === 'dispatch.lastBoat' || key === 'handoff.jo') return ['dark-pier', 'The last boat']
  if (key === 'dispatch.underground' || key === 'handoff.sam') return ['mine', 'The Old Workings']
  if (book === 'survey') return ['new-map', 'Two different bridges']
  if (book === 'smoke' && ['drill', 'right', 'bet', 'music'].includes(line)) return ['smoke-drill', 'The smoke drill']
  if ((book === 'smoke' && line !== 'fran') || key === 'handoff.smoke') return ['wrong-smoke', 'The wrong smoke']
  if (key === 'handoff.tom') return ['one-last-photo', 'One last photo']
  if (key === 'handoff.bridge') return ['washout', 'The bridge']
  if (key === 'handoff.clamp') return ['hot-connection', 'Hot connection']
  if (key === 'handoff.snow') return ['last-watch', 'The last watch']
}

export function connectGame({ book, draft, findLines }) {
  const dialog = id('review-dialog')
  const help = id('review-help')
  const list = id('review-list')
  const message = id('review-message')
  const apply = id('apply-lines')
  const find = id('see-lines')
  const offline = location.protocol === 'file:'
  let live
  let writing = false
  let generation = 0

  function refresh() {
    const badge = id('pending')
    if (live) {
      const delta = comparison(book, draft(), live.dialogue)
      const count = delta.pending.filter(p => p.selected || draft().revisions['game-' + p.key]).length
      badge.hidden = !count
      badge.textContent = count
    }
  }
  function wording(beat) {
    const saved = live && lookup(live.dialogue, beat.source)
    return saved && show(beat.source, saved)
  }
  function description(beat) {
    const line = readings(draft(), beat).find(l => !l.added)
    if (!line || speaker(line.cue.toUpperCase().trim()) !== speaker(beat.original.cue)) return 'Script only'
    const saved = wording(beat)
    if (!saved) return 'Linked to Blackwood'
    return saved === line.text.trim() ? 'Matches Blackwood' : 'Review in Game edits'
  }
  function showError(error) {
    message.replaceChildren(make('span', error.message, 'warning'))
    const refreshButton = make('button', 'Check again')
    refreshButton.onclick = review
    message.append(refreshButton)
    apply.disabled = true
  }
  async function review() {
    if (writing) return
    const check = ++generation
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
    list.replaceChildren()
    message.textContent = ''
    apply.hidden = true
    find.hidden = false
    if (offline) {
      help.textContent = 'This offline copy edits the teleplay only. Back up your draft, then open the backup in the local Arcade editor to apply dialogue to Blackwood.'
      return
    }
    help.textContent = 'Reading Blackwood’s current dialogue…'
    try {
      const latest = await request()
      if (check !== generation || !dialog.open) return
      live = latest
    } catch (error) {
      if (check !== generation || !dialog.open) return
      help.textContent = 'Your script is still here.'
      showError(error)
      return
    }
    refresh()
    const { pending, skipped, inGame } = comparison(book, draft(), live.dialogue)
    help.textContent = pending.length ?
      'Review changes across all eight episodes and both endings. Apply writes only checked dialogue to the local game. Speakers, directions and new speeches stay in the script.' :
      'No new dialogue to send. Select Game lines in the outline, edit a speech and come back here to review it.'
    const selected = new Map()
    function count() {
      apply.textContent = selected.size ? 'Apply ' + selected.size + (selected.size === 1 ? ' line' : ' lines') + ' to game' : 'Apply selected'
      apply.disabled = !selected.size
    }
    for (const item of pending) {
      const row = document.createElement('label')
      const checkbox = document.createElement('input')
      checkbox.type = 'checkbox'
      checkbox.checked = item.selected
      checkbox.setAttribute('aria-label', label(item))
      function choose() {
        if (checkbox.checked) selected.set(item.key, item.updated)
        else selected.delete(item.key)
        count()
      }
      checkbox.onchange = choose
      choose()
      const copy = document.createElement('span')
      copy.append(make('strong', label(item)))
      if (!item.selected) copy.append(make('small', 'The game differs from the original script. Check to replace this version.', 'warning'))
      copy.append(make('small', 'In the game'), make('del', item.now),
        make('small', 'In the script'), make('ins', item.text))
      row.append(checkbox, copy)
      list.append(row)
    }
    for (const item of skipped) {
      const row = make('div', '', 'skip')
      row.append(make('strong', label(item)), make('span', item.problem + ' Kept in the script only.'))
      list.append(row)
    }
    if (inGame) list.append(make('p', inGame + (inGame === 1 ? ' revised line already matches' : ' revised lines already match') + ' the game.'))
    apply.hidden = !pending.length
    if (!pending.length) return
    message.textContent = 'Updates src/games/chopperValley/dialogue.json. Reload Blackwood to see the changes.'
    apply.onclick = async () => {
      if (!selected.size || writing) return
      writing = true
      dialog.querySelectorAll('button, input').forEach(el => { el.disabled = true })
      apply.textContent = 'Applying…'
      try {
        const result = await request({ ...live, changes: Object.fromEntries(selected) })
        for (const [key, text] of selected) {
          const [group, name] = key.split('.')
          live.dialogue[group][name] = text
        }
        live.revision = result.revision
        refresh()
        id('review-title').textContent = 'Dialogue updated'
        help.textContent = 'Applied ' + selected.size + (selected.size === 1 ? ' line' : ' lines') +
          ' to the local game. Reload Blackwood to see the new wording. A job already in progress can keep its earlier brief.'
        list.replaceChildren()
        const plays = new Map([...selected.keys()].map(rehearsal).filter(Boolean))
        if (plays.size) {
          list.append(make('strong', 'Rehearse with a temporary save'))
          for (const [practice, title] of plays) {
            const link = make('a', title + ' ↗')
            link.href = '/chopper-valley/blackwood?practice=' + practice
            link.target = '_blank'
            link.rel = 'noopener'
            list.append(link)
          }
        }
        message.textContent = 'To revert a line, restore it in the script and review the change here.'
        find.hidden = true
        apply.textContent = 'Done'
        apply.onclick = () => dialog.close()
      } catch (error) {
        showError(error)
        apply.hidden = true
      } finally {
        writing = false
        dialog.querySelectorAll('button, input').forEach(el => { el.disabled = false })
      }
    }
  }
  find.onclick = () => { dialog.close(); findLines() }
  dialog.addEventListener('cancel', e => { if (writing) e.preventDefault() })
  id('review').onclick = () => {
    id('review-title').textContent = 'Game edits'
    review()
  }
  if (!offline) request().then(data => {
    if (!live) live = data
    refresh()
  }).catch(() => { /* The review dialog can reconnect after a server restart. */ })
  return { refresh, description, wording }
}
