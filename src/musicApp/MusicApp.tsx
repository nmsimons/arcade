import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Circle, CornerUpLeft, Play, Redo2, Square, Undo2 } from 'lucide-react'
import { LAB_PATH } from '../branding/lab'
import { HIDDEN_LOOKAHEAD, LOOKAHEAD, MusicEngine, renderPreset, trackId } from '../music/musicEngine'
import type { ChannelId } from '../music/musicEngine'
import { MAX_SCENES, MAX_TRACKS, RANGES, newClip, newTrack, readPreset } from '../music/musicPreset'
import type { Clip, MusicPreset, PartName, Region, Track } from '../music/musicPreset'
import { arrangementEnd, place, recordTake, regionEnd, tidyRegion } from '../music/musicArrangement'
import type { Take } from '../music/musicArrangement'
import { newSong, patchOf, withKit, withPatch } from '../music/musicLibrary'
import type { KitFile, Library, LibraryKind, PatchFile } from '../music/musicLibrary'
import { deleteMusic, listMusic, writeMusic } from '../music/musicFiles'
import { readKit } from '../music/musicKit'
import { NOTE_NAMES, SCALE_NAMES } from '../music/musicTheory'
import type { ScaleName } from '../music/musicTheory'
import { PianoRoll } from './PianoRoll'
import { Session } from './Session'
import { Arrangement } from './Arrangement'
import type { ArrangementActions } from './Arrangement'
import { useClipStates } from './useClipStates'
import type { Selection, SessionActions, SessionMix } from './Session'
import { TrackPanel } from './TrackPanel'
import { SongPanel } from './SongPanel'
import { MixToggle, Picker } from './EditorControls'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PortalContainer, draggingSlider, trackColor } from './editorFormat'
import './MusicApp.css'

/** The arcade's music studio (docs/music.md), development-only: make and edit the songs, patches and kits every game
 * plays from public/music. On top, the session grid of clips to launch and play with (Session.tsx), or the arrangement
 * that records what is played there (Arrangement.tsx); below, the selected clip, its track's sound, or the whole song. Nothing here touches a game until a song is saved. The draft is
 * kept under its old key, from when the studio was L.A.B.'s music lab, so work in progress survives the move. */
const STORAGE_KEY = 'arcade.jumping.music-lab.v1'
const LAYOUT_KEY = 'arcade.music-studio.layout.v1'
const MIN_DETAIL = 180

/** The song being edited survives a reload, saved or not: `file` is the song file it was opened from or saved to,
 * and `savedText` what that file held, to tell unsaved changes. */
