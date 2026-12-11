import { CheckControl, Choice, Picker, Slider } from './EditorControls'
import { Button } from '@/components/ui/button'
import { percent, seconds } from './editorFormat'
import { LFO_SHAPES, LFO_SYNC_BEATS, MAX_ROUTES, MOD_DESTINATIONS, MOD_SCALE, MOD_SOURCES, PATCH_RANGES, WAVEFORMS } from '../music/musicPatch'
import type { Envelope, Lfo, LfoShape, ModDestination, ModRoute, ModSource, Oscillator, SynthPatch, Waveform } from '../music/musicPatch'

/** The Synth instrument's front panel (musicPatch.ts): oscillators, mixer, filter, envelopes and modulation. */
const R = PATCH_RANGES
const WAVE_LABELS: Record<Waveform, string> = { sine: 'Sine', triangle: 'Triangle', square: 'Square', sawtooth: 'Saw' }
const signed = (v: number, unit = '') => `${v > 0 ? '+' : ''}${Math.round(v)}${unit}`
const hertz = (v: number) => `${v < 1 ? v.toFixed(2) : v.toFixed(1)} Hz`
const SHAPE_LABELS: Record<LfoShape, string> = { ...WAVE_LABELS, random: 'Random' }
const SYNC_LABELS: Record<number, string> = { 0: 'Free (Hz)', .25: '1/16', .5: '1/8', 1: '1/4', 2: '1/2', 4: '1 bar', 8: '2 bars', 16: '4 bars' }
const SOURCE_LABELS: Record<ModSource, string> = { lfo1: 'LFO 1', lfo2: 'LFO 2', modEnv: 'Mod env', velocity: 'Velocity' }
const DESTINATION_LABELS: Record<ModDestination, string> = { pitch: 'Pitch', cutoff: 'Cutoff', resonance: 'Resonance', osc1: 'Osc 1 level', osc2: 'Osc 2 level', osc3: 'Osc 3 level', noise: 'Noise', amp: 'Amp', pan: 'Pan' }
/** A route's amount in its destination's own terms: cents, octaves or a share of the range. */
function depth(route: ModRoute) {
  const v = route.amount * MOD_SCALE[route.destination], sign = v > 0 ? '+' : v < 0 ? '−' : ''
  if (route.destination === 'pitch') return `${sign}${Math.abs(Math.round(v))} ct`
  if (route.destination === 'cutoff') return `${sign}${Math.abs(v / 1200).toFixed(2)} oct`
  return `${sign}${Math.round(Math.abs(route.amount) * 100)}%`
}

