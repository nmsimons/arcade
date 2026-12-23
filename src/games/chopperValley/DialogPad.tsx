import { useContext, useEffectEvent, useLayoutEffect, useRef } from 'react'
import { ControlHintsContext } from '../hardVacuum/controlHints'
import { dialogControllers, type DialogFrame } from '../hardVacuum/controllerUi'
import { focusDialogButton, isDialogControl } from '../hardVacuum/dialogNavigation'
import { handleMenu, type MenuBindings } from './menuNavigation'
import './dialogPad.css'

// Keep the shortcuts and their prompts together, scoped to this dialog.
// The arcade supplies the same filtered input that opens and leaves menus.
export function DialogPad({ scroll, back = 'Back', backButton, ...bindings }: MenuBindings & {
  scroll?: boolean
  back?: string
  backButton?: () => void
}) {
  const { connected, device } = useContext(ControlHintsContext)
  const guide = useRef<HTMLDivElement>(null)
  const control = useEffectEvent((root: HTMLElement, frame: DialogFrame, delta: number) =>
    handleMenu(root, frame, bindings, delta))
  useLayoutEffect(() => {
    if (!connected) return
    const root = guide.current?.closest<HTMLElement>('.game-dialog')
    if (!root) return
    let last = 0, fraction = 0
    dialogControllers.set(root, (frame, now) => {
      // Integrate fractional pixels so a light push works at 120 Hz too.
      const seconds = last ? Math.min(50, now - last) / 1000 : 0
      last = now
      if (!frame.scroll || Math.sign(fraction) !== Math.sign(frame.scroll)) fraction = 0
      fraction += frame.scroll * seconds * 620
      const delta = Math.trunc(fraction)
      fraction -= delta
      control(root, frame, delta)
    })
    const reveal = () => {
      const current = document.activeElement
      // A newly opened board already has a highlighted card before its
      // first controller input. Keep that card visible on rotation too.
      if (root.dataset.inputMethod !== 'pointer' && isDialogControl(current) && root.contains(current)) focusDialogButton(current)
    }
    window.addEventListener('resize', reveal)
    return () => {
      window.removeEventListener('resize', reveal)
      dialogControllers.delete(root)
    }
  }, [connected])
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
