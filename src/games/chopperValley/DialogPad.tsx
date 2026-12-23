import { useContext } from 'react'
import { ControlHintsContext } from '../hardVacuum/controlHints'
import { useDialogPad } from '../dialogs/useDialogPad'
import type { MenuBindings } from './menuNavigation'
import './dialogPad.css'

// Keep the shortcuts and their prompts together, scoped to this dialog.
// The arcade supplies the same filtered input that opens and leaves menus.
export function DialogPad({ scroll, back = 'Back', backButton, ...bindings }: MenuBindings & {
  scroll?: boolean
  back?: string
  backButton?: () => void
}) {
  const { connected, device } = useContext(ControlHintsContext)
  const guide = useDialogPad(bindings)
  if (!connected) return null
  const sony = /054c|dualsense|dualshock|playstation|sony/i.test(device ?? '')
  const { x, y, bumpers } = bindings
  const cancel = <><kbd data-face="b">{sony ? '○' : 'B'}</kbd>{back}</>
  return <div ref={guide} className="valley-pad" aria-label="Controller shortcuts" role="group">
    {bumpers && <span><span className="valley-pad-pair">
      <kbd>{sony ? 'L1' : 'LB'}</kbd><kbd>{sony ? 'R1' : 'RB'}</kbd>
    </span>{bumpers[0]}</span>}
    <span className="valley-pad-move"><kbd>LS</kbd>Move</span>
    {scroll && <span className="valley-pad-scroll"><kbd>RS</kbd>Scroll</span>}
    {x && <span><kbd data-face="x">{sony ? '□' : 'X'}</kbd>{x[0]}</span>}
    {y && <span><kbd data-face="y">{sony ? '△' : 'Y'}</kbd>{y[0]}</span>}
    <span className="valley-pad-select"><kbd data-face="a">{sony ? '×' : 'A'}</kbd>Select</span>
    {backButton ? <button data-slot="back" data-initial-focus aria-label={'Back to ' + back.toLowerCase()}
      className="valley-pad-back" onClick={backButton}>{cancel}</button> : <span>{cancel}</span>}
  </div>
}