interface Session { draft: MusicPreset; file: string | null; savedText: string }
const text = (song: MusicPreset) => JSON.stringify(song)
function readSession(): Session & { fresh?: boolean } {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    // Sessions from before song files (a `saved` list of browser presets) start fresh.
    // What the file held is read as the draft is, so a draft kept in an older format is not taken for an edit.
    if (raw && typeof raw === 'object' && raw.draft && !('saved' in raw)) return { draft: readPreset(raw.draft), file: typeof raw.file === 'string' ? raw.file : null,
      savedText: typeof raw.savedText === 'string' && raw.savedText ? text(readPreset(JSON.parse(raw.savedText))) : '' }
  } catch { /* Start fresh. */ }
  return { draft: readPreset({ name: 'Untitled song' }), file: null, savedText: '', fresh: true }
}
const download = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob), a = document.createElement('a')
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const downloadName = (preset: MusicPreset, ext: string) => `${preset.name.replace(/[^\w-]+/g, '-').toLowerCase() || 'music'}.${ext}`
const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || target.matches('input:not([type=range]):not([type=checkbox]), textarea, select'))
/** The first slot of a track with a clip in it, if any. */
const firstClip = (track: Track | undefined) => Math.max(0, track?.clips.findIndex(c => c) ?? 0)
/** A slot of a track, made if the track has fewer. */
function put(track: Track, slot: number, clip: Clip | null) {
  while (track.clips.length <= slot) track.clips.push(null)
  track.clips[slot] = clip
  while (track.clips.length && !track.clips[track.clips.length - 1]) track.clips.pop()
}
const readLayout = () => { try { return JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}') ?? {} } catch { return {} } }
const readDetailHeight = () => {
  const v = Number(readLayout().detail)
  return v >= MIN_DETAIL ? v : Math.round(window.innerHeight * .48)
}
type View = 'session' | 'arrangement'
/** A clip copied from the grid or a region of the arrangement, with the region's length and offset if it was one. */
interface Clipboard { clip: Clip; bars?: number; offset?: number }
/** A track's arrangement set, or left out when empty. */
const setLane = (track: Track, regions: Region[]) => { if (regions.length) track.arrangement = regions; else delete track.arrangement }
const laneOf = (track: Track) => track.arrangement ?? []

export default function MusicApp() {
  const [{ draft, file, savedText, fresh }, setState] = useState<Session & { fresh?: boolean }>(readSession)
  const [library, setLibrary] = useState<Library | null>(null)
  /** The studio root: lists and menus open in it, where the shadcn tokens are defined. */
  const [root, setRoot] = useState<HTMLElement | null>(null)
  const [libraryError, setLibraryError] = useState('')
  const [playing, setPlaying] = useState(false)
  const [fade, setFade] = useState(4)
  const [muted, setMuted] = useState<Set<ChannelId>>(new Set())
  const [solo, setSolo] = useState<ChannelId | null>(null)
  const [underwater, setUnderwater] = useState(false)
  const [ducked, setDucked] = useState(false)
  const [selected, setSelected] = useState<Selection>(() => ({ track: 0, slot: firstClip(draft.tracks[0]) }))
  const [tab, setTab] = useState<'clip' | 'track' | 'song'>('clip')
  const [detailHeight, setDetailHeight] = useState(readDetailHeight)
  const [view, setView] = useState<View>(() => readLayout().view === 'arrangement' ? 'arrangement' : 'session')
  /** Where the transport starts, in bars: the arrangement's start marker. */
  const [marker, setMarker] = useState(0)
  /** Recording: what is played on the grid is written into the arrangement. */
  const [armed, setArmed] = useState(false)
  const [notice, setNotice] = useState('')
  const [renderLength, setRenderLength] = useState(60)
  /** A clip copied or cut, to paste into a slot or onto the arrangement. */
  const [clipboard, setClipboard] = useState<Clipboard | null>(null)
  const [rendering, setRendering] = useState(false)
  const [, setHistoryVersion] = useState(0)
  const ctx = useRef<AudioContext | null>(null), engine = useRef<MusicEngine | null>(null), draftRef = useRef(draft)
  const history = useRef<{ past: MusicPreset[]; future: MusicPreset[]; at: number; slider: string | null }>({ past: [], future: [], at: 0, slider: null })
  const mixer = useRef({ muted, solo, underwater, ducked })
  mixer.current = { muted, solo, underwater, ducked }

  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify({ draft, file, savedText })) }, [draft, file, savedText])
  useEffect(() => { localStorage.setItem(LAYOUT_KEY, JSON.stringify({ detail: detailHeight, view })) }, [detailHeight, view])
  const dirty = text(draft) !== savedText
  const refresh = useCallback(async () => {
    try { const next = await listMusic(); setLibrary(next); setLibraryError(''); return next }
    catch (error) { setLibraryError(error instanceof Error ? error.message : String(error)); return null }
  }, [])

  /** The page's one engine, made on the first click (browsers start audio only after one). */
  const ensureEngine = useCallback(() => {
    ctx.current ??= new AudioContext()
    if (ctx.current.state === 'suspended') void ctx.current.resume()
    if (!engine.current) {
      const e = new MusicEngine(ctx.current, draftRef.current), m = mixer.current
      for (const id of m.muted) e.setMuted(id, true)
      e.setSolo(m.solo); e.setUnderwater(m.underwater, 0); e.setDucked(m.ducked, 0)
      e.lookahead = document.hidden ? HIDDEN_LOOKAHEAD : LOOKAHEAD
      engine.current = e
    }
    return engine.current
  }, [])
  const currentEngine = useCallback(() => engine.current, [])

  /** Change the preset being edited; the music follows within a moment, or over `glide` seconds. Each edit is an
   * undo step, except that a slider's drag (its moves less than a second apart) is one. */
  const change = useCallback((next: MusicPreset, glide = .08, record = true) => {
    const h = history.current, now = Date.now()
    if (record) {
      const slider = draggingSlider()
      if (!slider || slider !== h.slider || now - h.at > 1000) { h.past.push(draftRef.current); if (h.past.length > 200) h.past.shift(); setHistoryVersion(v => v + 1) }
      h.at = now; h.slider = slider; h.future = []
    }
    draftRef.current = next; setState(s => ({ ...s, draft: next })); engine.current?.apply(next, glide)
  }, [])
  const edit = (mutate: (p: MusicPreset) => void) => { const next = structuredClone(draftRef.current); mutate(next); change(next) }
  const editPart = <K extends PartName>(part: K, values: Partial<MusicPreset['parts'][K]>) => edit(p => { Object.assign(p.parts[part], values) })
  const editTrack = (index: number, values: Partial<Track>) => edit(p => { Object.assign(p.tracks[index], values) })
  const editClip = (index: number, slot: number, values: Partial<Clip>) => edit(p => {
    const clip = p.tracks[index].clips[slot]
    if (!clip) return
    Object.assign(clip, values)
    if (!clip.name) delete clip.name
    if (!clip.automation) delete clip.automation
    if (!clip.color) delete clip.color
  })
  const undo = useCallback(() => {
    const h = history.current, previous = h.past.pop()
    if (!previous) return
    h.future.push(draftRef.current); h.slider = null; change(previous, .08, false); setHistoryVersion(v => v + 1)
  }, [change])
  const redo = useCallback(() => {
    const h = history.current, next = h.future.pop()
    if (!next) return
    h.past.push(draftRef.current); h.slider = null; change(next, .08, false); setHistoryVersion(v => v + 1)
  }, [change])

  /** Write a finished recording into the arrangement. */
  const keepTake = (take: Take | null) => {
    if (!take) return
    const lanes = recordTake(draftRef.current.tracks, take)
    edit(p => { p.tracks.forEach((t, i) => setLane(t, lanes[i] ?? [])) })
    setNotice(`Recorded bars ${take.from + 1} to ${take.to} into the arrangement.`)
  }
  const keepTakeRef = useRef(keepTake)
  keepTakeRef.current = keepTake
  const transport = useRef({ marker, view, armed })
  transport.current = { marker, view, armed }
  /** The transport, from the start marker: in the arrangement, every track follows it; on the grid, the clips that
   * were playing when it stopped play again (the first scene's, to begin with). Recording starts with it if armed. */
  const play = useCallback(() => {
    const e = ensureEngine(), { marker, view, armed } = transport.current
    e.start(undefined, undefined, { bar: marker, arrangement: view === 'arrangement' })
    if (armed) e.startRecording()
    setPlaying(true)
  }, [ensureEngine])
  const stop = useCallback(() => {
    const e = engine.current
    if (e?.recording) { keepTakeRef.current(e.takeRecording()); setArmed(false) }
    e?.stop(); setPlaying(false)
  }, [])
  /** Arm recording, or (playing) start it from this bar, or end it and keep what was played. */
  const toggleRecord = () => {
    const e = engine.current
    if (!e?.playing) { setArmed(a => !a); return }
    if (e.recording) { keepTake(e.takeRecording()); setArmed(false) }
    else { e.startRecording(); setArmed(true) }
  }

  useEffect(() => {
    const timer = setInterval(() => engine.current?.tick(), 25)
    const visibility = () => { if (engine.current) engine.current.lookahead = document.hidden ? HIDDEN_LOOKAHEAD : LOOKAHEAD }
    document.addEventListener('visibilitychange', visibility)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', visibility) }
  }, [])
  useEffect(() => () => { engine.current?.dispose(); void ctx.current?.close() }, [])

  const toggleMute = (id: ChannelId) => {
    const next = new Set(muted); if (next.has(id)) next.delete(id); else next.add(id)
    setMuted(next); engine.current?.setMuted(id, next.has(id))
  }
  const toggleSolo = (id: ChannelId) => { const next = solo === id ? null : id; setSolo(next); engine.current?.setSolo(next) }
  const silenced = (id: ChannelId) => solo ? solo !== id : muted.has(id)
  const mixButtons = (id: ChannelId, name: string) => <div className="music-lab-mix">
    <MixToggle aria-label={`Mute ${name}`} title="Mute" pressed={muted.has(id)} onPressedChange={() => toggleMute(id)}>M</MixToggle>
    <MixToggle aria-label={`Solo ${name}`} title="Solo" pressed={solo === id} onPressedChange={() => toggleSolo(id)}>S</MixToggle>
  </div>
  const mix: SessionMix = {
    muted: i => muted.has(trackId(i)), soloed: i => solo === trackId(i), silent: i => silenced(trackId(i)),
    toggleMute: i => toggleMute(trackId(i)), toggleSolo: i => toggleSolo(trackId(i)),
  }

  const select = (next: Selection) => { setSelected(next); setTab(next.slot === null && next.region == null ? 'track' : 'clip') }
  /** Rearrange the tracks: `order` gives each new track's old index, or null for `made` (in order). The music, mute
   * and solo follow each track to its new place. */
  const restructure = (order: (number | null)[], made: Track[] = []) => {
    const old = draftRef.current.tracks, fresh = [...made]
    engine.current?.remapTracks(order)
    edit(p => { p.tracks = order.map(o => o === null ? fresh.shift()! : structuredClone(old[o])) })
    const moved = (id: ChannelId): ChannelId | null => {
      if (!id.startsWith('track:')) return id
      const at = order.indexOf(Number(id.slice(6)))
      return at < 0 ? null : trackId(at)
    }
    const nextMuted = new Set([...muted].map(moved).filter((id): id is ChannelId => !!id)), nextSolo = solo && moved(solo)
    setMuted(nextMuted); setSolo(nextSolo)
    const e = engine.current
    if (e) { for (let i = 0; i < MAX_TRACKS; i++) e.setMuted(trackId(i), nextMuted.has(trackId(i))); e.setSolo(nextSolo) }
  }
  const indices = () => draftRef.current.tracks.map((_, i): number | null => i)
  /** A new track at `at` (by default the end), with the library's first synth patch if there is one. */
  const insertTrack = (at = draftRef.current.tracks.length) => {
    if (draftRef.current.tracks.length >= MAX_TRACKS) return
    const first = library?.patches.find(pt => pt.data.instrument === 'synth'), t = newTrack(`Track ${draftRef.current.tracks.length + 1}`, 'synth')
    const order = indices(); order.splice(at, 0, null)
    restructure(order, [first ? withPatch(t, first.data) : t])
    select({ track: at, slot: null })
  }
  const duplicateTrack = (index: number) => {
    if (draftRef.current.tracks.length >= MAX_TRACKS) return
    const copy = structuredClone(draftRef.current.tracks[index]), order = indices()
    copy.name = `${copy.name} copy`.slice(0, 30); order.splice(index + 1, 0, null)
    restructure(order, [copy])
    select({ track: index + 1, slot: null })
  }
  const removeTrack = (index: number) => {
    if (draftRef.current.tracks.length <= 1) return
    restructure(indices().filter(i => i !== index))
    setSelected({ track: Math.min(index, draftRef.current.tracks.length - 1), slot: null })
  }
  /** Move a track to sit before the track now at `to` (the end, past the last). */
  const moveTrack = (from: number, to: number) => {
    const order = indices(), at = to > from ? to - 1 : to
    if (at === from) return
    order.splice(from, 1); order.splice(at, 0, from)
    restructure(order)
    setSelected(s => ({ track: at, slot: s.track === from ? s.slot : null }))
  }
  /** Rows of the grid inserted or deleted: every track's clips move with them, playing ones too. */
  const shiftScenes = (at: number, by: 1 | -1) => engine.current?.remapSlots((_, s) => s < at ? s : by < 0 && s === at ? null : s + by)
  /** The session grid's clips and scenes. Launching while stopped starts the music with just what was launched. */
  const actions: SessionActions = {
    select,
    launch: (track, slot) => {
      const e = ensureEngine()
      if (!e.playing && slot !== null) { e.stopClips(); e.launch(track, slot); play() }
      else e.launch(track, slot)
    },
    launchScene: row => {
      const e = ensureEngine()
      e.launchScene(row)
      if (!e.playing) play()
    },
    stopAll: () => engine.current?.stopClips(),
    createClip: (track, slot) => { edit(p => { put(p.tracks[track], slot, newClip()); p.scenes = Math.max(p.scenes, slot + 1) }); select({ track, slot }) },
    deleteClip: (track, slot) => edit(p => { put(p.tracks[track], slot, null) }),
    duplicateClip: (track, slot) => {
      const t = draftRef.current.tracks[track], clip = t.clips[slot]
      if (!clip) return
      let to = slot + 1
      while (to < draftRef.current.scenes && t.clips[to]) to++
      if (to >= MAX_SCENES) { setNotice('No empty slot below to copy the clip into.'); return }
      edit(p => {
        if (to >= p.scenes || p.tracks[track].clips[to]) { for (const other of p.tracks) if (other.clips.length > to) other.clips.splice(to, 0, null); p.scenes++ }
        put(p.tracks[track], to, structuredClone(clip))
      })
      select({ track, slot: to })
    },
    // Onto a clip, a move swaps the two; a copy (Alt) replaces it.
    moveClip: (from, to, copy) => {
      const tracks = draftRef.current.tracks, clip = tracks[from.track].clips[from.slot], there = tracks[to.track].clips[to.slot] ?? null
      if (!clip) return
      edit(p => { if (!copy) put(p.tracks[from.track], from.slot, there && structuredClone(there)); put(p.tracks[to.track], to.slot, structuredClone(clip)) })
      if (!copy && from.track === to.track) engine.current?.remapSlots((t, s) => t !== from.track ? s : s === from.slot ? to.slot : s === to.slot ? from.slot : s)
      select(to)
    },
    copyClip: (track, slot) => { const clip = draftRef.current.tracks[track].clips[slot]; if (clip) setClipboard({ clip: structuredClone(clip) }) },
    pasteClip: (track, slot) => {
      if (!clipboard) return
      edit(p => { put(p.tracks[track], slot, structuredClone(clipboard.clip)); p.scenes = Math.max(p.scenes, slot + 1) })
      select({ track, slot })
    },
    canPaste: !!clipboard,
    setClipColor: (track, slot, color) => editClip(track, slot, { color }),
    rename: target => {
      select(target)
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>(target.slot === null && target.region == null ? 'input[aria-label="Track name"]' : 'input[aria-label="Clip name"]')?.select())
    },
    addTrack: insertTrack,
    insertTrack,
    duplicateTrack,
    deleteTrack: removeTrack,
    moveTrack,
    insertScene: after => {
      if (draftRef.current.scenes >= MAX_SCENES) return
      shiftScenes(after + 1, 1)
      edit(p => {
        for (const t of p.tracks) if (t.clips.length > after + 1) t.clips.splice(after + 1, 0, null)
        p.scenes++
      })
    },
    duplicateScene: row => {
      if (draftRef.current.scenes >= MAX_SCENES) return
      shiftScenes(row + 1, 1)
      edit(p => {
        for (const t of p.tracks) { if (t.clips.length > row + 1) t.clips.splice(row + 1, 0, null); const clip = t.clips[row]; if (clip) put(t, row + 1, structuredClone(clip)) }
        p.scenes++
      })
    },
    deleteScene: row => {
      const filled = draftRef.current.tracks.filter(t => t.clips[row]).length
      if (filled && !window.confirm(`Delete scene ${row + 1} and its ${filled} clip${filled === 1 ? '' : 's'}?`)) return
      if (draftRef.current.scenes <= 1) return
      shiftScenes(row, -1)
      edit(p => {
        for (const t of p.tracks) { t.clips.splice(row, 1); put(t, 0, t.clips[0] ?? null) }
        p.scenes--
      })
    },
    changeTrack: editTrack,
  }

  /** Edit a region's clip; its offset stays inside the clip's loop. */
  const editRegion = (index: number, at: number, values: Partial<Clip>) => edit(p => {
    const lane = laneOf(p.tracks[index]), region = lane[at]
    if (!region) return
    Object.assign(region.clip, values)
    if (!region.clip.name) delete region.clip.name
    if (!region.clip.automation) delete region.clip.automation
    if (!region.clip.color) delete region.clip.color
    lane[at] = tidyRegion(region)
  })
  /** Put a region on a track's lane, over what it covers, and select it. */
  const putRegion = (track: number, region: Region, from?: { track: number; index: number }) => {
    edit(p => {
      if (from) setLane(p.tracks[from.track], laneOf(p.tracks[from.track]).filter((_, k) => k !== from.index))
      setLane(p.tracks[track], place(laneOf(p.tracks[track]), region))
    })
    const start = Math.max(0, Math.round(region.start)), at = laneOf(draftRef.current.tracks[track]).findIndex(r => r.start === start)
    select({ track, slot: null, region: at < 0 ? null : at })
  }
  const regionOf = (track: number, index: number) => draftRef.current.tracks[track]?.arrangement?.[index]
  const arrangementActions: ArrangementActions = {
    select,
    moveRegion: (from, to, copy) => {
      const region = regionOf(from.track, from.index)
      if (!region) return
      putRegion(to.track, { ...structuredClone(region), start: to.start }, copy ? undefined : from)
    },
    resizeRegion: (track, index, values) => { const region = regionOf(track, index); if (region) putRegion(track, { ...region, ...values }, { track, index }) },
    createRegion: (track, start) => putRegion(track, { start, bars: 4, clip: newClip() }),
    deleteRegion: (track, index) => {
      edit(p => { setLane(p.tracks[track], laneOf(p.tracks[track]).filter((_, k) => k !== index)) })
      setSelected({ track, slot: null, region: null })
    },
    duplicateRegion: (track, index) => { const region = regionOf(track, index); if (region) putRegion(track, { ...structuredClone(region), start: regionEnd(region) }) },
    copyRegion: (track, index) => { const region = regionOf(track, index); if (region) setClipboard({ clip: structuredClone(region.clip), bars: region.bars, offset: region.offset }) },
    pasteRegion: (track, start) => {
      if (!clipboard) return
      putRegion(track, { start, bars: clipboard.bars ?? clipboard.clip.bars, offset: clipboard.offset, clip: structuredClone(clipboard.clip) })
    },
    canPaste: !!clipboard,
    splitRegion: (track, index, bar) => {
      const region = regionOf(track, index)
      if (!region || bar <= region.start || bar >= regionEnd(region)) return
      edit(p => {
        const lane = laneOf(p.tracks[track]), r = lane[index], cut = bar - r.start
        lane.splice(index, 1, { ...r, bars: cut }, tidyRegion({ ...structuredClone(r), start: bar, bars: r.bars - cut, offset: (r.offset ?? 0) + cut }))
      })
    },
    setRegionColor: (track, index, color) => editRegion(track, index, { color }),
    rename: actions.rename,
    setMarker,
  }

  // The library loads once; a first visit opens the first song file, or a new song if there are none.
  useEffect(() => {
    void refresh().then(next => {
      if (!next || !fresh) return
      const first = next.songs[0], song = first ? first.data : newSong(next)
      draftRef.current = song; setState({ draft: song, file: first?.file ?? null, savedText: first ? text(song) : '' })
      setSelected({ track: 0, slot: firstClip(song.tracks[0]) })
    })
  // Only on opening the studio.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Open a song (or start a new one), crossfading to it if the music is playing, as a level change would. */
  const open = (song: MusicPreset, from: string | null) => {
    if (text(draftRef.current) !== savedText && !window.confirm(`Discard the unsaved changes to “${draftRef.current.name}”?`)) return
    const next = readPreset(song)
    history.current = { past: [], future: [], at: 0, slider: null }; setHistoryVersion(v => v + 1)
    draftRef.current = next; setState({ draft: next, file: from, savedText: from ? text(next) : '' })
    engine.current?.takeRecording(); setArmed(false)
    engine.current?.apply(next, fade); engine.current?.resetClips()
    setSelected({ track: 0, slot: firstClip(next.tracks[0]) }); setTab('clip')
  }
  /** Write a library file. A name another file has asks before replacing it. */
  const write = async <K extends LibraryKind>(kind: K, data: Parameters<typeof writeMusic<K>>[1], from: string | null) => {
    try { return await writeMusic(kind, data, from) }
    catch (error) {
      if ((error as { status?: number }).status === 409 && window.confirm(`${(error as Error).message} Replace it?`)) return writeMusic(kind, data, from, true)
      throw error
    }
  }
  const saveSong = async (as = false) => {
    let song = draftRef.current
    if (as || !file) {
      const name = window.prompt('Save the song as:', as ? `${song.name} copy` : song.name)?.trim()
      if (!name) return
      song = { ...song, name }
    }
    try {
      const saved = await write('songs', song, as ? null : file)
      draftRef.current = saved.data; setState({ draft: saved.data, file: saved.file, savedText: text(saved.data) })
      engine.current?.apply(saved.data)
      setNotice(`Saved songs/${saved.file}.`); void refresh()
    } catch (error) { setNotice(`Not saved: ${error instanceof Error ? error.message : error}`) }
  }
  const saveRef = useRef(saveSong)
  saveRef.current = saveSong
  const deleteSong = async () => {
    if (!file || !window.confirm(`Delete the song file “${draftRef.current.name}” (songs/${file})?`)) return
    try { await deleteMusic('songs', file); setState(s => ({ ...s, file: null, savedText: '' })); setNotice(`Deleted songs/${file}.`); void refresh() }
    catch (error) { setNotice(`Not deleted: ${error instanceof Error ? error.message : error}`) }
  }

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); void saveRef.current(); return }
      if (typing(e.target)) return
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo() }
      else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo() }
      else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); if (engine.current?.playing) stop(); else play() }
      // Tab with nothing focused flips between the grid and the arrangement.
      else if (e.key === 'Tab' && !mod && (e.target === document.body || e.target === null)) { e.preventDefault(); setView(v => v === 'session' ? 'arrangement' : 'session') }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [play, stop, undo, redo])

  const p = draft, trackIndex = Math.min(selected.track, p.tracks.length - 1), track = p.tracks[trackIndex]
  // Each view edits what it shows: a slot of the grid, or a region of the arrangement.
  const slot = view === 'session' && selected.slot !== null && selected.slot < p.scenes ? selected.slot : null
  const regionIndex = view === 'arrangement' && selected.region != null && track.arrangement?.[selected.region] ? selected.region : null
  const clip = regionIndex !== null ? track.arrangement![regionIndex].clip : slot === null ? null : track.clips[slot] ?? null

  /** Save the selected track's sound to the library: over the patch or kit it came from, or as a new one. */
  const saveSound = async (asNew: boolean) => {
    const t = draftRef.current.tracks[trackIndex], drums = t.instrument === 'drums', kind = drums ? 'kit' : 'patch'
    const current = drums ? library?.kits.find(k => k.data.name === t.patch) : library?.patches.find(pt => pt.data.name === t.patch)
    const name = asNew || !current ? window.prompt(`Save this ${kind} as:`, t.patch ? `${t.patch} copy` : t.name)?.trim() : current.data.name
    if (!name) return
    try {
      const saved = drums ? await write('kits', { name, kit: readKit(t.kit) } satisfies KitFile, asNew ? null : current?.file ?? null)
        : await write('patches', patchOf(t, name) satisfies PatchFile, asNew ? null : current?.file ?? null)
      editTrack(trackIndex, { patch: saved.data.name })
      setNotice(`Saved ${drums ? 'kits' : 'patches'}/${saved.file}.`); void refresh()
    } catch (error) { setNotice(`Not saved: ${error instanceof Error ? error.message : error}`) }
  }
  /** Remove the selected track's patch or kit from the library. Tracks that loaded it keep their own copies. */
  const deleteSound = async () => {
    const t = draftRef.current.tracks[trackIndex], drums = t.instrument === 'drums'
    const entry = drums ? library?.kits.find(k => k.data.name === t.patch) : library?.patches.find(pt => pt.data.name === t.patch)
    if (!entry || !window.confirm(`Delete the ${drums ? 'kit' : 'patch'} “${entry.data.name}” from the library (${drums ? 'kits' : 'patches'}/${entry.file})? Tracks that use it keep their own copy.`)) return
    try { await deleteMusic(drums ? 'kits' : 'patches', entry.file); setNotice(`Deleted ${drums ? 'kits' : 'patches'}/${entry.file}.`); void refresh() }
    catch (error) { setNotice(`Not deleted: ${error instanceof Error ? error.message : error}`) }
  }
  const loadSound = (value: string) => {
    const [kind, name] = value.split(':') as ['patch' | 'kit', string], t = draftRef.current.tracks[trackIndex]
    const patch = kind === 'patch' ? library?.patches.find(pt => pt.file === name) : null, kit = kind === 'kit' ? library?.kits.find(k => k.file === name) : null
    if (patch) editTrack(trackIndex, withPatch(t, patch.data))
    else if (kit) editTrack(trackIndex, withKit(t, kit.data))
  }
  const renderWav = async () => {
    const song = draftRef.current, whole = !renderLength && arrangementEnd(song.tracks) > 0
    // The whole arrangement, and four seconds after for the echoes to die away.
    const seconds = whole ? arrangementEnd(song.tracks) * 4 * 60 / song.tempo + 4 : renderLength || 60
    setRendering(true); setNotice(`Rendering ${Math.round(seconds)} s…`)
    try { download(await renderPreset(song, seconds, undefined, whole), downloadName(song, 'wav')); setNotice(`Rendered ${Math.round(seconds)} s of “${song.name}”.`) }
    catch (error) { setNotice(`Rendering failed: ${error instanceof Error ? error.message : error}`) }
    setRendering(false)
  }
  const clipPosition = useCallback(() => {
    const e = engine.current
    if (!e?.playing || (slot === null && regionIndex === null)) return null
    const state = e.clipStates()[trackIndex]
    if (regionIndex !== null) return state?.arranged && state.region === regionIndex ? state.step : null
    return !state?.arranged && state?.slot === slot ? state.step : null
  }, [trackIndex, slot, regionIndex])

  /** Drag the bar between the grid and the panel below to share the height. */
  const resize = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    const startY = e.clientY, start = detailHeight
    e.currentTarget.setPointerCapture(e.pointerId)
    const move = (m: PointerEvent) => setDetailHeight(Math.max(MIN_DETAIL, Math.min(window.innerHeight - 220, start + startY - m.clientY)))
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }

  const songOptions = [
    ...(!file ? [{ value: '', label: `${p.name} (not saved)` }] : []),
    ...(library?.songs ?? []).map(s => ({ value: s.file, label: s.data.name })),
  ]

  // The studio's own menus replace the browser's, except in text fields.
  return <PortalContainer.Provider value={root}><main className="music-studio music-lab music-studio-ui" ref={setRoot} style={{ '--detail': `${detailHeight}px` } as CSSProperties}
    onContextMenu={e => { if (!typing(e.target)) e.preventDefault() }}>
    <header className="studio-bar">
      <h1>Music studio</h1>
      <div className="studio-transport" role="group" aria-label="Transport">
        <Button type="button" size="sm" className="music-lab-play" onClick={playing ? stop : play} title="Space">{playing ? <><Square /> Stop</> : <><Play /> Play</>}</Button>
        <Button type="button" variant="ghost" size="icon-sm" className="studio-record" aria-label="Record" aria-pressed={armed} onClick={toggleRecord}
          title={armed ? 'Recording into the arrangement: click to stop recording' : 'Record what the grid plays into the arrangement, from the start marker'}><Circle /></Button>
        {playing && <BackToArrangement engine={currentEngine} song={p} onBack={() => engine.current?.backToArrangement()} />}
        <Position engine={currentEngine} playing={playing} />
      </div>
      <div className="studio-views" role="group" aria-label="View">
        <Button type="button" variant={view === 'session' ? 'secondary' : 'ghost'} size="sm" aria-pressed={view === 'session'} onClick={() => setView('session')} title="The session grid (Tab)">Session</Button>
        <Button type="button" variant={view === 'arrangement' ? 'secondary' : 'ghost'} size="sm" aria-pressed={view === 'arrangement'} onClick={() => setView('arrangement')} title="The arrangement (Tab)">Arrangement</Button>
      </div>
      <div className="studio-song-settings">
        <label className="studio-field">Tempo
          <Input type="number" aria-label="Tempo" className="h-7 w-16 bg-background" min={RANGES.tempo[0]} max={RANGES.tempo[1]} value={p.tempo}
            onChange={e => { const v = Number(e.target.value); if (v >= RANGES.tempo[0] && v <= RANGES.tempo[1]) edit(d => { d.tempo = v }) }} />
        </label>
        <Picker<number> label="Key" value={p.root} options={NOTE_NAMES.map((name, i) => ({ value: 48 + i, label: name }))} onChange={v => edit(d => { d.root = v })} />
        <Picker<ScaleName> label="Scale" value={p.scale} options={SCALE_NAMES.map(s => ({ value: s, label: s }))} onChange={v => edit(d => { d.scale = v })} />
      </div>
      <div className="studio-file">
        <Picker<string> label="Song" value={file ?? ''} options={songOptions} disabled={!library} className="w-48"
          onChange={f => { const song = library?.songs.find(s => s.file === f); if (song) open(song.data, song.file) }} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button type="button" variant="outline" size="sm">File <ChevronDown /></Button></DropdownMenuTrigger>
          <DropdownMenuContent container={root} className="w-52">
            <DropdownMenuItem onSelect={() => void saveSong()} disabled={!!file && !dirty}>Save<DropdownMenuShortcut>⌘S</DropdownMenuShortcut></DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void saveSong(true)}>Save as…</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => library && open(newSong(library), null)} disabled={!library}>New song</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => void deleteSong()} disabled={!file}>Delete song…</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <span className="music-lab-file" title={file ? `public/music/songs/${file}` : undefined}>{libraryError || (dirty ? 'unsaved changes' : file ? 'saved' : 'not saved')}</span>
      </div>
      {notice && <p className="studio-notice" role="status">{notice}</p>}
      <div className="studio-end">
        <Button type="button" variant="ghost" size="icon-sm" onClick={undo} disabled={!history.current.past.length} aria-label="Undo" title="Undo (Cmd/Ctrl+Z)"><Undo2 /></Button>
        <Button type="button" variant="ghost" size="icon-sm" onClick={redo} disabled={!history.current.future.length} aria-label="Redo" title="Redo (Shift+Cmd/Ctrl+Z)"><Redo2 /></Button>
        <nav aria-label="Elsewhere">
          <Button asChild variant="ghost" size="sm"><Link to="/">Arcade</Link></Button>
          <Button asChild variant="ghost" size="sm"><Link to={`${LAB_PATH}/library`}>L.A.B. levels</Link></Button>
        </nav>
      </div>
    </header>

    <section className="studio-session" aria-label={view === 'session' ? 'Clips' : 'Arrangement'}>
      {view === 'session'
        ? <Session song={p} engine={currentEngine} playing={playing} selected={{ track: trackIndex, slot }} mix={mix} actions={actions} />
        : <Arrangement song={p} engine={currentEngine} playing={playing} selected={{ track: trackIndex, slot: null, region: regionIndex }} marker={marker} mix={mix} actions={arrangementActions} />}
    </section>
    <div className="studio-splitter" role="separator" aria-orientation="horizontal" aria-label="Resize the panel" onPointerDown={resize}
      onDoubleClick={() => setDetailHeight(Math.round(window.innerHeight * .48))} />

    <Tabs className="studio-detail" value={tab} onValueChange={v => setTab(v as typeof tab)}>
      <TabsList>
        <TabsTrigger value="clip">Clip</TabsTrigger>
        <TabsTrigger value="track">Track: {track.name}</TabsTrigger>
        <TabsTrigger value="song">Song</TabsTrigger>
      </TabsList>
      <TabsContent value="clip" className="studio-detail-body studio-clip">
        {clip && (slot !== null || regionIndex !== null)
          ? <PianoRoll clip={clip} clipKey={regionIndex !== null ? `region:${trackIndex}:${regionIndex}` : `${trackIndex}:${slot}`} track={track} trackColor={trackColor(trackIndex, track.color)}
              root={p.root} scale={p.scale} position={clipPosition}
              onPreview={(pitch, velocity) => ensureEngine().preview(trackIndex, pitch, velocity)}
              onChange={values => regionIndex !== null ? editRegion(trackIndex, regionIndex, values) : editClip(trackIndex, slot!, values)} />
          : <div className="studio-empty">
              {slot !== null ? <>
                <p>An empty slot in {track.name}, scene {slot + 1}.</p>
                <Button type="button" size="sm" onClick={() => actions.createClip(trackIndex, slot)}>Create a clip</Button>
              </> : view === 'arrangement' ? <p>Pick a region of the arrangement to edit its clip, or double-click an empty lane for a new one.</p>
                : <p>Pick a clip in the grid to edit it, or double-click an empty slot for a new one.</p>}
            </div>}
      </TabsContent>
      <TabsContent value="track" className="studio-detail-body">
        <TrackPanel track={track} color={trackColor(trackIndex, track.color)} library={library} canRemove={p.tracks.length > 1}
          onChange={values => editTrack(trackIndex, values)} onLoadSound={loadSound} onSaveSound={asNew => void saveSound(asNew)} onDeleteSound={() => void deleteSound()}
          onPreview={pitch => ensureEngine().preview(trackIndex, pitch)} onRemove={() => removeTrack(trackIndex)} />
      </TabsContent>
      <TabsContent value="song" className="studio-detail-body">
        <SongPanel song={p} edit={edit} editPart={editPart} mixButtons={mixButtons} silent={part => silenced(part)}
          fade={fade} setFade={setFade}
          underwater={underwater} setUnderwater={on => { setUnderwater(on); engine.current?.setUnderwater(on) }}
          ducked={ducked} setDucked={on => { setDucked(on); engine.current?.setDucked(on) }}
          renderLength={renderLength} setRenderLength={setRenderLength} rendering={rendering} onRender={() => void renderWav()} hasArrangement={arrangementEnd(p.tracks) > 0} />
      </TabsContent>
    </Tabs>
  </main></PortalContainer.Provider>
}

