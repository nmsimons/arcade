import { useContext, useState } from 'react'
import { useClipStates } from './useClipStates'
import type { CSSProperties, DragEvent, KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent } from 'react'
import { Play, Plus, Square } from 'lucide-react'
import { MAX_SCENES, MAX_TRACKS, STEPS_PER_BAR } from '../music/musicPreset'
import type { Clip, MusicPreset, Track } from '../music/musicPreset'
import type { MusicEngine } from '../music/musicEngine'
import { MixToggle, RangeControl } from './EditorControls'
import { CLIP_COLORS, PortalContainer, trackColor } from './editorFormat'
import { Button } from '@/components/ui/button'
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuShortcut, ContextMenuSub, ContextMenuSubContent,
  ContextMenuSubTrigger, ContextMenuTrigger,
} from '@/components/ui/context-menu'

/** The session grid (docs/music.md): a column per track with its clips in slots, a row per scene. Press a clip's ▶ to
 * launch it on the next bar, or a scene's to launch its row; click a clip to edit it below; double-click an empty slot
 * for a new clip. Drag a clip to another slot to move it (onto a clip: swap them; Alt: copy), and a track's name to
 * move the track. Right-click anything for what can be done with it. With a slot selected: Enter launches, Delete
 * removes the clip, Cmd/Ctrl+C, X and V copy, cut and paste it, Cmd/Ctrl+D copies it into the next empty slot down,
 * and the arrows move. */
/** What is selected: a track, a slot of it in the grid, or (`region`) a region of its arrangement. */
export interface Selection { track: number; slot: number | null; region?: number | null }
export interface SessionActions {
  select: (selection: Selection) => void
  launch: (track: number, slot: number | null) => void
  launchScene: (row: number) => void
  stopAll: () => void
  createClip: (track: number, slot: number) => void
  deleteClip: (track: number, slot: number) => void
  duplicateClip: (track: number, slot: number) => void
  moveClip: (from: Selection & { slot: number }, to: Selection & { slot: number }, copy: boolean) => void
  copyClip: (track: number, slot: number) => void
  pasteClip: (track: number, slot: number) => void
  canPaste: boolean
  setClipColor: (track: number, slot: number, color: string | undefined) => void
  /** Open a clip's or (slot null) a track's panel with its name ready to type over. */
  rename: (target: Selection) => void
  addTrack: () => void
  insertTrack: (at: number) => void
  duplicateTrack: (track: number) => void
  deleteTrack: (track: number) => void
  /** Move a track to sit before the track now at `to` (the end, past the last). */
  moveTrack: (from: number, to: number) => void
  insertScene: (after: number) => void
  duplicateScene: (row: number) => void
  deleteScene: (row: number) => void
  changeTrack: (track: number, values: Partial<Track>) => void
}
/** The tracks' mute and solo, as the studio keeps them. */
export interface SessionMix { muted: (track: number) => boolean; soloed: (track: number) => boolean; silent: (track: number) => boolean; toggleMute: (track: number) => void; toggleSolo: (track: number) => void }

/** What was right-clicked: the menu offers what can be done with it. */
type MenuTarget = { kind: 'clip' | 'slot'; track: number; slot: number } | { kind: 'track'; track: number } | { kind: 'scene'; row: number } | { kind: 'grid' }
const CLIP_DRAG = 'application/x-music-clip', TRACK_DRAG = 'application/x-music-track'
/** Each column's width: fixed, so the grid reads the same whatever the window. */
const COLUMN_WIDTH = 96


