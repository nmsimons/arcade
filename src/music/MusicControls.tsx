import { MUSIC_VOLUME_STEP, musicVolume, type MusicSettings } from './musicSettings'

export type MusicControlsProps = MusicSettings & { onChange: (settings: MusicSettings) => void }

/**
 * A pause menu's music (docs/music.md): a volume slider (left and right on a controller or the keys, in tens) and a
 * mute that keeps the volume for when it is turned off. Moving the slider brings muted music back. Each game styles
 * the slider's row (`rowClassName`: its name, the slider and its value) and the mute button (`buttonClassName`) as its
 * own menu.
 */
export function MusicControls({ volume, muted, onChange, rowClassName, buttonClassName }: MusicControlsProps & { rowClassName: string; buttonClassName?: string }) {
  const percent = Math.round(volume * 100)
  return <>
    <label className={rowClassName} data-menu-control>
      <span>Music volume</span>
      <input type="range" data-menu-range min={0} max={1} step={MUSIC_VOLUME_STEP} value={volume}
        aria-valuetext={muted ? `${percent}%, muted` : `${percent}%`}
        onChange={event => onChange({ volume: musicVolume(Number(event.currentTarget.value)), muted: false })} />
      <output aria-hidden="true">{muted ? 'Muted' : `${percent}%`}</output>
    </label>
    <button className={buttonClassName} role="switch" aria-checked={muted} onClick={() => onChange({ volume, muted: !muted })}>Mute music <span>{muted ? 'On' : 'Off'}</span></button>
  </>
}
