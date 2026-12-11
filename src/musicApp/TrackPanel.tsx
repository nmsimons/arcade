import { RANGES } from '../music/musicPreset'
import type { Instrument, Strip, Track } from '../music/musicPreset'
import { edited } from '../music/musicLibrary'
import type { Library } from '../music/musicLibrary'
import { readKit } from '../music/musicKit'
import { readPatch } from '../music/musicPatch'
import { readFmPatch } from '../music/musicFm'
import { ColorPicker, Picker, Slider } from './EditorControls'
import type { PickerGroup } from './EditorControls'
import { seconds } from './editorFormat'
import { KitEditor } from './KitEditor'
import { SynthEditor } from './SynthEditor'
import { FmEditor } from './FmEditor'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const INSTRUMENT_LABELS: Record<Instrument, string> = { synth: 'Synth', fm: 'FM', keys: 'Keys', pad: 'Pad', pluck: 'Pluck', bass: 'Bass', lead: 'Lead', bell: 'Bell', drums: 'Drums' }
const SOUND_GROUPS: readonly { label: string; instruments: readonly Instrument[] }[] = [
  { label: 'Synth patches', instruments: ['synth'] }, { label: 'FM patches', instruments: ['fm'] }, { label: 'Other patches', instruments: ['keys', 'pad', 'pluck', 'bass', 'lead', 'bell'] },
]

export function StripControls({ strip, onChange }: { strip: Strip; onChange: (values: Partial<Strip>) => void }) {
  return <>
    <Slider label="Level" value={strip.level} min={0} max={1} onChange={v => onChange({ level: v })} />
    <Slider label="Pan" value={strip.pan} min={-1} max={1} format={v => v === 0 ? 'centre' : `${Math.round(Math.abs(v) * 100)}% ${v < 0 ? 'L' : 'R'}`} onChange={v => onChange({ pan: v })} />
    <Slider label="Reverb" value={strip.reverb} min={0} max={1} onChange={v => onChange({ reverb: v })} />
    <Slider label="Delay" value={strip.delay} min={0} max={1} onChange={v => onChange({ delay: v })} />
  </>
}

/** The selected track's sound and mixer strip (the studio's Track panel): its library patch or kit, its own copy of
 * that sound to edit, and its level, pan and sends. */
export function TrackPanel({ track, color, library, canRemove, onChange, onLoadSound, onSaveSound, onDeleteSound, onPreview, onRemove }: {
  track: Track; color: string; library: Library | null; canRemove: boolean
  onChange: (values: Partial<Track>) => void
  onLoadSound: (value: string) => void
  onSaveSound: (asNew: boolean) => void
  onDeleteSound: () => void
  onPreview: (pitch: number) => void
  onRemove: () => void
}) {
  const drums = track.instrument === 'drums', kind = drums ? 'kit' : 'patch'
  const soundValue = drums ? `kit:${library?.kits.find(k => k.data.name === track.patch)?.file ?? ''}` : `patch:${library?.patches.find(pt => pt.data.name === track.patch)?.file ?? ''}`
  const soundGroups: PickerGroup<string>[] = [
    // A sound the library does not have (renamed, deleted, or never saved) stays listed as the track's own.
    ...!library?.patches.some(pt => `patch:${pt.file}` === soundValue) && !library?.kits.some(k => `kit:${k.file}` === soundValue)
      ? [{ label: 'This track', options: [{ value: soundValue, label: track.patch ? `${track.patch} (not in the library)` : `${INSTRUMENT_LABELS[track.instrument]} (unsaved)` }] }] : [],
    ...SOUND_GROUPS.map(group => ({ label: group.label, options: (library?.patches ?? []).filter(pt => group.instruments.includes(pt.data.instrument))
      .map(pt => ({ value: `patch:${pt.file}`, label: `${pt.data.name}${group.label === 'Other patches' ? ` (${INSTRUMENT_LABELS[pt.data.instrument]})` : ''}` })) })),
    { label: 'Kits', options: (library?.kits ?? []).map(k => ({ value: `kit:${k.file}`, label: k.data.name })) },
  ].filter(group => group.options.length)
  const changedSound = library ? edited(track, library) : false
  const inLibrary = !!track.patch && !!library && (drums ? library.kits : library.patches).some(e => e.data.name === track.patch)

  return <div className="music-lab-track-settings" aria-label={`${track.name} settings`}>
    <div className="music-lab-track-head">
      <ColorPicker label="Track colour" color={color} own={!!track.color} fallbackLabel="The colour by its place" onChange={c => onChange({ color: c })} />
      <label className="music-lab-slider"><span>Name</span><Input aria-label="Track name" className="h-7 bg-background" value={track.name} onChange={e => onChange({ name: e.target.value })} /><output /></label>
      <Button type="button" variant="outline" size="sm" onClick={onRemove} disabled={!canRemove}>Remove track</Button>
    </div>
    <div className="music-lab-sound">
      <div className="music-lab-slider"><span>Sound</span>
        <Picker label="Sound" value={soundValue} groups={soundGroups} onChange={onLoadSound} disabled={!library} className="w-full" />
        <output>{changedSound ? 'edited' : ''}</output>
      </div>
      <div className="music-lab-row">
        <Button type="button" size="sm" onClick={() => onSaveSound(false)} disabled={!library || (!changedSound && !!track.patch)}>
          {inLibrary ? `Save to “${track.patch}”` : `Save ${kind}`}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => onSaveSound(true)} disabled={!library}>Save as new {kind}…</Button>
        <Button type="button" variant="destructive" size="sm" onClick={onDeleteSound} disabled={!inLibrary}>Delete from library</Button>
      </div>
    </div>
    <section className="music-lab-card">
      <h3>Mixer</h3>
      <StripControls strip={track} onChange={onChange} />
      {track.instrument !== 'synth' && track.instrument !== 'fm' && !drums && <>
        <Slider label="Attack" value={track.attack} min={RANGES.trackAttack[0]} max={RANGES.trackAttack[1]} log format={seconds} onChange={v => onChange({ attack: v })} />
        <Slider label="Release" value={track.release} min={RANGES.trackRelease[0]} max={RANGES.trackRelease[1]} log format={seconds} onChange={v => onChange({ release: v })} />
        <Slider label="Brightness" value={track.brightness} min={0} max={1} onChange={v => onChange({ brightness: v })} />
      </>}
    </section>
    {track.instrument === 'synth' && <SynthEditor patch={track.synth ?? readPatch(undefined)} onChange={synth => onChange({ synth })} />}
    {track.instrument === 'fm' && <FmEditor patch={track.fm ?? readFmPatch(undefined)} onChange={fm => onChange({ fm })} />}
    {drums && <KitEditor kit={readKit(track.kit)} onChange={kit => onChange({ kit })} onPreview={onPreview} />}
  </div>
}
