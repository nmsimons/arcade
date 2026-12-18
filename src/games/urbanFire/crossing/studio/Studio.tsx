import {
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as Pointer,
  type ReactNode,
} from 'react'
import {
  ArrowLeft,
  Building2,
  CarFront,
  Check,
  ChevronRight,
  Download,
  Expand,
  Hand,
  Layers,
  Mountain,
  CircleDashed,
  Blocks,
  Waves,
  MapPinned,
  Minus,
  MousePointer2,
  Play,
  Plus,
  Redo2,
  Route,
  Trash2,
  Undo2,
  Upload,
  Waypoints,
} from 'lucide-react'
import { control, streetAt } from '../curves.ts'
import { clamp, distance, clear } from '../../navigation'
import type { Vector2 } from '../../types'
import { coast, createRegion, districtAt, level } from '../region'
import type { StudioTest } from '../session'
import {
  defaults,
  bendStreet,
  ends,
  exclusions,
  extend,
  fits,
  issues,
  kinds,
  length,
  moveNode,
  nearest,
  occupied,
  parcel,
  parseDraft,
  validateLayout,
  pick,
  populate,
  readLayout,
  remove,
  snapPoint,
  storageKey,
  writeLayout,
  type Kind,
  type Layout,
  type Parcel,
  type Selection,
  type Settings,
  type Street,
} from './layout'
import { guides, overview, terrain, type Ghost, type View } from './preview'
import {
  approach,
  brush,
  center,
  handles,
  layers,
  pickPiece,
  readTerrain,
  resizePiece,
  surfaces,
  writeTerrain,
  type Piece,
  type Handle,
} from './terrain'
import { stretch } from '../craters'
import './studio.css'

const tools = [
  ['Select', MousePointer2, 'V'],
  ['Road', Route, 'R'],
  ['Building', Building2, 'B'],
  ['Parking', CarFront, 'K'],
  ['Terrain', Mountain, 'T'],
  ['Pan', Hand, 'H'],
] as const
type Tool = (typeof tools)[number][0]
type Drag =
  | { mode: 'terrain'; origin: Vector2; piece: Piece; index?: number; handle: Handle }
  | { mode: 'pan'; screen: Vector2; view: View }
  | { mode: 'bend'; origin: Vector2 }
  | { mode: 'node'; origin: Vector2 }
  | { mode: 'lot'; origin: Vector2; selection: Selection }
  | { mode: 'road'; origin: Vector2; chain: boolean }
type Props = { onBack: () => void; play: (test: StudioTest, back: () => void) => ReactNode }
type Snapshot = { layout: Layout; selection?: Selection; pieces: Piece[]; active?: number }
const serialize = ({ layout, pieces }: Snapshot) => ({ ...writeLayout(layout), ...writeTerrain(pieces) })
const initialView = { x: 2980, y: 2030, zoom: 0.68 }
// The full-town link has its own draft so the original street study stays available.
const town = new URLSearchParams(location.search).get('view') === 'town'
const draftKey = town ? storageKey + ':town' : storageKey
const viewKey = draftKey + ':camera'
function loadView(): View {
  try {
    const v = JSON.parse(localStorage.getItem(viewKey) ?? 'null')
    if (v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.zoom) && v.zoom > 0 && v.zoom <= 2.5) {
      return { x: clamp(v.x, 0, level.width), y: clamp(v.y, 0, level.height), zoom: v.zoom }
    }
  } catch {
    /* The camera is optional. */
  }
  return initialView
}
function load(): { layout: Layout; pieces: Piece[]; message: string; view?: View } {
  try {
    const draft = localStorage.getItem(draftKey)
    if (draft) return { ...parseDraft(draft), message: 'Draft restored', view: loadView() }
    return { layout: readLayout(level), pieces: readTerrain(level), message: 'Built-in map' }
  } catch {
    return { layout: readLayout(level), pieces: readTerrain(level), message: 'Could not load local draft' }
  }
}

