import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { ChevronsDownUp, ChevronsUpDown, MoveHorizontal, ZoomIn, ZoomOut } from 'lucide-react'
import { DRUM_NOTES, MAX_LOOP_BARS, STEPS_PER_BAR } from '../music/musicPreset'
import type { Clip, Note, Track } from '../music/musicPreset'
import { NOTE_NAMES, SCALES } from '../music/musicTheory'
import type { ScaleName } from '../music/musicTheory'
import { AutomationLane } from './AutomationLane'
import { CheckControl, ColorPicker, Picker, RangeControl } from './EditorControls'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Toggle } from '@/components/ui/toggle'

/** The selected clip's editor (MusicApp.tsx), with its automation lane underneath (AutomationLane.tsx). Click an
 * empty cell to draw a note and drag to set its length; drag a note to move it, its right edge to resize it, Alt-drag
 * to copy it; double-click or right-click to delete. With a note selected: arrows nudge and transpose (Shift: an
 * octave), Delete removes, Cmd/Ctrl+D copies. It opens fitted to its width; zoom with the buttons or Cmd/Ctrl+wheel
 * (a trackpad pinch), and Alt as well for the rows' height. */
const KEYS = 88, HIGH = 96, LOW = 24
const MIN_STEP = 2, MAX_STEP = 64, MIN_ROW = 8, MAX_ROW = 30
const GRIDS = [{ steps: 1, label: '1/16' }, { steps: 2, label: '1/8' }, { steps: 4, label: '1/4' }, { steps: 8, label: '1/2' }, { steps: 16, label: '1 bar' }] as const
const BARS = Array.from({ length: MAX_LOOP_BARS }, (_, i) => ({ value: i + 1, label: `${i + 1} bar${i ? 's' : ''}` }))
const BLACK = new Set([1, 3, 6, 8, 10])
const noteName = (pitch: number) => `${NOTE_NAMES[pitch % 12]}${Math.floor(pitch / 12) - 1}`
const sameNote = (a: Note, b: Note) => a.pitch === b.pitch && a.start === b.start
const sorted = (notes: Note[]) => [...notes].sort((a, b) => a.start - b.start || a.pitch - b.pitch)
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
interface Drag { mode: 'move' | 'resize'; index: number; x: number; y: number; original: Note; notes: Note[]; changed: boolean }

