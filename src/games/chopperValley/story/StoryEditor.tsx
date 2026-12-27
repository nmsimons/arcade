import { tryBooking } from './edition'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import {
  CalendarDays,
  MessageCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Download,
  ListFilter,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Search,
  Undo2,
  Users,
  CalendarRange,
  X,
  ClipboardList,
} from 'lucide-react'
import { IconButton, type Add, type Tools } from './controls'
import { Create } from './Create'
import { PlanPreviewPanel } from './DispatchPlan'
import { DispatchRun } from './DispatchRun'
import { Timeline } from './Timeline'
import { DayDetails, PersonDetails, PersonMissions, MissionDetails } from './Schedule'
import { dayFor, library, names, pad, tabs } from './library'
import { draftRevision, exportDraft, keepDraft, loadSource, previousDraft, rehearse, writeSource, type Source } from './storage'
import { validateStory } from './validate'
import { periods, type Period, type Section, type Selection, type Story } from './schema'
import { NewConversation } from './Conversation'
import { Dialogue, DialoguePreview } from './Dialogue'
import { dialogueIssues, dialogueLibrary, owners, script } from './script'
import './editor.css'
import './planning.css'

const sections = Object.keys(tabs) as Section[]
const icons = {
  missions: ClipboardList,
  days: CalendarDays,
  timeline: CalendarRange,
  cast: Users,
  dialogue: MessageCircle,
}
const pages = {
  days: DayDetails,
  cast: PersonDetails,
  dialogue: Dialogue,
  missions: MissionDetails,
}
const singular = { days: 'Day', cast: 'Person', missions: 'Mission', dialogue: 'Scene' }

function address(): Selection {
  const [section, id, person, moment] = location.hash.slice(1).split('/')
  if (section === 'timeline')
    return {
      section: 'days',
      id: id || '1',
      timeline: Object.hasOwn(names, person) ? person : 'pilot',
      period: Object.hasOwn(periods, moment) ? (moment as Period) : undefined,
    }
  return { section: sections.find((k) => k === section) ?? 'missions', id: id || '' }
}

function indexBook(book: Story) {
  return { ...library(book), dialogue: book.dialogue ? dialogueLibrary(book) : [] }
}

function Inspector({ book, selected }: Pick<Tools, 'book' | 'selected'>) {
  const [running, run] = useState(false)
  if (selected.section === 'dialogue') return <DialoguePreview book={book} selected={selected} />
  if (selected.section === 'cast') return <PersonMissions book={book} id={selected.id} />
  if (selected.section === 'missions') return <PlanPreviewPanel book={book} selected={selected} />
  return (
    <>
      <div className="bw-views">
        <button aria-pressed={!running} onClick={() => run(false)}>Day plan</button>
        <button aria-pressed={running} onClick={() => run(true)}>Try dispatch</button>
      </div>
      {running ? (
        <DispatchRun
          book={book}
          n={Number(selected.id)}
          key={JSON.stringify([book.edition?.nights[Number(selected.id)], book.days[Number(selected.id) - 1].jobs, book.days[Number(selected.id) - 1].calls])}
        />
      ) : (
        <PlanPreviewPanel book={book} selected={selected} />
      )}
    </>
  )
}

function Mark() {
  return (
    <div className="bw-brand">
      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="19" fill="#f1e7c8" />
        <circle cx="25" cy="12" r="6" fill="#ed7d4b" />
        <path fill="#799688" d="M2 22 13 8l6 9 3-3 6 8 4-6 6 8-2 4H4z" />
        <path fill="#244d42" d="m2 23 9-7 9 9 7-5 11 5-4 7L21 38 7 33z" />
        <path fill="#f1e7c8" d="M18 24q12 1 4 4t5 6l-6 2q-12-5-2-8t-1-4" />
      </svg>
      <div>
        Blackwood <span>Story editor</span>
      </div>
    </div>
  )
}

export default function StoryEditor() {
  const [source, set] = useState<Source>()
  const [error, fail] = useState('')
  useEffect(() => {
    const prior = document.title
    document.title = 'Blackwood · Story editor'
    let alive = true
    loadSource()
      .then((data) => {
        if (alive) set(data)
      })
      .catch((e) => {
        if (alive) fail(e.message)
      })
    return () => {
      alive = false
      document.title = prior
    }
  }, [])
  if (!source)
    return (
      <div className="bw-start">
        <Mark />
        {error || 'Opening the story…'}
      </div>
    )
  return <Workspace file={source} />
}