function NumberField({
  label,
  value,
  min,
  max,
  change,
}: {
  label: string
  value: number
  min: number
  max: number
  change: (v: number) => void
}) {
  return (
    <label>
      {label}
      <input
        key={value}
        type="number"
        min={min}
        max={max}
        defaultValue={Math.round(value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        onBlur={(e) => {
          const n = e.currentTarget.valueAsNumber
          if (Number.isFinite(n) && n !== Math.round(value)) change(clamp(Math.round(n), min, max))
          else e.currentTarget.value = String(Math.round(value))
        }}
      />
    </label>
  )
}

export default function Studio({ onBack, play }: Props) {
  const [start] = useState(load)
  const [current, setCurrent] = useState<Snapshot>(() => ({
    layout: start.layout,
    pieces: start.pieces,
    selection: !town && !start.view && start.layout[18] ? { street: 18 } : undefined,
  }))
  const { layout, selection, pieces, active } = current
  const piece = active === undefined ? undefined : pieces[active]
  const [stamp, setStamp] = useState(() => brush('shells'))
  const [guide, setGuide] = useState<Piece>()
  const selected = selection && layout[selection.street]
  const item = selection?.index !== undefined ? selected?.lots[selection.index] : undefined
  const garage = item?.kind === 'mobile' || item?.kind === 'garage'
  const [past, setPast] = useState<Snapshot[]>([]),
    [future, setFuture] = useState<Snapshot[]>([])
  const [saved, status] = useState(start.message)
  const [notice, notify] = useState('')
  const [view, setView] = useState<View>(start.view ?? initialView)
  const [tool, setTool] = useState<Tool>('Select')
  const [settings, setSettings] = useState<Settings>(defaults)
  const [width, setWidth] = useState(82)
  const [kind, setKind] = useState<Kind>('house')
  const [row, setRow] = useState('ccw')
  const [clearLots, setClearLots] = useState(true)
  const [grid, setGrid] = useState(20)
  const [routes, setRoutes] = useState(false)
  const [anchor, setAnchor] = useState<Vector2>()
  const [cursor, setCursor] = useState<Vector2>()
  const [ghost, setGhost] = useState<Ghost>()
  const [test, setTest] = useState<StudioTest>()
  const [size, resize] = useState({ w: 1, h: 1 })
  const [generation, rebuild] = useState(0)
  const ground = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null),
    mini = useRef<HTMLCanvasElement>(null)
  const engine = useRef<ReturnType<typeof terrain>>(undefined)
  const drag = useRef<Drag | undefined>(undefined),
    space = useRef(false)
  const file = useRef<HTMLInputElement>(null)
  const region = useMemo(() => createRegion({ ...writeLayout(layout), ...writeTerrain(pieces) }), [layout, pieces])
  const fixed = useMemo(() => exclusions(region), [region])
  const problems = useMemo(() => issues(layout, region), [layout, region])
  const { w, h } = size
  const drawing = tool === 'Road',
    placing = tool === 'Building' || tool === 'Parking'
  function configure(p: Partial<Settings>) {
    setSettings({ ...settings, ...p })
  }
  function cancel() {
    setCursor(undefined)
    setGhost(undefined)
    setGuide(undefined)
    setAnchor(undefined)
    drag.current = undefined
    notify('')
  }
  function choose(next: Tool) {
    cancel()
    setTool(next)
    if (next !== 'Select' && next !== 'Pan') setCurrent({ ...current, selection: undefined, active: undefined })
  }
  function restore(next: Snapshot) {
    cancel()
    setCurrent(next)
    try {
      localStorage.setItem(draftKey, JSON.stringify(serialize(next)))
      status('Saved locally')
      localStorage.setItem(viewKey, JSON.stringify(view))
    } catch {
      status('Unsaved · export a copy')
    }
  }
  function commit(next: Layout, sel?: Selection, terrain = pieces, index?: number) {
    try {
      if (next !== layout) validateLayout(writeLayout(next))
      if (terrain !== pieces) readTerrain(writeTerrain(terrain))
    } catch {
      notify(
        terrain !== pieces
          ? 'Check terrain dimensions and counts. Up to 160 craters and 300 patches of each other type.'
          : 'Roads need at least 40 units. Limit the map to 400 roads and 1,500 lots.',
      )
      setGhost(undefined)
      return false
    }
    setPast([...past.slice(-69), current])
    setFuture([])
    restore({ layout: next, selection: sel, pieces: terrain, active: index })
    return true
  }
  function undo() {
    if (!past.length) return
    setFuture([current, ...future])
    setPast(past.slice(0, -1))
    restore(past[past.length - 1])
    setTool('Select')
  }
  function redo() {
    if (!future.length) return
    setPast([...past, current])
    setFuture(future.slice(1))
    restore(future[0])
    setTool('Select')
  }
  function savePiece(next: Piece, index = active) {
    const updated = pieces.slice()
    const at = index ?? pieces.length
    updated[at] = next
    if (commit(layout, undefined, updated, at)) {
      setTool('Select')
      setStamp(next)
    }
  }
  function erase() {
    if (active !== undefined)
      commit(
        layout,
        undefined,
        pieces.filter((_, i) => i !== active),
      )
    if (selection) commit(remove(layout, selection))
  }
  function editStreet(r: Street) {
    if (!selection) return
    commit(
      layout.map((s, i) => (i === selection.street ? r : s)),
      selection,
    )
  }
  function updateLot(p: Partial<Parcel>) {
    if (!selected || !selection || !item) return
    editStreet({ ...selected, lots: selected.lots.map((l, i) => (i === selection.index ? { ...l, ...p } : l)) })
  }
  function focus(street: number) {
    cancel()
    setTool('Select')
    setCurrent({ layout, pieces, selection: { street } })
    const [x, y, u, v] = layout[street].line
    setView({
      x: (x + u) / 2,
      y: (y + v) / 2,
      zoom: Math.min(1, Math.min(w / (Math.abs(x - u) + 390), h / (Math.abs(y - v) + 390))),
    })
  }
  function fit() {
    setView({ x: level.width / 2, y: level.height / 2, zoom: Math.min(w / level.width, h / level.height) * 0.96 })
  }
  function zoom(factor: number, at = { x: w / 2, y: h / 2 }) {
    setView((v) => {
      const zoom = clamp(v.zoom * factor, Math.min(w / level.width, h / level.height) * 0.9, 2.5)
      return {
        x: clamp(v.x + (at.x - w / 2) * (1 / v.zoom - 1 / zoom), 0, level.width),
        y: clamp(v.y + (at.y - h / 2) * (1 / v.zoom - 1 / zoom), 0, level.height),
        zoom,
      }
    })
  }
  const wheel = useEffectEvent((e: WheelEvent) => {
    e.preventDefault()
    if (!drag.current) zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.003)), { x: e.offsetX, y: e.offsetY })
    setGhost(undefined)
    setGuide(undefined)
  })
  const shortcut = useEffectEvent((e: KeyboardEvent) => {
    if (test || e.altKey || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
    const k = e.key.toLowerCase()
    if (e.ctrlKey || e.metaKey) {
      if (k !== 'z') return
      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
    } else if (k === ' ') {
      space.current = true
      if (!(e.target instanceof HTMLButtonElement)) e.preventDefault()
    } else if (k === 'escape') {
      if (drag.current) cancel()
      else choose('Select')
    } else if (k === 'backspace' || k === 'delete') {
      e.preventDefault()
      erase()
    } else if (k === 'f') {
      if (piece)
        setView({ x: piece.x, y: piece.y, zoom: Math.min(2.5, w / (2 * piece.rx + 120), h / (2 * piece.ry + 120)) })
      else if (selection) focus(selection.street)
      else fit()
    } else {
      const layer = layers.find((l) => surfaces[l].key.toLowerCase() === k)
      if (layer) {
        choose('Terrain')
        setStamp(brush(layer))
        return
      }
      const next = tools.find((t) => t[2].toLowerCase() === k)
      if (next) choose(next[0])
    }
  })

  useLayoutEffect(() => {
    if (test) return
    const canvas = overlay.current!,
      glCanvas = ground.current!
    const observer = new ResizeObserver(() => {
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      resize({ w, h })
      if (town && !start.view && w && h)
        setView((v) =>
          v === initialView
            ? { x: level.width / 2, y: level.height / 2, zoom: Math.min(w / level.width, h / level.height) * 0.96 }
            : v,
        )
    })
    observer.observe(canvas)
    function reset() {
      space.current = false
      cancelDrag()
    }
    function cancelDrag() {
      drag.current = undefined
      setGuide(undefined)
      setGhost(undefined)
    }
    function keydown(e: KeyboardEvent) {
      shortcut(e)
    }
    function keyup(e: KeyboardEvent) {
      if (e.code === 'Space') space.current = false
    }
    function scroll(e: WheelEvent) {
      wheel(e)
    }
    function lost(e: Event) {
      e.preventDefault()
    }
    function restored() {
      rebuild((n) => n + 1)
    }
    canvas.addEventListener('wheel', scroll, { passive: false })
    glCanvas.addEventListener('webglcontextlost', lost)
    glCanvas.addEventListener('webglcontextrestored', restored)
    window.addEventListener('keydown', keydown)
    window.addEventListener('keyup', keyup)
    window.addEventListener('blur', reset)
    return () => {
      observer.disconnect()
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('keyup', keyup)
      window.removeEventListener('blur', reset)
      canvas.removeEventListener('wheel', scroll)
      glCanvas.removeEventListener('webglcontextlost', lost)
      glCanvas.removeEventListener('webglcontextrestored', restored)
    }
  }, [test, start.view])
  useLayoutEffect(() => {
    if (test) return
    try {
      engine.current = terrain(ground.current!, region)
    } catch {
      engine.current = undefined
    }
    return () => {
      engine.current?.dispose()
      engine.current = undefined
    }
  }, [test, region, generation])
  useLayoutEffect(() => {
    if (test || w < 2 || h < 2) return
    const ratio = Math.min(devicePixelRatio, 1.6, Math.sqrt(2400000 / (w * h)))
    for (const c of [ground.current!, overlay.current!]) {
      if (c.width !== Math.round(w * ratio)) c.width = Math.round(w * ratio)
      if (c.height !== Math.round(h * ratio)) c.height = Math.round(h * ratio)
    }
    engine.current?.draw(view, w, h)
    overview(mini.current!, region, view, w, h)
  }, [test, region, generation, view, w, h])
  useLayoutEffect(() => {
    if (!test && w > 1 && h > 1)
      guides(
        overlay.current!,
        region,
        !engine.current,
        view,
        w,
        h,
        layout,
        selection,
        ghost,
        anchor,
        grid,
        routes,
        piece,
        guide,
      )
  }, [test, region, generation, view, w, h, layout, selection, ghost, anchor, grid, routes, piece, guide])

  function pointerPosition(e: Pointer<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      x: view.x + (e.clientX - rect.left - w / 2) / view.zoom,
      y: view.y + (e.clientY - rect.top - h / 2) / view.zoom,
    }
  }
  function build(a: Vector2, b: Vector2) {
    const line = [a.x, a.y, b.x, b.y, width]
    if (
      length(line) < 40 ||
      layout.some((r) => ends(r.line).every((q) => distance(q, a) < 0.01 || distance(q, b) < 0.01))
    )
      return
    return extend(layout, line, settings, fixed, clearLots)
  }
  function place(p: Vector2, finish: boolean, source?: Selection) {
    const base = source ? remove(layout, source) : layout
    const hit = nearest(base, p)
    if (!hit || hit.range > 330) {
      setGhost(undefined)
      if (finish) notify('Point closer to a street.')
      return
    }
    const { street, along, side } = hit
    const r = base[street],
      sign = side > 0 ? 1 : -1
    const lot =
      source && item
        ? { ...item, along, side: sign * Math.abs(item.side) }
        : parcel(tool === 'Parking' ? 'parking' : kind, along, sign, settings.setback, row)
    lot.along = clamp(along, 0, length(r.line))
    const valid =
      along >= lot.width / 2 && along <= length(r.line) - lot.width / 2 && fits(occupied(base, fixed), r, lot)
    if (!finish) {
      setGhost({ roads: [{ ...r, lots: [lot] }], invalid: !valid })
      return
    }
    if (!valid) {
      notify('No clearance here. Try another spot along the curb.')
      setGhost(undefined)
      return
    }
    commit(
      base.map((v, i) => (i === street ? { ...r, lots: [...r.lots, lot] } : v)),
      source ? { street, index: r.lots.length } : undefined,
    )
  }
  function down(e: Pointer<HTMLCanvasElement>) {
    if (drag.current || !e.isPrimary) return
    e.currentTarget.focus()
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = pointerPosition(e)
    notify('')
    if (tool === 'Pan' || space.current || e.button === 1) {
      drag.current = { mode: 'pan', view, screen: { x: e.clientX, y: e.clientY } }
      return
    }
    if (e.button !== 0) {
      cancel()
      return
    }
    if (tool === 'Terrain') {
      const start = center(stamp, p, e.altKey ? 0 : grid)
      setGuide(start)
      drag.current = { mode: 'terrain', handle: 'add', origin: p, piece: start }
      return
    }
    if (drawing) {
      const origin = anchor ?? snapPoint(layout, p, view.zoom, e.altKey ? 0 : grid)
      drag.current = { mode: 'road', origin, chain: !!anchor }
      setAnchor(origin)
      return
    }
    if (placing) {
      place(p, true)
      return
    }
    const r = selected && item === undefined ? selected : undefined
    const node = r && ends(r.line).find((pt) => distance(p, pt) * view.zoom < 14)
    if (node) {
      drag.current = { mode: 'node', origin: node }
      return
    }
    if (r && distance(p, control(r.line)) * view.zoom < 11) {
      drag.current = { mode: 'bend', origin: p }
      return
    }
    const handle =
      piece &&
      handles(piece).find(
        (h) => distance(h, p) * view.zoom < Math.min(11, Math.min(piece.rx, piece.ry) * view.zoom * 0.7),
      )
    const index = handle ? active : pickPiece(pieces, p, view.zoom)
    if (index !== undefined) {
      setCurrent({ layout, pieces, active: index })
      drag.current = { mode: 'terrain', handle: handle?.mode ?? 'move', origin: p, piece: pieces[index], index }
      return
    }
    const hit = pick(layout, p, view.zoom)
    setCurrent({ layout, pieces, selection: hit })
    if (hit?.index !== undefined) drag.current = { mode: 'lot', origin: p, selection: hit }
    else if (!hit) drag.current = { mode: 'pan', view, screen: { x: e.clientX, y: e.clientY } }
  }
  function motion(e: Pointer<HTMLCanvasElement>, finish = false) {
    if (!e.isPrimary) return
    const p = pointerPosition(e),
      d = drag.current
    if (finish) {
      drag.current = undefined
      setGuide(undefined)
      setGhost(undefined)
    }
    setCursor(p)
    if (d?.mode === 'pan') {
      setView({
        ...d.view,
        x: clamp(d.view.x + (d.screen.x - e.clientX) / view.zoom, 0, level.width),
        y: clamp(d.view.y + (d.screen.y - e.clientY) / view.zoom, 0, level.height),
      })
    } else if (d?.mode === 'terrain') {
      const moved = distance(d.origin, p) * view.zoom > 3
      if (!moved && d.handle !== 'add') {
        setGuide(undefined)
        return
      }
      const a = d.piece
      const next = !moved
        ? a
        : d.handle === 'move'
          ? center(a, { x: a.x + p.x - d.origin.x, y: a.y + p.y - d.origin.y }, e.altKey ? 0 : grid)
          : resizePiece(a, p, d.handle)
      if (finish) savePiece(next, d.index)
      else setGuide(next)
    } else if (d?.mode === 'bend' && selection && selected) {
      if (distance(d.origin, p) * view.zoom < 3) {
        setGhost(undefined)
        return
      }
      const step = e.altKey ? 1 : grid || 1
      const point = {
        x: clamp(Math.round(p.x / step) * step, 0, level.width),
        y: clamp(Math.round(p.y / step) * step, 0, level.height),
      }
      const next = bendStreet(layout, selection.street, point)
      if (!finish)
        setGhost(
          next
            ? { roads: next.filter((r, i) => r !== layout[i]) }
            : { roads: [{ ...selected, line: [...selected.line.slice(0, 5), point.x, point.y] }], invalid: true },
        )
      else if (next) commit(next, selection)
      else notify('Bend too tight. Move the handle closer to the middle of the road.')
    } else if (d?.mode === 'node') {
      if (distance(p, d.origin) * view.zoom < 4) {
        setGhost(undefined)
        return
      }
      const next = moveNode(layout, d.origin, snapPoint(layout, p, view.zoom, e.altKey ? 0 : grid, d.origin))
      const invalid = next.some((r) => length(r.line) < 40)
      if (!finish) setGhost({ roads: next.filter((r, i) => r !== layout[i]), invalid })
      else if (!invalid) commit(next, selection)
      else notify('Connected roads must stay at least 40 units long.')
    } else if (d?.mode === 'lot') {
      if (distance(d.origin, p) * view.zoom > 4) place(p, finish, d.selection)
    } else if (d?.mode === 'road' || (anchor && !finish)) {
      const a = d?.origin ?? anchor!
      const b = snapPoint(layout, p, view.zoom, e.altKey ? 0 : grid)
      const road = build(a, b)
      if (!finish) setGhost(road ? { roads: [road.added], displaced: road.displaced } : undefined)
      else if (road) {
        if (commit(road.next, { street: layout.length })) {
          setAnchor(b)
          notify(road.displaced.length ? 'Cleared lots in the road · Undo to restore' : '')
        }
      } else if (d?.mode === 'road' && d.chain) notify('Choose another end at least 40 units away.')
    } else if (placing && !finish) place(p, false)
    else if (tool === 'Terrain' && !finish) setGuide(center(stamp, p, e.altKey ? 0 : grid))
  }
  function playtest(here: boolean) {
    const data: StudioTest = { layout: serialize(current) }
    if (here && piece) {
      data.spawn = approach(region, piece)
      if (!data.spawn) {
        notify('No clear approach. Move the terrain or test from a nearby street.')
        return
      }
    }
    if (here && selected) {
      const obstacles = [...region.blocks, ...region.banks, ...region.vehicles]
      const starts = garage ? [item.along / length(selected.line)] : [0.5, 0.35, 0.65, 0.2, 0.8]
      for (const t of starts) {
        const { heading, ...p } = streetAt(selected.line, length(selected.line) * t)
        if (clear(p, p, obstacles, 16) && !level.patrols.some(([, x, y]) => distance(p, { x: +x, y: +y }) < 50)) {
          data.spawn = { ...p, angle: heading + (garage ? (Math.sign(item.side) * Math.PI) / 2 : 0) }
          break
        }
      }
      if (!data.spawn) {
        notify('Clear the road before starting a test here.')
        return
      }
    }
    cancel()
    setTest(data)
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ ...level, ...serialize(current) }, null, 2)], { type: 'application/json' }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = 'the-crossing.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  async function open(f: File) {
    try {
      if (f.size > 1500000) throw new Error()
      const next = parseDraft(await f.text())
      commit(next.layout, undefined, next.pieces)
      setTool('Select')
      notify('Imported streets, lots and terrain.')
      fit()
    } catch {
      notify('Cannot open this file. Choose a valid Crossing map under 1.5 MB.')
    }
  }
  if (test) return play(test, () => setTest(undefined))
  const lotCount = layout.reduce((sum, r) => sum + r.lots.length, 0)
  const shown = cursor ?? view
  const cleared = ghost?.displaced?.reduce((sum, r) => sum + r.lots.length, 0) ?? 0
  const editing = piece ?? (tool === 'Terrain' ? stamp : undefined)
  const hint =
    tool === 'Terrain'
      ? 'Click to place or drag from the center to size'
      : piece
        ? 'Drag to move · Drag a gold handle to resize · F to frame'
        : drawing
          ? anchor
            ? 'Click to extend · Esc to finish'
            : 'Click two points or drag to draw a road'
          : placing
            ? 'Point beside a road and click to place'
            : tool === 'Pan'
              ? 'Drag the map to pan'
              : item
                ? 'Drag along a curb or across to another road'
                : selected
                  ? 'Drag the mint handle to bend · Gold handles move the ends'
                  : 'Select a street to bend or move it'
  const label = selection ? 'Street ' + String(selection.street + 1).padStart(2, '0') : 'Street network'
  const parking = (value: string, change: (s: string) => void) => (
    <label>
      Vehicles
      <select value={value} onChange={(e) => change(e.target.value)}>
        {[...new Set(['cc', 'ccc', 'ccw', 'wc', 'cwc', 'ac', 'cwcc', 'c..cc.', 'cc.c.c', value])].map((v) => (
          <option key={v} value={v}>
            {[...v].map((i) => (i === 'a' ? 'Aid' : i === 'w' ? 'Wreck' : i === '.' ? 'Free' : 'Car')).join(' · ')}
          </option>
        ))}
      </select>
    </label>
  )
  const building = (value: Kind, change: (k: Kind) => void) => (
    <label>
      Building type
      <select value={value} onChange={(e) => change(e.target.value as Kind)}>
        {kinds
          .filter((k) => k !== 'parking')
          .map((k) => (
            <option key={k} value={k}>
              {k === 'mobile' ? 'Mobile garage' : k[0].toUpperCase() + k.slice(1)}
            </option>
          ))}
      </select>
    </label>
  )
  return (
    <div className="uf-studio">
      <header>
        <button onClick={onBack} title="Back to The Crossing" aria-label="Back to The Crossing">
          <ArrowLeft />
        </button>
        <Waypoints className="uf-brand" />
        <strong>Level Studio</strong>
        <span className="uf-name">{town ? 'The Crossing · Town draft' : 'The Crossing'}</span>
        <span className="uf-spacer" />
        <span className="uf-saved">
          {saved === 'Saved locally' && <Check />}
          {saved}
        </span>
        <input
          hidden
          type="file"
          accept=".json,application/json"
          ref={file}
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void open(f)
            e.target.value = ''
          }}
        />
        <button title="Import streets and terrain" onClick={() => file.current?.click()}>
          <Upload />
          Import
        </button>
        <button title="Export the full Crossing map" onClick={download}>
          <Download />
          Export
        </button>
        <button className="uf-play" onClick={() => playtest(false)}>
          <Play />
          Test drive
        </button>
      </header>
      <nav aria-label="Studio tools">
        {tools.map(([name, Icon, key]) => (
          <button key={name} title={name + ' (' + key + ')'} aria-pressed={tool === name} onClick={() => choose(name)}>
            <Icon />
            {name}
          </button>
        ))}
        <i />
        <button title="Undo" aria-label="Undo" disabled={!past.length} onClick={undo}>
          <Undo2 />
        </button>
        <button title="Redo" aria-label="Redo" disabled={!future.length} onClick={redo}>
          <Redo2 />
        </button>
        <span className="uf-spacer" />
        <label>
          Snap
          <select aria-label="Snap grid" value={grid} onChange={(e) => setGrid(+e.target.value)}>
            {[0, 5, 10, 20, 40].map((n) => (
              <option key={n} value={n}>
                {n || 'Off'}
              </option>
            ))}
          </select>
        </label>
        <button title="Show convoy routes and patrols" aria-pressed={routes} onClick={() => setRoutes(!routes)}>
          <Layers />
          Routes
        </button>
      </nav>
      <main data-tool={tool}>
        <canvas ref={ground} aria-hidden="true" />
        <canvas
          ref={overlay}
          tabIndex={0}
          aria-label="Street layout"
          onPointerDown={down}
          onPointerMove={(e) => motion(e)}
          onPointerUp={(e) => motion(e, true)}
          onPointerCancel={cancel}
          onContextMenu={(e) => e.preventDefault()}
          onPointerLeave={() => {
            if (!drag.current) {
              setGhost(undefined)
              setGuide(undefined)
              setCursor(undefined)
            }
          }}
        />
        <div className="uf-district">
          <MapPinned />
          {districtAt(view)}
        </div>
        <div className="uf-scope">
          <canvas
            ref={mini}
            width={320}
            height={220}
            aria-label="Region overview"
            title="Click to move the camera"
            onPointerDown={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              setView({
                ...view,
                x: ((e.clientX - r.left) * level.width) / r.width,
                y: ((e.clientY - r.top) * level.height) / r.height,
              })
            }}
          />
        </div>
        <div className="uf-zoom">
          <button aria-label="Zoom out" onClick={() => zoom(0.8)}>
            <Minus />
          </button>
          <button title="Actual size" onClick={() => zoom(1 / view.zoom)}>
            {Math.round(view.zoom * 100)}%
          </button>
          <button aria-label="Zoom in" onClick={() => zoom(1.25)}>
            <Plus />
          </button>
          <button title="Fit region" aria-label="Fit region" onClick={fit}>
            <Expand />
          </button>
        </div>
      </main>
      <aside key={tool + (active ?? '') + (selection?.street ?? '') + '-' + (selection?.index ?? '')}>
        {selection && problems.some((p) => p.street === selection.street) && (
          <p className="uf-alert" role="alert">
            {problems.find((p) => p.street === selection.street)?.message}
          </p>
        )}
        {editing ? (
          <TerrainPanel
            piece={editing}
            selected={!!piece}
            update={(p) => (piece ? savePiece(p) : setStamp(p))}
            start={(p) => {
              choose('Terrain')
              setStamp(p)
            }}
            erase={erase}
            test={() => playtest(true)}
            reset={(empty) => {
              if (
                confirm(
                  empty
                    ? 'Remove all terrain patches? You can undo this.'
                    : 'Restore built-in terrain? You can undo this.',
                )
              )
                commit(layout, undefined, empty ? [] : readTerrain(level))
            }}
          />
        ) : (
          <>
            <div className="uf-tag">
              {drawing ? 'Road tool' : placing ? 'Placement' : selection ? 'Selection' : 'Inspector'}
            </div>
            <h2>{drawing ? 'Draw roads' : placing ? 'Add ' + tool.toLowerCase() : item ? item.kind : label}</h2>
            {item && selected && selection && !drawing ? (
              <section>
                <button onClick={() => setCurrent({ layout, pieces, selection: { street: selection.street } })}>
                  <Route />
                  {label}
                  <ChevronRight />
                </button>
                {item.row
                  ? parking(item.row, (row) => updateLot({ row, width: row.length * 24 }))
                  : building(item.kind, (k) =>
                      updateLot(parcel(k, item.along, Math.sign(item.side), Math.abs(item.side))),
                    )}
                <div className="uf-pair">
                  <NumberField
                    label="Along street"
                    value={item.along}
                    min={0}
                    max={Math.floor(length(selected.line))}
                    change={(along) => updateLot({ along })}
                  />
                  <NumberField
                    label="Setback"
                    value={Math.abs(item.side)}
                    min={4}
                    max={200}
                    change={(v) => updateLot({ side: v * Math.sign(item.side) })}
                  />
                  {!item.row && (
                    <>
                      <NumberField
                        label="Width"
                        value={item.width}
                        min={60}
                        max={500}
                        change={(width) => updateLot({ width })}
                      />
                      <NumberField
                        label="Depth"
                        value={item.depth}
                        min={item.kind === 'mobile' ? 100 : 60}
                        max={400}
                        change={(depth) => updateLot({ depth })}
                      />
                    </>
                  )}
                </div>
                {garage && (
                  <p>
                    {item.kind === 'mobile'
                      ? 'Park on the truck ramp to repair and upgrade the gun.'
                      : 'Stop between the green rails to repair and add armor.'}
                  </p>
                )}
                <button onClick={() => updateLot({ side: -item.side })}>Flip to opposite curb</button>
              </section>
            ) : placing ? (
              <section>
                {tool === 'Parking' ? (
                  parking(row, setRow)
                ) : (
                  <>
                    {building(kind, setKind)}
                    <NumberField
                      label="Setback"
                      value={settings.setback}
                      min={8}
                      max={160}
                      change={(setback) => configure({ setback })}
                    />
                  </>
                )}
                <p>Point to either side of a road. A green outline shows where the lot will fit.</p>
              </section>
            ) : (
              <>
                {anchor && drawing && (
                  <button
                    className="uf-apply"
                    style={{ marginTop: 12, width: '100%' }}
                    onClick={() => choose('Select')}
                  >
                    Finish road
                  </button>
                )}
                {selected && !drawing && (
                  <div className="uf-stats">
                    {Math.round(length(selected.line))} units · {selected.lots.length} lots
                  </div>
                )}
                <section>
                  <NumberField
                    label="Road width"
                    value={selected && !drawing ? selected.line[4] : width}
                    min={40}
                    max={160}
                    change={(n) =>
                      selected && !drawing
                        ? editStreet({
                            ...selected,
                            line: [...selected.line.slice(0, 4), n, ...selected.line.slice(5)],
                          })
                        : setWidth(n)
                    }
                  />
                  <label>
                    Road surface
                    <select
                      aria-label="Road surface"
                      value={(selected && !drawing ? selected.dirt : settings.dirt) ? 'dirt' : 'asphalt'}
                      onChange={(e) => {
                        const dirt = e.target.value === 'dirt'
                        if (selected && !drawing) editStreet({ ...selected, dirt })
                        else configure({ dirt })
                      }}
                    >
                      <option value="asphalt">Asphalt</option>
                      <option value="dirt">Dirt</option>
                    </select>
                  </label>
                  {drawing && (
                    <label className="uf-check">
                      <input type="checkbox" checked={clearLots} onChange={(e) => setClearLots(e.target.checked)} />
                      Clear lots in road
                    </label>
                  )}
                  {selected && selection && !drawing && (
                    <>
                      <p>Drag the mint handle to shape a Bézier curve. Buildings and parking follow the road.</p>
                      {selected.line.length === 7 && (
                        <button onClick={() => commit(bendStreet(layout, selection.street)!, selection)}>
                          Straighten road
                        </button>
                      )}
                    </>
                  )}
                  <div className="uf-tag">Automatic frontage</div>
                  <label>
                    Layout
                    <select
                      aria-label="Layout"
                      value={settings.pattern}
                      onChange={(e) => configure({ pattern: e.target.value as Settings['pattern'] })}
                    >
                      {['Mixed', 'Residential', 'Industrial', 'Empty'].map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                  {settings.pattern !== 'Empty' && (
                    <>
                      <label>
                        Street sides
                        <select
                          aria-label="Street sides"
                          value={settings.sides}
                          onChange={(e) => configure({ sides: e.target.value as Settings['sides'] })}
                        >
                          {['Both', 'Left', 'Right'].map((p) => (
                            <option key={p}>{p}</option>
                          ))}
                        </select>
                      </label>
                      <div className="uf-pair">
                        <NumberField
                          label="Setback"
                          min={8}
                          max={160}
                          value={settings.setback}
                          change={(setback) => configure({ setback })}
                        />
                        <NumberField
                          label="Lot gap"
                          min={8}
                          max={120}
                          value={settings.gap}
                          change={(gap) => configure({ gap })}
                        />
                      </div>
                      <label className="uf-check">
                        <input
                          type="checkbox"
                          checked={settings.parking}
                          onChange={(e) => configure({ parking: e.target.checked })}
                        />
                        Include parking
                      </label>
                    </>
                  )}
                  {selection && selected && !drawing ? (
                    <>
                      <button
                        className="uf-apply"
                        onClick={() => editStreet(populate(layout, selection.street, settings, fixed))}
                      >
                        <Layers />
                        Rebuild lots
                      </button>
                      <p>Replaces this street’s lots using the settings above.</p>
                    </>
                  ) : drawing ? (
                    <p>Draw connected roads. Buildings and bays face the curb and leave intersections clear.</p>
                  ) : (
                    <button className="uf-apply" onClick={() => choose('Road')}>
                      <Route />
                      Draw a road
                    </button>
                  )}
                </section>
              </>
            )}
            {selection && !drawing && (
              <section>
                <button onClick={() => playtest(true)}>
                  <Play />
                  {garage ? 'Test garage' : 'Test on this street'}
                </button>
                <button className="uf-delete" onClick={erase}>
                  <Trash2 />
                  {item ? 'Delete lot' : 'Delete street'}
                </button>
              </section>
            )}
          </>
        )}
        {problems.length > 0 && (
          <section>
            <div className="uf-tag">{problems.length} layout warnings</div>
            {problems.slice(0, 8).map(({ street, message }, i) => (
              <button key={i} className="uf-warning" onClick={() => focus(street)}>
                #{street + 1} · {message}
              </button>
            ))}
          </section>
        )}
        <section>
          <div className="uf-tag">Street network</div>
          <p>
            {layout.length} roads · {lotCount} lots
          </p>
          <button
            onClick={() => {
              if (confirm('Replace your street layout with The Crossing? You can undo this.')) {
                commit(readLayout(level))
                setTool('Select')
                setView(initialView)
              }
            }}
          >
            Restore built-in streets
          </button>
          <button
            onClick={() => {
              if (
                confirm(
                  'Clear editable roads, buildings and street parking? The Civic Quarter, landmarks and mission remain. You can undo this.',
                )
              ) {
                commit([])
                setTool('Road')
                fit()
              }
            }}
          >
            Clear editable streets
          </button>
        </section>
      </aside>
      <footer>
        <span>{cleared ? 'Road will clear ' + cleared + ' lots marked in red' : notice || hint}</span>
        <span className="uf-spacer" />
        <span className="uf-shortcuts">Scroll to zoom · Space + drag to pan · Alt for free placement</span>
        <output>
          {Math.round(shown.x)}, {Math.round(shown.y)}
        </output>
      </footer>
    </div>
  )
}