export function PianoRoll({ clip, clipKey, track, trackColor, root, scale, position, onPreview, onChange }: {
  clip: Clip
  /** Which slot the clip is in: opening another fits it to the width again and finds its notes. */
  clipKey: string
  track: Track
  /** The track's colour, the clip's own unless it has one. */
  trackColor: string
  root: number; scale: ScaleName
  /** The clip's step now, if it is playing. */
  position: () => number | null
  onPreview: (pitch: number, velocity: number) => void
  onChange: (values: Partial<Clip>) => void
}) {
  const [grid, setGrid] = useState(1)
  const [stepWidth, setStepWidth] = useState(14)
  const [rowHeight, setRowHeight] = useState(14)
  /** Whether the zoom follows the editor's width, as it does until zoomed by hand. */
  const [fit, setFit] = useState(true)
  const [fold, setFold] = useState(false)
  const [envelopes, setEnvelopes] = useState(() => !!clip.automation)
  const [selected, setSelected] = useState<Note | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [scrollLeft, setScrollLeft] = useState(0)
  const downs = useRef<boolean[]>([]), scroller = useRef<HTMLDivElement>(null), lanes = useRef<HTMLDivElement>(null), playhead = useRef<HTMLDivElement>(null), dragRef = useRef<Drag | null>(null)
  const drums = track.instrument === 'drums', loop = clip.bars * STEPS_PER_BAR
  const color = clip.color ?? trackColor
  const notes = drag?.notes ?? clip.notes

  const rows = useMemo(() => {
    if (drums) return DRUM_NOTES.map(d => ({ pitch: d.pitch, label: d.name, black: false, inScale: true, tonic: d.pitch === 36 }))
    const steps: readonly number[] = SCALES[scale], used = new Set(clip.notes.map(n => n.pitch)), all = []
    for (let pitch = HIGH; pitch >= LOW; pitch--) {
      const degree = ((pitch - root) % 12 + 12) % 12, inScale = steps.includes(degree)
      if (fold && !inScale && !used.has(pitch)) continue
      all.push({ pitch, label: pitch % 12 === 0 || fold ? noteName(pitch) : '', black: BLACK.has(pitch % 12), inScale, tonic: degree === 0 })
    }
    return all
  }, [drums, scale, root, fold, clip.notes])
  const rowOf = useMemo(() => new Map(rows.map((r, i) => [r.pitch, i])), [rows])
  const selectedIndex = selected ? notes.findIndex(n => sameNote(n, selected)) : -1
  const outside = clip.notes.filter(n => n.start >= loop).length

  // Fitted, the whole clip fills the editor's width, and follows it as the panel is resized.
  useLayoutEffect(() => {
    const box = scroller.current
    if (!box || !fit) return
    const fitWidth = () => setStepWidth(clamp((box.clientWidth - KEYS) / loop, MIN_STEP, MAX_STEP))
    fitWidth()
    const observer = new ResizeObserver(fitWidth)
    observer.observe(box)
    return () => observer.disconnect()
  }, [fit, loop])
  // Another clip opens fitted, with its notes in view.
  useLayoutEffect(() => {
    setFit(true); setSelected(null); setEnvelopes(!!clip.automation)
  // Only on opening a clip.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipKey])
  useLayoutEffect(() => {
    const box = scroller.current
    if (!box) return
    const placed = clip.notes.map(n => rowOf.get(n.pitch)).filter((r): r is number => r !== undefined)
    const centre = placed.length ? (Math.min(...placed) + Math.max(...placed)) / 2 : rowOf.get(60) ?? rows.length / 2
    box.scrollTop = Math.max(0, (centre + 1) * rowHeight - box.clientHeight / 2)
  // Only on opening a clip or changing its rows' layout, not on every edit.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipKey, drums, fold])

  /** Zoom by a factor about a point of the editor (by default its middle), keeping that point where it is. */
  const zoom = (factor: number, rowsToo = false, at?: { x: number; y: number }) => {
    const box = scroller.current
    if (!box) return
    const x = at?.x ?? box.clientWidth / 2, y = at?.y ?? box.clientHeight / 2
    if (rowsToo) {
      const next = clamp(Math.round(rowHeight * factor), MIN_ROW, MAX_ROW)
      if (next === rowHeight) return
      const top = (box.scrollTop + y) * next / rowHeight - y
      setRowHeight(next); requestAnimationFrame(() => { box.scrollTop = top })
      return
    }
    const next = clamp(stepWidth * factor, MIN_STEP, MAX_STEP), into = Math.max(0, x - KEYS)
    const left = (box.scrollLeft + into) * next / stepWidth - into
    setFit(false); setStepWidth(next); requestAnimationFrame(() => { box.scrollLeft = left })
  }
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  // Cmd/Ctrl+wheel zooms (a trackpad pinch arrives as one); with Alt too, the rows' height. Not passive, to keep the
  // page from zooming.
  useEffect(() => {
    const box = scroller.current
    if (!box) return
    const wheel = (e: WheelEvent) => {
      if (!e.metaKey && !e.ctrlKey) return
      e.preventDefault()
      const rect = box.getBoundingClientRect(), delta = e.deltaY || e.deltaX
      zoomRef.current(Math.exp(-delta * .01), e.altKey, { x: e.clientX - rect.left, y: e.clientY - rect.top })
    }
    box.addEventListener('wheel', wheel, { passive: false })
    return () => box.removeEventListener('wheel', wheel)
  }, [])

  // The playhead follows the clip while it plays.
  useEffect(() => {
    let frame = 0
    const draw = () => {
      const line = playhead.current, step = position()
      if (line) {
        line.style.display = step === null ? 'none' : 'block'
        if (step !== null) line.style.transform = `translateX(${step * stepWidth}px)`
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [position, stepWidth])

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
    const { x, y } = at(e), row = Math.floor(y / rowHeight), target = (e.target as HTMLElement).closest<HTMLElement>('[data-note]')
    if (row < 0 || row >= rows.length || x < 0) return
    e.currentTarget.setPointerCapture(e.pointerId); scroller.current?.focus({ preventScroll: true })
    // Whether each of the last two presses drew a note: a double-click whose first press drew deletes nothing.
    downs.current = [downs.current.at(-1) ?? false, !target]
    let list = [...clip.notes], i: number, mode: Drag['mode']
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
      const row = clamp((rowOf.get(o.pitch) ?? 0) + Math.round((y - d.y) / rowHeight), 0, rows.length - 1)
      note = { ...o, start: clamp(o.start + steps, 0, loop - 1), pitch: rows[row].pitch }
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
  const remove = (i: number) => { commit(clip.notes.filter((_, k) => k !== i), null) }
  /** The note under the pointer. Found by position, as the lanes hold the pointer while it is down. */
  const noteAt = (e: { clientX: number; clientY: number }) => {
    const box = lanes.current!.getBoundingClientRect(), step = (e.clientX - box.left) / stepWidth, row = Math.floor((e.clientY - box.top) / rowHeight)
    return clip.notes.findIndex(n => rowOf.get(n.pitch) === row && n.start <= step && step < n.start + n.length && n.start < loop)
  }

  const keyDown = (e: ReactKeyboardEvent) => {
    if (selectedIndex < 0 || drag) return
    const note = notes[selectedIndex]
    const replace = (changed: Note) => { e.preventDefault(); commit(notes.map((n, k) => k === selectedIndex ? changed : n), changed) }
    const shift = (rowsBy: number) => {
      const row = (rowOf.get(note.pitch) ?? 0) - rowsBy, pitch = drums || fold ? rows[clamp(row, 0, rows.length - 1)].pitch : note.pitch + rowsBy
      if (pitch < LOW || pitch > HIGH) return
      replace({ ...note, pitch }); onPreview(pitch, note.velocity)
    }
    e.stopPropagation()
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
    if (clip.bars * 2 > MAX_LOOP_BARS) return
    const inLoop = clip.notes.filter(n => n.start < loop)
    onChange({ bars: clip.bars * 2, notes: sorted([...inLoop, ...inLoop.map(n => ({ ...n, start: n.start + loop }))]) })
  }
  const width = loop * stepWidth, beat = stepWidth * 4, bar = stepWidth * STEPS_PER_BAR
  // Bar numbers thin out as the bars narrow.
  const labelEvery = bar >= 28 ? 1 : bar >= 14 ? 2 : 4
  const lines = {
    width, height: rows.length * rowHeight,
    backgroundImage: ['rgba(48,60,54,.45)', 'rgba(48,60,54,.2)', 'rgba(48,60,54,.08)'].map(c => `linear-gradient(to right, ${c} 1px, transparent 1px)`).join(', '),
    // The finest lines go once they would crowd.
    backgroundSize: `${bar}px 100%, ${beat}px 100%, ${stepWidth * grid >= 4 ? stepWidth * grid : beat}px 100%`,
  }

  return <section className="piano-roll" aria-label={`${track.name} clip`} style={{ '--clip': color } as CSSProperties}>
    <div className="piano-roll-toolbar">
      <ColorPicker label="Clip colour" color={color} own={!!clip.color} fallbackLabel="The track’s colour" onChange={c => onChange({ color: c })} />
      <Input aria-label="Clip name" className="h-7 w-36 bg-background" placeholder={`${clip.bars} bar${clip.bars === 1 ? '' : 's'}`} value={clip.name ?? ''}
        onChange={e => onChange({ name: e.target.value || undefined })} />
      <span className="piano-roll-field">Length <Picker<number> label="Length" value={clip.bars} options={BARS} onChange={bars => onChange({ bars })} /></span>
      <span className="piano-roll-field">Grid <Picker<number> label="Grid" value={grid} options={GRIDS.map(g => ({ value: g.steps, label: g.label }))} onChange={setGrid} /></span>
      {!drums && <CheckControl checked={fold} onCheckedChange={setFold}>Fold</CheckControl>}
      <span className="piano-roll-field piano-roll-velocity">Velocity <RangeControl label="Velocity" className="w-20" min={.05} max={1} step={.05} disabled={selectedIndex < 0}
        value={selectedIndex >= 0 ? notes[selectedIndex].velocity : .8}
        onChange={v => { const n = notes[selectedIndex]; commit(notes.map((m, k) => k === selectedIndex ? { ...n, velocity: v } : m), { ...n, velocity: v }) }} /></span>
      <Button type="button" variant="outline" size="sm" onClick={duplicateLoop} disabled={clip.bars * 2 > MAX_LOOP_BARS} title="Double the clip, copying its notes">Duplicate loop</Button>
      <Button type="button" variant="outline" size="sm" onClick={() => commit([], null)} disabled={!clip.notes.length}>Clear</Button>
      <Toggle variant="outline" size="sm" pressed={envelopes} onPressedChange={setEnvelopes} title="Show the clip's automation">Envelopes</Toggle>
      <span className="piano-roll-zoom" role="group" aria-label="Zoom">
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Zoom out" title="Zoom out (Cmd/Ctrl+wheel)" onClick={() => zoom(1 / 1.4)}><ZoomOut /></Button>
        <Button type="button" variant={fit ? 'secondary' : 'ghost'} size="icon-sm" aria-label="Fit to width" aria-pressed={fit} title="Fit the clip to the width" onClick={() => setFit(true)}><MoveHorizontal /></Button>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Zoom in" title="Zoom in (Cmd/Ctrl+wheel)" onClick={() => zoom(1.4)}><ZoomIn /></Button>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Shorter rows" title="Shorter rows (Alt+Cmd/Ctrl+wheel)" onClick={() => zoom(1 / 1.25, true)}><ChevronsDownUp /></Button>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Taller rows" title="Taller rows (Alt+Cmd/Ctrl+wheel)" onClick={() => zoom(1.25, true)}><ChevronsUpDown /></Button>
      </span>
      <span className="piano-roll-count">{clip.notes.length} note{clip.notes.length === 1 ? '' : 's'}{outside ? `, ${outside} past the end` : ''}</span>
    </div>
    <div className="piano-roll-scroll" ref={scroller} tabIndex={0} onKeyDown={keyDown} onScroll={e => setScrollLeft(e.currentTarget.scrollLeft)}>
      <div className="piano-roll-inner" style={{ width: KEYS + width }}>
        <div className="piano-roll-ruler" style={{ width: KEYS + width }}>
          <div className="piano-roll-corner" style={{ width: KEYS }} />
          {Array.from({ length: clip.bars }, (_, b) => b % labelEvery ? null : <span key={b} style={{ left: KEYS + b * bar, width: bar * labelEvery }}>{b + 1}</span>)}
        </div>
        <div className="piano-roll-body">
          <div className="piano-roll-keys" style={{ width: KEYS }}>
            {rows.map(r => <button type="button" key={r.pitch} tabIndex={-1} style={{ height: rowHeight }}
              className={`${r.black ? 'is-black' : ''}${r.tonic ? ' is-tonic' : ''}`} onPointerDown={() => onPreview(r.pitch, .8)}>{rowHeight >= 10 ? r.label : ''}</button>)}
          </div>
          <div className="piano-roll-lanes" ref={lanes} data-step-width={stepWidth} data-row-height={rowHeight} style={{ width, height: rows.length * rowHeight }}
            onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp}
            onDoubleClick={e => { const i = noteAt(e); if (i >= 0 && !downs.current[0]) remove(i) }}
            onContextMenu={e => { const i = noteAt(e); if (i >= 0) { e.preventDefault(); remove(i) } }}>
            {rows.map((r, i) => <div key={r.pitch} className={`piano-roll-row${r.black ? ' is-black' : ''}${!drums && r.inScale ? ' in-scale' : ''}${r.tonic && !drums ? ' is-tonic' : ''}`} style={{ top: i * rowHeight, height: rowHeight }} />)}
            <div className="piano-roll-lines" style={lines} />
            {notes.map((n, i) => {
              const row = rowOf.get(n.pitch)
              if (row === undefined || n.start >= loop) return null
              return <div key={i} data-note={i} className={`piano-roll-note${i === selectedIndex ? ' is-selected' : ''}`}
                style={{ left: n.start * stepWidth, top: row * rowHeight + 1, width: Math.max(3, n.length * stepWidth - 1), height: rowHeight - 2, opacity: .45 + .55 * n.velocity }} />
            })}
            <div className="piano-roll-playhead" ref={playhead} />
          </div>
        </div>
      </div>
    </div>
    {envelopes && <AutomationLane key={clipKey} clip={clip} track={track} stepWidth={stepWidth} grid={grid} keys={KEYS} scrollLeft={scrollLeft} position={position}
      onChange={automation => onChange({ automation })} />}
  </section>
}
