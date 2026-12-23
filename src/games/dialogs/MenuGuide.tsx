import { useContext, type ReactNode } from 'react'
import { ControlHintsContext } from '../hardVacuum/controlHints'
import { DEFAULT_CONTROLLER_LAYOUT, padLabel } from '../hardVacuum/controllerLayouts'
import { useDialogPad } from './useDialogPad'
import type { MenuBindings } from './menuNavigation'
import './menuGuide.css'

// These games own their input loop. The global reader sleeps during play.
export function MenuDevice({ device, children }: { device?: string; children: ReactNode }) {
  return <ControlHintsContext.Provider value={{ connected: !!device, device, layout: DEFAULT_CONTROLLER_LAYOUT }}>
    {children}
  </ControlHintsContext.Provider>
}

export function MenuGuide({ back = 'Back', scroll, keyboard, ...bindings }: MenuBindings & {
  back?: string; scroll?: boolean; keyboard?: boolean
}) {
  const { device } = useContext(ControlHintsContext)
  const guide = useDialogPad(bindings)
  const key = (i: number) => <kbd data-key={i}>{padLabel(device, i)}</kbd>
  if (!device && !keyboard) return null
  return <div className="pad-guide" ref={guide} role="group" aria-label={device ? 'Controller shortcuts' : 'Keyboard shortcuts'}>
    {bindings.reading ? <span><kbd>LS / RS</kbd>Scroll</span> : <span><kbd>{device ? 'LS' : '↑ ↓'}</kbd>Move</span>}
    {scroll && !bindings.reading && <span><kbd>{device ? 'RS' : 'PgUp/Dn'}</kbd>Scroll</span>}
    {device && bindings.bumpers && <span><b>{key(4)}{key(5)}</b>{bindings.bumpers[0]}</span>}
    {device && bindings.x && <span>{key(2)}{bindings.x[0]}</span>}
    {device && bindings.y && <span>{key(3)}{bindings.y[0]}</span>}
    <span>{device ? key(0) : <kbd>Enter</kbd>}Select</span>
    <span>{device ? key(1) : <kbd>Esc</kbd>}{back}</span>
  </div>
}
