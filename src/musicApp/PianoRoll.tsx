import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { DRUM_NOTES, LOOP_BARS, MAX_LOOP_BARS, STEPS_PER_BAR } from '../music/musicPreset'
import type { Note, Track } from '../music/musicPreset'
import type { MusicEngine } from '../music/musicEngine'
import { NOTE_NAMES, SCALES } from '../music/musicTheory'
import type { ScaleName } from '../music/musicTheory'
import { AutomationLane } from './AutomationLane'
import { CheckControl, Picker, RangeControl } from './EditorControls'
import { Button } from '@/components/ui/button'

/** A looping clip editor for one track (MusicApp.tsx), with its automation lane underneath (AutomationLane.tsx). Click an empty cell to draw a note and drag to set its
 * length; drag a note to move it, its right edge to resize it, Alt-drag to copy it; double-click or right-click to
 * delete. With a note selected: arrows nudge and transpose (Shift: an octave), Delete removes, Cmd/Ctrl+D copies. */
const ROW = 16, KEYS = 88, HIGH = 96, LOW = 24
const GRIDS = [{ steps: 1, label: '1/16' }, { steps: 2, label: '1/8' }, { steps: 4, label: '1/4' }, { steps: 8, label: '1/2' }, { steps: 16, label: '1 bar' }] as const
const BLACK = new Set([1, 3, 6, 8, 10])
const noteName = (pitch: number) => `${NOTE_NAMES[pitch % 12]}${Math.floor(pitch / 12) - 1}`
const sameNote = (a: Note, b: Note) => a.pitch === b.pitch && a.start === b.start
const sorted = (notes: Note[]) => [...notes].sort((a, b) => a.start - b.start || a.pitch - b.pitch)
interface Drag { mode: 'move' | 'resize'; index: number; x: number; y: number; original: Note; notes: Note[]; changed: boolean }

