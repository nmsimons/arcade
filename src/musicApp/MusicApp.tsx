import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { LAB_PATH } from '../branding/lab'
import { HIDDEN_LOOKAHEAD, LOOKAHEAD, MusicEngine, renderPreset, trackId } from '../music/musicEngine'
import type { ChannelId } from '../music/musicEngine'
import { DELAY_BEATS, MAX_TRACKS, PART_NAMES, RANGES, WAVEFORMS, newTrack, readPreset } from '../music/musicPreset'
import type { Instrument, MusicPreset, PartName, Strip, Track, Waveform } from '../music/musicPreset'
import { edited, newSong, patchOf, withKit, withPatch } from '../music/musicLibrary'
import type { KitFile, Library, LibraryKind, PatchFile } from '../music/musicLibrary'
import { deleteMusic, listMusic, writeMusic } from '../music/musicFiles'
import { readKit } from '../music/musicKit'
import { KitEditor } from './KitEditor'
import { NOTE_NAMES, SCALE_NAMES } from '../music/musicTheory'
import type { ScaleName } from '../music/musicTheory'
import { PianoRoll } from './PianoRoll'
import { SynthEditor } from './SynthEditor'
import { FmEditor } from './FmEditor'
import { CheckControl, Choice, MixToggle, Picker, Slider } from './EditorControls'
import type { PickerGroup } from './EditorControls'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PortalContainer, draggingSlider, seconds } from './editorFormat'
import { readPatch } from '../music/musicPatch'
import { readFmPatch } from '../music/musicFm'
import './MusicApp.css'

/** The arcade's music studio (docs/music.md), development-only: make and edit the songs, patches and kits every game
 * plays from public/music. Nothing here touches a game until a song is saved. The draft is kept under its old key, from
 * when the studio was L.A.B.'s music lab, so work in progress survives the move. */
const STORAGE_KEY = 'arcade.jumping.music-lab.v1'
const DELAY_LABELS: Record<number, string> = { .25: '1/16', .5: '1/8', .75: 'dotted 1/8', 1: '1/4', 1.5: 'dotted 1/4', 2: '1/2' }
const PART_LABELS: Record<PartName, string> = { drone: 'Drone', pad: 'Pad', pulse: 'Pulse', bells: 'Bells', texture: 'Texture' }
const INSTRUMENT_LABELS: Record<Instrument, string> = { synth: 'Synth', fm: 'FM', keys: 'Keys', pad: 'Pad', pluck: 'Pluck', bass: 'Bass', lead: 'Lead', bell: 'Bell', drums: 'Drums' }

/** The song being edited survives a reload, saved or not: `file` is the song file it was opened from or saved to,
 * and `savedText` what that file held, to tell unsaved changes. */
interface Session { draft: MusicPreset; file: string | null; savedText: string }
const text = (song: MusicPreset) => JSON.stringify(song)
function readSession(): Session & { fresh?: boolean } {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    // Sessions from before song files (a `saved` list of browser presets) start fresh.
    if (raw && typeof raw === 'object' && raw.draft && !('saved' in raw)) return { draft: readPreset(raw.draft), file: typeof raw.file === 'string' ? raw.file : null, savedText: typeof raw.savedText === 'string' ? raw.savedText : '' }
  } catch { /* Start fresh. */ }
  return { draft: readPreset({ name: 'Untitled song' }), file: null, savedText: '', fresh: true }
}
const SOUND_GROUPS: readonly { label: string; instruments: readonly Instrument[] }[] = [
  { label: 'Synth patches', instruments: ['synth'] }, { label: 'FM patches', instruments: ['fm'] }, { label: 'Other patches', instruments: ['keys', 'pad', 'pluck', 'bass', 'lead', 'bell'] },
]
const download = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob), a = document.createElement('a')
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const downloadName = (preset: MusicPreset, ext: string) => `${preset.name.replace(/[^\w-]+/g, '-').toLowerCase() || 'music'}.${ext}`
const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || target.matches('input:not([type=range]):not([type=checkbox]), textarea, select'))

