import { useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react'
import { MoveHorizontal, ZoomIn, ZoomOut } from 'lucide-react'
import { MAX_ARRANGEMENT_BARS, STEPS_PER_BAR } from '../music/musicPreset'
import type { MusicPreset, Region } from '../music/musicPreset'
import type { MusicEngine } from '../music/musicEngine'
import { arrangementEnd, regionEnd } from '../music/musicArrangement'
import { MixToggle } from './EditorControls'
import { CLIP_COLORS, PortalContainer, trackColor } from './editorFormat'
import { useClipStates } from './useClipStates'
import type { Selection, SessionMix } from './Session'
import { Button } from '@/components/ui/button'
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuShortcut, ContextMenuSub, ContextMenuSubContent,
  ContextMenuSubTrigger, ContextMenuTrigger,
} from '@/components/ui/context-menu'

/** The arrangement (docs/music.md): the song as a timeline, a lane per track, of regions that each loop a copy of a
 * clip. Record a performance on the session grid into it, then move, trim, copy and edit it here. Drag a region to
 * move it, to another track too (Alt: copy); drag its ends to trim it (the clip loops on, or starts later in its
 * loop); double-click an empty lane for a new clip. Click the ruler or a lane to set where the music starts. Placing a
 * region replaces whatever it covers. With a region selected: Delete removes it, Cmd/Ctrl+D copies it after itself,
 * Cmd/Ctrl+C, X and V copy, cut and paste (at the start marker). Cmd/Ctrl+wheel zooms. */
export interface ArrangementActions {
  select: (selection: Selection) => void
  moveRegion: (from: { track: number; index: number }, to: { track: number; start: number }, copy: boolean) => void
  /** Trim or extend a region: from its start (its clip then starts later in its loop) or its end. */
  resizeRegion: (track: number, index: number, values: Pick<Region, 'start' | 'bars' | 'offset'>) => void
  createRegion: (track: number, start: number) => void
  deleteRegion: (track: number, index: number) => void
  duplicateRegion: (track: number, index: number) => void
  copyRegion: (track: number, index: number) => void
  pasteRegion: (track: number, start: number) => void
  canPaste: boolean
  splitRegion: (track: number, index: number, bar: number) => void
  setRegionColor: (track: number, index: number, color: string | undefined) => void
  rename: (target: Selection) => void
  setMarker: (bar: number) => void
}

const HEAD = 132, LANE = 44, RULER = 22, MIN_BAR = 3, MAX_BAR = 240
const regionLabel = (region: Region) => region.clip.name || `${region.clip.bars} bar${region.clip.bars === 1 ? '' : 's'}`
/** A pointer drag on a region: moving it (to `track`, by `bars`), or trimming its start or end. */
interface Drag { track: number; index: number; mode: 'move' | 'start' | 'end'; x: number; bars: number; to: number; copy: boolean; moved: boolean }
type MenuTarget = { kind: 'region'; track: number; index: number } | { kind: 'lane'; track: number; bar: number } | { kind: 'other' }

/** The region's notes, drawn small: its clip's loop as a pattern, repeated along it from its offset. */
function RegionNotes({ region }: { region: Region }) {
  const id = `notes${useId().replace(/[^\w-]/g, '')}`, { clip } = region, loop = clip.bars * STEPS_PER_BAR, notes = clip.notes.filter(n => n.start < loop)
  if (!notes.length) return null
  const pitches = notes.map(n => n.pitch), mid = (Math.min(...pitches) + Math.max(...pitches)) / 2
  const span = Math.max(12, Math.max(...pitches) - Math.min(...pitches) + 2), top = Math.round(mid + span / 2), width = region.bars * STEPS_PER_BAR
  return <svg className="arr-notes" viewBox={`0 0 ${width} ${span}`} preserveAspectRatio="none" aria-hidden>
    <defs>
      <pattern id={id} patternUnits="userSpaceOnUse" width={loop} height={span} x={-(region.offset ?? 0) * STEPS_PER_BAR}>
        {notes.map((n, k) => <rect key={k} className="arr-note" x={n.start} y={top - n.pitch} width={Math.max(.6, Math.min(n.length, loop - n.start) - .3)} height={.85} />)}
      </pattern>
    </defs>
    <rect width={width} height={span} fill={`url(#${id})`} />
  </svg>
}