export function SynthEditor({ patch, onChange }: { patch: SynthPatch; onChange: (patch: SynthPatch) => void }) {
  const set = (values: Partial<SynthPatch>) => onChange({ ...patch, ...values })
  const setOsc = (i: number, values: Partial<Oscillator>) =>
    set({ oscillators: patch.oscillators.map((o, k) => k === i ? { ...o, ...values } : o) as SynthPatch['oscillators'] })
  const envelope = (name: 'filterEnv' | 'ampEnv' | 'modEnv', title: string) => {
    const e = patch[name], put = (values: Partial<Envelope>) => set({ [name]: { ...e, ...values } })
    return <div className="synth-editor-group">
      <h3>{title}</h3>
      <Slider label="Attack" value={e.attack} min={R.attack[0]} max={R.attack[1]} log format={seconds} onChange={v => put({ attack: v })} />
      <Slider label="Decay" value={e.decay} min={R.decay[0]} max={R.decay[1]} log format={seconds} onChange={v => put({ decay: v })} />
      <Slider label="Sustain" value={e.sustain} min={0} max={1} onChange={v => put({ sustain: v })} />
      <Slider label="Release" value={e.release} min={R.release[0]} max={R.release[1]} log format={seconds} onChange={v => put({ release: v })} />
    </div>
  }
  return <div className="synth-editor">
    <div className="synth-editor-grid">
      {patch.oscillators.map((o, i) => <div className="synth-editor-group" key={i}>
        <h3>Oscillator {i + 1}</h3>
        <Choice<Waveform> label="Wave" value={o.wave} options={WAVEFORMS.map(w => ({ value: w, label: WAVE_LABELS[w] }))} onChange={v => setOsc(i, { wave: v })} />
        <Slider label="Octave" value={o.octave} min={R.octave[0]} max={R.octave[1]} step={1} format={v => signed(v)} onChange={v => setOsc(i, { octave: v })} />
        <Slider label="Fine" value={o.detune} min={R.detune[0]} max={R.detune[1]} step={1} format={v => signed(v, ' ct')} onChange={v => setOsc(i, { detune: v })} />
        <Slider label="Level" value={o.level} min={0} max={1} onChange={v => setOsc(i, { level: v })} />
      </div>)}
      <div className="synth-editor-group">
        <h3>Filter</h3>
        <Slider label="Cutoff" value={patch.cutoff} min={0} max={1} onChange={v => set({ cutoff: v })} />
        <Slider label="Resonance" value={patch.resonance} min={0} max={1} onChange={v => set({ resonance: v })} />
        <Slider label="Drive" value={patch.drive} min={0} max={1} onChange={v => set({ drive: v })} />
        <Slider label="Key track" value={patch.keyTrack} min={0} max={1} onChange={v => set({ keyTrack: v })} />
        <Slider label="Env amount" value={patch.envAmount} min={R.envAmount[0]} max={R.envAmount[1]} step={.1} format={v => `${v > 0 ? '+' : ''}${v.toFixed(1)} oct`} onChange={v => set({ envAmount: v })} />
        <Slider label="Noise" value={patch.noise} min={0} max={1} format={percent} onChange={v => set({ noise: v })} />
      </div>
      {envelope('filterEnv', 'Filter envelope')}
      {envelope('ampEnv', 'Amp envelope')}
      <div className="synth-editor-group">
        <h3>Voice</h3>
        <div className="music-lab-slider"><span>Mono</span><CheckControl checked={patch.mono} onCheckedChange={mono => set({ mono })}><span className="sr-only">Mono</span></CheckControl><output /></div>
        <Slider label="Glide" value={patch.glide} min={0} max={1} format={seconds} onChange={v => set({ glide: v })} />
      </div>
      {patch.lfos.map((lfo, i) => {
        const put = (values: Partial<Lfo>) => set({ lfos: patch.lfos.map((l, k) => k === i ? { ...l, ...values } : l) as SynthPatch['lfos'] })
        return <div className="synth-editor-group" key={`lfo${i}`}>
          <h3>LFO {i + 1}</h3>
          <Choice<LfoShape> label="Shape" value={lfo.shape} options={LFO_SHAPES.map(v => ({ value: v, label: SHAPE_LABELS[v] }))} onChange={v => put({ shape: v })} />
          <Choice<number> label="Sync" value={lfo.sync} options={[0, ...LFO_SYNC_BEATS].map(v => ({ value: v, label: SYNC_LABELS[v] }))} onChange={v => put({ sync: v })} />
          {!lfo.sync && <Slider label="Rate" value={lfo.rate} min={R.lfoRate[0]} max={R.lfoRate[1]} log format={hertz} onChange={v => put({ rate: v })} />}
        </div>
      })}
      {envelope('modEnv', 'Mod envelope')}
      <div className="synth-editor-group synth-editor-matrix">
        <h3>Modulation matrix</h3>
        {patch.matrix.map((route, i) => {
          const put = (values: Partial<ModRoute>) => set({ matrix: patch.matrix.map((r, k) => k === i ? { ...r, ...values } : r) })
          return <div className="synth-editor-route" key={i}>
            <Picker<ModSource> label={`Route ${i + 1} source`} value={route.source} options={MOD_SOURCES.map(v => ({ value: v, label: SOURCE_LABELS[v] }))} onChange={source => put({ source })} />
            <span aria-hidden>→</span>
            <Picker<ModDestination> label={`Route ${i + 1} destination`} value={route.destination} options={MOD_DESTINATIONS.map(v => ({ value: v, label: DESTINATION_LABELS[v] }))} onChange={destination => put({ destination })} />
            <Slider label="Amount" value={route.amount} min={-1} max={1} step={.005} format={() => depth(route)} onChange={v => put({ amount: v })} />
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove route ${i + 1}`} onClick={() => set({ matrix: patch.matrix.filter((_, k) => k !== i) })}>×</Button>
          </div>
        })}
        {!patch.matrix.length && <p className="music-lab-hint">No routes: add one to send an LFO, the mod envelope or velocity to a setting.</p>}
        <Button type="button" variant="outline" size="sm" disabled={patch.matrix.length >= MAX_ROUTES}
          onClick={() => set({ matrix: [...patch.matrix, { source: 'lfo1', destination: 'cutoff', amount: .2 }] })}>Add route</Button>
      </div>
    </div>
  </div>
}