function StripControls({ strip, onChange }: { strip: Strip; onChange: (values: Partial<Strip>) => void }) {
  return <>
    <Slider label="Level" value={strip.level} min={0} max={1} onChange={v => onChange({ level: v })} />
    <Slider label="Pan" value={strip.pan} min={-1} max={1} format={v => v === 0 ? 'centre' : `${Math.round(Math.abs(v) * 100)}% ${v < 0 ? 'L' : 'R'}`} onChange={v => onChange({ pan: v })} />
    <Slider label="Reverb" value={strip.reverb} min={0} max={1} onChange={v => onChange({ reverb: v })} />
    <Slider label="Delay" value={strip.delay} min={0} max={1} onChange={v => onChange({ delay: v })} />
  </>
}

export default function MusicApp() {
  const [{ draft, file, savedText, fresh }, setState] = useState<Session & { fresh?: boolean }>(readSession)
  const [library, setLibrary] = useState<Library | null>(null)
  /** The studio root: select lists open in it, where the shadcn tokens are defined. */
  const [root, setRoot] = useState<HTMLElement | null>(null)
  const [libraryError, setLibraryError] = useState('')
  const [playing, setPlaying] = useState(false)
  const [position, setPosition] = useState({ bar: 0, beat: 0, chord: '', key: '' })
  const [fade, setFade] = useState(4)
  const [muted, setMuted] = useState<Set<ChannelId>>(new Set())
  const [solo, setSolo] = useState<ChannelId | null>(null)
  const [underwater, setUnderwater] = useState(false)
  const [ducked, setDucked] = useState(false)
  const [selectedTrack, setSelectedTrack] = useState(0)
  const [notice, setNotice] = useState('')
  const [renderLength, setRenderLength] = useState(60)
  const [rendering, setRendering] = useState(false)
  const [, setHistoryVersion] = useState(0)
  const ctx = useRef<AudioContext | null>(null), engine = useRef<MusicEngine | null>(null), draftRef = useRef(draft)
  const history = useRef<{ past: MusicPreset[]; future: MusicPreset[]; at: number; slider: string | null }>({ past: [], future: [], at: 0, slider: null })
  const mixer = useRef({ muted, solo, underwater, ducked })
  mixer.current = { muted, solo, underwater, ducked }

  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify({ draft, file, savedText })) }, [draft, file, savedText])
  const dirty = text(draft) !== savedText
  const refresh = useCallback(async () => {
    try { const next = await listMusic(); setLibrary(next); setLibraryError(''); return next }
    catch (error) { setLibraryError(error instanceof Error ? error.message : String(error)); return null }
  }, [])
  // The library loads once; a first visit opens the first song file, or a new song if there are none.
  useEffect(() => {
    void refresh().then(next => {
      if (!next || !fresh) return
      const first = next.songs[0], song = first ? first.data : newSong(next)
      draftRef.current = song; setState({ draft: song, file: first?.file ?? null, savedText: first ? text(song) : '' })
    })
  // Only on opening the lab.
  // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const play = useCallback(() => { ensureEngine().start(); setPlaying(true) }, [ensureEngine])
  const stop = useCallback(() => { engine.current?.stop(); setPlaying(false) }, [])

  useEffect(() => {
    const timer = setInterval(() => engine.current?.tick(), 25)
    const shown = setInterval(() => { if (engine.current?.playing) setPosition(engine.current.position()) }, 100)
    const visibility = () => { if (engine.current) engine.current.lookahead = document.hidden ? HIDDEN_LOOKAHEAD : LOOKAHEAD }
    document.addEventListener('visibilitychange', visibility)
    return () => { clearInterval(timer); clearInterval(shown); document.removeEventListener('visibilitychange', visibility) }
  }, [])
  useEffect(() => () => { engine.current?.dispose(); void ctx.current?.close() }, [])
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (typing(e.target)) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo() }
      else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo() }
      else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); if (engine.current?.playing) stop(); else play() }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [play, stop, undo, redo])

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

  const addTrack = () => {
    if (draftRef.current.tracks.length >= MAX_TRACKS) return
    // A new track starts with the library's first synth patch, if there is one.
    const first = library?.patches.find(pt => pt.data.instrument === 'synth')
    edit(p => { const t = newTrack(`Track ${p.tracks.length + 1}`, 'synth'); p.tracks.push(first ? withPatch(t, first.data) : t) })
    setSelectedTrack(draftRef.current.tracks.length - 1)
  }
  const removeTrack = (index: number) => {
    if (draftRef.current.tracks.length <= 1) return
    edit(p => { p.tracks.splice(index, 1) })
    // Mute and solo follow the tracks that move up into the removed one's place.
    const shift = (id: ChannelId): ChannelId | null => {
      if (!id.startsWith('track:')) return id
      const i = Number(id.slice(6))
      return i === index ? null : trackId(i > index ? i - 1 : i)
    }
    const nextMuted = new Set([...muted].map(shift).filter((id): id is ChannelId => !!id)), nextSolo = solo && shift(solo)
    setMuted(nextMuted); setSolo(nextSolo)
    const e = engine.current
    if (e) { for (let i = 0; i < MAX_TRACKS; i++) e.setMuted(trackId(i), nextMuted.has(trackId(i))); e.setSolo(nextSolo) }
    setSelectedTrack(Math.min(index, draftRef.current.tracks.length - 1))
  }

  /** Open a song (or start a new one), crossfading to it if the music is playing, as a level change would. */
  const open = (song: MusicPreset, from: string | null) => {
    if (text(draftRef.current) !== savedText && !window.confirm(`Discard the unsaved changes to “${draftRef.current.name}”?`)) return
    const next = readPreset(song)
    history.current = { past: [], future: [], at: 0, slider: null }; setHistoryVersion(v => v + 1)
    draftRef.current = next; setState({ draft: next, file: from, savedText: from ? text(next) : '' })
    engine.current?.apply(next, fade); setSelectedTrack(0)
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
      setNotice(`Saved songs/${saved.file}.`); void refresh()
    } catch (error) { setNotice(`Not saved: ${error instanceof Error ? error.message : error}`) }
  }
  const deleteSong = async () => {
    if (!file || !window.confirm(`Delete the song file “${draftRef.current.name}” (songs/${file})?`)) return
    try { await deleteMusic('songs', file); setState(s => ({ ...s, file: null, savedText: '' })); setNotice(`Deleted songs/${file}.`); void refresh() }
    catch (error) { setNotice(`Not deleted: ${error instanceof Error ? error.message : error}`) }
  }
  /** Save the selected track's sound to the library: over the patch or kit it came from, or as a new one. */
  const saveSound = async (asNew: boolean) => {
    const t = draftRef.current.tracks[trackIndex], drums = t.instrument === 'drums', kind = drums ? 'kit' : 'patch'
    const current = drums ? library?.kits.find(k => k.data.name === t.patch) : library?.patches.find(p => p.data.name === t.patch)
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
    const patch = kind === 'patch' ? library?.patches.find(p => p.file === name) : null, kit = kind === 'kit' ? library?.kits.find(k => k.file === name) : null
    if (patch) editTrack(trackIndex, withPatch(t, patch.data))
    else if (kit) editTrack(trackIndex, withKit(t, kit.data))
  }
  const renderWav = async () => {
    setRendering(true); setNotice(`Rendering ${renderLength} s…`)
    try { download(await renderPreset(draftRef.current, renderLength), downloadName(draftRef.current, 'wav')); setNotice(`Rendered ${renderLength} s of “${draftRef.current.name}”.`) }
    catch (error) { setNotice(`Rendering failed: ${error instanceof Error ? error.message : error}`) }
    setRendering(false)
  }

  const p = draft, track = p.tracks[Math.min(selectedTrack, p.tracks.length - 1)], trackIndex = p.tracks.indexOf(track)
  const octave = (part: 'drone' | 'pad' | 'pulse' | 'bells') =>
    <Slider label="Octave" value={p.parts[part].octave} min={RANGES.octave[0]} max={RANGES.octave[1]} step={1} format={v => (v > 0 ? `+${v}` : `${v}`)} onChange={v => editPart(part, { octave: v })} />
  const controls: Record<PartName, ReactNode> = {
    drone: <>{octave('drone')}
      <Slider label="Brightness" value={p.parts.drone.brightness} min={0} max={1} onChange={v => editPart('drone', { brightness: v })} />
      <Slider label="Movement" value={p.parts.drone.movement} min={0} max={1} onChange={v => editPart('drone', { movement: v })} />
      <Slider label="Detune" value={p.parts.drone.detune} min={0} max={1} onChange={v => editPart('drone', { detune: v })} /></>,
    pad: <>{octave('pad')}
      <Slider label="Brightness" value={p.parts.pad.brightness} min={0} max={1} onChange={v => editPart('pad', { brightness: v })} />
      <Slider label="Attack" value={p.parts.pad.attack} min={RANGES.attack[0]} max={RANGES.attack[1]} format={seconds} onChange={v => editPart('pad', { attack: v })} />
      <Slider label="Release" value={p.parts.pad.release} min={RANGES.release[0]} max={RANGES.release[1]} format={seconds} onChange={v => editPart('pad', { release: v })} />
      <Slider label="Detune" value={p.parts.pad.detune} min={0} max={1} onChange={v => editPart('pad', { detune: v })} />
      <Slider label="Ninths" value={p.parts.pad.color} min={0} max={1} onChange={v => editPart('pad', { color: v })} /></>,
    pulse: <>{octave('pulse')}
      <Slider label="Density" value={p.parts.pulse.density} min={0} max={1} onChange={v => editPart('pulse', { density: v })} />
      <Slider label="Decay" value={p.parts.pulse.decay} min={RANGES.pulseDecay[0]} max={RANGES.pulseDecay[1]} format={seconds} onChange={v => editPart('pulse', { decay: v })} />
      <Slider label="Brightness" value={p.parts.pulse.brightness} min={0} max={1} onChange={v => editPart('pulse', { brightness: v })} />
      <Choice<Waveform> label="Wave" value={p.parts.pulse.wave} options={WAVEFORMS.map(w => ({ value: w, label: w }))} onChange={v => editPart('pulse', { wave: v })} /></>,
    bells: <>{octave('bells')}
      <Slider label="Density" value={p.parts.bells.density} min={0} max={1} onChange={v => editPart('bells', { density: v })} />
      <Slider label="Decay" value={p.parts.bells.decay} min={RANGES.bellDecay[0]} max={RANGES.bellDecay[1]} format={seconds} onChange={v => editPart('bells', { decay: v })} />
      <Slider label="Brightness" value={p.parts.bells.brightness} min={0} max={1} onChange={v => editPart('bells', { brightness: v })} /></>,
    texture: <>
      <Slider label="Colour" value={p.parts.texture.color} min={0} max={1} onChange={v => editPart('texture', { color: v })} />
      <Slider label="Movement" value={p.parts.texture.movement} min={0} max={1} onChange={v => editPart('texture', { movement: v })} /></>,
  }
  const soundValue = track.instrument === 'drums' ? `kit:${library?.kits.find(k => k.data.name === track.patch)?.file ?? ''}` : `patch:${library?.patches.find(pt => pt.data.name === track.patch)?.file ?? ''}`
  const soundGroups: PickerGroup<string>[] = [
    // A sound the library does not have (renamed, deleted, or never saved) stays listed as the track's own.
    ...!library?.patches.some(pt => `patch:${pt.file}` === soundValue) && !library?.kits.some(k => `kit:${k.file}` === soundValue)
      ? [{ label: 'This track', options: [{ value: soundValue, label: track.patch ? `${track.patch} (not in the library)` : `${INSTRUMENT_LABELS[track.instrument]} (unsaved)` }] }] : [],
    ...SOUND_GROUPS.map(group => ({ label: group.label, options: (library?.patches ?? []).filter(pt => group.instruments.includes(pt.data.instrument))
      .map(pt => ({ value: `patch:${pt.file}`, label: `${pt.data.name}${group.label === 'Other patches' ? ` (${INSTRUMENT_LABELS[pt.data.instrument]})` : ''}` })) })),
    { label: 'Kits', options: (library?.kits ?? []).map(k => ({ value: `kit:${k.file}`, label: k.data.name })) },
  ].filter(group => group.options.length)
  const changedSound = library ? edited(track, library) : false

  return <PortalContainer.Provider value={root}><main className="music-lab music-studio-ui" ref={setRoot}>
    <header>
      <div><p>Arcade development</p><h1>Music studio</h1></div>
      <nav>
        <Button asChild variant="secondary" size="sm"><Link to="/">Arcade</Link></Button>
        <Button asChild variant="secondary" size="sm"><Link to={`${LAB_PATH}/library`}>L.A.B. levels</Link></Button>
      </nav>
    </header>
    <section className="music-lab-transport" aria-label="Transport">
      <Button type="button" size="lg" className="music-lab-play" onClick={playing ? stop : play}>{playing ? 'Stop' : 'Play'}</Button>
      <output className="music-lab-position" aria-live="off" data-playing={playing}>
        {playing ? <>Bar {position.bar + 1}.{position.beat + 1} · {position.chord} · {position.key}</> : 'Stopped'}
      </output>
      <CheckControl checked={underwater} onCheckedChange={on => { setUnderwater(on); engine.current?.setUnderwater(on) }}>Under water</CheckControl>
      <CheckControl checked={ducked} onCheckedChange={on => { setDucked(on); engine.current?.setDucked(on) }}>Paused</CheckControl>
      <Slider label="Volume" value={p.volume} min={0} max={1} onChange={v => edit(d => { d.volume = v })} />
      <div className="music-lab-undo">
        <Button type="button" variant="outline" size="sm" onClick={undo} disabled={!history.current.past.length} title="Cmd/Ctrl+Z">Undo</Button>
        <Button type="button" variant="outline" size="sm" onClick={redo} disabled={!history.current.future.length} title="Shift+Cmd/Ctrl+Z">Redo</Button>
      </div>
    </section>
    <div className="music-lab-body">
      <aside className="music-lab-presets">
        <h2>Song</h2>
        <label className="music-lab-name"><span>Name</span><Input className="bg-background" value={p.name} onChange={e => edit(d => { d.name = e.target.value })} /></label>
        <p className="music-lab-hint music-lab-file">{file ? `public/music/songs/${file}` : 'Not saved yet'}{dirty ? ' · unsaved changes' : file ? ' · saved' : ''}</p>
        <div className="music-lab-row">
          <Button type="button" size="sm" onClick={() => void saveSong()} disabled={!!file && !dirty}>Save</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void saveSong(true)}>Save as…</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => library && open(newSong(library), null)} disabled={!library}>New</Button>
          <Button type="button" variant="destructive" size="sm" onClick={() => void deleteSong()} disabled={!file}>Delete</Button>
        </div>
        <h3>Songs</h3>
        {library ? library.songs.length
          ? <ul>{library.songs.map(song => <li key={song.file}>
              <Button type="button" variant={song.file === file ? 'default' : 'ghost'} size="sm" aria-current={song.file === file || undefined}
                className="w-full justify-start" onClick={() => open(song.data, song.file)}>{song.data.name}</Button>
            </li>)}</ul>
          : <p className="music-lab-hint">No song files yet.</p>
          : <p className="music-lab-hint">{libraryError || 'Loading…'}</p>}
        <Slider label="Crossfade" value={fade} min={0} max={12} step={.5} format={seconds} onChange={setFade} />
        <p className="music-lab-hint">Opening a song while one plays crossfades to it over this time, as a level change would.</p>
        <h3>Render</h3>
        <div className="music-lab-row">
          <Picker<number> label="Render length" value={renderLength} options={[30, 60, 120, 300].map(s => ({ value: s, label: `${s} s` }))} onChange={setRenderLength} />
          <Button type="button" variant="outline" size="sm" onClick={renderWav} disabled={rendering}>{rendering ? 'Rendering…' : 'Download WAV'}</Button>
        </div>
        {notice && <p className="music-lab-notice" role="status">{notice}</p>}
        <p className="music-lab-hint">Songs, patches and kits are JSON files in public/music, saved by the dev server.
          Space plays and stops. In the clip: click to draw, drag to move, drag a note’s end to resize,
          Alt-drag to copy, double-click to delete; arrows nudge and transpose the selected note.</p>
      </aside>
      <div>
        <h2 className="music-lab-section-title">Tracks</h2>
        <div className="music-lab-sequencer">
          <div className="music-lab-tracks" role="listbox" aria-label="Tracks">
            {p.tracks.map((t, i) => <div key={i} role="option" aria-selected={i === trackIndex} tabIndex={0}
              className={`music-lab-track${i === trackIndex ? ' is-selected' : ''}${silenced(trackId(i)) ? ' is-muted' : ''}`}
              onClick={() => setSelectedTrack(i)} onKeyDown={e => { if (e.key === 'Enter') setSelectedTrack(i) }}>
              <span className="music-lab-track-name"><strong>{t.name}</strong><small>{t.patch ?? INSTRUMENT_LABELS[t.instrument]} · {t.notes.length} notes · {t.loopBars} bar{t.loopBars === 1 ? '' : 's'}</small></span>
              {mixButtons(trackId(i), t.name)}
            </div>)}
            <div className="music-lab-row">
              <Button type="button" variant="outline" size="sm" onClick={addTrack} disabled={p.tracks.length >= MAX_TRACKS}>Add track</Button>
              <Button type="button" variant="outline" size="sm" onClick={() => removeTrack(trackIndex)} disabled={p.tracks.length <= 1}>Remove “{track.name}”</Button>
            </div>
          </div>
          <PianoRoll track={track} index={trackIndex} root={p.root} scale={p.scale} engine={currentEngine}
            onPreview={(pitch, velocity) => ensureEngine().preview(trackIndex, pitch, velocity)}
            onChange={values => editTrack(trackIndex, values)} />
        </div>
        <section className="music-lab-track-settings" aria-label={`${track.name} settings`}>
          <h2>{track.name}</h2>
          <label className="music-lab-slider"><span>Name</span><Input className="h-7 bg-background" value={track.name} onChange={e => editTrack(trackIndex, { name: e.target.value })} /><output /></label>
          <div className="music-lab-sound">
            <div className="music-lab-slider"><span>Sound</span>
              <Picker label="Sound" value={soundValue} groups={soundGroups} onChange={loadSound} disabled={!library} className="w-full" />
              <output>{changedSound ? 'edited' : ''}</output>
            </div>
            <div className="music-lab-row">
              <Button type="button" size="sm" onClick={() => void saveSound(false)} disabled={!library || (!changedSound && !!track.patch)}>
                {track.patch && library && (track.instrument === 'drums' ? library.kits : library.patches).some(e => e.data.name === track.patch) ? `Save to “${track.patch}”` : `Save ${track.instrument === 'drums' ? 'kit' : 'patch'}`}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => void saveSound(true)} disabled={!library}>Save as new {track.instrument === 'drums' ? 'kit' : 'patch'}…</Button>
              <Button type="button" variant="destructive" size="sm" onClick={() => void deleteSound()} disabled={!library || !(track.instrument === 'drums' ? library.kits : library.patches).some(e => e.data.name === track.patch)}>
                Delete from library</Button>
            </div>
          </div>
          <StripControls strip={track} onChange={values => editTrack(trackIndex, values)} />
          {track.instrument !== 'synth' && track.instrument !== 'fm' && track.instrument !== 'drums' && <>
            <Slider label="Attack" value={track.attack} min={RANGES.trackAttack[0]} max={RANGES.trackAttack[1]} log format={seconds} onChange={v => editTrack(trackIndex, { attack: v })} />
            <Slider label="Release" value={track.release} min={RANGES.trackRelease[0]} max={RANGES.trackRelease[1]} log format={seconds} onChange={v => editTrack(trackIndex, { release: v })} />
            <Slider label="Brightness" value={track.brightness} min={0} max={1} onChange={v => editTrack(trackIndex, { brightness: v })} />
          </>}
          {track.instrument === 'synth' && <SynthEditor patch={track.synth ?? readPatch(undefined)} onChange={synth => editTrack(trackIndex, { synth })} />}
          {track.instrument === 'fm' && <FmEditor patch={track.fm ?? readFmPatch(undefined)} onChange={fm => editTrack(trackIndex, { fm })} />}
          {track.instrument === 'drums' && <KitEditor kit={readKit(track.kit)} onChange={kit => editTrack(trackIndex, { kit })} onPreview={pitch => ensureEngine().preview(trackIndex, pitch)} />}
        </section>
        <h2 className="music-lab-section-title">Song and effects</h2>
        <div className="music-lab-controls">
          <section className="music-lab-card">
            <h2>Song</h2>
            <Slider label="Tempo" value={p.tempo} min={RANGES.tempo[0]} max={RANGES.tempo[1]} step={1} format={v => `${v} bpm`} onChange={v => edit(d => { d.tempo = v })} />
            <Choice<number> label="Key" value={p.root} options={NOTE_NAMES.map((name, i) => ({ value: 48 + i, label: name }))} onChange={v => edit(d => { d.root = v })} />
            <Choice<ScaleName> label="Scale" value={p.scale} options={SCALE_NAMES.map(s => ({ value: s, label: s }))} onChange={v => edit(d => { d.scale = v })} />
            <p className="music-lab-hint">The key and scale light the piano roll’s rows, and lead the generative parts.</p>
          </section>
          <section className="music-lab-card">
            <h2>Reverb</h2>
            <Slider label="Size" value={p.reverb.size} min={RANGES.reverb.size[0]} max={RANGES.reverb.size[1]} step={.1} format={seconds} onChange={v => edit(d => { d.reverb.size = v })} />
            <Slider label="Brightness" value={p.reverb.brightness} min={0} max={1} onChange={v => edit(d => { d.reverb.brightness = v })} />
            <Slider label="Return" value={p.reverb.level} min={0} max={1} onChange={v => edit(d => { d.reverb.level = v })} />
          </section>
          <section className="music-lab-card">
            <h2>Delay</h2>
            <Choice<number> label="Time" value={p.delay.beats} options={DELAY_BEATS.map(b => ({ value: b, label: DELAY_LABELS[b] }))} onChange={v => edit(d => { d.delay.beats = v })} />
            <Slider label="Feedback" value={p.delay.feedback} min={0} max={RANGES.delay.feedback[1]} onChange={v => edit(d => { d.delay.feedback = v })} />
            <Slider label="Tone" value={p.delay.tone} min={0} max={1} onChange={v => edit(d => { d.delay.tone = v })} />
            <Slider label="Return" value={p.delay.level} min={0} max={1} onChange={v => edit(d => { d.delay.level = v })} />
          </section>
        </div>
        <details className="music-lab-generative" open={PART_NAMES.some(part => p.parts[part].level > 0)}>
          <summary>Generative parts{PART_NAMES.some(part => p.parts[part].level > 0) ? '' : ' (all off)'}</summary>
          <p className="music-lab-hint">Optional parts that compose their own notes as they play, from the song’s key and scale, a seed and a
            chord length: a drone, a pad, a pulse, bells and a texture. Each is off at level 0; turn one up to hear it under the tracks.</p>
        <div className="music-lab-controls">
          <section className="music-lab-card">
            <h2>Composition</h2>
            <Slider label="Chord length" value={p.chordBars} min={1} max={8} step={1} format={v => `${v} bar${v === 1 ? '' : 's'}`} onChange={v => edit(d => { d.chordBars = v })} />
            <label className="music-lab-slider">
              <span>Seed</span>
              <Input type="number" aria-label="Seed" className="h-7 bg-background" value={p.seed} onChange={e => edit(d => { d.seed = Math.trunc(Number(e.target.value)) || 0 })} />
              <Button type="button" variant="outline" size="sm" onClick={() => edit(d => { d.seed = Math.floor(Math.random() * 100000) })}>New</Button>
            </label>
          </section>
          {PART_NAMES.map(part => <section key={part} className={`music-lab-card${silenced(part) ? ' is-muted' : ''}`}>
            <div className="music-lab-card-head">
              <h2>{PART_LABELS[part]}</h2>
              {mixButtons(part, PART_LABELS[part])}
            </div>
            <StripControls strip={p.parts[part]} onChange={values => editPart(part, values)} />
            {controls[part]}
          </section>)}
        </div>
        </details>
      </div>
    </div>
  </main></PortalContainer.Provider>
}