export function PianoRoll({ track, index, root, scale, engine, onPreview, onChange }: {
  track: Track; index: number; root: number; scale: ScaleName
  engine: () => MusicEngine | null
  onPreview: (pitch: number, velocity: number) => void
  onChange: (values: Partial<Track>) => void
}) {
  const [grid, setGrid] = useState(1)
  const [stepWidth, setStepWidth] = useState(14)
  const [fold, setFold] = useState(false)
  const [selected, setSelected] = useState<Note | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [scrollLeft, setScrollLeft] = useState(0)
  const downs = useRef<boolean[]>([]), scroller = useRef<HTMLDivElement>(null), lanes = useRef<HTMLDivElement>(null), playhead = useRef<HTMLDivElement>(null), dragRef = useRef<Drag | null>(null)
  const drums = track.instrument === 'drums', loop = track.loopBars * STEPS_PER_BAR
  const notes = drag?.notes ?? track.notes

  const rows = useMemo(() => {
    if (drums) return DRUM_NOTES.map(d => ({ pitch: d.pitch, label: d.name, black: false, inScale: true, tonic: d.pitch === 36 }))
    const steps: readonly number[] = SCALES[scale], used = new Set(track.notes.map(n => n.pitch)), all = []
    for (let pitch = HIGH; pitch >= LOW; pitch--) {
      const degree = ((pitch - root) % 12 + 12) % 12, inScale = steps.includes(degree)
      if (fold && !inScale && !used.has(pitch)) continue
      all.push({ pitch, label: pitch % 12 === 0 || fold ? noteName(pitch) : '', black: BLACK.has(pitch % 12), inScale, tonic: degree === 0 })
    }
    return all
  }, [drums, scale, root, fold, track.notes])
  const rowOf = useMemo(() => new Map(rows.map((r, i) => [r.pitch, i])), [rows])
  const selectedIndex = selected ? notes.findIndex(n => sameNote(n, selected)) : -1
  const outside = track.notes.filter(n => n.start >= loop).length

  // Bring the clip's notes into view when another track is opened.
  useLayoutEffect(() => {
    const box = scroller.current
    if (!box) return
    const placed = track.notes.map(n => rowOf.get(n.pitch)).filter((r): r is number => r !== undefined)
    const centre = placed.length ? (Math.min(...placed) + Math.max(...placed)) / 2 : rowOf.get(60) ?? rows.length / 2
    box.scrollTop = Math.max(0, (centre + 1) * ROW - box.clientHeight / 2)
    setSelected(null)
  // Only on opening a track or changing its rows' layout, not on every edit.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, drums, fold])

  // The playhead follows the clip's own loop.
  useEffect(() => {
    let frame = 0
    const draw = () => {
      const e = engine(), line = playhead.current
      if (line) {
        const at = e?.playing ? e.position() : null
        line.style.display = at ? 'block' : 'none'
        if (at) line.style.transform = `translateX(${((at.bar * STEPS_PER_BAR + at.step) % loop) * stepWidth}px)`
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [engine, loop, stepWidth])

  const commit = (next: Note[], select?: Note | null) => {
    onChange({ notes: sorted(next) })
    if (select !== undefined) setSelected(select)
  }
  const at = (e: ReactPointerEvent) => {
    const box = lanes.current!.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }

  const pointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const { x, y } = at(e), row = Math.floor(y / ROW), target = (e.target as HTMLElement).closest<HTMLElement>('[data-note]')
    if (row < 0 || row >= rows.length || x < 0) return
    e.currentTarget.setPointerCapture(e.pointerId); scroller.current?.focus({ preventScroll: true })
    // Whether each of the last two presses drew a note: a double-click whose first press drew deletes nothing.
    downs.current = [downs.current.at(-1) ?? false, !target]
    let list = [...track.notes], i: number, mode: Drag['mode']
    if (target) {
      i = Number(target.dataset.note)
      const note = list[i], right = (note.start + note.length) * stepWidth
      mode = x > right - Math.min(8, note.length * stepWidth / 3) ? 'resize' : 'move'
      if (e.altKey && mode === 'move') { list = [...list, { ...note }]; i = list.length - 1 }
      onPreview(note.pitch, note.velocity)
    } else {
      const start = Math.min(loop - 1, Math.floor(x / stepWidth / grid) * grid), pitch = rows[row].pitch
      list = [...list, { pitch, start, length: Math.min(grid, loop - start), velocity: selected?.velocity ?? .8 }]
      i = list.length - 1; mode = 'resize'
      onPreview(pitch, .8)
    }
    const next: Drag = { mode, index: i, x, y, original: list[i], notes: list, changed: !target || e.altKey }
    dragRef.current = next; setDrag(next); setSelected(list[i])
  }
  const pointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current
    if (!d) return
    const { x, y } = at(e), steps = Math.round((x - d.x) / stepWidth / grid) * grid, o = d.original
    let note: Note
    if (d.mode === 'resize') note = { ...o, length: Math.max(1, Math.min(loop - o.start + 64, o.length + steps)) }
    else {
      const row = Math.max(0, Math.min(rows.length - 1, (rowOf.get(o.pitch) ?? 0) + Math.round((y - d.y) / ROW)))
      note = { ...o, start: Math.max(0, Math.min(loop - 1, o.start + steps)), pitch: rows[row].pitch }
      if (note.pitch !== d.notes[d.index].pitch) onPreview(note.pitch, note.velocity)
    }
    if (sameNote(note, d.notes[d.index]) && note.length === d.notes[d.index].length) return
    const notes = d.notes.map((n, k) => k === d.index ? note : n), next = { ...d, notes, changed: true }
    dragRef.current = next; setDrag(next); setSelected(note)
  }
  const pointerUp = () => {
    const d = dragRef.current
    dragRef.current = null; setDrag(null)
    if (d?.changed) commit(d.notes, d.notes[d.index])
  }
  const remove = (i: number) => { commit(track.notes.filter((_, k) => k !== i), null) }
  /** The note under the pointer. Found by position, as the lanes hold the pointer while it is down. */
  const noteAt = (e: { clientX: number; clientY: number }) => {
    const box = lanes.current!.getBoundingClientRect(), step = (e.clientX - box.left) / stepWidth, row = Math.floor((e.clientY - box.top) / ROW)
    return track.notes.findIndex(n => rowOf.get(n.pitch) === row && n.start <= step && step < n.start + n.length && n.start < loop)
  }

  const keyDown = (e: ReactKeyboardEvent) => {
    if (selectedIndex < 0 || drag) return
    const note = notes[selectedIndex]
    const replace = (changed: Note) => { e.preventDefault(); commit(notes.map((n, k) => k === selectedIndex ? changed : n), changed) }
    const shift = (rowsBy: number) => {
      const row = (rowOf.get(note.pitch) ?? 0) - rowsBy, pitch = drums || fold ? rows[Math.max(0, Math.min(rows.length - 1, row))].pitch : note.pitch + rowsBy
      if (pitch < LOW || pitch > HIGH) return
      replace({ ...note, pitch }); onPreview(pitch, note.velocity)
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(selectedIndex) }
    else if (e.key === 'ArrowUp') shift(e.shiftKey && !drums && !fold ? 12 : 1)
    else if (e.key === 'ArrowDown') shift(e.shiftKey && !drums && !fold ? -12 : -1)
    else if (e.key === 'ArrowLeft') replace({ ...note, start: Math.max(0, note.start - grid) })
    else if (e.key === 'ArrowRight') replace({ ...note, start: Math.min(loop - 1, note.start + grid) })
    else if (e.key === 'Escape') setSelected(null)
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
      e.preventDefault()
      const copy = { ...note, start: Math.min(loop - 1, note.start + note.length) }
      commit([...notes, copy], copy)
    }
  }

  const duplicateLoop = () => {
    if (track.loopBars >= MAX_LOOP_BARS) return
    const inLoop = track.notes.filter(n => n.start < loop)
    onChange({ loopBars: track.loopBars * 2, notes: sorted([...inLoop, ...inLoop.map(n => ({ ...n, start: n.start + loop }))]) })
  }
  const width = loop * stepWidth, beat = stepWidth * 4, bar = stepWidth * STEPS_PER_BAR
  const lines = {
    width, height: rows.length * ROW,
    backgroundImage: ['rgba(48,60,54,.45)', 'rgba(48,60,54,.2)', 'rgba(48,60,54,.08)'].map(c => `linear-gradient(to right, ${c} 1px, transparent 1px)`).join(', '),
    backgroundSize: `${bar}px 100%, ${beat}px 100%, ${stepWidth * grid}px 100%`,
  }

  return <section className="piano-roll" aria-label={`${track.name} clip`}>
    <div className="piano-roll-toolbar">
      <span className="piano-roll-field">Loop <Picker<number> label="Loop" value={track.loopBars} options={LOOP_BARS.map(b => ({ value: b, label: `${b} bar${b === 1 ? '' : 's'}` }))} onChange={loopBars => onChange({ loopBars })} /></span>
      <span className="piano-roll-field">Grid <Picker<number> label="Grid" value={grid} options={GRIDS.map(g => ({ value: g.steps, label: g.label }))} onChange={setGrid} /></span>
      <span className="piano-roll-field">Zoom <RangeControl label="Zoom" className="w-24" value={stepWidth} min={8} max={40} step={1} onChange={setStepWidth} /></span>
      {!drums && <CheckControl checked={fold} onCheckedChange={setFold}>Fold to scale</CheckControl>}
      <Button type="button" variant="outline" size="sm" onClick={duplicateLoop} disabled={track.loopBars >= MAX_LOOP_BARS}>Duplicate loop</Button>
      <Button type="button" variant="outline" size="sm" onClick={() => commit([], null)} disabled={!track.notes.length}>Clear</Button>
      <span className="piano-roll-field piano-roll-velocity">Velocity <RangeControl label="Velocity" className="w-24" min={.05} max={1} step={.05} disabled={selectedIndex < 0}
        value={selectedIndex >= 0 ? notes[selectedIndex].velocity : .8}
        onChange={v => { const n = notes[selectedIndex]; commit(notes.map((m, k) => k === selectedIndex ? { ...n, velocity: v } : m), { ...n, velocity: v }) }} /></span>
      <span className="piano-roll-count">{track.notes.length} note{track.notes.length === 1 ? '' : 's'}{outside ? `, ${outside} past the loop end` : ''}</span>
    </div>
    <div className="piano-roll-scroll" ref={scroller} tabIndex={0} onKeyDown={keyDown} onScroll={e => setScrollLeft(e.currentTarget.scrollLeft)}>
      <div className="piano-roll-inner" style={{ width: KEYS + width }}>
        <div className="piano-roll-ruler" style={{ width: KEYS + width }}>
          <div className="piano-roll-corner" style={{ width: KEYS }} />
          {Array.from({ length: track.loopBars }, (_, b) => <span key={b} style={{ left: KEYS + b * bar, width: bar }}>{b + 1}</span>)}
        </div>
        <div className="piano-roll-body">
          <div className="piano-roll-keys" style={{ width: KEYS }}>
            {rows.map(r => <button type="button" key={r.pitch} tabIndex={-1} style={{ height: ROW }}
              className={`${r.black ? 'is-black' : ''}${r.tonic ? ' is-tonic' : ''}`} onPointerDown={() => onPreview(r.pitch, .8)}>{r.label}</button>)}
          </div>
          <div className="piano-roll-lanes" ref={lanes} style={{ width, height: rows.length * ROW }}
            onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp}
            onDoubleClick={e => { const i = noteAt(e); if (i >= 0 && !downs.current[0]) remove(i) }}
            onContextMenu={e => { const i = noteAt(e); if (i >= 0) { e.preventDefault(); remove(i) } }}>
            {rows.map((r, i) => <div key={r.pitch} className={`piano-roll-row${r.black ? ' is-black' : ''}${!drums && r.inScale ? ' in-scale' : ''}${r.tonic && !drums ? ' is-tonic' : ''}`} style={{ top: i * ROW, height: ROW }} />)}
            <div className="piano-roll-lines" style={lines} />
            {notes.map((n, i) => {
              const row = rowOf.get(n.pitch)
              if (row === undefined || n.start >= loop) return null
              return <div key={i} data-note={i} className={`piano-roll-note${i === selectedIndex ? ' is-selected' : ''}`}
                style={{ left: n.start * stepWidth, top: row * ROW + 1, width: Math.max(4, n.length * stepWidth - 1), height: ROW - 2, opacity: .45 + .55 * n.velocity }}
 />
            })}
            <div className="piano-roll-playhead" ref={playhead} />
          </div>
        </div>
      </div>
    </div>
    <AutomationLane key={index} track={track} stepWidth={stepWidth} grid={grid} keys={KEYS} scrollLeft={scrollLeft} engine={engine}
      onChange={automation => onChange({ automation })} />
  </section>
}