type Snapshot = { book: Story; selected: Selection }
function Workspace({ file }: { file: Source }) {
  const [source, setSource] = useState(file)
  const [draft] = useState(() => previousDraft(file.story))
  const [book, setBook] = useState(draft?.story ?? file.story)
  const [conflict, setConflict] = useState(
    !!draft && draft.revision !== draftRevision(file) && JSON.stringify(draft.story) !== JSON.stringify(file.story),
  )
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [selection, setSelection] = useState(() => {
    const start = address()
    if (!location.hash && book.edition) return { section: 'days' as const, id: '1' }
    if (!start.id) start.id = indexBook(book)[start.section][0]?.id ?? ''
    return start
  })
  const [past, setPast] = useState<Snapshot[]>([])
  const [future, setFuture] = useState<Snapshot[]>([])
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState<Add>()
  const [drawer, showDrawer] = useState(false)
  const [reading, showReading] = useState(false)
  const group = useRef<Element | null>(null)
  const search = useRef<HTMLInputElement>(null)
  const libraryPane = useRef<HTMLDivElement>(null)
  const lists = useMemo(() => indexBook(book), [book])
  const issues = useMemo(() => [...validateStory(book, source.story), ...(book.dialogue ? dialogueIssues(book.dialogue) : [])], [book, source])
  const changed = useMemo(() => JSON.stringify(book) !== JSON.stringify(source.story), [book, source])
  const selected =
    lists[selection.section].find((e) => e.id === selection.id) ?? lists[selection.section][0] ?? lists.days[0]
  const { section, id } = selected
  const { period } = selection
  const timeline = selection.timeline && (selection.timeline === 'pilot' || book.cast[selection.timeline]) ? selection.timeline : undefined
  const focus = section + '/' + id
  const list = lists[section]
  const cursor = list.indexOf(selected)
  const term = query.toLowerCase().trim()
  const results = term ? sections.flatMap((k) => lists[k]).filter((e) => e.search.includes(term)) : list
  const sceneDay = book.conversations?.[id]?.start?.day ?? parseInt(script.find(s => s.id === id)?.day ?? '')
  const arrival = section === 'dialogue' && sceneDay === 0
  const page = section !== 'dialogue' ? dayFor(book, selected) :
    sceneDay > 0 && sceneDay <= book.days.length ? sceneDay : undefined
  const Page = pages[section]
  // Pin the opening job, even when its first scheduled day changes or
  // a call moves ahead of it. A reload should reopen the same draft.
  useEffect(() => {
    if (!location.hash && !timeline) history.replaceState(history.state, '', '#' + section + '/' + id)
  }, [section, id, timeline])
  const go: Tools['go'] = (section, id, timeline, period) => {
    location.hash = timeline
      ? 'timeline/' + id + '/' + timeline + (period ? '/' + period : '')
      : section + '/' + id
    setSelection({ section, id, timeline, period })
    setQuery('')
    showDrawer(false)
    showReading(false)
    group.current = null
  }
  const edit: Tools['edit'] = (change) => {
    const next = structuredClone(book)
    change(next)
    const current = document.activeElement
    const input = current?.matches('input, textarea') ? current : null
    if (!input || group.current !== input)
      setPast([...past.slice(-49), { book, selected: { section, id, timeline, period } }])
    group.current = input
    setBook(next)
    setFuture([])
    setMessage('')
  }
  function restore(step: Snapshot) {
    setBook(step.book)
    go(step.selected.section, step.selected.id, step.selected.timeline, step.selected.period)
    setMessage('')
  }
  function undo() {
    if (!past.length) return
    setFuture([{ book, selected: { section, id, timeline, period } }, ...future])
    setPast(past.slice(0, -1))
    restore(past[past.length - 1])
  }
  function redo() {
    if (!future.length) return
    setPast([...past, { book, selected: { section, id, timeline, period } }])
    setFuture(future.slice(1))
    restore(future[0])
  }
  const canSave = changed && !busy && !issues.length && !conflict
  async function save() {
    if (!canSave) return
    setBusy(true)
    setMessage('')
    group.current = null
    try {
      setSource(await writeSource(source, book))
    } catch (e) {
      const msg = (e as Error).message
      if (msg.includes('changed')) setConflict(true)
      else setMessage(msg)
    } finally {
      setBusy(false)
    }
  }
  function reload() {
    if (changed && !confirm('Discard your edits in this tab and read the story from disk?')) return
    keepDraft()
    location.reload()
  }
  const followLink = useEffectEvent(() => {
    const next = address()
    // An explicit section click has already selected its item and, on a
    // small screen, opened the library. Only external links need routing.
    if (
      selection.section === next.section &&
      selection.id === next.id &&
      selection.timeline === next.timeline &&
      selection.period === next.period
    )
      return
    setSelection(next)
    setQuery('')
    showDrawer(false)
    showReading(false)
    group.current = null
  })
  useEffect(() => {
    const listen = () => followLink()
    window.addEventListener('hashchange', listen)
    return () => window.removeEventListener('hashchange', listen)
  }, [])
  const warn = useEffectEvent(() => setMessage('Draft storage unavailable. Save before closing this tab.'))
  useEffect(() => {
    if (
      !keepDraft(
        changed ? { revision: conflict ? (draft?.revision ?? '') : draftRevision(source), story: book } : undefined,
      ) &&
      changed
    )
      warn()
    if (!changed) return
    const leave = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', leave)
    return () => window.removeEventListener('beforeunload', leave)
  }, [changed, book, source, conflict, draft])
  useEffect(() => {
    libraryPane.current?.querySelector('[aria-current=page]')?.scrollIntoView({ block: 'nearest' })
  }, [focus, drawer])
  const shortcut = useEffectEvent((e: KeyboardEvent) => {
    if (adding) return
    if (!e.metaKey && !e.ctrlKey) {
      if (e.key === 'Escape') {
        showDrawer(false)
        showReading(false)
        setQuery('')
      }
      return
    }
    if (e.key.toLowerCase() === 's') {
      e.preventDefault()
      void save()
    }
    if (e.key.toLowerCase() === 'z') {
      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
    }
    if (e.key.toLowerCase() === 'k') {
      e.preventDefault()
      if (timeline) {
        document.querySelector<HTMLInputElement>('.bw-calendar input[type="search"]')?.focus()
        return
      }
      showDrawer(true)
      requestAnimationFrame(() => search.current?.focus())
    }
  })
  useEffect(() => {
    const listener = (e: KeyboardEvent) => shortcut(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
  const tools = { book, selected, edit, create: setAdding, go }
  const first = issues[0]
  const problem = first?.section === 'dialogue' && owners.has(first.id)
    ? { ...first, id: owners.get(first.id)! } : first
  return (
    <main className="bw-editor" data-drawer={drawer} data-reading={reading}>
      <header className="bw-top">
        <Mark />
        <nav aria-label="Story sections">
          {(Object.keys(icons) as (keyof typeof icons)[]).map((key) => {
            if (key === 'dialogue' && !book.dialogue) return null
            const Icon = icons[key]
            return (
              <button
                key={key}
                aria-pressed={timeline ? key === 'timeline' : key === section}
                onClick={() => {
                  if (key === 'timeline')
                    return go('days', String(page || 1), timeline ?? (section === 'cast' ? id : 'pilot'))
                  if (key === 'days') go(key, String(page || 1))
                  else if (lists[key].length) go(key, lists[key][0].id)
                  if (window.innerWidth <= 760) showDrawer(true)
                }}
              >
                <Icon size={16} />
                {key === 'timeline' ? 'Timeline' : tabs[key]}
              </button>
            )
          })}
        </nav>
        <div className="bw-actions">
          <IconButton title="Undo" click={undo} disabled={!past.length}>
            <Undo2 size={17} />
          </IconButton>
          <IconButton title="Redo" click={redo} disabled={!future.length}>
            <Redo2 size={17} />
          </IconButton>
          <button className="bw-save" onClick={save} disabled={!canSave} title="Save the story and game dialogue (⌘ / Ctrl S)">
            {changed ? <Save size={16} /> : <Check size={16} />}
            {busy ? 'Saving' : changed ? 'Save' : 'Saved'}
          </button>
          {(page || arrival || section === 'missions') && (
            <button
              className="bw-primary"
              title="Play this draft in a new tab with a separate save"
              onClick={() => {
                try {
                  if (arrival) rehearse(book, 0)
                  else if (page) rehearse(book, page)
                  else if (book.edition) {
                    const trial = tryBooking(book, id)
                    const problem = validateStory(trial.book)[0]
                    if (problem) throw Error(problem.message)
                    rehearse(trial.book, trial.date)
                  } else {
                    // Give an unscheduled draft a private test day.
                    const day = { title: book.missions[id].title, jobs: [id], note: '' }
                    rehearse({ ...book, days: [...book.days, day] }, book.days.length + 1)
                  }
                } catch (e) {
                  setMessage((e as Error).message)
                }
              }}
              disabled={!!problem}
            >
              <Play size={14} fill="currentColor" />
              {arrival ? 'Play arrival' : page ? 'Play day ' + page : 'Try mission'}
            </button>
          )}
        </div>
      </header>
      {(conflict || message || problem) && (
        <div className="bw-alert" role="alert">
          <CircleAlert size={17} />
          {conflict ? (
            <>
              The file changed on disk. Download your draft before reloading.
              <button onClick={() => exportDraft(book)}>
                <Download size={14} />
                Download draft
              </button>
              <button onClick={reload}>Reload file</button>
            </>
          ) : message ? (
            <>
              {message}
              <IconButton title="Dismiss" click={() => setMessage('')}>
                <X size={16} />
              </IconButton>
            </>
          ) : (
            problem && (
              <>
                <button onClick={() => go(problem.section, problem.id, problem.timeline, problem.period)}>
                  {lists[problem.section].find((e) => e.id === problem.id)?.title || tabs[problem.section]}
                </button>
                {problem.message}
                {issues.length > 1 && <span>+{issues.length - 1} more</span>}
              </>
            )
          )}
        </div>
      )}
      {timeline ? (
        <Timeline tools={tools} person={timeline} period={period} />
      ) : (
        <div className="bw-shell">
          <aside className="bw-library" aria-label="Story library">
            <div className="bw-heading">
              <h2>
                {term ? 'Results' : tabs[section]} <small>{results.length}</small>
              </h2>
              {(section === 'missions' || section === 'days' && !book.edition) && (
                <button className="bw-add" onClick={() => setAdding({ section })}>
                  <Plus size={15} />
                  New {singular[section].toLowerCase()}
                </button>
              )}
            </div>
            {section === 'dialogue' && <NewConversation tools={tools} day={page} />}
            <label className="bw-search">
              <Search size={16} />
              <input
                type="search"
                ref={search}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search the story"
                placeholder="Search the story…"
              />
              {!term && <kbd>⌘ K</kbd>}
            </label>
            <div className="bw-list" ref={libraryPane}>
              {results.map((e) => (
                <a
                  key={e.section + '/' + e.id}
                  href={'#' + e.section + '/' + e.id}
                  aria-current={selected === e ? 'page' : undefined}
                  onClick={(event) => {
                    if (event.metaKey || event.ctrlKey) return
                    event.preventDefault()
                    go(e.section, e.id)
                  }}
                >
                  {e.section === 'days' && <span className="bw-number">{pad(Number(e.id))}</span>}
                  <span>
                    <b>{e.title || 'Untitled'}</b>
                    <small>
                      {term && singular[e.section] + ' · '}
                      {e.sub}
                    </small>
                  </span>
                </a>
              ))}
              {!results.length && <p>No matches for “{query}”.</p>}
            </div>
            <footer>
              <span>{changed ? 'Unsaved changes' : book.edition ? 'Summer · 60 days' : 'Original schedule'}</span>
              <a className="bw-link" href={book.edition ? '?classic' : '?summer'} target="_blank" rel="noreferrer">{book.edition ? 'Original ↗' : 'Summer ↗'}</a>
              <IconButton title="Download story" click={() => exportDraft(book)}>
                <Download size={15} />
              </IconButton>
              <IconButton title="Reload from disk" click={reload}>
                <RotateCcw size={15} />
              </IconButton>
            </footer>
          </aside>
          <div className="bw-paper" key={focus}>
            <div className="bw-inner">
              <div className="bw-pager">
                <button className="bw-show-list" onClick={() => showDrawer(true)}>
                  <ListFilter size={16} />
                  {tabs[section]}
                </button>
                <span className="bw-cap">
                  {singular[section]} {pad(cursor + 1)} / {pad(list.length)}
                </span>
                <button className="bw-show-reader" onClick={() => showReading(true)}>
                  <ListFilter size={16} />
                  Preview
                </button>
                <IconButton
                  title="Previous"
                  click={() => go(section, list[cursor - 1].id)}
                  disabled={cursor === 0}
                >
                  <ChevronLeft size={17} />
                </IconButton>
                <IconButton
                  title="Next"
                  click={() => go(section, list[cursor + 1].id)}
                  disabled={cursor === list.length - 1}
                >
                  <ChevronRight size={17} />
                </IconButton>
              </div>
              <Page {...tools} />
            </div>
          </div>
          <div className="bw-side" key={'read-' + focus}>
            <button className="bw-hide" onClick={() => showReading(false)}>
              <X size={15} />
              Close preview
            </button>
            <Inspector book={book} selected={selected} />
          </div>
          <button
            className="bw-outside"
            aria-label="Close panel"
            onClick={() => {
              showDrawer(false)
              showReading(false)
            }}
          />
        </div>
      )}
      {adding && <Create tools={tools} target={adding} close={() => setAdding(undefined)} />}
    </main>
  )
}
