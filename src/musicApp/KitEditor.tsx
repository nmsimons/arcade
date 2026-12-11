import { Slider } from './EditorControls'
import { Button } from '@/components/ui/button'
import { DRUM_SOUNDS, KIT_RANGES } from '../music/musicKit'
import type { Drum, Kit } from '../music/musicKit'

/** A drums track's kit (musicKit.ts): each drum's tuning, ring, tone and level. Click a drum's name to hear it. */
export function KitEditor({ kit, onChange, onPreview }: { kit: Kit; onChange: (kit: Kit) => void; onPreview: (pitch: number) => void }) {
  return <div className="synth-editor-grid kit-editor">
    {DRUM_SOUNDS.map(({ sound, pitch, name }) => {
      const d = kit[sound], put = (values: Partial<Drum>) => onChange({ ...kit, [sound]: { ...d, ...values } })
      return <div className="synth-editor-group" key={sound}>
        <h3><Button type="button" variant="ghost" size="xs" className="kit-editor-play" onClick={() => onPreview(pitch)}>▶ {name}</Button></h3>
        <Slider label="Pitch" value={d.pitch} min={KIT_RANGES.pitch[0]} max={KIT_RANGES.pitch[1]} step={1} format={v => `${v > 0 ? '+' : ''}${v} st`} onChange={v => put({ pitch: v })} />
        <Slider label="Decay" value={d.decay} min={KIT_RANGES.decay[0]} max={KIT_RANGES.decay[1]} log format={v => `×${v.toFixed(2)}`} onChange={v => put({ decay: v })} />
        <Slider label="Tone" value={d.tone} min={0} max={1} onChange={v => put({ tone: v })} />
        <Slider label="Level" value={d.level} min={0} max={1} onChange={v => put({ level: v })} />
      </div>
    })}
  </div>
}
