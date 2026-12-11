import type { ReactNode } from 'react'
import { DELAY_BEATS, PART_NAMES, RANGES, WAVEFORMS } from '../music/musicPreset'
import type { MusicPreset, PartName, Waveform } from '../music/musicPreset'
import { CheckControl, Choice, Picker, Slider } from './EditorControls'
import { seconds } from './editorFormat'
import { StripControls } from './TrackPanel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const DELAY_LABELS: Record<number, string> = { .25: '1/16', .5: '1/8', .75: 'dotted 1/8', 1: '1/4', 1.5: 'dotted 1/4', 2: '1/2' }
const PART_LABELS: Record<PartName, string> = { drone: 'Drone', pad: 'Pad', pulse: 'Pulse', bells: 'Bells', texture: 'Texture' }

/** The whole song (the studio's Song panel): its name, the shared reverb and delay, the generative parts, hearing it as
 * a game would, and rendering it to a file. */
export function SongPanel({ song, edit, editPart, mixButtons, silent, fade, setFade, underwater, setUnderwater, ducked, setDucked, renderLength, setRenderLength, rendering, onRender, hasArrangement }: {
  song: MusicPreset
  edit: (mutate: (p: MusicPreset) => void) => void
  editPart: <K extends PartName>(part: K, values: Partial<MusicPreset['parts'][K]>) => void
  mixButtons: (part: PartName, name: string) => ReactNode
  silent: (part: PartName) => boolean
  fade: number; setFade: (v: number) => void
  underwater: boolean; setUnderwater: (on: boolean) => void
  ducked: boolean; setDucked: (on: boolean) => void
  renderLength: number; setRenderLength: (v: number) => void
  rendering: boolean; onRender: () => void
  /** Whether the song has an arrangement, which can be rendered whole (render length 0). */
  hasArrangement: boolean
}) {
  const p = song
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
  const anyOn = PART_NAMES.some(part => p.parts[part].level > 0)

  return <div className="music-lab-song">
    <div className="music-lab-controls">
      <section className="music-lab-card">
        <h3>Song</h3>
        <label className="music-lab-slider"><span>Name</span><Input className="h-7 bg-background" value={p.name} onChange={e => edit(d => { d.name = e.target.value })} /><output /></label>
        <Slider label="Volume" value={p.volume} min={0} max={1} onChange={v => edit(d => { d.volume = v })} />
        <div className="music-lab-row">
          <Picker<number> label="Render" value={hasArrangement || renderLength ? renderLength : 60} onChange={setRenderLength}
            options={[...(hasArrangement ? [{ value: 0, label: 'The arrangement' }] : []), ...[30, 60, 120, 300].map(s => ({ value: s, label: `${s} s of the first scene` }))]} />
          <Button type="button" variant="outline" size="sm" onClick={onRender} disabled={rendering}>{rendering ? 'Rendering…' : 'Download WAV'}</Button>
        </div>
        <p className="music-lab-hint">{renderLength ? 'Rendered as a game plays it: the first scene’s clips.' : 'The arrangement from its first bar to its last, and the echoes after.'}</p>
      </section>
      <section className="music-lab-card">
        <h3>As in a game</h3>
        <CheckControl checked={underwater} onCheckedChange={setUnderwater}>Under water</CheckControl>
        <CheckControl checked={ducked} onCheckedChange={setDucked}>Paused</CheckControl>
        <Slider label="Crossfade" value={fade} min={0} max={12} step={.5} format={seconds} onChange={setFade} />
        <p className="music-lab-hint">Opening a song while one plays crossfades to it over this time, as a level change would.</p>
      </section>
      <section className="music-lab-card">
        <h3>Reverb</h3>
        <Slider label="Size" value={p.reverb.size} min={RANGES.reverb.size[0]} max={RANGES.reverb.size[1]} step={.1} format={seconds} onChange={v => edit(d => { d.reverb.size = v })} />
        <Slider label="Brightness" value={p.reverb.brightness} min={0} max={1} onChange={v => edit(d => { d.reverb.brightness = v })} />
        <Slider label="Return" value={p.reverb.level} min={0} max={1} onChange={v => edit(d => { d.reverb.level = v })} />
      </section>
      <section className="music-lab-card">
        <h3>Delay</h3>
        <Choice<number> label="Time" value={p.delay.beats} options={DELAY_BEATS.map(b => ({ value: b, label: DELAY_LABELS[b] }))} onChange={v => edit(d => { d.delay.beats = v })} />
        <Slider label="Feedback" value={p.delay.feedback} min={0} max={RANGES.delay.feedback[1]} onChange={v => edit(d => { d.delay.feedback = v })} />
        <Slider label="Tone" value={p.delay.tone} min={0} max={1} onChange={v => edit(d => { d.delay.tone = v })} />
        <Slider label="Return" value={p.delay.level} min={0} max={1} onChange={v => edit(d => { d.delay.level = v })} />
      </section>
    </div>
    <details className="music-lab-generative" open={anyOn}>
      <summary>Generative parts{anyOn ? '' : ' (all off)'}</summary>
      <p className="music-lab-hint">Optional parts that compose their own notes as they play, from the song’s key and scale, a seed and a
        chord length: a drone, a pad, a pulse, bells and a texture. Each is off at level 0; turn one up to hear it under the tracks.</p>
      <div className="music-lab-controls">
        <section className="music-lab-card">
          <h3>Composition</h3>
          <Slider label="Chord length" value={p.chordBars} min={1} max={8} step={1} format={v => `${v} bar${v === 1 ? '' : 's'}`} onChange={v => edit(d => { d.chordBars = v })} />
          <label className="music-lab-slider">
            <span>Seed</span>
            <Input type="number" aria-label="Seed" className="h-7 bg-background" value={p.seed} onChange={e => edit(d => { d.seed = Math.trunc(Number(e.target.value)) || 0 })} />
            <Button type="button" variant="outline" size="sm" onClick={() => edit(d => { d.seed = Math.floor(Math.random() * 100000) })}>New</Button>
          </label>
        </section>
        {PART_NAMES.map(part => <section key={part} className={`music-lab-card${silent(part) ? ' is-muted' : ''}`}>
          <div className="music-lab-card-head">
            <h3>{PART_LABELS[part]}</h3>
            {mixButtons(part, PART_LABELS[part])}
          </div>
          <StripControls strip={p.parts[part]} onChange={values => editPart(part, values)} />
          {controls[part]}
        </section>)}
      </div>
    </details>
  </div>
}