export function Arrangement({ song, engine, playing, selected, marker, mix, actions }: {
  song: MusicPreset; engine: () => MusicEngine | null; playing: boolean; selected: Selection; marker: number; mix: SessionMix; actions: ArrangementActions
}) {
  const states = useClipStates(engine), container = useContext(PortalContainer)
  const scroller = useRef<HTMLDivElement>(null), playhead = useRef<HTMLDivElement>(null)
  const [barWidth, setBarWidth] = useState(20), [viewWidth, setViewWidth] = useState(800)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [menu, setMenu] = useState<MenuTarget>({ kind: 'other' })
  const end = arrangementEnd(song.tracks)
  const bars = Math.min(MAX_ARRANGEMENT_BARS, Math.max(end + 16, marker + 8, Math.ceil((viewWidth - HEAD) / barWidth) + 1))
  const colors = song.tracks.map((t, i) => trackColor(i, t.color))

  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const observer = new ResizeObserver(() => setViewWidth(el.clientWidth))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  /** Zoom by `factor` about a point `at` pixels into the view (by default its left edge). */
  const zoomRef = useRef((factor: number, at = HEAD) => {
    const el = scroller.current
    setBarWidth(w => {
      const next = Math.max(MIN_BAR, Math.min(MAX_BAR, w * factor))
      if (el) { const bar = (el.scrollLeft + at - HEAD) / w; requestAnimationFrame(() => { el.scrollLeft = Math.max(0, bar * next - (at - HEAD)) }) }
      return next
    })
  })
  const fit = () => { setBarWidth(Math.max(MIN_BAR, Math.min(MAX_BAR, (viewWidth - HEAD - 12) / Math.max(8, end)))); if (scroller.current) scroller.current.scrollLeft = 0 }
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      zoomRef.current(Math.exp(-e.deltaY * .01), e.clientX - el.getBoundingClientRect().left)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  // The playhead follows the music on its own, so nothing else redraws.
  useEffect(() => {
    const line = playhead.current
    if (!line) return
    if (!playing) { line.style.display = 'none'; return }
    let frame = 0
    const draw = () => {
      const at = engine()?.position()
      if (at?.running) { line.style.display = ''; line.style.transform = `translateX(${(at.bar + at.step / STEPS_PER_BAR) * barWidth}px)` }
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [playing, engine, barWidth])

  const barAt = (e: { clientX: number }, el: Element) => Math.max(0, Math.floor((e.clientX - el.getBoundingClientRect().left) / barWidth))
  const laneAt = (clientY: number) => {
    const top = scroller.current!.getBoundingClientRect().top - scroller.current!.scrollTop + RULER
    return Math.max(0, Math.min(song.tracks.length - 1, Math.floor((clientY - top) / LANE)))
  }

  const regionDown = (e: ReactPointerEvent<HTMLElement>, track: number, index: number) => {
    if (e.button !== 0) return
    e.stopPropagation()
    const edge = (e.target as HTMLElement).dataset.edge as 'start' | 'end' | undefined
    actions.select({ track, slot: null, region: index })
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ track, index, mode: edge ?? 'move', x: e.clientX, bars: 0, to: track, copy: false, moved: false })
  }
  const regionMove = (e: ReactPointerEvent) => {
    if (!drag) return
    const by = Math.round((e.clientX - drag.x) / barWidth), to = drag.mode === 'move' ? laneAt(e.clientY) : drag.track
    if (by !== drag.bars || to !== drag.to || e.altKey !== drag.copy) setDrag({ ...drag, bars: by, to, copy: e.altKey, moved: drag.moved || by !== 0 || to !== drag.track })
  }
  /** Where a drag would leave the region. */
  const dragged = (d: Drag): Pick<Region, 'start' | 'bars' | 'offset'> | null => {
    const region = song.tracks[d.track]?.arrangement?.[d.index]
    if (!region) return null
    const offset = region.offset ?? 0
    if (d.mode === 'move') return { start: Math.max(0, region.start + d.bars), bars: region.bars, offset }
    if (d.mode === 'end') return { start: region.start, bars: Math.max(1, region.bars + d.bars), offset }
    const by = Math.max(-region.start, Math.min(region.bars - 1, d.bars))
    return { start: region.start + by, bars: region.bars - by, offset: offset + by }
  }
  const regionUp = () => {
    const d = drag
    setDrag(null)
    if (!d?.moved) return
    const to = dragged(d)
    if (!to) return
    if (d.mode === 'move') actions.moveRegion({ track: d.track, index: d.index }, { track: d.to, start: to.start }, d.copy)
    else actions.resizeRegion(d.track, d.index, to)
  }

  const sel = selected.region ?? null
  const keyDown = (e: ReactKeyboardEvent) => {
    if (e.target instanceof HTMLElement && e.target.closest('[role=slider], [role=menu], [role=combobox], input')) return
    const mod = e.metaKey || e.ctrlKey, key = e.key.toLowerCase(), { track } = selected
    if (mod && key === 'v') { e.preventDefault(); actions.pasteRegion(track, marker); return }
    if (sel === null || !song.tracks[track]?.arrangement?.[sel]) return
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); actions.deleteRegion(track, sel) }
    else if (mod && key === 'd') { e.preventDefault(); actions.duplicateRegion(track, sel) }
    else if (mod && key === 'c') { e.preventDefault(); actions.copyRegion(track, sel) }
    else if (mod && key === 'x') { e.preventDefault(); actions.copyRegion(track, sel); actions.deleteRegion(track, sel) }
  }
  const contextMenu = (e: ReactMouseEvent) => {
    const at = (e.target as HTMLElement).closest<HTMLElement>('[data-menu]')
    const [kind, a, b] = at?.dataset.menu?.split(':') ?? ['other']
    if (kind === 'region') { setMenu({ kind, track: Number(a), index: Number(b) }); actions.select({ track: Number(a), slot: null, region: Number(b) }) }
    else if (kind === 'lane' && at) setMenu({ kind, track: Number(a), bar: barAt(e, at) })
    else setMenu({ kind: 'other' })
  }
  const menuItems = () => {
    if (menu.kind === 'region') {
      const { track, index } = menu, region = song.tracks[track]?.arrangement?.[index]
      if (!region) return null
      const current = region.clip.color ?? colors[track], canSplit = marker > region.start && marker < regionEnd(region)
      return <>
        <ContextMenuItem onSelect={() => actions.rename({ track, slot: null, region: index })}>Rename…</ContextMenuItem>
        <ContextMenuSub>
          <ContextMenuSubTrigger><span className="clip-swatch" style={{ '--clip': current } as CSSProperties} />Colour</ContextMenuSubTrigger>
          <ContextMenuSubContent>
            <div className="clip-colors" role="group" aria-label="Colours">
              {CLIP_COLORS.map(c => <ContextMenuItem key={c.color} className="clip-color" aria-label={c.name} title={c.name} data-current={c.color === current || undefined}
                style={{ '--clip': c.color } as CSSProperties} onSelect={() => actions.setRegionColor(track, index, c.color)} />)}
            </div>
            <ContextMenuSeparator />
            <ContextMenuItem onSelect={() => actions.setRegionColor(track, index, undefined)} disabled={!region.clip.color}>The track’s colour</ContextMenuItem>
          </ContextMenuSubContent>
        </ContextMenuSub>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => { actions.copyRegion(track, index); actions.deleteRegion(track, index) }}>Cut<ContextMenuShortcut>⌘X</ContextMenuShortcut></ContextMenuItem>
        <ContextMenuItem onSelect={() => actions.copyRegion(track, index)}>Copy<ContextMenuShortcut>⌘C</ContextMenuShortcut></ContextMenuItem>
        <ContextMenuItem onSelect={() => actions.duplicateRegion(track, index)}>Duplicate<ContextMenuShortcut>⌘D</ContextMenuShortcut></ContextMenuItem>
        <ContextMenuItem onSelect={() => actions.splitRegion(track, index, marker)} disabled={!canSplit}>Split at the start marker</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" onSelect={() => actions.deleteRegion(track, index)}>Delete<ContextMenuShortcut>⌫</ContextMenuShortcut></ContextMenuItem>
      </>
    }
    if (menu.kind === 'lane') return <>
      <ContextMenuItem onSelect={() => actions.createRegion(menu.track, menu.bar)}>New clip here</ContextMenuItem>
      <ContextMenuItem onSelect={() => actions.pasteRegion(menu.track, menu.bar)} disabled={!actions.canPaste}>Paste here<ContextMenuShortcut>⌘V</ContextMenuShortcut></ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem onSelect={() => actions.setMarker(menu.bar)}>Start from bar {menu.bar + 1}</ContextMenuItem>
    </>
    return <>
      <ContextMenuItem onSelect={() => actions.setMarker(0)}>Start from the beginning</ContextMenuItem>
      <ContextMenuItem onSelect={fit}>Fit the song to the view</ContextMenuItem>
    </>
  }

  // Labels on the ruler often enough to read, but never crowded.
  const every = [1, 2, 4, 8, 16, 32, 64].find(n => n * barWidth >= 30) ?? 64
  const ghost = drag?.moved ? dragged(drag) : null
  return <ContextMenu>
    <ContextMenuTrigger asChild>
      <div className="arrangement" ref={scroller} role="region" aria-label="Arrangement" onKeyDown={keyDown} onContextMenu={contextMenu}>
        <div className="arr-canvas" data-bar-width={barWidth} style={{ gridTemplateColumns: `${HEAD}px ${bars * barWidth}px`, gridTemplateRows: `${RULER}px repeat(${song.tracks.length}, ${LANE}px)`, '--bar': `${barWidth}px` } as CSSProperties}>
          <div className="arr-corner" role="group" aria-label="Zoom">
            <Button type="button" variant="ghost" size="icon-xs" aria-label="Zoom the arrangement out" title="Zoom out (Cmd/Ctrl+wheel)" onClick={() => zoomRef.current(1 / 1.5)}><ZoomOut /></Button>
            <Button type="button" variant="ghost" size="icon-xs" aria-label="Fit the song" title="Fit the song to the view" onClick={fit}><MoveHorizontal /></Button>
            <Button type="button" variant="ghost" size="icon-xs" aria-label="Zoom the arrangement in" title="Zoom in (Cmd/Ctrl+wheel)" onClick={() => zoomRef.current(1.5)}><ZoomIn /></Button>
          </div>
          <div className="arr-ruler" data-menu="ruler" title="Click to start the music from this bar" onPointerDown={e => { if (e.button === 0) actions.setMarker(barAt(e, e.currentTarget)) }}>
            {Array.from({ length: Math.ceil(bars / every) }, (_, k) => <span key={k} style={{ left: k * every * barWidth }}>{k * every + 1}</span>)}
            <span className="arr-marker" aria-label={`Starts from bar ${marker + 1}`} style={{ left: marker * barWidth }} />
          </div>
          {song.tracks.map((t, i) => {
            const state = states[i], overridden = playing && state && !state.arranged
            return [
              <div key={`h${i}`} className={`arr-head${selected.track === i && selected.slot === null && sel === null ? ' is-selected' : ''}${mix.silent(i) ? ' is-muted' : ''}`}
                style={{ '--clip': colors[i] } as CSSProperties}>
                <button type="button" className="arr-head-name" onClick={() => actions.select({ track: i, slot: null })} title={`${t.name}: its sound and mixer`}>{t.name}</button>
                <span className="music-lab-mix">
                  <MixToggle aria-label={`Mute ${t.name}`} title="Mute" pressed={mix.muted(i)} onPressedChange={() => mix.toggleMute(i)}>M</MixToggle>
                  <MixToggle aria-label={`Solo ${t.name}`} title="Solo" pressed={mix.soloed(i)} onPressedChange={() => mix.toggleSolo(i)}>S</MixToggle>
                </span>
              </div>,
              <div key={`l${i}`} className={`arr-lane${overridden ? ' is-overridden' : ''}`} data-menu={`lane:${i}`} aria-label={`${t.name} lane`}
                title={overridden ? `${t.name} is playing from the grid: Back to arrangement brings it back` : undefined}
                onPointerDown={e => { if (e.button === 0 && e.target === e.currentTarget) actions.setMarker(barAt(e, e.currentTarget)) }}
                onDoubleClick={e => { if (e.target === e.currentTarget) actions.createRegion(i, barAt(e, e.currentTarget)) }}>
                {(t.arrangement ?? []).map((region, k) => {
                  const isSelected = selected.track === i && sel === k, isDragged = drag?.moved && drag.track === i && drag.index === k
                  const playingHere = playing && state?.arranged && state.region === k
                  return <div key={k} role="button" tabIndex={0} data-menu={`region:${i}:${k}`} data-region={`${i}:${k}`}
                    className={`arr-region${isSelected ? ' is-selected' : ''}${playingHere ? ' is-playing' : ''}${isDragged && !drag.copy ? ' is-lifted' : ''}`}
                    aria-label={`${t.name}: ${regionLabel(region)}, bars ${region.start + 1} to ${regionEnd(region)}`} aria-pressed={isSelected}
                    style={{ left: region.start * barWidth, width: region.bars * barWidth, '--clip': region.clip.color ?? colors[i] } as CSSProperties}
                    onPointerDown={e => regionDown(e, i, k)} onPointerMove={regionMove} onPointerUp={regionUp} onPointerCancel={() => setDrag(null)}>
                    <span className="arr-region-name">{regionLabel(region)}</span>
                    <RegionNotes region={region} />
                    <span className="arr-edge arr-edge-start" data-edge="start" title="Drag to trim the start" />
                    <span className="arr-edge arr-edge-end" data-edge="end" title="Drag to trim or loop on" />
                  </div>
                })}
              </div>,
            ]
          })}
          {ghost && drag && <div className="arr-ghost" aria-hidden style={{ top: RULER + drag.to * LANE + 3, left: HEAD + ghost.start * barWidth, width: ghost.bars * barWidth,
            '--clip': song.tracks[drag.track]?.arrangement?.[drag.index]?.clip.color ?? colors[drag.track] } as CSSProperties} />}
          <div className="arr-playhead" ref={playhead} aria-hidden style={{ left: HEAD }} />
        </div>
      </div>
    </ContextMenuTrigger>
    <ContextMenuContent container={container} className="min-w-48">{menuItems()}</ContextMenuContent>
  </ContextMenu>
}