function TerrainPanel({
  piece: a,
  selected,
  update,
  start,
  erase,
  test,
  reset,
}: {
  piece: Piece
  selected: boolean
  update: (p: Piece) => void
  start: (p: Piece) => void
  erase: () => void
  test: () => void
  reset: (empty: boolean) => void
}) {
  const info = surfaces[a.kind]
  return (
    <>
      <div className="uf-tag">{selected ? 'Selection' : 'Terrain tool'}</div>
      <h2>{selected ? info.name : 'Place terrain'}</h2>
      <section>
        {!selected && (
          <div className="uf-surfaces">
            {layers.map((kind) => {
              const Icon = { shells: CircleDashed, rubble: Blocks, rough: Waves }[kind]
              return (
                <button
                  key={kind}
                  aria-label={surfaces[kind].name}
                  aria-pressed={a.kind === kind}
                  onClick={() => start(brush(kind))}
                >
                  <Icon />
                  {surfaces[kind].name}
                  <kbd>{surfaces[kind].key}</kbd>
                </button>
              )
            })}
          </div>
        )}
        <p>{info.help}</p>
        {a.kind === 'shells' ? (
          <NumberField
            label="Radius"
            value={a.rx}
            min={8}
            max={info.max}
            change={(rx) => update({ ...a, rx, ry: rx * stretch })}
          />
        ) : (
          <div className="uf-pair">
            <NumberField
              label="Width"
              value={2 * a.rx}
              min={16}
              max={2 * info.max}
              change={(w) => update({ ...a, rx: w / 2 })}
            />
            <NumberField
              label="Height"
              value={2 * a.ry}
              min={16}
              max={2 * info.max}
              change={(h) => update({ ...a, ry: h / 2 })}
            />
          </div>
        )}
        {selected ? (
          <>
            <div className="uf-pair">
              <NumberField label="Center X" value={a.x} min={0} max={coast} change={(x) => update({ ...a, x })} />
              <NumberField
                label="Center Y"
                value={a.y}
                min={0}
                max={level.height}
                change={(y) => update({ ...a, y })}
              />
            </div>
            <button className="uf-apply" onClick={test}>
              <Play />
              Test approach
            </button>
            <button onClick={() => start(a)}>
              <Plus />
              Place another
            </button>
            <button className="uf-delete" onClick={erase}>
              <Trash2 />
              Delete terrain
            </button>
          </>
        ) : (
          <p>Click to place at this size or drag outward from the center. Use Select to move and resize.</p>
        )}
      </section>
      <section>
        <div className="uf-tag">Terrain layer</div>
        <button onClick={() => reset(false)}>Restore built-in terrain</button>
        <button onClick={() => reset(true)}>Clear terrain</button>
      </section>
    </>
  )
}