/** Shown while a track with an arrangement plays from the grid instead: every track follows the arrangement again
 * from the next bar. */
function BackToArrangement({ engine, song, onBack }: { engine: () => MusicEngine | null; song: MusicPreset; onBack: () => void }) {
  const states = useClipStates(engine)
  const away = song.tracks.some((t, i) => t.arrangement?.length && states[i] && !states[i].arranged && !states[i].returning)
  if (!away) return null
  return <Button type="button" variant="outline" size="sm" className="studio-back" onClick={onBack} title="Every track follows the arrangement again, from the next bar">
    <CornerUpLeft /> Back to arrangement
  </Button>
}

/** Where the music is: bar and beat, chord and key. Polled on its own, so the rest of the page does not redraw. */
function Position({ engine, playing }: { engine: () => MusicEngine | null; playing: boolean }) {
  const [text, setText] = useState('')
  useEffect(() => {
    if (!playing) return
    const show = () => { const at = engine()?.position(); if (at?.running) setText(`Bar ${at.bar + 1}.${at.beat + 1} · ${at.chord} · ${at.key}`) }
    show()
    const timer = setInterval(show, 100)
    return () => clearInterval(timer)
  }, [engine, playing])
  return <output className="music-lab-position" aria-live="off" data-playing={playing}>{playing ? text : 'Stopped'}</output>
}