const clipLabel = (clip: Clip) => clip.name || `${clip.bars} bar${clip.bars === 1 ? '' : 's'}`
const focusSlot = (track: number, slot: number) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-slot-id="${track}:${slot}"]`)?.focus())

export function Session({ song, engine, playing, selected, mix, actions }: {
  song: MusicPreset; engine: () => MusicEngine | null; playing: boolean; selected: Selection; mix: SessionMix; actions: SessionActions
}) {
  const states = useClipStates(engine), container = useContext(PortalContainer)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  /** Where a dragged track would go: before the track at this index (the end, past the last). */
  const [trackDrop, setTrackDrop] = useState<number | null>(null)
  const [menu, setMenu] = useState<MenuTarget>({ kind: 'grid' })
  const rows = Array.from({ length: song.scenes }, (_, row) => row), last = song.tracks.length - 1

  const keyDown = (e: ReactKeyboardEvent) => {
    if (e.target instanceof HTMLElement && e.target.closest('[role=slider], [role=menu], [role=combobox]')) return
    const { track, slot } = selected, mod = e.metaKey || e.ctrlKey, key = e.key.toLowerCase()
    const move = (dt: number, ds: number) => {
      e.preventDefault()
      const t = Math.max(0, Math.min(last, track + dt)), s = Math.max(0, Math.min(song.scenes - 1, (slot ?? -1) + ds))
      actions.select({ track: t, slot: s }); focusSlot(t, s)
    }
    if (e.key === 'ArrowUp') move(0, -1)
    else if (e.key === 'ArrowDown') move(0, 1)
    else if (e.key === 'ArrowLeft') move(-1, 0)
    else if (e.key === 'ArrowRight') move(1, 0)
    else if (slot === null) return
    else if (mod && key === 'v') { e.preventDefault(); actions.pasteClip(track, slot) }
    else if (!song.tracks[track].clips[slot]) { if (e.key === 'Enter') { e.preventDefault(); actions.createClip(track, slot) } }
    else if (e.key === 'Enter') { e.preventDefault(); actions.launch(track, slot) }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); actions.deleteClip(track, slot) }
    else if (mod && key === 'd') { e.preventDefault(); actions.duplicateClip(track, slot) }
    else if (mod && key === 'c') { e.preventDefault(); actions.copyClip(track, slot) }
    else if (mod && key === 'x') { e.preventDefault(); actions.copyClip(track, slot); actions.deleteClip(track, slot) }
  }

  // Clips drag from slot to slot; tracks drag by their names, anywhere along the columns.
  const dragging = (e: DragEvent, type: string) => e.dataTransfer.types.includes(type)
  const clipDragStart = (e: DragEvent, track: number, slot: number) => {
    e.dataTransfer.setData(CLIP_DRAG, `${track}:${slot}`); e.dataTransfer.effectAllowed = 'copyMove'
  }
  const trackDragStart = (e: DragEvent, track: number) => {
    e.dataTransfer.setData(TRACK_DRAG, String(track)); e.dataTransfer.effectAllowed = 'move'
  }
  const columnOver = (e: DragEvent, track: number) => {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
    e.preventDefault(); e.dataTransfer.dropEffect = 'move'
    setTrackDrop(e.clientX < box.left + box.width / 2 ? track : track + 1); setDropTarget(null)
  }
  const cellOver = (e: DragEvent, track: number, id: string) => {
    if (dragging(e, TRACK_DRAG)) { columnOver(e, track); return }
    if (!dragging(e, CLIP_DRAG)) return
    e.preventDefault(); e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move'; setDropTarget(id)
  }
  const dragEnd = () => { setDropTarget(null); setTrackDrop(null) }
  const drop = (e: DragEvent, track: number, slot: number | null) => {
    e.preventDefault()
    const movedTrack = e.dataTransfer.getData(TRACK_DRAG), from = e.dataTransfer.getData(CLIP_DRAG), to = trackDrop
    dragEnd()
    if (movedTrack !== '' && to !== null) { actions.moveTrack(Number(movedTrack), to); return }
    if (!from || slot === null) return
    const [ft, fs] = from.split(':').map(Number)
    if (ft !== track || fs !== slot) actions.moveClip({ track: ft, slot: fs }, { track, slot }, e.altKey)
    focusSlot(track, slot)
  }

  /** A right-click selects what it lands on and sets the menu to match. */
  const contextMenu = (e: ReactMouseEvent) => {
    const at = (e.target as HTMLElement).closest<HTMLElement>('[data-menu]')?.dataset.menu?.split(':') ?? ['grid']
    const [kind, a, b] = [at[0], Number(at[1]), Number(at[2])]
    if (kind === 'clip' || kind === 'slot') { setMenu({ kind, track: a, slot: b }); actions.select({ track: a, slot: b }) }
    else if (kind === 'track') { setMenu({ kind, track: a }); actions.select({ track: a, slot: null }) }
    else if (kind === 'scene') setMenu({ kind, row: a })
    else setMenu({ kind: 'grid' })
  }

  const colors = song.tracks.map((t, i) => trackColor(i, t.color))
  const colorMenu = (current: string, own: boolean, fallback: string, onPick: (color: string | undefined) => void) => <ContextMenuSub>
    <ContextMenuSubTrigger><span className="clip-swatch" style={{ '--clip': current } as CSSProperties} />Colour</ContextMenuSubTrigger>
    <ContextMenuSubContent>
      <div className="clip-colors" role="group" aria-label="Colours">
        {CLIP_COLORS.map(c => <ContextMenuItem key={c.color} className="clip-color" aria-label={c.name} title={c.name} data-current={c.color === current || undefined}
          style={{ '--clip': c.color } as CSSProperties} onSelect={() => onPick(c.color)} />)}
      </div>
      <ContextMenuSeparator />
      <ContextMenuItem onSelect={() => onPick(undefined)} disabled={!own}>{fallback}</ContextMenuItem>
    </ContextMenuSubContent>
  </ContextMenuSub>
  const menuItems = () => {
    switch (menu.kind) {
      case 'clip': {
        const { track, slot } = menu, clip = song.tracks[track]?.clips[slot]
        if (!clip) return null
        return <>
          <ContextMenuItem onSelect={() => actions.launch(track, slot)}>Launch<ContextMenuShortcut>↵</ContextMenuShortcut></ContextMenuItem>
          <ContextMenuItem onSelect={() => actions.rename({ track, slot })}>Rename…</ContextMenuItem>
          {colorMenu(clip.color ?? colors[track], !!clip.color, 'The track’s colour', c => actions.setClipColor(track, slot, c))}
          <ContextMenuSeparator />
          <ContextMenuItem onSelect={() => { actions.copyClip(track, slot); actions.deleteClip(track, slot) }}>Cut<ContextMenuShortcut>⌘X</ContextMenuShortcut></ContextMenuItem>
          <ContextMenuItem onSelect={() => actions.copyClip(track, slot)}>Copy<ContextMenuShortcut>⌘C</ContextMenuShortcut></ContextMenuItem>
          <ContextMenuItem onSelect={() => actions.pasteClip(track, slot)} disabled={!actions.canPaste}>Paste over it<ContextMenuShortcut>⌘V</ContextMenuShortcut></ContextMenuItem>
          <ContextMenuItem onSelect={() => actions.duplicateClip(track, slot)}>Duplicate<ContextMenuShortcut>⌘D</ContextMenuShortcut></ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem variant="destructive" onSelect={() => actions.deleteClip(track, slot)}>Delete clip<ContextMenuShortcut>⌫</ContextMenuShortcut></ContextMenuItem>
        </>
      }
      case 'slot': return <>
        <ContextMenuItem onSelect={() => actions.createClip(menu.track, menu.slot)}>New clip<ContextMenuShortcut>↵</ContextMenuShortcut></ContextMenuItem>
        <ContextMenuItem onSelect={() => actions.pasteClip(menu.track, menu.slot)} disabled={!actions.canPaste}>Paste<ContextMenuShortcut>⌘V</ContextMenuShortcut></ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => actions.launch(menu.track, null)}>Stop the track</ContextMenuItem>
      </>
      case 'track': {
        const { track } = menu, t = song.tracks[track]
        if (!t) return null
        return <>
          <ContextMenuItem onSelect={() => actions.rename({ track, slot: null })}>Rename…</ContextMenuItem>
          {colorMenu(colors[track], !!t.color, 'The colour by its place', color => actions.changeTrack(track, { color }))}
          <ContextMenuSeparator />
          <ContextMenuItem onSelect={() => actions.insertTrack(track + 1)} disabled={song.tracks.length >= MAX_TRACKS}>Insert track</ContextMenuItem>
          <ContextMenuItem onSelect={() => actions.duplicateTrack(track)} disabled={song.tracks.length >= MAX_TRACKS}>Duplicate track</ContextMenuItem>
          <ContextMenuItem onSelect={() => actions.moveTrack(track, track - 1)} disabled={track === 0}>Move left</ContextMenuItem>
          <ContextMenuItem onSelect={() => actions.moveTrack(track, track + 2)} disabled={track === last}>Move right</ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem variant="destructive" onSelect={() => actions.deleteTrack(track)} disabled={song.tracks.length <= 1}>Delete track</ContextMenuItem>
        </>
      }
      case 'scene': return <>
        <ContextMenuItem onSelect={() => actions.launchScene(menu.row)}>Launch scene</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => actions.insertScene(menu.row)} disabled={song.scenes >= MAX_SCENES}>Insert scene below</ContextMenuItem>
        <ContextMenuItem onSelect={() => actions.duplicateScene(menu.row)} disabled={song.scenes >= MAX_SCENES}>Duplicate scene</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" onSelect={() => actions.deleteScene(menu.row)} disabled={song.scenes <= 1}>Delete scene</ContextMenuItem>
      </>
      default: return <>
        <ContextMenuItem onSelect={actions.addTrack} disabled={song.tracks.length >= MAX_TRACKS}>Add track</ContextMenuItem>
        <ContextMenuItem onSelect={() => actions.insertScene(song.scenes - 1)} disabled={song.scenes >= MAX_SCENES}>Add scene</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={actions.stopAll}>Stop all clips</ContextMenuItem>
      </>
    }
  }

  // Fixed columns for the tracks, an empty one taking up the rest, and the scenes on the right. The columns run down
  // to the mixers along the foot, however few scenes there are.
  const master = { gridColumn: -2 }
  return <ContextMenu>
    <ContextMenuTrigger asChild>
      <div className="session" role="grid" aria-label="Session" aria-rowcount={song.scenes + 2} onKeyDown={keyDown} onContextMenu={contextMenu} onDragEnd={dragEnd}
        style={{ gridTemplateColumns: `repeat(${song.tracks.length}, ${COLUMN_WIDTH}px) minmax(0, 1fr) 64px`, gridTemplateRows: `30px repeat(${song.scenes}, 24px) minmax(0, 1fr) auto` }}>
        {song.tracks.map((t, i) => <div key={i} role="columnheader" data-menu={`track:${i}`}
          className={`session-head${selected.track === i && selected.slot === null ? ' is-selected' : ''}${mix.silent(i) ? ' is-muted' : ''}${trackDrop === i ? ' is-drop-before' : ''}${trackDrop === i + 1 && i === last ? ' is-drop-after' : ''}`}
          style={{ '--clip': colors[i] } as CSSProperties} onDragOver={e => { if (dragging(e, TRACK_DRAG)) columnOver(e, i) }} onDrop={e => drop(e, i, null)}>
          <button type="button" className="session-head-name" draggable onDragStart={e => trackDragStart(e, i)}
            onClick={() => actions.select({ track: i, slot: null })} title={`${t.name}: click for its sound and mixer, drag to move it`}>
            <strong>{t.name}</strong>
          </button>
        </div>)}
        <div role="columnheader" className="session-head session-master-head" style={master} data-menu="grid">
          <Button type="button" variant="ghost" size="icon-xs" aria-label="Add track" title="Add track" onClick={actions.addTrack} disabled={song.tracks.length >= MAX_TRACKS}><Plus /></Button>
        </div>

        {rows.map(row => <div key={row} role="row" className="session-row">
          {song.tracks.map((t, i) => {
            const clip = t.clips[row] ?? null, state = states[i], id = `${i}:${row}`
            const isPlaying = !!clip && playing && state?.slot === row, isQueued = state?.queued === row
            const isSelected = selected.track === i && selected.slot === row
            const cls = `session-slot${clip ? ' is-filled' : ' is-empty'}${isPlaying ? ' is-playing' : ''}${isQueued ? ' is-queued' : ''}${isSelected ? ' is-selected' : ''}${dropTarget === id ? ' is-drop' : ''}${trackDrop === i ? ' is-drop-before' : ''}`
            const cell = { role: 'gridcell', 'aria-selected': isSelected, onDragOver: (e: DragEvent) => cellOver(e, i, id), onDragLeave: () => setDropTarget(d => d === id ? null : d), onDrop: (e: DragEvent) => drop(e, i, row) }
            if (!clip) return <div key={i} {...cell} className={cls} data-menu={`slot:${i}:${row}`}>
              <button type="button" className="session-launch session-stop" tabIndex={-1} aria-label={`Stop ${t.name} (scene ${row + 1})`} title="Stop this track on the next bar"
                onClick={() => actions.launch(i, null)}><Square /></button>
              <button type="button" className="session-slot-body" data-slot-id={id} aria-label={`Empty slot: ${t.name}, scene ${row + 1}`} title="Double-click for a new clip"
                onClick={() => actions.select({ track: i, slot: row })} onDoubleClick={() => actions.createClip(i, row)} />
            </div>
            const progress = isPlaying ? state.step / (clip.bars * STEPS_PER_BAR) : 0
            return <div key={i} {...cell} className={cls} data-menu={`clip:${i}:${row}`} style={{ '--clip': clip.color ?? colors[i] } as CSSProperties}>
              <button type="button" className="session-launch" aria-label={`Launch ${t.name} ${clipLabel(clip)} (scene ${row + 1})`} aria-pressed={isPlaying}
                title="Launch on the next bar" onClick={() => actions.launch(i, row)}><Play /></button>
              <button type="button" className="session-slot-body" data-slot-id={id} draggable onDragStart={e => clipDragStart(e, i, row)}
                aria-label={`${t.name}: ${clipLabel(clip)}, scene ${row + 1}`} title="Click to edit, drag to move (Alt: copy), right-click for more"
                onClick={() => actions.select({ track: i, slot: row })}>
                <span>{clipLabel(clip)}</span>
              </button>
              {isPlaying && <span className="session-progress" style={{ transform: `scaleX(${progress})` }} />}
            </div>
          })}
          <div role="gridcell" className="session-scene" style={master} data-menu={`scene:${row}`}>
            <button type="button" className="session-scene-launch" aria-label={`Launch scene ${row + 1}`} title="Launch this row on the next bar (right-click for more)" onClick={() => actions.launchScene(row)}>
              <Play /><span>{row + 1}</span>
            </button>
          </div>
        </div>)}

        {song.tracks.map((_, i) => <div key={i} className={`session-fill${trackDrop === i ? ' is-drop-before' : ''}`} aria-hidden
          onDragOver={e => { if (dragging(e, TRACK_DRAG)) columnOver(e, i) }} onDrop={e => drop(e, i, null)} />)}
        <div className="session-fill session-master-fill" style={master} aria-hidden />

        {song.tracks.map((t, i) => <div key={i} className={`session-mixer${mix.silent(i) ? ' is-muted' : ''}`} data-menu={`track:${i}`}>
          <div className="session-mixer-buttons">
            <Button type="button" variant="ghost" size="icon-xs" aria-label={`Stop ${t.name}`} title="Stop this track on the next bar" onClick={() => actions.launch(i, null)}
              disabled={states[i]?.slot == null && states[i]?.queued === undefined}><Square /></Button>
            <span className="music-lab-mix">
              <MixToggle aria-label={`Mute ${t.name}`} title="Mute" pressed={mix.muted(i)} onPressedChange={() => mix.toggleMute(i)}>M</MixToggle>
              <MixToggle aria-label={`Solo ${t.name}`} title="Solo" pressed={mix.soloed(i)} onPressedChange={() => mix.toggleSolo(i)}>S</MixToggle>
            </span>
          </div>
          <RangeControl label={`${t.name} level`} value={t.level} min={0} max={1} onChange={level => actions.changeTrack(i, { level })} />
        </div>)}
        <div className="session-mixer session-master-mixer" style={master}>
          <Button type="button" variant="outline" size="xs" onClick={actions.stopAll} aria-label="Stop clips" title="Stop every clip on the next bar"><Square /> All</Button>
        </div>
      </div>
    </ContextMenuTrigger>
    <ContextMenuContent container={container} className="min-w-48">{menuItems()}</ContextMenuContent>
  </ContextMenu>
}
