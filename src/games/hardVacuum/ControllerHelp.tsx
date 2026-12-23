import { useContext } from 'react'
import { useDialogPad } from '../dialogs/useDialogPad'
import type { MenuBindings } from '../dialogs/menuNavigation'
import { controllerButtonLabel, DEFAULT_CONTROLLER_LAYOUT, type ControllerLayout } from './controllerLayouts'
import { ControlHintsContext } from './controlHints'

type Help = MenuBindings & { layout?: ControllerLayout; map?: boolean; back?: string; scroll?: boolean }

export function ControllerHelp({ layout = DEFAULT_CONTROLLER_LAYOUT, map, back = 'Back', scroll, ...bindings }: Help) {
  const { connected, device } = useContext(ControlHintsContext)
  const guide = useDialogPad(bindings)
  if (!connected) return <div className="menu-help">
    <p className="dialog-keyboard-help">{map ? '↑ ↓ ← → / Tab' : 'Arrows / Tab'} <span>Move</span> · Enter / Space <span>Select</span> · Esc <span>{back}</span>{scroll && <> · PgUp / PgDn <span>Scroll</span></>}</p>
  </div>

  const sony = /054c|dualsense|dualshock|playstation|sony/i.test(device ?? '')
  const key = (index: number) => {
    const label = controllerButtonLabel(index)
    const [xbox, ps] = label.split(' / ')
    return <kbd data-button={index}>{sony ? ps : xbox}<span className="sr-only">{sony ? '' : ps && ' / ' + ps}</span></kbd>
  }
  const { confirm, back: cancel, mapZoom, mapOverview } = layout.buttons
  // The survey reserves the stick for panning and has its own sampler.
  return <div ref={map ? undefined : guide} role="group" aria-label="Controller shortcuts" className="menu-help hv-pad">
    <span><kbd>{map ? 'D-pad' : 'LS'}</kbd>Move</span>
    {scroll && <span><kbd>RS</kbd>Scroll</span>}
    {bindings.bumpers && <span>{key(4)}{key(5)}{bindings.bumpers[0]}</span>}
    {map && <span><kbd>LS</kbd>Pan at 2×</span>}
    {(bindings.x || map) && <span>{key(mapZoom)}{map ? 'Zoom' : bindings.x?.[0]}</span>}
    {(bindings.y || map) && <span>{key(mapOverview)}{map ? 'Overview' : bindings.y?.[0]}</span>}
    <span>{key(confirm)}Select</span>
    <span>{key(cancel)}{back}</span>
  </div>
}
