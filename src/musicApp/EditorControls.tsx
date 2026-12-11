// The music studio's controls (MusicApp.tsx, SynthEditor.tsx): labelled sliders and choices.
import { percent, setDraggingSlider } from './editorFormat'

/** A labelled slider. `log` spreads the range evenly in ratio, for times and frequencies whose small values matter. */
export function Slider({ label, value, min, max, step = .01, log = false, format = percent, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; log?: boolean; format?: (v: number) => string; onChange: (v: number) => void
}) {
  const position = log ? Math.log(value / min) / Math.log(max / min) : value
  const read = (v: number) => log ? min * (max / min) ** v : v
  return <label className="music-lab-slider">
    <span>{label}</span>
    <input type="range" min={log ? 0 : min} max={log ? 1 : max} step={log ? .001 : step} value={position}
      onChange={e => { setDraggingSlider(label); onChange(read(Number(e.target.value))); setDraggingSlider(null) }} />
    <output>{format(value)}</output>
  </label>
}

export function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (v: T) => void }) {
  return <label className="music-lab-slider">
    <span>{label}</span>
    <select value={String(value)} onChange={e => onChange(options.find(o => String(o.value) === e.target.value)!.value)}>
      {options.map(o => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
    </select>
    <output />
  </label>
}
