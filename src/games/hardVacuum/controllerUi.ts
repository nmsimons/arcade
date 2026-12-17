import { dialogButtons, isDialogControl, moveDialogSelection, restoreDialogSelection, scrollDialog, topDialog } from './dialogNavigation'
import type { ControllerNavigation } from './controllerInput'
export { scrollDialog }

/** Only operate inside this game's visible modal; never click a background HUD control. */
export function controllerDialog(root: HTMLElement | null) {
  return root && topDialog(root, '[role="dialog"], [role="alertdialog"]')
}
export function controlDialog(dialog: HTMLElement, action: ControllerNavigation | 'confirm' | 'back') {
  dialog.dataset.inputMethod = 'controller'
  if (action !== 'confirm' && action !== 'back') { moveDialogSelection(dialog, action); return }
  if (action === 'confirm') {
    const button = document.activeElement
    if (isDialogControl(button) && dialogButtons(dialog).includes(button)) button.click()
    else restoreDialogSelection(dialog)
    return
  }
  dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
}
