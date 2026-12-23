import { useContext, useEffectEvent, useLayoutEffect, useRef } from 'react'
import { ControlHintsContext } from '../hardVacuum/controlHints'
import { dialogControllers, type DialogFrame } from '../hardVacuum/controllerUi'
import { focusDialogButton, isDialogControl } from '../hardVacuum/dialogNavigation'
import { handleMenu, type MenuBindings } from './menuNavigation'

/** The owning game's sampler provides filtered input and handles rearming. */
export function useDialogPad(bindings: MenuBindings) {
  const { connected } = useContext(ControlHintsContext)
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
      // Keep the current selection visible after rotation.
      if (root.dataset.inputMethod !== 'pointer' && isDialogControl(current) && root.contains(current)) focusDialogButton(current)
    }
    window.addEventListener('resize', reveal)
    return () => {
      window.removeEventListener('resize', reveal)
      dialogControllers.delete(root)
    }
  }, [connected])
  return guide
}
