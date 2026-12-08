import { Choice, Slider } from './MusicLabControls'
import { seconds } from './musicLabFormat'
import { FM_ALGORITHMS, FM_COARSE, FM_RANGES, isCarrier } from './music/musicFm'
import type { FmLfo, FmOperator, FmPatch } from './music/musicFm'
import { LFO_SHAPES, LFO_SYNC_BEATS } from './music/musicPatch'
import type { Envelope, LfoShape } from './music/musicPatch'

/** The FM instrument's front panel (musicFm.ts): the algorithm, four operators, feedback, chorus and the LFO. */
const R = FM_RANGES
const signed = (v: number, unit = '') => `${v > 0 ? '+' : ''}${Math.round(v)}${unit}`
const hertz = (v: number) => `${v < 1 ? v.toFixed(2) : v.toFixed(1)} Hz`
const SHAPE_LABELS: Record<LfoShape, string> = { sine: 'Sine', triangle: 'Triangle', square: 'Square', sawtooth: 'Saw', random: 'Random' }
const SYNC_LABELS: Record<number, string> = { 0: 'Free (Hz)', .25: '1/16', .5: '1/8', 1: '1/4', 2: '1/2', 4: '1 bar', 8: '2 bars', 16: '4 bars' }
/** A ratio as its coarse step and the fine share above it, as the hardware showed it. */
const coarseOf = (ratio: number) => [...FM_COARSE].reverse().find(c => c <= ratio + 1e-6) ?? FM_COARSE[0]

export function FmEditor({ patch, onChange }: { patch: FmPatch; onChange: (patch: FmPatch) => void }) {
  const set = (values: Partial<FmPatch>) => onChange({ ...patch, ...values })
  const setOp = (i: number, values: Partial<FmOperator>) =>
    set({ operators: patch.operators.map((o, k) => k === i ? { ...o, ...values } : o) as FmPatch['operators'] })
  const setLfo = (values: Partial<FmLfo>) => set({ lfo: { ...patch.lfo, ...values } })
  const algorithm = FM_ALGORITHMS[patch.algorithm - 1]
  return <div className="synth-editor">
    <div className="synth-editor-grid">
      <div className="synth-editor-group">
        <h3>Voice</h3>
        <Choice<number> label="Algorithm" value={patch.algorithm} options={FM_ALGORITHMS.map((a, i) => ({ value: i + 1, label: `${i + 1}: ${a.label}` }))} onChange={v => set({ algorithm: v })} />
        <Slider label="Feedback" value={patch.feedback} min={0} max={1} onChange={v => set({ feedback: v })} />
        <Slider label="Chorus" value={patch.chorus} min={R.chorus[0]} max={R.chorus[1]} step={.5} format={v => v ? `${v.toFixed(1)} ct` : 'off'} onChange={v => set({ chorus: v })} />
        <Slider label="Key scale" value={patch.keyScale} min={0} max={1} onChange={v => set({ keyScale: v })} />
        <p className="music-lab-hint">Carriers are heard; the others modulate them. Operator 4 carries the feedback.</p>
      </div>
      {patch.operators.map((o, i) => {
        const carrier = isCarrier(patch, i + 1), coarse = coarseOf(o.ratio), fine = o.ratio / coarse - 1
        const ratio = (c: number, f: number) => setOp(i, { ratio: Math.min(R.ratio[1], Math.round(c * (1 + f) * 1000) / 1000) })
        const targets = algorithm.modulates.filter(([from]) => from === i + 1).map(([, to]) => to)
        const put = (values: Partial<Envelope>) => setOp(i, { env: { ...o.env, ...values } })
        return <div className="synth-editor-group" key={i}>
          <h3>Operator {i + 1} <small>{carrier ? 'carrier' : `→ ${targets.join(', ')}`}</small></h3>
          <Choice<number> label="Ratio" value={coarse} options={FM_COARSE.map(c => ({ value: c, label: `×${c}` }))} onChange={v => ratio(v, fine)} />
          <Slider label="Fine" value={fine} min={0} max={.99} step={.01} format={() => `×${o.ratio.toFixed(2)}`} onChange={v => ratio(coarse, v)} />
          <Slider label="Detune" value={o.detune} min={R.detune[0]} max={R.detune[1]} step={1} format={v => signed(v, ' ct')} onChange={v => setOp(i, { detune: v })} />
          <Slider label={carrier ? 'Output' : 'Amount'} value={o.level} min={0} max={1} onChange={v => setOp(i, { level: v })} />
          <Slider label="Velocity" value={o.velocity} min={0} max={1} onChange={v => setOp(i, { velocity: v })} />
          <Slider label="Attack" value={o.env.attack} min={R.attack[0]} max={R.attack[1]} log format={seconds} onChange={v => put({ attack: v })} />
          <Slider label="Decay" value={o.env.decay} min={R.decay[0]} max={R.decay[1]} log format={seconds} onChange={v => put({ decay: v })} />
          <Slider label="Sustain" value={o.env.sustain} min={0} max={1} onChange={v => put({ sustain: v })} />
          <Slider label="Release" value={o.env.release} min={R.release[0]} max={R.release[1]} log format={seconds} onChange={v => put({ release: v })} />
        </div>
      })}
      <div className="synth-editor-group">
        <h3>LFO</h3>
        <Choice<LfoShape> label="Shape" value={patch.lfo.shape} options={LFO_SHAPES.map(v => ({ value: v, label: SHAPE_LABELS[v] }))} onChange={v => setLfo({ shape: v })} />
        <Choice<number> label="Sync" value={patch.lfo.sync} options={[0, ...LFO_SYNC_BEATS].map(v => ({ value: v, label: SYNC_LABELS[v] }))} onChange={v => setLfo({ sync: v })} />
        {!patch.lfo.sync && <Slider label="Rate" value={patch.lfo.rate} min={R.lfoRate[0]} max={R.lfoRate[1]} log format={hertz} onChange={v => setLfo({ rate: v })} />}
        <Slider label="Delay" value={patch.lfo.delay} min={R.lfoDelay[0]} max={R.lfoDelay[1]} format={seconds} onChange={v => setLfo({ delay: v })} />
        <Slider label="Vibrato" value={patch.lfo.pitch} min={R.lfoPitch[0]} max={R.lfoPitch[1]} step={1} format={v => `${Math.round(v)} ct`} onChange={v => setLfo({ pitch: v })} />
        <Slider label="Tremolo" value={patch.lfo.amp} min={0} max={1} onChange={v => setLfo({ amp: v })} />
      </div>
    </div>
  </div>
}
